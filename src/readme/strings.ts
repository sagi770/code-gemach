import { FORM_URL, LIST_URL } from '../constants.js';
import type { ProjectEntry, Section, TaskEntry } from '../entries/types.js';
import type { Language } from '../text/dates.js';

/** The words of the generated parts. Both languages have to say the same things. */
export interface Strings {
  checked(date: string): string;
  finished(count: number): string;
  or: string;
  heading(name: string): string;
  project: string;
  agreed: string;
  license(note: string): string;
  kind: Record<TaskEntry['kind'], string>;
  size: Record<TaskEntry['size'], string>;
  for: Record<ProjectEntry['for'], string>;
  calendar: string;
  lesson: string;
  needs(list: string): string;
  /** The link to the issue above all the tasks of a project. */
  allTasks: string;
  /** After the one task that stands for all the tasks of a project: how many others are free. */
  others(count: number, all: string): string;
  /** What people paste into their tool. */
  sentence(issue: string): string;
  nothingFree: Record<Section, string>;
  working: string;
  claimedUntil(date: string): string;
  assigned: string;
  openPr: string;
}

const SKILL = 'skills/code-gemach/SKILL.md';

export const STRINGS: Record<Language, Strings> = {
  en: {
    checked: (date) => `Last checked: ${date}`,
    finished: (n) => `Finished so far: ${n === 1 ? '1 task' : `${n} tasks`}`,
    or: 'or',
    heading: (name) => name,
    project: 'Project',
    agreed: 'agreed to AI-written code',
    license: (note) => `About the license: ${note}`,
    kind: { bug: 'Bug', feature: 'Feature' },
    size: { small: 'Small task', medium: 'Medium task', large: 'Large task' },
    for: { anyone: 'for anyone', developers: 'for people who read code' },
    calendar: 'touches the Jewish calendar',
    lesson: 'the summary of a lesson',
    needs: (list) => `needs ${list}`,
    allTasks: 'all of them',
    others: (n, all) =>
      n === 0
        ? `This is the last one that is free now (${all}).`
        : `There ${n === 1 ? 'is 1 more task' : `are ${n} more tasks`} like this one (${all}). Your tool takes the next free one, and at the end it asks whether you want to do another.`,
    sentence: (issue) => `Clone ${LIST_URL} into a temporary folder, read ${SKILL} from it in full, and follow it to work on ${issue}`,
    nothingFree: {
      torah: `No task is free right now. Do you maintain a Torah or Jewish project? [You can add it here](${FORM_URL}).`,
      other: `No task is free right now. Do you maintain an open-source project? [You can add it here](${FORM_URL}).`,
    },
    working: 'Being worked on',
    claimedUntil: (date) => `claimed until ${date}`,
    assigned: 'assigned to someone',
    openPr: 'there is an open PR',
  },
  he: {
    checked: (date) => `נבדק לאחרונה: ${date}`,
    finished: (n) => (n === 1 ? 'הושלמה עד היום: משימה אחת' : `הושלמו עד היום: ${n} משימות`),
    or: 'או',
    heading: (name) => `פרויקט ${name}`,
    project: 'המאגר',
    agreed: 'הסכמה לקוד שנכתב עם AI',
    license: (note) => `לגבי הרישיון: ${note}`,
    kind: { bug: 'באג', feature: 'תוספת' },
    size: { small: 'משימה קטנה', medium: 'משימה בינונית', large: 'משימה גדולה' },
    for: { anyone: 'מתאימה לכולם', developers: 'מתאימה לאנשים שקוראים קוד' },
    calendar: 'נוגעת ללוח העברי',
    lesson: 'סיכום של שיעור',
    needs: (list) => `צריך ${list}`,
    allTasks: 'כל המשימות',
    others: (n, all) =>
      n === 0
        ? `זו המשימה האחרונה שפנויה עכשיו (${all}).`
        : `יש עוד ${n === 1 ? 'משימה אחת כזאת' : `${n} משימות כאלה`} (${all}). הכלי לוקח את הבאה שפנויה, ובסוף הוא שואל אם לעשות עוד אחת.`,
    sentence: (issue) => `לשכפל את ${LIST_URL} לתיקייה זמנית, לקרוא ממנה את ${SKILL} במלואו, ולעבוד לפיו על ${issue}`,
    nothingFree: {
      torah: `כרגע אין כאן משימה פנויה. אם יש לך פרויקט תורני או יהודי, [אפשר להוסיף אותו כאן](${FORM_URL}).`,
      other: `כרגע אין כאן משימה פנויה. אם יש לך פרויקט בקוד פתוח, [אפשר להוסיף אותו כאן](${FORM_URL}).`,
    },
    working: 'בעבודה עכשיו',
    claimedUntil: (date) => `תפוסה עד ${date}`,
    assigned: 'שויכה למישהו',
    openPr: 'יש PR פתוח',
  },
};
