# Architecture Decision Records

The durable record of **why** — the significant, hard-to-reverse choices behind this codebase. The [engineering wiki](../index.md) explains _what_ and _how_ (non-obvious concepts) and links here for the _why_; the wiki is not itself the decision record.

## Convention

- One decision per file, `NNNN-kebab-slug.md`, numbered sequentially from `0001`.
- Minimal by default: **Status + Context + Decision**, plus **Considered options** / **Consequences** only when they earn their place.
- Supersede, don't rewrite: mark an outdated ADR `Superseded by ADR-NNNN` and add a new one instead of editing the decision away.
- Gate — record an ADR only when the decision is **hard to reverse**, **surprising without context**, and the result of a **real trade-off**. All three must hold.

## Index

- [0001](./0001-automate-db-migrations-via-argocd-presync-hook.md) — Automate database migrations via an ArgoCD PreSync hook
- [0001](./0001-chat-locale-from-cookie.md) — Chat resolves its locale from a cookie, in a chat-local `getRequestConfig`
- [0002](./0002-message-feedback-as-a-rating-field.md) — Message feedback is a nullable field on `ChatMessage`
- [0003](./0003-promote-stg-via-release-annotation-write-back.md) — Promote to staging by writing the built commit into a release annotation
- [0003](./0003-chat-framework-upgrade.md) — Fold the chat framework upgrade into the v3 student-chat branch
- [0004](./0004-chat-citations-from-tool-call-parts.md) — Chat citations are derived from tool-call parts
- [0005](./0005-versioned-chat-engine-boundary.md) — Cross chat generation through a versioned internal engine boundary
- [0006](./0006-public-catalyst-capability-floor.md) — What public KlickerUZH keeps when Catalyst is absent
- [0007](./0007-reintegrate-v3-ai-behind-feature-flags.md) — Reintegrate `v3-ai` into `v3` behind feature flags, after VK2
- [0008](./0008-assessment-identity-boundary-and-public-projection.md) — Keep assessment identity course-scoped and minimize public credential identity
- [0008](./0008-use-growthbook-for-feature-flags.md) — Use GrowthBook for shared feature flags
- [0019](./0019-chatbot-config-postgresql-authoritative.md) — Chatbot configuration is PostgreSQL-authoritative; runtimes compile it per request
- [0020](./0020-two-tier-chatbot-approval.md) — Two-tier approval: account AI capability plus per-chatbot publication
- [0021](./0021-templated-standard-modes-reviewed-custom-modes.md) — Standard and reviewed custom modes share platform safeguards. Quizzer can run with or without course retrieval.
- [0022](./0022-no-student-text-in-manage.md) — The manage surface shows no student-authored text
- [0023](./0023-global-learning-analytics-choice-and-course-gate.md) — Global Learning Analytics choice with an independent course gate
- [0024](./0024-research-export-release-boundary.md) — Research eligibility is checked at export release
- [0025](./0025-assessment-account-usability-gate.md) — Assessment accounts remain unusable until required choices are complete
- [0026](./0026-personal-elements-separate-participant-owned-model.md) — Personal elements are a separate participant-owned model
- [0027](./0027-plan-first-retrieval-backed-card-generation.md) — Student card generation is plan-first and retrieval-backed per card
- [0028](./0028-short-lived-qualified-rc-branch-for-ai-releases.md) — AI releases ship from a short-lived qualified RC branch with a clean-schema gate (superseded by 0051)
- [0037](./0037-standard-activity-formats.md) — Practice quizzes, microlearnings, and group activities are standard capabilities
- [0041](./0041-chatbot-trusted-pilot-boundary.md) — Stage chatbot usage enforcement and keep the trusted pilot operations-assisted
- [0042](./0042-version-chatbot-disclaimers-by-replacement.md) — Version lecturer-edited chatbot disclaimers by transactional replacement
- [0043](./0043-sonar-analysis-credential-and-coverage-input-boundary.md) — Sonar analysis credentials stay out of contributor-controlled execution
- [0049](./0049-url-content-identity-is-the-accepted-snapshot.md) — URL sources are identified by the accepted snapshot, not a re-fetch
- [0050](./0050-per-mode-retrieval-scope-and-kb-attachment.md) — Retrieval availability is per mode, and attaching a knowledge base reconciles approved mode bindings
- [0051](./0051-ai-releases-tag-v3-ai-with-deploy-parity.md) — AI releases are tagged on `v3-ai` and rendered from `v3` under deploy parity
- [0053](./0053-one-status-driven-chatbot-setup-page.md) — One status-driven setup page replaces the tabbed chatbot workspace
- [0054](./0054-student-answer-style-layer.md) — Students choose how answers read (style and tone), never how much help they get, below every fixed prompt contract
- [0056](./0056-lecturer-ai-access-by-feature.md) — Lecturer AI features open by feature: the assistant to Catalyst, knowledge bases and chatbots to UZH by default, question generation behind its own flag
- [0057](./0057-regeneration-inputs-live-in-the-database.md) — Each element generation build keeps a slot specification per slot in the database, so a slot can be reworked after blob artifacts are purged; evidence text follows its knowledge base
- [0059](./0059-fsrs-7-orders-spaced-repetition-practice.md) — FSRS-7 orders spaced-repetition practice instead of SM-2

- [0058](./0058-chat-engine-parity-contract-generation.md) — Full participant parity uses an explicit chat-engine contract generation

`0001`, `0003`, and `0008` are each used twice — their lines were numbered
independently before this index existed. Numbers are not reassigned, because
existing records cite them. Open branches claim numbers through `0018` (KB line `0009`–`0016`, feature flags, UZH
theming). Pick the next free number by checking this directory **and**
`docs/adr/` on open branches, not by counting entries.
