import type { LoadedProject, LoadedTask, Section } from '../entries/types.js';
import { taskKey } from '../entries/types.js';
import type { StrongModel } from '../lists.js';
import type { FinishedTask, Status, TaskStatus } from '../state.js';
import { formatDate, type Language } from '../text/dates.js';
import { RIGHT_TO_LEFT_MARK, rightToLeft } from '../text/hebrew.js';
import { escapeMarkdown } from '../text/plain.js';
import { type Strings, STRINGS } from './strings.js';

export interface ListData {
  projects: LoadedProject[];
  tasks: LoadedTask[];
  status: Status;
  history: FinishedTask[];
  models: StrongModel[];
}

/** The generated parts of a README, by the name in their markers. */
export type Parts = Record<'status' | 'models' | 'torah' | 'other', string>;

export function renderParts(data: ListData, language: Language): Parts {
  const strings = STRINGS[language];
  return {
    status: statusLine(data, language),
    models: modelNames(data.models, strings.or),
    torah: section(data, 'torah', language),
    other: section(data, 'other', language),
  };
}

/** In a Hebrew line, two pieces in Latin letters that follow each other would change places. The mark between them prevents it. */
const mark = (language: Language): string => (language === 'he' ? RIGHT_TO_LEFT_MARK : '');
const oneLine = (facts: string[], language: Language): string => facts.join(` ${mark(language)}· `);
const nameOf = (repo: string): string => repo.split('/')[1] ?? repo;
const byName = (a: LoadedProject, b: LoadedProject): number =>
  nameOf(a.entry.repo).localeCompare(nameOf(b.entry.repo), 'en') || a.entry.repo.localeCompare(b.entry.repo, 'en');

/** A link that nothing in it can end early. */
function link(text: string, url: string): string {
  const safe = new URL(url).href.replaceAll('(', '%28').replaceAll(')', '%29');
  return `[${text}](${safe})`;
}

function statusLine({ status, history }: ListData, language: Language): string {
  const strings = STRINGS[language];
  if (!status.checked) return '';
  const finished = history.filter((line) => line.result === 'merged' && line.through_list).length;
  return oneLine([strings.checked(formatDate(status.checked, language)), ...(finished > 0 ? [strings.finished(finished)] : [])], language);
}

/** "Claude Opus or Fable, or GPT Astra": the first word is said once for each family of names. */
function modelNames(models: StrongModel[], or: string): string {
  const families = new Map<string, string[]>();
  for (const { name } of models) {
    const [family = '', ...rest] = name.split(' ');
    families.set(family, [...(families.get(family) ?? []), rest.join(' ')]);
  }
  const list = (items: string[], last: string): string => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')}${last}${items.at(-1)}`);
  return list([...families].map(([family, names]) => `${family} ${list(names, ` ${or} `)}`.trim()), `, ${or} `);
}

function section(data: ListData, name: Section, language: Language): string {
  const strings = STRINGS[language];
  const projects = data.projects.filter((p) => p.entry.section === name).toSorted(byName);
  const blocks: string[] = [];
  const working: string[] = [];
  for (const project of projects) {
    const tasks = data.tasks
      .filter((t) => t.entry.repo === project.entry.repo)
      .toSorted((a, b) => a.entry.number - b.entry.number)
      .map((task) => ({ task, status: data.status.tasks[taskKey(task.entry)] }));
    const free = tasks.filter(({ status }) => status?.state === 'available');
    // With `parent_issue` the project is one item: its first free task stands for all of them.
    const items = project.entry.parent_issue ? free.slice(0, 1) : free;
    if (items.length > 0) blocks.push(projectBlock(data, project, language), ...items.map(({ task }) => taskBlock(project, task, free.length - 1, language)));
    for (const { task, status } of tasks) {
      if (status?.state === 'claimed' || status?.state === 'in review') working.push(workingLine(project, task, status, language));
    }
  }
  if (blocks.length === 0) blocks.push(strings.nothingFree[name]);
  if (working.length > 0) blocks.push(`### ${strings.working}\n\n${working.join('\n')}`);
  return blocks.join('\n\n');
}

/** In Hebrew, GitHub takes the direction of every line from its first letter. */
const shown = (text: string, language: Language): string => (language === 'he' ? rightToLeft(escapeMarkdown(text)) : escapeMarkdown(text));

function projectBlock(data: ListData, { entry }: LoadedProject, language: Language): string {
  const strings = STRINGS[language];
  const programming = data.status.projects[entry.repo]?.language;
  const facts = [
    `${strings.project}: ${link(escapeMarkdown(entry.repo), `https://github.com/${entry.repo}`)}`,
    ...(programming ? [escapeMarkdown(programming)] : []),
    link(strings.agreed, entry.consent.url),
  ];
  return [
    `### ${strings.heading(escapeMarkdown(nameOf(entry.repo)))}`,
    shown(entry.what[language], language),
    oneLine(facts, language),
    ...(entry.license_note ? [strings.license(escapeMarkdown(entry.license_note[language]))] : []),
  ].join('\n\n');
}

/** `others` is how many more tasks of the project are free. It is said only when they have no block of their own. */
function taskBlock(project: LoadedProject, { entry }: LoadedTask, others: number, language: Language): string {
  const strings = STRINGS[language];
  const parent = project.entry.parent_issue;
  const facts = [
    strings.size[entry.size],
    strings.for[project.entry.for],
    ...(entry.touches === 'none' ? [] : [strings[entry.touches]]),
    ...(entry.needs.length > 0 ? [strings.needs(entry.needs.map(escapeMarkdown).join(', '))] : []),
  ];
  return [
    `**${strings.kind[entry.kind]}: ${escapeMarkdown(entry.title[language])}${mark(language)}** (${issueLink(entry.issue, entry.number)})`,
    shown(entry.summary[language], language),
    oneLine(facts, language),
    ...(parent ? [strings.others(others, link(strings.allTasks, parent))] : []),
    // GitHub shows a block of this kind from right to left when it starts in Hebrew. It doesn't do that for `text`.
    `\`\`\`markdown\n${strings.sentence(parent ?? entry.issue)}\n\`\`\``,
  ].join('\n\n');
}

const issueLink = (issue: string, number: number): string => link(`issue ${number}`, issue);

function workingLine(project: LoadedProject, { entry }: LoadedTask, status: TaskStatus, language: Language): string {
  const strings: Strings = STRINGS[language];
  const what = status.state === 'in review' ? strings.openPr : status.until ? strings.claimedUntil(formatDate(status.until, language)) : strings.assigned;
  const title = escapeMarkdown(entry.title[language]) + mark(language);
  return `- ${strings.heading(escapeMarkdown(nameOf(project.entry.repo)))}: ${title} (${link(what, status.link ?? entry.issue)})`;
}
