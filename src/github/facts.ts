import { readFileSync } from 'node:fs';
import { readLicense } from '../text/mit.js';
import type { GitHub } from './client.js';

// The contributor's skill sends the same two queries, so each of them exists only once.
const query = (name: string): string =>
  readFileSync(new URL(`../../skills/code-gemach/references/${name}.graphql`, import.meta.url), 'utf8');
const TASK = query('task');
const PULL_REQUEST = query('pull-request');

export interface Person { login: string; isBot: boolean }

export interface RepoFacts {
  /** GitHub's permanent number. It stays when a repository is renamed. */
  id: number;
  /** owner/name as GitHub spells it today. */
  name: string;
  isPrivate: boolean;
  isArchived: boolean;
  isDisabled: boolean;
  hasIssues: boolean;
  hasPullRequests: boolean;
  pullRequestPolicy: string | null;
  pushedAt: string | null;
  language: string | null;
  defaultBranch: string | null;
  owner: { login: string; isOrganization: boolean };
}

export interface CommentFacts {
  id: number;
  url: string;
  createdAt: string;
  editedAt: string | null;
  /** Null when the account was deleted. */
  author: Person | null;
  association: string;
  body: string;
}

export interface PullRequestFacts {
  number: number;
  url: string;
  state: 'OPEN' | 'CLOSED' | 'MERGED';
  author: string | null;
  createdAt: string;
  closedAt: string | null;
  body: string;
  relation: 'links to' | 'mentions';
}

export interface IssueFacts {
  url: string;
  isOpen: boolean;
  stateReason: string | null;
  locked: boolean;
  title: string;
  body: string;
  createdAt: string;
  closedAt: string | null;
  author: Person | null;
  association: string;
  assignees: string[];
  /** When each person was assigned last. */
  assignedAt: Record<string, string>;
  labels: string[];
  /** PRs of the same project, found in both of the places that GitHub keeps them. */
  pullRequests: PullRequestFacts[];
  /** Oldest first. */
  comments: CommentFacts[];
  /** The issue that this one is a sub-issue of. */
  parent: { url: string; isOpen: boolean } | null;
}

export interface TaskFacts {
  repo: RepoFacts | null;
  issue: IssueFacts | null;
  isPullRequest: boolean;
  /** Where the issue is now, when it was moved to another repository. */
  movedTo?: string;
}

/** GitHub's words for people who can decide something in a project. */
export const isMaintainer = (association: string): boolean => ['OWNER', 'MEMBER', 'COLLABORATOR'].includes(association);
export const sameName = (a: string | null | undefined, b: string | null | undefined): boolean =>
  a !== null && a !== undefined && a.toLowerCase() === b?.toLowerCase();

// The shape of GitHub's answers, as far as we use them.
interface RawPerson { __typename?: string; login?: string }
interface RawPullRequest {
  __typename?: string; number: number; url: string; state: PullRequestFacts['state']; createdAt: string; closedAt: string | null;
  body: string | null; author: RawPerson | null; repository: { nameWithOwner: string };
}
interface RawComment {
  databaseId: number; url: string; createdAt: string; lastEditedAt: string | null; author: RawPerson | null; authorAssociation: string; body: string | null;
}
interface RawComments { totalCount: number; pageInfo: { hasPreviousPage: boolean; startCursor: string | null }; nodes: RawComment[] }
interface RawTimelineItem { __typename: string; createdAt?: string; assignee?: RawPerson | null; willCloseTarget?: boolean; source?: RawPullRequest | { __typename: string } }
interface RawIssue {
  url: string; state: string; stateReason: string | null; locked: boolean; title: string; body: string | null; createdAt: string; closedAt: string | null;
  author: RawPerson | null; authorAssociation: string; assignees: { nodes: RawPerson[] }; labels: { nodes: { name: string }[] };
  closedByPullRequestsReferences: { nodes: RawPullRequest[] }; timelineItems: { nodes: RawTimelineItem[] }; comments: RawComments;
  parent?: { url: string; state: string } | null;
}
interface RawRepository {
  databaseId: number; nameWithOwner: string; isPrivate: boolean; isArchived: boolean; isDisabled: boolean; hasIssuesEnabled: boolean; pushedAt: string | null;
  hasPullRequestsEnabled: boolean; pullRequestCreationPolicy: string | null; primaryLanguage: { name: string } | null; defaultBranchRef: { name: string } | null;
  owner: { __typename: string; login: string }; issueOrPullRequest: { __typename: string } | null; issue: RawIssue | null;
}

const person = (p: RawPerson | null | undefined): Person | null => (p?.login ? { login: p.login, isBot: p.__typename === 'Bot' } : null);

