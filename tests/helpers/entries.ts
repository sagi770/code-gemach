// Made-up entries. They have the same shape as real ones, but the projects don't exist.

export const TORAH_FOLDER = 'projects/example-owner/hebrew-dates';
export const OTHER_FOLDER = 'projects/sample-org/issue-board';

export const TORAH_PROJECT = `repo: example-owner/hebrew-dates
section: torah
what:
  en: >-
    Reads Hebrew dates the way people write them (Hebrew letters, English
    spelling, Rosh Chodesh) and turns them into a day, a month and a year.
  he: >-
    קורא תאריכים עבריים כמו שאנשים כותבים אותם (באותיות עבריות, בתעתיק
    לאנגלית, ראש חודש) והופך אותם ליום, לחודש ולשנה.
consent:
  url: https://github.com/example-owner/hebrew-dates/issues/2#issuecomment-1
  quote: >-
    You can list this project. PRs written with AI are fine if they come with a test.
`;

export const TORAH_TASK = `issue: https://github.com/example-owner/hebrew-dates/issues/1
kind: bug
title:
  en: Dates in Adar I and Adar II come out on the wrong day
  he: תאריכים באדר א׳ ובאדר ב׳ יוצאים ביום הלא נכון
summary:
  en: >-
    When the month is written with a geresh, as in אדר ב׳, the program counts
    the last letter as part of the day. ט״ו אדר ב׳ comes out as 17 Adar instead
    of 15 Adar II. Without the geresh it already works.
  he: >-
    כשכותבים את החודש עם גרש, כמו אדר ב׳, התוכנה סופרת את האות האחרונה כחלק
    מהיום. התאריך ט״ו אדר ב׳ יוצא י״ז באדר במקום ט״ו באדר ב׳. בלי הגרש זה
    כבר עובד נכון.
expected_quote: >-
  the same results returned for \`אדר א\` and \`אדר ב\` without a geresh
size: small
touches: calendar
calendar:
  opinion: >-
    None is involved. This is reading a written date, not calculating a time.
  source: >-
    A known calendar library that writes the spelling that fails today.
  test: >-
    For every day of Adar I and Adar II in 5784, the text that the library
    writes is read back as the same day and month.
`;

export const OTHER_PROJECT = `repo: sample-org/issue-board
section: other
what:
  en: >-
    A website where maintainers offer issues to people who donate spare AI
    capacity, and where anyone can watch the work live.
  he: >-
    אתר שבו פרויקטים מציעים משימות לאנשים שתורמים קיבולת AI שנשארה להם,
    וכל אחד יכול לעקוב אחרי העבודה בזמן אמת.
consent:
  url: https://github.com/sample-org/issue-board/blob/main/CONTRIBUTING.md
  quote: >-
    AI-assisted and agent-written pull requests are welcome here
ai:
  disclosure: pr-and-commits
  commit_trailer: "Assisted-by: {tool} ({model})"
notes: >-
  Needs Node 24 and pnpm. Fill in the AI disclosure part of the PR template and
  leave out links to your session. Texts follow brand/voice.md.
`;

export const OTHER_TASK = `issue: https://github.com/sample-org/issue-board/issues/208
kind: feature
title:
  en: Check the website's accessibility automatically on every PR
  he: בדיקת נגישות אוטומטית לאתר בכל PR
summary:
  en: >-
    Today nothing warns when a page becomes hard to use for people with
    disabilities. Add a check that starts the site locally, runs an
    accessibility tool on three pages, and fails on serious problems.
  he: >-
    היום שום דבר לא מתריע כשעמוד באתר נעשה קשה לשימוש לאנשים עם מוגבלות.
    צריך להוסיף בדיקה שמפעילה את האתר באופן מקומי, מריצה כלי נגישות על
    שלושה עמודים, ונכשלת כשיש בעיה חמורה.
expected_quote: >-
  The job runs on a fork PR without secrets and reports violations.
size: small
touches: none
`;

/** What the summary of a recorded lesson has in place of the calendar fields. */
export const LESSON = `touches: lesson
lesson:
  permission: >-
    The teacher agreed in writing on 3 December 2026.
  check: npm run check -- 2026-12-01
  approver: >-
    The teacher
`;

/** For the end of a project's file: its tasks are the sub-issues of this one. */
export const PARENT = 'https://github.com/example-owner/hebrew-dates/issues/50';
export const UNDER_PARENT = `parent_issue: ${PARENT}\n`;

/** Replaces one part of a text, and fails when that part isn't there, so a test can't pass by accident. */
export function edit(text: string, from: string | RegExp, to: string): string {
  const next = text.replace(from, to);
  if (next === text) throw new Error(`Nothing to replace: ${String(from)}`);
  return next;
}
