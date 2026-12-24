import { checkIssue } from '../../src/checks/issue.js';
import { taskWarnings } from '../../src/checks/warnings.js';
import { parseTask } from '../../src/entries/parse.js';
import type { IssueFacts, RepoFacts, TaskFacts } from '../../src/github/facts.js';
import { TORAH_FOLDER, TORAH_TASK, edit } from '../helpers/entries.js';
import { BODY, claim, comment, daysAgo, NOW, pullRequest, taskFacts } from '../helpers/facts.js';

const LINK = 'https://github.com/example-owner/hebrew-dates/issues/1';
const load = (text = TORAH_TASK) => {
  const { loaded } = parseTask(text, `${TORAH_FOLDER}/issue-1.yml`);
  if (!loaded) throw new Error('broken test entry');
  return loaded;
};
const run = (facts: TaskFacts, text = TORAH_TASK, isNew = true) => checkIssue(load(text), facts, { now: NOW, isNew }).map((f) => `${f.check} ${f.message}`);
const issue = (over: Partial<IssueFacts> = {}, text = TORAH_TASK, repo: Partial<RepoFacts> = {}) => run(taskFacts(over, repo), text);
const boss = { association: 'OWNER' };
const outsider = { author: { login: 'dana', isBot: false }, association: 'NONE' };
const FEATURE = edit(TORAH_TASK, 'kind: bug', 'kind: feature');

it('an issue that is fine', () => {
  expect(issue()).toEqual([]);
  expect(issue({}, FEATURE)).toEqual([]);
});

it('D1 open', () => {
  expect(run({ ...taskFacts(), issue: null })).toEqual([`D1 ${LINK} doesn't exist.`]);
  expect(run({ ...taskFacts(), issue: null, isPullRequest: true })).toEqual([`D1 ${LINK} is a PR, not an issue.`]);
  expect(issue({ isOpen: false, closedAt: '2026-12-20T00:00:00Z' })).toEqual([`D1 ${LINK} is closed since 20 December 2026.`]);
  expect(run({ ...taskFacts(), issue: null, movedTo: 'https://github.com/example-owner/another/issues/5' })).toEqual([
    `D1 ${LINK} is in another repository now: https://github.com/example-owner/another/issues/5.`,
  ]);
});

it('D2 unlocked', () => {
  expect(issue({ locked: true })).toEqual(['D2 This issue is locked, so nobody could claim it.']);
});

it('D3 free', () => {
  expect(issue({ comments: [claim('dana', 2)] })).toEqual(['D3 Someone is already working on this: dana, until 30 December 2026.']);
  expect(issue({ comments: [claim('dana', 9)] })).toEqual([]);
  expect(issue({ assignees: ['dana'], assignedAt: { dana: daysAgo(3) } })).toEqual([
    'D3 Someone is already working on this: dana, assigned on 24 December 2026.',
  ]);
  expect(issue({ assignees: ['dana'] })).toEqual(['D3 Someone is already working on this: dana, assigned by the project.']);
  expect(issue({ assignees: ['dana'], assignedAt: { dana: daysAgo(3) }, comments: [comment('dana', 'x\n<!-- code-gemach:released -->')] })).toEqual([]);
});

it('D4 no PR', () => {
  expect(issue({ pullRequests: [pullRequest(9)] })).toEqual([
    'D4 PR #9 is open and links to this issue. If it is about something else, add 9 to unrelated_prs and explain in this PR.',
  ]);
  expect(issue({ pullRequests: [pullRequest(9, { relation: 'mentions' })] })).toEqual([
    'D4 PR #9 is open and mentions this issue. If it is about something else, add 9 to unrelated_prs and explain in this PR.',
  ]);
  expect(issue({ pullRequests: [pullRequest(9)] }, `${TORAH_TASK}unrelated_prs: [9]\n`)).toEqual([]);
  expect(issue({ pullRequests: [pullRequest(9, { state: 'CLOSED' }), pullRequest(8, { state: 'MERGED' })] })).toEqual([]);
});

it('D5 ready', () => {
  expect(issue({ labels: ['Needs-Triage'] })).toEqual(['D5 This issue is labelled "Needs-Triage", so the project doesn\'t see it as ready.']);
  for (const label of ['blocked', 'On Hold', 'needs info', 'information needed', 'needs_repro', "won't fix", 'wontfix', 'Epic', 'status: blocked']) {
    expect(issue({ labels: [label] })).toHaveLength(1);
  }
  expect(issue({ labels: ['bug', 'help wanted', 'good first issue', 'unblocked', 'tracking-pixel'] })).toEqual([]);
});

it('D6 by a person', () => {
  expect(issue({ author: { login: 'renovate', isBot: true }, ...boss })).toEqual(['D6 A bot opened this issue.']);
  expect(issue({ author: null })).toEqual([]);
});

