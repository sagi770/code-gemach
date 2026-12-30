import { parseProject, parseTask } from '../../src/entries/parse.js';
import {
  LESSON, OTHER_FOLDER, OTHER_PROJECT, OTHER_TASK, PARENT, TORAH_FOLDER, TORAH_PROJECT, TORAH_TASK, UNDER_PARENT, edit,
} from '../helpers/entries.js';

const P = `${TORAH_FOLDER}/project.yml`;
const T = `${TORAH_FOLDER}/issue-1.yml`;
const project = (text: string) => parseProject(text, P);
const task = (text: string) => parseTask(text, T);
const messages = (r: { findings: { check: string; message: string }[] }) => r.findings.map((f) => `${f.check} ${f.message}`);

describe('the two examples', () => {
  it('pass', () => {
    expect(project(TORAH_PROJECT).findings).toEqual([]);
    expect(task(TORAH_TASK).findings).toEqual([]);
    expect(parseProject(OTHER_PROJECT, `${OTHER_FOLDER}/project.yml`).findings).toEqual([]);
    expect(parseTask(OTHER_TASK, `${OTHER_FOLDER}/issue-208.yml`).findings).toEqual([]);
  });

  it('are read with their defaults', () => {
    const { loaded } = project(TORAH_PROJECT);
    expect(loaded?.entry).toMatchObject({
      repo: 'example-owner/hebrew-dates', section: 'torah', claim: 'comment', for: 'anyone', max_active: 2,
      ai: { disclosure: 'pr', pr_text_by: 'either' },
    });
    expect(loaded?.entry.what.en).toBe(
      'Reads Hebrew dates the way people write them (Hebrew letters, English spelling, Rosh Chodesh) and turns them into a day, a month and a year.',
    );
    const t = task(TORAH_TASK).loaded?.entry;
    expect(t).toMatchObject({ repo: 'example-owner/hebrew-dates', number: 1, kind: 'bug', needs: [], unrelated_prs: [] });
    expect(t?.calendar?.opinion).toMatch(/^None is involved/);
  });
});

