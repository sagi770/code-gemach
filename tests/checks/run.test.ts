import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { runChecks, selectChanges, selectFolders } from '../../src/checks/run.js';
import { readEntries } from '../../src/entries/repository.js';
import { type GitHub, GitHubUnavailable } from '../../src/github/client.js';
import { PARENT, TORAH_FOLDER, TORAH_PROJECT, TORAH_TASK, UNDER_PARENT, edit } from '../helpers/entries.js';
import { BODY, daysAgo, NOW } from '../helpers/facts.js';

let root: string;
beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'gemach-')); });
afterEach(() => rmSync(root, { recursive: true, force: true }));
const write = (path: string, text: string) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};

const MIT = 'MIT License\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:\nThe above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND';

/** A made-up GitHub with one project and one issue. */
function github(over: { issue?: object; fail?: (what: string) => boolean } = {}): GitHub & { asked: string[] } {
  const asked: string[] = [];
  const check = (what: string) => {
    asked.push(what);
    if (over.fail?.(what)) throw new GitHubUnavailable(what);
  };
  return {
    asked,
    graphql: async (_q, _v, what) => {
      check(what);
      return {
        repository: {
          databaseId: 1, nameWithOwner: 'example-owner/hebrew-dates', isPrivate: false, isArchived: false, isDisabled: false, hasIssuesEnabled: true, pushedAt: daysAgo(3),
          hasPullRequestsEnabled: true, pullRequestCreationPolicy: 'ALL', primaryLanguage: null, defaultBranchRef: { name: 'main' }, owner: { __typename: 'User', login: 'example-owner' },
          issueOrPullRequest: { __typename: 'Issue' },
          issue: {
            url: 'https://github.com/example-owner/hebrew-dates/issues/1', state: 'OPEN', stateReason: null, locked: false, title: 't', body: BODY, createdAt: daysAgo(30), closedAt: null,
            author: { __typename: 'User', login: 'example-owner' }, authorAssociation: 'OWNER', assignees: { nodes: [] }, labels: { nodes: [] },
            closedByPullRequestsReferences: { nodes: [] }, timelineItems: { nodes: [] }, comments: { totalCount: 0, pageInfo: { hasPreviousPage: false, startCursor: null }, nodes: [] }, ...over.issue,
          },
        },
      } as never;
    },
    get: async (path, what) => {
      check(what);
      if (path.endsWith('/license')) return { content: Buffer.from(MIT).toString('base64') } as never;
      return { user: { login: 'example-owner' }, author_association: 'OWNER', body: 'You can list this project. PRs written with AI are fine if they come with a test.', issue_url: 'x/issues/2' } as never;
    },
    raw: async (_p, what) => { check(what); return null; },
    send: async () => { throw new Error('the checks never write'); },
  };
}
const messages = async (gh: GitHub, selection = selectFolders([TORAH_FOLDER], []), doNotList: string[] = []) =>
  (await runChecks(gh, readEntries(root), selection, doNotList, NOW)).map((f) => `${f.check} ${f.message}`);

it('a new entry goes through all the checks', async () => {
  write(`${TORAH_FOLDER}/project.yml`, TORAH_PROJECT);
  write(`${TORAH_FOLDER}/issue-1.yml`, TORAH_TASK);
  expect(await messages(github())).toEqual([]);
  expect(await messages(github({ issue: { locked: true } }))).toEqual(['D2 This issue is locked, so nobody could claim it.']);
  expect(await messages(github(), undefined, ['example-owner/hebrew-dates'])).toEqual(['B5 example-owner/hebrew-dates asked not to be listed.']);
});

it('problems in the files and on GitHub are shown together', async () => {
  write(`${TORAH_FOLDER}/project.yml`, TORAH_PROJECT);
  write(`${TORAH_FOLDER}/issue-1.yml`, edit(TORAH_TASK, 'size: small', 'size: tiny'));
  expect(await messages(github({ issue: { locked: true } }))).toEqual([
    'D2 This issue is locked, so nobody could claim it.',
    `A3 ${TORAH_FOLDER}/issue-1.yml: size must be one of small, medium, large.`,
  ]);
});

it('a project without tasks is checked too', async () => {
  write(`${TORAH_FOLDER}/project.yml`, TORAH_PROJECT);
  const gh = github();
  expect(await messages(gh)).toEqual([]);
  expect(gh.asked).toContain('the license of example-owner/hebrew-dates');
});

