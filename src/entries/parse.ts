import { type Document, isMap, isScalar, isSeq, LineCounter, type Node, type Pair, parseDocument, type YAMLMap } from 'yaml';
import { LIMITS } from '../constants.js';
import { error, type Finding } from '../findings.js';
import { closest } from '../text/closest.js';
import { hebrewShare, isHebrew } from '../text/hebrew.js';
import { findInvisible } from '../text/invisible.js';
import { isPlainText } from '../text/plain.js';
import { type Field, fieldNames, type Fields, PROJECT_FIELDS, TASK_FIELDS } from './schema.js';
import type { Loaded, ProjectEntry, TaskEntry } from './types.js';

const REPO = /^[\w.-]+\/[\w.-]+$/;
const ISSUE = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/issues\/([1-9]\d*)\/?$/;

type Values = Record<string, unknown>;
interface Parsed { values: Values; lines: Map<string, number>; findings: Finding[]; bad: Set<string> }

const squeeze = (s: string): string => s.replace(/\s+/g, ' ').trim();
const count = (s: string): number => [...s].length;

/** Reads the fields of one file. Problems are collected, so that a submitter sees all of them at once. */
class Reader {
  readonly findings: Finding[] = [];
  readonly lines = new Map<string, number>();
  /** Fields with a problem, by the first part of their name. */
  readonly bad = new Set<string>();
  private readonly counter = new LineCounter();
  private hasInvisible = false;
  private readonly names: string[];

  constructor(private readonly text: string, private readonly path: string, private readonly fields: Fields) {
    this.names = fieldNames(fields);
  }

  read(): Parsed | null {
    this.checkEveryLine();
    const doc: Document.Parsed = parseDocument(this.text, { lineCounter: this.counter, prettyErrors: false });
    const problem = doc.errors[0];
    if (problem) return this.notYaml(this.counter.linePos(problem.pos[0]).line, problem.message);
    if (!isMap(doc.contents)) return this.notYaml(1, 'it should be a list of fields, one per line');
    const values = this.group(doc.contents, this.fields, '', 1);
    return { values, lines: this.lines, findings: this.findings, bad: this.bad };
  }

  fail(check: string, field: string, message: string, line = this.lineOf(field)): void {
    this.bad.add(field.split('.')[0] ?? field);
    this.findings.push(error(check, message, { file: this.path, line }));
  }

  lineOf(field: string): number {
    for (let name = field; name; name = name.slice(0, Math.max(0, name.lastIndexOf('.')))) {
      const line = this.lines.get(name);
      if (line !== undefined) return line;
    }
    return 1;
  }

  private notYaml(line: number, reason: string): null {
    const why = squeeze(reason).replace(/[.:]+$/, '');
    this.findings.push(error('A2', `${this.path}, line ${line}: this isn't valid YAML (${why}). The usual fix is to put the text on its own line after >-.`, { file: this.path, line }));
    return null;
  }

  /** Sagi approves what he sees, and a contributor's tool reads the whole file, also its comments. */
  private checkEveryLine(): void {
    this.text.replace(/^\ufeff/, '').split('\n').forEach((text, i) => {
      const code = findInvisible(text);
      if (!code) return;
      this.hasInvisible = true;
      this.findings.push(error('A7', `${this.path}, line ${i + 1}: there is a character here that nobody can see (${code}). Type this line again instead of pasting it.`, {
        file: this.path, line: i + 1,
      }));
    });
  }

  private group(map: YAMLMap, fields: Fields, prefix: string, line: number): Values {
    const found = new Map<string, Pair>();
    for (const pair of map.items as Pair[]) {
      const name = isScalar(pair.key) ? String(pair.key.value) : String(pair.key);
      found.set(name, pair);
      const at = (pair.key as Node | null)?.range?.[0];
      this.lines.set(prefix + name, at === undefined ? line : this.counter.linePos(at).line);
    }
    const values: Values = {};
    for (const [name, field] of Object.entries(fields)) {
      const full = prefix + name;
      const value = found.get(name)?.value as Node | null | undefined;
      const empty = value === undefined || value === null || (isScalar(value) && (value.value === null || value.value === ''));
      if (!empty) values[name] = this.value(value, field, full);
      else if (field.required) this.fail('A3', full, `${this.path}: ${full} is missing.`);
    }
    for (const name of found.keys()) {
      if (Object.hasOwn(fields, name)) continue;
      const guess = closest(prefix + name, this.names);
      this.findings.push(error('A3', `${this.path}: we don't know the field ${prefix}${name}.${guess ? ` Did you mean ${guess}?` : ''}`, {
        file: this.path, line: this.lineOf(prefix + name),
      }));
    }
    return values;
  }

