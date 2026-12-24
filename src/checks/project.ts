import { DAY, PROJECTS } from '../constants.js';
import type { LoadedProject } from '../entries/types.js';
import { error, type Finding } from '../findings.js';
import { type LicenseFile, type RepoFacts, sameName } from '../github/facts.js';
import { formatDate } from '../text/dates.js';
import { readLicense } from '../text/mit.js';

export const YEAR = 365 * DAY;

export const isUnwanted = (repo: string, doNotList: string[]): boolean => doNotList.some((name) => sameName(name, repo));

/** Section 10, group B. `license` is null when the project has no license file, and undefined when nobody asked. */
export function checkProject(project: LoadedProject, facts: RepoFacts | null, license: LicenseFile | null | undefined, doNotList: string[], now: Date): Finding[] {
  const { repo } = project.entry;
  const at = { file: project.path, line: project.line('repo') };
  if (isUnwanted(repo, doNotList)) return [error('B5', `${repo} asked not to be listed.`, at)];
  const dead = (why: string): Finding => error('B1', `${repo} ${why}, so nobody can contribute to it.`, at);
  if (!facts || facts.isPrivate) return [dead("doesn't exist or is private")];

  const findings: Finding[] = [];
  if (facts.name !== repo) findings.push(error('A4', `${project.path}: this file should be ${PROJECTS}/${facts.name}/project.yml.`, at));
  if (facts.isArchived) findings.push(dead('is archived'));
  if (facts.isDisabled) findings.push(dead('was turned off by GitHub'));
  if (!facts.hasIssues) findings.push(dead('has issues turned off'));

  if (license === null) findings.push(error('B2', `${repo} has no license file.`, at));
  else if (license) {
    const { isMit, firstLine } = readLicense(license.text);
    if (!isMit) {
      findings.push(error('B2', `The license file of ${repo} isn't MIT. We read the file itself and found: ${firstLine.slice(0, 100).replace(/[\s.:;,]+$/, '')}. If the project wants to move to MIT, see CONTRIBUTING.md.`, at));
    }
  }

  if (!facts.hasPullRequests) findings.push(error('B3', `${repo} has PRs turned off.`, at));
  else if (facts.pullRequestPolicy !== null && facts.pullRequestPolicy !== 'ALL') findings.push(error('B3', `${repo} accepts PRs only from its own team.`, at));

  if (facts.pushedAt && now.getTime() - new Date(facts.pushedAt).getTime() > YEAR) {
    findings.push(error('B4', `Nothing was pushed to ${repo} since ${formatDate(facts.pushedAt)}. We list projects that were active in the last 12 months.`, at));
  }
  return findings;
}
