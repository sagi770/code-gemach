import type { LoadedProject } from '../entries/types.js';
import { error, type Finding } from '../findings.js';
import { type IssueFacts, sameName } from '../github/facts.js';

/** D10, for one task of a project with `parent_issue`. What isn't there, nobody sees who comes to the parent, and the skill doesn't count it. */
export function checkUnderParent(project: LoadedProject, issue: IssueFacts, at: { file?: string; line?: number }): Finding[] {
  const parent = project.entry.parent_issue;
  if (!parent || sameName(issue.parent?.url, parent)) return [];
  return [error('D10', `This issue isn't a sub-issue of ${parent}, where the project keeps its tasks. Add it there.`, at)];
}

/** D10, for the whole project. Every open task says whether the issue above it is open, so GitHub isn't asked again. */
export function checkParentIsOpen(project: LoadedProject, issues: (IssueFacts | null | undefined)[]): Finding[] {
  const parent = project.entry.parent_issue;
  const isClosed = issues.some((issue) => issue?.isOpen && issue.parent && !issue.parent.isOpen && sameName(issue.parent.url, parent));
  return isClosed ? [error('D10', `${parent}, the issue above all its tasks, is closed.`, { file: project.path, line: project.line('parent_issue') })] : [];
}
