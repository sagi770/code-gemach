import { decideTask, type TaskInput } from '../../src/daily/decide.js';
import { parseProject, parseTask } from '../../src/entries/parse.js';
import type { IssueFacts, LastWords } from '../../src/github/facts.js';
import type { TaskStatus } from '../../src/state.js';
import { edit, TORAH_FOLDER, TORAH_PROJECT, TORAH_TASK } from '../helpers/entries.js';
import { claim, comment, daysAgo, NOW, pullRequest, taskFacts } from '../helpers/facts.js';

const ISSUE = 'https://github.com/example-owner/hebrew-dates/issues/1';
const load = (text = TORAH_TASK) => parseTask(text, `${TORAH_FOLDER}/issue-1.yml`).loaded!;
const project = (text = TORAH_PROJECT) => parseProject(text, `${TORAH_FOLDER}/project.yml`).loaded!;
const yesterday: TaskStatus = { state: 'available', checked: daysAgo(1) };

const decide = (issue: Partial<IssueFacts> | null = {}, over: Partial<TaskInput> = {}) =>
  decideTask({
    task: load(), project: project(), facts: issue ? taskFacts(issue) : { ...taskFacts(), issue: null }, projectProblem: null, lastWords: new Map(), previous: yesterday, history: [], now: NOW, ...over,
  });
const words = (number: number, contributor: number, maintainer: number | null): Map<number, LastWords> =>
  new Map([[number, { lastByContributor: daysAgo(contributor), lastByMaintainer: maintainer === null ? null : daysAgo(maintainer) }]]);
const keys = (d: ReturnType<typeof decideTask>) => d.problems.map((p) => p.key);

it('a free task is available', () => {
  expect(decide()).toEqual({ status: { state: 'available', checked: NOW.toISOString() }, isActive: false, problems: [], news: [], finished: [] });
});

describe('someone is on it', () => {
  it('a live claim', () => {
    const c = claim('dana', 2, { id: 77 });
    const d = decide({ comments: [c] });
    expect(d.status).toMatchObject({ state: 'claimed', link: c.url, until: '2026-12-30T09:00:00.000Z' });
    expect(d.isActive).toBe(true);
  });

  it('someone is assigned', () => {
    const d = decide({ assignees: ['dana'], assignedAt: { dana: daysAgo(3) } });
    expect(d.status).toMatchObject({ state: 'claimed', link: ISSUE });
    expect(d.status?.until).toBeUndefined();
    expect(d.isActive).toBe(true);
  });

  it('a claim that ran out', () => {
    expect(decide({ comments: [claim('dana', 6)] }).status?.state).toBe('available');
  });

  it('an open PR, also when it only mentions the issue, comes before a claim', () => {
    const pr = pullRequest(9, { relation: 'mentions' });
    const d = decide({ comments: [claim('noa', 1)], pullRequests: [pr] }, { lastWords: words(9, 1, null) });
    expect(d.status).toMatchObject({ state: 'in review', link: pr.url });
    expect(d.isActive).toBe(true);
  });

  it('a PR that links to the issue is shown before one that mentions it', () => {
    const d = decide({ pullRequests: [pullRequest(3, { relation: 'mentions' }), pullRequest(9)] });
    expect(d.status?.link).toMatch(/pull\/9$/);
  });

  it('a PR that is about something else', () => {
    const task = load(`${TORAH_TASK}unrelated_prs: [9]\n`);
    expect(decide({ pullRequests: [pullRequest(9)] }, { task }).status?.state).toBe('available');
    expect(decide({ pullRequests: [pullRequest(9, { state: 'MERGED' })] }, { task }).status?.state).toBe('available');
  });
});

