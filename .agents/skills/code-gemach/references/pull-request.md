# The PR

## Opening it

**1. Look again.** Run `task.graphql` once more. Is the task still free, apart from this person? What did maintainers write since the claim? Is the model that runs now still the one you checked, and which one should the PR name?

Then look into `.git`, as [safety.md](safety.md) says, and run `git fetch upstream BASE` in `repo/`. If the project has moved on, bring the branch up to date with `git rebase upstream/BASE`, and run the tests again.

**2. See what becomes public.** In `repo/`:

```bash
git log --format='%an <%ae>%n%B' upstream/BASE..HEAD
git diff --stat upstream/BASE...HEAD
git diff upstream/BASE...HEAD | grep -nEi 'token|secret|passw|api[_-]?key|private key|/Users/|/home/|C:\\' 
```

- The name and address in the commits. The address should be GitHub's private one. Tell the person which name and address will be seen, and change them if they want others.
- No secrets, personal paths, or files that have nothing to do with the task.
- No AI names in the commits, unless `ai.disclosure` is `pr-and-commits`. Then every commit ends with the line in `ai.commit_trailer`. Many tools add such lines by themselves, to commits and to PR texts. Take out what the project didn't ask for.

**3. Write the title and the text,** in the language of the issue. The title says in a few words what is different now, in the style of the project's own titles. The text goes into `pr.md` in the task's folder. Fill in the project's template if it has one. Otherwise use this:

```markdown
{What was wrong and what is different now, in the contributor's words.}

{What else the change does, if their words don't mention it.}

Fixes #NUMBER

**How it was checked**
- {command}: passed{, and how it ran, if that wasn't the usual way}
- New test {name}: failed before this change, passes now
- By me: {what the person did, for example "tried the six dates from the issue"}
- Not checked: {what, or "nothing I know of"}

Written with {tool} ({model}). {The contributor's words were translated from Hebrew.} Found through [code-gemach](https://github.com/sagi770/code-gemach).
```

- The first paragraph is the person's own answer from step 13, translated if needed. If `ai.pr_text_by` is `contributor`, all the text is theirs, and you only translate and correct language.
- "By me" says only what the person really did.
- The last line goes into the project's template too. With `ai.disclosure: nowhere`, leave it out.
- A box that says something about the person ("I understand this code", "I tested it") is theirs to answer, truthfully. Ask them about each one when you show the text. If you did it and the person didn't, write that next to the box. If the project requires a yes and the honest answer is no, there is no PR.
- If the project wants a signed agreement (CLA) or a sign-off line in the commits, explain what it means. The person signs it, not you.

**When the work comes from something that isn't public,** such as a closed transcript, join your commits into one first: `git reset --soft upstream/BASE && git commit`. GitHub keeps every version that was pushed, also words that you took out after the review.

**4. Show it, all in one message:** the title, the whole text with a translation, the commit messages, the name and address in them, and where it goes: from LOGIN/FORK to OWNER/REPO, into BASE. Wait for a yes. If it comes on a later day, do point 1 again before you send anything.

**5. Send it,** after another look into `.git`.

```bash
git push origin issue-NUMBER
gh pr create --repo OWNER/REPO --base BASE --head LOGIN:issue-NUMBER --title 'TITLE' --body-file ../pr.md
```

In the person's own project there is no fork, and the head is only `issue-NUMBER`.

If Git doesn't know who is signed in, let `gh` answer for this one command, and leave the person's settings alone: `git -c credential.helper='!gh auth git-credential' push origin issue-NUMBER`.

If GitHub refuses the push because the `workflow` scope is missing, which can happen when the change is in `.github/workflows/`, the person allows it themselves with `gh auth refresh --scopes workflow`.

If the tool blocks it, or GitHub refuses it for another reason, see [stops.md](stops.md).

## Coming back with a PR

The task's folder is the one whose `progress.md` has this PR. If it's gone, make it again from the person's copy on GitHub: everything needed is there.

**1. Read everything new.**

```bash
gh pr view PR --repo OWNER/REPO --json title,state,body,baseRefName,headRefName,comments,reviews,statusCheckRollup
gh api repos/OWNER/REPO/pulls/PR/comments   # comments on lines of the code
```

**2. Tell the person,** in their language, who asked for what, and what it takes. If a check failed, say whether it has to do with this change.

**3. Questions about an opinion, a choice, or the person themselves** go to the person. Don't invent an answer.

**4. When the person agrees, make the changes** by steps 11 to 13 of [SKILL.md](../SKILL.md). The rules of the review and of the 400 lines hold here too.

**5. Draft the reply,** in the language of the PR, with a translation. It answers each point: what changed, or why not. Show it together with the new commit messages. After a yes, push and post:

```bash
gh pr comment PR --repo OWNER/REPO --body-file reply.md
```

**If the maintainers say no,** draft a short thank-you, and offer to close the PR. Don't argue.

**If the PR was merged,** tell the person what is better now because of them, and offer {another task}, as in [stops.md](stops.md). If it was closed without merging, read why, and explain it kindly.