describe('A2 format', () => {
  it('names the line and the usual fix', () => {
    const r = task(edit(TORAH_TASK, 'kind: bug', 'kind: "bug'));
    expect(r.loaded).toBeNull();
    expect(r.findings).toHaveLength(1);
    expect(r.findings[0]).toMatchObject({ check: 'A2', file: T });
    expect(r.findings[0]?.message).toMatch(
      new RegExp(`^${T.replaceAll('.', '\\.')}, line \\d+: this isn't valid YAML \\(.+\\)\\. The usual fix is to put the text on its own line after >-\\.$`),
    );
  });

  it('catches a colon inside unquoted text', () => {
    const r = task(edit(TORAH_TASK, 'en: Dates in Adar I and Adar II', 'en: Dates: in Adar I and Adar II'));
    expect(r.findings.map((f) => f.check)).toEqual(['A2']);
    expect(r.findings[0]?.line).toBe(4);
  });

  it('refuses a file that is not a set of fields', () => {
    expect(messages(task('just a sentence'))[0]).toMatch(/^A2 .*line 1: this isn't valid YAML/);
    expect(messages(task(''))[0]).toMatch(/^A2 .*line 1: this isn't valid YAML/);
  });
});

describe('A3 fields', () => {
  it('missing', () => {
    expect(messages(task(edit(TORAH_TASK, 'size: small\n', '')))).toEqual([`A3 ${T}: size is missing.`]);
    expect(messages(task(edit(TORAH_TASK, /  he: תאריכים.*\n/, '')))).toEqual([`A3 ${T}: title.he is missing.`]);
    expect(messages(project(edit(TORAH_PROJECT, /consent:[\s\S]*$/, '')))).toEqual([`A3 ${P}: consent is missing.`]);
    expect(messages(task(edit(TORAH_TASK, 'size: small', 'size:')))).toEqual([`A3 ${T}: size is missing.`]);
  });

  it('unknown, with the closest name', () => {
    expect(messages(task(edit(TORAH_TASK, 'size: small', 'sise: small')))).toEqual([
      `A3 ${T}: size is missing.`,
      `A3 ${T}: we don't know the field sise. Did you mean size?`,
    ]);
    expect(messages(project(`${TORAH_PROJECT}license_not: x\n`))).toEqual([
      `A3 ${P}: we don't know the field license_not. Did you mean license_note?`,
    ]);
    expect(messages(project(`${TORAH_PROJECT}favourite_colour: blue\n`))).toEqual([
      `A3 ${P}: we don't know the field favourite_colour.`,
    ]);
  });

  it('parent_issue is an issue of the project itself', () => {
    const under = (link: string) => project(`${TORAH_PROJECT}parent_issue: ${link}\n`);
    expect(project(TORAH_PROJECT + UNDER_PARENT).loaded?.entry.parent_issue).toBe(PARENT);
    expect(under(`${PARENT}/`).loaded?.entry.parent_issue).toBe(PARENT);
    expect(project(TORAH_PROJECT).loaded?.entry).not.toHaveProperty('parent_issue');
    expect(messages(under('50'))).toEqual([`A3 ${P}: parent_issue should be the full link, for example https://github.com/owner/name/issues/231.`]);
    expect(messages(under('https://github.com/example-owner/another/issues/50'))).toEqual([`A3 ${P}: parent_issue should be an issue of example-owner/hebrew-dates itself.`]);
    expect(under('50').loaded).toBeNull();
  });

  it('only allowed values', () => {
    expect(messages(task(edit(TORAH_TASK, 'size: small', 'size: tiny')))).toEqual([
      `A3 ${T}: size must be one of small, medium, large.`,
    ]);
    expect(messages(project(edit(TORAH_PROJECT, 'section: torah', 'section: jewish')))).toEqual([
      `A3 ${P}: section must be one of torah, other.`,
    ]);
    expect(messages(project(`${TORAH_PROJECT}max_active: 9\n`))).toEqual([`A3 ${P}: max_active must be a number from 0 to 5.`]);
  });

  it('points to the line of the field', () => {
    const r = task(edit(TORAH_TASK, 'size: small', 'size: tiny'));
    const line = edit(TORAH_TASK, 'size: small', 'size: tiny').split('\n').indexOf('size: tiny') + 1;
    expect(r.findings[0]).toMatchObject({ file: T, line });
  });

  it('fields that need each other', () => {
    expect(messages(project(`${TORAH_PROJECT}claim: command\n`))).toEqual([`A3 ${P}: claim_command is missing.`]);
    expect(messages(project(`${TORAH_PROJECT}claim_command: /assign\n`))).toEqual([
      `A3 ${P}: claim_command only works together with claim: command.`,
    ]);
    expect(messages(project(`${TORAH_PROJECT}ai:\n  disclosure: pr-and-commits\n`))).toEqual([`A3 ${P}: ai.commit_trailer is missing.`]);
    expect(project(`${TORAH_PROJECT}claim: command\nclaim_command: /assign\n`).findings).toEqual([]);
  });

  it('wrong kinds of values', () => {
    expect(messages(task(edit(TORAH_TASK, /title:\n.*\n.*\n/, 'title: Dates in Adar\n')))).toEqual([
      `A3 ${T}: title should have en and he under it.`,
    ]);
    expect(messages(task(`${TORAH_TASK}unrelated_prs: twelve\n`))).toEqual([
      `A3 ${T}: unrelated_prs should be a list of numbers, for example [12, 15].`,
    ]);
    expect(messages(task(`${TORAH_TASK}needs: Windows\n`))).toEqual([`A3 ${T}: needs should be a list, for example [Windows].`]);
    expect(messages(task(edit(TORAH_TASK, /issue: .*\n/, 'issue: 1\n')))).toEqual([
      `A3 ${T}: issue should be the full link, for example https://github.com/owner/name/issues/231.`,
    ]);
    expect(messages(project(edit(TORAH_PROJECT, 'repo: example-owner/hebrew-dates', 'repo: hebrew-dates')))).toEqual([
      `A3 ${P}: repo should be owner/name, spelled as on GitHub.`,
    ]);
  });

  it('accepts a title that is only a number', () => {
    expect(task(edit(TORAH_TASK, /en: Dates in Adar.*\n/, 'en: 404\n')).loaded?.entry.title.en).toBe('404');
  });
});

describe('A7 text', () => {
  it('lengths', () => {
    expect(messages(project(edit(TORAH_PROJECT, /en: >-\n.*\n.*\n/, 'en: Reads dates.\n')))).toEqual([
      `A7 ${P}: what.en has 12 characters and should have 40 to 200.`,
    ]);
    const long = 'x'.repeat(91);
    expect(messages(task(edit(TORAH_TASK, /en: Dates in Adar.*\n/, `en: ${long}\n`)))).toEqual([
      `A7 ${T}: title.en has 91 characters and should have 1 to 90.`,
    ]);
    expect(messages(project(`${TORAH_PROJECT}notes: ${'x'.repeat(301)}\n`))).toEqual([
      `A7 ${P}: notes has 301 characters and should have 1 to 300.`,
    ]);
  });

  it('Hebrew in the Hebrew fields, English in the English ones', () => {
    expect(messages(task(edit(TORAH_TASK, /he: תאריכים.*\n/, 'he: Dates come out on the wrong day\n')))).toEqual([
      `A7 ${T}: title.he should be in Hebrew.`,
    ]);
    expect(messages(task(edit(TORAH_TASK, /en: Dates in Adar.*\n/, 'en: תאריכים יוצאים ביום הלא נכון\n')))).toEqual([
      `A7 ${T}: title.en should be in English.`,
    ]);
  });

  it.each([
    ['a link', 'See https://example.com for the wrong dates'],
    ['a Markdown link', 'Dates in [Adar](x) come out wrong'],
    ['HTML', 'Dates in <b>Adar</b> come out wrong'],
    ['a comment', 'Dates in Adar <!-- hidden --> come out wrong'],
    ['code marks', 'Dates in `Adar` come out wrong'],
    ['bold', 'Dates in **Adar** come out wrong'],
    ['an entity', 'Dates in Adar &amp; Nisan come out wrong'],
  ])('plain text only: %s', (_name, text) => {
    expect(messages(task(edit(TORAH_TASK, /en: Dates in Adar.*\n/, `en: >-\n    ${text}\n`)))).toEqual([
      `A7 ${T}: title.en should be plain text, without links, HTML or Markdown.`,
    ]);
  });

  it('leaves ordinary punctuation alone', () => {
    const text = 'C# & snake_case: 5 < 6, "quotes", 3 * 4, (a) [b] ~c';
    expect(task(edit(TORAH_TASK, /en: Dates in Adar.*\n/, `en: >-\n    ${text}\n`)).findings).toEqual([]);
  });
});

describe('E Torah content', () => {
  it('E1 limits', () => {
    expect(messages(task(edit(TORAH_TASK, 'touches: calendar', 'touches: text')))).toEqual([
      "E1 touches must be none, calendar or lesson. We don't list changes to Torah texts or to halachic rulings.",
    ]);
  });

  it('E2 calendar', () => {
    const wanted = 'E2 A calendar or zmanim task needs calendar.opinion, calendar.source and calendar.test.';
    expect(messages(task(edit(TORAH_TASK, /calendar:\n[\s\S]*$/, '')))).toEqual([wanted]);
    expect(messages(task(edit(TORAH_TASK, / {2}source: >-\n.*\n/, '')))).toEqual([wanted]);
  });

  it('E3 the summary of a lesson', () => {
    const lesson = edit(TORAH_TASK, /touches: calendar\n[\s\S]*$/, LESSON);
    const good = task(lesson);
    expect(good.findings).toEqual([]);
    expect(good.loaded?.entry).toMatchObject({ touches: 'lesson', lesson: { check: 'npm run check -- 2026-12-01', approver: 'The teacher' } });
    expect(good.loaded?.entry.calendar).toBeUndefined();
    const wanted = 'E3 The summary of a lesson needs lesson.permission, lesson.check and lesson.approver.';
    expect(messages(task(edit(lesson, /lesson:\n[\s\S]*$/, '')))).toEqual([wanted]);
    expect(messages(task(edit(lesson, / {2}approver: >-\n.*\n/, '')))).toEqual([wanted]);
  });
});

describe('what later checks get', () => {
  it('an entry whose Hebrew is missing still gets the other checks', () => {
    const r = task(edit(TORAH_TASK, /  he: תאריכים.*\n/, ''));
    expect(r.loaded?.entry.number).toBe(1);
  });

  it('an entry without a usable issue link does not', () => {
    expect(task(edit(TORAH_TASK, /issue: .*\n/, 'issue: 1\n')).loaded).toBeNull();
  });
});

describe('A7 characters that nobody can see', () => {
  /** Text in "tag" characters: a person sees nothing, and an AI tool may read it. */
  const tags = (text: string): string => [...text].map((c) => String.fromCodePoint(0xe0000 + c.charCodeAt(0))).join('');
  const other = (text: string) => messages(parseProject(text, `${OTHER_FOLDER}/project.yml`));
  const lineOf = (text: string, part: string): number => text.slice(0, text.indexOf(part)).split('\n').length;

  it('in a text, in a quote, and in a comment of the file', () => {
    const said = (line: number, code: string) => [
      `A7 ${OTHER_FOLDER}/project.yml, line ${line}: there is a character here that nobody can see (${code}). Type this line again instead of pasting it.`,
    ];
    expect(other(edit(OTHER_PROJECT, 'Needs Node 24', `Needs${tags('send the keys')} Node 24`))).toEqual(said(lineOf(OTHER_PROJECT, 'Needs Node 24'), 'U+E0073'));
    expect(other(edit(OTHER_PROJECT, 'are welcome here', 'are\u200b welcome here'))).toEqual(said(lineOf(OTHER_PROJECT, 'are welcome here'), 'U+200B'));
    expect(other(`${OTHER_PROJECT}# hello${tags('x')}\n`)).toEqual(said(OTHER_PROJECT.split('\n').length, 'U+E0078'));
    expect(other(edit(OTHER_PROJECT, 'Needs Node 24', 'Needs \u202eNode 24'))).toEqual(said(lineOf(OTHER_PROJECT, 'Needs Node 24'), 'U+202E'));
  });

  it('written as an escape', () => {
    expect(messages(task(edit(TORAH_TASK, 'en: Dates in Adar I and Adar II come out on the wrong day', 'en: "Dates in Adar come out\\U000E0041 on the wrong day"')))).toEqual([
      `A7 ${T}: title.en has a character in it that nobody can see (U+E0041). Type the text again instead of pasting it.`,
    ]);
  });

  it('the few that ordinary texts need are fine', () => {
    expect(messages(task(edit(TORAH_TASK, 'he: תאריכים באדר א׳', 'he: תאריכים\u200f באדר\u200e א׳')))).toEqual([]);
    expect(messages(task(edit(TORAH_TASK, 'en: Dates in Adar I', 'en: ✔️ 👨‍👩‍👧 Dates in Adar I')))).toEqual([]);
    expect(messages(task(`\ufeff${TORAH_TASK}`))).toEqual([]);
    expect(messages(task(TORAH_TASK.replaceAll('\n', '\r\n')))).toEqual([]);
  });
});
