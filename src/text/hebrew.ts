const HEBREW = /[\u05d0-\u05ea]/g;
const LETTER = /\p{L}/gu;

/** The share of Hebrew among the letters of a text, from 0 to 1. */
export function hebrewShare(text: string): number {
  const letters = text.match(LETTER)?.length ?? 0;
  return letters === 0 ? 0 : (text.match(HEBREW)?.length ?? 0) / letters;
}

export const startsInHebrew = (text: string): boolean => /^[\u05d0-\u05ea]/.test(text.match(/\p{L}/u)?.[0] ?? '');

/** A Hebrew sentence may hold many names in Latin letters, but it starts with a Hebrew word. */
export const isHebrew = (text: string): boolean => {
  const share = hebrewShare(text);
  return share >= 0.5 || (share >= 0.1 && startsInHebrew(text));
};

/** Invisible. It counts as a Hebrew letter when a browser decides on the direction of a text. */
export const RIGHT_TO_LEFT_MARK = '\u200f';

/** GitHub takes the direction of a line from its first letter. A mark in front settles it when that letter isn't Hebrew. */
export const rightToLeft = (line: string): string => (startsInHebrew(line) ? line : RIGHT_TO_LEFT_MARK + line);
