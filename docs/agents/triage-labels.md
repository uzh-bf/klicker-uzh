---
type: Reference
title: 'Triage Labels'
description: Maps the five triage roles that skills use to the tags in ClickUp.
---

# Triage Labels

**The five triage roles are ClickUp tags, and each tag has the same name as its role.**

## Key points

- When a skill names a role, set the tag from this table.
- Tags are not statuses. A task keeps its list status while it has a triage tag.
- If the workspace ever uses other tag names, change only the middle column.

| Role in the skills | Tag in ClickUp    | Meaning                                   |
| ------------------ | ----------------- | ----------------------------------------- |
| `needs-triage`     | `needs-triage`    | A maintainer has to evaluate the ticket   |
| `needs-info`       | `needs-info`      | Waiting for information from the reporter |
| `ready-for-agent`  | `ready-for-agent` | Fully specified, an agent can do it alone |
| `ready-for-human`  | `ready-for-human` | A person has to implement it              |
| `wontfix`          | `wontfix`         | Will not be done                          |

Set tags with `clickup_add_tag_to_task` and remove them with `clickup_remove_tag_from_task`.
