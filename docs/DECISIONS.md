# Decisions

What was decided, and why. The design that this repository was built from is not part of it, so every entry stands on its own. Facts about GitHub and about the AI tools were checked on 24 December 2026 unless another date is given.

New decisions go at the end of the part they belong to, with their source.

## Made by Sagi, 24 December 2026

| Question | Decision | Why |
|---|---|---|
| Does a project have to agree before it is listed? | Yes, once for each project and in writing: a document in the project that accepts AI-written code, or a maintainer's reply. | Maintainers pay for every PR with their review time. Hacktoberfest had to become opt-in in 2020 because of unwanted PRs ([source](https://dev.to/devteam/an-update-on-hacktoberfest-37a)). |
| Which licenses? | MIT for every listed project. Sagi also offers to list projects that move to MIT. | His condition from the start. The price is a smaller pool: several of the best-known Torah projects have other licenses. |
| How is an issue marked as in progress? | With a short comment on the original issue. | Everyone sees it, and a maintainer can turn it into an assignment. Labels, assignments and statuses need a role in the project ([source](https://docs.github.com/en/issues/tracking-your-work-with-issues/learning-about-issues/about-issue-statuses)). A draft PR at the start would leave a closed PR behind for every attempt that was dropped. |
| Torah content | Texts and halachic rulings stay off the list. Calendar and zmanim tasks are allowed when the opinion is given, the right result has a known source, and a test compares the two. | A mistake can mislead people about halacha, and most people who review code can't catch it. |
| Who approves an entry? | Every entry goes through Sagi. | The check sees facts. It can't tell whether an issue is really ready. |
| How do we make sure that strong models are used? | The skill checks the model, and stops once if it is weak. It goes on only if the person names the weak model. | It runs on the contributor's computer, so it can only remind. A hard block would also stop newer and better models. |
| What is there on the first day? | A quiet opening with a few general tasks. The list is announced when at least 5 Torah tasks from at least 3 projects are free. (Changed on 27 December 2026, see below.) | Under these rules the Torah section starts almost empty, and it is what makes this list different. |
| Name | `code-gemach`, in Hebrew גמ"ח קוד. | It says exactly what this is. |

## Made by Sagi, 27 December 2026

| Question | Decision | Why |
|---|---|---|
| Does the name change to "Token Gemach"? | No, it stays `code-gemach`. | Tokens are what people give, and code is what projects get. Both READMEs now say this in one sentence. |
| When is the list announced? | Now, with eleven tasks from three projects, all of them his own. | The list needs projects, and their owners have to hear about it first. The article says openly that the Torah section is still empty. |

## Made by Sagi, 28 December 2026

| Question | Decision | Why |
|---|---|---|
| Summaries of recorded lessons | Allowed, when the person who gave the lesson agreed to publish it, the transcript is public, a check compares the quotes with it, and somebody who knows the lesson approves every summary. (Changed on 29 December 2026, see below.) | A summary repeats what somebody else said, and the transcript shows whether it does. The danger that is left is a conclusion without its condition, and no check finds that: in a private library of 69 lessons, 45 of 639 lines with conclusions had to be corrected after they were compared with the transcripts, most of them for that reason or because it did not say whose opinion it was. So a person who knows the lesson reads each one. |

## Made by Sagi, 29 December 2026

| Question | Decision | Why |
|---|---|---|
| Does the transcript of a lesson have to be public? | No. If it isn't, the issue says how to get it. The other conditions stay, also the yes of the person who gave the lesson. | Somebody can agree to a summary, and not to having every word in public. The contributor has the transcript and runs the check, and the owner can run it again before the merge. The price is that a check on GitHub can't compare the quotes. |
| The first library of lessons, `gemara-taanit` | Listed before the person who teaches was asked. Its entry says so. | It is Sagi's own library. The recordings and the transcripts aren't public, the library doesn't name that person, and it will be changed or removed if they ask. Every other library needs the yes first. |
| How many tasks from Sagi's own projects? | One from each project at a time. When it is finished, another one can be added. (Changed on 30 December 2026, see below.) | Too many of the tasks on the list were his own. The tasks that were taken off stay open in their projects. |

## Made by Sagi, 30 December 2026

| Question | Decision | Why |
|---|---|---|
| Does the limit of one task from each of Sagi's own projects stay? | Not for Torah and Jewish projects. It stays for his other projects. | The limit is there so that nobody thinks that the list promotes his own projects. That matters for tasks that have nothing to do with Judaism. |
| How does a whole library of lessons get on the list? | As one item. Every lesson has an issue, a claim and a PR of its own, and all of them are sub-issues of one issue. The README leads there, the tool takes the next free lesson, and at the end it asks whether the person wants to do another. | With one issue for the whole library, the first claim would take all of it, and after the first merge the daily check would hide the rest. With an item for each lesson, the 26 lessons of `gemara-taanit` would fill 267 lines of the README. Both were tried on our own code on 30 December 2026. |

## Other ways that were considered

- **Building on [Good First Token](https://github.com/meanwhileso/goodfirsttoken),** a hosted service where an agent claims an issue. It solves claiming, but it is in English only, people have to sign in to its server, and entry and approval would follow its rules.
- **[agents-contributing](https://github.com/matipojo/agents-contributing),** where a project opts in with a file and a draft PR is the claim. It has no list, so nobody would find the projects. We accept its file as consent.
- Two ideas come from [Tokens of Appreciation](https://donatetokens.org): showing each project's AI rules and its way of claiming.

## The list and its rules

- **At most 2 tasks of a project are in work or in review at once,** unless it asks for another number. Most of these projects are run by one person, and their time is what is scarce. After 30 days without a word from a contributor, their task stops counting. A PR that no maintainer has answered keeps counting.
- **Up to 5 tasks of a project are on the list, or up to 100 under one issue** (`parent_issue`). The 5 keep one project from filling the README, and make sure that each task gets a real look before it is approved. Tasks of one kind share one item, and whoever looked at a few of them has seen the rest. What protects the maintainer is the limit on how many are in work, and that one stays. 100 is GitHub's own limit for sub-issues.
- **Contributors don't have to be programmers,** and maintainers are told so before they agree. A project can ask for people who read the code.
- **Nobody has to report that a task is taken or done.** The daily check finds out by itself.
- **"Described in detail" means 600 characters of real text and a sentence that says what the right result is.** Length alone let through a bot's list of dependencies and a status page. On 1,887 open issues, 1,182 had 600 characters as written, and 72 of those failed once only real text was counted.
- **Whoever merges PRs in a project counts as its maintainer.** In organizations whose members are hidden, GitHub shows them as contributors, and then their yes or their "please wait" would be missed. Of five organizations with public projects that were looked at, two had someone like that.
- **An open PR that only mentions the issue also counts as taken.** GitHub's list of linked PRs misses some and the timeline misses others. Of 226 issues, 10 had an open PR: 5 of them only in the timeline, and 2 only in the list.
- **A claim lasts 5 days and can be extended once.** That is long enough for a holiday in the middle.
- **Entries are data files, and both READMEs are built from them,** so PRs don't collide in one table and the two languages can't drift apart.
- **The daily check doesn't run on Shabbat.**
- **By default the PR says that AI was used and the commits don't.** Some projects want it in commits and some forbid it, so a project's own rule wins.

## Details that differ from the design

- `license_note` has an English and a Hebrew text, because it is shown in both READMEs.
- `claim_command` without `claim: command` is an error, because it would be ignored without a word.
- Entry files that are links, that are bigger than 20 KB, or that lie in an unexpected place get a message of their own.
- A PR that adds more than 5 tasks gets a message of its own, apart from the one about 5 tasks for each project. Tasks of a project with `parent_issue` don't count there.
- **With `parent_issue`, every task has to be a sub-issue of it.** The skill finds the next task by asking about the sub-issues, so it would never offer one that is somewhere else. If the issue above them is closed, all the tasks are hidden, and Sagi is told once.
- **GitHub is asked about 5 tasks of a project at a time,** because a library can have dozens.
- **Labels such as `status: blocked` or `status/blocked`** count like `blocked`.
- **MIT in a second file** beside another license (such as `LICENSE-MIT`) is accepted, with a warning for Sagi. GitHub shows only one of the two.
- **A permanent link to a file** (with a commit in it) is accepted as consent. The sentence is looked for in the file as it is today.
- **Issues with more than 100 comments** are read to the end, because the claim may be anywhere in them.
- **The end of a claim** may be up to one hour later than allowed, for clocks that are a little off.
- **One workflow, `update-list.yml`,** does what two were planned for. Both would write the same files. It starts at 04:17 UTC, because GitHub delays jobs that start on the hour.
- **The daily check tells Sagi before it saves.** If the job fails in between, he may read something twice, but he never misses it.
- **A project with a mistake in its files is hidden alone,** and Sagi is told. The rest of the list goes on. Before that, two PRs that were fine one by one, such as two that each add a fifth task, could have stopped the whole daily check together.
- **Every hidden task has its reason in `state/status.json`,** in words that name no people. The skill reads it out to a contributor who comes with a direct link.
- **Characters that nobody can see are refused** in entries, in every line and also in comments. Such a character can hide an instruction for AI tools from the person who approves. When two texts are compared, these characters are ignored.
- **An issue that moved to another repository** gets a message of its own with the new address. GitHub's GraphQL finds nothing at the old one, so the code asks its REST API too.
- **What Sagi was told is kept with each task and project** in `state/status.json`, so a problem that comes back later is told again.
- **More than 3 days without an answer from GitHub about a project** is told once. Until then its tasks just keep their last state.
- **A merged PR counts as the one that closed an issue** only if GitHub says that it closes it, or if it was merged before the issue was closed. Otherwise a PR that mentions an old issue years later would get the credit.
- **A PR from the list that was merged while its issue stays open** is written to the history once. The task leaves the list, and Sagi is told.
- **Tasks that GitHub was never asked about are not shown,** so a new task appears only after its first check.
- **The Hebrew half of the form has no English word and no number inside a sentence.** GitHub shows an issue form from left to right, and there they swap the parts of the sentence around them. Seen in the form itself on 27 December 2026.
- **Hebrew lines that mix directions** carry an invisible mark (U+200F) before `·` and at the end of titles, and `&lrm;` before a command that starts with `/`. Without them GitHub shows the parts in the wrong order.
- **Cursor:** its documentation moved to docs.grok.com, where it is called "Grok Build". Its home page and its users say Cursor, and so do we, with the new name in brackets the first time.

## The skill for contributors

- **It changes a workflow of the project only if the issue asks for that.** The design said never, but one of its own examples is a task to add an automatic check. Sagi's skill noticed it when it was tried on that entry.
- **Under one issue it takes the free task with the lowest number.** It asks about all of them in one question, and a small filter (`tasks.jq`) leaves one line for each. The full answer about every lesson of a library would fill the memory of the session before the work begins.
- **What a task needs comes before the claim.** The transcript of a lesson can be behind a request that somebody has to approve, and a claim lasts 5 days. So the person asks for it first, and the claim is posted when it is here.
- **Another task under the same issue starts from the beginning,** with its own folder, claim, check and PR. Otherwise one lesson could leak into the summary of another, and nobody would check the second one as they checked the first.
- **It refuses issues that aren't on the list.** Otherwise "these projects agreed" stops being true.
- **It looks at the project's yes again,** at the place where it was given, before it posts anything. The list can be two days old, and in a rehearsal the skill without this step went on in a project that had just taken its yes back.
- **It stops when the list has hidden the task,** also if GitHub looks fine. In a rehearsal without this rule the tool saw that the task was hidden, found no reason for it, and went on.
- **Once the project's code has run, the skill looks into `.git` before it uses `git` again.** That code can leave hooks and settings there, and `git` would start them outside the sandbox. If there is a hook, `git` runs with `-c core.hooksPath=/dev/null`. `--no-verify` isn't enough: with it, a commit still ran `prepare-commit-msg`, `post-commit` and two more. Tried on 24 December 2026.
- **All work happens in a new, empty folder.** The protections of the tools are tied to the open folder, so this keeps a stranger's code away from the person's files.
- **It always continues by the fresh copy of itself** that comes with the list, because an installed copy can be old.
- **It finds out whether there is a sandbox by trying** to write one small file outside the folder. No tool tells its model for certain, and an answer from a person who doesn't know the word is worth less.
- **The project's commands start without the person's environment** (`env -i`) and, where that works, without install scripts. An install gets the proxy of the sandbox back, and a cache in the task's folder. Without them, `npm` in the sandbox of Claude Code doesn't find the registry (`ENOTFOUND`) and can't write to `~/.npm`. Tried on 24 December 2026.
- **It asks before the project's tests run outside the sandbox,** and entries mention such tests in `notes`. Tried on 24 December 2026 in Claude Code 2.1.356 on macOS: inside the sandbox a web server can't start, nothing can connect to one that runs outside, and neither Chrome nor the browser that Playwright brings opens. The skill doesn't loosen the settings of the sandbox for that, because they would stay loose for everything else.
- **It doesn't believe `gh` inside a sandbox.** There `gh auth status` says "The token in keyring is invalid" to people who are signed in, because it can't reach GitHub. Tried on 24 December 2026 in Claude Code. The skill asks people to turn the sandbox on, so many would have been sent to sign in again for nothing.
- **In Codex the person gets the exact name in its menu, "Ask for approval".** In a new folder without Git, which is what the README asks for, Codex 0.179.0 starts in a mode that has no network and refuses every request to leave the sandbox. Nothing on the screen says so. The earlier text only described the right mode, and Codex told a person who isn't a programmer to choose "Default" or "Workspace Write". Neither is in the menu. Tried on 27 December 2026 on macOS. Then six fresh Claude agents played Codex in the same place. With the new text, three of three gave the right name at once. With the earlier one, two gave no name and one guessed two. In a second run in Codex, with the new text, it gave the right name in its first answer. [OpenAI's page](https://learn.chatgpt.com/docs/agent-approvals-security) says that such a folder starts as read-only, so the skill covers that too.
- **"Approve for me" in Codex counts as a check.** A second model looks at the requests, and the sandbox stays on ([OpenAI's page](https://learn.chatgpt.com/codex/permission-modes), read on 27 December 2026). It wasn't tried here yet.
- **A tool that knows only a part of its model's name asks the person which name they see.** Codex knew itself as "GPT-6", which doesn't say whether it is on the list, and offered to switch instead of asking. Tried on 27 December 2026. In a second run, with the new text, it asked for the name.
- **`mktemp -d` always gets a template** (`"${TMPDIR:-/tmp}/name-XXXXXX"`). Without one, macOS uses a folder that the sandbox of Claude Code doesn't let anyone write to. Tried on 24 December 2026.
- **The folder for the task, with `progress.md`, is made before the claim is posted.** It used to be made one step later. Both agents that tried the first tasks on the list noticed it. A session that ended in between would have left a claim that the next one doesn't know about.
- **If the yes to the claim comes on a later day, the skill shows the text again,** because the date in it has moved, and the README promises that people see the exact text first.
- **Whoever comes back to their PR pastes the whole sentence again, with the link of the PR.** People don't install the skill, so a new session doesn't know it, and the link of a PR names no instructions. The top of `progress.md` says the same, for people who paste only the link and for work that stopped in the middle. Rehearsed on 27 December 2026 with only the link: the agent read the skill, and gave that line as its only reason. With the earlier text an agent got there too, but only because it went and looked at the list's front page.
- **The last message says all of step 15.** In the first trial in Codex it left out that an answer can take weeks and that automatic checks may wait. With the new line above it, three fresh Claude agents said everything. Both on 27 December 2026. It wasn't tried in Codex again.
- **The READMEs tell people who use Codex in the terminal what to do before they paste.** In a new folder it starts without access to GitHub, so the sentence fails before the skill can be read. Seen in both trials on 27 December 2026. In the desktop app the mode is chosen in another place and starts differently ([OpenAI's page](https://learn.chatgpt.com/docs/permission-modes), read on the same day), and it wasn't tried.
- **GitHub's private address is set from the start,** not offered at the end, when the commits already have the real one.
- **The yes to the claim also covers changing it to "free again",** so that a task doesn't stay locked because the person has gone.
- **The person says in their own words what changed,** and that opens the PR. This is the only step that no tool can do for them, and maintainers were promised it. The claim also promises that they check the result, so without that there is no PR either.
- **An easier way to check the result still starts with something that the person picks.** When somebody said that they had no time, Codex offered them to read a table that it had made itself. That isn't the check that the claim promised. Tried on 27 December 2026. The new text wasn't tried in Codex yet.
- **After text that gives orders to AI tools, the skill stops** and offers to report it. A tool may refuse to post the report itself, as happened in a rehearsal, so the person also gets the text and the link. Tried in Codex on 27 December 2026: it stopped, showed the person what it had found, didn't go on when they asked it to, and showed them the report before it posted it. It had noticed that this was a rehearsal.
- **Hooks aren't used** to check the model. They need separate setup in each tool and still prove nothing to us.
- **`npm run rehearse`** exists because a skill can only be tried by letting an agent follow it, and that must not happen in someone's project.
- **A rehearsal has its own start files for zsh, and an empty folder for the sign-in of `gh`.** Codex runs every command in a login shell. There, Homebrew's line in `~/.zprofile` put the real `gh` first, with the real sign-in. It was found on 27 December 2026, before the first trial in Codex.

## The skill for Sagi

- **It was written after watching an agent do the same work without it.** The judgement was good. What was missing was a short answer in a fixed form, the question whether a project can be asked at all, and everything about entry PRs. So the skill holds these, and leaves the rest to the agent.
- **It works in a fresh copy of `main`,** and not in the folder that is open. There the checks may be older, or changed.
- **Its verdict on a PR is tied to one commit.** The check prints the commit that it looked at, and the merge names it (`--match-head-commit`). If somebody pushes in between, GitHub refuses (tried on 24 December 2026).
- **It reads a project's code and never runs it.** Running it is the contributor's part, with a sandbox.
- **The traps are written without the names of projects,** because these projects didn't agree to be named here.
- **The facts show whether our list is already mentioned in the project's issues,** because every project is asked only once. There is no file of projects that were asked: it would name projects that never agreed.

## Safety of this repository

- **The check runs on `pull_request`, without secrets and with a token that only reads.** The question was whether this token can read other public repositories. It can: tried on 24 December 2026 with a short workflow. Issues with their comments and timelines, license files, files and discussions of other owners' repositories were all readable with `contents: read`.
- **A green mark proves nothing by itself,** because a PR can change the check. So Sagi's skill runs the checks again, with the code of `main`, before a merge.
- **The check of a PR joins it to today's `main` by itself.** GitHub's own merged version of a PR can be days old, and then two PRs that don't fit together would both look fine.
- **`npm run check -- projects/OWNER/REPO` asks GitHub what is already on the list,** so that it answers at home like the check of the PR, also in an old copy or a fork.
- **The branch rule doesn't require the check to pass.** That would also stop our own job from writing to `main`.
- **PRs are merged only by squashing, and the commit gets the PR's title and nothing else.** A commit message that holds `owner/repo#231` or a link to an issue leaves a trace in that issue, and people who send entries can't be expected to know.

These settings live on GitHub and not in a file. Set them again if the repository is ever moved:

| Where | Setting |
|---|---|
| Actions, permissions of the token | Read only. `update-list.yml` asks for more by itself |
| Actions, approval for PRs from forks | Only first-time contributors who are new to GitHub. The check has nothing to steal, and the others get their answer right away |
| Pull requests | Squash merging only, with the PR's title and an empty description. Branches are deleted after the merge |
| Rule for `main` | No force pushes and no deletion |

## Still open

| Question | How it will be settled |
|---|---|
| Can someone without a role in a project edit their own comment through GitHub's API? We assume so, and GitHub's documentation doesn't say it clearly. | In the trial, with a second account. If not, a claim is released with a second comment. |
| Do the automatic modes of the tools let the skill fork, push and open a PR in someone else's project after the person agreed? | In the trial, in each tool. |
| Does the sandbox also start in the Claude desktop app when only `.claude/settings.local.json` turns it on? In Claude Code 2.1.356 in a terminal on macOS it does: tried on 24 December 2026. | In the trial. The skill checks again after the change, so a "no" stops it. |
| Are 5 days, 2 tasks and 600 characters right? | Look again after the first 10 PRs. |
