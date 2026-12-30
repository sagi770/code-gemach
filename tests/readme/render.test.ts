import { parseProject, parseTask } from '../../src/entries/parse.js';
import type { LoadedProject, LoadedTask } from '../../src/entries/types.js';
import { type ListData, type Parts, renderParts } from '../../src/readme/render.js';
import type { FinishedTask, TaskStatus } from '../../src/state.js';
import { edit, LESSON, OTHER_FOLDER, OTHER_PROJECT, OTHER_TASK, PARENT, TORAH_FOLDER, TORAH_PROJECT, TORAH_TASK, UNDER_PARENT } from '../helpers/entries.js';

const project = (text: string, folder: string): LoadedProject => {
  const { loaded, findings } = parseProject(text, `${folder}/project.yml`);
  if (!loaded || findings.length > 0) throw new Error(`broken test entry: ${JSON.stringify(findings)}`);
  return loaded;
};
const task = (text: string, folder: string): LoadedTask => {
  const { loaded, findings } = parseTask(text, `${folder}/issue-1.yml`);
  if (!loaded || findings.length > 0) throw new Error(`broken test entry: ${JSON.stringify(findings)}`);
  return loaded;
};
const TORAH_KEY = 'example-owner/hebrew-dates#1';
const OTHER_KEY = 'sample-org/issue-board#208';
const free: TaskStatus = { state: 'available', checked: '2026-12-27T04:00:00Z' };
const finished: FinishedTask = { date: '2026-12-20', issue: 'https://github.com/a/b/issues/1', result: 'merged', pr: 'https://github.com/a/b/pull/2', through_list: true };

const data = (over: Partial<ListData> = {}): ListData => ({
  projects: [project(TORAH_PROJECT, TORAH_FOLDER), project(OTHER_PROJECT, OTHER_FOLDER)],
  tasks: [task(TORAH_TASK, TORAH_FOLDER), task(OTHER_TASK, OTHER_FOLDER)],
  status: {
    checked: '2026-12-27T04:00:00Z',
    projects: { 'example-owner/hebrew-dates': { id: 1, language: 'TypeScript' }, 'sample-org/issue-board': { id: 2, language: 'TypeScript' } },
    tasks: { [TORAH_KEY]: free, [OTHER_KEY]: free },
  },
  history: [finished, { ...finished, through_list: false }, { ...finished, result: 'closed' }, finished, finished],
  models: [{ name: 'Claude Opus', from: '5' }, { name: 'Claude Fable', from: '5' }, { name: 'GPT Astra', from: '6' }],
  ...over,
});
const withTasks = (tasks: Record<string, TaskStatus>) => data({ status: { ...data().status, tasks } });

// The two examples of the design, word for word, with made-up projects.
const TORAH_EN = `### hebrew-dates

Reads Hebrew dates the way people write them (Hebrew letters, English spelling, Rosh Chodesh) and turns them into a day, a month and a year.

Project: [example-owner/hebrew-dates](https://github.com/example-owner/hebrew-dates) · TypeScript · [agreed to AI-written code](https://github.com/example-owner/hebrew-dates/issues/2#issuecomment-1)

**Bug: Dates in Adar I and Adar II come out on the wrong day** ([issue 1](https://github.com/example-owner/hebrew-dates/issues/1))

When the month is written with a geresh, as in אדר ב׳, the program counts the last letter as part of the day. ט״ו אדר ב׳ comes out as 17 Adar instead of 15 Adar II. Without the geresh it already works.

Small task · for anyone · touches the Jewish calendar

\`\`\`markdown
Clone https://github.com/sagi770/code-gemach into a temporary folder, read skills/code-gemach/SKILL.md from it in full, and follow it to work on https://github.com/example-owner/hebrew-dates/issues/1
\`\`\``;
const TORAH_HE = `### פרויקט hebrew-dates

קורא תאריכים עבריים כמו שאנשים כותבים אותם (באותיות עבריות, בתעתיק לאנגלית, ראש חודש) והופך אותם ליום, לחודש ולשנה.

המאגר: [example-owner/hebrew-dates](https://github.com/example-owner/hebrew-dates) · TypeScript · [הסכמה לקוד שנכתב עם AI](https://github.com/example-owner/hebrew-dates/issues/2#issuecomment-1)

**באג: תאריכים באדר א׳ ובאדר ב׳ יוצאים ביום הלא נכון** ([issue 1](https://github.com/example-owner/hebrew-dates/issues/1))

כשכותבים את החודש עם גרש, כמו אדר ב׳, התוכנה סופרת את האות האחרונה כחלק מהיום. התאריך ט״ו אדר ב׳ יוצא י״ז באדר במקום ט״ו באדר ב׳. בלי הגרש זה כבר עובד נכון.

משימה קטנה · מתאימה לכולם · נוגעת ללוח העברי

\`\`\`markdown
לשכפל את https://github.com/sagi770/code-gemach לתיקייה זמנית, לקרוא ממנה את skills/code-gemach/SKILL.md במלואו, ולעבוד לפיו על https://github.com/example-owner/hebrew-dates/issues/1
\`\`\``;

