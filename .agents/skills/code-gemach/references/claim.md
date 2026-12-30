# Claiming an issue

A claim is a comment on the issue, in the person's name, with a hidden line at its end. Our daily check and other people's tools read that line.

## Is the task free?

Read the answer of `task.graphql`. Somebody has the task when one of these is true:

- **An open PR.** GitHub keeps PRs in two places, so look in both `closedByPullRequestsReferences` and `timelineItems`. A PR of the same repository with `state: OPEN` counts, also when it only mentions the issue. Skip the numbers in the entry's `unrelated_prs`.
- **A live claim.** A comment whose hidden line `<!-- code-gemach:claim until=... -->` has a time that hasn't passed. It doesn't count when
  - the time is more than 5 days after the comment was written, or 10 days with `extended=1`,
  - the same person wrote `<!-- code-gemach:released -->` later, or
  - the same person opened a PR later. Then the PR counts.
- **Someone is assigned,** unless they wrote `<!-- code-gemach:released -->` after that.
- **Someone wrote in their own words,** in the last 14 days, that they are working on it.

If all of these are the person you work with, it is their own unfinished task. Continue it.

Stop also when the issue is closed or locked, when a PR for it was already merged, when `expected_quote` isn't in the issue or in a maintainer's comment any more, when a label says that it isn't ready (such as "blocked" or "needs discussion"), or when a maintainer said no or asked to wait. And stop when the project can't take a PR now: `isArchived` is true, `hasPullRequestsEnabled` is false, or `pullRequestCreationPolicy` isn't `ALL`.

**Who is a maintainer?** Someone whose `authorAssociation` is `OWNER`, `MEMBER` or `COLLABORATOR`. Organizations can hide their members, and then GitHub shows them as `CONTRIBUTOR`. If the words of such a person matter here, see whether they merge the PRs of the project:

```bash
gh pr list --repo OWNER/REPO --state merged --limit 100 --json mergedBy --jq '[.[].mergedBy.login] | unique'
```

**The project's limit.** `max_active` in `project.yml` says how many of its tasks may be in work at once. If it isn't there, the limit is 2. With 0 the project takes a break, so stop. If `project.yml` has `parent_issue`, one question shows all its tasks ([next-task.md](next-task.md)). Otherwise look at the project's other tasks on the list, one query for each `issue-*.yml` next to this one:

```bash
gh api graphql -F query=@references/task.graphql -f owner=OWNER -f name=REPO -F number=OTHER --jq '.data.repository.issue | {state, assigned: [.assignees.nodes[].login], openPrs: ([.closedByPullRequestsReferences.nodes[], (.timelineItems.nodes[].source // empty)] | map(select(.state == "OPEN").url) | unique), claims: [.comments.nodes[] | select(.body | contains("code-gemach:")) | {login: .author.login, createdAt, body}]}'
```

If that many of them are already claimed or in review, stop. A task doesn't count when `told` in `state/status.json` has a word for it that starts with `silent`. Nobody has answered there for 30 days.

## Posting the claim

**The project's own way comes first.** `claim` in `project.yml` says which one it is.

### `comment`, also when `claim` isn't there

The claim lasts 5 days. Get the end from the computer, not from your head:

```bash
date -u -v+5d +%Y-%m-%dT%H:%MZ 2>/dev/null || date -u -d '+5 days' +%Y-%m-%dT%H:%MZ
```

This is the text, with that end in both places:

```markdown
I'd like to work on this. I'll use an AI coding tool, and I'll check the result before I open a PR.

If there is no PR from me by 29 December 2026, please treat this issue as free again.

<sub>Found through [code-gemach](https://github.com/sagi770/code-gemach). If you'd rather I didn't, just say so here.</sub>
<!-- code-gemach:claim until=2026-12-29T09:30Z -->
```

If the issue is in Hebrew:

```markdown
אשמח לעבוד על זה. העבודה תיעשה עם כלי AI, ואני אבדוק את התוצאה לפני שייפתח PR.

אם לא יהיה ממני PR עד 29 בדצמבר 2026, אפשר להתייחס למשימה כפנויה.

<sub>דרך [גמ"ח קוד](https://github.com/sagi770/code-gemach). אם עדיף שלא, אפשר לכתוב לי כאן.</sub>
<!-- code-gemach:claim until=2026-12-29T09:30Z -->
```

If the yes comes on a later day, the end has moved. Show the text with the new one, and ask again.

After the yes, run `task.graphql` once more, because time has passed. If somebody has the task by now, don't post. Stop, or with `parent_issue` choose the next one ([next-task.md](next-task.md)). Otherwise write the text to `claim.md` in the task's folder, post it, and keep its number and link in `progress.md`:

```bash
gh api repos/OWNER/REPO/issues/NUMBER/comments -F body=@claim.md --jq '.id, .html_url'
```

**First come, first served.** Wait ten seconds and run `task.graphql` again. If someone else's live claim was written before this one, theirs holds. Release this one with the words for that case, and stop. If the project has `parent_issue`, offer the next free task under it ([next-task.md](next-task.md)).

### `assign-first`

The project wants to assign people before they start. Post this, without a hidden line:

```markdown
I'd like to work on this. Could you assign it to me? I'll use an AI coding tool, and I'll check the result before I open a PR.
```

```markdown
אשמח לעבוד על זה. אפשר לשייך אליי את המשימה? העבודה תיעשה עם כלי AI, ואני אבדוק את התוצאה לפני שייפתח PR.
```

Then stop, and wait. The work starts only when `assignees` has LOGIN.

### `command`

Post only the text in `claim_command`, exactly as it is. Give the project's bot a minute, and check that `assignees` has LOGIN. If it doesn't, stop.

## Extending it, once

If there is already work on the branch, the claim can get another 5 days. Show the person the new text. After a yes, edit the comment: change the date in the text, and make the hidden line `<!-- code-gemach:claim until=2027-01-03T09:30Z extended=1 -->`. The new end can't be more than 10 days after the comment was written. After that, a new comment is a new claim, and it needs the task to be free.

## Releasing it

Edit the comment, so that nothing is left hanging:

```bash
gh api -X PATCH repos/OWNER/REPO/issues/comments/COMMENT -F body=@released.md --jq .html_url
```

When the person stops:

```markdown
I'm no longer working on this, so it's free again.
<!-- code-gemach:released -->
```

```markdown
הפסקתי לעבוד על זה, והמשימה שוב פנויה.
<!-- code-gemach:released -->
```

When someone was faster:

```markdown
Someone claimed this a moment before me, so I'm stepping back.
<!-- code-gemach:released -->
```

```markdown
המשימה נתפסה רגע לפניי, אז ויתרתי עליה.
<!-- code-gemach:released -->
```

Someone who was assigned has no such comment to edit. They post a new one, with the first text and one more sentence: "Please remove me from the issue." In Hebrew: "אפשר להסיר אותי מהמשימה."

When a PR is open, the PR is the claim. The comment stays as it is.

## A maintainer's word ends it

At the start of every session, and again before the PR, read what was written since the claim. If a maintainer says no, or asks to wait, release the claim and stop.
