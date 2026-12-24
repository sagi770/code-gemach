import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { annotation, consoleText, error, type Finding, inOrder, report, summaryPage, warning } from '../src/findings.js';

const at = { file: 'projects/a/b/project.yml', line: 7 };

it('writes an annotation on the right line', () => {
  expect(annotation(error('A3', 'x is missing.', at))).toBe('::error file=projects/a/b/project.yml,line=7,title=A3::x is missing.');
  // Without a line GitHub would show it on line 0, which doesn't exist.
  expect(annotation(warning('W', 'old', { file: 'a,b:c.yml' }))).toBe('::warning file=a%2Cb%3Ac.yml,line=1,title=W::old');
  expect(annotation(error('A1', 'no file'))).toBe('::error title=A1::no file');
});

it('text from an entry cannot start a command of its own', () => {
  const line = annotation(error('B2', '100%\n::add-mask::x\r\n', at));
  expect(line.split('\n')).toHaveLength(1);
  expect(line).toContain('100%25%0A::add-mask::x%0D%0A');
  expect(consoleText([error('B2', 'a\n::error::b')]).split('\n').some((l) => l.startsWith('::'))).toBe(false);
});

it('the summary page', () => {
  expect(summaryPage([])).toContain('Everything we can check is fine. The rest is for Sagi, who reads every PR himself. That can take a few days.');
  const page = summaryPage([error('A3', 'size is <b>missing</b> [x](y)', at), warning('W', 'old issue')]);
  expect(page).not.toContain('Everything we can check is fine');
  expect(page).toContain('size is \\<b\\>missing\\</b\\> \\[x\\](y)');
  expect(page).toContain('old issue');
});

it('says which file it is about, once', () => {
  const quote = error('D8', "expected_quote isn't in the issue.", { file: 'projects/a/b/issue-1.yml', line: 15 });
  const field = error('A3', 'projects/a/b/project.yml: what.he is missing.', at);
  const old = warning('W', 'old issue', { file: 'projects/a/b/issue-1.yml' });
  expect(consoleText([error('A2', "projects/a/b/project.yml, line 7: this isn't valid YAML.", at)])).toBe("✗ A2  projects/a/b/project.yml, line 7: this isn't valid YAML.");
  expect(consoleText([quote, field, old])).toBe(`✗ D8  expected_quote isn't in the issue. (projects/a/b/issue-1.yml, line 15)
✗ A3  projects/a/b/project.yml: what.he is missing. (line 7)

For Sagi. These don't fail the check:
! old issue (projects/a/b/issue-1.yml)`);
  const page = summaryPage([quote, field, old]);
  expect(page).toContain("- **D8** expected\\_quote isn't in the issue. (projects/a/b/issue-1.yml, line 15)\n");
  expect(page).toContain('what.he is missing. (line 7)\n');
  expect(page).toContain('- old issue (projects/a/b/issue-1.yml)\n');
});

it('in GitHub Actions everything is said once in the log, and all of it is on the summary page', () => {
  const page = join(mkdtempSync(join(tmpdir(), 'findings-')), 'summary.md');
  const log = (findings: Finding[]): string[] => {
    const lines: string[] = [];
    report(findings, { GITHUB_ACTIONS: 'true', GITHUB_STEP_SUMMARY: page }, (s) => lines.push(s));
    return lines;
  };
  expect(log([error('A3', 'x is missing.', at), warning('W', 'old issue')])).toEqual([
    '::error file=projects/a/b/project.yml,line=7,title=A3::x is missing.',
    '::warning title=W::old issue',
    '✗ 1 thing needs a change. The summary page of this check has the full list.',
  ]);
  expect(log([])).toEqual(['✓ Everything we can check is fine. The rest is for Sagi, who reads every PR himself. That can take a few days.']);
  expect(readFileSync(page, 'utf8')).toMatch(/x is missing[\s\S]*old issue[\s\S]*Everything we can check is fine/);
});

it('warnings alone still pass', () => {
  expect(summaryPage([warning('W', 'old issue')])).toContain('Everything we can check is fine.');
});

it('sorts by file and line, and puts what belongs to no file at the end', () => {
  const [a, b, c] = [error('1', 'no file'), error('2', 'later', { file: 'projects/a', line: 9 }), error('3', 'first', { file: 'projects/a', line: 2 })];
  expect(inOrder([a!, b!, c!]).map((f) => f.check)).toEqual(['3', '2', '1']);
});
