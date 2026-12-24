import { examine } from '../examine/facts.js';
import { examineText } from '../examine/report.js';
import { createGitHub, findToken } from '../github/client.js';
import { readDoNotList, readModels } from '../lists.js';

const USAGE = `Collects what a script can see about a project, before Sagi decides whether it belongs on the list.

  npm run examine -- <owner/name or link>

To check an entry PR: npm run check -- --pr <number>`;

async function main(): Promise<void> {
  const [target = ''] = process.argv.slice(2);
  const repo = /^(?:https:\/\/github\.com\/)?([\w-]+\/[\w.-]+?)(?:\.git)?(?:\/.*)?$/.exec(target)?.[1];
  if (!repo) return console.log(USAGE);
  const now = new Date();
  const project = await examine(createGitHub({ token: findToken() }), repo, readDoNotList(), now);
  console.log(examineText(project, readModels().checked, now));
}

main().catch((e: unknown) => {
  console.error(`✗ ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
});
