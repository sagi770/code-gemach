import type { GitHub } from '../../src/github/client.js';
import { fetchLicense, fetchMergers, fetchPullRequest, fetchTask } from '../../src/github/facts.js';

const answers = (...replies: unknown[]): GitHub & { asked: Record<string, unknown>[] } => {
  const asked: Record<string, unknown>[] = [];
  const next = async () => replies[asked.length - 1] as never;
  return {
    asked,
    graphql: async (_q, variables) => { asked.push(variables); return next(); },
    get: async (path) => { asked.push({ path }); return next(); },
    raw: async (path) => { asked.push({ path }); return next(); },
    send: async () => { throw new Error('the checks never write'); },
  };
};

const repository = (issue: unknown, kind = 'Issue') => ({
  repository: {
    databaseId: 5, nameWithOwner: 'Sample-Org/board', isPrivate: false, isArchived: false, isDisabled: false, hasIssuesEnabled: true,
    pushedAt: '2026-12-01T00:00:00Z', hasPullRequestsEnabled: true, pullRequestCreationPolicy: 'ALL', primaryLanguage: { name: 'Go' },
    defaultBranchRef: { name: 'trunk' }, owner: { __typename: 'Organization', login: 'Sample-Org' },
    issueOrPullRequest: kind ? { __typename: kind } : null, issue,
  },
});
const node = (id: number, login: string | null = 'dana') => ({
  databaseId: id, url: `u${id}`, createdAt: '2026-12-02T00:00:00Z', lastEditedAt: null,
  author: login ? { __typename: 'User', login } : null, authorAssociation: 'NONE', body: `comment ${id}`,
});
const pr = (number: number, repo = 'sample-org/board', state = 'OPEN') => ({
  __typename: 'PullRequest', number, url: `p${number}`, state, createdAt: 'c', closedAt: null, body: null, author: null, repository: { nameWithOwner: repo },
});
const issue = (over: object = {}) => ({
  url: 'https://github.com/Sample-Org/board/issues/7', state: 'OPEN', stateReason: null, locked: false, title: 't', body: null, createdAt: 'c', closedAt: null,
  author: { __typename: 'Bot', login: 'robot' }, authorAssociation: 'NONE', assignees: { nodes: [{ login: 'dana' }] }, labels: { nodes: [{ name: 'bug' }] },
  closedByPullRequestsReferences: { nodes: [pr(1)] },
  timelineItems: {
    nodes: [
      { __typename: 'AssignedEvent', createdAt: '2026-12-03T00:00:00Z', assignee: { login: 'dana' } },
      { __typename: 'AssignedEvent', createdAt: '2026-12-04T00:00:00Z', assignee: {} },
      { __typename: 'CrossReferencedEvent', willCloseTarget: false, source: pr(1) },
      { __typename: 'CrossReferencedEvent', willCloseTarget: false, source: pr(2, 'Sample-Org/board', 'MERGED') },
      { __typename: 'CrossReferencedEvent', willCloseTarget: true, source: pr(3) },
      { __typename: 'CrossReferencedEvent', willCloseTarget: true, source: pr(4, 'someone/else') },
      { __typename: 'CrossReferencedEvent', willCloseTarget: false, source: { __typename: 'Issue' } },
    ],
  },
  comments: { totalCount: 1, pageInfo: { hasPreviousPage: false, startCursor: 'x' }, nodes: [node(1, null)] },
  ...over,
});

const merged = (...pairs: [string, string | null][]) => ({ repository: { pullRequests: { nodes: pairs.map(([author, by]) => ({ author: { login: author }, mergedBy: by ? { login: by } : null })) } } });

it('turns one answer into facts', async () => {
  const facts = await fetchTask(answers(repository(issue())), 'sample-org/board', 7);
  expect(facts.repo).toEqual({
    id: 5, name: 'Sample-Org/board', isPrivate: false, isArchived: false, isDisabled: false, hasIssues: true, hasPullRequests: true,
    pullRequestPolicy: 'ALL', pushedAt: '2026-12-01T00:00:00Z', language: 'Go', defaultBranch: 'trunk', owner: { login: 'Sample-Org', isOrganization: true },
  });
  expect(facts.issue).toMatchObject({
    isOpen: true, body: '', author: { login: 'robot', isBot: true }, assignees: ['dana'], labels: ['bug'],
    assignedAt: { dana: '2026-12-03T00:00:00Z' },
  });
  expect(facts.issue?.comments[0]).toMatchObject({ id: 1, author: null });
});

