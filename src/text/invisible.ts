// Everything that Unicode tells programs not to show, control characters, and the marks around annotations.
const NOT_SHOWN = String.raw`\p{Default_Ignorable_Code_Point}\ufff9-\ufffb`;
const INVISIBLE = String.raw`[${NOT_SHOWN}]|(?![\t\n\r])\p{Cc}`;
/** The parts that join into one picture, such as a family or a red heart. */
const PICTURE = String.raw`\p{Extended_Pictographic}\p{Emoji_Modifier}?[\ufe0e\ufe0f]?`;
const ORDINARY = [
  `${PICTURE}(?:\\u200d${PICTURE})*`,
  String.raw`[\d#*]\ufe0f\u20e3`,
  // The marks that put Hebrew and English beside each other in the right order. In a row they could spell something.
  `(?<![${NOT_SHOWN}])[\\u200e\\u200f](?![${NOT_SHOWN}])`,
].join('|');
const SEARCH = new RegExp(`${ORDINARY}|(?<bad>${INVISIBLE})`, 'gu');
const ANY = new RegExp(INVISIBLE, 'gu');

/** The first character that a person reading the text can't see, such as U+200B. An AI tool may read what is written in them. */
export function findInvisible(text: string): string | null {
  for (const match of text.matchAll(SEARCH)) {
    const bad = match.groups?.['bad'];
    if (bad) return `U+${(bad.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}`;
  }
  return null;
}

export const withoutInvisible = (text: string): string => text.replace(ANY, '');
