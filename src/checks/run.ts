import type { Change } from '../entries/changes.js';
import { sortChanges } from '../entries/changes.js';
import { type Entries, folderOf } from '../entries/repository.js';
import type { LoadedProject, LoadedTask } from '../entries/types.js';
import { error, type Finding, inOrder } from '../findings.js';
import { aFewAtATime, type GitHub, GitHubUnavailable } from '../github/client.js';
import { fetchConsent } from '../github/consent.js';
import { fetchLicense, fetchTask, type RepoFacts, type TaskFacts } from '../github/facts.js';
import { checkConsent, checkConsentScope } from './consent.js';
import { checkIssue } from './issue.js';
import { checkParentIsOpen, checkUnderParent } from './parent.js';
import { checkProject, isUnwanted } from './project.js';
import { projectWarnings, taskWarnings } from './warnings.js';

/** Which entries to check, and which of them are new. */
export interface Selection {
  /** Such as projects/owner/name. */
  folders: string[];
  isSelected(entry: { path: string }): boolean;
  isNew(task: LoadedTask): boolean;
}

/** Whole folders, for the check at home. `listed` are the files that the list already has: a task among them may be in work. */
export const selectFolders = (folders: string[], listed: string[]): Selection => ({ folders, isSelected: () => true, isNew: (t) => !listed.includes(t.path) });

export function selectChanges(changes: Change[]): Selection {
  const status = new Map(changes.map((c) => [c.path, c.status]));
  // When a project gets a new name its folder does too, and then the tasks in it only look new.
  const gone = new Set(changes.filter((c) => c.status === 'D').map((c) => c.path.split('/').at(-1)));
  return { folders: sortChanges(changes).folders, isSelected: (t) => status.has(t.path), isNew: (t) => status.get(t.path) === 'A' && !gone.has(t.path.split('/').at(-1)) };
}

/** GitHub's repository facts come with every issue. A project without tasks is asked for its first number, whatever that is. */
export const fetchRepo = async (gh: GitHub, repo: string): Promise<RepoFacts | null> => (await fetchTask(gh, repo, 1)).repo;

export async function runChecks(gh: GitHub, entries: Entries, selection: Selection, doNotList: string[], now: Date): Promise<Finding[]> {
  const findings = entries.findings.filter((f) => !f.file || selection.folders.some((folder) => f.file === folder || f.file?.startsWith(`${folder}/`)));

  /** Asks GitHub. A question that gets no answer becomes one finding, and the other checks go on. */
  async function ask<T>(question: Promise<T>): Promise<T | undefined> {
    try {
      return await question;
    } catch (e) {
      if (!(e instanceof GitHubUnavailable)) throw e;
      if (!findings.some((f) => f.message === e.message)) findings.push(error('GitHub', e.message));
      return undefined;
    }
  }

  async function checkFolder(folder: string): Promise<void> {
    const project = entries.projects.find((p) => folderOf(p.path) === folder);
    const tasks = entries.tasks.filter((t) => folderOf(t.path) === folder && selection.isSelected(t));
    if (project && isUnwanted(project.entry.repo, doNotList)) {
      findings.push(...checkProject(project, null, undefined, doNotList, now));
      return;
    }
    const answers = await aFewAtATime(tasks, async (task) => ({ task, facts: await ask(fetchTask(gh, task.entry.repo, task.entry.number)) }));
    for (const { task, facts } of answers) if (facts?.repo) findings.push(...aboutTask(task, facts, project));
    if (project?.entry.parent_issue) {
      // Another issue above the tasks says something new about each of them, also about those that didn't change.
      const others = selection.isSelected(project) ? entries.tasks.filter((t) => folderOf(t.path) === folder && !tasks.includes(t)) : [];
      const more = await aFewAtATime(others, async (task) => ({ task, facts: await ask(fetchTask(gh, task.entry.repo, task.entry.number)) }));
      for (const { task, facts } of more) if (facts?.issue) findings.push(...checkUnderParent(project, facts.issue, { file: task.path, line: task.line('issue') }));
      findings.push(...checkParentIsOpen(project, [...answers, ...more].map((a) => a.facts?.issue)));
    }
    if (project) await aboutProject(project, answers.map((a) => a.facts).find((f) => f !== undefined), tasks.length > 0);
  }

  function aboutTask(task: LoadedTask, facts: TaskFacts, project: LoadedProject | undefined): Finding[] {
    const at = { file: task.path, line: task.line('issue') };
    const scope = project && facts.issue ? [...checkConsentScope(project, facts.issue, at), ...checkUnderParent(project, facts.issue, at)] : [];
    return [...checkIssue(task, facts, { now, isNew: selection.isNew(task) }), ...scope, ...taskWarnings(task, facts, now)];
  }

  async function aboutProject(project: LoadedProject, known: TaskFacts | undefined, hasTasks: boolean): Promise<void> {
    const { repo, consent } = project.entry;
    const license = ask(fetchLicense(gh, repo));
    const facts = known ? known.repo : hasTasks ? undefined : await ask(fetchRepo(gh, repo));
    if (facts === undefined) return void (await license);
    findings.push(...checkProject(project, facts, facts ? await license : undefined, doNotList, now));
    if (!facts) return void (await license);
    findings.push(...projectWarnings(project, facts, await license, now));
    const words = await ask(fetchConsent(gh, consent.url, facts, repo));
    if (words) findings.push(...checkConsent(project, facts, words));
  }

  await Promise.all(selection.folders.map(checkFolder));
  return inOrder(findings);
}
