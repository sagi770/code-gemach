import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runDaily, type Source } from '../../src/daily/run.js';
import { readEntries } from '../../src/entries/repository.js';
import { GitHubUnavailable } from '../../src/github/client.js';
import type { IssueFacts, RepoFacts } from '../../src/github/facts.js';
import type { FinishedTask, Status } from '../../src/state.js';
import { edit, OTHER_FOLDER, OTHER_PROJECT, PARENT, TORAH_FOLDER, TORAH_PROJECT, TORAH_TASK, UNDER_PARENT } from '../helpers/entries.js';
import { claim, daysAgo, NOW, pullRequest, taskFacts } from '../helpers/facts.js';

const REPO = 'example-owner/hebrew-dates';
const MIT = 'MIT License\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:\nThe above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND';
const QUOTE = 'You can list this project. PRs written with AI are fine if they come with a test.';

let root: string;
beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'gemach-')); });
afterEach(() => rmSync(root, { recursive: true, force: true }));

interface World {
  issues?: Record<number, Partial<IssueFacts>>;
  repo?: Partial<RepoFacts> | null;
  license?: string;
  consent?: string;
  agreedBy?: string;
  silent?: (question: string) => boolean;
  max?: number;
  /** The tasks of the project are the sub-issues of PARENT. */
  under?: boolean;
  previous?: Partial<Status>;
  history?: FinishedTask[];
  /** Files of a second project. */
  broken?: Record<string, string>;
}
/** Runs the daily check on a list with one project, whose tasks are the issues of the world. */
async function run(world: World) {
  const issues = world.issues ?? { 1: {} };
  rmSync(join(root, 'projects'), { recursive: true, force: true });
  mkdirSync(join(root, TORAH_FOLDER), { recursive: true });
  writeFileSync(join(root, TORAH_FOLDER, 'project.yml'), [TORAH_PROJECT, world.max === undefined ? '' : `max_active: ${world.max}\n`, world.under ? UNDER_PARENT : ''].join(''));
  for (const n of Object.keys(issues)) writeFileSync(join(root, TORAH_FOLDER, `issue-${n}.yml`), n === '1' ? TORAH_TASK : edit(TORAH_TASK, 'issues/1\n', `issues/${n}\n`));
  for (const [name, text] of Object.entries(world.broken ?? {})) {
    mkdirSync(join(root, OTHER_FOLDER), { recursive: true });
    writeFileSync(join(root, OTHER_FOLDER, name), text);
  }
  const answer = async <T>(question: string, value: T): Promise<T> => {
    if (world.silent?.(question)) throw new GitHubUnavailable(question);
    return value;
  };
  const source: Source = {
    task: (_repo, n) => {
      const facts = taskFacts({ url: `https://github.com/${REPO}/issues/${n}`, ...issues[n] }, world.repo ?? {});
      return answer(`issue ${n}`, world.repo === null ? { repo: null, issue: null, isPullRequest: false } : facts);
    },
    license: () => answer('license', { text: world.license ?? MIT, other: null }),
    consent: () => answer('consent', { place: 'comment', text: world.consent ?? QUOTE, author: { login: world.agreedBy ?? 'example-owner', association: world.agreedBy ? 'NONE' : 'OWNER' }, mergesThere: false }),
    lastWords: (_repo, n) => answer(`PR ${n}`, { lastByContributor: daysAgo(1), lastByMaintainer: null }),
  };
  const status: Status = { checked: daysAgo(1), projects: {}, tasks: {}, ...world.previous };
  return runDaily(source, readEntries(root), { status, history: world.history ?? [] }, [], NOW);
}
const states = (status: Status) => Object.fromEntries(Object.entries(status.tasks).map(([key, t]) => [key.replace(`${REPO}#`, ''), t.state]));

it('a quiet day', async () => {
  const result = await run({});
  expect(result).toMatchObject({ remove: [], history: [], messages: [] });
  expect(result.status).toEqual({
    checked: NOW.toISOString(),
    projects: { [REPO]: { id: 1001, language: 'TypeScript' } },
    tasks: { [`${REPO}#1`]: { state: 'available', checked: NOW.toISOString() } },
  });
});

describe('the limit of a project', () => {
  const two = { 1: { comments: [claim('dana', 1)] }, 2: { pullRequests: [pullRequest(9)] }, 3: {}, 4: {} };

  it('two in work: the others wait', async () => {
    expect(states((await run({ issues: two })).status)).toEqual({ 1: 'claimed', 2: 'in review', 3: 'waiting', 4: 'waiting' });
  });

  it('another number, and a project that takes a break', async () => {
    expect(states((await run({ issues: two, max: 3 })).status)).toEqual({ 1: 'claimed', 2: 'in review', 3: 'available', 4: 'available' });
    expect(states((await run({ issues: { 1: {}, 2: {} }, max: 0 })).status)).toEqual({ 1: 'waiting', 2: 'waiting' });
  });
});