  private value(node: Node, field: Field, name: string): unknown {
    const wrong = (message: string): undefined => void this.fail('A3', name, `${this.path}: ${name} ${message}`);
    switch (field.kind) {
      case 'group': {
        if (isMap(node)) return this.group(node, field.fields, `${name}.`, this.lineOf(name));
        const parts = Object.keys(field.fields);
        return wrong(`should have ${parts.slice(0, -1).join(', ')} and ${parts.at(-1)} under it.`);
      }
      case 'choice': {
        const value = isScalar(node) ? String(node.value) : '';
        if (field.values.includes(value)) return value;
        if (name === 'touches') {
          return void this.fail('E1', name, "touches must be none, calendar or lesson. We don't list changes to Torah texts or to halachic rulings.");
        }
        return wrong(`must be one of ${field.values.join(', ')}.`);
      }
      case 'number': {
        const value = isScalar(node) ? node.value : null;
        if (Number.isInteger(value) && (value as number) >= field.min && (value as number) <= field.max) return value;
        return wrong(`must be a number from ${field.min} to ${field.max}.`);
      }
      case 'numbers': {
        const value: unknown = isSeq(node) ? node.toJSON() : null;
        if (Array.isArray(value) && value.every((n) => Number.isInteger(n) && n > 0)) return value;
        return wrong('should be a list of numbers, for example [12, 15].');
      }
      case 'texts': {
        const value: unknown = isSeq(node) ? node.toJSON() : null;
        if (!Array.isArray(value) || !value.every((s) => ['string', 'number'].includes(typeof s))) {
          return wrong('should be a list, for example [Windows].');
        }
        const texts = value.map((s) => squeeze(String(s)));
        for (const text of texts) this.checkText(text, { kind: 'text', min: 1, max: field.max, plain: true }, name);
        return texts;
      }
      case 'text': {
        if (!isScalar(node)) return wrong('should be text.');
        const text = typeof node.value === 'string' ? node.value.trim() : (node.source ?? String(node.value));
        const shown = field.plain ? squeeze(text) : text;
        this.checkText(shown, field, name);
        return shown;
      }
    }
  }

  private checkText(text: string, field: Extract<Field, { kind: 'text' }>, name: string): void {
    const n = count(text);
    const min = field.min ?? 1;
    if (n < min || (field.max !== undefined && n > field.max)) {
      return this.fail('A7', name, `${this.path}: ${name} has ${n} characters and should have ${min} to ${field.max}.`);
    }
    // YAML can also write such a character as an escape, and then the line itself looks fine.
    const code = this.hasInvisible ? null : findInvisible(text);
    if (code) return this.fail('A7', name, `${this.path}: ${name} has a character in it that nobody can see (${code}). Type the text again instead of pasting it.`);
    if (field.language === 'he' && !isHebrew(text)) return this.fail('A7', name, `${this.path}: ${name} should be in Hebrew.`);
    if (field.language === 'en' && hebrewShare(text) > 0.5) return this.fail('A7', name, `${this.path}: ${name} should be in English.`);
    if (field.plain && !isPlainText(text)) {
      this.fail('A7', name, `${this.path}: ${name} should be plain text, without links, HTML or Markdown.`);
    }
  }
}

export interface ParseResult<T> {
  /** Null when the file is too broken for the checks that ask GitHub. */
  loaded: Loaded<T> | null;
  findings: Finding[];
}

const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const group = (v: unknown): Values => (typeof v === 'object' && v !== null ? (v as Values) : {});
const both = (v: unknown) => ({ en: text(group(v)['en']), he: text(group(v)['he']) });

