export const LIST_OWNER = 'sagi770';
export const LIST_REPO = `${LIST_OWNER}/code-gemach`;
export const LIST_URL = `https://github.com/${LIST_REPO}`;
export const FORM_URL = `${LIST_URL}/issues/new?template=add-my-project.yml`;

/** Where entries live, relative to the root of the repository. */
export const PROJECTS = 'projects';

export const LIMITS = {
  tasksPerPr: 5,
  tasksPerProject: 5,
  /** With `parent_issue`. GitHub doesn't put more under one issue. */
  tasksUnderParent: 100,
  maxActiveDefault: 2,
  maxActiveMost: 5,
  realTextCharacters: 600,
  entryFileBytes: 20_000,
  claimDays: 5,
  extendedClaimDays: 10,
  silentDays: 30,
  tries: 3,
  /** How many tasks of a long list GitHub is asked about at once. */
  askedAtOnce: 5,
} as const;

export const HOUR = 60 * 60 * 1000;
export const DAY = 24 * HOUR;
