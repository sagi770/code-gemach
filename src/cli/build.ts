import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { annotation } from '../findings.js';
import { ROOT } from '../lists.js';
import { build, checkBuilt } from '../readme/build.js';
import { compareReadmes } from '../readme/compare.js';

const read = (name: string): string => readFileSync(join(ROOT, name), 'utf8');

try {
  if (process.argv.includes('--check')) {
    const findings = [...compareReadmes(read('README.md'), read('README.he.md')), ...checkBuilt(ROOT)];
    for (const f of findings) {
      if (process.env['GITHUB_ACTIONS'] === 'true') console.log(annotation(f));
      console.log(`✗ ${f.check}  ${f.message}${f.check === 'F2' ? ` (${f.file})` : ''}`);
    }
    if (findings.length > 0) process.exitCode = 1;
    else console.log('✓ Both READMEs match, and all generated files are up to date.');
  } else {
    const leftOut = build(ROOT);
    for (const folder of leftOut) console.log(`! ${folder} has a mistake in its files, so it isn't in the READMEs. npm run check says what it is.`);
    console.log('✓ Built README.md, README.he.md and the copies of the skills.');
  }
} catch (e) {
  console.error(`✗ ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
}
