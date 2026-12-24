// The body of the MIT License, as at https://opensource.org/license/mit.
const MIT = `permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "software"), to deal in the software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the software, and to permit persons to whom the software is furnished to do so, subject to the following conditions: the above copyright notice and this permission notice shall be included in all copies or substantial portions of the software. the software is provided "as is", without warranty of any kind, express or implied, including but not limited to the warranties of merchantability, fitness for a particular purpose and noninfringement. in no event shall the authors or copyright holders be liable for any claim, damages or other liability, whether in an action of contract, tort or otherwise, arising from, out of or in connection with the software or the use or other dealings in the software.`;

/** The four passages without which it isn't this license, in this order. */
const PASSAGES = [
  'permission is hereby granted, free of charge, to any person obtaining a copy',
  'to deal in the software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the software',
  'the above copyright notice and this permission notice shall be included in all copies or substantial portions of the software',
  'the software is provided "as is", without warranty of any kind',
];

const TITLE = /^\(?(the )?(mit|expat)( license)?( ?\((mit|expat)\))?( license)?\)?[.:]?$/;
const COPYRIGHT = /^(copyright\b|©|\(c\))|all rights reserved/;
const OSI = /^\[?osi approved license\]?$/;

const normalize = (text: string): string =>
  text
    .replace(/''|[“”„'‘’]/g, '"')
    .replace(/[*#>_`]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

export interface License {
  isMit: boolean;
  firstLine: string;
  /** The first line that is neither the MIT text nor a copyright line. It may limit what the license covers. */
  extra: string | null;
}

export function readLicense(text: string): License {
  const lines = text.split('\n').map((line) => line.trim()).filter((line) => /[\p{L}\d]/u.test(line));
  const whole = normalize(text);
  let from = 0;
  const isMit = PASSAGES.every((passage) => {
    const at = whole.indexOf(passage, from);
    from = at + passage.length;
    return at >= 0;
  });
  const isExpected = (line: string): boolean => {
    const n = normalize(line);
    return MIT.includes(n) || TITLE.test(n) || COPYRIGHT.test(n) || OSI.test(n);
  };
  return { isMit, firstLine: lines[0] ?? '', extra: isMit ? (lines.find((line) => !isExpected(line)) ?? null) : null };
}
