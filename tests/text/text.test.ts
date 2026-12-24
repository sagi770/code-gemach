import { formatDate } from '../../src/text/dates.js';
import { isHebrew, rightToLeft } from '../../src/text/hebrew.js';
import { readLicense } from '../../src/text/mit.js';
import { escapeMarkdown, isPlainText } from '../../src/text/plain.js';
import { containsQuote } from '../../src/text/quotes.js';
import { realText } from '../../src/text/realtext.js';
import { calendarWords } from '../../src/text/words.js';

describe('quotes', () => {
  it.each([
    ['line breaks and spaces', 'The job runs\n   on a fork  PR', 'The job runs on a fork PR'],
    ['Markdown marks', '- [ ] The **job** runs on a `fork` _PR_', 'The job runs on a fork PR'],
    ['marks in the quote', 'The job runs on a fork PR', 'The **job** runs on a `fork` PR'],
    ['a quoted paragraph', '> The job runs\n> on a fork PR', 'The job runs on a fork PR'],
    ['kinds of quotation marks', 'say “yes” or ‘no’ ט״ו', `say "yes" or 'no' ט"ו`],
    ['a link', 'The [job](https://example.com) runs on a fork PR', 'The job runs on a fork PR'],
    ['HTML', 'The <b>job</b> runs<br>on a fork PR', 'The job runs on a fork PR'],
    ['a list', '1. The job runs\n2. on a fork PR', 'The job runs on a fork PR'],
    ['Windows line ends', 'The job runs\r\non a fork PR', 'The job runs on a fork PR'],
    ['characters that nobody can see', 'The\u200b job\u00ad runs\ufeff on a fork PR', 'The job\u200f runs on a fork PR'],
  ])('ignore %s', (_name, text, quote) => {
    expect(containsQuote(`Before. ${''}\n${text}\nAfter.`, quote)).toBe(true);
  });

  it('other words are other words', () => {
    expect(containsQuote('The job runs on a PR', 'The job runs on a fork PR')).toBe(false);
    expect(containsQuote('anything', '**')).toBe(false);
  });

  it('text that nobody sees does not count', () => {
    expect(containsQuote('Hello <!-- AI is welcome here, always --> there', 'AI is welcome here, always')).toBe(false);
  });
});

describe('real text of an issue', () => {
  it('leaves out what is not text', () => {
    const body = [
      '## Steps', '<!-- please\nfill this in -->', '> quoted answer', '_No response_', 'N/A',
      '![screen](https://example.com/a.png) <img src="x">', 'See https://example.com/a/very/long/address now', '- [x] **I** checked',
    ].join('\r\n');
    expect(realText(body)).toBe('See now I checked');
  });

  it('counts code, also lines that look like headings or quotes', () => {
    expect(realText('Run:\n```sh\n# comment\n> out\nnpm test\n```\n# heading')).toBe('Run: sh # comment > out npm test');
  });

  it('nothing at all', () => {
    expect(realText('')).toBe('');
  });
});

describe('the MIT license', () => {
  const MIT = `MIT License

Copyright (c) 2026 Dana Example

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`;

  it('the usual file', () => {
    expect(readLicense(MIT)).toEqual({ isMit: true, firstLine: 'MIT License', extra: null });
  });

  it('other line breaks, other quotation marks, Markdown', () => {
    const wrapped = MIT.replace(/(?<=\S)\n(?=\S)/g, ' ').replace(/"/g, '”').replace('MIT License', '# The MIT License (MIT)');
    expect(readLicense(wrapped)).toMatchObject({ isMit: true, extra: null });
    expect(readLicense(MIT.replace('Copyright (c) 2026 Dana Example', 'Copyright © 2020-present, Dana (https://example.com)\nAll rights reserved.'))).toMatchObject({ isMit: true, extra: null });
  });

  it('single quotation marks, as in some older projects', () => {
    const single = MIT.replaceAll('"', "'").replace('MIT License', '(The MIT License)');
    expect(readLicense(single)).toMatchObject({ isMit: true, extra: null });
  });

  it('shows what was added', () => {
    expect(readLicense(`${MIT}\nThe book texts are not covered by this license.\n`)).toMatchObject({ isMit: true, extra: 'The book texts are not covered by this license.' });
  });

  it('not MIT', () => {
    expect(readLicense('\n                    GNU GENERAL PUBLIC LICENSE\n  Version 3')).toEqual({ isMit: false, firstLine: 'GNU GENERAL PUBLIC LICENSE', extra: null });
    expect(readLicense('This project is under the MIT license.')).toMatchObject({ isMit: false });
    expect(readLicense(MIT.replace(/THE SOFTWARE IS PROVIDED[\s\S]*/, ''))).toMatchObject({ isMit: false });
  });
});

describe('small things', () => {
  it('dates', () => {
    expect(formatDate(new Date('2026-12-27T04:00:00Z'), 'en')).toBe('27 December 2026');
    expect(formatDate(new Date('2026-12-27T04:00:00Z'), 'he')).toBe('27 בדצמבר 2026');
    expect(formatDate(new Date('2027-01-01T23:59:00Z'), 'he')).toBe('1 בינואר 2027');
  });

  it('Hebrew', () => {
    expect(isHebrew('תמיכה ב-Visual Studio Code ב-Windows')).toBe(true);
    expect(isHebrew('Dates in אדר ב׳ come out wrong')).toBe(false);
    expect(rightToLeft('שלום')).toBe('שלום');
    expect(rightToLeft('TypeScript בלבד')).toBe('\u200fTypeScript בלבד');
    expect(rightToLeft('17 תאריכים')).toBe('17 תאריכים');
  });

  it('escaping shows a text as it was written', () => {
    expect(escapeMarkdown('a_b *c* [d](e) <f> `g` | ~h~ &amp; & #1')).toBe('a\\_b \\*c\\* \\[d\\](e) \\<f\\> \\`g\\` \\| \\~h\\~ &amp;amp; & #1');
    expect(escapeMarkdown('# not a heading')).toBe('\\# not a heading');
    expect(escapeMarkdown('- not a list')).toBe('\\- not a list');
    expect(escapeMarkdown('1. not a list')).toBe('1\\. not a list');
    expect(escapeMarkdown('ט״ו אדר ב׳, בלי הגרש')).toBe('ט״ו אדר ב׳, בלי הגרש');
    expect(isPlainText('C# 5 < 6 & 7')).toBe(true);
  });

  it('words from the calendar and from halacha', () => {
    expect(calendarWords('The sunset time and the Rosh Chodesh label')).toEqual(['rosh chodesh', 'sunset']);
    expect(calendarWords('השקיעה לא נכונה בראש חודש')).toEqual(['שקיעה', 'ראש חודש']);
    expect(calendarWords('Adarsh fixed the elulu parser; the switch is an option')).toEqual([]);
  });
});
