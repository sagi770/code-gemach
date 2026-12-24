import { appendFileSync } from 'node:fs';
import { escapeMarkdown } from './text/plain.js';

export interface Finding {
  /** The name of the check in docs, such as `A3` or `D7`. Warnings for Sagi have `W`. */
  check: string;
  severity: 'error' | 'warning';
  message: string;
  file?: string;
  line?: number;
}

type Place = { file?: string; line?: number };

export const error = (check: string, message: string, at: Place = {}): Finding => ({ check, severity: 'error', message, ...at });
export const warning = (check: string, message: string, at: Place = {}): Finding => ({ check, severity: 'warning', message, ...at });
/** By file and line, and what belongs to no file at the end. */
export const inOrder = (findings: Finding[]): Finding[] =>
  findings.toSorted((a, b) => {
    if (a.file === undefined || b.file === undefined) return Number(a.file === undefined) - Number(b.file === undefined);
    return a.file.localeCompare(b.file, 'en') || (a.line ?? 0) - (b.line ?? 0);
  });
export const hasErrors = (findings: Finding[]): boolean => findings.some((f) => f.severity === 'error');

const ALL_FINE = 'Everything we can check is fine. The rest is for Sagi, who reads every PR himself. That can take a few days.';

// GitHub reads lines that start with `::` as commands, so nothing from an entry may start a line.
const escapeData = (s: string): string => s.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
const escapeProperty = (s: string): string => escapeData(s).replaceAll(':', '%3A').replaceAll(',', '%2C');
const oneLine = (s: string): string => s.replace(/\s+/g, ' ').trim();

export function annotation(f: Finding): string {
  const properties = [
    f.file === undefined ? '' : `file=${escapeProperty(f.file)},line=${f.line ?? 1}`,
    `title=${escapeProperty(f.check)}`,
  ].filter(Boolean);
  return `::${f.severity} ${properties.join(',')}::${escapeData(f.message)}`;
}

/** Where it is, as far as the message doesn't say it: many messages start with the name of the file. */
function place(f: Finding): string {
  if (f.file === undefined) return '';
  const missing = [f.file, f.line === undefined ? '' : `line ${f.line}`].filter((part) => part && !f.message.includes(part));
  return missing.length > 0 ? ` (${missing.join(', ')})` : '';
}

export function consoleText(findings: Finding[]): string {
  const errors = findings.filter((f) => f.severity === 'error');
  const warnings = findings.filter((f) => f.severity === 'warning');
  const lines = errors.map((f) => `✗ ${f.check}  ${oneLine(f.message)}${place(f)}`);
  if (errors.length === 0) lines.push(`✓ ${ALL_FINE}`);
  if (warnings.length > 0) {
    lines.push('', "For Sagi. These don't fail the check:");
    lines.push(...warnings.map((f) => `! ${oneLine(f.message)}${place(f)}`));
  }
  return lines.join('\n');
}

export function summaryPage(findings: Finding[]): string {
  const errors = findings.filter((f) => f.severity === 'error');
  const warnings = findings.filter((f) => f.severity === 'warning');
  const item = (f: Finding): string => `${escapeMarkdown(oneLine(f.message))}${escapeMarkdown(place(f))}`;
  const parts = errors.length === 0 ? [ALL_FINE] : ['### What needs a change', '', ...errors.map((f) => `- **${f.check}** ${item(f)}`)];
  if (warnings.length > 0) {
    parts.push('', '### For Sagi', '', "These don't fail the check.", '', ...warnings.map((f) => `- ${item(f)}`));
  }
  return `${parts.join('\n')}\n`;
}

/** Shows the findings: in GitHub Actions on the lines of the PR and on the summary page, and elsewhere as text. */
export function report(findings: Finding[], env: NodeJS.ProcessEnv = process.env, print: (s: string) => void = console.log): void {
  if (env['GITHUB_STEP_SUMMARY']) appendFileSync(env['GITHUB_STEP_SUMMARY'], summaryPage(findings));
  if (env['GITHUB_ACTIONS'] !== 'true') return print(consoleText(findings));
  // GitHub also writes every annotation into the log, so the text would only repeat them.
  for (const f of findings) print(annotation(f));
  const errors = findings.filter((f) => f.severity === 'error').length;
  print(errors === 0 ? `✓ ${ALL_FINE}` : `✗ ${errors === 1 ? '1 thing needs' : `${errors} things need`} a change. The summary page of this check has the full list.`);
}
