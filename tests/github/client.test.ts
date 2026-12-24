import { createGitHub, GitHubUnavailable } from '../../src/github/client.js';

type Reply = { status?: number; body?: unknown; type?: string; headers?: Record<string, string> } | Error;

function fake(...replies: Reply[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const waits: number[] = [];
  const gh = createGitHub({
    token: 'test-token',
    wait: async (ms) => void waits.push(ms),
    fetch: async (url, init) => {
      calls.push({ url: String(url), init: init ?? {} });
      const reply = replies[Math.min(calls.length, replies.length) - 1];
      if (!reply || reply instanceof Error) throw reply ?? new Error('no reply');
      const text = typeof reply.body === 'string' ? reply.body : JSON.stringify(reply.body ?? {});
      return new Response(reply.status === 204 ? null : text, {
        status: reply.status ?? 200,
        headers: { 'content-type': reply.type ?? 'application/json; charset=utf-8', ...reply.headers },
      });
    },
  });
  return { gh, calls, waits };
}

it('returns the data of a query', async () => {
  const { gh, calls } = fake({ body: { data: { a: 1 } } });
  expect(await gh.graphql('query', { n: 1 }, 'x')).toEqual({ a: 1 });
  expect(calls[0]?.url).toBe('https://api.github.com/graphql');
  expect(JSON.parse(String(calls[0]?.init.body))).toEqual({ query: 'query', variables: { n: 1 } });
});

it('"not found" is an answer, not a failure', async () => {
  const { gh, calls } = fake({ body: { data: { repository: null }, errors: [{ type: 'NOT_FOUND', message: 'x' }] } });
  expect(await gh.graphql('q', {}, 'x')).toEqual({ repository: null });
  expect(calls).toHaveLength(1);
  expect(await fake({ status: 404 }).gh.get('repos/a/b', 'x')).toBeNull();
  expect(await fake({ status: 404 }).gh.raw('repos/a/b/contents/x', 'x')).toBeNull();
});

it('tries again, and the third answer counts', async () => {
  const { gh, calls, waits } = fake({ status: 502 }, new Error('socket hang up'), { body: { data: { ok: true } } });
  expect(await gh.graphql('q', {}, 'x')).toEqual({ ok: true });
  expect(calls).toHaveLength(3);
  expect(waits).toHaveLength(2);
});

it.each<[string, Reply]>([
  ['server errors', { status: 503 }],
  ['network errors', new Error('ENOTFOUND')],
  ['a query that timed out', { body: { data: null, errors: [{ message: 'Something went wrong while executing your query.' }] } }],
  ['a query that was refused', { body: { data: { repository: null }, errors: [{ type: 'FORBIDDEN', message: 'SAML' }] } }],
  ['limits', { status: 403, headers: { 'x-ratelimit-remaining': '0' }, body: { message: 'API rate limit exceeded' } }],
  ['too many requests', { status: 429 }],
])('gives up after three tries: %s', async (_name, reply) => {
  const { gh, calls } = fake(reply);
  const failure = await gh.graphql('q', {}, 'issue 7 in a/b').catch((e: unknown) => e);
  expect(failure).toBeInstanceOf(GitHubUnavailable);
  expect((failure as GitHubUnavailable).what).toBe('issue 7 in a/b');
  expect((failure as GitHubUnavailable).message).toBe(
    "GitHub didn't answer while we were checking issue 7 in a/b. Nothing here says that your entry is wrong. Run the check again in a while. In a PR, closing and reopening it does that.",
  );
  expect(calls).toHaveLength(3);
});

it('waits as long as GitHub asks, but not for ever', async () => {
  const { gh, waits } = fake({ status: 429, headers: { 'retry-after': '7' } }, { status: 429, headers: { 'retry-after': '9999' } }, { body: { data: {} } });
  await gh.graphql('q', {}, 'x');
  expect(waits).toEqual([7000, 60_000]);
});

it('a sign-in that is refused is not an outage', async () => {
  await expect(fake({ status: 401 }).gh.get('x', 'x')).rejects.toThrow(/sign-in/);
});

it('reads a file, and a folder is not a file', async () => {
  const { gh, calls } = fake({ body: '# Hello', type: 'application/vnd.github.raw+json; charset=utf-8' });
  expect(await gh.raw('repos/a/b/contents/x.md', 'x')).toBe('# Hello');
  expect(new Headers(calls[0]?.init.headers).get('accept')).toBe('application/vnd.github.raw+json');
  expect(await fake({ body: [{ name: 'x' }] }).gh.raw('repos/a/b/contents/docs', 'x')).toBeNull();
});

it('never puts the token into an error', async () => {
  const failure = await fake(new Error('bad test-token')).gh.get('x', 'y').catch((e: unknown) => e);
  expect(String(failure)).not.toContain('test-token');
});

it.each(['repos/a/b/contents/../../../c/d/contents/x.md', 'repos/a/../license', 'repos/a/b/contents/./x.md'])('never leaves the path that it was given: %s', async (path) => {
  const { gh, calls } = fake({ body: {} });
  await expect(gh.raw(path, 'x')).rejects.toThrow(/leads somewhere else/);
  await expect(gh.get(path, 'x')).rejects.toThrow(/leads somewhere else/);
  expect(calls).toEqual([]);
});

it('a connection that breaks in the middle of a file is tried again', async () => {
  let n = 0;
  const gh = createGitHub({
    token: 't',
    wait: async () => {},
    fetch: async () => {
      const broken = new ReadableStream({ start: (c) => c.error(new TypeError('terminated')) });
      return new Response(++n < 3 ? broken : '# Hello', { headers: { 'content-type': 'application/vnd.github.raw+json' } });
    },
  });
  expect(await gh.raw('repos/a/b/contents/x.md', 'x')).toBe('# Hello');
  expect(n).toBe(3);
});