describe('a project with a problem', () => {
  const problem = async (world: World) => {
    const result = await run({ issues: { 1: {}, 2: {} }, ...world });
    expect(states(result.status)).toEqual({ 1: 'paused', 2: 'paused' });
    expect(result.messages).toHaveLength(1);
    return result.messages[0]?.text;
  };
  const hidden = ' All its tasks are hidden until this is solved.';

  it('archived, renamed, private, closed to PRs, another license, consent removed', async () => {
    expect(await problem({ repo: { isArchived: true } })).toBe(`${REPO} is archived, so nobody can contribute to it.${hidden}`);
    expect(await problem({ repo: { name: 'example-owner/dates' } })).toBe(`${REPO} is now called example-owner/dates. Rename its folder, and the repo and issue fields.${hidden}`);
    expect(await problem({ repo: null })).toBe(`${REPO} doesn't exist or is private, so nobody can contribute to it.${hidden}`);
    expect(await problem({ repo: { pullRequestPolicy: 'COLLABORATORS_ONLY' } })).toBe(`${REPO} accepts PRs only from its own team.${hidden}`);
    expect(await problem({ license: 'GNU GENERAL PUBLIC LICENSE' })).toMatch(/isn't MIT/);
    expect(await problem({ consent: 'No AI please' })).toMatch(/^The sentence in consent\.quote isn't at that link\./);
  });

  it('each task says why, for people who come with a direct link, and without names of people', async () => {
    const reason = async (world: World) => (await run(world)).status.tasks[`${REPO}#1`]?.reason;
    expect(await reason({ repo: { isArchived: true } })).toBe("The project is archived, private or gone, or its issues are turned off.");
    expect(await reason({ license: 'GNU GENERAL PUBLIC LICENSE' })).toBe("The project isn't under the MIT license any more.");
    expect(await reason({ consent: 'No AI please' })).toBe("The project's agreement isn't where it was any more.");
    expect(await reason({ agreedBy: 'someone-else' })).toBe('The person who agreed to be listed is not shown as a maintainer any more.');
    expect(await reason({ repo: { name: 'example-owner/dates' } })).toBe('The project has a new name, and the list has to be updated.');
  });

  it('the name leads to another project now', async () => {
    const previous = { projects: { [REPO]: { id: 5, language: 'Go' } }, tasks: { [`${REPO}#1`]: { state: 'available' as const, checked: daysAgo(1) } } };
    const closed = { isOpen: false, closedAt: daysAgo(3) };
    const result = await run({ previous, issues: { 1: closed } });
    expect(states(result.status)).toEqual({ 1: 'paused' });
    expect(result.remove).toEqual([]);
    expect(result.messages[0]?.text).toBe(`${REPO} is a different repository now, with the same name.${hidden}`);
    expect(result.status.projects[REPO]).toMatchObject({ id: 5 });
  });

  it('is told once, and again when it comes back after it was solved', async () => {
    const first = await run({ repo: { isArchived: true } });
    expect(first.messages).toHaveLength(1);
    const second = await run({ repo: { isArchived: true }, previous: first.status });
    expect(second.messages).toEqual([]);
    const solved = await run({ previous: second.status });
    expect(states(solved.status)).toEqual({ 1: 'available' });
    expect((await run({ repo: { isArchived: true }, previous: solved.status })).messages).toHaveLength(1);
  });
});

describe('a project whose tasks are under one issue', () => {
  const parent = { url: PARENT, isOpen: true };

  it('one that is not there is hidden alone', async () => {
    const result = await run({ under: true, issues: { 1: { parent }, 2: {} } });
    expect(states(result.status)).toEqual({ 1: 'available', 2: 'paused' });
    const text = `This issue isn't a sub-issue of ${PARENT}, where the project keeps its tasks. Add it there.`;
    expect(result.messages.map((m) => m.text)).toEqual([`${text} The task is hidden until this is solved.`]);
    expect(result.status.tasks[`${REPO}#2`]?.reason).toBe(text);
  });

  it('when that issue is closed, all of them are hidden, and Sagi is told once', async () => {
    const closed = { under: true, issues: { 1: { parent: { ...parent, isOpen: false } }, 2: { parent: { ...parent, isOpen: false } } } };
    const first = await run(closed);
    expect(states(first.status)).toEqual({ 1: 'paused', 2: 'paused' });
    expect(first.messages).toEqual([{ repo: REPO, text: `${PARENT}, the issue above all its tasks, is closed. All its tasks are hidden until this is solved.` }]);
    expect(first.status.tasks[`${REPO}#1`]?.reason).toBe("The issue above all the project's tasks is closed.");
    expect((await run({ ...closed, previous: first.status })).messages).toEqual([]);
    expect(states((await run({ under: true, issues: { 1: { parent }, 2: { parent } }, previous: first.status })).status)).toEqual({ 1: 'available', 2: 'available' });
  });

  it('the last task of the list, closed together with the issue above it, is just finished', async () => {
    const result = await run({ under: true, issues: { 1: { isOpen: false, closedAt: '2026-12-26T10:00:00Z', parent: { ...parent, isOpen: false } } } });
    expect(result).toMatchObject({ remove: [`${TORAH_FOLDER}/issue-1.yml`], messages: [] });
  });
});

it('a problem of a task is told once', async () => {
  const locked = { issues: { 1: { locked: true } } };
  const first = await run(locked);
  expect(first.messages).toEqual([{ repo: REPO, task: 'Dates in Adar I and Adar II come out on the wrong day', issue: `https://github.com/${REPO}/issues/1`, text: 'This issue is locked, so nobody could claim it. The task is hidden until this is solved.' }]);
  expect((await run({ ...locked, previous: first.status })).messages).toEqual([]);
});

it('a finished task: the file goes, a line in the history stays, and the project keeps its folder', async () => {
  const result = await run({ issues: { 1: { isOpen: false, closedAt: '2026-12-26T10:00:00Z' } }, history: [] });
  expect(result.remove).toEqual([`${TORAH_FOLDER}/issue-1.yml`]);
  expect(result.status.tasks).toEqual({});
  expect(result.history).toEqual([{ date: '2026-12-26', issue: `https://github.com/${REPO}/issues/1`, result: 'closed', pr: null, through_list: false }]);
});

describe('GitHub does not answer', () => {
  const previous = {
    checked: daysAgo(1),
    projects: { [REPO]: { id: 1001, language: 'TypeScript', told: ['B1'] } },
    tasks: { [`${REPO}#1`]: { state: 'claimed' as const, link: 'x', checked: daysAgo(1) }, [`${REPO}#2`]: { state: 'paused' as const, checked: daysAgo(1), told: ['D2'] } },
  };

  it('about one task: that one stays as it was, and still counts toward the limit', async () => {
    const result = await run({ issues: { 1: {}, 2: {} }, previous, max: 1, silent: (q) => q === 'issue 1' });
    expect(result.status.tasks[`${REPO}#1`]).toEqual(previous.tasks[`${REPO}#1`]);
    expect(states(result.status)).toEqual({ 1: 'claimed', 2: 'waiting' });
    expect(result.messages).toEqual([]);
  });

  it('about the project, its license, its consent or a PR: nothing changes', async () => {
    for (const question of ['license', 'consent']) {
      const result = await run({ issues: { 1: {}, 2: {} }, previous, silent: (q) => q === question });
      expect(result.status).toEqual({ ...previous, checked: NOW.toISOString() });
    }
    const withPr = { 1: { pullRequests: [pullRequest(9)] }, 2: {} };
    expect((await run({ issues: withPr, previous, silent: (q) => q === 'PR 9' })).status.tasks[`${REPO}#1`]).toEqual(previous.tasks[`${REPO}#1`]);
  });

  it('about anything: also the date stays', async () => {
    expect((await run({ issues: { 1: {}, 2: {} }, previous, silent: () => true })).status).toEqual(previous);
  });

  it('about a new task: it is not shown yet', async () => {
    expect((await run({ silent: () => true })).status.tasks).toEqual({});
  });

  it('for more than three days: Sagi is told, once', async () => {
    const old = { ...previous, tasks: { [`${REPO}#1`]: { state: 'available' as const, checked: daysAgo(4) } } };
    const first = await run({ previous: old, silent: (q) => q === 'issue 1' });
    expect(first.messages.map((m) => m.text)).toEqual(["GitHub hasn't answered about this task since 23 December 2026, so the list shows what was true then."]);
    expect(first.status.tasks[`${REPO}#1`]).toMatchObject({ state: 'available', checked: daysAgo(4) });
    expect((await run({ previous: first.status, silent: (q) => q === 'issue 1' })).messages).toEqual([]);
  });
});

it('a mistake in the files of one project does not stop the others', async () => {
  const other = { state: 'available' as const, checked: daysAgo(9) };
  const board = { id: 7, language: 'Go' };
  const previous = { projects: { 'sample-org/issue-board': board }, tasks: { 'sample-org/issue-board#208': other } };
  const broken = { 'issue-208.yml': 'issue: [', 'project.yml': OTHER_PROJECT };
  const first = await run({ previous, broken });
  expect(states(first.status)).toMatchObject({ 1: 'available' });
  expect(first.messages).toEqual([{
    repo: 'sample-org/issue-board',
    text: expect.stringMatching(/^There is a mistake in the files of this project: projects\/sample-org\/issue-board\/issue-208\.yml, line 1: this isn't valid YAML .* All its tasks are hidden until this is solved\.$/),
  }]);
  // The rest of what we knew stays for the day it is solved.
  expect(first.status.projects['sample-org/issue-board']).toEqual({ ...board, told: ['files'] });
  expect(first.status.tasks['sample-org/issue-board#208']).toEqual({ ...other, state: 'paused', reason: 'There is a mistake in its files on the list.' });
  expect((await run({ previous: first.status, broken })).messages).toEqual([]);
});
