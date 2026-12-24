import type { LoadedProject, LoadedTask } from '../entries/types.js';
import { type Finding, warning } from '../findings.js';
import { isMaintainer, type LicenseFile, type RepoFacts, type TaskFacts } from '../github/facts.js';
import { readLicense } from '../text/mit.js';
import { calendarWords } from '../text/words.js';
import { maintainerComments, relevantPullRequests } from './issue.js';
import { YEAR } from './project.js';

const age = (since: string, now: Date): number => now.getTime() - new Date(since).getTime();
const numbers = (list: number[]): string => list.map((n) => `#${n}`).join(', ');

/** What CI can't decide about a project. Sagi's skill looks into each of these. */
export function projectWarnings(project: LoadedProject, facts: RepoFacts, license: LicenseFile | null | undefined, now: Date): Finding[] {
  const say = (message: string): Finding => warning('W', message, { file: project.path, line: project.line('repo') });
  const findings: Finding[] = [];
  if (facts.pushedAt && age(facts.pushedAt, now) > YEAR / 2) findings.push(say('Nothing was pushed to the project in the last 6 months.'));
  const extra = license ? readLicense(license.text).extra : null;
  if (extra) findings.push(say(`The license file contains more than the MIT text: ${extra.slice(0, 200)}`));
  if (license?.other) findings.push(say(`The project also has another license: ${license.other.slice(0, 100)}.`));
  return findings;
}

/** What CI can't decide about a task. */
export function taskWarnings(task: LoadedTask, { issue }: TaskFacts, now: Date): Finding[] {
  if (!issue) return [];
  const say = (message: string, field = 'issue'): Finding => warning('W', message, { file: task.path, line: task.line(field) });
  const { entry } = task;
  const findings: Finding[] = [];
  const pullRequests = relevantPullRequests(task, issue);
  const inState = (state: string): number[] => pullRequests.filter((pr) => pr.state === state).map((pr) => pr.number);

  if (entry.kind === 'bug' && !isMaintainer(issue.association) && maintainerComments(issue).length === 0) {
    findings.push(say('Nobody from the project has reacted to this bug report.'));
  }
  const [closed, merged] = [inState('CLOSED'), inState('MERGED')];
  if (closed.length > 0) findings.push(say(`An earlier PR for this issue was closed without being merged: ${numbers(closed)}.`));
  if (merged.length > 0) findings.push(say(`A merged PR mentions this issue: ${numbers(merged)}. It may already be solved.`));
  if (entry.unrelated_prs.length > 0) findings.push(say(`unrelated_prs has numbers in it: ${entry.unrelated_prs.join(', ')}.`, 'unrelated_prs'));
  const words = entry.touches === 'none' ? calendarWords(`${issue.title}\n${issue.body}`) : [];
  if (words.length > 0) findings.push(say(`The issue uses words from the calendar or halacha (${words.slice(0, 6).join(', ')}), but touches is none.`, 'touches'));
  if (age(issue.createdAt, now) > 2 * YEAR) findings.push(say('The issue is older than two years.'));
  return findings;
}
