import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LIMITS, PROJECTS } from '../constants.js';
import { error, type Finding, inOrder } from '../findings.js';
import { parseProject, parseTask } from './parse.js';
import type { LoadedProject, LoadedTask } from './types.js';

export interface Entries { projects: LoadedProject[]; tasks: LoadedTask[]; findings: Finding[] }

const BELONGS = `only project.yml and issue-<number>.yml files belong in ${PROJECTS}/<owner>/<repo>/.`;
const TASK_FILE = /^issue-[1-9]\d*\.yml$/;
// macOS writes these by itself. Git ignores them, and checkChanges catches one that got into a PR anyway.
const IGNORED = '.DS_Store';

const place = (path: string, message: string): Finding => error('A4', `${path}: ${message}`, { file: path });
const names = (folder: string): string[] => readdirSync(folder).filter((n) => n !== IGNORED).sort((a, b) => a.localeCompare(b, 'en'));

/** Reads the entries under `root` as data. It never follows links and never reads a file that is too big for an entry. */
export function readEntries(root: string): Entries {
  const result: Entries = { projects: [], tasks: [], findings: [] };
  const top = join(root, PROJECTS);
  if (!lstatSync(top, { throwIfNoEntry: false })?.isDirectory()) return result;

  const folders = (path: string): string[] =>
    names(join(root, path)).flatMap((name) => {
      const inner = `${path}/${name}`;
      const stat = lstatSync(join(root, inner));
      if (stat.isDirectory()) return [inner];
      result.findings.push(place(inner, stat.isSymbolicLink() ? 'this should be an ordinary folder, not a link.' : BELONGS));
      return [];
    });

  for (const owner of folders(PROJECTS)) for (const folder of folders(owner)) readProject(root, folder, result);
  result.projects.sort((a, b) => a.entry.repo.localeCompare(b.entry.repo, 'en'));
  result.tasks.sort((a, b) => a.entry.repo.localeCompare(b.entry.repo, 'en') || a.entry.number - b.entry.number);
  return { ...result, findings: inOrder(result.findings) };
}

function readProject(root: string, folder: string, result: Entries): void {
  const files = names(join(root, folder));
  const taskFiles: string[] = [];
  let project: LoadedProject | null = null;
  for (const name of files) {
    const path = `${folder}/${name}`;
    const stat = lstatSync(join(root, path));
    if (stat.isSymbolicLink()) {
      result.findings.push(place(path, 'this should be an ordinary file, not a link.'));
    } else if (!stat.isFile() || (name !== 'project.yml' && !TASK_FILE.test(name))) {
      result.findings.push(place(path, BELONGS));
    } else if (stat.size > LIMITS.entryFileBytes) {
      result.findings.push(place(path, 'this file is too big for an entry.'));
    } else if (name === 'project.yml') {
      const { loaded, findings } = parseProject(readFileSync(join(root, path), 'utf8'), path);
      result.findings.push(...findings);
      project = loaded;
      if (loaded && inPlace(path, `${PROJECTS}/${loaded.entry.repo}/project.yml`, result)) result.projects.push(loaded);
    } else {
      taskFiles.push(path);
      const { loaded, findings } = parseTask(readFileSync(join(root, path), 'utf8'), path);
      result.findings.push(...findings);
      if (loaded && inPlace(path, `${PROJECTS}/${loaded.entry.repo}/issue-${loaded.entry.number}.yml`, result)) result.tasks.push(loaded);
    }
  }
  const repo = folder.slice(PROJECTS.length + 1);
  if (taskFiles[0] && !files.includes('project.yml')) {
    result.findings.push(error('A6', `There is no project.yml for ${repo}. Add it in the same PR. CONTRIBUTING.md shows how.`, { file: taskFiles[0] }));
  }
  const [most, why] = project?.entry.parent_issue
    ? [LIMITS.tasksUnderParent, "because GitHub doesn't put more than that under one issue"]
    : [LIMITS.tasksPerProject, 'so that its maintainers can keep up'];
  // Without a project.yml that can be read, nobody knows which of the two holds.
  if (taskFiles.length > most && (project || !files.includes('project.yml'))) {
    result.findings.push(error('A8', `This PR would put ${taskFiles.length} tasks of ${repo} on the list. The limit is ${most}, ${why}.`, { file: `${folder}/project.yml` }));
  }
}

function inPlace(path: string, expected: string, result: Entries): boolean {
  if (path !== expected) result.findings.push(place(path, `this file should be ${expected}.`));
  return path === expected;
}

/** Such as projects/owner/name, for any file in it. */
export const folderOf = (path: string): string => path.split('/').slice(0, 3).join('/');

/** Sets aside the projects that have a mistake in one of their files, each with its first one, so that the others can go on. */
export function setBrokenAside({ projects, tasks, findings }: Entries): { whole: Entries; broken: Map<string, Finding> } {
  const broken = new Map<string, Finding>();
  for (const f of findings) if (f.severity === 'error' && f.file && !broken.has(folderOf(f.file))) broken.set(folderOf(f.file), f);
  const isWhole = ({ path }: { path: string }): boolean => !broken.has(folderOf(path));
  return { whole: { projects: projects.filter(isWhole), tasks: tasks.filter(isWhole), findings: [] }, broken };
}
