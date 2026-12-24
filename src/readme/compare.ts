import { error, type Finding } from '../findings.js';

const EN = 'README.md';
const HE = 'README.he.md';

const withoutCode = (text: string): string[] => {
  let inCode = false;
  return text.split('\n').filter((line) => {
    const isFence = /^\s*(```|~~~)/.test(line);
    if (isFence) inCode = !inCode;
    return !inCode && !isFence;
  });
};

function headings(text: string): number[] {
  const count = [0, 0, 0, 0, 0, 0, 0];
  for (const line of withoutCode(text)) {
    const level = /^(#{1,6})\s/.exec(line)?.[1]?.length;
    if (level) count[level] = (count[level] ?? 0) + 1;
  }
  return count;
}

/** How often each link appears. The links between the two READMEs count as the same one. */
function links(text: string): Map<string, number> {
  const count = new Map<string, number>();
  for (const [, url = ''] of withoutCode(text).join('\n').matchAll(/\]\(([^)\s]+)[^)]*\)/g)) {
    const name = url === EN || url === HE ? 'the other language' : url;
    count.set(name, (count.get(name) ?? 0) + 1);
  }
  return count;
}

const times = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

/** F1: both READMEs changed together. */
export function compareReadmes(en: string, he: string): Finding[] {
  const problems: string[] = [];
  const [a, b] = [headings(en), headings(he)];
  for (let level = 1; level <= 6; level++) {
    if (a[level] !== b[level]) problems.push(`${EN} has ${times(a[level] ?? 0, 'heading')} of level ${level} and ${HE} has ${b[level]}`);
  }
  const [x, y] = [links(en), links(he)];
  for (const url of new Set([...x.keys(), ...y.keys()])) {
    const [n, m] = [x.get(url) ?? 0, y.get(url) ?? 0];
    if (m === 0) problems.push(`${url} is only in ${EN}`);
    else if (n === 0) problems.push(`${url} is only in ${HE}`);
    else if (n !== m) problems.push(`${url} appears ${times(n, 'time')} in ${EN} and ${m} in ${HE}`);
  }
  return problems.map((what) => error('F1', `${EN} and ${HE} no longer match: ${what}. Please change both.`, { file: HE }));
}
