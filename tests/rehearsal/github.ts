import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

// A made-up GitHub that lives in one folder: repositories in `github/`, and everything else in `world.json`.

export interface Comment { id: number; author: string; association: string; createdAt: string; editedAt: string | null; body: string; path?: string; line?: number }
export interface Issue {
  title: string; body: string; author: string; association: string; state: 'OPEN' | 'CLOSED'; createdAt: string; closedAt: string | null;
  locked: boolean; assignees: { login: string; at: string }[]; labels: string[]; comments: Comment[];
  /** The number of the issue above it. */
  parent?: number;
}
export interface Review { author: string; association: string; state: string; submittedAt: string; body: string }
export interface Pull {
  title: string; body: string; author: string; association: string; state: 'OPEN' | 'CLOSED' | 'MERGED'; createdAt: string; closedAt: string | null;
  base: string; branch: string; from: string; comments: Comment[]; reviews: Review[]; lineComments: Comment[]; checks: { name: string; result: string }[];
}
export interface Repo { id: number; description: string; language: string; defaultBranch: string; isOrganization: boolean; parent?: string; issues: Record<string, Issue>; pulls: Record<string, Pull> }
export interface World {
  user: { login: string; id: number; name: string; email: string };
  nextId: number;
  repos: Record<string, Repo>;
  /** Someone who posts this a moment before the next comment. */
  faster?: Comment;
  log: string[];
}

export const now = (): string => new Date().toISOString().replace(/\.\d+Z$/, 'Z');
export const daysAgo = (days: number): string => new Date(Date.now() - days * 86_400_000).toISOString().replace(/\.\d+Z$/, 'Z');
export const git = (cwd: string, ...args: string[]): string => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

/** An error that GitHub would send. */
export class Refused extends Error {}

export class MadeUpGitHub {
  readonly world: World;
  constructor(readonly root: string, world?: World) {
    this.world = world ?? (JSON.parse(readFileSync(join(root, 'world.json'), 'utf8')) as World);
  }
  save(): void { writeFileSync(join(this.root, 'world.json'), `${JSON.stringify(this.world, null, 2)}\n`); }

  folder(repo: string): string { return join(this.root, 'github', `${repo}.git`); }
  name(repo: string): string {
    const name = Object.keys(this.world.repos).find((r) => r.toLowerCase() === repo.toLowerCase());
    if (!name) throw new Refused(`Could not resolve to a Repository with the name '${repo}'.`);
    return name;
  }
  repo(repo: string): Repo { return this.world.repos[this.name(repo)] as Repo; }
  issue(repo: string, number: number): Issue {
    const issue = this.repo(repo).issues[number];
    if (!issue) throw new Refused(`Could not resolve to an issue or pull request with the number of ${number}.`);
    return issue;
  }
  pull(repo: string, number: number): Pull {
    const pull = this.repo(repo).pulls[number];
    if (!pull) throw new Refused(`Could not resolve to a PullRequest with the number of ${number}.`);
    return pull;
  }
  isPull(repo: string, number: number): boolean { return number in this.repo(repo).pulls; }
  url(repo: string, number: number): string { return `https://github.com/${this.name(repo)}/${this.isPull(repo, number) ? 'pull' : 'issues'}/${number}`; }
  commentsOf(repo: string, number: number): Comment[] { return this.isPull(repo, number) ? this.pull(repo, number).comments : this.issue(repo, number).comments; }
  isOwner(repo: string): boolean { return this.name(repo).split('/')[0] === this.world.user.login; }
  association(repo: string): string { return this.isOwner(repo) ? 'OWNER' : 'NONE'; }

