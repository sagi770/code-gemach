import { examine } from '../../src/examine/facts.js';
import { examineText } from '../../src/examine/report.js';
import type { GitHub } from '../../src/github/client.js';
import { daysAgo, NOW } from '../helpers/facts.js';
import { MIT_TEXT } from '../helpers/license.js';

const REPO = 'example-owner/hebrew-dates';
const LONG = `The date is read wrong. ${'word '.repeat(150)}`;
const person = (login: string, type = 'User') => ({ __typename: type, login });

const issue = (number: number, over: object = {}) => ({
  url: `https://github.com/${REPO}/issues/${number}`, state: 'OPEN', stateReason: null, locked: false, title: `Issue ${number}`, body: LONG, createdAt: daysAgo(40), closedAt: null,
  author: person('example-owner'), authorAssociation: 'OWNER', assignees: { nodes: [] }, labels: { nodes: [] }, closedByPullRequestsReferences: { nodes: [] }, timelineItems: { nodes: [] },
  comments: { totalCount: 0, pageInfo: { hasPreviousPage: false, startCursor: null }, nodes: [] }, ...over,
});
const pull = (number: number, over: object = {}) => ({
  number, title: `PR ${number}`, url: `https://github.com/${REPO}/pull/${number}`, state: 'MERGED', createdAt: daysAgo(20), closedAt: daysAgo(17), author: person('dana'), authorAssociation: 'CONTRIBUTOR', ...over,
});

interface World { asked?: string[]; issues?: Record<number, object>; pulls?: object[]; files?: Record<string, string>; shared?: string; license?: string | null; repo?: object; contributors?: object[] }
function github(world: World): GitHub {
  const issues = world.issues ?? { 1: issue(1) };
  const files = world.files ?? { 'src/parse.js': '', 'test/parse.test.js': '', '.github/workflows/ci.yml': '' };
  const repository = {
    databaseId: 1001, nameWithOwner: REPO, isPrivate: false, isArchived: false, isDisabled: false, hasIssuesEnabled: true, pushedAt: daysAgo(10), hasPullRequestsEnabled: true,
    pullRequestCreationPolicy: 'ALL', primaryLanguage: { name: 'JavaScript' }, defaultBranchRef: { name: 'main' }, owner: { __typename: 'User', login: 'example-owner' }, issueOrPullRequest: null,
    description: 'Reads Hebrew dates', homepageUrl: '', stargazerCount: 12, forkCount: 1, createdAt: daysAgo(900), repositoryTopics: { nodes: [{ topic: { name: 'hebrew' } }] },
    latestRelease: { tagName: 'v1.4.0', publishedAt: daysAgo(200) },
    issues: { totalCount: Object.keys(issues).length, nodes: Object.entries(issues).map(([n, i]) => ({ number: Number(n), ...i })) },
    pullRequests: { nodes: world.pulls ?? [] }, ...world.repo,
  };
  return {
    graphql: async (query, { owner, number, mentions }) => {
      if (owner !== 'example-owner') return { repository: null } as never;
      if (query.includes('RootFiles')) return { repository: { object: { entries: [] } } } as never;
      if (query.includes('query Overview')) expect(mentions).toBe(`repo:${REPO} "code-gemach"`);
      return { search: { nodes: (world.asked ?? []).map((url) => ({ url })) }, repository: { ...repository, ...(query.includes('query Task') ? { issue: issues[number as number] ?? null } : {}) } } as never;
    },
    get: async (path) => {
      if (path.endsWith('/license')) return (world.license === null ? null : { content: Buffer.from(world.license ?? MIT_TEXT).toString('base64') }) as never;
      if (path.includes('/contributors')) return (world.contributors ?? [{ login: 'example-owner', type: 'User', contributions: 120 }, { login: 'robot[bot]', type: 'Bot', contributions: 9 }, { login: 'dana', type: 'User', contributions: 1 }]) as never;
      if (path.includes('/git/trees/')) return { tree: Object.keys(files).map((path) => ({ path, type: 'blob' })), truncated: false } as never;
      throw new Error(path);
    },
    raw: async (path) => (path.startsWith(`repos/${REPO}/`) ? files[decodeURIComponent(path.split('/contents/')[1] ?? '')] : world.shared) ?? null,
    send: async () => { throw new Error('examine never writes'); },
  };
}
const run = async (world: World = {}, doNotList: string[] = [], checked = '2026-12-24') => {
  const facts = await examine(github(world), REPO, doNotList, NOW);
  return examineText(facts, checked, NOW);
};

it('one page about a project', async () => {
  expect(await run({ pulls: [pull(9)], files: { 'README.md': '# x', 'CONTRIBUTING.md': 'Hello\n- PRs written with AI tools are fine if they come with a test.\nBye', 'test/a.test.js': '', '.github/workflows/ci.yml': '' } })).toBe(`${REPO}
Reads Hebrew dates
12 stars, 1 fork, JavaScript, created 10 July 2024. Topics: hebrew. Last release: v1.4.0, 10 June 2026.

THE PROJECT
✓ It passes our checks on the project (B).
License: MIT License. Copyright (c) 2025 Example Owner
Last push: 17 December 2026
Code by 2 people: example-owner (120 commits), dana (1 commit)
Tests: 1 file, such as test/a.test.js. Workflows: ci.yml

WHAT IT SAYS ABOUT AI
CONTRIBUTING.md (https://github.com/${REPO}/blob/main/CONTRIBUTING.md)
  > - PRs written with AI tools are fine if they come with a test.

OPEN ISSUES
1 is open. We read all of them, and 1 has enough text.
These could be listed as they are, if the issue says what the right result is:
  #1 Issue 1
     https://github.com/${REPO}/issues/1

THE LAST PRS FROM OUTSIDERS
  #9 merged after 3 days, by dana: PR 9
     https://github.com/${REPO}/pull/9
`);
});

