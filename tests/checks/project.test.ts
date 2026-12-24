import { checkConsent, checkConsentScope } from '../../src/checks/consent.js';
import { checkProject } from '../../src/checks/project.js';
import { projectWarnings } from '../../src/checks/warnings.js';
import { parseProject } from '../../src/entries/parse.js';
import type { ConsentFacts } from '../../src/github/consent.js';
import type { LicenseFile, RepoFacts } from '../../src/github/facts.js';
import { TORAH_FOLDER, TORAH_PROJECT, edit } from '../helpers/entries.js';
import { issueFacts, NOW, repoFacts } from '../helpers/facts.js';

const REPO = 'example-owner/hebrew-dates';
const MIT = `MIT License
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:
The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.
THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND`;
const mit: LicenseFile = { text: MIT, other: null };

const load = (text = TORAH_PROJECT) => {
  const { loaded } = parseProject(text, `${TORAH_FOLDER}/project.yml`);
  if (!loaded) throw new Error('broken test entry');
  return loaded;
};
const project = (facts: Partial<RepoFacts> | null = {}, license: LicenseFile | null = mit, doNotList: string[] = []) =>
  checkProject(load(), facts && repoFacts(facts), license, doNotList, NOW).map((f) => `${f.check} ${f.message}`);

describe('B project', () => {
  it('a project that is fine', () => {
    expect(project()).toEqual([]);
  });

  it('B1 alive', () => {
    expect(project(null)).toEqual([`B1 ${REPO} doesn't exist or is private, so nobody can contribute to it.`]);
    expect(project({ isPrivate: true })).toEqual([`B1 ${REPO} doesn't exist or is private, so nobody can contribute to it.`]);
    expect(project({ isArchived: true })).toEqual([`B1 ${REPO} is archived, so nobody can contribute to it.`]);
    expect(project({ hasIssues: false })).toEqual([`B1 ${REPO} has issues turned off, so nobody can contribute to it.`]);
  });

  it('B2 MIT', () => {
    expect(project({}, null)).toEqual([`B2 ${REPO} has no license file.`]);
    expect(project({}, { text: 'GNU GENERAL PUBLIC LICENSE:\nVersion 3', other: null })).toEqual([
      `B2 The license file of ${REPO} isn't MIT. We read the file itself and found: GNU GENERAL PUBLIC LICENSE. If the project wants to move to MIT, see CONTRIBUTING.md.`,
    ]);
  });

  it('B3 open to PRs, in both fields', () => {
    expect(project({ hasPullRequests: false })).toEqual([`B3 ${REPO} has PRs turned off.`]);
    expect(project({ pullRequestPolicy: 'COLLABORATORS_ONLY' })).toEqual([`B3 ${REPO} accepts PRs only from its own team.`]);
  });

  it('B4 active', () => {
    expect(project({ pushedAt: '2025-12-28T00:00:00Z' })).toEqual([]);
    expect(project({ pushedAt: '2025-12-26T00:00:00Z' })).toEqual([
      `B4 Nothing was pushed to ${REPO} since 26 December 2025. We list projects that were active in the last 12 months.`,
    ]);
  });

  it('B5 willing, and then nothing else matters', () => {
    expect(project({ isArchived: true }, null, ['Example-Owner/Hebrew-Dates'])).toEqual([`B5 ${REPO} asked not to be listed.`]);
  });

  it('A4 spelled as on GitHub, also after a rename', () => {
    expect(project({ name: 'Example-Owner/hebrew-dates' })).toEqual([
      `A4 ${TORAH_FOLDER}/project.yml: this file should be projects/Example-Owner/hebrew-dates/project.yml.`,
    ]);
  });
});