it('D7 detailed', () => {
  const short = 'Too short. the same results returned for `אדר א` and `אדר ב` without a geresh';
  const message = (n: number) =>
    `D7 This issue has ${n} characters of real text and we need 600. We don't count template headings, quoted lines, images and links. Ask the project to add detail to the issue itself.`;
  expect(issue({ body: short })).toEqual([message(73)]);
  const long = 'y'.repeat(600);
  expect(issue({ body: short, comments: [comment('example-owner', long, boss)] })).toEqual([]);
  expect(issue({ body: short, comments: [comment('dana', long)] })).toEqual([message(73)]);
  expect(issue({ body: `${short}\n## ${long}\n> ${long}` })).toEqual([message(73)]);
});

it('D8 right result', () => {
  const body = 'z'.repeat(700);
  const message = "D8 expected_quote isn't in the issue. Copy the exact words that say what the right result is. If no words say that, the issue isn't ready for the list.";
  const words = 'the same results returned for "אדר א" and "אדר ב" without a geresh'.replaceAll('"', '');
  expect(issue({ body })).toEqual([message]);
  expect(issue({ body, comments: [comment('dana', words)] })).toEqual([message]);
  expect(issue({ body, comments: [comment('example-owner', words, boss)] })).toEqual([]);
});

it('D9 wanted', () => {
  const message = 'D9 This feature was asked for by someone outside the project, and no maintainer has answered in the issue.';
  expect(issue(outsider, FEATURE)).toEqual([message]);
  expect(issue({ ...outsider, comments: [comment('example-owner', 'Yes, please', boss)] }, FEATURE)).toEqual([]);
  expect(issue({ ...outsider, comments: [comment('robot', 'Thanks', { ...boss, author: { login: 'robot', isBot: true } })] }, FEATURE)).toEqual([message]);
  expect(issue(outsider)).toEqual([]);
});

it('an entry that is already on the list skips D1 to D4', () => {
  const taken = { isOpen: false, locked: true, assignees: ['dana'], pullRequests: [pullRequest(9)] };
  expect(run(taskFacts(taken), TORAH_TASK, false)).toEqual([]);
  expect(run(taskFacts({ ...taken, labels: ['blocked'] }), TORAH_TASK, false)).toHaveLength(1);
  expect(run({ ...taskFacts(), issue: null }, TORAH_TASK, false)).toEqual([]);
});

it('points to the field that each problem is about', () => {
  const at = (over: Partial<IssueFacts>) => checkIssue(load(), taskFacts(over), { now: NOW, isNew: true })[0];
  const lineOf = (start: string) => TORAH_TASK.split('\n').findIndex((l) => l.startsWith(start)) + 1;
  expect(at({ locked: true })).toMatchObject({ file: `${TORAH_FOLDER}/issue-1.yml`, line: lineOf('issue:') });
  expect(at({ body: 'z'.repeat(700) })).toMatchObject({ line: lineOf('expected_quote:') });
});

describe('warnings about a task', () => {
  const warnings = (over: Partial<IssueFacts> = {}, text = TORAH_TASK) => taskWarnings(load(text), taskFacts(over), NOW).map((f) => f.message);

  it('none, when all is well', () => {
    expect(warnings()).toEqual([]);
  });

  it('what Sagi should look at', () => {
    expect(warnings(outsider)).toEqual(['Nobody from the project has reacted to this bug report.']);
    expect(warnings({ ...outsider, comments: [comment('example-owner', 'Thanks', boss)] })).toEqual([]);
    expect(warnings({ pullRequests: [pullRequest(3, { state: 'CLOSED' }), pullRequest(4, { state: 'CLOSED' })] })).toEqual([
      'An earlier PR for this issue was closed without being merged: #3, #4.',
    ]);
    expect(warnings({ pullRequests: [pullRequest(5, { state: 'MERGED' })] })).toEqual(['A merged PR mentions this issue: #5. It may already be solved.']);
    expect(warnings({ createdAt: '2024-12-20T00:00:00Z' })).toEqual(['The issue is older than two years.']);
  });

  it('PRs that are about something else', () => {
    expect(warnings({ pullRequests: [pullRequest(5, { state: 'MERGED' })] }, `${TORAH_TASK}unrelated_prs: [5, 6]\n`)).toEqual([
      'unrelated_prs has numbers in it: 5, 6.',
    ]);
  });

  it('a calendar issue that says it is not one', () => {
    const none = edit(edit(TORAH_TASK, /calendar:\n[\s\S]*$/, ''), 'touches: calendar', 'touches: none');
    expect(warnings({ body: `${BODY} The sunset and Rosh Chodesh are wrong.` }, none)).toEqual([
      'The issue uses words from the calendar or halacha (adar, rosh chodesh, sunset, אדר), but touches is none.',
    ]);
  });
});
