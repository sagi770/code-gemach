import { liveClaim, workingAssignees } from '../claims.js';
import { LIMITS } from '../constants.js';
import type { LoadedTask } from '../entries/types.js';
import { error, type Finding } from '../findings.js';
import { type CommentFacts, isMaintainer, type IssueFacts, type PullRequestFacts, sameName, type TaskFacts } from '../github/facts.js';
import { formatDate } from '../text/dates.js';
import { containsQuote } from '../text/quotes.js';
import { characters, realText } from '../text/realtext.js';

const NOT_READY = [
  'blocked', 'on hold', 'needs triage', 'pending triage', 'needs info', 'needs information', 'information needed', 'needs repro', 'needs reproduction',
  'needs discussion', 'discussion', 'question', 'duplicate', 'invalid', 'wontfix', 'epic', 'tracking',
];
const squeeze = (label: string): string => label.toLowerCase().replace(/[\s\-_'’]+/g, '');
const NOT_READY_SQUEEZED = new Set(NOT_READY.map(squeeze));
/** Some projects write a group in front: `status: blocked`, `status/blocked`. */
const isNotReady = (label: string): boolean => [label, label.split(/[:/]/).at(-1) ?? ''].some((part) => NOT_READY_SQUEEZED.has(squeeze(part)));

export const maintainerComments = (issue: IssueFacts): CommentFacts[] => issue.comments.filter((c) => isMaintainer(c.association) && !c.author?.isBot);
export const relevantPullRequests = (task: LoadedTask, issue: IssueFacts): PullRequestFacts[] =>
  issue.pullRequests.filter((pr) => !task.entry.unrelated_prs.includes(pr.number));

export const LOCKED = 'This issue is locked, so nobody could claim it.';

/** Section 10, D1 to D4: whether someone could start on this issue today. */
function checkFree(task: LoadedTask, issue: IssueFacts, now: Date): Finding[] {
  const at = { file: task.path, line: task.line('issue') };
  const link = task.entry.issue;
  if (!issue.isOpen) return [error('D1', `${link} is closed${issue.closedAt ? ` since ${formatDate(issue.closedAt)}` : ''}.`, at)];

  const findings: Finding[] = [];
  if (issue.locked) findings.push(error('D2', LOCKED, at));
  const busy = (who: string, when: string): Finding => error('D3', `Someone is already working on this: ${who}, ${when}.`, at);
  const claim = liveClaim(issue, now);
  const [assigned] = workingAssignees(issue);
  if (claim) findings.push(busy(claim.login, `until ${formatDate(claim.until)}`));
  else if (assigned) {
    const since = Object.entries(issue.assignedAt).find(([login]) => sameName(login, assigned))?.[1];
    findings.push(busy(assigned, since ? `assigned on ${formatDate(since)}` : 'assigned by the project'));
  }
  for (const pr of relevantPullRequests(task, issue).filter((p) => p.state === 'OPEN')) {
    findings.push(error('D4', `PR #${pr.number} is open and ${pr.relation} this issue. If it is about something else, add ${pr.number} to unrelated_prs and explain in this PR.`, at));
  }
  return findings;
}

/** Section 10, D5 to D9: whether the issue is described well enough and wanted. The daily check repeats these. */
export function checkReady(task: LoadedTask, issue: IssueFacts): Finding[] {
  const at = (field: string) => ({ file: task.path, line: task.line(field) });
  const findings: Finding[] = [];
  const label = issue.labels.find(isNotReady);
  if (label) findings.push(error('D5', `This issue is labelled "${label}", so the project doesn't see it as ready.`, at('issue')));
  if (issue.author?.isBot) findings.push(error('D6', 'A bot opened this issue.', at('issue')));

  const answers = maintainerComments(issue);
  const n = characters([issue.body, ...answers.map((c) => c.body)].map(realText).filter(Boolean).join(' '));
  if (n < LIMITS.realTextCharacters) {
    findings.push(error('D7', `This issue has ${n} characters of real text and we need ${LIMITS.realTextCharacters}. We don't count template headings, quoted lines, images and links. Ask the project to add detail to the issue itself.`, at('issue')));
  }
  if (![issue.title, issue.body, ...answers.map((c) => c.body)].some((text) => containsQuote(text, task.entry.expected_quote))) {
    findings.push(error('D8', "expected_quote isn't in the issue. Copy the exact words that say what the right result is. If no words say that, the issue isn't ready for the list.", at('expected_quote')));
  }
  if (task.entry.kind === 'feature' && !isMaintainer(issue.association) && answers.length === 0) {
    findings.push(error('D9', 'This feature was asked for by someone outside the project, and no maintainer has answered in the issue.', at('kind')));
  }
  return findings;
}

/** An entry that is already on the list skips D1 to D4, because the daily check handles those. */
export function checkIssue(task: LoadedTask, facts: TaskFacts, { now, isNew }: { now: Date; isNew: boolean }): Finding[] {
  const { issue } = facts;
  if (!issue) {
    if (!isNew) return [];
    const why = facts.isPullRequest ? 'is a PR, not an issue' : facts.movedTo ? `is in another repository now: ${facts.movedTo}` : "doesn't exist";
    return [error('D1', `${task.entry.issue} ${why}.`, { file: task.path, line: task.line('issue') })];
  }
  const free = isNew ? checkFree(task, issue, now) : [];
  return free.some((f) => f.check === 'D1') ? free : [...free, ...checkReady(task, issue)];
}