describe('D10: with parent_issue, the tasks are its sub-issues', () => {
  const under = (parent: object | null) => github({ issue: { parent } });
  beforeEach(() => {
    write(`${TORAH_FOLDER}/project.yml`, TORAH_PROJECT + UNDER_PARENT);
    write(`${TORAH_FOLDER}/issue-1.yml`, TORAH_TASK);
  });

  it('and nothing is said when they are, however GitHub spells the name', async () => {
    expect(await messages(under({ url: PARENT, state: 'OPEN' }))).toEqual([]);
    expect(await messages(under({ url: PARENT.replace('example-owner', 'Example-Owner'), state: 'OPEN' }))).toEqual([]);
  });

  it('one that is somewhere else', async () => {
    const elsewhere = `D10 This issue isn't a sub-issue of ${PARENT}, where the project keeps its tasks. Add it there.`;
    expect(await messages(under(null))).toEqual([elsewhere]);
    expect(await messages(under({ url: PARENT.replace('50', '51'), state: 'OPEN' }))).toEqual([elsewhere]);
  });

  it('a closed parent is said once, whatever the number of tasks', async () => {
    write(`${TORAH_FOLDER}/issue-2.yml`, edit(TORAH_TASK, 'issues/1\n', 'issues/2\n'));
    expect(await messages(under({ url: PARENT, state: 'CLOSED' }))).toEqual([`D10 ${PARENT}, the issue above all its tasks, is closed.`]);
  });

  it('a PR that only names the parent asks about the tasks that are listed already', async () => {
    const only = (status: 'M' | 'A', file: string) => selectChanges([{ status, path: `${TORAH_FOLDER}/${file}` }]);
    expect(await messages(under(null), only('M', 'project.yml'))).toEqual([expect.stringMatching(/^D10 This issue isn't a sub-issue/)]);
    expect(await messages(under({ url: PARENT, state: 'CLOSED' }), only('M', 'project.yml'))).toEqual([expect.stringMatching(/^D10 .* is closed\.$/)]);
    expect(await messages(under({ url: PARENT, state: 'OPEN' }), only('M', 'project.yml'))).toEqual([]);
    write(`${TORAH_FOLDER}/issue-2.yml`, edit(TORAH_TASK, 'issues/1\n', 'issues/2\n'));
    const gh = under({ url: PARENT, state: 'OPEN' });
    await messages(gh, only('A', 'issue-2.yml'));
    expect(gh.asked.filter((what) => what.includes(', issue '))).toHaveLength(1);
  });

  it('a project without it does not care', async () => {
    write(`${TORAH_FOLDER}/project.yml`, TORAH_PROJECT);
    expect(await messages(under({ url: PARENT, state: 'CLOSED' }))).toEqual([]);
  });
});

it('a long list goes to GitHub a few tasks at a time', async () => {
  write(`${TORAH_FOLDER}/project.yml`, TORAH_PROJECT + UNDER_PARENT);
  for (let n = 1; n <= 12; n++) write(`${TORAH_FOLDER}/issue-${n}.yml`, TORAH_TASK.replace('issues/1\n', `issues/${n}\n`));
  const gh = github({ issue: { parent: { url: PARENT, state: 'OPEN' } } });
  let [open, most] = [0, 0];
  const answer = gh.graphql;
  gh.graphql = async (...question) => {
    most = Math.max(most, ++open);
    await new Promise((done) => setTimeout(done, 1));
    open--;
    return answer(...question);
  };
  expect(await messages(gh)).toEqual([]);
  expect(gh.asked.filter((what) => what.includes(', issue '))).toHaveLength(12);
  expect(most).toBe(5);
});

it('says once that GitHub did not answer, and what it could still check', async () => {
  write(`${TORAH_FOLDER}/project.yml`, TORAH_PROJECT);
  write(`${TORAH_FOLDER}/issue-1.yml`, TORAH_TASK);
  expect(await messages(github({ issue: { locked: true }, fail: (what) => what.startsWith('the license') }))).toEqual([
    'D2 This issue is locked, so nobody could claim it.',
    "GitHub GitHub didn't answer while we were checking the license of example-owner/hebrew-dates. Nothing here says that your entry is wrong. Run the check again in a while. In a PR, closing and reopening it does that.",
  ]);
  expect(await messages(github({ fail: () => true }))).toHaveLength(2);
});

it('in a PR only what it touches is asked about, and entries that were there before skip D1 to D4', async () => {
  write(`${TORAH_FOLDER}/project.yml`, TORAH_PROJECT);
  write(`${TORAH_FOLDER}/issue-1.yml`, TORAH_TASK);
  const changed = selectChanges([{ status: 'M', path: `${TORAH_FOLDER}/issue-1.yml` }]);
  expect(await messages(github({ issue: { locked: true } }), changed)).toEqual([]);
  const added = selectChanges([{ status: 'A', path: `${TORAH_FOLDER}/issue-1.yml` }]);
  expect(await messages(github({ issue: { locked: true } }), added)).toHaveLength(1);
  const gh = github();
  expect(await messages(gh, selectChanges([{ status: 'A', path: 'projects/a/b/project.yml' }]))).toEqual([]);
  expect(gh.asked).toEqual([]);
});

it('at home, a task that is already on the list may be in work', async () => {
  write(`${TORAH_FOLDER}/project.yml`, TORAH_PROJECT);
  write(`${TORAH_FOLDER}/issue-1.yml`, TORAH_TASK);
  const busy = { issue: { locked: true } };
  expect(await messages(github(busy), selectFolders([TORAH_FOLDER], [`${TORAH_FOLDER}/project.yml`]))).toHaveLength(1);
  expect(await messages(github(busy), selectFolders([TORAH_FOLDER], [`${TORAH_FOLDER}/project.yml`, `${TORAH_FOLDER}/issue-1.yml`]))).toEqual([]);
});

it('a task in a folder that got a new name is not a new task', async () => {
  write(`${TORAH_FOLDER}/project.yml`, TORAH_PROJECT);
  write(`${TORAH_FOLDER}/issue-1.yml`, TORAH_TASK);
  const added = [{ status: 'A' as const, path: `${TORAH_FOLDER}/project.yml` }, { status: 'A' as const, path: `${TORAH_FOLDER}/issue-1.yml` }];
  const busy = { issue: { locked: true } };
  expect(await messages(github(busy), selectChanges([...added, { status: 'D', path: 'projects/example-owner/dates/issue-1.yml' }]))).toEqual([]);
  expect(await messages(github(busy), selectChanges([...added, { status: 'D', path: 'projects/example-owner/dates/issue-2.yml' }]))).toHaveLength(1);
});
