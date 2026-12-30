import { LIST_OWNER, LIST_REPO } from '../constants.js';
import type { GitHub } from '../github/client.js';
import { escapeMarkdown } from '../text/plain.js';
import type { Message } from './run.js';

export const TITLE = 'The daily check needs you';
const BOT = 'github-actions[bot]';
const EXPLANATION = `This issue is how the daily check reaches Sagi. Each comment has something new that needs a decision. When everything is settled it can be closed, and the check opens a new one when there is something to say.`;

/** An invisible space after `@` and `#`, so that a text from a project calls nobody and links to nothing. */
const safe = (text: string): string => escapeMarkdown(text).replace(/@(?=\w)/g, '@\u200b').replace(/#(?=\d)/g, '#\u200b');
/** A plain link would leave "mentioned this issue" in the project's own issue. This address leads to the same page and doesn't. */
const quiet = (text: string): string => text.replaceAll('https://github.com/', 'https://redirect.github.com/');

export function messageText(messages: Message[]): string {
  const projects = [...new Set(messages.map((m) => m.repo))];
  const line = (m: Message): string => {
    const task = m.task && m.issue ? `[${safe(m.task)}](${quiet(m.issue)}): ` : '';
    return `- ${task}${quiet(safe(m.text))}${m.link ? ` [See it](${quiet(m.link)})` : ''}`;
  };
  const parts = projects.map((repo) => `**${safe(repo)}**\n\n${messages.filter((m) => m.repo === repo).map(line).join('\n')}`);
  return `@${LIST_OWNER}, the daily check found something for you.\n\n${parts.join('\n\n')}\n`;
}

/** Always a new comment: an edited one may not send an email. */
export async function tell(gh: GitHub, messages: Message[]): Promise<void> {
  if (messages.length === 0) return;
  const what = 'our own issues';
  const open = await gh.get<{ number: number; title: string; pull_request?: unknown }[]>(
    `repos/${LIST_REPO}/issues?state=open&creator=${encodeURIComponent(BOT)}&per_page=100`, what,
  );
  const issue = open?.find((i) => i.title === TITLE && !i.pull_request)
    ?? (await gh.send<{ number: number }>('POST', `repos/${LIST_REPO}/issues`, { title: TITLE, body: EXPLANATION }, 'opening an issue for Sagi'));
  await gh.send('POST', `repos/${LIST_REPO}/issues/${issue.number}/comments`, { body: messageText(messages) }, 'writing to Sagi');
}
