import { execFileSync } from 'node:child_process';
import { LIMITS, PROJECTS } from '../constants.js';
import { error, type Finding } from '../findings.js';
import { folderOf } from './repository.js';

export interface Change { status: 'A' | 'M' | 'D'; path: string }

const TASK = new RegExp(`^${PROJECTS}/([^/]+/[^/]+)/issue-(\\d+)\\.yml$`);
const ENTRY = new RegExp(`^${PROJECTS}/[^/]+/[^/]+/(project|issue-\\d+)\\.yml$`);
const isUnderProjects = (path: string): boolean => path.startsWith(`${PROJECTS}/`);

/** What a PR changes. `dir` holds the merge commit that GitHub makes for a PR, whose first parent is `main`. */
export function readChanges(dir: string, from = 'HEAD^1', to = 'HEAD'): Change[] {
  const out = execFileSync('git', ['diff', '--name-status', '--no-renames', '-z', from, to], { cwd: dir, encoding: 'utf8' });
  const parts = out.split('\0');
  const changes: Change[] = [];
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const status = parts[i] === 'A' || parts[i] === 'D' ? parts[i] : 'M';
    changes.push({ status: status as Change['status'], path: parts[i + 1] ?? '' });
  }
  return changes;
}

export interface SortedChanges {
  isEntryPr: boolean;
  onlyDeletes: boolean;
  /** Folders such as projects/owner/name with files that were added or changed. */
  folders: string[];
  newTasks: string[];
  others: string[];
}

export function sortChanges(changes: Change[]): SortedChanges {
  const entries = changes.filter((c) => isUnderProjects(c.path));
  const kept = entries.filter((c) => c.status !== 'D');
  return {
    isEntryPr: entries.length > 0,
    onlyDeletes: entries.length > 0 && kept.length === 0,
    folders: [...new Set(kept.map((c) => c.path.split('/').slice(0, 3).join('/')))],
    newTasks: kept.filter((c) => c.status === 'A' && TASK.test(c.path)).map((c) => c.path),
    others: changes.filter((c) => !isUnderProjects(c.path)).map((c) => c.path),
  };
}

/**
 * A1, A5 and the part of A8 that depends on the PR and not on the files. `known` are the paths that are already on `main`.
 * `libraries` are the folders of projects with `parent_issue`: their tasks are all of one kind, so whoever looked at a few of them has seen the rest.
 */
export function checkChanges(changes: Change[], known: string[] = [], libraries: string[] = []): Finding[] {
  const { isEntryPr, others, newTasks } = sortChanges(changes);
  const findings: Finding[] = [];
  if (isEntryPr && others.length > 0) {
    const shown = others.slice(0, 5).join(', ') + (others.length > 5 ? ` and ${others.length - 5} more` : '');
    findings.push(error('A1', `This PR changes list entries and also ${shown}. Keep an entry PR to files under ${PROJECTS}/. The READMEs and state/ are written automatically.`));
  }
  for (const c of changes) {
    if (c.status === 'A' && isUnderProjects(c.path) && !ENTRY.test(c.path) && c.path.endsWith('.DS_Store')) {
      findings.push(error('A4', `${c.path}: only project.yml and issue-<number>.yml files belong in ${PROJECTS}/<owner>/<repo>/.`, { file: c.path }));
    }
  }
  const gone = changes.filter((c) => c.status === 'D').map((c) => c.path);
  const lower = new Set(known.filter((path) => !gone.includes(path)).map((path) => path.toLowerCase()));
  for (const path of newTasks) {
    const match = TASK.exec(path);
    if (match && lower.has(path.toLowerCase()) && !known.includes(path)) {
      findings.push(error('A5', `${match[1]}#${match[2]} is already on the list.`, { file: path }));
    }
  }
  const counted = newTasks.filter((path) => !libraries.includes(folderOf(path)));
  if (counted.length > LIMITS.tasksPerPr) {
    findings.push(error('A8', `This PR adds ${counted.length} tasks. The limit is ${LIMITS.tasksPerPr} in one PR, so that each of them gets a real look.`));
  }
  return findings;
}