it('problems of the project, and a license with another name in it', async () => {
  const text = await run({ license: 'GNU GENERAL PUBLIC LICENSE\nVersion 3', repo: { isArchived: true }, contributors: [], files: { 'a.js': '' } });
  expect(text).toContain(`✗ B1: ${REPO} is archived, so nobody can contribute to it.`);
  expect(text).toMatch(/✗ B2: .*isn't MIT\. We read the file itself and found: GNU GENERAL PUBLIC LICENSE/);
  expect(text).toContain('License: GNU GENERAL PUBLIC LICENSE');
  expect(text).toContain("Tests: we didn't find any. Workflows: none");
  expect(text).toContain('No file says anything about AI.');
  expect(await run({ license: null })).toContain(`✗ B2: ${REPO} has no license file.`);
  expect(await run({ license: `${MIT_TEXT}\nThe book texts are not covered.` })).toContain('! The license file contains more than the MIT text: The book texts are not covered.');
});

it('says when the project was already asked, because we ask only once', async () => {
  const link = `https://github.com/${REPO}/issues/12`;
  expect(await run({ asked: [link] })).toContain(`! code-gemach is already mentioned there: ${link}. We ask a project only once.\n`);
  expect(await run()).not.toContain('only once');
});

it('a document about AI under another name', async () => {
  const files = { 'docs/contributing-with-ai.md': 'AI-written code is welcome.', 'docs/main.md': 'AI', 'src/ai/deep/down/notes.md': 'AI' };
  expect(await run({ files })).toMatch(/WHAT IT SAYS ABOUT AI\ndocs\/contributing-with-ai\.md \(.*\)\n {2}> AI-written code is welcome\.\n\nOPEN/);
});

it('rules that the owner keeps for all their projects', async () => {
  expect(await run({ shared: 'We don\'t accept AI-generated code.' })).toContain("example-owner/.github: CONTRIBUTING.md (https://github.com/example-owner/.github/blob/HEAD/CONTRIBUTING.md)\n  > We don't accept AI-generated code.");
});

it('a project that asked not to be listed: nothing else is looked up', async () => {
  const facts = await examine(github({}), REPO, [REPO], NOW);
  expect(examineText(facts, '2026-12-24', NOW)).toBe(`${REPO}\n✗ B5: ${REPO} asked not to be listed.\n`);
});

it('a project that does not exist', async () => {
  const facts = await examine(github({}), 'nobody/nothing', [], NOW);
  expect(examineText(facts, '2026-12-24', NOW)).toBe("nobody/nothing\n✗ B1: nobody/nothing doesn't exist or is private, so nobody can contribute to it.\n");
});

it('which issues pass, and why the others do not', async () => {
  const text = await run({
    issues: {
      1: issue(1, { author: person('dana'), authorAssociation: 'NONE', labels: { nodes: [{ name: 'bug' }, { name: 'help wanted' }] } }),
      2: issue(2, { labels: { nodes: [{ name: 'blocked' }] } }),
      3: issue(3, { body: 'short' }),
      4: issue(4, { author: person('robot', 'Bot') }),
      5: issue(5, { body: `${LONG} The zmanim are wrong.` }),
    },
  });
  expect(text).toContain('5 are open. We read all of them, and 3 have enough text.');
  expect(text).toContain(
    `  #1 Issue 1 [bug, help wanted]\n     https://github.com/${REPO}/issues/1\n     ! Someone outside the project opened it and nobody from the project has answered, so it can be listed only if it is a bug.\n`,
  );
  expect(text).toMatch(/ {2}#5 Issue 5\n.*\n {5}! It uses words from the calendar or halacha: zmanim\./);
  expect(text).toContain('These would not pass:\n  #2 Issue 2: This issue is labelled "blocked", so the project doesn\'t see it as ready.');
  expect(text).not.toMatch(/#3|#4/);
});

it('says how the last PRs from outsiders ended', async () => {
  const text = await run({
    pulls: [
      pull(1, { authorAssociation: 'OWNER' }), pull(2, { author: person('robot', 'Bot') }), pull(3, { state: 'CLOSED', closedAt: daysAgo(19.7) }), pull(4, { state: 'OPEN', closedAt: null, createdAt: daysAgo(200) }),
      pull(5, { closedAt: daysAgo(19), mergedBy: { login: 'Boss' } }), pull(6, { state: 'OPEN', closedAt: null, author: person('boss') }),
    ],
  });
  expect(text).toContain('  #5 merged after 1 day, by dana: PR 5');
  expect(text).toContain('  #4 open for 200 days, by dana: PR 4');
  expect(text).toContain('  #3 closed without merging on the same day, by dana: PR 3');
  // Whoever merges there isn't an outsider, also when GitHub shows them as a contributor.
  expect(text).not.toMatch(/PR [126]$/m);
  expect(await run()).toContain('None among the last 60 PRs.');
});

it('reminds Sagi to look at the strong models every three months', async () => {
  expect(await run({}, [], '2026-09-20')).toContain('models.yml was last checked on 20 September 2026. Look at it again.');
  expect(await run({}, [], '2026-10-01')).not.toContain('models.yml');
});