it('knows the issue that it is under', async () => {
  const parent = async (over: object) => (await fetchTask(answers(repository(issue(over))), 'sample-org/board', 7)).issue?.parent;
  const url = 'https://github.com/Sample-Org/board/issues/3';
  expect(await parent({ parent: { url, state: 'OPEN' } })).toEqual({ url, isOpen: true });
  expect(await parent({ parent: { url, state: 'CLOSED' } })).toEqual({ url, isOpen: false });
  expect(await parent({ parent: null })).toBeNull();
  expect(await parent({})).toBeNull();
});

it('puts both ways of finding PRs together, and only from the same project', async () => {
  const facts = await fetchTask(answers(repository(issue())), 'sample-org/board', 7);
  expect(facts.issue?.pullRequests.map((p) => [p.number, p.relation, p.state])).toEqual([
    [1, 'links to', 'OPEN'], [2, 'mentions', 'MERGED'], [3, 'links to', 'OPEN'],
  ]);
});

it('reads older comments too, oldest first', async () => {
  const page = (ids: number[], more: boolean) => ({ totalCount: 5, pageInfo: { hasPreviousPage: more, startCursor: `before-${ids[0]}` }, nodes: ids.map((i) => node(i)) });
  const gh = answers(
    repository(issue({ comments: page([4, 5], true) })),
    { repository: { issue: { comments: page([2, 3], true) } } },
    { repository: { issue: { comments: page([1], false) } } },
    merged(),
  );
  const facts = await fetchTask(gh, 'sample-org/board', 7);
  expect(facts.issue?.comments.map((c) => c.id)).toEqual([1, 2, 3, 4, 5]);
  expect(gh.asked[1]).toMatchObject({ before: 'before-4' });
});

it('knows what is not there', async () => {
  expect(await fetchTask(answers({ repository: null }), 'a/b', 7)).toEqual({ repo: null, issue: null, isPullRequest: false });
  expect(await fetchTask(answers(repository(null, 'PullRequest')), 'a/b', 7)).toMatchObject({ issue: null, isPullRequest: true });
  const gone = answers(repository(null, ''), null);
  expect(await fetchTask(gone, 'a/b', 7)).toMatchObject({ issue: null, isPullRequest: false });
  expect(gone.asked[1]).toEqual({ path: 'repos/Sample-Org/board/issues/7' });
});

it('knows where an issue went that was moved to another repository', async () => {
  const url = 'https://github.com/sample-org/other/issues/3';
  expect(await fetchTask(answers(repository(null, ''), { html_url: url }), 'a/b', 7)).toMatchObject({ issue: null, movedTo: url });
});

describe('the license file', () => {
  const file = (text: string) => ({ content: Buffer.from(text).toString('base64'), encoding: 'base64' });
  const mit = [
    'Permission is hereby granted, free of charge, to any person obtaining a copy', 'to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software',
    'The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software', 'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND',
  ].join('\n');
  const tree = (...names: string[]) => ({ repository: { object: { entries: names.map((name) => ({ name, type: 'blob' })) } } });

  it('is read as text', async () => {
    const gh = answers(file(`${mit} © דנה`));
    expect(await fetchLicense(gh, 'a/b')).toEqual({ text: `${mit} © דנה`, other: null });
    expect(gh.asked).toHaveLength(1);
  });

  it('there is none', async () => {
    expect(await fetchLicense(answers(null, tree('README.md')), 'a/b')).toBeNull();
  });

  it('a project with two licenses, one of them MIT', async () => {
    const gh = answers(file('Apache License\nVersion 2.0'), tree('LICENSE-APACHE', 'LICENSE-MIT', 'src'), mit);
    expect(await fetchLicense(gh, 'a/b')).toEqual({ text: mit, other: 'Apache License' });
    expect(gh.asked[2]).toEqual({ path: 'repos/a/b/contents/LICENSE-MIT' });
  });

  it('another license, and nothing beside it', async () => {
    expect(await fetchLicense(answers(file('Apache License'), tree('LICENSE')), 'a/b')).toEqual({ text: 'Apache License', other: null });
  });
});

