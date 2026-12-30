import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { liveClaim } from '../../src/claims.js';
import { checkReady } from '../../src/checks/issue.js';
import { parseTask } from '../../src/entries/parse.js';
import type { GitHub } from '../../src/github/client.js';
import { fetchPullRequest, fetchTask } from '../../src/github/facts.js';
import { TORAH_FOLDER, TORAH_TASK } from '../helpers/entries.js';
import { MadeUpGitHub, type World } from './github.js';
import { ISSUE, newWorld, PARENT_LINK, SCENARIOS, writeShell } from './start.js';

/** Our own code, reading the made-up GitHub. */
function read(change?: (world: World) => void) {
  const world = newWorld();
  change?.(world);
  const github = new MadeUpGitHub('/nowhere', world);
  const gh = {
    graphql: async (query: string, v: { owner: string; name: string; number: number }) =>
      query.includes('query Task') ? github.taskAnswer(v.owner, v.name, v.number) : github.pullRequestAnswer(v.owner, v.name, v.number),
  } as unknown as GitHub;
  return { github, gh, task: () => fetchTask(gh, 'example-owner/hebrew-dates', 1) };
}

it('the made-up GitHub answers in the shape that our code reads', async () => {
  const { issue, repo } = await read().task();
  expect(repo).toMatchObject({ id: 1001, name: 'example-owner/hebrew-dates', defaultBranch: 'main' });
  expect(issue).toMatchObject({ isOpen: true, body: ISSUE, assignees: [], pullRequests: [] });
  expect(issue?.comments[0]?.association).toBe('OWNER');
  expect(checkReady(parseTask(TORAH_TASK, `${TORAH_FOLDER}/issue-1.yml`).loaded!, issue!)).toEqual([]);
});

it('someone else has claimed it', async () => {
  const { issue } = await read((world) => SCENARIOS['claimed']?.(world, '')).task();
  expect(liveClaim(issue!, new Date())?.login).toBe('yossi-r');
});

it('the parent issue is known from its tasks', async () => {
  const { issue } = await read((world) => SCENARIOS['library']?.(world, '')).task();
  expect(issue?.parent).toEqual({ url: PARENT_LINK, isOpen: true });
  expect((await read().task()).issue?.parent).toBeNull();
});

it.skipIf(spawnSync('jq', ['--version']).status !== 0)('the question about all the tasks shows which of them are free', () => {
  const { github } = read((world) => {
    SCENARIOS['library']?.(world, '');
    const { issues, pulls } = world.repos['example-owner/hebrew-dates']!;
    Object.assign(issues[3]!, { state: 'CLOSED' });
    issues[5] = { ...issues[2]!, title: 'Assigned', assignees: [{ login: 'noa-k', at: '2026-12-20T09:00:00Z' }] };
    issues[6] = { ...issues[2]!, title: 'In review' };
    issues[7] = { ...issues[2]!, title: 'Somewhere else' };
    delete issues[7].parent;
    const pull = { body: '', author: 'dana-levi', association: 'NONE', createdAt: '2026-12-20T09:00:00Z', closedAt: null, base: 'dev', branch: 'x', from: 'dana-levi/hebrew-dates', comments: [], reviews: [], lineComments: [], checks: [] };
    pulls[8] = { ...pull, title: 'For #6', state: 'OPEN' };
    pulls[9] = { ...pull, title: 'For #2', state: 'CLOSED' };
  });
  const filter = readFileSync(fileURLToPath(new URL('../../skills/code-gemach/references/tasks.jq', import.meta.url)), 'utf8');
  const lines = execFileSync('jq', ['-rc', filter], { input: JSON.stringify({ data: github.tasksAnswer('example-owner', 'hebrew-dates', 4) }), encoding: 'utf8' });
  const tasks = lines.trim().split('\n').map((line) => JSON.parse(line) as Record<string, unknown>);
  expect(tasks).toEqual([
    { number: 1, title: expect.stringContaining('אדר ב׳'), claims: [{ login: 'yossi-r', createdAt: expect.any(String), lines: [expect.stringMatching(/^<!-- code-gemach:claim until=\S+ -->$/)] }] },
    { number: 2, title: 'Write a date back as text' },
    { number: 5, title: 'Assigned', assigned: ['noa-k'] },
    { number: 6, title: 'In review', openPrs: ['https://github.com/example-owner/hebrew-dates/pull/8 by dana-levi'] },
  ]);
});

it('"Fixes #1" ties a PR to the issue only when it goes into the default branch, as on GitHub', async () => {
  const relation = async (base: string) => {
    const { issue } = await read((world) => {
      world.repos['example-owner/hebrew-dates']!.pulls[3] = {
        title: 'Read a geresh', body: 'Fixes #1', author: 'dana-levi', association: 'NONE', state: 'OPEN', createdAt: '2026-12-20T09:00:00Z', closedAt: null,
        base, branch: 'issue-1', from: 'dana-levi/hebrew-dates', comments: [], reviews: [], lineComments: [], checks: [],
      };
    }).task();
    return issue?.pullRequests.map((pr) => pr.relation);
  };
  expect(await relation('main')).toEqual(['links to']);
  expect(await relation('dev')).toEqual(['mentions']);
});

it('GitHub is not asked about a PR that is not there', async () => {
  await expect(fetchPullRequest(read().gh, 'example-owner/hebrew-dates', 9)).rejects.toThrow(/Could not resolve/);
});

it('asking for help changes nothing', () => {
  const root = mkdtempSync(join(tmpdir(), 'gemach-help-'));
  try {
    new MadeUpGitHub(root, newWorld()).save();
    const gh = fileURLToPath(new URL('gh.ts', import.meta.url));
    execFileSync(process.execPath, ['--import', 'tsx', gh, 'repo', 'fork', 'example-owner/hebrew-dates', '--help'], { env: { ...process.env, REHEARSAL: root } });
    const world = JSON.parse(readFileSync(join(root, 'world.json'), 'utf8')) as World;
    expect(Object.keys(world.repos)).toEqual(Object.keys(newWorld().repos));
    expect(world.log).toHaveLength(1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// Codex starts every command in a login shell. There, a line like Homebrew's in the person's own start files puts the real gh first.
it.skipIf(spawnSync('zsh', ['-c', 'true']).status !== 0)('every shell finds the stand-in, and nothing that signs in the real gh', () => {
  const root = mkdtempSync(join(tmpdir(), 'gemach-shell-'));
  try {
    for (const folder of ['bin', 'home/real']) mkdirSync(join(root, folder), { recursive: true });
    writeFileSync(join(root, 'home/real/gh'), '#!/bin/sh\n', { mode: 0o755 });
    writeFileSync(join(root, 'home/.zprofile'), `export PATH='${root}/home/real':"$PATH" GH_TOKEN=secret\n`);
    writeShell(root);
    const inShell = (options: string): string[] =>
      execFileSync('/bin/sh', ['-c', `. '${root}/env.sh' && exec zsh ${options} 'command -v gh; echo "token: $GH_TOKEN"; echo "sign-in: $GH_CONFIG_DIR"'`], {
        encoding: 'utf8', env: { HOME: join(root, 'home'), PATH: process.env['PATH'], GH_TOKEN: 'secret' },
      }).trim().split('\n');
    const shells = ['-c', '-lc', '-lic'].map((options) => [options, ...inShell(options)]);
    expect(shells).toEqual(['-c', '-lc', '-lic'].map((options) => [options, `${root}/bin/gh`, 'token: ', `sign-in: ${root}/signed-out`]));
    expect(readdirSync(join(root, 'signed-out'))).toEqual([]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
