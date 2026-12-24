import type { GitHub } from '../../src/github/client.js';
import { fetchConsent, parseConsentUrl } from '../../src/github/consent.js';
import { repoFacts } from '../helpers/facts.js';

const REPO = 'example-owner/hebrew-dates';
const base = `https://github.com/${REPO}`;

describe('where a consent may be', () => {
  it.each([
    [`${base}/blob/main/CONTRIBUTING.md`, { kind: 'file', repo: REPO, path: 'CONTRIBUTING.md' }],
    [`${base}/blob/main/docs/AI%20policy.md?plain=1#L3-L9`, { kind: 'file', repo: REPO, path: 'docs/AI policy.md' }],
    [`${base}/blob/${'a1'.repeat(20)}/AGENTS.md`, { kind: 'file', repo: REPO, path: 'AGENTS.md' }],
    ['https://github.com/Example-Owner/Hebrew-Dates/blob/main/x.md', { kind: 'file', repo: REPO, path: 'x.md' }],
    ['https://github.com/example-owner/.github/blob/main/CONTRIBUTING.md', { kind: 'file', repo: 'example-owner/.github', path: 'CONTRIBUTING.md' }],
    [`${base}/issues/2`, { kind: 'issue', number: 2 }],
    [`${base}/issues/2#issuecomment-55`, { kind: 'comment', number: 2, id: 55 }],
    [`${base}/pull/3#issuecomment-56`, { kind: 'comment', number: 3, id: 56 }],
    [`${base}/pull/3#discussion_r57`, { kind: 'review-comment', number: 3, id: 57 }],
    [`${base}/pull/3/files#r57`, { kind: 'review-comment', number: 3, id: 57 }],
    [`${base}/pull/3#pullrequestreview-58`, { kind: 'review', number: 3, id: 58 }],
    [`${base}/discussions/4`, { kind: 'discussion', number: 4 }],
    [`${base}/discussions/4#discussioncomment-59`, { kind: 'discussion', number: 4, id: 59 }],
    ['https://github.com/sagi770/code-gemach/issues/9', { kind: 'form', number: 9 }],
  ])('%s', (url, expected) => {
    expect(parseConsentUrl(url, REPO, 'main')).toEqual(expected);
  });

  it.each([
    `${base}/blob/other-branch/CONTRIBUTING.md`,
    'https://github.com/someone/else/blob/main/CONTRIBUTING.md',
    'https://github.com/someone/.github/blob/main/CONTRIBUTING.md',
    'https://github.com/someone/else/issues/2#issuecomment-55',
    'https://github.com/sagi770/code-gemach/issues/9#issuecomment-3',
    'https://example.com/CONTRIBUTING.md',
    `http://github.com/${REPO}/issues/2`,
    `${base}/wiki`,
    'https://github.com.evil.example/example-owner/hebrew-dates/issues/2',
    // A browser shows nothing at these addresses, and a request to the API would leave the project.
    `${base}/blob/main/..%2F..%2F..%2Fsomeone%2Felse%2Fcontents%2FREADME.md`,
    `${base}/blob/main/docs/%2e%2e%2f%2e%2e%2fx.md`,
    `${base}/blob/main/docs%2FAI.md`,
    `${base}/blob/main/..%5C..%5Cx.md`,
    'not a link',
  ])('not %s', (url) => {
    expect(parseConsentUrl(url, REPO, 'main')).toBeNull();
  });

  it('a default branch with a slash in its name', () => {
    expect(parseConsentUrl(`${base}/blob/dev/next/A.md`, REPO, 'dev/next')).toEqual({ kind: 'file', repo: REPO, path: 'A.md' });
  });
});

function gh(replies: Record<string, unknown>): GitHub {
  const answer = async (path: string) => {
    if (!(path in replies)) throw new Error(`unexpected: ${path}`);
    return replies[path] as never;
  };
  return { get: answer, raw: answer, graphql: async () => answer('graphql'), send: async () => { throw new Error('no'); } };
}
const person = (login: string, association: string) => ({ user: { login }, author_association: association });

