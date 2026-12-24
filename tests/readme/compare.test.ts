import { compareReadmes } from '../../src/readme/compare.js';

const EN = `# Name

[עברית](README.he.md)

## One

Text with [a link](https://example.com/a) and [another](CONTRIBUTING.md).

\`\`\`bash
# not a heading [not a link](https://example.com/no)
\`\`\`

### Two
`;
const HE = `# שם

גרסה באנגלית: [English](README.md)

## אחת

טקסט עם [קישור](https://example.com/a) ו[עוד אחד](CONTRIBUTING.md).

### שתיים
`;

it('two READMEs that match', () => {
  expect(compareReadmes(EN, HE)).toEqual([]);
});

it('a heading or a link that is only in one of them', () => {
  const wrap = (what: string) => `README.md and README.he.md no longer match: ${what}. Please change both.`;
  expect(compareReadmes(`${EN}\n### Three\n`, HE).map((f) => [f.check, f.message])).toEqual([['F1', wrap('README.md has 2 headings of level 3 and README.he.md has 1')]]);
  expect(compareReadmes(EN, `${HE}\n[עוד](https://example.com/b)\n`).map((f) => f.message)).toEqual([wrap('https://example.com/b is only in README.he.md')]);
  expect(compareReadmes(EN.replace('/a)', '/c)'), HE).map((f) => f.message)).toEqual([
    wrap('https://example.com/c is only in README.md'),
    wrap('https://example.com/a is only in README.he.md'),
  ]);
});

it('a link that appears more often in one of them', () => {
  expect(compareReadmes(`${EN}[again](CONTRIBUTING.md)\n`, HE).map((f) => f.message)).toEqual([
    'README.md and README.he.md no longer match: CONTRIBUTING.md appears 2 times in README.md and 1 in README.he.md. Please change both.',
  ]);
});
