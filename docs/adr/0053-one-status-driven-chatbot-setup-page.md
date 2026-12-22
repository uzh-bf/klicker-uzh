---
type: Decision Record
title: 'One status-driven setup page replaces the tabbed chatbot workspace'
description: All chatbot statuses share one setup page whose sections are editable or locked by status.
---

# 53. One status-driven setup page replaces the tabbed chatbot workspace

## Key points

- Every chatbot uses the same page of collapsible sections. The status decides what can be edited, never which layout appears.
- Changes to Materials apply at once. All other sections of a published chatbot wait for approval, and each section says which rule applies.
- A new revision field needs its own comparison with the live value. Without it, the page does not show unsubmitted changes.

## Status

Accepted. Builds on the revisions in [ADR 0043](./0043-review-chatbot-revisions-before-activation.md) and the optional knowledge base in [ADR 0050](./0050-per-mode-retrieval-scope-and-kb-attachment.md).

## Context

Drafts had a page of setup steps, and published chatbots had a workspace with tabs. The same setting looked different and was saved differently depending on the status. The overview mixed live values, saved changes and usage, so lecturers could not see what students currently get and what still waits for review.

## Decision

All chatbots use one page with these sections: Materials, Student information, Learning modes and framing, Model, Usage limits, and Knowledge graph. Model and Knowledge graph appear only in the advanced settings. A closed section shows its status and a summary. Each section has one **Save** button and closes after saving.

| Status            | What the lecturer can do                                                                                                                                                                                                                    |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Draft or rejected | Edit everything and request publication at the end                                                                                                                                                                                          |
| Pending           | Edit only Materials, which needs no review, or withdraw the request                                                                                                                                                                         |
| Published         | Edit everything. Materials apply at once. Other sections save a revision, and a final card names what is not yet submitted. A strip shows the usage, and Usage limits also shows the live credit policy while it differs from the saved one |
| Paused            | Read only                                                                                                                                                                                                                                   |

Old links with `view` and `step` open the matching section.

## Considered options

- **Keep the tabs for published chatbots:** two layouts for the same settings would remain.
- **Use tabs for drafts as well:** tabs hide what is still missing before a request.
- **Label every single field:** precise but noisy. All fields of a section follow the same rule.

## Consequences

- A setting looks and behaves the same in every status.
- The page finds changes that were not submitted by comparing the saved revision with the live values of each section.
- A new status is added through the existing flags of the page and does not get its own layout.
- Browser tests find sections by test ID.
