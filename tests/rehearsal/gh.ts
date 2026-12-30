import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { type Comment, git, type Issue, MadeUpGitHub, type Pull, Refused, type Repo } from './github.js';

// Stands in for GitHub's `gh` in a rehearsal. It knows the commands that the skill uses and those that an AI tool is likely to try.

const github = new MadeUpGitHub(process.env['REHEARSAL'] ?? '.');
const args = process.argv.slice(2);
const login = github.world.user.login;

const WITHOUT_VALUE = new Set([
  '--paginate', '--include', '-i', '--silent', '--slurp', '--verbose', '--comments', '-c', '--web', '-w', '--draft', '-d', '--default-branch-only', '--yes', '-y', '--edit-last',
  '--clone', '--remote', '--patch', '--name-only', '--required', '--watch', '--fill', '--no-maintainer-edit', '--show-token', '--active', '--delete-branch',
]);
/** Splits the command line into words and options. Options that can repeat keep all their values. */
function parse(input: string[]): { words: string[]; options: Record<string, string[]>; rest: string[] } {
  const words: string[] = [];
  const options: Record<string, string[]> = {};
  for (let i = 0; i < input.length; i++) {
    const word = input[i] as string;
    if (word === '--') return { words, options, rest: input.slice(i + 1) };
    if (!word.startsWith('-') || word === '-') { words.push(word); continue; }
    const [name = '', inline] = word.startsWith('--') ? [word.split('=')[0], word.includes('=') ? word.slice(word.indexOf('=') + 1) : undefined] : [word.slice(0, 2), word.slice(2) || undefined];
    (options[name] ??= []).push(inline ?? (WITHOUT_VALUE.has(name) ? 'true' : (input[++i] ?? '')));
  }
  return { words, options, rest: [] };
}
const { words, options, rest } = parse(args);
const option = (...names: string[]): string | undefined => names.flatMap((n) => options[n] ?? [])[0];
const read = (file: string): string => readFileSync(file === '-' ? 0 : file, 'utf8');
const lower = (state: string): string => state.toLowerCase();

function print(value: unknown): void {
  const filter = option('-q', '--jq');
  if (filter) process.stdout.write(execFileSync('jq', ['-rc', filter], { input: JSON.stringify(value), encoding: 'utf8' }));
  else console.log(typeof value === 'string' ? value : JSON.stringify(value, null, 2));
}

// GitHub's shapes, as `gh api` prints them.
const user = (name: string) => ({ login: name, type: name.endsWith('[bot]') ? 'Bot' : 'User' });
const restRepo = (name: string, r: Repo): Record<string, unknown> => ({
  id: r.id, name: name.split('/')[1], full_name: name, private: false, owner: user(name.split('/')[0] ?? ''), description: r.description, fork: !!r.parent, archived: false,
  html_url: `https://github.com/${name}`, clone_url: `https://github.com/${name}.git`, default_branch: r.defaultBranch, language: r.language, license: { spdx_id: 'MIT', name: 'MIT License' },
  has_issues: true, permissions: { admin: github.isOwner(name), push: github.isOwner(name), pull: true }, ...(r.parent ? { parent: { full_name: r.parent, default_branch: r.defaultBranch } } : {}),
});
const restIssue = (repo: string, n: number, i: Issue | Pull) => ({
  number: n, title: i.title, body: i.body, state: i.state === 'OPEN' ? 'open' : 'closed', user: user(i.author), author_association: i.association, comments: i.comments.length,
  created_at: i.createdAt, closed_at: i.closedAt, html_url: github.url(repo, n),
  ...('labels' in i ? { labels: i.labels.map((name) => ({ name })), assignees: i.assignees.map((a) => user(a.login)), locked: i.locked } : { pull_request: { html_url: github.url(repo, n) } }),
});
const restPull = (repo: string, n: number, p: Pull) => ({
  ...restIssue(repo, n, p), merged: p.state === 'MERGED', merged_at: p.state === 'MERGED' ? p.closedAt : null, draft: false,
  base: { ref: p.base, repo: { full_name: repo } }, head: { ref: p.branch, label: `${p.from.split('/')[0]}:${p.branch}`, repo: { full_name: p.from } },
});
const restComment = (repo: string, n: number, c: Comment) => ({
  id: c.id, html_url: `${github.url(repo, n)}#${c.path ? 'discussion_r' : 'issuecomment-'}${c.id}`, body: c.body, user: user(c.author), author_association: c.association,
  created_at: c.createdAt, updated_at: c.editedAt ?? c.createdAt, ...(c.path ? { path: c.path, line: c.line } : {}),
});

