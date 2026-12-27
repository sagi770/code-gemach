import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { FORM_URL } from '../src/constants.js';
import type { GitHub } from '../src/github/client.js';
import { fetchConsent, FORM } from '../src/github/consent.js';
import { ROOT } from '../src/lists.js';
import { repoFacts } from './helpers/facts.js';

interface Part {
  type: string;
  id?: string;
  attributes: { label?: string; description?: string; value?: string; options?: (string | { label: string; required?: boolean })[]; default?: number };
  validations?: { required?: boolean };
}
const file = new URL(FORM_URL).searchParams.get('template') ?? '';
const form = parse(readFileSync(join(ROOT, '.github/ISSUE_TEMPLATE', file), 'utf8')) as { name: string; description: string; title: string; body: Part[] };
const questions = form.body.filter((part) => part.type !== 'markdown');

/** What GitHub makes of the answers: a heading for every question, and the answer under it. */
const sent = (answers: Record<string, string>, ticked: boolean): string =>
  questions
    .map(({ id = '', type, attributes }) => {
      const boxes = (attributes.options ?? []).map((o) => `- [${ticked ? 'X' : ' '}] ${typeof o === 'string' ? o : o.label}`).join('\n');
      return `### ${attributes.label}\n\n${type === 'checkboxes' ? boxes : (answers[id] ?? '_No response_')}`;
    })
    .join('\n\n');
const consent = (body: string) =>
  fetchConsent(
    { get: async () => ({ user: { login: 'example-owner' }, author_association: 'NONE', body }) } as unknown as GitHub,
    'https://github.com/sagi770/code-gemach/issues/7', repoFacts(), 'example-owner/hebrew-dates',
  );

it('the checks understand a form that was filled in', async () => {
  const link = 'https://github.com/example-owner/hebrew-dates';
  expect(await consent(sent({ project: link }, true))).toMatchObject({ place: 'form', isTicked: true, isForThisProject: true });
  expect(await consent(sent({ project: link }, false))).toMatchObject({ isTicked: false });
  expect(await consent(sent({ project: 'https://github.com/example-owner/other' }, true))).toMatchObject({ isForThisProject: false });
});

it('asks first for the link and for the yes, and requires both', () => {
  const [link, box] = questions;
  expect(link?.attributes.label?.startsWith(FORM.link)).toBe(true);
  expect(link?.validations?.required).toBe(true);
  expect(box?.attributes.options).toEqual([{ label: expect.stringContaining(FORM.consent), required: true }]);
});

const texts = [
  form.name, form.description,
  ...form.body.flatMap(({ attributes: a }) => [a.label, a.description, a.value, ...(a.options ?? []).map((o) => (typeof o === 'string' ? o : o.label))]),
].filter((text): text is string => text !== undefined && !/^\d$/.test(text));

it('every text is in English and in Hebrew', () => {
  expect(texts.length).toBeGreaterThan(20);
  for (const text of texts) expect(text).toMatch(/[A-Za-z]{2}[\s\S]*[א-ת]{2}/);
});

it('has no Latin word and no number inside a Hebrew sentence, because GitHub shows the form from left to right', () => {
  for (const text of texts) expect(text.replace(/<[^>]+>/g, '')).not.toMatch(/[א-ת].*[A-Za-z\d]/);
});
