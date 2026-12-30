import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type Change, checkChanges, readChanges, sortChanges } from '../../src/entries/changes.js';
import { TORAH_FOLDER, TORAH_TASK, edit } from '../helpers/entries.js';

const added = (...paths: string[]): Change[] => paths.map((path) => ({ status: 'A', path }));

it('knows an entry PR from another one', () => {
  expect(sortChanges(added('src/a.ts')).isEntryPr).toBe(false);
  expect(sortChanges(added(`${TORAH_FOLDER}/project.yml`)).isEntryPr).toBe(true);
  expect(sortChanges([{ status: 'D', path: `${TORAH_FOLDER}/issue-1.yml` }])).toMatchObject({ isEntryPr: true, onlyDeletes: true });
});

it('A1: an entry PR touches nothing else', () => {
  const changes = added(`${TORAH_FOLDER}/project.yml`, 'README.md', 'src/a.ts');
  expect(checkChanges(changes).map((f) => `${f.check} ${f.message}`)).toEqual([
    'A1 This PR changes list entries and also README.md, src/a.ts. Keep an entry PR to files under projects/. The READMEs and state/ are written automatically.',
  ]);
  expect(checkChanges(added(`${TORAH_FOLDER}/project.yml`))).toEqual([]);
});

it('A1: a long list of files is cut short', () => {
  const others = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  expect(checkChanges(added(`${TORAH_FOLDER}/project.yml`, ...others))[0]?.message).toContain('and also a, b, c, d, e and 2 more.');
});

it('A8: up to 5 new tasks in one PR', () => {
  const six = [1, 2, 3, 4, 5, 6].map((n) => `projects/o${n}/r/issue-${n}.yml`);
  expect(checkChanges(added(...six)).map((f) => `${f.check} ${f.message}`)).toEqual([
    'A8 This PR adds 6 tasks. The limit is 5 in one PR, so that each of them gets a real look.',
  ]);
  expect(checkChanges(added(...six.slice(1)))).toEqual([]);
});

it('A8: tasks under a parent issue are of one kind, so they do not count', () => {
  const lessons = Array.from({ length: 30 }, (_, i) => `${TORAH_FOLDER}/issue-${i + 1}.yml`);
  const others = [1, 2, 3, 4, 5, 6].map((n) => `projects/o${n}/r/issue-${n}.yml`);
  expect(checkChanges(added(...lessons, ...others.slice(1)), [], [TORAH_FOLDER])).toEqual([]);
  expect(checkChanges(added(...lessons, ...others), [], [TORAH_FOLDER]).map((f) => f.check)).toEqual(['A8']);
  expect(checkChanges(added(...lessons), [], ['projects/o1/r']).map((f) => f.check)).toEqual(['A8']);
});

it('A5: the issue is already on the list under another spelling', () => {
  const known = ['projects/Example-Owner/hebrew-dates/issue-1.yml'];
  expect(checkChanges(added(`${TORAH_FOLDER}/issue-1.yml`), known).map((f) => `${f.check} ${f.message}`)).toEqual([
    'A5 example-owner/hebrew-dates#1 is already on the list.',
  ]);
  // The same PR takes the old spelling away.
  expect(checkChanges([...added(`${TORAH_FOLDER}/issue-1.yml`), { status: 'D', path: known[0]! }], known)).toEqual([]);
});

it('reads the changes of a merge commit, with strange file names', () => {
  const root = mkdtempSync(join(tmpdir(), 'gemach-'));
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: root });
  const write = (path: string, text: string) => writeFileSync(join(root, path), text);
  try {
    git('init', '-q', '-b', 'main');
    mkdirSync(join(root, TORAH_FOLDER), { recursive: true });
    write(`${TORAH_FOLDER}/issue-1.yml`, TORAH_TASK);
    write('gone.txt', 'x');
    git('add', '-A');
    git('commit', '-qm', 'one');
    git('switch', '-qc', 'pr');
    write(`${TORAH_FOLDER}/issue-1.yml`, edit(TORAH_TASK, 'size: small', 'size: medium'));
    write('a strange "name" גם.txt', 'x');
    rmSync(join(root, 'gone.txt'));
    git('add', '-A');
    git('commit', '-qm', 'two');
    git('switch', '-q', 'main');
    write('unrelated.txt', 'came later');
    git('add', '-A');
    git('commit', '-qm', 'three');
    git('merge', '-q', '--no-ff', '-m', 'merge', 'pr');
    expect(readChanges(root).sort((a, b) => a.status.localeCompare(b.status))).toEqual([
      { status: 'A', path: 'a strange "name" גם.txt' },
      { status: 'D', path: 'gone.txt' },
      { status: 'M', path: `${TORAH_FOLDER}/issue-1.yml` },
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
