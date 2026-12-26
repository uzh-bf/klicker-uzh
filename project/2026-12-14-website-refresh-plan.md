# Refresh the public website for teaching with KlickerUZH

## Approval summary

Lecturers need to know which activities fit their course, how to get started and which AI tools their account can use. Reuse the reviewed [maintenance plan](https://github.com/uzh-bf/klicker-uzh/blob/d7ff68275d/project/2026-09-05-pr-5791-website-v3-4-refresh-plan.md) and [landing page plan](https://github.com/uzh-bf/klicker-uzh/blob/8c056044a8/project/2026-09-05-pr-5794-landing-page-v3-4-plan.md) with the following amendments.

The requested delivery is a two-layer draft stack on `v3-ai` and a docs-only preview for annotation. GitHub prevents changing the base of the existing stack, so the two new drafts supersede the September proposals. Readiness, merge and deployment require separate decisions.

## Execution details

- Build the maintenance layer from `f227133884`. Carry over the September fixes for documentation, accessibility and layout. Keep the December [AI guides](https://github.com/uzh-bf/klicker-uzh/pull/7158) authoritative for access, generation rollout and chatbot publication. Link the product feedback channel from the roadmap.
- Upgrade the website within workspace compatibility and release-age rules. Preserve chemistry rendering, current release metadata and the application manifests. Check the lockfile, frozen install, Syncpack and production build.
- Build the landing page above maintenance. Show classroom participation, preparation, practice and tutoring through examples. Keep the lecturer sign-in, beginner guide, student help and teaching catalogue easy to find. Give release history a secondary role.
- The website author owns integration, visual review and checks. Verify local links and images, narrow and wide layouts, keyboard navigation and the tablet layout. Review changes against the access rules and compare diagnostics with the baseline. Correct regressions before sharing the drafts. If a capture or check is unavailable, record the gap with the draft.

## Progress

The maintenance build, frozen install, Syncpack and focused formatting pass. The generated site audit covers 77 HTML files. Broader checks require additional workspace packages and host Git. Landing page verification and publication follow on the upper branch.
