import { checkConsentScope } from '../checks/consent.js';
import { checkReady, LOCKED, maintainerComments, relevantPullRequests } from '../checks/issue.js';
import { checkUnderParent } from '../checks/parent.js';
import { hasClaimed, liveClaim, workingAssignees } from '../claims.js';
import { DAY, HOUR, LIMITS, LIST_OWNER, LIST_URL } from '../constants.js';
import type { LoadedProject, LoadedTask } from '../entries/types.js';
import { type IssueFacts, type LastWords, type PullRequestFacts, sameName, type TaskFacts } from '../github/facts.js';
import type { FinishedTask, TaskStatus } from '../state.js';

export interface TaskInput {
  task: LoadedTask;
  project: LoadedProject;
  facts: TaskFacts;
  /** Why the whole project is hidden, or null. It goes into `status.json`, so it names no people. */
  projectProblem: string | null;
  /** For each open PR: when its author and its maintainers last did something there. */
  lastWords: Map<number, LastWords>;
  previous: TaskStatus | undefined;
  history: FinishedTask[];
  now: Date;
}

/** Something that Sagi has to look at. It is told once, as long as it stays true. */
export interface Problem { key: string; text: string }
export interface News { text: string; link: string }

export interface Decision {
  /** Null when the task is done and its file should go. */
  status: TaskStatus | null;
  /** Whether it takes one of the project's places (`max_active`). */
  isActive: boolean;
  problems: Problem[];
  news: News[];
  finished: FinishedTask[];
}

/** Section 13: what the daily check does with one task, after GitHub answered about it. */
export function decideTask(input: TaskInput): Decision {
  const { task, facts, previous, now } = input;
  const { issue } = facts;
  const checked = now.toISOString();
  const finished = issue ? finishedPullRequests(input, issue) : [];

  if (issue && !issue.isOpen) {
    return { status: null, isActive: false, problems: [], news: [], finished: [...finished, ...closed(input, issue, finished)] };
  }

  const work = issue ? currentWork(input, issue) : { isActive: false, problems: [] };
  const news = issue ? maintainerNews(task, issue, previous) : [];
  const decision = (status: Omit<TaskStatus, 'checked'>, problems: Problem[], isActive = work.isActive): Decision => ({ status: { ...status, checked }, isActive, problems, news, finished });

  if (input.projectProblem) return decision({ state: 'paused', reason: input.projectProblem }, []);
  const [reason, ...others] = taskProblems(input);
  if (reason) {
    const problems = [reason, ...others].map((p) => ({ key: p.key, text: `${p.text} The task is hidden until this is solved.` }));
    return decision({ state: 'paused', reason: reason.text }, [...problems, ...work.problems]);
  }
  if (work.status?.state === 'in review') return decision(work.status, work.problems);
  const merged = issue && relevantPullRequests(task, issue).find((pr) => pr.state === 'MERGED');
  if (merged) {
    const text = `PR ${merged.number} was merged and the issue is still open. If the work is done, delete ${task.path}. If it isn't, add ${merged.number} to unrelated_prs in that file, and the task is available again.`;
    return decision({ state: 'merged', link: merged.url }, [{ key: `merged ${merged.number}`, text }], false);
  }
  return decision(work.status ?? { state: 'available' }, work.problems);
}

function taskProblems({ task, project, facts: { issue, isPullRequest, movedTo } }: TaskInput): Problem[] {
  if (!issue) {
    const text = isPullRequest ? 'The link leads to a PR and not to an issue.' : movedTo ? 'The issue moved to another repository.' : "The issue doesn't exist any more.";
    return [{ key: 'D1', text }];
  }
  return [
    ...(issue.locked ? [{ key: 'D2', text: LOCKED }] : []),
    ...[...checkReady(task, issue), ...checkConsentScope(project, issue, {}), ...checkUnderParent(project, issue, {})].map((f) => ({ key: f.check, text: f.message })),
  ];
}

interface Work { status?: Omit<TaskStatus, 'checked'>; isActive: boolean; problems: Problem[] }