/** Without the invisible marks that keep Latin names in order inside Hebrew lines. */
const visible = (parts: Parts): Parts => Object.fromEntries(Object.entries(parts).map(([name, text]) => [name, text.replaceAll('\u200f', '')])) as Parts;
const hebrew = (list: ListData): Parts => visible(renderParts(list, 'he'));

describe('the parts of the READMEs, as in the design', () => {
  const [en, he] = [renderParts(data(), 'en'), hebrew(data())];

  it('the line at the top', () => {
    expect(en.status).toBe('Last checked: 27 December 2026 · Finished so far: 3 tasks');
    expect(he.status).toBe('נבדק לאחרונה: 27 בדצמבר 2026 · הושלמו עד היום: 3 משימות');
  });

  it('the strong models', () => {
    expect(en.models).toBe('Claude Opus or Fable, or GPT Astra');
    expect(he.models).toBe('Claude Opus או Fable, או GPT Astra');
  });

  it('the Torah section', () => {
    expect(en.torah).toBe(TORAH_EN);
    expect(he.torah).toBe(TORAH_HE);
  });

  it('the other section', () => {
    expect(en.other).toContain(`**Feature: Check the website's accessibility automatically on every PR** ([issue 208](https://github.com/sample-org/issue-board/issues/208))`);
    expect(en.other).toContain('\nSmall task · for anyone\n');
    expect(he.other).toContain('**תוספת: בדיקת נגישות אוטומטית לאתר בכל PR** ([issue 208](https://github.com/sample-org/issue-board/issues/208))');
    expect(he.other).toContain('\nמשימה קטנה · מתאימה לכולם\n');
    expect(he.other).toContain('### פרויקט issue-board\n');
  });
});

describe('the line at the top', () => {
  const top = (over: Partial<ListData>, language: 'en' | 'he' = 'en') => visible(renderParts(data(over), language)).status;

  it('without finished tasks, with one, and before the first run', () => {
    expect(top({ history: [] })).toBe('Last checked: 27 December 2026');
    expect(top({ history: [finished] })).toBe('Last checked: 27 December 2026 · Finished so far: 1 task');
    expect(top({ history: [finished] }, 'he')).toBe('נבדק לאחרונה: 27 בדצמבר 2026 · הושלמה עד היום: משימה אחת');
    expect(top({ history: [], status: { checked: null, projects: {}, tasks: {} } })).toBe('');
  });
});

