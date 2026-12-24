import { readdirSync, readFileSync } from 'node:fs';
import { parse } from 'yaml';

interface Step { uses?: string; run?: string; if?: string; with?: Record<string, unknown>; 'working-directory'?: string }
interface Workflow { on: Record<string, unknown>; permissions?: unknown; jobs: Record<string, { permissions?: unknown; steps: Step[] }> }

const FOLDER = new URL('../.github/workflows/', import.meta.url);
const files = readdirSync(FOLDER).sort();
const text = (name: string): string => readFileSync(new URL(name, FOLDER), 'utf8');
const read = (name: string): Workflow => parse(text(name)) as Workflow;
const steps = (name: string): Step[] => Object.values(read(name).jobs).flatMap((job) => job.steps);

it('there are two, and every rule below looks at both', () => {
  expect(files).toEqual(['check.yml', 'update-list.yml']);
});

describe.each(files)('%s', (name) => {
  it('has no secrets, and nothing starts it with the rights of this repository on the code of a stranger', () => {
    expect(text(name)).not.toMatch(/\bsecrets\s*[.[:]/);
    for (const event of ['pull_request_target', 'workflow_run', 'issue_comment', 'issues']) expect(read(name).on).not.toHaveProperty(event);
  });

  it('pins every action to a commit', () => {
    for (const { uses } of steps(name)) if (uses) expect(uses).toMatch(/^[\w./-]+@[\da-f]{40}$/);
  });

  it('puts nothing that a stranger wrote into a command', () => {
    for (const { run } of steps(name)) expect(run ?? '').not.toContain('${{');
  });

  it('says once what it may do', () => {
    for (const job of Object.values(read(name).jobs)) expect(job.permissions).toBeUndefined();
  });
});

describe('the check of a PR', () => {
  it('may only read', () => {
    expect(read('check.yml').on).toEqual({ pull_request: null });
    expect(read('check.yml').permissions).toEqual({ contents: 'read', issues: 'read' });
  });

  it('takes the scripts from main, and runs nothing from an entry PR', () => {
    const checkouts = steps('check.yml').filter((s) => s.uses?.startsWith('actions/checkout@'));
    expect(checkouts.map((s) => [s.with?.['path'], s.with?.['ref'], s.with?.['persist-credentials']])).toEqual([['main', 'main', false], ['pr', undefined, false]]);
    for (const step of steps('check.yml').filter((s) => s.run)) {
      if (step['working-directory'] === 'pr') expect(step.if).toBe("steps.entries.outputs.entry == 'false'");
      else expect(step['working-directory']).toBe('main');
    }
  });
});

describe('the daily job', () => {
  it('runs every day except Shabbat, and after every change of an entry', () => {
    const { on } = read('update-list.yml');
    expect(on['schedule']).toEqual([{ cron: expect.stringMatching(/^\d+ \d+ \* \* 0-5$/) }]);
    expect(on['push']).toEqual({ branches: ['main'], paths: ['projects/**'] });
  });

  it('may write the list and the message to Sagi, and nothing else', () => {
    expect(read('update-list.yml').permissions).toEqual({ contents: 'write', issues: 'write' });
  });
});
