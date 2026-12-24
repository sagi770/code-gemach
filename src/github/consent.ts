import { LIST_REPO } from '../constants.js';
import type { GitHub } from './client.js';
import { fetchMergers, isMaintainer, type RepoFacts, sameName } from './facts.js';

/** The parts of the "Add my project" form that the checks read. tests/form.test.ts keeps them equal to the form itself. */
export const FORM = {
  link: 'Link to the project',
  consent: 'I maintain this project and agree to PRs written with AI tools, under the conditions below',
} as const;

export type ConsentPlace =
  | { kind: 'file'; repo: string; path: string }
  | { kind: 'issue'; number: number }
  | { kind: 'comment' | 'review-comment' | 'review'; number: number; id: number }
  | { kind: 'discussion'; number: number; id?: number }
  | { kind: 'form'; number: number };

interface Author { login: string; association: string }

export type ConsentFacts =
  /** The link leads to a place that can't hold a consent. */
  | { place: 'wrong' }
  /** The place is right, but nothing is there. */
  | { place: 'missing' }
  | { place: 'file'; text: string }
  /** `mergesThere`: GitHub doesn't show the author as a maintainer, and they did merge PRs in the project. */
  | { place: 'comment'; text: string; author: Author; mergesThere: boolean }
  | { place: 'form'; text: string; author: Author; isTicked: boolean; isForThisProject: boolean };

