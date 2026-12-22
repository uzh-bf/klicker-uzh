---
type: Decision Record
title: 'Standard activity formats'
description: Practice quizzes, microlearnings and group activities are free for all lecturers.
---

# 37. Standard activity formats

- **Status:** Accepted — 2026-08-23

## Key points

- Practice quizzes, microlearnings and group activities need full account access but no Catalyst tier.
- The `catalyst` scope remains for paid features such as the course chatbot.
- Lecturers request Catalyst through a form in Manage that sends one email. Klicker stores no request state.

## Context

Practice quizzes, microlearnings, and group activities were previously gated
behind the Catalyst paid tier. The product direction is to reserve Catalyst for
advanced capabilities — AI features and learning analytics among them — while
these three activity formats become freely available to all users.

ADR 0006 defined the public capability floor for Catalyst-dependent services.
This decision supersedes only the activity-entitlement statement in that record:
the three activity formats are no longer Catalyst-gated at creation or at any
lifecycle mutation.

## Decision

Practice Quiz, Microlearning, and Group Activity are standard capabilities. Any
authenticated user with full account access can create, edit, and manage them,
regardless of Catalyst entitlement.

The `catalyst` auth scope remains in the codebase for other current and future
Catalyst-gated surfaces (e.g., the course chatbot).

## Requesting Catalyst access

Users who need the paid tier request it directly inside KlickerUZH: the Manage
support dialog offers a request form to non-Catalyst account owners. The form
sends one email to `klicker@df.uzh.ch` with reply-to set to the account email.
No request state is persisted; transport failures return a stable values-free
error. The public Catalyst page directs users to this flow instead of an
external form provider, keeping account data within KlickerUZH's own boundary.