function pullRequests(issue: RawIssue, repo: string): PullRequestFacts[] {
  const found = new Map<number, PullRequestFacts>();
  const add = (pr: RawPullRequest, relation: PullRequestFacts['relation']): void => {
    if (!sameName(pr.repository.nameWithOwner, repo) || found.get(pr.number)?.relation === 'links to') return;
    found.set(pr.number, {
      number: pr.number, url: pr.url, state: pr.state, author: pr.author?.login ?? null, createdAt: pr.createdAt, closedAt: pr.closedAt, body: pr.body ?? '', relation,
    });
  };
  for (const pr of issue.closedByPullRequestsReferences.nodes) add(pr, 'links to');
  for (const item of issue.timelineItems.nodes) {
    if (item.source?.__typename === 'PullRequest') add(item.source as RawPullRequest, item.willCloseTarget ? 'links to' : 'mentions');
  }
  return [...found.values()].sort((a, b) => a.number - b.number);
}

function assignments(issue: RawIssue): Record<string, string> {
  const last: Record<string, string> = {};
  for (const item of issue.timelineItems.nodes) {
    if (item.__typename === 'AssignedEvent' && item.assignee?.login && item.createdAt) last[item.assignee.login] = item.createdAt;
  }
  return last;
}

const OLDER_COMMENTS = `query OlderComments($owner: String!, $name: String!, $number: Int!, $before: String!) {
  repository(owner: $owner, name: $name) { issue(number: $number) { comments(last: 100, before: $before) {
    totalCount pageInfo { hasPreviousPage startCursor }
    nodes { databaseId url createdAt lastEditedAt author { __typename login } authorAssociation body }
  } } }
}`;
/** 1,000 comments. An issue with more of them is not a task for this list. */
const MOST_PAGES = 10;

const MERGED = `query Merged($owner: String!, $name: String!) {
  repository(owner: $owner, name: $name) { pullRequests(last: 100, states: [MERGED]) { nodes { mergedBy { login } } } }
}`;

/** The people who merged one of the last PRs. Only someone who may change a project can merge there. */
export async function fetchMergers(gh: GitHub, repo: string): Promise<string[]> {
  const [owner = '', name = ''] = repo.split('/');
  interface Raw { repository: { pullRequests: { nodes: { mergedBy: RawPerson | null }[] } } | null }
  const data = await gh.graphql<Raw>(MERGED, { owner, name }, `the merged PRs of ${repo}`);
  return [...new Set((data.repository?.pullRequests.nodes ?? []).flatMap((pr) => pr.mergedBy?.login ?? []))];
}

interface Written { author: RawPerson | null; authorAssociation: string }
/**
 * GitHub shows members who keep their membership private like anyone else, as contributors or as nobody.
 * In several big projects these are the people who merge. So whoever merges counts as a member.
 */
async function withHiddenMembers(gh: GitHub, repo: string, written: Written[]): Promise<(w: Written) => string> {
  const isUnclear = (w: Written): boolean => !!w.author?.login && w.author.__typename !== 'Bot' && !isMaintainer(w.authorAssociation);
  const mergers = written.some(isUnclear) ? await fetchMergers(gh, repo) : [];
  return (w) => (isUnclear(w) && mergers.some((login) => sameName(login, w.author?.login)) ? 'MEMBER' : w.authorAssociation);
}

export async function fetchTask(gh: GitHub, repo: string, number: number): Promise<TaskFacts> {
  const [owner = '', name = ''] = repo.split('/');
  const what = `${repo}, issue ${number}`;
  const { repository: r } = await gh.graphql<{ repository: RawRepository | null }>(TASK, { owner, name, number }, what);
  if (!r) return { repo: null, issue: null, isPullRequest: false };
  const facts: RepoFacts = {
    id: r.databaseId, name: r.nameWithOwner, isPrivate: r.isPrivate, isArchived: r.isArchived, isDisabled: r.isDisabled, hasIssues: r.hasIssuesEnabled,
    hasPullRequests: r.hasPullRequestsEnabled, pullRequestPolicy: r.pullRequestCreationPolicy, pushedAt: r.pushedAt, language: r.primaryLanguage?.name ?? null,
    defaultBranch: r.defaultBranchRef?.name ?? null, owner: { login: r.owner.login, isOrganization: r.owner.__typename === 'Organization' },
  };
  const i = r.issue;
  if (r.issueOrPullRequest?.__typename === 'PullRequest') return { repo: facts, issue: null, isPullRequest: true };
  if (!i) {
    // For an issue that was moved, a query says that it isn't there. The other API follows it.
    const moved = await gh.get<{ html_url: string }>(`repos/${facts.name}/issues/${number}`, what);
    return { repo: facts, issue: null, isPullRequest: false, ...(moved ? { movedTo: moved.html_url } : {}) };
  }

  let page = i.comments;
  const all = [...page.nodes];
  for (let n = 1; page.pageInfo.hasPreviousPage && page.pageInfo.startCursor && n < MOST_PAGES; n++) {
    const older = await gh.graphql<{ repository: { issue: { comments: RawComments } | null } | null }>(
      OLDER_COMMENTS, { owner, name, number, before: page.pageInfo.startCursor }, what,
    );
    if (!older.repository?.issue) break;
    page = older.repository.issue.comments;
    all.unshift(...page.nodes);
  }
  // On a personal account everyone who may write there is shown.
  const association = facts.owner.isOrganization ? await withHiddenMembers(gh, facts.name, [i, ...all]) : (w: Written) => w.authorAssociation;
  return {
    repo: facts,
    isPullRequest: false,
    issue: {
      url: i.url, isOpen: i.state === 'OPEN', stateReason: i.stateReason, locked: i.locked, title: i.title, body: i.body ?? '', createdAt: i.createdAt, closedAt: i.closedAt,
      author: person(i.author), association: association(i), assignees: i.assignees.nodes.flatMap((a) => a.login ?? []), assignedAt: assignments(i),
      labels: i.labels.nodes.map((l) => l.name), pullRequests: pullRequests(i, r.nameWithOwner),
      parent: i.parent ? { url: i.parent.url, isOpen: i.parent.state === 'OPEN' } : null,
      comments: all.map((c) => ({
        id: c.databaseId, url: c.url, createdAt: c.createdAt, editedAt: c.lastEditedAt, author: person(c.author), association: association(c), body: c.body ?? '',
      })),
    },
  };
}

