# One line for each open task under the issue. What is empty is left out, so a line with only a number and a title is a task that nobody has.
.data.repository | .nameWithOwner as $repo
| .issue.subIssues.nodes[] | select(.state == "OPEN" and .repository.nameWithOwner == $repo)
| {
    number, title, locked,
    assigned: [.assignees.nodes[].login],
    openPrs: ([.closedByPullRequestsReferences.nodes[], (.timelineItems.nodes[].source // empty)]
      | map(select(.state == "OPEN" and .repository.nameWithOwner == $repo) | "\(.url) by \(.author.login)") | unique),
    claims: [.comments.nodes[]
      | {login: .author.login, createdAt, lastEditedAt, lines: [.body | scan("<!-- code-gemach:[^>]*-->")]}
      | select(.lines | length > 0) | with_entries(select(.value))]
  }
| with_entries(select(.value and (.value | tostring) != "[]"))
