import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { build, checkBuilt } from '../../src/readme/build.js';
import { OTHER_FOLDER, OTHER_PROJECT, TORAH_FOLDER, TORAH_PROJECT, TORAH_TASK } from '../helpers/entries.js';

let root: string;
const write = (path: string, text: string) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const TEMPLATE = `# Name

<!-- generated:status -->
old
<!-- /generated:status -->

A strong model: <!-- generated:models -->old<!-- /generated:models -->.

## A

<!-- generated:torah -->

old

<!-- /generated:torah -->

## B

<!-- generated:other -->

<!-- /generated:other -->
`;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'gemach-'));
  write('README.md', TEMPLATE);
  write('README.he.md', TEMPLATE);
  write('models.yml', 'checked: 2026-12-24\nstrong:\n  - name: Claude Opus\n    from: "5"\n');
  write('state/status.json', JSON.stringify({
    checked: '2026-12-27T04:00:00Z', projects: {}, tasks: { 'example-owner/hebrew-dates#1': { state: 'available', checked: '' } },
  }));
  write('state/history.json', '[]\n');
  write(`${TORAH_FOLDER}/project.yml`, TORAH_PROJECT);
  write(`${TORAH_FOLDER}/issue-1.yml`, TORAH_TASK);
  write('skills/one/SKILL.md', 'the skill');
  write('skills/one/references/a.md', 'a');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

it('fills the marked parts and leaves the rest', () => {
  expect(build(root)).toEqual([]);
  const en = read('README.md');
  expect(en).toMatch(/^# Name\n\n<!-- generated:status -->\nLast checked: 27 December 2026\n<!-- \/generated:status -->\n/);
  expect(en).toContain('A strong model: <!-- generated:models -->Claude Opus<!-- /generated:models -->.');
  expect(en).toContain('<!-- generated:torah -->\n\n### hebrew-dates\n');
  expect(en).toContain('```\n\n<!-- /generated:torah -->\n\n## B\n');
  expect(read('README.he.md')).toContain('נבדק לאחרונה: 27 בדצמבר 2026');
});

it('copies the skills for both kinds of tools, and removes only its own old files', () => {
  write('.agents/skills/one/old.md', 'x');
  write('.claude/skills/mine/SKILL.md', 'someone else');
  write('.claude/settings.local.json', '{}');
  build(root);
  for (const folder of ['.agents', '.claude']) {
    expect(read(`${folder}/skills/one/SKILL.md`)).toBe('the skill');
    expect(read(`${folder}/skills/one/references/a.md`)).toBe('a');
  }
  expect(existsSync(join(root, '.agents/skills/one/old.md'))).toBe(false);
  expect(read('.claude/skills/mine/SKILL.md')).toBe('someone else');
  expect(existsSync(join(root, '.claude/settings.local.json'))).toBe(true);
});

it('F2 notices a file that was not built', () => {
  const message = 'Some generated files are out of date. Run npm run build and commit the result.';
  build(root);
  expect(checkBuilt(root)).toEqual([]);
  write('.claude/skills/one/SKILL.md', 'changed by hand');
  write('README.he.md', read('README.he.md').replace('נבדק', 'נראה'));
  expect(checkBuilt(root).map((f) => [f.check, f.message, f.file])).toEqual([
    ['F2', message, '.claude/skills/one/SKILL.md'],
    ['F2', message, 'README.he.md'],
  ]);
  rmSync(join(root, '.agents/skills/one'), { recursive: true });
  build(root);
  write('.agents/skills/one/extra.md', 'x');
  expect(checkBuilt(root).map((f) => f.file)).toEqual(['.agents/skills/one/extra.md']);
});

it('says so when a marker is missing, and changes nothing', () => {
  write('README.he.md', TEMPLATE.replace('<!-- /generated:torah -->', ''));
  expect(() => build(root)).toThrow('README.he.md should have <!-- generated:torah --> and <!-- /generated:torah --> once each, in this order.');
  expect(read('README.md')).toBe(TEMPLATE);
});

it('leaves out a project with a mistake in its files, and builds the rest', () => {
  write(`${OTHER_FOLDER}/project.yml`, OTHER_PROJECT);
  write(`${OTHER_FOLDER}/issue-208.yml`, 'issue: [');
  expect(build(root)).toEqual([OTHER_FOLDER]);
  expect(read('README.md')).toContain('### hebrew-dates');
  expect(read('README.md')).not.toContain('issue-board');
  expect(checkBuilt(root)).toEqual([]);
});
