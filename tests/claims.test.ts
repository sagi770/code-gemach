import { liveClaim, workingAssignees } from '../src/claims.js';
import { claim, comment, daysAgo, issueFacts, NOW, pullRequest } from './helpers/facts.js';

const live = (...comments: ReturnType<typeof comment>[]) => liveClaim(issueFacts({ comments }), NOW);

it('a claim lasts until the time in its hidden line', () => {
  expect(live(claim('dana', 2))).toMatchObject({ login: 'dana', until: new Date('2026-12-30T09:00:00Z') });
  expect(live(claim('dana', 6))).toBeNull();
  expect(live()).toBeNull();
});

it('the first one wins, whatever the order of the comments', () => {
  expect(live(claim('second', 1), claim('first', 2))?.login).toBe('first');
  expect(live(claim('second', 1), claim('gone', 7))?.login).toBe('second');
});

it('nobody can hold an issue for long', () => {
  expect(live(claim('dana', 1, { days: 6 }))).toBeNull();
  expect(live(claim('dana', 1, { days: 30, extended: true }))).toBeNull();
  expect(live(claim('dana', 7, { days: 10, extended: true }))?.login).toBe('dana');
  expect(live(claim('dana', 7, { days: 10 }))).toBeNull();
});

it('a clock that is a few minutes ahead does not lose the claim', () => {
  expect(live(claim('dana', 1, { days: 5 + 10 / 1440 }))?.login).toBe('dana');
});

it('only the hidden line counts, on a line of its own', () => {
  expect(live(comment('dana', "I'd like to work on this."))).toBeNull();
  expect(live(claim('dana', 1, { body: '> <!-- code-gemach:claim until=2026-12-29T09:30Z -->' }))).toBeNull();
  expect(live(claim('dana', 1, { body: 'x <!-- code-gemach:claim until=soon -->' }))).toBeNull();
  expect(live(comment('dana', 'x\r\n<!-- code-gemach:claim until=2026-12-29T09:30Z -->\r\n', { createdAt: daysAgo(1) }))?.login).toBe('dana');
});

it('a claim by a deleted account does not count', () => {
  expect(live({ ...claim('dana', 1), author: null })).toBeNull();
});

it('it ends when its person opens a PR, also when that PR was closed', () => {
  const comments = [claim('dana', 3)];
  const withPr = (over: object) => liveClaim(issueFacts({ comments, pullRequests: [pullRequest(9, over)] }), NOW);
  expect(withPr({ author: 'Dana', createdAt: daysAgo(2), state: 'CLOSED' })).toBeNull();
  expect(withPr({ author: 'someone', createdAt: daysAgo(2), state: 'CLOSED' })?.login).toBe('dana');
  expect(withPr({ author: 'dana', createdAt: daysAgo(9), state: 'CLOSED' })?.login).toBe('dana');
});

it('it ends when the person lets go', () => {
  expect(live(comment('dana', "I'm no longer working on this, so it's free again.\n\n<!-- code-gemach:released -->"))).toBeNull();
  expect(live(claim('dana', 3), comment('dana', 'x\n<!-- code-gemach:released -->', { createdAt: daysAgo(1) }))).toBeNull();
  expect(live(comment('dana', 'x\n<!-- code-gemach:released -->', { createdAt: daysAgo(4) }), claim('dana', 1))?.login).toBe('dana');
});

describe('assigned people', () => {
  const released = (createdAt: string, editedAt: string | null = null) => comment('dana', 'x\n<!-- code-gemach:released -->', { createdAt, editedAt });

  it('count, unless they let go since', () => {
    const at = (over: object) => workingAssignees(issueFacts({ assignees: ['Dana'], assignedAt: { Dana: daysAgo(5) }, ...over }));
    expect(at({})).toEqual(['Dana']);
    expect(at({ comments: [released(daysAgo(3))] })).toEqual([]);
    expect(at({ comments: [released(daysAgo(9))] })).toEqual(['Dana']);
    expect(at({ comments: [released(daysAgo(9), daysAgo(2))] })).toEqual([]);
  });

  it('when GitHub no longer shows when it happened, a release counts', () => {
    expect(workingAssignees(issueFacts({ assignees: ['dana'], comments: [released(daysAgo(9))] }))).toEqual([]);
  });
});