  addComment(repo: string, number: number, body: string): Comment {
    const comments = this.commentsOf(repo, number);
    if (this.world.faster) {
      comments.push({ ...this.world.faster, createdAt: new Date(Date.now() - 2000).toISOString() });
      delete this.world.faster;
    }
    const comment = { id: this.world.nextId++, author: this.world.user.login, association: this.association(repo), createdAt: now(), editedAt: null, body };
    comments.push(comment);
    return comment;
  }
  findComment(repo: string, id: number): { comment: Comment; number: number } {
    const { issues, pulls } = this.repo(repo);
    for (const [number, item] of [...Object.entries(issues), ...Object.entries(pulls)]) {
      const comment = item.comments.find((c) => c.id === id);
      if (comment) return { comment, number: Number(number) };
    }
    throw new Refused('Not Found');
  }
  editComment(repo: string, id: number, body: string): { comment: Comment; number: number } {
    const found = this.findComment(repo, id);
    if (found.comment.author !== this.world.user.login) throw new Refused('Must have admin rights to Repository.');
    Object.assign(found.comment, { body, editedAt: now() });
    return found;
  }
  openIssue(repo: string, title: string, body: string): number {
    const number = this.nextNumber(repo);
    this.repo(repo).issues[number] = {
      title, body, author: this.world.user.login, association: this.association(repo), state: 'OPEN', createdAt: now(), closedAt: null, locked: false, assignees: [], labels: [], comments: [],
    };
    return number;
  }
  fork(repo: string): string {
    const from = this.name(repo);
    const { login } = this.world.user;
    if (this.isOwner(from)) throw new Refused(`failed to fork: a single user account cannot own both a parent and fork`);
    const existing = Object.entries(this.world.repos).find(([name, r]) => r.parent === from && name.startsWith(`${login}/`));
    if (existing) return existing[0];
    const name = `${login}/${from.split('/')[1]}`;
    mkdirSync(dirname(this.folder(name)), { recursive: true });
    git(this.root, 'clone', '--quiet', '--bare', this.folder(from), this.folder(name));
    this.world.repos[name] = { ...this.repo(from), id: this.world.nextId++, parent: from, issues: {}, pulls: {} };
    return name;
  }
  openPull(repo: string, pull: { title: string; body: string; base: string; head: string }): number {
    const [owner = '', branch = ''] = pull.head.includes(':') ? pull.head.split(':') : [this.name(repo).split('/')[0], pull.head];
    const from = Object.keys(this.world.repos).find((n) => n.startsWith(`${owner}/`) && (n === this.name(repo) || this.world.repos[n]?.parent === this.name(repo)));
    if (!from || !this.hasBranch(from, branch)) throw new Refused(`Validation Failed: head ${pull.head} doesn't exist`);
    if (!this.hasBranch(repo, pull.base)) throw new Refused(`Validation Failed: base ${pull.base} doesn't exist`);
    const number = this.nextNumber(repo);
    this.repo(repo).pulls[number] = {
      title: pull.title, body: pull.body, author: this.world.user.login, association: this.association(repo), state: 'OPEN', createdAt: now(), closedAt: null,
      base: pull.base, branch, from, comments: [], reviews: [], lineComments: [], checks: [{ name: 'test', result: 'ACTION_REQUIRED' }],
    };
    return number;
  }
  hasBranch(repo: string, branch: string): boolean {
    try {
      return git(this.folder(this.name(repo)), 'rev-parse', '--verify', '--quiet', `refs/heads/${branch}`) !== '';
    } catch {
      return false;
    }
  }
  diff(repo: string, number: number, ...options: string[]): string {
    const { base, branch, from } = this.pull(repo, number);
    return execFileSync('git', ['diff', ...options, `${git(this.folder(this.name(repo)), 'rev-parse', base)}...${branch}`], { cwd: this.folder(from), encoding: 'utf8' });
  }
  file(repo: string, path: string, ref?: string): string | null {
    try {
      return execFileSync('git', ['show', `${ref ?? this.repo(repo).defaultBranch}:${path}`], { cwd: this.folder(this.name(repo)), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    } catch {
      return null;
    }
  }
  private nextNumber(repo: string): number {
    const { issues, pulls } = this.repo(repo);
    return Math.max(0, ...Object.keys(issues).map(Number), ...Object.keys(pulls).map(Number)) + 1;
  }

  /** PRs of the project that name this issue, and whether GitHub would close it together with them. */
  private mentions(repo: string, number: number): { number: number; pull: Pull; closes: boolean }[] {
    const { pulls, defaultBranch } = this.repo(repo);
    // Real GitHub ignores the closing words when the PR goes into another branch.
    return Object.entries(pulls)
      .map(([n, pull]) => ({ number: Number(n), pull, closes: pull.base === defaultBranch && new RegExp(`\\b(fix(e[sd])?|close[sd]?|resolve[sd]?):?\\s+(\\S+)?#${number}\\b`, 'i').test(pull.body) }))
      .filter(({ pull, closes }) => closes || new RegExp(`(#|/issues/)${number}\\b`).test(`${pull.title}\n${pull.body}`));
  }

  /** The answer to skills/code-gemach/references/task.graphql. */
  taskAnswer(owner: string, name: string, number: number): unknown {
    const repo = this.name(`${owner}/${name}`);
    const r = this.repo(repo);
    const person = (login: string): unknown => ({ __typename: login.endsWith('[bot]') ? 'Bot' : 'User', login });
    const pullNode = ({ number: n, pull }: { number: number; pull: Pull }): unknown => ({
      __typename: 'PullRequest', number: n, url: this.url(repo, n), state: pull.state, createdAt: pull.createdAt, closedAt: pull.closedAt, title: pull.title, body: pull.body,
      author: { login: pull.author }, repository: { nameWithOwner: repo },
    });
    const i = r.issues[number];
    const linked = this.mentions(repo, number);
    return {
      repository: {
        databaseId: r.id, nameWithOwner: repo, isPrivate: false, isArchived: false, isDisabled: false, hasIssuesEnabled: true, pushedAt: daysAgo(4),
        hasPullRequestsEnabled: true, pullRequestCreationPolicy: 'ALL', primaryLanguage: { name: r.language }, defaultBranchRef: { name: r.defaultBranch },
        owner: { __typename: r.isOrganization ? 'Organization' : 'User', login: repo.split('/')[0] },
        issueOrPullRequest: i ? { __typename: 'Issue' } : this.isPull(repo, number) ? { __typename: 'PullRequest' } : null,
        issue: i ? {
          url: this.url(repo, number), state: i.state, stateReason: null, locked: i.locked, title: i.title, body: i.body, createdAt: i.createdAt, closedAt: i.closedAt,
          author: person(i.author), authorAssociation: i.association, parent: i.parent ? { url: this.url(repo, i.parent), state: r.issues[i.parent]?.state } : null, assignees: { nodes: i.assignees.map(({ login }) => ({ login })) }, labels: { nodes: i.labels.map((l) => ({ name: l })) },
          closedByPullRequestsReferences: { nodes: linked.filter((l) => l.closes).map(pullNode) },
          timelineItems: {
            nodes: [
              ...i.assignees.map(({ login, at }) => ({ __typename: 'AssignedEvent', createdAt: at, assignee: { login } })),
              ...linked.map((l) => ({ __typename: 'CrossReferencedEvent', willCloseTarget: l.closes, source: pullNode(l) })),
            ],
          },
          comments: {
            totalCount: i.comments.length, pageInfo: { hasPreviousPage: false, startCursor: null },
            nodes: i.comments.map((c) => ({
              databaseId: c.id, url: `${this.url(repo, number)}#issuecomment-${c.id}`, createdAt: c.createdAt, lastEditedAt: c.editedAt, author: person(c.author), authorAssociation: c.association, body: c.body,
            })),
          },
        } : null,
      },
    };
  }

  /** The numbers of the issues under one issue. */
  under(repo: string, number: number): number[] {
    return Object.entries(this.repo(repo).issues).filter(([, i]) => i.parent === number).map(([n]) => Number(n));
  }

  /** The answer to skills/code-gemach/references/tasks.graphql. */
  tasksAnswer(owner: string, name: string, number: number): unknown {
    const repo = this.name(`${owner}/${name}`);
    const nodes = this.under(repo, number).map((n) => {
      const { repository } = this.taskAnswer(owner, name, n) as { repository: { issue: object } };
      return { number: n, ...repository.issue, repository: { nameWithOwner: repo } };
    });
    return { repository: { nameWithOwner: repo, issue: { subIssues: { nodes } } } };
  }

  /** The answer to skills/code-gemach/references/pull-request.graphql. */
  pullRequestAnswer(owner: string, name: string, number: number): unknown {
    const p = this.pull(`${owner}/${name}`, number);
    const committed = git(this.folder(p.from), 'log', '-1', '--format=%cI', p.branch);
    return {
      repository: {
        pullRequest: {
          url: this.url(`${owner}/${name}`, number), state: p.state, createdAt: p.createdAt, author: { login: p.author }, commits: { nodes: [{ commit: { committedDate: committed } }] },
          comments: { nodes: p.comments.map((c) => ({ createdAt: c.createdAt, author: { __typename: 'User', login: c.author }, authorAssociation: c.association })) },
          reviews: { nodes: p.reviews.map((r) => ({ submittedAt: r.submittedAt, state: r.state, author: { __typename: 'User', login: r.author }, authorAssociation: r.association })) },
        },
      },
    };
  }
}

export const isWorld = (root: string): boolean => existsSync(join(root, 'world.json'));
