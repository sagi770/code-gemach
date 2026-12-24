import { DAY, HOUR, LIMITS } from './constants.js';
import { type CommentFacts, type IssueFacts, sameName } from './github/facts.js';

// The skill writes these lines (skills/code-gemach/references/claim.md). A line that quotes them starts with `>`.
const CLAIM = /^[ \t]*<!--\s*code-gemach:claim\s+until=(\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?Z)(\s+extended=1)?\s*-->\s*$/m;
const RELEASED = /^[ \t]*<!--\s*code-gemach:released\s*-->\s*$/m;
/** The end is written by the contributor's clock and checked against GitHub's. */
const SLACK = HOUR;

export interface Claim { login: string; url: string; createdAt: Date; until: Date }

function readClaim(comment: CommentFacts): Claim | null {
  const match = CLAIM.exec(comment.body);
  if (!match?.[1] || !comment.author) return null;
  const createdAt = new Date(comment.createdAt);
  const until = new Date(match[1]);
  const longest = (match[2] ? LIMITS.extendedClaimDays : LIMITS.claimDays) * DAY + SLACK;
  if (Number.isNaN(until.getTime()) || until.getTime() - createdAt.getTime() > longest) return null;
  return { login: comment.author.login, url: comment.url, createdAt, until };
}

/** When someone last said that they let go of the task. */
function releasedAt(issue: IssueFacts, login: string): Date | null {
  const times = issue.comments
    .filter((c) => sameName(c.author?.login, login) && RELEASED.test(c.body))
    .map((c) => new Date(c.editedAt ?? c.createdAt).getTime());
  return times.length === 0 ? null : new Date(Math.max(...times));
}

/** The claim that holds the issue now: the earliest one that hasn't ended. */
export function liveClaim(issue: IssueFacts, now: Date): Claim | null {
  const claims = issue.comments.flatMap((c) => readClaim(c) ?? []).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  return (
    claims.find((claim) => {
      const released = releasedAt(issue, claim.login);
      const openedPr = issue.pullRequests.some((pr) => sameName(pr.author, claim.login) && new Date(pr.createdAt) >= claim.createdAt);
      return claim.until > now && !openedPr && !(released && released > claim.createdAt);
    }) ?? null
  );
}

/** Whether someone ever claimed this issue the way our skill does. */
export const hasClaimed = (issue: IssueFacts, login: string | null): boolean =>
  issue.comments.some((c) => sameName(c.author?.login, login) && (CLAIM.test(c.body) || RELEASED.test(c.body)));

/** People the issue is assigned to, without those who let go of it since. Only a maintainer can remove an assignment. */
export const workingAssignees = (issue: IssueFacts): string[] =>
  issue.assignees.filter((login) => {
    const released = releasedAt(issue, login);
    const assigned = Object.entries(issue.assignedAt).find(([name]) => sameName(name, login))?.[1];
    return !(released && (!assigned || released > new Date(assigned)));
  });