export interface LastWords { lastByContributor: string; lastByMaintainer: string | null }

/** When the person who opened a PR, and when its maintainers, last did something in it. Bots and passers-by don't count. */
export async function fetchPullRequest(gh: GitHub, repo: string, number: number): Promise<LastWords | null> {
  const [owner = '', name = ''] = repo.split('/');
  interface Word extends Written { createdAt?: string; submittedAt?: string | null }
  interface Raw {
    createdAt: string; author: RawPerson | null; commits: { nodes: { commit: { committedDate: string } }[] }; comments: { nodes: Word[] }; reviews: { nodes: Word[] };
  }
  const data = await gh.graphql<{ repository: { pullRequest: Raw | null } | null }>(PULL_REQUEST, { owner, name, number }, `${repo}, PR ${number}`);
  const pr = data.repository?.pullRequest;
  if (!pr) return null;
  const all = [...pr.comments.nodes, ...pr.reviews.nodes].filter((w) => w.author?.__typename !== 'Bot');
  const isOwn = (w: Word): boolean => sameName(w.author?.login, pr.author?.login);
  const association = await withHiddenMembers(gh, repo, all.filter((w) => !isOwn(w)));
  const times = (words: Word[]): string[] => words.flatMap((w) => w.createdAt ?? w.submittedAt ?? []);
  const latest = (all: string[]): string | null => all.sort().at(-1) ?? null;
  return {
    lastByContributor: latest([pr.createdAt, ...pr.commits.nodes.map((c) => c.commit.committedDate), ...times(all.filter(isOwn))]) ?? pr.createdAt,
    lastByMaintainer: latest(times(all.filter((w) => !isOwn(w) && isMaintainer(association(w))))),
  };
}

export interface LicenseFile {
  text: string;
  /** The first line of the main license, when the MIT text was found in a second file beside it. */
  other: string | null;
}

const ROOT_FILES = `query RootFiles($owner: String!, $name: String!) {
  repository(owner: $owner, name: $name) { object(expression: "HEAD:") { ... on Tree { entries { name type } } } }
}`;
const MIT_FILE = /^(licen[cs]e[-_.]mit|mit[-_.]licen[cs]e)(\.(md|txt))?$/i;

/** The license file, or null when there is none. Some projects offer two licenses in two files, and GitHub shows only one of them. */
export async function fetchLicense(gh: GitHub, repo: string): Promise<LicenseFile | null> {
  const what = `the license of ${repo}`;
  const file = await gh.get<{ content?: string }>(`repos/${repo}/license`, what);
  const text = file?.content === undefined ? null : Buffer.from(file.content, 'base64').toString('utf8');
  if (text !== null && readLicense(text).isMit) return { text, other: null };

  const [owner, name] = repo.split('/');
  interface Raw { repository: { object: { entries?: { name: string; type: string }[] } | null } | null }
  const data = await gh.graphql<Raw>(ROOT_FILES, { owner, name }, what);
  const beside = data.repository?.object?.entries?.find((e) => e.type === 'blob' && MIT_FILE.test(e.name));
  const mit = beside ? await gh.raw(`repos/${repo}/contents/${encodeURIComponent(beside.name)}`, what) : null;
  if (mit !== null) return { text: mit, other: text === null ? null : readLicense(text).firstLine };
  return text === null ? null : { text, other: null };
}