it('who had the last word on a PR', async () => {
  const facts = await fetchPullRequest(answers({
    repository: {
      pullRequest: {
        url: 'u', state: 'OPEN', createdAt: '2026-10-01T00:00:00Z', author: { login: 'dana' },
        commits: { nodes: [{ commit: { committedDate: '2026-10-03T00:00:00Z' } }] },
        comments: { nodes: [
          { createdAt: '2026-10-05T00:00:00Z', author: { __typename: 'User', login: 'boss' }, authorAssociation: 'OWNER' },
          { createdAt: '2026-10-09T00:00:00Z', author: { __typename: 'Bot', login: 'ci' }, authorAssociation: 'MEMBER' },
          { createdAt: '2026-10-08T00:00:00Z', author: { __typename: 'User', login: 'passer-by' }, authorAssociation: 'NONE' },
        ] },
        reviews: { nodes: [{ submittedAt: '2026-10-06T00:00:00Z', state: 'CHANGES_REQUESTED', author: { __typename: 'User', login: 'boss' }, authorAssociation: 'OWNER' }] },
      },
    },
  }, merged()), 'a/b', 3);
  expect(facts).toEqual({ lastByContributor: '2026-10-03T00:00:00Z', lastByMaintainer: '2026-10-06T00:00:00Z' });
});

describe('members of an organization who keep it private', () => {
  const words = (login: string, association: string, createdAt = 'c') => ({ ...node(9, login), authorAssociation: association, createdAt });
  const thread = (...nodes: unknown[]) => ({ comments: { totalCount: nodes.length, pageInfo: { hasPreviousPage: false, startCursor: null }, nodes } });

  it('are the people who merged a PR there, also one of their own', async () => {
    expect(await fetchMergers(answers(merged(['dana', 'Boss'], ['x', null], ['sam', 'sam'])), 'a/b')).toEqual(['Boss', 'sam']);
    expect(await fetchMergers(answers({ repository: null }), 'a/b')).toEqual([]);
  });

  it('count as members in the issue', async () => {
    const gh = answers(repository(issue({ author: { __typename: 'User', login: 'boss' }, authorAssociation: 'CONTRIBUTOR', ...thread(words('Boss', 'CONTRIBUTOR'), words('dana', 'CONTRIBUTOR'), words('lee', 'COLLABORATOR')) })), merged(['x', 'boss']));
    const facts = await fetchTask(gh, 'sample-org/board', 7);
    expect(facts.issue?.association).toBe('MEMBER');
    expect(facts.issue?.comments.map((c) => c.association)).toEqual(['MEMBER', 'CONTRIBUTOR', 'COLLABORATOR']);
    expect(gh.asked).toHaveLength(2);
  });

  it('are not looked for when it makes no difference', async () => {
    const everyoneIsShown = answers(repository(issue(thread(words('boss', 'MEMBER')))));
    await fetchTask(everyoneIsShown, 'sample-org/board', 7);
    expect(everyoneIsShown.asked).toHaveLength(1);

    const person = repository(issue(thread(words('dana', 'NONE'))));
    person.repository.owner.__typename = 'User';
    const ofOnePerson = answers(person);
    await fetchTask(ofOnePerson, 'sample-org/board', 7);
    expect(ofOnePerson.asked).toHaveLength(1);
  });

  it('can have the last word on a PR', async () => {
    const pullRequest = {
      createdAt: '2026-10-01T00:00:00Z', author: { login: 'dana' }, commits: { nodes: [] }, reviews: { nodes: [] },
      comments: { nodes: [words('boss', 'CONTRIBUTOR', '2026-10-05T00:00:00Z'), words('passer-by', 'CONTRIBUTOR', '2026-10-08T00:00:00Z')] },
    };
    expect(await fetchPullRequest(answers({ repository: { pullRequest } }, merged(['x', 'boss'])), 'a/b', 3)).toMatchObject({ lastByMaintainer: '2026-10-05T00:00:00Z' });
  });
});