describe('C consent', () => {
  const QUOTE = 'You can list this project. PRs written with AI are fine if they come with a test.';
  const owner = { login: 'example-owner', association: 'OWNER' };
  const consent = (facts: ConsentFacts, repo: Partial<RepoFacts> = {}) => checkConsent(load(), repoFacts(repo), facts).map((f) => `${f.check} ${f.message}`);

  it('a file, a comment by a maintainer, and our form', () => {
    expect(consent({ place: 'file', text: `# AI\n${QUOTE}` })).toEqual([]);
    expect(consent({ place: 'comment', text: `Sure! ${QUOTE}`, author: owner, mergesThere: false })).toEqual([]);
    expect(consent({ place: 'form', text: QUOTE, author: { login: 'Example-Owner', association: 'NONE' }, isTicked: true, isForThisProject: true })).toEqual([]);
  });

  it('C1 place', () => {
    const message = 'C1 consent.url should point to a file in the project, to a comment by one of its maintainers, or to our "Add my project" form filled in by its owner.';
    expect(consent({ place: 'wrong' })).toEqual([message]);
    expect(consent({ place: 'form', text: QUOTE, author: owner, isTicked: true, isForThisProject: false })).toEqual([message]);
  });

  it('C2 quote', () => {
    const message = "C2 The sentence in consent.quote isn't at that link. Copy it exactly as it appears there.";
    expect(consent({ place: 'missing' })).toEqual([message]);
    expect(consent({ place: 'file', text: 'AI is welcome' })).toEqual([message]);
    expect(consent({ place: 'form', text: QUOTE, author: owner, isTicked: false, isForThisProject: true })).toEqual([
      'C2 The box in that form isn\'t ticked, so it doesn\'t say yes yet.',
    ]);
  });

  it('C3 author', () => {
    const message = (login: string) => `C3 ${login} wrote this, and GitHub doesn't show them as a maintainer of ${REPO}. Ask a maintainer to reply.`;
    expect(consent({ place: 'comment', text: QUOTE, author: { login: 'dana', association: 'NONE' }, mergesThere: false })).toEqual([message('dana')]);
    expect(consent({ place: 'comment', text: QUOTE, author: { login: 'dana', association: 'CONTRIBUTOR' }, mergesThere: false })).toEqual([message('dana')]);
    const form = { place: 'form', text: QUOTE, isTicked: true, isForThisProject: true } as const;
    expect(consent({ ...form, author: { login: 'dana', association: 'NONE' } })).toEqual([message('dana')]);
    expect(consent({ ...form, author: owner }, { owner: { login: 'example-owner', isOrganization: true } })).toEqual([message('example-owner')]);
  });

  it('C3 is a warning when someone who merges PRs there is not shown as a maintainer', () => {
    const [finding] = checkConsent(load(), repoFacts(), { place: 'comment', text: QUOTE, author: { login: 'dana', association: 'CONTRIBUTOR' }, mergesThere: true });
    expect(finding).toMatchObject({ severity: 'warning', message: "GitHub doesn't show dana, who agreed, as a maintainer. They did merge PRs in the project." });
  });

  it('C4 scope', () => {
    const only = load(edit(TORAH_PROJECT, 'consent:\n', 'consent:\n  only_label: help wanted\n'));
    const at = { file: 'x' };
    expect(checkConsentScope(only, issueFacts({ labels: ['Help Wanted'] }), at)).toEqual([]);
    expect(checkConsentScope(load(), issueFacts(), at)).toEqual([]);
    expect(checkConsentScope(only, issueFacts({ labels: ['bug'] }), at).map((f) => f.message)).toEqual([
      `${REPO} agreed only to issues labelled "help wanted", and this one doesn't have it.`,
    ]);
  });
});

describe('warnings about a project', () => {
  const warnings = (facts: Partial<RepoFacts>, license = mit) => projectWarnings(load(), repoFacts(facts), license, NOW).map((f) => [f.severity, f.message]);

  it('none, when all is well', () => {
    expect(warnings({})).toEqual([]);
  });

  it('what Sagi should look at', () => {
    expect(warnings({ pushedAt: '2026-06-20T00:00:00Z' })).toEqual([['warning', 'Nothing was pushed to the project in the last 6 months.']]);
    expect(warnings({}, { text: `${MIT}\nThe book texts are not covered.`, other: null })).toEqual([
      ['warning', 'The license file contains more than the MIT text: The book texts are not covered.'],
    ]);
    expect(warnings({}, { text: MIT, other: 'Apache License' })).toEqual([['warning', 'The project also has another license: Apache License.']]);
  });
});
