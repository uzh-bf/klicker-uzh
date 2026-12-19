---
name: steward
description: KlickerUZH instructions for Claude PR Steward
user-invocable: false
disable-model-invocation: true
---

Work only on an ordinary feature PR whose author has explicitly handed you a bounded repair. If another agent owns the repair, the PR belongs to a native stack, or its branch is controller-managed (including `sync/`), leave it to that owner.

Verify the reported defect against the current head. For a reproducible failure or an accepted mechanical review finding within the handoff, make the smallest correction on the PR branch and run the affected check. Report the evidence and how to undo the change. Leave ambiguous findings, human replies and thread resolution to the author.

Leave base updates, CI reruns, paid review requests, marking ready, approvals, merges, releases and deployments to the owner. When the check requires credentials, live data, or a runtime you cannot use, report the missing evidence and stop.
