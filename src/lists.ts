import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

/** The root of this repository. The lists of rules always come from here, also when the entries come from a PR. */
export const ROOT = fileURLToPath(new URL('../', import.meta.url));

/** Projects that asked not to be listed. */
export function readDoNotList(root = ROOT): string[] {
  const list: unknown = parse(readFileSync(join(root, 'do-not-list.yml'), 'utf8')) ?? [];
  if (!Array.isArray(list) || !list.every((name) => typeof name === 'string')) throw new Error('do-not-list.yml should be a list of owner/name lines.');
  return list;
}

export interface StrongModel {
  name: string;
  /** The first version that counts as strong. A newer one counts without an edit. */
  from: string;
}

/** The strong model families, and when Sagi last looked at them. */
export function readModels(root = ROOT): { checked: string; strong: StrongModel[] } {
  const file = parse(readFileSync(join(root, 'models.yml'), 'utf8')) as { checked?: unknown; strong?: unknown } | null;
  const strong = file?.strong;
  const isModel = (m: unknown): m is StrongModel => typeof (m as StrongModel | null)?.name === 'string' && typeof (m as StrongModel).from === 'string';
  if (typeof file?.checked !== 'string' || !Array.isArray(strong) || strong.length === 0 || !strong.every(isModel)) {
    throw new Error('models.yml should have a date under checked, and a list under strong with name and from (in quotation marks).');
  }
  return { checked: file.checked, strong };
}