/** Who is on the task now: an open PR first, then a claim, then someone who was assigned. */
function currentWork({ task, lastWords, now }: TaskInput, issue: IssueFacts): Work {
  const isOld = (time: string): boolean => now.getTime() - new Date(time).getTime() > LIMITS.silentDays * DAY;
  const claim = liveClaim(issue, now);
  const open = relevantPullRequests(task, issue).filter((pr) => pr.state === 'OPEN');
  if (open.length > 0) {
    const isSilent = ({ number }: PullRequestFacts): boolean => {
      const words = lastWords.get(number);
      return !!words?.lastByMaintainer && words.lastByMaintainer > words.lastByContributor && isOld(words.lastByMaintainer);
    };
    const shown = open.find((pr) => pr.relation === 'links to') ?? open[0];
    const problems = open.filter(isSilent).map(({ number }) => ({
      key: `silent ${number}`,
      text: `The person who opened PR ${number} hasn't answered a maintainer for ${LIMITS.silentDays} days, so the task doesn't count toward the project's limit any more. Only the maintainers can close the PR.`,
    }));
    return { status: { state: 'in review', link: shown?.url ?? issue.url }, isActive: !open.every(isSilent) || claim !== null, problems };
  }
  if (claim) return { status: { state: 'claimed', link: claim.url, until: claim.until.toISOString() }, isActive: true, problems: [] };

  const assigned = workingAssignees(issue);
  if (assigned.length === 0) return { isActive: false, problems: [] };
  const isActive = assigned.some((login) => !isOld(lastSign(issue, login)));
  const text = `Someone was assigned to this issue and has shown nothing for ${LIMITS.silentDays} days, so the task doesn't count toward the project's limit any more. Only the maintainers can remove the assignment.`;
  return { status: { state: 'claimed', link: issue.url }, isActive, problems: isActive ? [] : [{ key: 'silent', text }] };
}

/** The last time that someone who was assigned did anything we can see. */
function lastSign(issue: IssueFacts, login: string): string {
  const assigned = Object.entries(issue.assignedAt).find(([name]) => sameName(name, login))?.[1] ?? issue.createdAt;
  const own = [...issue.comments.filter((c) => sameName(c.author?.login, login)), ...issue.pullRequests.filter((pr) => sameName(pr.author, login))];
  return [assigned, ...own.map((x) => x.createdAt)].sort().at(-1) ?? assigned;
}

function maintainerNews(task: LoadedTask, issue: IssueFacts, previous: TaskStatus | undefined): News[] {
  if (!previous) return [];
  return maintainerComments(issue)
    .filter((c) => c.createdAt > previous.checked && !sameName(c.author?.login, LIST_OWNER))
    .map((c) => ({ text: `A maintainer wrote in the issue. If they'd rather not have this work, delete ${task.path}.`, link: c.url }));
}

/** Came through the list: its author claimed the issue the way our skill does, or its text links to us. */
const isThroughList = (pr: PullRequestFacts, issue: IssueFacts): boolean =>
  hasClaimed(issue, pr.author) || pr.body.toLowerCase().includes(LIST_URL.replace('https://', '').toLowerCase());

const day = (time: string | Date): string => new Date(time).toISOString().slice(0, 10);
const isKnown = (history: FinishedTask[], pr: string, result: FinishedTask['result']): boolean => history.some((line) => line.pr === pr && line.result === result);

/** PRs that ended since the last run while the issue stayed open. Each one is written down once. */
function finishedPullRequests({ task, previous, history, now }: TaskInput, issue: IssueFacts): FinishedTask[] {
  return relevantPullRequests(task, issue).flatMap((pr): FinishedTask[] => {
    const through_list = isThroughList(pr, issue);
    const line = { date: day(pr.closedAt ?? now), issue: task.entry.issue, pr: pr.url, through_list };
    if (pr.state === 'MERGED' && through_list && issue.isOpen && !isKnown(history, pr.url, 'merged')) return [{ ...line, result: 'merged' }];
    const wasSeen = previous?.state === 'in review' && previous.link === pr.url;
    if (pr.state === 'CLOSED' && (through_list || wasSeen) && !isKnown(history, pr.url, 'not merged')) return [{ ...line, result: 'not merged' }];
    return [];
  });
}

/** The line in the history for an issue that was closed. */
function closed({ task, history, now }: TaskInput, issue: IssueFacts, finished: FinishedTask[]): FinishedTask[] {
  const merged = relevantPullRequests(task, issue).filter((pr) => pr.state === 'MERGED');
  // Later PRs often mention an old issue. One that only mentions it counts when it was merged before the issue was closed.
  const isBefore = (pr: PullRequestFacts): boolean => !!pr.closedAt && !!issue.closedAt && new Date(pr.closedAt).getTime() <= new Date(issue.closedAt).getTime() + HOUR;
  const pr = merged.find((p) => isThroughList(p, issue)) ?? merged.find((p) => p.relation === 'links to') ?? merged.find(isBefore);
  if (pr && isKnown([...history, ...finished], pr.url, 'merged')) return [];
  return [{
    date: day(issue.closedAt ?? now),
    issue: task.entry.issue,
    result: pr ? 'merged' : 'closed',
    pr: pr?.url ?? null,
    through_list: pr ? isThroughList(pr, issue) : false,
  }];
}