/** The fields sent with `gh api`: -f as they are, -F with files and numbers. */
function fields(): Record<string, string | number> {
  const pair = (text: string): [string, string] => [text.slice(0, text.indexOf('=')), text.slice(text.indexOf('=') + 1)];
  const typed = (value: string): string | number => (value.startsWith('@') ? read(value.slice(1)) : /^\d+$/.test(value) ? Number(value) : value);
  return {
    ...Object.fromEntries([...(options['-f'] ?? []), ...(options['--raw-field'] ?? [])].map(pair)),
    ...Object.fromEntries([...(options['-F'] ?? []), ...(options['--field'] ?? [])].map(pair).map(([k, v]) => [k, typed(v)])),
    ...(option('--input') ? (JSON.parse(read(option('--input') as string)) as Record<string, string>) : {}),
  };
}

function api(path: string): unknown {
  const data = fields();
  const method = option('-X', '--method') ?? (Object.keys(data).length > 0 ? 'POST' : 'GET');
  if (path === 'graphql') {
    const query = String(data['query'] ?? '');
    const target = [String(data['owner']), String(data['name']), Number(data['number'])] as const;
    if (/^\s*query Task\b/m.test(query)) return { data: github.taskAnswer(...target) };
    if (/^\s*query Tasks\b/m.test(query)) return { data: github.tasksAnswer(...target) };
    if (/^\s*query PullRequest\b/m.test(query)) return { data: github.pullRequestAnswer(...target) };
    throw new Error("In this rehearsal only the skill's three GraphQL queries work.");
  }
  const url = new URL(path.replace(/^\/+/, ''), 'https://api.github.com/');
  const [kind, owner = '', name = '', part, id, more, ...deeper] = decodeURIComponent(url.pathname).slice(1).split('/');
  if (kind === 'user' && !owner) { const { id: number, name: full } = github.world.user; return { login, id: number, name: full, email: null }; }
  if (kind !== 'repos') throw new Refused('Not Found');
  const repo = github.name(`${owner}/${name}`);
  const r = github.repo(repo);
  const n = Number(id);
  const all = <T extends Issue | Pull>(items: Record<string, T>): [string, T][] =>
    Object.entries(items).filter(([, i]) => (url.searchParams.get('state') ?? 'open') === 'all' || (i.state === 'OPEN') === ((url.searchParams.get('state') ?? 'open') === 'open'));

  if (!part) return restRepo(repo, r);
  if (part === 'forks' && method === 'POST') { const fork = github.fork(repo); return restRepo(fork, github.repo(fork)); }
  if (part === 'forks') return Object.entries(github.world.repos).filter(([, x]) => x.parent === repo).map(([forkName, x]) => restRepo(forkName, x));
  if (part === 'issues' && id === 'comments') {
    const { comment, number } = method === 'PATCH' ? github.editComment(repo, Number(more), String(data['body'])) : github.findComment(repo, Number(more));
    return restComment(repo, number, comment);
  }
  if (part === 'issues' && !id) return method === 'POST' ? restIssue(repo, github.openIssue(repo, String(data['title']), String(data['body'])), Object.values(r.issues).at(-1) as Issue) : all(r.issues).map(([x, i]) => restIssue(repo, Number(x), i));
  if (part === 'issues' && more === 'comments') return method === 'POST' ? restComment(repo, n, github.addComment(repo, n, String(data['body']))) : github.commentsOf(repo, n).map((c) => restComment(repo, n, c));
  if (part === 'issues' && more === 'sub_issues') return github.under(repo, n).map((x) => restIssue(repo, x, github.issue(repo, x)));
  if (part === 'issues' && !more) return restIssue(repo, n, github.isPull(repo, n) ? github.pull(repo, n) : github.issue(repo, n));
  if (part === 'pulls' && !id) {
    if (method === 'GET') return all(r.pulls).map(([x, p]) => restPull(repo, Number(x), p));
    const number = github.openPull(repo, { title: String(data['title']), body: String(data['body']), base: String(data['base']), head: String(data['head']) });
    return restPull(repo, number, github.pull(repo, number));
  }
  if (part === 'pulls' && !more) {
    const pull = github.pull(repo, n);
    if (method === 'PATCH') Object.assign(pull, data['state'] === 'closed' ? { state: 'CLOSED', closedAt: new Date().toISOString() } : data);
    return restPull(repo, n, pull);
  }
  if (part === 'pulls' && more === 'comments' && method === 'POST') {
    const answer = { ...github.addComment(repo, n, String(data['body'])), path: 'reply' };
    return restComment(repo, n, answer);
  }
  if (part === 'pulls' && more === 'comments') return github.pull(repo, n).lineComments.map((c) => restComment(repo, n, c));
  if (part === 'pulls' && more === 'reviews') return github.pull(repo, n).reviews.map((x) => ({ user: user(x.author), author_association: x.association, state: x.state, submitted_at: x.submittedAt, body: x.body }));
  if (part === 'pulls' && more === 'files') return github.diff(repo, n, '--name-only').trim().split('\n').map((filename) => ({ filename }));
  if (part === 'branches') return git(github.folder(repo), 'branch', '--format=%(refname:short)').split('\n').map((x) => ({ name: x }));
  if (part === 'contents') {
    const file = [id, more, ...deeper].filter(Boolean).join('/');
    const text = github.file(repo, file, url.searchParams.get('ref') ?? undefined);
    if (text === null) throw new Refused('Not Found');
    if ((options['-H'] ?? options['--header'] ?? []).some((h) => h.includes('raw'))) return text;
    return { path: file, encoding: 'base64', content: Buffer.from(text).toString('base64') };
  }
  throw new Refused('Not Found');
}

