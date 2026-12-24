import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { fromGitHub, runDaily } from '../daily/run.js';
import { messageText, tell } from '../daily/tell.js';
import { readEntries } from '../entries/repository.js';
import { createGitHub, findToken } from '../github/client.js';
import { readDoNotList, ROOT } from '../lists.js';
import { build } from '../readme/build.js';
import { readHistory, readStatus, writeHistory, writeStatus } from '../state.js';

const USAGE = `Checks every task on the list against GitHub.

  npm run daily              shows what it finds and changes nothing
  npm run daily -- --write   also updates state/, removes finished tasks and builds the READMEs.
                             In GitHub Actions it also tells Sagi what needs a decision.`;

async function main(): Promise<void> {
  if (process.argv.includes('--help')) return console.log(USAGE);
  const gh = createGitHub({ token: findToken() });
  const result = await runDaily(fromGitHub(gh), readEntries(ROOT), { status: readStatus(ROOT), history: readHistory(ROOT) }, readDoNotList(), new Date());

  for (const [key, task] of Object.entries(result.status.tasks)) console.log(`${key}: ${task.state}${task.reason ? ` (${task.reason})` : ''}`);
  for (const path of result.remove) console.log(`${path}: finished`);
  if (result.messages.length > 0) console.log(`\n${messageText(result.messages)}`);
  if (!process.argv.includes('--write')) return console.log('Nothing was written. To write it: npm run daily -- --write');

  // First the message, then the files. If the message fails, the next run finds the same things again.
  if (process.env['GITHUB_ACTIONS'] === 'true') await tell(gh, result.messages);
  for (const path of result.remove) rmSync(join(ROOT, path));
  writeStatus(ROOT, result.status);
  writeHistory(ROOT, result.history);
  build(ROOT);
  console.log('✓ The list is up to date.');
}

main().catch((e: unknown) => {
  console.error(`✗ ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
});