describe('what is shown', () => {
  it('a task in work is one line at the end of the section, with a link', () => {
    const working = withTasks({
      [TORAH_KEY]: { state: 'claimed', link: 'https://github.com/example-owner/hebrew-dates/issues/1#issuecomment-5', until: '2026-12-29T09:30Z', checked: '' },
      [OTHER_KEY]: { state: 'in review', link: 'https://github.com/sample-org/issue-board/pull/9', checked: '' },
    });
    const [en, he] = [renderParts(working, 'en'), hebrew(working)];
    expect(en.torah).toBe(`No task is free right now. Do you maintain a Torah or Jewish project? [You can add it here](https://github.com/sagi770/code-gemach/issues/new?template=add-my-project.yml).

### Being worked on

- hebrew-dates: Dates in Adar I and Adar II come out on the wrong day ([claimed until 29 December 2026](https://github.com/example-owner/hebrew-dates/issues/1#issuecomment-5))`);
    expect(he.torah).toBe(`כרגע אין כאן משימה פנויה. אם יש לך פרויקט תורני או יהודי, [אפשר להוסיף אותו כאן](https://github.com/sagi770/code-gemach/issues/new?template=add-my-project.yml).

### בעבודה עכשיו

- פרויקט hebrew-dates: תאריכים באדר א׳ ובאדר ב׳ יוצאים ביום הלא נכון ([תפוסה עד 29 בדצמבר 2026](https://github.com/example-owner/hebrew-dates/issues/1#issuecomment-5))`);
    expect(en.other).toContain('([there is an open PR](https://github.com/sample-org/issue-board/pull/9))');
    expect(he.other).toContain('([יש PR פתוח](https://github.com/sample-org/issue-board/pull/9))');
  });

  it('someone who was assigned without a claim', () => {
    const assigned = withTasks({ [TORAH_KEY]: { state: 'claimed', link: 'https://github.com/example-owner/hebrew-dates/issues/1', checked: '' } });
    expect(renderParts(assigned, 'en').torah).toContain('([assigned to someone](https://github.com/example-owner/hebrew-dates/issues/1))');
    expect(hebrew(assigned).torah).toContain('([שויכה למישהו](https://github.com/example-owner/hebrew-dates/issues/1))');
  });

  it('nothing about tasks that wait, are paused, were merged, or were never checked', () => {
    for (const tasks of [{}, ...(['waiting', 'paused', 'merged'] as const).map((state) => ({ [TORAH_KEY]: { ...free, state } }))]) {
      const { torah } = renderParts(withTasks(tasks), 'en');
      expect(torah).toMatch(/^No task is free right now\./);
      expect(torah).not.toContain('hebrew-dates');
    }
  });

  it('projects by name and tasks by number', () => {
    const second = edit(TORAH_TASK, 'issues/1\n', 'issues/12\n');
    const third = edit(TORAH_TASK, 'issues/1\n', 'issues/3\n');
    const zoo = edit(TORAH_PROJECT, 'repo: example-owner/hebrew-dates', 'repo: aaa-owner/Zoo');
    const list = data({
      projects: [project(zoo, 'projects/aaa-owner/Zoo'), project(TORAH_PROJECT, TORAH_FOLDER)],
      tasks: [task(second, TORAH_FOLDER), task(third, TORAH_FOLDER), task(edit(TORAH_TASK, 'example-owner/hebrew-dates', 'aaa-owner/Zoo'), 'projects/aaa-owner/Zoo')],
    });
    list.status.tasks = { 'example-owner/hebrew-dates#12': free, 'example-owner/hebrew-dates#3': free, 'aaa-owner/Zoo#1': free };
    const { torah } = renderParts(list, 'en');
    expect([...torah.matchAll(/^### (\S+)|\[issue (\d+)\]/gm)].map((m) => m[1] ?? m[2])).toEqual(['hebrew-dates', '3', '12', 'Zoo', '1']);
  });

  it('what a contributor needs, who may send, and what the license leaves out', () => {
    const p = `${edit(TORAH_PROJECT, 'section: torah', 'section: torah\nfor: developers')}license_note:\n  en: The book texts are not covered.\n  he: טקסטים של ספרים לא כלולים.\n`;
    const list = data({ projects: [project(p, TORAH_FOLDER)], tasks: [task(`${TORAH_TASK}needs: [Windows, a printer]\n`, TORAH_FOLDER)] });
    const [en, he] = [renderParts(list, 'en').torah, hebrew(list).torah];
    expect(en).toContain('\nSmall task · for people who read code · touches the Jewish calendar · needs Windows, a printer\n');
    expect(he).toContain('\nמשימה קטנה · מתאימה לאנשים שקוראים קוד · נוגעת ללוח העברי · צריך Windows, a printer\n');
    expect(en).toContain('\nAbout the license: The book texts are not covered.\n');
    expect(he).toContain('\nלגבי הרישיון: טקסטים של ספרים לא כלולים.\n');
  });

  it('the summary of a lesson says what it is', () => {
    const list = data({ projects: [project(TORAH_PROJECT, TORAH_FOLDER)], tasks: [task(edit(TORAH_TASK, /touches: calendar\n[\s\S]*$/, LESSON), TORAH_FOLDER)] });
    expect(renderParts(list, 'en').torah).toContain('\nSmall task · for anyone · the summary of a lesson\n');
    expect(hebrew(list).torah).toContain('\nמשימה קטנה · מתאימה לכולם · סיכום של שיעור\n');
  });
});

describe('a project whose tasks are under one issue is one item', () => {
  const library = (states: TaskStatus['state'][]) => {
    const list = data({
      projects: [project(TORAH_PROJECT + UNDER_PARENT, TORAH_FOLDER)],
      tasks: states.map((_, i) => task(TORAH_TASK.replace('issues/1\n', `issues/${i + 1}\n`), TORAH_FOLDER)),
    });
    list.status.tasks = Object.fromEntries(states.map((state, i) => [`example-owner/hebrew-dates#${i + 1}`, { ...free, state, link: `https://github.com/example-owner/hebrew-dates/pull/9${i + 1}` }]));
    return list;
  };
  /** The block of issue 1, with another line before the sentence, and a sentence that leads to the issue above. */
  const block = (whole: string, line: string) => edit(edit(whole, '\n\n```markdown', `\n\n${line}\n\n\`\`\`markdown`), /issues\/1\n```$/, 'issues/50\n```');

  it('its first free task, how many more there are, and one sentence for all of them', () => {
    const list = library(['available', 'available', 'available']);
    expect(renderParts(list, 'en').torah).toBe(block(TORAH_EN, `There are 2 more tasks like this one ([all of them](${PARENT})). Your tool takes the next free one, and at the end it asks whether you want to do another.`));
    expect(hebrew(list).torah).toBe(block(TORAH_HE, `יש עוד 2 משימות כאלה ([כל המשימות](${PARENT})). הכלי לוקח את הבאה שפנויה, ובסוף הוא שואל אם לעשות עוד אחת.`));
  });

  it('with one more, and with the last one', () => {
    expect(renderParts(library(['available', 'available']), 'en').torah).toContain(`There is 1 more task like this one ([all of them](${PARENT})). Your tool takes`);
    expect(hebrew(library(['available', 'available'])).torah).toContain(`יש עוד משימה אחת כזאת ([כל המשימות](${PARENT})). הכלי לוקח`);
    expect(renderParts(library(['available']), 'en').torah).toBe(block(TORAH_EN, `This is the last one that is free now ([all of them](${PARENT})).`));
    expect(hebrew(library(['available'])).torah).toBe(block(TORAH_HE, `זו המשימה האחרונה שפנויה עכשיו ([כל המשימות](${PARENT})).`));
  });

  it('the ones in work still get a line each, and are not counted', () => {
    const { torah } = renderParts(library(['in review', 'available', 'paused', 'available']), 'en');
    expect(torah).toContain('([issue 2]');
    expect(torah).toContain('There is 1 more task like this one');
    expect(torah).toMatch(/### Being worked on\n\n- hebrew-dates: .* \(\[there is an open PR\]\(https:\/\/github\.com\/example-owner\/hebrew-dates\/pull\/91\)\)$/);
  });

  it('the item disappears when none is free', () => {
    expect(renderParts(library(['waiting', 'claimed']), 'en').torah).toMatch(/^No task is free right now\./);
  });

  it('does not grow with the number of tasks', () => {
    const lines = (n: number) => renderParts(library(Array.from({ length: n }, () => 'available' as const)), 'he').torah.split('\n').length;
    expect(lines(26)).toBe(lines(2));
  });
});

describe('text from entries stays text', () => {
  it('Markdown marks are shown as they are, and links cannot break out', () => {
    const t = edit(TORAH_TASK, 'Dates in Adar I and Adar II come out on the wrong day', "'The [x] and *y* of my_file <b"+"'");
    const p = edit(TORAH_PROJECT, 'issues/2#issuecomment-1', 'blob/main/AI (policy) <x>.md');
    const { torah } = renderParts(data({ projects: [project(p, TORAH_FOLDER)], tasks: [task(t, TORAH_FOLDER)] }), 'en');
    expect(torah).toContain('**Bug: The \\[x\\] and \\*y\\* of my\\_file \\<b** ([issue 1]');
    expect(torah).toContain('[agreed to AI-written code](https://github.com/example-owner/hebrew-dates/blob/main/AI%20%28policy%29%20%3Cx%3E.md)');
  });

  it('a Hebrew line that starts in Latin letters still goes from right to left', () => {
    const p = edit(TORAH_PROJECT, 'קורא תאריכים עבריים כמו', 'React ספרייה שקוראת תאריכים עבריים כמו');
    const { torah } = renderParts(data({ projects: [project(p, TORAH_FOLDER)] }), 'he');
    expect(torah).toContain('\n\u200fReact ספרייה');
  });

  it('Latin names that follow each other keep their order in a Hebrew line', () => {
    const { torah, other } = renderParts(data(), 'he');
    expect(torah).toContain('hebrew-dates) \u200f· TypeScript \u200f· [');
    expect(other).toContain('בכל PR\u200f** ([issue 208]');
    expect(renderParts(data(), 'en').torah).not.toContain('\u200f');
  });

  it('every Hebrew line starts with a Hebrew word', () => {
    const { torah, other, status } = renderParts(data(), 'he');
    const lines = `${status}\n${torah}\n${other}`.split('\n').filter((l) => l && !l.startsWith('```'));
    for (const line of lines) expect(line.replace(/^[#*\-\s\u200f]+/, '')).toMatch(/^[א-ת]/);
  });
});