export function parseProject(source: string, path: string): ParseResult<ProjectEntry> {
  const reader = new Reader(source, path, PROJECT_FIELDS);
  const parsed = reader.read();
  if (!parsed) return { loaded: null, findings: reader.findings };
  const v = parsed.values;
  const ai = group(v['ai']);
  const consent = group(v['consent']);

  if (v['repo'] !== undefined && !REPO.test(text(v['repo']))) reader.fail('A3', 'repo', `${path}: repo should be owner/name, spelled as on GitHub.`);
  if (v['claim'] === 'command' && !v['claim_command']) reader.fail('A3', 'claim_command', `${path}: claim_command is missing.`);
  if (v['claim'] !== 'command' && v['claim_command']) {
    reader.fail('A3', 'claim_command', `${path}: claim_command only works together with claim: command.`);
  }
  const parent = ISSUE.exec(text(v['parent_issue']));
  if (v['parent_issue'] !== undefined && !parent) {
    reader.fail('A3', 'parent_issue', `${path}: parent_issue should be the full link, for example https://github.com/owner/name/issues/231.`);
  } else if (parent && parent[1] !== v['repo']) {
    reader.fail('A3', 'parent_issue', `${path}: parent_issue should be an issue of ${text(v['repo'])} itself.`);
  }
  if (ai['disclosure'] === 'pr-and-commits' && !ai['commit_trailer']) reader.fail('A3', 'ai.commit_trailer', `${path}: ai.commit_trailer is missing.`);

  const usable = !['repo', 'consent', 'parent_issue'].some((field) => parsed.bad.has(field));
  const entry: ProjectEntry = {
    repo: text(v['repo']),
    section: v['section'] === 'torah' ? 'torah' : 'other',
    what: both(v['what']),
    consent: {
      url: text(consent['url']),
      quote: text(consent['quote']),
      ...(consent['only_label'] ? { only_label: text(consent['only_label']) } : {}),
    },
    claim: (v['claim'] as ProjectEntry['claim'] | undefined) ?? 'comment',
    ...(v['claim_command'] ? { claim_command: text(v['claim_command']) } : {}),
    for: (v['for'] as ProjectEntry['for'] | undefined) ?? 'anyone',
    max_active: (v['max_active'] as number | undefined) ?? LIMITS.maxActiveDefault,
    ...(v['parent_issue'] ? { parent_issue: text(v['parent_issue']).replace(/\/$/, '') } : {}),
    ai: {
      disclosure: (ai['disclosure'] as ProjectEntry['ai']['disclosure'] | undefined) ?? 'pr',
      ...(ai['commit_trailer'] ? { commit_trailer: text(ai['commit_trailer']) } : {}),
      pr_text_by: (ai['pr_text_by'] as ProjectEntry['ai']['pr_text_by'] | undefined) ?? 'either',
    },
    ...(v['license_note'] ? { license_note: both(v['license_note']) } : {}),
    ...(v['notes'] ? { notes: text(v['notes']) } : {}),
  };
  return { loaded: usable ? { path, entry, line: (f) => reader.lineOf(f) } : null, findings: reader.findings };
}

export function parseTask(source: string, path: string): ParseResult<TaskEntry> {
  const reader = new Reader(source, path, TASK_FIELDS);
  const parsed = reader.read();
  if (!parsed) return { loaded: null, findings: reader.findings };
  const v = parsed.values;
  const link = ISSUE.exec(text(v['issue']));
  if (v['issue'] !== undefined && !link) {
    reader.fail('A3', 'issue', `${path}: issue should be the full link, for example https://github.com/owner/name/issues/231.`);
  }
  const calendar = group(v['calendar']);
  const isCalendar = v['touches'] === 'calendar';
  if (isCalendar && !(calendar['opinion'] && calendar['source'] && calendar['test'])) {
    reader.fail('E2', 'calendar', 'A calendar or zmanim task needs calendar.opinion, calendar.source and calendar.test.');
  }
  const lesson = group(v['lesson']);
  const isLesson = v['touches'] === 'lesson';
  if (isLesson && !(lesson['permission'] && lesson['check'] && lesson['approver'])) {
    reader.fail('E3', 'lesson', 'The summary of a lesson needs lesson.permission, lesson.check and lesson.approver.');
  }

  const usable = !['issue', 'kind', 'expected_quote', 'touches', 'unrelated_prs'].some((field) => parsed.bad.has(field));
  const entry: TaskEntry = {
    issue: text(v['issue']).replace(/\/$/, ''),
    repo: link?.[1] ?? '',
    number: Number(link?.[2] ?? 0),
    kind: v['kind'] === 'feature' ? 'feature' : 'bug',
    title: both(v['title']),
    summary: both(v['summary']),
    expected_quote: text(v['expected_quote']),
    size: (v['size'] as TaskEntry['size'] | undefined) ?? 'small',
    touches: isCalendar ? 'calendar' : isLesson ? 'lesson' : 'none',
    ...(isCalendar ? { calendar: { opinion: text(calendar['opinion']), source: text(calendar['source']), test: text(calendar['test']) } } : {}),
    ...(isLesson ? { lesson: { permission: text(lesson['permission']), check: text(lesson['check']), approver: text(lesson['approver']) } } : {}),
    needs: (v['needs'] as string[] | undefined) ?? [],
    unrelated_prs: (v['unrelated_prs'] as number[] | undefined) ?? [],
  };
  return { loaded: usable ? { path, entry, line: (f) => reader.lineOf(f) } : null, findings: reader.findings };
}
