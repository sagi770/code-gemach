// Reads a Hebrew date such as "ט״ו בשבט תשפ״ד" and returns its parts.

const VALUES = {
  א: 1, ב: 2, ג: 3, ד: 4, ה: 5, ו: 6, ז: 7, ח: 8, ט: 9,
  י: 10, כ: 20, ך: 20, ל: 30, מ: 40, ם: 40, נ: 50, ן: 50, ס: 60, ע: 70, פ: 80, ף: 80, צ: 90, ץ: 90,
  ק: 100, ר: 200, ש: 300, ת: 400,
};

// Longer names first, so that "אדר ב" isn't read as "אדר".
const MONTHS = [
  'אדר א', 'אדר ב',
  'ניסן', 'אייר', 'סיון', 'תמוז', 'אב', 'אלול', 'תשרי', 'חשוון', 'כסלו', 'טבת', 'שבט', 'אדר',
];

/** The value of the letters in a word. A geresh and gershayim have no value. */
const value = (word) => [...word].reduce((sum, letter) => sum + (VALUES[letter] ?? 0), 0);

/** Finds the month, with or without the "ב" that means "in". */
function findMonth(words) {
  for (const month of MONTHS) {
    const length = month.split(' ').length;
    for (let start = 0; start + length <= words.length; start++) {
      const text = words.slice(start, start + length).join(' ');
      if (text === month || text === `ב${month}`) return { month, start, end: start + length };
    }
  }
  return null;
}

export function parseHebrewDate(text) {
  const words = text.trim().split(/\s+/);
  const found = findMonth(words);
  if (!found) return null;

  const rest = [...words.slice(0, found.start), ...words.slice(found.end)];
  const last = rest.at(-1);
  const year = last && value(last) >= 100 ? value(rest.pop()) : null;
  // A day can be written in two words, as in "כ ח".
  const day = rest.reduce((sum, word) => sum + value(word), 0);
  return { day, month: found.month, year };
}
