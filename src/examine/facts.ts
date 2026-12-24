import { checkIssue } from '../checks/issue.js';
import { checkProject, isUnwanted } from '../checks/project.js';
import { projectWarnings, taskWarnings } from '../checks/warnings.js';
import { LIMITS, PROJECTS } from '../constants.js';
import type { LoadedProject, LoadedTask, ProjectEntry, TaskEntry } from '../entries/types.js';
import { type Finding, warning } from '../findings.js';
import type { GitHub } from '../github/client.js';
import { fetchLicense, fetchTask, type IssueFacts, isMaintainer, type LicenseFile, type RepoFacts, sameName, type TaskFacts } from '../github/facts.js';
import { characters, realText } from '../text/realtext.js';
import { calendarWords } from '../text/words.js';

export interface OutsiderPr { number: number; title: string; url: string; state: 'OPEN' | 'CLOSED' | 'MERGED'; author: string; createdAt: string; closedAt: string | null }
export interface ExaminedIssue { number: number; title: string; url: string; labels: string[]; findings: Finding[] }

/** What a script can see about a project. The judgement is for `skills/examine`, and for Sagi. */
export interface Project {
  name: string;
  findings: Finding[];
  /** Null when the project doesn't exist, or asked not to be listed. */
  about: About | null;
}
export interface About {
  repo: RepoFacts;
  description: string;
  topics: string[];
  stars: number;
  forks: number;
  createdAt: string;
  release: { name: string; at: string } | null;
  license: LicenseFile | null;
  /** People who wrote code, most active first. */
  contributors: { login: string; commits: number }[];
  tests: string[];
  workflows: string[];
  aiRules: { file: string; url: string; lines: string[] }[];
  issues: { open: number; read: number; longEnough: number; examined: ExaminedIssue[] };
  outsiders: OutsiderPr[];
  /** Issues and PRs there that mention our list. An invitation is one of them, and a project is asked only once. */
  mentions: string[];
}

const LAST_PRS = 60;
const MOST_ISSUES = 30;
const MOST_FILES = 12;

const OVERVIEW = `query Overview($owner: String!, $name: String!, $mentions: String!) {
  search(query: $mentions, type: ISSUE, first: 3) { nodes { ... on Issue { url } ... on PullRequest { url } } }
  repository(owner: $owner, name: $name) {
    description stargazerCount forkCount createdAt
    repositoryTopics(first: 20) { nodes { topic { name } } }
    latestRelease { tagName publishedAt }
    issues(first: 100, states: OPEN, orderBy: { field: UPDATED_AT, direction: DESC }) { totalCount nodes { number body author { __typename } } }
    pullRequests(last: ${LAST_PRS}) { nodes { number title url state createdAt closedAt author { __typename login } authorAssociation mergedBy { login } } }
  }
}`;
interface Overview { search: { nodes: { url?: string }[] }; repository: RawOverview }
interface RawOverview {
  description: string | null; stargazerCount: number; forkCount: number; createdAt: string;
  repositoryTopics: { nodes: { topic: { name: string } }[] };
  latestRelease: { tagName: string; publishedAt: string | null } | null;
  issues: { totalCount: number; nodes: { number: number; body: string | null; author: { __typename: string } | null }[] };
  pullRequests: { nodes: (Omit<OutsiderPr, 'author'> & { author: { __typename: string; login: string } | null; authorAssociation: string; mergedBy?: { login: string } | null })[] };
}

const line = (): number => 1;
/** The entries that someone would submit. Only what a machine can check in them matters here. */
const projectDraft = (repo: string): LoadedProject => ({ path: `${PROJECTS}/${repo}/project.yml`, line, entry: { repo } as ProjectEntry });
const taskDraft = (repo: string, number: number, issue: IssueFacts): LoadedTask => ({
  path: `${PROJECTS}/${repo}/issue-${number}.yml`,
  line,
  // A script can't tell a bug from a feature or find the quote, so `aboutIssue` puts these three in its own words.
  entry: { issue: issue.url, repo, number, kind: 'feature', expected_quote: issue.title, touches: 'calendar', needs: [], unrelated_prs: [] } as unknown as TaskEntry,
});

function aboutIssue(repo: string, facts: TaskFacts, issue: IssueFacts, number: number, now: Date): Finding[] {
  const task = taskDraft(repo, number, issue);
  const words = calendarWords(`${issue.title}\n${issue.body}`);
  const found = [...checkIssue(task, facts, { now, isNew: true }), ...taskWarnings(task, facts, now)];
  return [
    ...found.filter((f) => f.check !== 'D9'),
    ...(found.some((f) => f.check === 'D9') ? [warning('W', 'Someone outside the project opened it and nobody from the project has answered, so it can be listed only if it is a bug.')] : []),
    ...(words.length > 0 ? [warning('W', `It uses words from the calendar or halacha: ${words.slice(0, 6).join(', ')}.`)] : []),
  ];
}

