# Contributing

- **To do a task from the list,** start from the [README](README.md). You don't need this page.
- **To add a project or a task,** read on.
- **To change the code or the texts here,** go to [the last part](#changing-this-repository).

You can leave the work to your AI tool. It talks with you in your language, writes the files, including the Hebrew, and runs the checks. Paste this:

```text
Add https://github.com/OWNER/REPO/issues/NUMBER to the list in https://github.com/sagi770/code-gemach, the way its CONTRIBUTING.md says.
```

## What we list

**A project** that

- has the MIT license, in a license file,
- agreed in writing to PRs that were written with AI tools ([how](#how-a-project-agrees)),
- is public, takes PRs from everyone, and had something pushed in the last 12 months.

**A task** that is an open issue in the project's own repository, and that someone could start on today:

- It is described in detail, with at least 600 characters of real text. Template headings, quoted lines, images and links don't count.
- The issue, or a maintainer's comment in it, says what the right result is.
- Nobody is working on it, there is no open PR for it, and no label says that it isn't ready.
- Someone from outside the project can do it, without keys, paid accounts, or decisions that belong to the owner.
- If it is a feature that someone outside the project asked for, a maintainer said yes to it in the issue.

A project can have up to 5 tasks on the list, and one PR can add up to 5. If a project has many tasks of one kind, such as the lessons of a library, its owner can put them all under one issue, as [sub-issues](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/adding-sub-issues). Then up to 100 can be listed, and the README shows them as one item (`parent_issue`, below).

**Torah content.** We don't list changes to the text of Torah sources, including vowels, punctuation, translations and digitized books, and we don't list anything that decides or rewords halacha. This holds also for what looks like a plain typo. Two kinds of tasks are welcome:

- **The calendar and zmanim,** when the issue says which opinion to follow (or none is involved), a known source has the right result, and the PR can have a test against that source.
- **The summary of a recorded lesson,** when the person who gave the lesson agreed to publish it, its transcript is public or the issue says how to get it, a check in the project compares the quotes with the transcript, and somebody who knows the lesson approves the summary before it is published. The summary tells who said what, with every condition that came with it. It isn't a ruling, and it doesn't change the words of a source.

## How a project agrees

One of these is enough:

1. A file in the project, or in its owner's `.github` repository, that accepts code written with AI. An `AGENTS-CONTRIBUTING.md` file counts.
2. An issue, a PR or a discussion in the project, or a comment in one, written by a maintainer.
3. Our ["Add my project" form](https://github.com/sagi770/code-gemach/issues/new?template=add-my-project.yml), sent from the account that owns the repository. If an organization owns it, use one of the other two.

A good answer looks like this: "You can list this project. PRs written with AI are fine if the person who sends them checked the result and can say what changed." An answer that doesn't mention AI isn't enough.

Ask once, in one place. No answer means no.

**If the project isn't MIT,** its owners can move it, and then everyone who wrote code in it has to agree. [Open Source Guides](https://opensource.guide/legal/) explains what that takes. A version that was released under MIT stays under MIT.

## The two files

Put free text on its own line after `>-`, as in the examples. Then quotation marks, colons and `#` need no special treatment.

You don't need to know Hebrew. Your tool drafts it, and Sagi corrects it before he approves. The style is plain: short sentences, no wording that addresses only men or only women, and names of projects and code in Latin letters.

### `projects/OWNER/REPO/project.yml`, once for each project

```yaml
repo: example-owner/hebrew-dates
section: torah
what:
  en: >-
    Reads Hebrew dates the way people write them (Hebrew letters, English
    spelling, Rosh Chodesh) and turns them into a day, a month and a year.
  he: >-
    קורא תאריכים עבריים כמו שאנשים כותבים אותם (באותיות עבריות, בתעתיק
    לאנגלית, ראש חודש) והופך אותם ליום, לחודש ולשנה.
consent:
  url: https://github.com/example-owner/hebrew-dates/issues/2#issuecomment-1
  quote: >-
    You can list this project. PRs written with AI are fine if they come with a test.
```

| Field | What to write |
|---|---|
| `repo` | `owner/name`, spelled as on GitHub. |
| `section` | `torah` or `other`. You suggest, Sagi decides. |
| `what.en`, `what.he` | What the project does and for whom, for someone who has never heard of it. 40 to 200 characters. |
| `consent.url` | The link to the place where the project agreed. |
| `consent.quote` | The exact sentence there that says yes. 15 to 300 characters. |

The rest is only for projects with rules of their own:

| Field | What to write |
|---|---|
| `consent.only_label` | The project agreed only to issues with this label. |
| `claim` | How someone takes a task: `comment` (a comment on the issue, which is what happens without this field), `assign-first` (they wait until a maintainer assigns them) or `command` (a bot assigns whoever writes a certain comment). |
| `claim_command` | With `claim: command`: that comment, exactly, such as `/assign`. |
| `for` | `developers`, when the project wants only people who read and understand the code. Otherwise `anyone`. |
| `max_active` | How many of its tasks may be in work or in review at once. 2 without this field, and 5 at most. With 0 the project takes a break. |
| `parent_issue` | Only for many tasks of one kind: the full link to the issue that they are all sub-issues of. The README shows one of them and leads to this issue. A contributor's tool takes the next one that is free, and offers another at the end. |
| `ai.disclosure` | Where AI is mentioned: `pr` (what happens without this field), `pr-and-commits` or `nowhere`. |
| `ai.commit_trailer` | With `pr-and-commits`: the line that the project wants, such as `"Assisted-by: {tool} ({model})"`. |
| `ai.pr_text_by` | `contributor`, when the project wants PR texts in the person's own words. Otherwise `either`. |
| `license_note.en`, `license_note.he` | What the license doesn't cover, such as the texts of books. |
| `notes` | What a contributor's tool could easily miss: rules of the project, or tests that start a web server or a browser, because a sandbox usually blocks both. Up to 300 characters. |

### `projects/OWNER/REPO/issue-NUMBER.yml`, one for each task

```yaml
issue: https://github.com/example-owner/hebrew-dates/issues/1
kind: bug
title:
  en: Dates in Adar I and Adar II come out on the wrong day
  he: תאריכים באדר א׳ ובאדר ב׳ יוצאים ביום הלא נכון
summary:
  en: >-
    When the month is written with a geresh, as in אדר ב׳, the program counts
    the last letter as part of the day. ט״ו אדר ב׳ comes out as 17 Adar instead
    of 15 Adar II. Without the geresh it already works.
  he: >-
    כשכותבים את החודש עם גרש, כמו אדר ב׳, התוכנה סופרת את האות האחרונה כחלק
    מהיום. התאריך ט״ו אדר ב׳ יוצא י״ז באדר במקום ט״ו באדר ב׳. בלי הגרש זה
    כבר עובד נכון.
expected_quote: >-
  the same results returned for `אדר א` and `אדר ב` without a geresh
size: small
touches: calendar
calendar:
  opinion: >-
    None is involved. This is reading a written date, not calculating a time.
  source: >-
    A known calendar library that writes the spelling that fails today.
  test: >-
    For every day of Adar I and Adar II in 5784, the text that the library
    writes is read back as the same day and month.
```

| Field | What to write |
|---|---|
| `issue` | The full link to the issue. |
| `kind` | `bug` or `feature`. |
| `title.en`, `title.he` | What is wrong, or what will be new, in plain words. Up to 90 characters. |
| `summary.en`, `summary.he` | What happens today and what should happen, for someone who doesn't know the project. 60 to 400 characters. |
| `expected_quote` | The exact words, from the issue or from a maintainer's comment in it, that say what the right result is. 20 to 300 characters. If there are none, the issue isn't ready. |
| `size` | `small` (one or two files), `medium` (several files in one part of the project) or `large` (several parts). It tells people whether the task fits what is left in their plan. |
| `touches` | `calendar`, when it has to do with the Jewish calendar or zmanim. `lesson`, for the summary of a recorded lesson. Otherwise `none`. |
| `calendar.opinion`, `calendar.source`, `calendar.test` | Only with `touches: calendar`, and then all three: which opinion the issue asks for or why none is involved, where the right result is known from, and how a test compares the two. |
| `lesson.permission`, `lesson.check`, `lesson.approver` | Only with `touches: lesson`, and then all three: who agreed to publish the lesson and when, the command that compares the summary with the transcript, and who reads the summary before it is published. |
| `needs` | Only if there is something: what a contributor must have besides a computer and the tool, such as `[Windows]` or a transcript that isn't public. |
| `unrelated_prs` | Only if there are any: numbers of PRs that mention the issue but don't solve it, such as `[14]`. Explain them in your PR. |

`what`, `title` and `summary` appear in the README, so they are plain text, without links or Markdown.

## Checking and sending

With [Node](https://nodejs.org) 22 or newer, and GitHub's [`gh`](https://cli.github.com) signed in to your account:

```bash
npm ci
npm run check -- projects/OWNER/REPO
```

This runs what the check on your PR will run, and says what is missing. Then open a PR with nothing but these files. The READMEs and `state/` are written automatically.

**What happens next.** The check answers within minutes. When everything it can check is fine, Sagi reads the issue, and that can take a few days. After he approves, the task appears in both READMEs by itself.

From then on we look at every task once a day, except on Shabbat. A task that someone works on shrinks to one line, a task that was dropped comes back in full, and a finished one is removed. Nobody has to tell us.

## Leaving the list, or changing an entry

- **A maintainer can take the project off** with one message in [an issue here](https://github.com/sagi770/code-gemach/issues), or with a PR that deletes its folder. No reason is needed, and nobody will ask to list it again.
- **To change an entry** or to stop for a while (`max_active: 0`), open a PR that changes the file.

## Changing this repository

```bash
npm ci
npm run verify
```

`verify` runs lint, the types, the tests, and a check that all generated files are up to date. The tests don't use the network.

- `README.md` and `README.he.md` change together. They have the same structure, the same facts and the same links.
- The parts between `<!-- generated -->` marks, and the copies of the skills in `.agents/` and `.claude/`, are written by `npm run build`. Change the source and run it.
- After a change in the skill for contributors, try it with `npm run rehearse`. It makes a small GitHub on your computer, so no real project is touched.
- [CLAUDE.md](CLAUDE.md) explains how the code is built, and [docs/DECISIONS.md](docs/DECISIONS.md) says why things are as they are.
