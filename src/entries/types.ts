export type Section = 'torah' | 'other';
export interface Bilingual { en: string; he: string }

export interface ProjectEntry {
  /** owner/name, spelled as on GitHub. */
  repo: string;
  section: Section;
  what: Bilingual;
  consent: { url: string; quote: string; only_label?: string };
  claim: 'comment' | 'assign-first' | 'command';
  claim_command?: string;
  for: 'anyone' | 'developers';
  max_active: number;
  /** The full link to an issue of this project that has all its tasks under it. The README shows them as one item. */
  parent_issue?: string;
  ai: { disclosure: 'pr' | 'pr-and-commits' | 'nowhere'; commit_trailer?: string; pr_text_by: 'either' | 'contributor' };
  license_note?: Bilingual;
  notes?: string;
}

export interface TaskEntry {
  /** The full link to the issue. */
  issue: string;
  /** Taken from the link. */
  repo: string;
  number: number;
  kind: 'bug' | 'feature';
  title: Bilingual;
  summary: Bilingual;
  expected_quote: string;
  size: 'small' | 'medium' | 'large';
  touches: 'none' | 'calendar' | 'lesson';
  calendar?: { opinion: string; source: string; test: string };
  lesson?: { permission: string; check: string; approver: string };
  needs: string[];
  unrelated_prs: number[];
}

/** An entry together with where it was read from. */
export interface Loaded<T> {
  /** The path in the repository, such as projects/owner/name/project.yml. */
  path: string;
  entry: T;
  /** The line of a field, such as `consent.quote`. Falls back to the field above it. */
  line(field: string): number;
}

export type LoadedProject = Loaded<ProjectEntry>;
export type LoadedTask = Loaded<TaskEntry>;

export const taskKey = (t: { repo: string; number: number }): string => `${t.repo}#${t.number}`;
