import { checkConsent } from '../checks/consent.js';
import { relevantPullRequests } from '../checks/issue.js';
import { checkParentIsOpen } from '../checks/parent.js';
import { checkProject, isUnwanted } from '../checks/project.js';
import { DAY, PROJECTS } from '../constants.js';
import { type Entries, setBrokenAside } from '../entries/repository.js';
import { type LoadedProject, type LoadedTask, type ProjectEntry, taskKey } from '../entries/types.js';
import type { Finding } from '../findings.js';
import { aFewAtATime, type GitHub, GitHubUnavailable } from '../github/client.js';
import { type ConsentFacts, fetchConsent } from '../github/consent.js';
import { fetchLicense, fetchPullRequest, fetchTask, type IssueFacts, type LastWords, type LicenseFile, type RepoFacts, type TaskFacts } from '../github/facts.js';
import type { FinishedTask, Status, TaskStatus } from '../state.js';
import { formatDate } from '../text/dates.js';
import { type Decision, decideTask, type Problem } from './decide.js';

/** What the daily check asks GitHub. */
export interface Source {
  task(repo: string, number: number): Promise<TaskFacts>;
  license(repo: string): Promise<LicenseFile | null>;
  consent(project: ProjectEntry, facts: RepoFacts): Promise<ConsentFacts>;
  lastWords(repo: string, number: number): Promise<LastWords | null>;
}

export const fromGitHub = (gh: GitHub): Source => ({
  task: (repo, number) => fetchTask(gh, repo, number),
  license: (repo) => fetchLicense(gh, repo),
  consent: (project, facts) => fetchConsent(gh, project.consent.url, facts, project.repo),
  lastWords: (repo, number) => fetchPullRequest(gh, repo, number),
});

/** One line for Sagi. */
export interface Message { repo: string; task?: string; issue?: string; text: string; link?: string }

export interface DailyResult {
  status: Status;
  history: FinishedTask[];
  /** The files of finished tasks. */
  remove: string[];
  messages: Message[];
}

/** After this many days without an answer about a task, Sagi is told. */
const DAYS_WITHOUT_ANSWER = 3;
const HIDDEN = 'All its tasks are hidden until this is solved.';
/** What the skill tells a contributor who comes with a direct link. The messages for Sagi can name people, and `status.json` can't. */
const REASONS: Record<string, string> = {
  files: 'There is a mistake in its files on the list.',
  id: 'There is a different project under this name now.',
  A4: 'The project has a new name, and the list has to be updated.',
  B1: 'The project is archived, private or gone, or its issues are turned off.',
  B2: "The project isn't under the MIT license any more.",
  B3: "The project doesn't take PRs from everyone any more.",
  B4: 'Nothing was pushed to the project in the last 12 months.',
  B5: 'The project asked not to be listed.',
  C1: "The project's agreement isn't where it was any more.",
  C2: "The project's agreement isn't where it was any more.",
  C3: 'The person who agreed to be listed is not shown as a maintainer any more.',
  D10: "The issue above all the project's tasks is closed.",
};
const reasonFor = ({ key }: Problem): string => REASONS[key] ?? 'The project has a problem that Sagi has to solve.';