/** Reads a link to one of the places of section 10, group C. Null for any other link. */
export function parseConsentUrl(link: string, repo: string, defaultBranch: string | null): ConsentPlace | null {
  let url: URL;
  let parts: string[];
  try {
    url = new URL(link);
    parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.hostname !== 'github.com') return null;
  // A written-out `..` or slash, such as %2F, would lead the API to a file of another repository.
  if (parts.some((part) => part === '.' || part === '..' || /[/\\]/.test(part))) return null;
  const [owner, name, section, number, ...rest] = parts;
  const where = `${owner}/${name}`;
  const n = /^[1-9]\d*$/.test(number ?? '') ? Number(number) : null;

  if (sameName(where, LIST_REPO)) return section === 'issues' && n && rest.length === 0 && !url.hash ? { kind: 'form', number: n } : null;

  if (section === 'blob') {
    const own = sameName(where, repo);
    if (!own && !sameName(where, `${repo.split('/')[0]}/.github`)) return null;
    const file = parts.slice(3).join('/');
    // A permanent link names a version. The checks look for the sentence in the file as it is today.
    const branch = /^[\da-f]{40}\//.test(file) ? file.slice(0, 40) : own ? defaultBranch : number;
    if (!branch || !file.startsWith(`${branch}/`) || file.length <= branch.length + 1) return null;
    return { kind: 'file', repo: own ? repo : `${repo.split('/')[0]}/.github`, path: file.slice(branch.length + 1) };
  }

  if (!sameName(where, repo) || !n) return null;
  const id = (pattern: RegExp): number | null => Number(pattern.exec(url.hash)?.[1]) || null;
  if (section === 'discussions') {
    const comment = id(/^#discussioncomment-(\d+)$/);
    return { kind: 'discussion', number: n, ...(comment ? { id: comment } : {}) };
  }
  if (section !== 'issues' && section !== 'pull') return null;
  const comment = id(/^#issuecomment-(\d+)$/);
  if (comment) return { kind: 'comment', number: n, id: comment };
  const reviewComment = id(/^#(?:discussion_)?r(\d+)$/);
  if (reviewComment) return { kind: 'review-comment', number: n, id: reviewComment };
  const review = id(/^#pullrequestreview-(\d+)$/);
  if (review) return { kind: 'review', number: n, id: review };
  return { kind: 'issue', number: n };
}

interface RawWords { user: { login: string } | null; author_association: string; body: string | null; issue_url?: string; pull_request_url?: string }

export async function fetchConsent(gh: GitHub, link: string, facts: RepoFacts, repo = facts.name): Promise<ConsentFacts> {
  const place = parseConsentUrl(link, repo, facts.defaultBranch);
  if (!place) return { place: 'wrong' };
  const what = `the consent of ${repo}`;

  if (place.kind === 'file') {
    const path = place.path.split('/').map(encodeURIComponent).join('/');
    const text = await gh.raw(`repos/${place.repo}/contents/${path}`, what);
    return text === null ? { place: 'missing' } : { place: 'file', text };
  }
  if (place.kind === 'form') {
    const form = await gh.get<RawWords & { pull_request?: unknown }>(`repos/${LIST_REPO}/issues/${place.number}`, what);
    if (!form?.user || form.pull_request) return { place: 'missing' };
    return { place: 'form', text: form.body ?? '', author: { login: form.user.login, association: form.author_association }, ...readForm(form.body ?? '', repo) };
  }

  const words = place.kind === 'discussion' ? await discussionWords(gh, repo, place, what) : await issueWords(gh, repo, place, what);
  if (!words) return { place: 'missing' };
  const { text, ...author } = words;
  const mergers = isMaintainer(author.association) ? [] : await fetchMergers(gh, repo);
  return { place: 'comment', text, author, mergesThere: mergers.some((login) => sameName(login, author.login)) };
}

type Words = Author & { text: string };

async function issueWords(gh: GitHub, repo: string, place: Exclude<ConsentPlace, { kind: 'file' | 'form' | 'discussion' }>, what: string): Promise<Words | null> {
  const path = {
    issue: `issues/${place.number}`,
    comment: `issues/comments/${'id' in place ? place.id : 0}`,
    'review-comment': `pulls/comments/${'id' in place ? place.id : 0}`,
    review: `pulls/${place.number}/reviews/${'id' in place ? place.id : 0}`,
  }[place.kind];
  const words = await gh.get<RawWords>(`repos/${repo}/${path}`, what);
  if (!words?.user) return null;
  // A link that names one issue and a comment from another shows a visitor no comment at all.
  const parent = place.kind === 'comment' ? words.issue_url : place.kind === 'review-comment' ? words.pull_request_url : undefined;
  if (parent !== undefined && !parent.endsWith(`/${place.number}`)) return null;
  return { text: words.body ?? '', login: words.user.login, association: words.author_association };
}

const DISCUSSION = `query Discussion($owner: String!, $name: String!, $number: Int!, $after: String) {
  repository(owner: $owner, name: $name) { discussion(number: $number) {
    body authorAssociation author { login }
    comments(first: 50, after: $after) { pageInfo { hasNextPage endCursor }
      nodes { databaseId body authorAssociation author { login } replies(first: 50) { nodes { databaseId body authorAssociation author { login } } } } }
  } }
}`;
interface RawDiscussionWords { databaseId?: number; body: string; authorAssociation: string; author: { login: string } | null; replies?: { nodes: RawDiscussionWords[] } }
interface RawDiscussion extends RawDiscussionWords { comments: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: RawDiscussionWords[] } }

async function discussionWords(gh: GitHub, repo: string, place: { number: number; id?: number }, what: string): Promise<Words | null> {
  const [owner = '', name = ''] = repo.split('/');
  const words = (w: RawDiscussionWords): Words | null => (w.author ? { text: w.body, login: w.author.login, association: w.authorAssociation } : null);
  let after: string | null = null;
  for (let page = 0; page < 10; page++) {
    const data: { repository: { discussion: RawDiscussion | null } | null } = await gh.graphql(DISCUSSION, { owner, name, number: place.number, after }, what);
    const discussion = data.repository?.discussion;
    if (!discussion) return null;
    if (place.id === undefined) return words(discussion);
    const found = discussion.comments.nodes.flatMap((c) => [c, ...(c.replies?.nodes ?? [])]).find((c) => c.databaseId === place.id);
    if (found) return words(found);
    if (!discussion.comments.pageInfo.hasNextPage) return null;
    after = discussion.comments.pageInfo.endCursor;
  }
  return null;
}

/** GitHub turns every answer in a form into a heading and the text under it. */
function readForm(body: string, repo: string): { isTicked: boolean; isForThisProject: boolean } {
  const lines = body.replaceAll('\r', '').split('\n');
  const heading = lines.findIndex((line) => line.startsWith(`### ${FORM.link}`));
  const answer = heading < 0 ? '' : (lines.slice(heading + 1).find((line) => line.trim() !== '') ?? '').trim();
  const named = /^(?:https:\/\/github\.com\/)?([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/.exec(answer)?.[1];
  return {
    isTicked: lines.some((line) => /^\s*[-*] \[[xX]\] /.test(line) && line.includes(FORM.consent)),
    isForThisProject: sameName(named, repo),
  };
}
