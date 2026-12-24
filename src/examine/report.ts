import { DAY } from '../constants.js';
import type { Finding } from '../findings.js';
import { formatDate } from '../text/dates.js';
import type { About, OutsiderPr, Project } from './facts.js';

const amount = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
const mark = (f: Finding): string => (f.severity === 'error' ? `✗ ${f.check}: ${f.message}` : `! ${f.message}`);
const isError = (f: Finding): boolean => f.severity === 'error';

/** The strong models change quickly, so Sagi looks at the list every three months. */
const MODELS_AGE = 91 * DAY;

export function examineText({ name, findings, about }: Project, modelsChecked: string, now: Date): string {
  if (!about) return `${name}\n${findings.map(mark).join('\n')}\n`;
  const { repo, release } = about;
  const facts = [amount(about.stars, 'star'), amount(about.forks, 'fork'), repo.language ?? 'no main language', `created ${formatDate(about.createdAt)}`].join(', ');
  const parts = [
    [
      name,
      ...(about.description ? [about.description] : []),
      `${facts}.${about.topics.length > 0 ? ` Topics: ${about.topics.join(', ')}.` : ''} ${release ? `Last release: ${release.name}, ${formatDate(release.at)}.` : 'No releases.'}`,
    ],
    [
      'THE PROJECT',
      ...(findings.some(isError) ? [] : ['✓ It passes our checks on the project (B).']),
      ...findings.map(mark),
      ...(about.mentions.length > 0 ? [`! code-gemach is already mentioned there: ${about.mentions.join(', ')}. We ask a project only once.`] : []),
      `License: ${licenseLines(about)}`,
      `Last push: ${repo.pushedAt ? formatDate(repo.pushedAt) : 'never'}`,
      `Code by ${amount(about.contributors.length, 'person', 'people')}${about.contributors.length > 0 ? ':' : ''} ${about.contributors.slice(0, 5).map((c) => `${c.login} (${amount(c.commits, 'commit')})`).join(', ')}`.trim(),
      `Tests: ${about.tests.length > 0 ? `${amount(about.tests.length, 'file')}, such as ${about.tests[0]}` : "we didn't find any"}. Workflows: ${about.workflows.join(', ') || 'none'}`,
    ],
    [
      'WHAT IT SAYS ABOUT AI',
      ...(about.aiRules.length === 0 ? ['No file says anything about AI.'] : about.aiRules.flatMap((r) => [`${r.file} (${r.url})`, ...r.lines.map((l) => `  > ${l}`)])),
    ],
    ['OPEN ISSUES', ...issueLines(about)],
    ['THE LAST PRS FROM OUTSIDERS', ...(about.outsiders.length === 0 ? ['None among the last 60 PRs.'] : about.outsiders.flatMap((pr) => [`  #${pr.number} ${ending(pr, now)}, by ${pr.author}: ${pr.title}`, `     ${pr.url}`]))],
    ...(now.getTime() - new Date(modelsChecked).getTime() > MODELS_AGE ? [['THE STRONG MODELS', `models.yml was last checked on ${formatDate(modelsChecked)}. Look at it again.`]] : []),
  ];
  return `${parts.map((lines) => lines.join('\n')).join('\n\n')}\n`;
}

/** The first line of the license, and whose it is. A license that came with a template names someone else. */
function licenseLines({ license }: About): string {
  if (!license) return 'none';
  const lines = license.text.split('\n').map((l) => l.trim()).filter(Boolean);
  const owner = lines.slice(1, 12).find((l) => /^(copyright\b|©|\(c\))/i.test(l));
  return [lines[0], owner].filter((l) => l !== undefined).map((l) => l.replace(/[\s.:;,]+$/, '')).join('. ').slice(0, 200);
}

function issueLines({ issues: { open, read, longEnough, examined } }: About): string[] {
  if (open === 0) return ['None are open.'];
  const good = examined.filter((i) => !i.findings.some(isError));
  const bad = examined.filter((i) => i.findings.some(isError));
  return [
    `${amount(open, 'is', 'are')} open. We read ${read === open ? 'all of them' : `the ${read} that were updated last`}, and ${amount(longEnough, 'has', 'have')} enough text.${longEnough > examined.length ? ` We checked ${examined.length} of those.` : ''}`,
    ...(good.length > 0 ? ['These could be listed as they are, if the issue says what the right result is:'] : ['None of them passes our checks.']),
    ...good.flatMap((i) => [`  #${i.number} ${i.title}${i.labels.length > 0 ? ` [${i.labels.join(', ')}]` : ''}`, `     ${i.url}`, ...i.findings.map((f) => `     ${mark(f)}`)]),
    ...(bad.length > 0 ? ['These would not pass:'] : []),
    ...bad.map((i) => `  #${i.number} ${i.title}: ${i.findings.filter(isError).map((f) => f.message).join(' ')}`),
  ];
}

function ending(pr: OutsiderPr, now: Date): string {
  const days = Math.floor((new Date(pr.closedAt ?? now).getTime() - new Date(pr.createdAt).getTime()) / DAY);
  if (pr.state === 'OPEN') return `open for ${amount(days, 'day')}`;
  return `${pr.state === 'MERGED' ? 'merged' : 'closed without merging'} ${days === 0 ? 'on the same day' : `after ${amount(days, 'day')}`}`;
}
