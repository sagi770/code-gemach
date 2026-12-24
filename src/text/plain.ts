const NOT_PLAIN = [
  /https?:\/\//i,
  /\bwww\.\S/i,
  /\bmailto:/i,
  /<!--/,
  /<\/?[a-z][^<>]*>/i,
  /\]\(/,
  /`/,
  /\*\*|__/,
  /&(#\d+|#x[\da-f]+|[a-z]\w*);/i,
  /^\s*(#{1,6}|>|[-+*]|\d+[.)])\s/,
];

export const isPlainText = (text: string): boolean => !NOT_PLAIN.some((pattern) => pattern.test(text));

/** Makes a text show up in Markdown exactly as it was written. */
export function escapeMarkdown(text: string): string {
  return text
    .replace(/[\\`*_[\]<>|~]/g, '\\$&')
    .replace(/&(?=#?\w+;)/g, '&amp;')
    .replace(/^(\s*)([#+-])(?=\s|$|#)/, '$1\\$2')
    .replace(/^(\s*\d+)([.)])(?=\s|$)/, '$1\\$2');
}