describe('reading it', () => {
  const read = (url: string, replies: Record<string, unknown>) => fetchConsent(gh(replies), url, repoFacts());

  it('a file', async () => {
    expect(await read(`${base}/blob/main/docs/AI%20policy.md`, { [`repos/${REPO}/contents/docs/AI%20policy.md`]: 'AI is welcome' }))
      .toEqual({ place: 'file', text: 'AI is welcome' });
    expect(await read(`${base}/blob/main/x.md`, { [`repos/${REPO}/contents/x.md`]: null })).toEqual({ place: 'missing' });
  });

  it('a comment, and only when it is in the issue that the link names', async () => {
    const reply = { ...person('example-owner', 'OWNER'), body: 'Yes', issue_url: `https://api.github.com/repos/${REPO}/issues/2` };
    expect(await read(`${base}/issues/2#issuecomment-55`, { [`repos/${REPO}/issues/comments/55`]: reply }))
      .toEqual({ place: 'comment', text: 'Yes', author: { login: 'example-owner', association: 'OWNER' }, mergesThere: false });
    expect(await read(`${base}/issues/3#issuecomment-55`, { [`repos/${REPO}/issues/comments/55`]: reply })).toEqual({ place: 'missing' });
  });

  it('someone GitHub does not show as a maintainer, who merges PRs there', async () => {
    const reply = { ...person('helper', 'CONTRIBUTOR'), body: 'Yes' };
    const merged = (by: string) => ({ repository: { pullRequests: { nodes: [{ mergedBy: { login: by } }] } } });
    expect(await read(`${base}/issues/2`, { [`repos/${REPO}/issues/2`]: reply, graphql: merged('Helper') })).toMatchObject({ mergesThere: true });
    expect(await read(`${base}/issues/2`, { [`repos/${REPO}/issues/2`]: reply, graphql: merged('boss') })).toMatchObject({ mergesThere: false });
  });

  it('a comment in a discussion, also when it is a reply', async () => {
    const node = (id: number, login: string, replies: unknown[] = []) => ({ databaseId: id, body: `c${id}`, authorAssociation: 'MEMBER', author: { login }, replies: { nodes: replies } });
    const graphql = { repository: { discussion: { body: 'top', authorAssociation: 'NONE', author: { login: 'asker' }, comments: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [node(1, 'a', [node(59, 'b')])] } } } };
    expect(await read(`${base}/discussions/4#discussioncomment-59`, { graphql })).toMatchObject({ text: 'c59', author: { login: 'b', association: 'MEMBER' } });
    expect(await read(`${base}/discussions/4`, { graphql: { repository: { ...graphql.repository, pullRequests: { nodes: [] } } } })).toMatchObject({ text: 'top', author: { login: 'asker', association: 'NONE' }, mergesThere: false });
    expect(await read(`${base}/discussions/4#discussioncomment-60`, { graphql })).toEqual({ place: 'missing' });
  });

  const form = (repo: string, box: string) => [
    '### Link to the project (קישור לפרויקט)', '', repo, '', '### Your consent (ההסכמה שלך)', '',
    `- [${box}] I maintain this project and agree to PRs written with AI tools, under the conditions below`, '', '### Other conditions', '', '_No response_',
  ].join('\n');

  it('our form', async () => {
    const reply = (body: string) => ({ 'repos/sagi770/code-gemach/issues/9': { ...person('example-owner', 'NONE'), body } });
    const url = 'https://github.com/sagi770/code-gemach/issues/9';
    expect(await read(url, reply(form(`${base}/`, 'x')))).toMatchObject({ place: 'form', author: { login: 'example-owner' }, isTicked: true, isForThisProject: true });
    expect(await read(url, reply(form(REPO, 'X')))).toMatchObject({ isForThisProject: true });
    expect(await read(url, reply(form(base, ' ')))).toMatchObject({ isTicked: false });
    expect(await read(url, reply(form('https://github.com/example-owner/another', 'x')))).toMatchObject({ isForThisProject: false });
    expect(await read(url, reply(form(`https://github.com/example-owner/another\n\nnot ${base}`, 'x')))).toMatchObject({ isForThisProject: false });
  });

  it('a link to another place', async () => {
    expect(await read('https://example.com', {})).toEqual({ place: 'wrong' });
  });
});
