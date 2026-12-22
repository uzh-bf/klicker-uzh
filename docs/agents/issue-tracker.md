---
type: Reference
title: 'Issue tracker: ClickUp'
description: Where tickets live and which ClickUp tools read and change them.
---

# Issue tracker: ClickUp

**Tickets, specs and task tracking live in ClickUp. GitHub Issues are not used.** Do not create GitHub Issues, and do not read a missing one as a missing ticket.

## Key points

- Use the ClickUp MCP tools (`clickup_*`). If they are not available, say so and stop. Do not fall back to GitHub Issues or local files.
- Ask which list to use when it is not obvious. A task in the wrong list is effectively lost.
- Read the comments of a ticket before you act on it.
- This repository is public. Refer to tickets by URL, ID or title, and never paste contents with personal data.

## Tools

| Task                                             | Tool                                                      |
| ------------------------------------------------ | --------------------------------------------------------- |
| Create a ticket                                  | `clickup_create_task` with `listName` or `listId`         |
| Read a ticket and its discussion                 | `clickup_get_task`, `clickup_get_task_comments`           |
| Search by text                                   | `clickup_search`                                          |
| Filter by list, status, assignee or tag          | `clickup_filter_tasks`                                    |
| Comment                                          | `clickup_create_task_comment`                             |
| Change status, assignee, priority or fields      | `clickup_update_task`                                     |
| Set or remove a [triage tag](./triage-labels.md) | `clickup_add_tag_to_task`, `clickup_remove_tag_from_task` |
| Find your way in an unfamiliar space             | `clickup_get_workspace_hierarchy`                         |

## What skills mean

- **"Publish to the issue tracker":** create a ClickUp task and report its URL.
- **"Fetch the relevant ticket":** find it by ID or search, and read its comments.
- **Pull requests as a request surface: no.** Pull requests are for reviewing changes and never an intake queue for requests.

Commits and pull requests refer to ClickUp tasks by URL or task ID.
