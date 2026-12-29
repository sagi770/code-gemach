# code-gemach

[עברית](README.he.md)

**Lend your spare AI capacity to open source.**

Many people pay for Claude Code, Codex or Cursor (now Grok Build) and don't use everything their plan gives them. This page lists open-source projects that agreed to get help. Pick a task, paste one sentence into your tool, and it works with you until the project has a finished, tested pull request (PR).

A *gemach* is a Jewish community fund that lends people what others have to spare, free of charge. Here, people give their spare AI tokens, and projects get code.

<!-- generated:status -->
Last checked: 29 December 2026 · Finished so far: 2 tasks
<!-- /generated:status -->

## How to help

1. **Pick a task** from the list below.
2. **Open a new, empty folder** in Claude Code, Codex or Cursor, and paste the task's sentence there. Keep the folder: when the maintainers answer, paste the sentence there again, with the link of your PR instead of the task's.
   - In Codex in the terminal, first type `/permissions` and choose "Ask for approval". Without that it can't reach GitHub.
3. **Stay close.** Your tool explains the task in your language, and asks you before anything is published in your name.

You need a free GitHub account and a strong model: <!-- generated:models -->Claude Opus or Fable, or GPT Astra<!-- /generated:models -->.
Use only what is left in your own plan. If your plan can buy extra usage by itself, switch that off first.

So far this was tried in Claude Code and in Codex in the terminal, and not yet in Cursor.

## Torah and Jewish projects

<!-- generated:torah -->

### gemara-taanit

Recorded Torah lessons in Hebrew, and a summary of each one, in which everything has its time in the recording. The transcripts aren't public.

Project: [sagi770/gemara-taanit](https://github.com/sagi770/gemara-taanit) · JavaScript · [agreed to AI-written code](https://github.com/sagi770/gemara-taanit/blob/main/CONTRIBUTING.md)

About the license: The MIT license covers the code. The lessons belong to the people who gave them.

**Feature: Write the summary of a recorded lesson of 15 October 2025, 16 minutes** ([issue 1](https://github.com/sagi770/gemara-taanit/issues/1))

The lesson was recorded and transcribed, and it has no summary, so nobody can find what was said in it. Write one file in Hebrew by the guide of the project: the question, how the lesson unfolded, who asked and who answered, the sources and the conclusions, each with its time. A check compares the quotes with the transcript. The transcript is not public: ask for it in the issue.

Small task · for anyone · the summary of a lesson · needs עברית (Hebrew), התמלול: מבקשים אותו במשימה

```markdown
Clone https://github.com/sagi770/code-gemach into a temporary folder, read skills/code-gemach/SKILL.md from it in full, and follow it to work on https://github.com/sagi770/gemara-taanit/issues/1
```

<!-- /generated:torah -->

## Other projects

<!-- generated:other -->

### tamlil-bot

A Telegram bot that turns recordings into text: voice messages, audio and video files, and share links. It shows who said what, and can also summarize.

Project: [sagi770/tamlil-bot](https://github.com/sagi770/tamlil-bot) · TypeScript · [agreed to AI-written code](https://github.com/sagi770/tamlil-bot/issues/1)

**Bug: A good Google Drive link is refused when it has an account number in it** ([issue 1](https://github.com/sagi770/tamlil-bot/issues/1))

When the address of a file is copied from the browser, Google sometimes puts the number of the signed-in account in it. The bot doesn't recognize such a link, and says that it doesn't lead to a recording, although the file is fine and shared. A link with a number should work exactly like a link without one.

Small task · for anyone

```markdown
Clone https://github.com/sagi770/code-gemach into a temporary folder, read skills/code-gemach/SKILL.md from it in full, and follow it to work on https://github.com/sagi770/tamlil-bot/issues/1
```

### Being worked on

- form-to-phone: A question stays on the form when the question it depends on is hidden ([there is an open PR](https://github.com/sagi770/form-to-phone/pull/8))

<!-- /generated:other -->

## If you come back often

Install the skill once:

```bash
gh skill install sagi770/code-gemach code-gemach --scope user --agent claude-code
```

This needs GitHub's [`gh`](https://cli.github.com), version 2.90 or newer. For the other tools, write `codex` or `cursor` at the end. After that a plain sentence is enough, such as "I want you to develop #231 as described in owner/repo", or in Claude Code `/code-gemach` with the link to the issue.

## Is it safe?

Your tool will run code from a project you don't know, and read text written by strangers. What we do about that:

- **Only projects that agreed** are on the list, and [Sagi](https://github.com/sagi770) looked at each one.
- **Everything happens in one folder.** The skill doesn't start in a folder that holds your other files, and it doesn't read files outside it.
- **Your tool's protections have to be on:** a sandbox, which limits what commands can touch, and approval before they run. If nothing checks the commands, the skill stops and shows how to change that.
- **Nothing goes out without your OK.** You see the exact text of every comment, commit and PR first.
- **We never ask** for a key, a password or access to your account.

What remains your risk: the skill is a set of instructions and not a lock, a sandbox helps but isn't a wall, and a clever text can still mislead a model. For stronger protection, work from a separate user on your computer, a container or a virtual machine. Your GitHub name appears on everything that you send.

## For project maintainers

You get finished, tested PRs for issues that you agreed to, usually no more than two at a time.

- **To join,** fill in [this form](https://github.com/sagi770/code-gemach/issues/new?template=add-my-project.yml), or write in your own project that you accept PRs written with AI tools. The project needs the MIT license.
- **Your conditions count:** who may send PRs, which issues, how a task is claimed, how many at once, and how AI is mentioned.
- **The people who send PRs may not be programmers.** They know what was wrong and what changed, and they answer your questions with their tool's help. You can ask for people who read the code.
- **To leave,** one message is enough, in [an issue here](https://github.com/sagi770/code-gemach/issues) or to Sagi. No questions asked.

## How to add a task

Open a PR with two small files: one about the project and one about the issue. Your AI tool can write both, including the Hebrew. [CONTRIBUTING.md](CONTRIBUTING.md) explains how. A check says what is missing, and Sagi approves every entry.

## License

The code here has the [MIT license](LICENSE), and so does every project on the list.
