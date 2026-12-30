# One issue above many tasks

Some projects have many tasks of one kind, such as the lessons of a library. They are all sub-issues of one issue, and `project.yml` names it in `parent_issue`. Whoever comes with the link to that issue wants the next free task, and so does whoever says yes to another one at the end.

## Choosing the next one

One question shows all the open tasks, and who has them. PARENT is the number of the issue above them:

```bash
gh api graphql -F query=@references/tasks.graphql -f owner=OWNER -f name=REPO -F number=PARENT --jq "$(cat references/tasks.jq)"
```

Each line is one task. If it has only a number and a title, nobody has the task. For the other lines, decide by the first part of [claim.md](claim.md) whether somebody has it now. A claim that ran out or was released doesn't count.

1. Keep the tasks that have an `issue-NUMBER.yml` next to `project.yml` in the fresh copy, and whose state in `state/status.json` isn't `paused` or `merged`. The others aren't on the list.
2. How many of them does somebody have now? If that is as many as the project allows ("The project's limit" in [claim.md](claim.md)), stop.
3. From the free ones, take the lowest number, unless the person asked for a certain task. If none is free, stop.

Tell the person in one sentence which task it is, and go on with it from step 2 of the skill, with the number of the task and not of the issue above it.

Step 5 looks at this one task more closely. If it stops you there for a reason that is only about this task (somebody has it after all, a PR for it was merged, its issue changed), leave this task out and choose again, so that one task doesn't hold up all the others. Do the same when somebody claims it a moment before you. A reason that is about the whole project stops you as always. A yes in step 7 was for one task, so ask again for the next.

## Another one, at the end

After the PR is open, ask the question from above again. If a task is free and the project isn't at its limit, offer it, in the person's language and in your own natural wording:

"Do you want to do another one? The next is {title}, a {size} task. It gets its own comment and its own PR, and you check it like this one. This PR waits for its review in the meantime."

- **On a yes,** go on from step 2 with the new task. It gets a folder of its own next to the first one, with a new clone and a new `progress.md`, and every step is done again, also the person's yes in step 7 and their own check in step 13. Take nothing over from the last task. What was said in one lesson is no source for the summary of another.
- **If this session is already long,** say so, and suggest a new one: they open the same folder again, and paste the sentence that they started with.
- **On a no,** thank them. The same sentence works on any other day.

If none is free, or the project is at its limit, say that in one sentence, and don't offer anything.
