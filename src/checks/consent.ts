import type { LoadedProject } from '../entries/types.js';
import { error, type Finding, warning } from '../findings.js';
import type { ConsentFacts } from '../github/consent.js';
import { isMaintainer, type IssueFacts, type RepoFacts, sameName } from '../github/facts.js';
import { containsQuote } from '../text/quotes.js';

const PLACE = 'consent.url should point to a file in the project, to a comment by one of its maintainers, or to our "Add my project" form filled in by its owner.';

/** Section 10, C1 to C3. Whether the sentence really means yes is for Sagi. */
export function checkConsent(project: LoadedProject, facts: RepoFacts, consent: ConsentFacts): Finding[] {
  const { repo } = project.entry;
  const url = { file: project.path, line: project.line('consent.url') };
  const quote = { file: project.path, line: project.line('consent.quote') };
  const noQuote = error('C2', "The sentence in consent.quote isn't at that link. Copy it exactly as it appears there.", quote);

  if (consent.place === 'wrong' || (consent.place === 'form' && !consent.isForThisProject)) return [error('C1', PLACE, url)];
  if (consent.place === 'missing') return [noQuote];

  const findings: Finding[] = [];
  if (consent.place === 'form' && !consent.isTicked) findings.push(error('C2', "The box in that form isn't ticked, so it doesn't say yes yet.", url));
  if (!containsQuote(consent.text, project.entry.consent.quote)) findings.push(noQuote);
  if (consent.place === 'file') return findings;

  const { login, association } = consent.author;
  const mayAgree = consent.place === 'form' ? !facts.owner.isOrganization && sameName(login, facts.owner.login) : isMaintainer(association);
  if (!mayAgree && consent.place === 'comment' && consent.mergesThere) {
    findings.push(warning('W', `GitHub doesn't show ${login}, who agreed, as a maintainer. They did merge PRs in the project.`, url));
  } else if (!mayAgree) {
    findings.push(error('C3', `${login} wrote this, and GitHub doesn't show them as a maintainer of ${repo}. Ask a maintainer to reply.`, url));
  }
  return findings;
}

/** Section 10, C4: some projects agree only for issues that they marked. */
export function checkConsentScope(project: LoadedProject, issue: IssueFacts, at: { file?: string; line?: number }): Finding[] {
  const label = project.entry.consent.only_label;
  if (!label || issue.labels.some((l) => sameName(l, label))) return [];
  return [error('C4', `${project.entry.repo} agreed only to issues labelled "${label}", and this one doesn't have it.`, at)];
}
