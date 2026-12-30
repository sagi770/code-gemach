import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { readEntries } from '../../src/entries/repository.js';
import {
  OTHER_FOLDER, OTHER_PROJECT, OTHER_TASK, TORAH_FOLDER, TORAH_PROJECT, TORAH_TASK, UNDER_PARENT,
} from '../helpers/entries.js';

let root: string;
beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'gemach-')); });
afterEach(() => rmSync(root, { recursive: true, force: true }));

function write(files: Record<string, string>): void {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
}
const both = {
  [`${TORAH_FOLDER}/project.yml`]: TORAH_PROJECT,
  [`${TORAH_FOLDER}/issue-1.yml`]: TORAH_TASK,
  [`${OTHER_FOLDER}/project.yml`]: OTHER_PROJECT,
  [`${OTHER_FOLDER}/issue-208.yml`]: OTHER_TASK,
};
const messages = () => readEntries(root).findings.map((f) => `${f.check} ${f.message}`);

it('reads both examples, sorted by name', () => {
  write(both);
  const r = readEntries(root);
  expect(r.findings).toEqual([]);
  expect(r.projects.map((p) => p.entry.repo)).toEqual(['example-owner/hebrew-dates', 'sample-org/issue-board']);
  expect(r.tasks.map((t) => t.entry.number)).toEqual([1, 208]);
});

it('an empty list is fine', () => {
  expect(readEntries(root)).toEqual({ projects: [], tasks: [], findings: [] });
});

it('A4: folder, file name, repo and issue agree', () => {
  write({ ...both, [`${TORAH_FOLDER}/issue-7.yml`]: TORAH_TASK });
  rmSync(join(root, TORAH_FOLDER, 'issue-1.yml'));
  expect(messages()).toEqual([`A4 ${TORAH_FOLDER}/issue-7.yml: this file should be projects/example-owner/hebrew-dates/issue-1.yml.`]);
});

it('A4: a project in the wrong folder', () => {
  write({ 'projects/someone/else/project.yml': TORAH_PROJECT });
  expect(messages()).toEqual(['A4 projects/someone/else/project.yml: this file should be projects/example-owner/hebrew-dates/project.yml.']);
});

it('A4: other files do not belong there', () => {
  write({ ...both, [`${TORAH_FOLDER}/notes.md`]: 'x', 'projects/readme.txt': 'x', [`${TORAH_FOLDER}/deep/issue-1.yml`]: TORAH_TASK });
  expect(messages()).toEqual([
    `A4 ${TORAH_FOLDER}/deep: only project.yml and issue-<number>.yml files belong in projects/<owner>/<repo>/.`,
    `A4 ${TORAH_FOLDER}/notes.md: only project.yml and issue-<number>.yml files belong in projects/<owner>/<repo>/.`,
    'A4 projects/readme.txt: only project.yml and issue-<number>.yml files belong in projects/<owner>/<repo>/.',
  ]);
});

it('never follows a symbolic link and never reads a huge file', () => {
  write({ ...both, 'secret.txt': 'top secret' });
  symlinkSync(join(root, 'secret.txt'), join(root, TORAH_FOLDER, 'issue-2.yml'));
  symlinkSync(root, join(root, 'projects/loop'));
  write({ [`${TORAH_FOLDER}/issue-3.yml`]: 'x'.repeat(30_000) });
  const found = messages();
  expect(found).toEqual([
    `A4 ${TORAH_FOLDER}/issue-2.yml: this should be an ordinary file, not a link.`,
    `A4 ${TORAH_FOLDER}/issue-3.yml: this file is too big for an entry.`,
    'A4 projects/loop: this should be an ordinary folder, not a link.',
  ]);
  expect(found.join()).not.toContain('top secret');
});

it('A6: a task needs its project', () => {
  write({ [`${TORAH_FOLDER}/issue-1.yml`]: TORAH_TASK });
  expect(messages()).toEqual([
    'A6 There is no project.yml for example-owner/hebrew-dates. Add it in the same PR. CONTRIBUTING.md shows how.',
  ]);
});

it('A6 is not reported when project.yml is there but broken', () => {
  write({ ...both, [`${TORAH_FOLDER}/project.yml`]: 'repo: "x' });
  expect(readEntries(root).findings.map((f) => f.check)).toEqual(['A2']);
});

describe('A8: how many tasks one project has', () => {
  const upTo = (last: number) => {
    for (let n = 1; n <= last; n++) write({ [`${TORAH_FOLDER}/issue-${n}.yml`]: TORAH_TASK.replace('issues/1\n', `issues/${n}\n`) });
  };

  it('up to 5', () => {
    write(both);
    upTo(6);
    expect(messages()).toEqual([
      'A8 This PR would put 6 tasks of example-owner/hebrew-dates on the list. The limit is 5, so that its maintainers can keep up.',
    ]);
  });

  it('with a parent issue, as many as GitHub puts under one', () => {
    write({ [`${TORAH_FOLDER}/project.yml`]: TORAH_PROJECT + UNDER_PARENT });
    upTo(100);
    expect(messages()).toEqual([]);
    upTo(101);
    expect(messages()).toEqual([
      "A8 This PR would put 101 tasks of example-owner/hebrew-dates on the list. The limit is 100, because GitHub doesn't put more than that under one issue.",
    ]);
  });

  it('is not said about a project.yml that nobody can read, because the parent issue may be in it', () => {
    write({ [`${TORAH_FOLDER}/project.yml`]: 'repo: "x' });
    upTo(6);
    expect(readEntries(root).findings.map((f) => f.check)).toEqual(['A2']);
  });
});
