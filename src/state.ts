import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const STATUS_FILE = 'state/status.json';
export const HISTORY_FILE = 'state/history.json';

/** `available` is the only state that is shown in full. `claimed` and `in review` get one line, and the others are hidden. */
export type TaskState = 'available' | 'claimed' | 'in review' | 'waiting' | 'paused' | 'merged';

export interface TaskStatus {
  state: TaskState;
  /** The claim, the PR, or the issue itself when someone was assigned there. */
  link?: string;
  /** When the claim ends. */
  until?: string;
  /** Why it is paused. */
  reason?: string;
  /** When GitHub last answered about this task. */
  checked: string;
  /** Problems that Sagi was told about and that are still there. */
  told?: string[];
}

export interface ProjectStatus {
  /** GitHub's permanent number. When the name leads to another number, it is a different project. */
  id: number | null;
  language: string | null;
  told?: string[];
}

export interface Status {
  /** The last time the whole list was checked. */
  checked: string | null;
  projects: Record<string, ProjectStatus>;
  /** By owner/name#number. */
  tasks: Record<string, TaskStatus>;
}

/** No names of people in here. */
export interface FinishedTask {
  date: string;
  issue: string;
  /** `not merged` is a PR that was closed without being merged. The task itself may still be on the list. */
  result: 'merged' | 'closed' | 'not merged';
  pr: string | null;
  through_list: boolean;
}

const read = <T>(path: string, empty: T): T => (existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as T) : empty);

export const readStatus = (root: string): Status => ({
  ...{ checked: null, projects: {}, tasks: {} },
  ...read<Partial<Status>>(join(root, STATUS_FILE), {}),
});
export const readHistory = (root: string): FinishedTask[] => read(join(root, HISTORY_FILE), []);

function write(root: string, file: string, text: string): void {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), text);
}

const sorted = <T>(record: Record<string, T>): Record<string, T> =>
  Object.fromEntries(Object.entries(record).sort(([a], [b]) => a.localeCompare(b, 'en')));

export function writeStatus(root: string, status: Status): void {
  const { checked, projects, tasks } = status;
  write(root, STATUS_FILE, `${JSON.stringify({ checked, projects: sorted(projects), tasks: sorted(tasks) }, null, 2)}\n`);
}

/** One line for each task, so that a change is easy to read. */
export function writeHistory(root: string, history: FinishedTask[]): void {
  const lines = history.map((line) => `  ${JSON.stringify(line)}`).join(',\n');
  write(root, HISTORY_FILE, history.length === 0 ? '[]\n' : `[\n${lines}\n]\n`);
}
