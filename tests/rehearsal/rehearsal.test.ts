import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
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
import { ISSUE, newWorld, SCENARIOS } from './start.js';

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
