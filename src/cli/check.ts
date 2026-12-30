import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { runChecks, selectChanges, selectFolders } from '../checks/run.js';
import { LIST_REPO, PROJECTS } from '../constants.js';
import { checkChanges, readChanges, sortChanges } from '../entries/changes.js';
import { folderOf, readEntries } from '../entries/repository.js';
import { type Finding, hasErrors, inOrder, report } from '../findings.js';
import { createGitHub, findToken, type GitHub } from '../github/client.js';
import { readDoNotList, ROOT } from '../lists.js';

const USAGE = `Checks entries of the list.

  npm run check -- projects/<owner>/<repo>   one project and its tasks, as CI will check them
  npm run check                              the structure of all entries, without asking GitHub
  npm run check -- --pr <number>             a PR to this repository, joined to the main of today
  npm run check -- --pr-dir <folder>         the same, from a checkout of the PR's merge commit (used by CI)
  --root <folder>                            read projects/ from another folder`;

/** The entry files that `main` has. */
const entriesOnMain = (dir: string): string[] =>
  execFileSync('git', ['ls-tree', '-r', '--name-only', '-z', 'HEAD^1', '--', PROJECTS], { cwd: dir, encoding: 'utf8' }).split('\0').filter(Boolean);

/** All the checks of an entry PR. Null when the PR doesn't touch entries. */
export async function checkPr(dir: string, gh: () => GitHub, doNotList: string[], now: Date): Promise<Finding[] | null> {
  const changes = readChanges(dir);
  const { isEntryPr, onlyDeletes } = sortChanges(changes);
  if (!isEntryPr) return null;
  const entries = readEntries(dir);
  const project = (folder: string) => entries.projects.find((p) => folderOf(p.path) === folder);
  // A project.yml that is there and can't be read may have a parent issue too.
  const libraries = sortChanges(changes).folders.filter((f) => (project(f) ? project(f)?.entry.parent_issue : existsSync(join(dir, f, 'project.yml'))));
  const findings = checkChanges(changes, entriesOnMain(dir), libraries);
  const asked = onlyDeletes ? [] : await runChecks(gh(), entries, selectChanges(changes), doNotList, now);
  // Deleting project.yml breaks tasks that stay, also in folders that the PR doesn't add to.
  const orphans = entries.findings.filter((f) => f.check === 'A6' && !asked.includes(f));
  return inOrder([...findings, ...asked, ...orphans]);
}

/**
 * Joins a PR to the `main` of today in a temporary folder, runs `use` on it with the commit that the PR is at, and
 * removes the folder. GitHub has such a joined version too, but it can be older than `main`.
 */
export async function withPr<T>(root: string, number: string, use: (dir: string, commit: string) => Promise<T>): Promise<T> {
  if (!/^[1-9]\d*$/.test(number)) throw new Error('--pr needs a number, for example --pr 12.');
  const git = (cwd: string, ...args: string[]): string => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const fetched = (ref: string): string => {
    git(root, 'fetch', '--quiet', 'origin', ref);
    return git(root, 'rev-parse', 'FETCH_HEAD');
  };
  const main = fetched('refs/heads/main');
  let commit: string;
  try {
    commit = fetched(`refs/pull/${number}/head`);
  } catch {
    throw new Error(`There is no PR ${number}.`);
  }
  if (git(root, 'merge-base', main, commit) === commit) throw new Error(`PR ${number} is already in main.`);

  const parent = mkdtempSync(join(tmpdir(), 'code-gemach-'));
  const dir = join(parent, 'pr');
  try {
    git(root, 'worktree', 'add', '--quiet', '--detach', dir, main);
    try {
      git(dir, '-c', 'user.name=check', '-c', 'user.email=check@localhost', '-c', 'commit.gpgsign=false', 'merge', '--quiet', '--no-ff', '-m', `PR ${number}`, commit);
    } catch {
      throw new Error(`PR ${number} conflicts with main, so it has to be updated first.`);
    }
    return await use(dir, commit);
  } finally {
    rmSync(parent, { recursive: true, force: true });
    git(root, 'worktree', 'prune');
  }
}

/** The files that the list has today for these projects. */
async function listedFiles(gh: GitHub, folders: string[]): Promise<string[]> {
  const path = (folder: string): string => folder.split('/').map(encodeURIComponent).join('/');
  const answers = await Promise.all(folders.map((folder) => gh.get<{ path: string }[]>(`repos/${LIST_REPO}/contents/${path(folder)}?ref=main`, 'our own list')));
  return answers.flatMap((files) => (files ?? []).map((file) => file.path));
}

/** What people type: with a dot in front, a slash at the end, or the other kind of slashes. */
const folderTyped = (path: string): string => folderOf(path.replace(/^\.\//, '').split(/[\\/]/).filter(Boolean).join('/'));

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { pr: { type: 'string' }, 'pr-dir': { type: 'string' }, root: { type: 'string' }, help: { type: 'boolean', short: 'h' } },
  });
  if (values.help) {
    console.log(USAGE);
    return 0;
  }
  const github = (): GitHub => createGitHub({ token: findToken() });
  const now = new Date();
  const finish = (findings: Finding[]): number => {
    report(findings);
    return hasErrors(findings) ? 1 : 0;
  };

  if (values.pr || values['pr-dir']) {
    const check = (dir: string) => checkPr(dir, github, readDoNotList(), now);
    const findings = values.pr
      ? await withPr(ROOT, values.pr, (dir, commit) => {
          console.log(`PR ${values.pr}, commit ${commit}`);
          return check(dir);
        })
      : await check(resolve(values['pr-dir'] ?? '.'));
    if (process.env['GITHUB_OUTPUT']) appendFileSync(process.env['GITHUB_OUTPUT'], `entry=${findings !== null}\n`);
    if (findings) return finish(findings);
    console.log("This PR doesn't change entries of the list.");
    return 0;
  }

  const root = values.root ? resolve(values.root) : ROOT;
  const entries = readEntries(root);
  if (positionals.length === 0) {
    if (hasErrors(entries.findings)) return finish(entries.findings);
    console.log(`✓ The structure of all entries is right: ${entries.projects.length} projects, ${entries.tasks.length} tasks. GitHub wasn't asked.`);
    return 0;
  }
  const folders = [...new Set(positionals.map(folderTyped))];
  const missing = folders.find((folder) => !folder.startsWith(`${PROJECTS}/`) || !existsSync(join(root, folder)));
  if (missing) throw new Error(`There is no folder ${missing}. Give the folder of a project, such as ${PROJECTS}/owner/name.`);
  const gh = github();
  return finish(await runChecks(gh, entries, selectFolders(folders, await listedFiles(gh, folders)), readDoNotList(), now));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then(
    (code) => { process.exitCode = code; },
    (e: unknown) => {
      console.error(`✗ ${e instanceof Error ? e.message : String(e)}`);
      process.exitCode = 1;
    },
  );
}
