import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { checkPr, withPr } from '../../src/cli/check.js';
import { readChanges } from '../../src/entries/changes.js';
import { readEntries } from '../../src/entries/repository.js';
import { type GitHub, GitHubUnavailable } from '../../src/github/client.js';
import { readDoNotList } from '../../src/lists.js';
import { TORAH_FOLDER, TORAH_PROJECT, TORAH_TASK, UNDER_PARENT } from '../helpers/entries.js';
import { NOW } from '../helpers/facts.js';

let root: string;
const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: root });
const write = (path: string, text: string) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};
const noGitHub = () => { throw new Error('GitHub should not be asked'); };

/** Makes a repository whose HEAD is the merge commit of a PR, as in CI. */
function pr(before: () => void, change: () => void): void {
  git('init', '-q', '-b', 'main');
  write('README.md', 'x');
  before();
  git('add', '-A');
  git('commit', '-qm', 'main');
  git('switch', '-qc', 'pr');
  change();
  git('add', '-A');
  git('commit', '-qm', 'pr');
  git('switch', '-q', 'main');
  git('merge', '-q', '--no-ff', '-m', 'merge', 'pr');
}
beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'gemach-')); });
afterEach(() => rmSync(root, { recursive: true, force: true }));
const both = () => {
  write(`${TORAH_FOLDER}/project.yml`, TORAH_PROJECT);
  write(`${TORAH_FOLDER}/issue-1.yml`, TORAH_TASK);
};
const run = async () => (await checkPr(root, noGitHub, [], NOW))?.map((f) => `${f.check} ${f.message}`);

it('a PR that is not about entries is left to the other checks', async () => {
  pr(() => {}, () => write('src/a.ts', 'x'));
  expect(await checkPr(root, noGitHub, [], NOW)).toBeNull();
});

it('a PR that only deletes entries needs only A1', async () => {
  pr(both, () => rmSync(join(root, TORAH_FOLDER), { recursive: true }));
  expect(await run()).toEqual([]);
});

it('deleting a project under its tasks is caught', async () => {
  pr(both, () => rmSync(join(root, TORAH_FOLDER, 'project.yml')));
  expect(await run()).toEqual(['A6 There is no project.yml for example-owner/hebrew-dates. Add it in the same PR. CONTRIBUTING.md shows how.']);
});

it('a PR with a whole library, under one parent issue', async () => {
  const silent = async () => { throw new GitHubUnavailable('a question'); };
  const library = (parent: string) => () => {
    write(`${TORAH_FOLDER}/project.yml`, TORAH_PROJECT + parent);
    for (let n = 1; n <= 6; n++) write(`${TORAH_FOLDER}/issue-${n}.yml`, TORAH_TASK.replace('issues/1\n', `issues/${n}\n`));
  };
  const checks = async () => (await checkPr(root, () => ({ graphql: silent, get: silent, raw: silent, send: silent }) as GitHub, [], NOW))?.map((f) => f.check);
  pr(() => {}, library(UNDER_PARENT));
  expect(await checks()).toEqual(['GitHub']);
  library('')();
  expect(await checks()).toEqual(expect.arrayContaining(['A8']));
  // Nobody knows whether there is a parent issue in a file that can't be read.
  write(`${TORAH_FOLDER}/project.yml`, 'repo: "x');
  expect(await checks()).not.toContain('A8');
});

it('the list of projects that asked not to be listed is readable', () => {
  expect(readDoNotList()).toEqual(expect.any(Array));
});

describe('--pr takes a PR from GitHub', () => {
  /** What GitHub has: main moved on after the PR was opened. Returns the commit that the PR is at. */
  function onGitHub(change: () => void, later: () => void): string {
    root = join(root, 'origin');
    mkdirSync(root);
    git('init', '-q', '-b', 'main');
    both();
    git('add', '-A');
    git('commit', '-qm', 'main');
    git('switch', '-qc', 'pr');
    change();
    git('add', '-A');
    git('commit', '-qm', 'pr');
    const head = String(git('rev-parse', 'HEAD')).trim();
    git('update-ref', 'refs/pull/7/head', head);
    git('switch', '-q', 'main');
    git('branch', '-qD', 'pr');
    later();
    git('add', '-A');
    git('commit', '-qm', 'later', '--allow-empty');
    execFileSync('git', ['clone', '-q', root, join(root, '..', 'clone')]);
    return head;
  }
  const clone = () => join(root, '..', 'clone');
  afterEach(() => { root = dirname(root); });
  const task = (n: number) => write(`${TORAH_FOLDER}/issue-${n}.yml`, TORAH_TASK.replace('issues/1\n', `issues/${n}\n`));

  it('joined to the main of today, with the commit that it is at', async () => {
    const head = onGitHub(() => task(2), () => [3, 4, 5, 6].forEach(task));
    const seen = await withPr(clone(), '7', async (dir, commit) => ({ commit, changes: readChanges(dir), wrong: readEntries(dir).findings.map((f) => f.check) }));
    expect(seen).toEqual({ commit: head, changes: [{ status: 'A', path: `${TORAH_FOLDER}/issue-2.yml` }], wrong: ['A8'] });
    // Nothing of it stays behind, and the open folder is as it was.
    expect(execFileSync('git', ['worktree', 'list'], { cwd: clone(), encoding: 'utf8' }).trim().split('\n')).toHaveLength(1);
    expect(execFileSync('git', ['status', '--porcelain'], { cwd: clone(), encoding: 'utf8' })).toBe('');
  });

  it('that conflicts with main, or does not exist', async () => {
    onGitHub(() => write(`${TORAH_FOLDER}/issue-1.yml`, TORAH_TASK.replace('size: small', 'size: medium')), () => write(`${TORAH_FOLDER}/issue-1.yml`, TORAH_TASK.replace('size: small', 'size: large')));
    await expect(withPr(clone(), '7', async () => 0)).rejects.toThrow('PR 7 conflicts with main, so it has to be updated first.');
    await expect(withPr(clone(), '8', async () => 0)).rejects.toThrow('There is no PR 8.');
    await expect(withPr(clone(), 'x', async () => 0)).rejects.toThrow('--pr needs a number');
  });

  it('that is already in main', async () => {
    const head = onGitHub(() => task(2), () => {});
    git('merge', '-q', '--no-ff', '-m', 'merge', head);
    await expect(withPr(clone(), '7', async () => 0)).rejects.toThrow('PR 7 is already in main.');
  });
});