describe('30 days of silence', () => {
  const open = { pullRequests: [pullRequest(9, { createdAt: daysAgo(60) })] };

  it('a maintainer had the last word on the PR', () => {
    const d = decide(open, { lastWords: words(9, 45, 31) });
    expect(d.status?.state).toBe('in review');
    expect(d.isActive).toBe(false);
    expect(d.problems).toEqual([{ key: 'silent 9', text: "The person who opened PR 9 hasn't answered a maintainer for 30 days, so the task doesn't count toward the project's limit any more. Only the maintainers can close the PR." }]);
  });

  it('a PR that no maintainer has answered keeps counting, however old it is', () => {
    expect(decide(open, { lastWords: words(9, 59, null) })).toMatchObject({ isActive: true, problems: [] });
    expect(decide(open, { lastWords: words(9, 40, 41) })).toMatchObject({ isActive: true, problems: [] });
    expect(decide(open, { lastWords: words(9, 45, 29) })).toMatchObject({ isActive: true, problems: [] });
  });

  it('assigned, and has shown nothing since', () => {
    const assigned = { assignees: ['dana'], assignedAt: { dana: daysAgo(31) } };
    const d = decide(assigned);
    expect(d.status?.state).toBe('claimed');
    expect(d.isActive).toBe(false);
    expect(keys(d)).toEqual(['silent']);
    expect(decide({ ...assigned, comments: [comment('dana', 'Still on it', { createdAt: daysAgo(5) })] }).isActive).toBe(true);
    expect(decide({ ...assigned, comments: [comment('noa', 'And?', { createdAt: daysAgo(5) })] }).isActive).toBe(false);
  });
});

describe('a task that is done', () => {
  const closed = { isOpen: false, closedAt: '2026-12-26T10:00:00Z' };
  const fixed = pullRequest(9, { state: 'MERGED', body: 'Fixes #1' });

  it('the issue was closed by a PR from the list', () => {
    const d = decide({ ...closed, pullRequests: [fixed], comments: [claim('dana', 9)] });
    expect(d.status).toBeNull();
    expect(d.finished).toEqual([{ date: '2026-12-26', issue: ISSUE, result: 'merged', pr: fixed.url, through_list: true }]);
    expect(d.problems).toEqual([]);
  });

  it('by a PR whose text links to the list, or by one that has nothing to do with it', () => {
    const linked = pullRequest(9, { state: 'MERGED', body: 'Found through [code-gemach](https://github.com/sagi770/code-gemach).' });
    expect(decide({ ...closed, pullRequests: [linked] }).finished[0]).toMatchObject({ result: 'merged', through_list: true });
    expect(decide({ ...closed, pullRequests: [fixed] }).finished[0]).toMatchObject({ result: 'merged', through_list: false });
  });

  it('by a PR that only mentions it, and not by a later one that happens to mention it', () => {
    const mention = (closedAt: string) => pullRequest(9, { state: 'MERGED', relation: 'mentions', body: 'See #1', closedAt });
    expect(decide({ ...closed, pullRequests: [mention('2026-12-26T09:00:00Z')] }).finished[0]).toMatchObject({ result: 'merged', pr: fixed.url });
    expect(decide({ ...closed, pullRequests: [mention('2026-12-27T08:00:00Z')] }).finished[0]).toMatchObject({ result: 'closed', pr: null });
  });

  it('closed without a PR', () => {
    expect(decide(closed).finished).toEqual([{ date: '2026-12-26', issue: ISSUE, result: 'closed', pr: null, through_list: false }]);
  });

  it('a PR was merged and the issue is still open: hidden, told, and counted once', () => {
    const facts = { pullRequests: [fixed], comments: [claim('dana', 9)] };
    const d = decide(facts);
    expect(d.status?.state).toBe('merged');
    expect(d.isActive).toBe(false);
    expect(d.problems).toEqual([{ key: 'merged 9', text: `PR 9 was merged and the issue is still open. If the work is done, delete ${TORAH_FOLDER}/issue-1.yml. If it isn't, add 9 to unrelated_prs in that file, and the task is available again.` }]);
    expect(d.finished).toEqual([{ date: '2026-12-27', issue: ISSUE, result: 'merged', pr: fixed.url, through_list: true }]);
    expect(decide(facts, { history: d.finished }).finished).toEqual([]);
    expect(decide({ ...facts, ...closed }, { history: d.finished })).toMatchObject({ status: null, finished: [] });
  });

  it('a merged PR that did not come through the list is counted only when the issue is closed', () => {
    expect(decide({ pullRequests: [fixed] }).finished).toEqual([]);
  });

  it('a PR that was closed without merging: available again, and written down once', () => {
    const pr = pullRequest(9, { state: 'CLOSED', closedAt: '2026-12-25T10:00:00Z' });
    const line = { date: '2026-12-25', issue: ISSUE, result: 'not merged', pr: pr.url };
    const d = decide({ pullRequests: [pr], comments: [claim('dana', 9)] });
    expect(d.status?.state).toBe('available');
    expect(d.finished).toEqual([{ ...line, through_list: true }]);
    expect(decide({ pullRequests: [pr] }).finished).toEqual([]);
    expect(decide({ pullRequests: [pr] }, { previous: { ...yesterday, state: 'in review', link: pr.url } }).finished).toEqual([{ ...line, through_list: false }]);
    expect(decide({ pullRequests: [pr], comments: [claim('dana', 9)] }, { history: d.finished }).finished).toEqual([]);
  });
});

