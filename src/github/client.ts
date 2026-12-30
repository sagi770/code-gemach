import { execFileSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { LIMITS } from '../constants.js';

/** GitHub didn't answer after several tries, or answered something that we didn't expect. It says nothing about the entry. */
export class GitHubUnavailable extends Error {
  constructor(readonly what: string, readonly reason = 'no answer') {
    super(`GitHub didn't answer while we were checking ${what}. Nothing here says that your entry is wrong. Run the check again in a while. In a PR, closing and reopening it does that.`);
    this.name = 'GitHubUnavailable';
  }
}

/** `what` is always a few words for a person: what we were checking when it failed. */
export interface GitHub {
  graphql<T>(query: string, variables: Record<string, unknown>, what: string): Promise<T>;
  /** Null when it doesn't exist. */
  get<T>(path: string, what: string): Promise<T | null>;
  /** The text of a file. Null when it doesn't exist or isn't a file. */
  raw(path: string, what: string): Promise<string | null>;
  /** Writes. Never tried twice, so that nothing is posted twice. */
  send<T>(method: 'POST' | 'PATCH', path: string, body: unknown, what: string): Promise<T>;
}

/** Asks about a long list a few at a time, so that GitHub never gets many questions at once. */
export async function aFewAtATime<T, R>(items: T[], ask: (item: T) => Promise<R>): Promise<R[]> {
  const answers: R[] = [];
  for (let i = 0; i < items.length; i += LIMITS.askedAtOnce) answers.push(...(await Promise.all(items.slice(i, i + LIMITS.askedAtOnce).map(ask))));
  return answers;
}

export interface GitHubOptions {
  token: string;
  fetch?: (url: string, init: RequestInit) => Promise<Response>;
  wait?: (ms: number) => Promise<unknown>;
}

const API = 'https://api.github.com/';
const JSON_TYPE = 'application/vnd.github+json';
const RAW_TYPE = 'application/vnd.github.raw+json';
const PAUSES = [1000, 4000];
const LONGEST_PAUSE = 60_000;

type Attempt<T> = { done: T } | { again: number | null };

export function createGitHub({ token, fetch = globalThis.fetch, wait = sleep }: GitHubOptions): GitHub {
  async function call(url: string, init: RequestInit, accept: string): Promise<Response | null> {
    // An address with `..` in it is another address. No check may ask about something else than it says.
    const path = url.slice(API.length - 1);
    if (new URL(url).pathname !== path.split('?')[0]) throw new Error(`The address ${path} leads somewhere else.`);
    try {
      return await fetch(url, {
        ...init,
        headers: {
          accept,
          authorization: `Bearer ${token}`,
          'user-agent': 'code-gemach',
          'x-github-api-version': '2022-11-28',
          ...(init.body ? { 'content-type': 'application/json' } : {}),
        },
      });
    } catch {
      return null; // The error is dropped on purpose: it may quote the request.
    }
  }

  async function tryThreeTimes<T>(what: string, attempt: () => Promise<Attempt<T>>): Promise<T> {
    for (let i = 0; i < LIMITS.tries; i++) {
      const result = await attempt();
      if ('done' in result) return result.done;
      if (i < LIMITS.tries - 1) await wait(Math.min(result.again ?? PAUSES[i] ?? LONGEST_PAUSE, LONGEST_PAUSE));
    }
    throw new GitHubUnavailable(what);
  }

  /** What to do with an answer that has no content for us: try again, or fail for good. */
  function again(response: Response | null, what: string): { again: number | null } {
    if (response?.status === 401) throw new Error('GitHub refused the sign-in. Run `gh auth login` and try again.');
    const seconds = Number(response?.headers.get('retry-after'));
    if (response && response.status >= 400 && response.status < 500 && response.status !== 403 && response.status !== 429) {
      throw new GitHubUnavailable(what, `status ${response.status}`);
    }
    return { again: seconds > 0 ? seconds * 1000 : null };
  }
  const isMissing = (response: Response | null): boolean => [404, 410, 451].includes(response?.status ?? 0);

  return {
    graphql: <T>(query: string, variables: Record<string, unknown>, what: string) =>
      tryThreeTimes<T>(what, async () => {
        const response = await call(`${API}graphql`, { method: 'POST', body: JSON.stringify({ query, variables }) }, JSON_TYPE);
        if (!response?.ok) return again(response, what);
        const body = (await response.json().catch(() => null)) as { data?: T | null; errors?: { type?: string; message?: string }[] } | null;
        const problems = (body?.errors ?? []).filter((e) => e.type !== 'NOT_FOUND');
        if (!body?.data || problems.length > 0) return { again: null };
        return { done: body.data };
      }),

    get: <T>(path: string, what: string) =>
      tryThreeTimes<T | null>(what, async () => {
        const response = await call(API + path, {}, JSON_TYPE);
        if (isMissing(response)) return { done: null };
        if (!response?.ok) return again(response, what);
        const body = (await response.json().catch(() => undefined)) as T | undefined;
        return body === undefined ? { again: null } : { done: body };
      }),

    raw: (path: string, what: string) =>
      tryThreeTimes<string | null>(what, async () => {
        const response = await call(API + path, {}, RAW_TYPE);
        if (isMissing(response)) return { done: null };
        if (!response?.ok) return again(response, what);
        // For a folder GitHub answers with a list, in another content type.
        if (!response.headers.get('content-type')?.includes('raw')) return { done: null };
        const text = await response.text().catch(() => null);
        return text === null ? { again: null } : { done: text };
      }),

    send: async <T>(method: string, path: string, body: unknown, what: string) => {
      const response = await call(API + path, { method, body: JSON.stringify(body) }, JSON_TYPE);
      if (!response?.ok) throw new Error(`GitHub answered ${response?.status ?? 'nothing'} while ${what}.`);
      return (await response.json()) as T;
    },
  };
}

/** The token that Actions gives a job or, at home, the sign-in of GitHub's `gh` tool. */
export function findToken(env: NodeJS.ProcessEnv = process.env): string {
  const token = env['GITHUB_TOKEN'] || env['GH_TOKEN'];
  if (token) return token;
  try {
    return execFileSync('gh', ['auth', 'token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    throw new Error("This check asks GitHub, so it needs GitHub's `gh` tool (https://cli.github.com) and a sign-in: run `gh auth login`.");
  }
}
