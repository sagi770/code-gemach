# code-gemach

[עברית](README.he.md)

**Lend your spare AI capacity to open source.**

Many people pay for Claude Code, Codex or Cursor (now Grok Build) and don't use everything their plan gives them. This page lists open-source projects that agreed to get help. Pick a task, paste one sentence into your tool, and it works with you until the project has a finished, tested pull request (PR).

A *gemach* is a Jewish community fund that lends people what others have to spare, free of charge. Here, people give their spare AI tokens, and projects get code.

<!-- generated:status -->
Last checked: 27 December 2026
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

No task is free right now. Do you maintain a Torah or Jewish project? [You can add it here](https://github.com/sagi770/code-gemach/issues/new?template=add-my-project.yml).

<!-- /generated:torah -->

## Other projects

<!-- generated:other -->

### form-to-phone

Turns a paper form into a small web app that is filled in on a phone, step by step. It gives back the original form as a PDF, with the answers written on it.

Project: [sagi770/form-to-phone](https://github.com/sagi770/form-to-phone) · TypeScript · [agreed to AI-written code](https://github.com/sagi770/form-to-phone/issues/2)

**Bug: An amount typed with a decimal comma becomes a hundred times larger** ([issue 2](https://github.com/sagi770/form-to-phone/issues/2))

In a field for an amount of money, 1500,50 is read as 150,050. Nothing warns about it, and the wrong amount is written on the form that people sign and send. The number keypad of some iPhones has a comma and no point. A comma before the last one or two digits should count as a decimal point, and a comma in a wrong place should be refused.

Small task · for anyone

```markdown
Clone https://github.com/sagi770/code-gemach into a temporary folder, read skills/code-gemach/SKILL.md from it in full, and follow it to work on https://github.com/sagi770/form-to-phone/issues/2
```

**Bug: A question stays on the form when the question it depends on is hidden** ([issue 3](https://github.com/sagi770/form-to-phone/issues/3))

A form can show a question only after a certain answer. When an earlier answer is changed, the next question disappears, but the one after it stays. Then an old answer is written on the form, or the form can't be finished because an answer is missing. An answer should count only while its question is shown.

Medium task · for anyone

```markdown
Clone https://github.com/sagi770/code-gemach into a temporary folder, read skills/code-gemach/SKILL.md from it in full, and follow it to work on https://github.com/sagi770/form-to-phone/issues/3
```

**Bug: When too many files are picked, the extra ones disappear without a message** ([issue 4](https://github.com/sagi770/form-to-phone/issues/4))

A question that asks for documents can have a limit, such as two files. When three photos are picked together, the third one is dropped, and nothing on the screen says so. A form can be sent without one of its pages, and nobody knows. Every file that was left out should be named in a message.

Small task · for anyone

```markdown
Clone https://github.com/sagi770/code-gemach into a temporary folder, read skills/code-gemach/SKILL.md from it in full, and follow it to work on https://github.com/sagi770/form-to-phone/issues/4
```

**Bug: When a Word form is read, some cells, rows and options are skipped** ([issue 5](https://github.com/sagi770/form-to-phone/issues/5))

A script reads a Word form, and the phone app is built from what it prints. Forms for the computer often have boxes to type in and drop-down lists, called content controls. The script skips cells and rows inside them, and the options of the lists, without a warning. So a question can be missing from the app. Nothing should be skipped.

Small task · for anyone · needs Python 3

```markdown
Clone https://github.com/sagi770/code-gemach into a temporary folder, read skills/code-gemach/SKILL.md from it in full, and follow it to work on https://github.com/sagi770/form-to-phone/issues/5
```

### tamlil-bot

A Telegram bot that turns recordings into text: voice messages, audio and video files, and share links. It shows who said what, and can also summarize.

Project: [sagi770/tamlil-bot](https://github.com/sagi770/tamlil-bot) · TypeScript · [agreed to AI-written code](https://github.com/sagi770/tamlil-bot/issues/1)

**Bug: A good Google Drive link is refused when it has an account number in it** ([issue 1](https://github.com/sagi770/tamlil-bot/issues/1))

When the address of a file is copied from the browser, Google sometimes puts the number of the signed-in account in it. The bot doesn't recognize such a link, and says that it doesn't lead to a recording, although the file is fine and shared. A link with a number should work exactly like a link without one.

Small task · for anyone

```markdown
Clone https://github.com/sagi770/code-gemach into a temporary folder, read skills/code-gemach/SKILL.md from it in full, and follow it to work on https://github.com/sagi770/tamlil-bot/issues/1
```

**Bug: Times disappear from a long transcript when more than one person speaks** ([issue 2](https://github.com/sagi770/tamlil-bot/issues/2))

A long transcript comes as a text file, with the time in the recording next to every paragraph. When more than one person speaks, only the first paragraph of each turn has a time. In a lesson of an hour with one question at the end, there are hardly any times left, and it is hard to find a place in the recording. Every paragraph should have its time.

Small task · for anyone

```markdown
Clone https://github.com/sagi770/code-gemach into a temporary folder, read skills/code-gemach/SKILL.md from it in full, and follow it to work on https://github.com/sagi770/tamlil-bot/issues/2
```

**Bug: A long passage is sometimes cut in the middle of a word or a number** ([issue 3](https://github.com/sagi770/tamlil-bot/issues/3))

The bot divides a transcript into paragraphs. When people speak for a long time without ending a sentence, the cut can fall inside a word, such as "beauti" and "ful", or inside a number: 3.5 is cut after the point. A paragraph should be cut only between two words.

Small task · for anyone

```markdown
Clone https://github.com/sagi770/code-gemach into a temporary folder, read skills/code-gemach/SKILL.md from it in full, and follow it to work on https://github.com/sagi770/tamlil-bot/issues/3
```

**Bug: Pressing the summary button twice makes two summaries, and both cost money** ([issue 4](https://github.com/sagi770/tamlil-bot/issues/4))

Under a transcript there is a button that makes a summary with OpenAI. It stays there until the summary is sent, and another press makes a second summary. The owner of the bot pays for both, and both are sent. However many times the button is pressed, there should be one summary.

Medium task · for anyone

```markdown
Clone https://github.com/sagi770/code-gemach into a temporary folder, read skills/code-gemach/SKILL.md from it in full, and follow it to work on https://github.com/sagi770/tamlil-bot/issues/4
```

### tifzoret

Turns a list of words into a word-search puzzle in Hebrew that can be printed, with a solution page. It runs in the browser and is made for teachers and parents.

Project: [sagi770/tifzoret](https://github.com/sagi770/tifzoret) · HTML · [agreed to AI-written code](https://github.com/sagi770/tifzoret/issues/1)

**Bug: The closing line of an AI answer ends up in the puzzle as words** ([issue 1](https://github.com/sagi770/tifzoret/issues/1))

The site gives people a ready-made prompt for an AI tool, and they paste the answer back. The answer usually ends with a line such as "paste this on the site", and words from that line get into the puzzle. Only the words of the list should get in.

Small task · for anyone

```markdown
Clone https://github.com/sagi770/code-gemach into a temporary folder, read skills/code-gemach/SKILL.md from it in full, and follow it to work on https://github.com/sagi770/tifzoret/issues/1
```

**Bug: The random letters sometimes spell a word from the list a second time** ([issue 2](https://github.com/sagi770/tifzoret/issues/2))

The empty cells of a puzzle are filled with random letters, and sometimes these spell a word from the list again. A child who finds the second copy sees that the solution page marks another place. The random letters should never create a second copy.

Small task · for anyone

```markdown
Clone https://github.com/sagi770/code-gemach into a temporary folder, read skills/code-gemach/SKILL.md from it in full, and follow it to work on https://github.com/sagi770/tifzoret/issues/2
```

**Bug: The printed worksheet shows the answers if the solution was open on the screen** ([issue 3](https://github.com/sagi770/tifzoret/issues/3))

If you look at the solution and then print, the page for the pupils comes out with all the answers marked. That page should always come out clean, and the solution only on a page of its own, when it was asked for.

Small task · for anyone

```markdown
Clone https://github.com/sagi770/code-gemach into a temporary folder, read skills/code-gemach/SKILL.md from it in full, and follow it to work on https://github.com/sagi770/tifzoret/issues/3
```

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
