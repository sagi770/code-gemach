import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { readEntries, setBrokenAside } from '../entries/repository.js';
import { error, type Finding } from '../findings.js';
import { readModels } from '../lists.js';
import { readHistory, readStatus } from '../state.js';
import type { Language } from '../text/dates.js';
import { type Parts, renderParts } from './render.js';

const READMES: Record<Language, string> = { en: 'README.md', he: 'README.he.md' };
/** `skills/` is the source. The first copy is for Codex and Cursor, the second for Claude Code. */
const COPIES = ['.agents/skills', '.claude/skills'];
const INLINE = new Set(['models']);
const TIGHT = new Set(['status']);

/** Puts the generated parts between their markers. */
export function fill(name: string, text: string, parts: Parts): string {
  return Object.entries(parts).reduce((result, [part, content]) => {
    const [open, close] = [`<!-- generated:${part} -->`, `<!-- /generated:${part} -->`];
    const [before, inside, more] = result.split(open);
    const [, after, extra] = (inside ?? '').split(close);
    if (before === undefined || inside === undefined || more !== undefined || after === undefined || extra !== undefined) {
      throw new Error(`${name} should have ${open} and ${close} once each, in this order.`);
    }
    const space = INLINE.has(part) ? '' : TIGHT.has(part) ? '\n' : '\n\n';
    return `${before}${open}${space}${content}${content ? space : ''}${close}${after}`;
  }, text);
}

const filesIn = (folder: string): string[] =>
  existsSync(folder)
    ? readdirSync(folder, { withFileTypes: true, recursive: true })
        .filter((file) => file.isFile() && file.name !== '.DS_Store')
        .map((file) => join(file.parentPath, file.name).slice(folder.length + 1))
        .sort()
    : [];

interface Built {
  /** What each generated file should hold. */
  files: Map<string, string>;
  /** Files in the copies of our skills that the source no longer has. */
  extra: string[];
  /** The folders of projects with a mistake in their files. They are left out of the READMEs. */
  leftOut: string[];
}

function generate(root: string): Built {
  const { whole, broken } = setBrokenAside(readEntries(root));
  const data = { ...whole, status: readStatus(root), history: readHistory(root), models: readModels(root).strong };
  const files = new Map<string, string>();
  for (const [language, name] of Object.entries(READMES) as [Language, string][]) {
    files.set(name, fill(name, readFileSync(join(root, name), 'utf8'), renderParts(data, language)));
  }

  const extra: string[] = [];
  const source = join(root, 'skills');
  const names = existsSync(source) ? readdirSync(source, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name) : [];
  for (const skill of names) {
    const own = filesIn(join(source, skill));
    for (const copy of COPIES) {
      for (const file of own) files.set(`${copy}/${skill}/${file}`, readFileSync(join(source, skill, file), 'utf8'));
      extra.push(...filesIn(join(root, copy, skill)).filter((file) => !own.includes(file)).map((file) => `${copy}/${skill}/${file}`));
    }
  }
  return { files, extra, leftOut: [...broken.keys()] };
}

/** Writes the generated parts of both READMEs and the copies of the skills. Returns the folders of projects that had to be left out. */
export function build(root: string): string[] {
  const { files, extra, leftOut } = generate(root);
  for (const [path, content] of files) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  for (const path of extra) rmSync(join(root, path));
  return leftOut;
}

/** F2: everything that `build` would write is already there. */
export function checkBuilt(root: string): Finding[] {
  const { files, extra } = generate(root);
  const old = [...files].filter(([path, content]) => !existsSync(join(root, path)) || readFileSync(join(root, path), 'utf8') !== content).map(([path]) => path);
  return [...old, ...extra]
    .sort((a, b) => a.localeCompare(b, 'en'))
    .map((file) => error('F2', 'Some generated files are out of date. Run npm run build and commit the result.', { file }));
}