/** Section 13. Reads nothing but its input and what `source` answers, and writes nothing. */
export async function runDaily(
  source: Source, entries: Entries, state: { status: Status; history: FinishedTask[] }, doNotList: string[], now: Date,
): Promise<DailyResult> {
  const before = state.status;
  const result: DailyResult = { status: { checked: before.checked, projects: {}, tasks: {} }, history: [...state.history], remove: [], messages: [] };
  let [asked, answered] = [0, 0];

  /** Undefined means that GitHub didn't answer. Then nothing changes, and the next run asks again. */
  async function ask<T>(question: Promise<T>): Promise<T | undefined> {
    asked++;
    try {
      const answer = await question;
      answered++;
      return answer;
    } catch (e) {
      if (!(e instanceof GitHubUnavailable)) throw e;
      return undefined;
    }
  }

  const { whole, broken } = setBrokenAside(entries);
  for (const [folder, mistake] of broken) hide(folder.slice(PROJECTS.length + 1), mistake);
  // One project after the other, so that we never send GitHub many questions at once.
  for (const project of whole.projects) {
    const tasks = whole.tasks.filter((t) => t.entry.repo === project.entry.repo);
    if (tasks.length > 0) await checkOne(project, tasks);
  }
  if (answered > 0 || asked === 0) result.status.checked = now.toISOString();
  return result;

  /** Apart from the state, what we knew about the tasks stays, for the day that the mistake is corrected. */
  function hide(repo: string, mistake: Finding): void {
    const old = before.projects[repo];
    if (!old?.told?.includes('files')) result.messages.push({ repo, text: `There is a mistake in the files of this project: ${mistake.message} ${HIDDEN}` });
    result.status.projects[repo] = { ...(old ?? { id: null, language: null }), told: ['files'] };
    for (const [key, task] of Object.entries(before.tasks)) if (key.startsWith(`${repo}#`)) result.status.tasks[key] = { ...task, state: 'paused', reason: REASONS['files'] };
  }

  async function checkOne(project: LoadedProject, tasks: LoadedTask[]): Promise<void> {
    const { repo } = project.entry;
    const old = before.projects[repo];
    const answers = await aFewAtATime(tasks, async (task) => ({ task, facts: await ask(source.task(repo, task.entry.number)) }));
    const known = answers.find((a) => a.facts?.repo)?.facts ?? answers.find((a) => a.facts)?.facts;
    const isAnother = !!known?.repo && typeof old?.id === 'number' && old.id !== known.repo.id;
    const problems = known && (isAnother ? [{ key: 'id', text: `${repo} is a different repository now, with the same name.` }] : await projectProblems(project, known.repo, answers.map((a) => a.facts?.issue)));

    if (!known || !problems) {
      if (old) result.status.projects[repo] = old;
      for (const task of tasks) keep(task);
      return;
    }
    for (const p of problems) if (!old?.told?.includes(p.key)) result.messages.push({ repo, text: `${p.text} ${HIDDEN}` });
    result.status.projects[repo] = {
      id: isAnother ? old.id : (known.repo?.id ?? old?.id ?? null),
      language: known.repo?.language ?? old?.language ?? null,
      ...told(problems),
    };

    let active = 0;
    const free: TaskStatus[] = [];
    for (const { task, facts } of answers) {
      const lastWords = facts && !isAnother ? await askLastWords(task, facts) : new Map<number, LastWords>();
      if (!facts || !lastWords) {
        if (keep(task)) active++;
        continue;
      }
      const seen = isAnother ? { ...facts, issue: null } : facts;
      const decision = decideTask({
        task, project, facts: seen, projectProblem: problems[0] ? reasonFor(problems[0]) : null, lastWords, previous: before.tasks[taskKey(task.entry)], history: result.history, now,
      });
      if (decision.isActive) active++;
      const status = record(task, decision);
      if (status?.state === 'available') free.push(status);
    }
    if (active >= project.entry.max_active) for (const status of free) status.state = 'waiting';
  }

  /** Checks B and C again, and the part of D10 that all the tasks share. */
  async function projectProblems(project: LoadedProject, facts: RepoFacts | null, issues: (IssueFacts | null | undefined)[]): Promise<Problem[] | undefined> {
    const { repo } = project.entry;
    if (!facts || isUnwanted(repo, doNotList)) return checkProject(project, facts, undefined, doNotList, now).map((f) => ({ key: f.check, text: f.message }));
    const [license, consent] = await Promise.all([ask(source.license(repo)), ask(source.consent(project.entry, facts))]);
    if (license === undefined || consent === undefined) return undefined;
    return [...checkProject(project, facts, license, doNotList, now), ...checkConsent(project, facts, consent), ...checkParentIsOpen(project, issues)]
      .filter((f) => f.severity === 'error')
      .map((f) => ({ key: f.check, text: f.check === 'A4' ? `${repo} is now called ${facts.name}. Rename its folder, and the repo and issue fields.` : f.message }));
  }

  async function askLastWords(task: LoadedTask, facts: TaskFacts): Promise<Map<number, LastWords> | undefined> {
    const words = new Map<number, LastWords>();
    for (const pr of facts.issue ? relevantPullRequests(task, facts.issue).filter((p) => p.state === 'OPEN') : []) {
      const answer = await ask(source.lastWords(task.entry.repo, pr.number));
      if (answer === undefined) return undefined;
      if (answer) words.set(pr.number, answer);
    }
    return words;
  }

  function record(task: LoadedTask, { status, problems, news, finished }: Decision): TaskStatus | null {
    const key = taskKey(task.entry);
    result.history.push(...finished);
    if (!status) {
      result.remove.push(task.path);
      return null;
    }
    const old = before.tasks[key]?.told ?? [];
    for (const p of problems) if (!old.includes(p.key)) result.messages.push(about(task, p.text));
    for (const n of news) result.messages.push({ ...about(task, n.text), link: n.link });
    return (result.status.tasks[key] = { ...status, ...told(problems) });
  }

  /** GitHub didn't answer about this task: it stays as it was. Returns whether it takes one of the project's places. */
  function keep(task: LoadedTask): boolean {
    const key = taskKey(task.entry);
    const old = before.tasks[key];
    if (!old) return false;
    const isLong = now.getTime() - new Date(old.checked).getTime() > DAYS_WITHOUT_ANSWER * DAY;
    if (isLong && !old.told?.includes('no answer')) {
      result.messages.push(about(task, `GitHub hasn't answered about this task since ${formatDate(old.checked)}, so the list shows what was true then.`));
      result.status.tasks[key] = { ...old, told: [...(old.told ?? []), 'no answer'] };
    } else {
      result.status.tasks[key] = old;
    }
    return ['claimed', 'in review'].includes(old.state) && !old.told?.some((k) => k.startsWith('silent'));
  }
}

const told = (problems: Problem[]): { told?: string[] } => (problems.length > 0 ? { told: [...new Set(problems.map((p) => p.key))] } : {});
const about = (task: LoadedTask, text: string): Message => ({ repo: task.entry.repo, task: task.entry.title.en, issue: task.entry.issue, text });