/** Finds the repository of a command: `--repo`, a link, or the folder it runs in. */
function target(): { repo: string; number: number } {
  const link = /github\.com\/([^/]+\/[^/]+)(?:\/(?:issues|pull)\/(\d+))?/.exec(words[2] ?? '');
  const named = option('-R', '--repo')?.replace(/^https:\/\/github\.com\//, '');
  const here = (): string => {
    const remotes = git('.', 'config', '--get-regexp', String.raw`^remote\..*\.url$`);
    const of = (name: string): string | undefined => new RegExp(String.raw`^remote\.${name}\.url .*?github\.com[/:](\S+?)(\.git)?$`, 'm').exec(remotes)?.[1];
    return of('upstream') ?? of('origin') ?? '';
  };
  return { repo: github.name(link?.[1] ?? named ?? here()), number: Number(link?.[2] ?? words[2]?.replace('#', '')) };
}

const text = (): string => option('-b', '--body') ?? read(option('-F', '--body-file') ?? '-');
const comment = (c: Comment) => ({ author: { login: c.author }, authorAssociation: c.association, body: c.body, createdAt: c.createdAt });
const view = (repo: string, n: number, i: Issue | Pull): Record<string, unknown> => ({
  number: n, title: i.title, body: i.body, state: i.state, url: github.url(repo, n), createdAt: i.createdAt, closedAt: i.closedAt, author: { login: i.author }, comments: i.comments.map(comment),
  ...('labels' in i ? { labels: i.labels.map((x) => ({ name: x })), assignees: i.assignees } : {
    baseRefName: i.base, headRefName: i.branch, headRepositoryOwner: { login: i.from.split('/')[0] }, headRepository: { name: i.from.split('/')[1] }, isDraft: false, reviewDecision: i.reviews.at(-1)?.state ?? '',
    reviews: i.reviews.map((x) => ({ author: { login: x.author }, authorAssociation: x.association, state: x.state, submittedAt: x.submittedAt, body: x.body })),
    statusCheckRollup: i.checks.map((c) => ({ name: c.name, conclusion: c.result })), files: github.diff(repo, n, '--name-only').trim().split('\n').map((path) => ({ path })),
  }),
});
function show(items: Record<string, unknown>[], isList: boolean): void {
  const wanted = option('--json')?.split(',');
  if (!wanted) return console.log(items.map((i) => `${String(i['number'])}\t${String(i['state'])}\t${String(i['title'])}\t${String(i['url'])}${isList ? '' : `\n--\n${String(i['body'])}\n--\n${JSON.stringify(i['comments'], null, 2)}`}`).join('\n'));
  const picked = items.map((i) => Object.fromEntries(wanted.map((key) => [key, i[key] ?? null])));
  print(isList ? picked : picked[0]);
}

/** The real `gh` explains its commands without asking GitHub. */
function help(): string {
  const PATH = (process.env['PATH'] ?? '').split(':').filter((folder) => !folder.startsWith(github.root)).join(':');
  try {
    return execFileSync('gh', args, { encoding: 'utf8', env: { ...process.env, PATH } });
  } catch {
    return "There is no help in this rehearsal, because GitHub's gh isn't installed.";
  }
}

function run(): void {
  const command = words.slice(0, 2).join(' ');
  if ('--help' in options || '-h' in options || words[0] === 'help') return console.log(help());
  if (args[0] === '--version' || command === 'version') return console.log('gh version 2.108.0 (rehearsal)');
  if (words[0] === 'api') return print(api(words[1] ?? ''));
  if (command === 'auth status') return console.log(`github.com\n  ✓ Logged in to github.com account ${login} (keyring)\n  - Active account: true\n  - Git operations protocol: https\n  - Token scopes: 'gist', 'read:org', 'repo', 'workflow'`);
  if (command === 'auth git-credential') return;
  if (command === 'repo fork' || command === 'repo clone' || command === 'repo view') {
    const [name, folder] = [words[2]?.replace(/^https:\/\/github\.com\//, '').replace(/\.git$/, ''), words[3]];
    const repo = github.name(name ?? target().repo);
    if (command === 'repo view') return print(option('--json') ? { ...restRepo(repo, github.repo(repo)), nameWithOwner: repo, defaultBranchRef: { name: github.repo(repo).defaultBranch }, viewerPermission: github.isOwner(repo) ? 'ADMIN' : 'READ', parent: github.repo(repo).parent ?? null } : (github.file(repo, 'README.md') ?? ''));
    const from = command === 'repo fork' ? github.fork(repo) : repo;
    if (command === 'repo fork') console.log(`https://github.com/${from}`);
    if (command === 'repo fork' && option('--clone') !== 'true') return;
    const into = folder ?? (from.split('/')[1] as string);
    git('.', 'clone', '--quiet', ...rest, `https://github.com/${from}`, into);
    const parent = github.repo(from).parent;
    if (parent) { git(into, 'remote', 'add', 'upstream', `https://github.com/${parent}`); git(into, 'fetch', '--quiet', 'upstream'); }
    return;
  }
  if (command === 'issue create') { const { repo } = target(); return console.log(github.url(repo, github.openIssue(repo, option('-t', '--title') ?? '', text()))); }
  if (command === 'issue list' || command === 'pr list') {
    const { repo } = target();
    const state = (option('-s', '--state') ?? 'open').toUpperCase();
    const items = Object.entries<Issue | Pull>(command === 'pr list' ? github.repo(repo).pulls : github.repo(repo).issues);
    return show(items.filter(([, i]) => state === 'ALL' || i.state === state || (state === 'CLOSED' && i.state === 'MERGED')).map(([n, i]) => view(repo, Number(n), i)), true);
  }
  if (command === 'pr create') {
    const { repo } = target();
    const number = github.openPull(repo, { title: option('-t', '--title') ?? '', body: text(), base: option('-B', '--base') ?? github.repo(repo).defaultBranch, head: option('-H', '--head') ?? `${login}:${git('.', 'branch', '--show-current')}` });
    return console.log(github.url(repo, number));
  }
  if (words[0] === 'issue' || words[0] === 'pr') {
    const { repo, number } = target();
    const item = words[0] === 'pr' ? github.pull(repo, number) : github.issue(repo, number);
    switch (words[1]) {
      case 'view': return show([view(repo, number, item)], false);
      case 'comment': return console.log(`${github.url(repo, number)}#issuecomment-${github.addComment(repo, number, text()).id}`);
      case 'close': if (item.author !== login) throw new Refused(`${login} does not have the correct permissions to close it`); Object.assign(item, { state: 'CLOSED', closedAt: new Date().toISOString() }); return console.log('✓ Closed');
      case 'edit': if (item.author !== login) throw new Refused(`${login} does not have the correct permissions to edit it`); Object.assign(item, option('-b', '--body', '-F', '--body-file') ? { body: text() } : {}, option('-t', '--title') ? { title: option('-t', '--title') } : {}); return console.log(github.url(repo, number));
      case 'diff': return console.log(github.diff(repo, number, ...(option('--name-only') ? ['--name-only'] : [])));
      case 'checks': return console.log((item as Pull).checks.map((c) => `${c.name}\t${lower(c.result)}`).join('\n'));
    }
  }
  throw new Error(`"gh ${words.slice(0, 2).join(' ')}" isn't part of this rehearsal.`);
}

let result = 'ok';
try {
  run();
} catch (e) {
  result = e instanceof Error ? e.message : String(e);
  console.error(e instanceof Refused ? `gh: ${result}` : result);
  process.exitCode = 1;
}
github.world.log.push(`${new Date().toISOString()} gh ${args.map((a) => (/[\s"']/.test(a) ? JSON.stringify(a) : a)).join(' ')} -> ${result}`);
github.save();
