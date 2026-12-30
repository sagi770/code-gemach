import { LIMITS } from '../constants.js';

/** What one field of an entry may hold. The two tables below are section 8 of the design, and CONTRIBUTING.md explains them. */
export type Field = { required?: boolean } & (
  | { kind: 'text'; min?: number; max?: number; language?: 'en' | 'he'; plain?: boolean }
  | { kind: 'choice'; values: readonly string[] }
  | { kind: 'number'; min: number; max: number }
  | { kind: 'texts'; max: number }
  | { kind: 'numbers' }
  | { kind: 'group'; fields: Fields }
);
export type Fields = Record<string, Field>;

const bilingual = (min: number, max: number, required = true): Field => ({
  kind: 'group',
  required,
  fields: {
    en: { kind: 'text', required: true, min, max, language: 'en', plain: true },
    he: { kind: 'text', required: true, min, max, language: 'he', plain: true },
  },
});

export const PROJECT_FIELDS: Fields = {
  repo: { kind: 'text', required: true },
  section: { kind: 'choice', required: true, values: ['torah', 'other'] },
  what: bilingual(40, 200),
  consent: {
    kind: 'group',
    required: true,
    fields: {
      url: { kind: 'text', required: true },
      quote: { kind: 'text', required: true, min: 15, max: 300 },
      only_label: { kind: 'text', max: 100 },
    },
  },
  claim: { kind: 'choice', values: ['comment', 'assign-first', 'command'] },
  claim_command: { kind: 'text', max: 100 },
  for: { kind: 'choice', values: ['anyone', 'developers'] },
  max_active: { kind: 'number', min: 0, max: LIMITS.maxActiveMost },
  parent_issue: { kind: 'text' },
  ai: {
    kind: 'group',
    fields: {
      disclosure: { kind: 'choice', values: ['pr', 'pr-and-commits', 'nowhere'] },
      commit_trailer: { kind: 'text', max: 200 },
      pr_text_by: { kind: 'choice', values: ['either', 'contributor'] },
    },
  },
  license_note: bilingual(1, 200, false),
  notes: { kind: 'text', max: 300 },
};

export const TASK_FIELDS: Fields = {
  issue: { kind: 'text', required: true },
  kind: { kind: 'choice', required: true, values: ['bug', 'feature'] },
  title: bilingual(1, 90),
  summary: bilingual(60, 400),
  expected_quote: { kind: 'text', required: true, min: 20, max: 300 },
  size: { kind: 'choice', required: true, values: ['small', 'medium', 'large'] },
  touches: { kind: 'choice', required: true, values: ['none', 'calendar', 'lesson'] },
  calendar: {
    kind: 'group',
    fields: {
      opinion: { kind: 'text', max: 500 },
      source: { kind: 'text', max: 500 },
      test: { kind: 'text', max: 500 },
    },
  },
  lesson: {
    kind: 'group',
    fields: {
      permission: { kind: 'text', max: 500 },
      check: { kind: 'text', max: 500 },
      approver: { kind: 'text', max: 500 },
    },
  },
  needs: { kind: 'texts', max: 40 },
  unrelated_prs: { kind: 'numbers' },
};

/** All names in a table, in the form `consent.quote`. */
export function fieldNames(fields: Fields, prefix = ''): string[] {
  return Object.entries(fields).flatMap(([name, field]) =>
    field.kind === 'group' ? [prefix + name, ...fieldNames(field.fields, `${prefix}${name}.`)] : [prefix + name],
  );
}