describe('paused', () => {
  const paused = (issue: Partial<IssueFacts> | null, over: Partial<TaskInput> = {}) => {
    const d = decide(issue, over);
    expect(d.status?.state).toBe('paused');
    return [d.status?.reason, keys(d)];
  };

  it('deleted, moved or locked', () => {
    expect(paused(null)).toEqual(["The issue doesn't exist any more.", ['D1']]);
    const moved = { ...taskFacts(), issue: null, movedTo: 'https://github.com/example-owner/other/issues/5' };
    expect(paused(null, { facts: moved })).toEqual(['The issue moved to another repository.', ['D1']]);
    expect(paused({ locked: true })).toEqual(['This issue is locked, so nobody could claim it.', ['D2']]);
  });

  it('the words that say what is right are gone, or a label says that it is not ready', () => {
    expect(paused({ body: 'z'.repeat(700) })[1]).toEqual(['D8']);
    expect(paused({ labels: ['blocked'] })[1]).toEqual(['D5']);
  });

  it('the label that the project asked for is gone', () => {
    const only = project(edit(TORAH_PROJECT, 'consent:\n', 'consent:\n  only_label: help wanted\n'));
    expect(paused({}, { project: only })[1]).toEqual(['C4']);
    expect(decide({ labels: ['help wanted'] }, { project: only }).status?.state).toBe('available');
  });

  it('a problem comes before a PR, which still counts toward the limit', () => {
    expect(decide({ locked: true, pullRequests: [pullRequest(9)] })).toMatchObject({ status: { state: 'paused' }, isActive: true });
  });

  it('the project has a problem. That is told once for the project, not for each task', () => {
    expect(decide({}, { projectProblem: 'Why.' })).toMatchObject({ status: { state: 'paused', reason: 'Why.' }, problems: [] });
    expect(decide({ isOpen: false, closedAt: daysAgo(1) }, { projectProblem: 'Why.' }).status).toBeNull();
  });
});

describe('news', () => {
  const boss = { association: 'OWNER' };

  it('a maintainer wrote since the last check', () => {
    const c = comment('example-owner', 'Please wait', { ...boss, createdAt: daysAgo(0.5) });
    expect(decide({ comments: [c] }).news).toEqual([{ text: `A maintainer wrote in the issue. If they'd rather not have this work, delete ${TORAH_FOLDER}/issue-1.yml.`, link: c.url }]);
    expect(decide({ comments: [{ ...c, createdAt: daysAgo(2) }] }).news).toEqual([]);
    expect(decide({ comments: [c] }, { previous: undefined }).news).toEqual([]);
  });

  it('others, bots and Sagi himself are not news', () => {
    const now = { createdAt: daysAgo(0.5) };
    const comments = [comment('dana', 'Hi', now), comment('sagi770', 'Hi', { ...now, ...boss }), comment('robot', 'Hi', { ...now, ...boss, author: { login: 'robot', isBot: true } })];
    expect(decide({ comments }).news).toEqual([]);
  });
});
