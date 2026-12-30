import type { CommentFacts, IssueFacts, PullRequestFacts, RepoFacts, TaskFacts } from '../../src/github/facts.js';

/** "Now" in the tests: a Sunday. */
export const NOW = new Date('2026-12-27T09:00:00Z');
export const daysAgo = (days: number, from = NOW): string => new Date(from.getTime() - days * 86_400_000).toISOString();

export const repoFacts = (over: Partial<RepoFacts> = {}): RepoFacts => ({
  id: 1001,
  name: 'example-owner/hebrew-dates',
  isPrivate: false,
  isArchived: false,
  isDisabled: false,
  hasIssues: true,
  hasPullRequests: true,
  pullRequestPolicy: 'ALL',
  pushedAt: daysAgo(10),
  language: 'TypeScript',
  defaultBranch: 'main',
  owner: { login: 'example-owner', isOrganization: false },
  ...over,
});

export const BODY = [
  'The date is read wrong when the month has a geresh.',
  'x'.repeat(620),
  'Expected: the same results returned for `אדר א` and `אדר ב` without a geresh.',
].join('\n');

export const issueFacts = (over: Partial<IssueFacts> = {}): IssueFacts => ({
  url: 'https://github.com/example-owner/hebrew-dates/issues/1',
  isOpen: true,
  stateReason: null,
  locked: false,
  title: 'Dates in Adar are wrong',
  body: BODY,
  createdAt: daysAgo(40),
  closedAt: null,
  author: { login: 'example-owner', isBot: false },
  association: 'OWNER',
  assignees: [],
  assignedAt: {},
  labels: [],
  pullRequests: [],
  comments: [],
  parent: null,
  ...over,
});

export const taskFacts = (issue: Partial<IssueFacts> = {}, repo: Partial<RepoFacts> = {}): TaskFacts => ({
  repo: repoFacts(repo),
  issue: issueFacts(issue),
  isPullRequest: false,
});

let nextId = 1;
export const comment = (login: string, body: string, over: Partial<CommentFacts> = {}): CommentFacts => {
  const id = over.id ?? nextId++;
  return {
    id,
    url: `https://github.com/example-owner/hebrew-dates/issues/1#issuecomment-${id}`,
    createdAt: daysAgo(1),
    editedAt: null,
    author: { login, isBot: false },
    association: 'NONE',
    body,
    ...over,
  };
};

export const pullRequest = (number: number, over: Partial<PullRequestFacts> = {}): PullRequestFacts => ({
  number,
  url: `https://github.com/example-owner/hebrew-dates/pull/${number}`,
  state: 'OPEN',
  author: 'dana',
  createdAt: daysAgo(1),
  closedAt: null,
  body: 'Fixes #1',
  relation: 'links to',
  ...over,
});

const minute = (date: Date): string => `${date.toISOString().slice(0, 16)}Z`;

/** A claim comment as the skill writes it. */
export function claim(login: string, daysAgoCreated: number, over: { days?: number; extended?: boolean; body?: string; id?: number } = {}): CommentFacts {
  const createdAt = daysAgo(daysAgoCreated);
  const until = new Date(new Date(createdAt).getTime() + (over.days ?? 5) * 86_400_000);
  const line = `<!-- code-gemach:claim until=${minute(until)}${over.extended ? ' extended=1' : ''} -->`;
  return comment(login, over.body ?? `I'd like to work on this.\n\n${line}`, { createdAt, ...(over.id ? { id: over.id } : {}) });
}
