// A very small linter: no tabs, no spaces at the end of a line, and no line longer than 110 characters.
import { readdirSync, readFileSync } from 'node:fs';

const problems = ['src', 'test', 'scripts'].flatMap((folder) =>
  readdirSync(folder).filter((name) => name.endsWith('.js')).flatMap((name) =>
    readFileSync(`${folder}/${name}`, 'utf8').split('\n').flatMap((line, i) =>
      /\t|\s$/.test(line) || line.length > 110 ? [`${folder}/${name}:${i + 1}`] : [])));

if (problems.length > 0) {
  console.error(`Fix these lines:\n${problems.join('\n')}`);
  process.exitCode = 1;
}
