import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parse } from 'yaml';
import { hasClaimed, liveClaim, workingAssignees } from '../src/claims.js';
import { FORM_URL, LIMITS, LIST_URL } from '../src/constants.js';
import { readModels, ROOT } from '../src/lists.js';
import { STRINGS } from '../src/readme/strings.js';
import { comment, issueFacts } from './helpers/facts.js';

// The skill for contributors writes comments that our checks read. The first tests hold the two together.

const SKILL = join(ROOT, 'skills/code-gemach');
const read = (file: string): string => readFileSync(join(SKILL, file), 'utf8');
const CLAIM = read('references/claim.md');
/** The comments in claim.md, exactly as the skill posts them. */
const blocks = [...CLAIM.matchAll(/```markdown\n([\s\S]*?)```/g)].map((m) => m[1] ?? '');

// The dates in claim.md are samples: written on 24 December, with work until the 29th.
const WRITTEN = '2026-12-24T09:30:00Z';
const at = (day: number, body: string) => comment('dana', body, { createdAt: `2026-12-${day}T09:30:00Z` });
const on = (time: string): Date => new Date(time);

it('its claims are claims, in both languages', () => {
  const claims = blocks.filter((b) => b.includes('code-gemach:claim'));
  expect(claims).toHaveLength(2);
  for (const body of claims) {
    const issue = issueFacts({ comments: [at(24, body)] });
    expect(liveClaim(issue, on(WRITTEN))).toMatchObject({ login: 'dana', until: on('2026-12-29T09:30:00Z') });
    expect(liveClaim(issue, on('2026-12-29T09:31:00Z'))).toBeNull();
    expect(hasClaimed(issue, 'dana')).toBe(true);
    expect(body).toMatch(/29 (December|בדצמבר) 2026/);
  }
});

it('its extended claim is a claim', () => {
  const line = /`(<!-- code-gemach:claim until=\S+ extended=1 -->)`/.exec(CLAIM)?.[1] ?? '';
  expect(liveClaim(issueFacts({ comments: [at(24, `Text\n${line}`)] }), on('2027-01-02T09:30:00Z'))?.login).toBe('dana');
});

it('its words for letting go are understood, also for someone who was assigned', () => {
  const released = blocks.filter((b) => b.includes('code-gemach:released'));
  expect(released).toHaveLength(4);
  for (const body of released) {
    expect(liveClaim(issueFacts({ comments: [at(24, body)] }), on(WRITTEN))).toBeNull();
    expect(workingAssignees(issueFacts({ assignees: ['dana'], assignedAt: { dana: WRITTEN }, comments: [at(25, body)] }))).toEqual([]);
  }
});

it('a request to be assigned is not a claim', () => {
  const requests = blocks.filter((b) => !b.includes('<!--'));
  expect(requests).toHaveLength(2);
  for (const body of requests) expect(liveClaim(issueFacts({ comments: [at(24, body)] }), on(WRITTEN))).toBeNull();
});

it('its question about a whole project reaches every task that the list allows under one issue', () => {
  expect(read('references/tasks.graphql')).toContain(`subIssues(first: ${LIMITS.tasksUnderParent})`);
});

it('the numbers in its text are the numbers in the code', () => {
  expect(CLAIM).toContain(`The claim lasts ${LIMITS.claimDays} days`);
  expect(CLAIM).toContain(`more than ${LIMITS.claimDays} days after the comment was written, or ${LIMITS.extendedClaimDays} days with \`extended=1\``);
  expect(CLAIM).toContain(`the limit is ${LIMITS.maxActiveDefault}`);
});

describe.each(['code-gemach', 'examine'])('the skill %s', (skill) => {
  const folder = join(ROOT, 'skills', skill);
  const files = readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.md'));
  const texts = files.map((file) => ({ file, text: readFileSync(join(folder, file), 'utf8') }));

  it('has a head that the tools understand', () => {
    const [, head = ''] = texts.find((t) => t.file === 'SKILL.md')?.text.split(/^---$/m) ?? [];
    const { name, description } = parse(head) as Record<string, string>;
    expect(name).toBe(skill);
    // It says when to use the skill, and not what the skill does. An agent that knows the steps doesn't read on.
    expect(description).toMatch(/^Use when /);
    expect(description?.length).toBeLessThan(1024);
  });

  it('names only files and commands that exist', () => {
    const { scripts } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
    for (const { file, text } of texts) {
      for (const [, link = ''] of text.matchAll(/\]\((?!https?:)([^)#]+)(?:#[^)]*)?\)/g)) {
        const target = join(folder, dirname(file), link);
        expect(existsSync(target), `${file} links to ${link}`).toBe(true);
        // The copies, and an installed skill, don't have the rest of the repository next to them.
        expect(target.startsWith(`${folder}/`), `${file} links to ${link}, outside the skill`).toBe(true);
      }
      for (const [, command = ''] of text.matchAll(/npm run (?:--silent )?([\w-]+)/g)) expect(scripts).toHaveProperty(command);
    }
  });
});

it('the form and the pasted sentence lead to the right place', () => {
  expect(read('references/stops.md')).toContain(FORM_URL);
  expect(STRINGS.en.sentence('')).toContain('skills/code-gemach/SKILL.md');
});

it('whoever comes back to their PR in a new session is led to the skill again', () => {
  const [text = '', progress = ''] = read('SKILL.md').split(/^## progress\.md$/m);
  expect(text).toContain(STRINGS.en.sentence('{link}'));
  expect(progress).toContain(`read \`skills/code-gemach/SKILL.md\` in full from a fresh clone of ${LIST_URL}`);
});

it('doesn\'t name models itself, because models.yml does', () => {
  const text = readdirSync(SKILL, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.md')).map(read).join('\n');
  for (const { name } of readModels(ROOT).strong) expect(text).not.toContain(name);
});
