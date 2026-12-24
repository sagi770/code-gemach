import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FORM_URL, LIMITS } from '../src/constants.js';
import { parseProject, parseTask } from '../src/entries/parse.js';
import { fieldNames, PROJECT_FIELDS, TASK_FIELDS } from '../src/entries/schema.js';
import { ROOT } from '../src/lists.js';
import { TORAH_FOLDER } from './helpers/entries.js';

const text = readFileSync(join(ROOT, 'CONTRIBUTING.md'), 'utf8');
const [forProject = '', forTask = ''] = text.split('### `projects/').slice(1);
const example = (part: string): string => /```yaml\n([\s\S]*?)```/.exec(part)?.[1] ?? '';

it('the two examples are valid entries', () => {
  expect(parseProject(example(forProject), `${TORAH_FOLDER}/project.yml`)).toMatchObject({ findings: [], loaded: { entry: { section: 'torah' } } });
  expect(parseTask(example(forTask), `${TORAH_FOLDER}/issue-1.yml`)).toMatchObject({ findings: [], loaded: { entry: { number: 1 } } });
});

/** The names in the first column of a table. A group such as `ai` is explained through its fields. */
const explained = (part: string): string[] => [...part.matchAll(/^\| (`.+?) \|/gm)].flatMap(([, cell = '']) => [...cell.matchAll(/`([^`]+)`/g)].map(([, name = '']) => name));
const all = (fields: Parameters<typeof fieldNames>[0]): string[] => fieldNames(fields).filter((name, _, names) => !names.some((other) => other.startsWith(`${name}.`)));

it('every field is explained, and nothing else', () => {
  expect(explained(forProject).sort()).toEqual(all(PROJECT_FIELDS).sort());
  expect(explained(forTask).sort()).toEqual(all(TASK_FIELDS).sort());
});

it('the limits are the ones that are checked', () => {
  expect(text).toContain(`at least ${LIMITS.realTextCharacters} characters`);
  expect(text).toContain(`up to ${LIMITS.tasksPerProject} tasks on the list, and one PR can add up to ${LIMITS.tasksPerPr}.`);
  expect(text).toContain(`${LIMITS.maxActiveDefault} without this field, and ${LIMITS.maxActiveMost} at most.`);
  expect(text).toContain(FORM_URL);
  for (const [part, name, fields] of [[forProject, 'what', PROJECT_FIELDS], [forTask, 'summary', TASK_FIELDS]] as const) {
    const field = fields[name];
    const limits = field?.kind === 'group' ? field.fields['en'] : undefined;
    expect(part).toContain(limits?.kind === 'text' ? `${limits.min} to ${limits.max} characters.` : 'no limits');
  }
});