export async function examine(gh: GitHub, name: string, doNotList: string[], now: Date): Promise<Project> {
  const what = `the project ${name}`;
  if (isUnwanted(name, doNotList)) return { name, findings: checkProject(projectDraft(name), null, undefined, doNotList, now), about: null };
  const { repo } = await fetchTask(gh, name, 1);
  if (!repo || repo.isPrivate) return { name, findings: checkProject(projectDraft(name), repo, undefined, doNotList, now), about: null };

  const [owner, short] = repo.name.split('/');
  const [license, overview, contributors, tree] = await Promise.all([
    fetchLicense(gh, repo.name),
    gh.graphql<Overview>(OVERVIEW, { owner, name: short, mentions: `repo:${repo.name} "code-gemach"` }, what),
    gh.get<{ login?: string; name?: string; type: string; contributions: number }[]>(`repos/${repo.name}/contributors?per_page=100&anon=1`, what),
    gh.get<{ tree: { path: string; type: string }[] }>(`repos/${repo.name}/git/trees/${encodeURIComponent(repo.defaultBranch ?? 'HEAD')}?recursive=1`, what),
  ]);
  const files = (tree?.tree ?? []).filter((f) => f.type === 'blob').map((f) => f.path);
  const raw = overview.repository;
  const project = projectDraft(repo.name);
  // GitHub shows some members of organizations as contributors. Whoever merges there isn't an outsider.
  const mergers = raw.pullRequests.nodes.flatMap((pr) => pr.mergedBy?.login ?? []);

  return {
    name: repo.name,
    findings: [...checkProject(project, repo, license, doNotList, now), ...projectWarnings(project, repo, license, now)],
    about: {
      repo, license, stars: raw.stargazerCount, forks: raw.forkCount, createdAt: raw.createdAt,
      description: raw.description ?? '',
      topics: raw.repositoryTopics.nodes.map((n) => n.topic.name),
      release: raw.latestRelease?.publishedAt ? { name: raw.latestRelease.tagName, at: raw.latestRelease.publishedAt } : null,
      contributors: (contributors ?? []).filter((c) => c.type !== 'Bot').map((c) => ({ login: c.login ?? c.name ?? 'someone', commits: c.contributions })),
      tests: files.filter(isTest),
      workflows: files.filter((f) => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(f)).map((f) => f.split('/').at(-1) ?? f),
      aiRules: await readAiRules(gh, repo, files),
      issues: await examineIssues(gh, repo.name, raw.issues, now),
      outsiders: raw.pullRequests.nodes
        .filter((pr) => pr.author?.__typename !== 'Bot' && !isMaintainer(pr.authorAssociation) && !mergers.some((login) => sameName(login, pr.author?.login)))
        .map((pr) => ({ ...pr, author: pr.author?.login ?? 'a deleted account' }))
        .reverse()
        .slice(0, 10),
      mentions: overview.search.nodes.flatMap((n) => n.url ?? []),
    },
  };
}

const isTest = (path: string): boolean =>
  !/(^|\/)(node_modules|vendor|third_party)\//.test(path) && /(^|\/)(tests?|__tests__|spec)\/.+\.\w+$|[._-](test|spec)\.\w+$|(^|\/)test_[^/]+\.py$|Tests?\.(cs|java|kt|swift)$/.test(path);

async function examineIssues(gh: GitHub, repo: string, { totalCount, nodes }: RawOverview['issues'], now: Date): Promise<About['issues']> {
  const longEnough = nodes.filter((i) => i.author?.__typename !== 'Bot' && characters(realText(i.body ?? '')) >= LIMITS.realTextCharacters);
  const examined = await Promise.all(
    longEnough.slice(0, MOST_ISSUES).map(async ({ number }): Promise<ExaminedIssue[]> => {
      const facts = await fetchTask(gh, repo, number);
      if (!facts.issue) return [];
      const { title, url, labels } = facts.issue;
      return [{ number, title, url, labels, findings: aboutIssue(repo, facts, facts.issue, number, now) }];
    }),
  );
  return { open: totalCount, read: nodes.length, longEnough: longEnough.length, examined: examined.flat().sort((a, b) => a.number - b.number) };
}

const RULES = /^(readme|contributing|agents(-contributing)?|claude|copilot-instructions|governance|pull_request_template)(\.[\w-]+)*$/i;
/** Such as AI_POLICY.md or contributing-with-ai.md. */
const ABOUT_AI = /^(.*[-_ ])?ai([-_ ].*)?\.(md|mdx|rst|txt|adoc)$/i;
/** Lines that say something about AI. A word such as "cursor" or "agent" alone means too many other things. */
const AI = /\bAI\b|\bA\.I\.|\bLLMs?\b/;
const AI_NAMES = /\b(chatgpt|gpt-?\d|claude|copilot|codex|gemini|generative|agentic|vibe[- ]?cod\w*|ai[- ](generated|assisted|written|tools?))\b|בינה מלאכותית/i;

async function readAiRules(gh: GitHub, repo: RepoFacts, files: string[]): Promise<About['aiRules']> {
  const own = files
    .filter((f) => [RULES, ABOUT_AI].some((name) => name.test(f.split('/').at(-1) ?? '')) && f.split('/').length <= 3 && !/(^|\/)(node_modules|vendor|examples?)\//.test(f))
    .sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b))
    .slice(0, MOST_FILES)
    .map((file) => ({ from: repo.name, branch: repo.defaultBranch ?? 'HEAD', file }));
  // An owner can keep rules for all their projects in a repository called .github.
  const shared = ['CONTRIBUTING.md', 'AGENTS-CONTRIBUTING.md'].map((file) => ({ from: `${repo.owner.login}/.github`, branch: 'HEAD', file }));
  const read = await Promise.all(
    [...own, ...shared].map(async ({ from, branch, file }) => {
      const path = file.split('/').map(encodeURIComponent).join('/');
      const text = await gh.raw(`repos/${from}/contents/${path}`, `the rules of ${repo.name}`);
      const lines = (text ?? '').split('\n').map((l) => l.trim()).filter((l) => AI.test(l) || AI_NAMES.test(l));
      return { file: from === repo.name ? file : `${from}: ${file}`, url: `https://github.com/${from}/blob/${branch}/${path}`, lines: lines.slice(0, 8).map((l) => l.slice(0, 300)) };
    }),
  );
  return read.filter((r) => r.lines.length > 0);
}
