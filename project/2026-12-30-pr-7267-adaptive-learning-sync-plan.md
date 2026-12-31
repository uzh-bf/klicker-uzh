# Integrate the deployment changes with adaptive learning

## Approval summary

The maintained [adaptive-learning sync](https://github.com/uzh-bf/klicker-uzh/pull/7267) carries the latest AI branch, including isolated preview deployments. The target has independent logging, assessment and grading changes. The two tips conflict in 24 files. Resolve them on the existing sync branch, retaining both histories and validating the combined result as a draft.

The main risk is accepting a valid configuration for one environment while breaking another, particularly cookie isolation, startup validation and assessment sessions. Retain the deployment-specific URL and cookie helpers, adaptive instrumentation, session boundaries and existing dependency constraints. Keep promotion settings, image policy and public behavior intact.

The authorized batch ends with an ordinary push to this draft and successful required checks on that revision. Readiness, merging into the target, publishing images manually, activating previews and moving staging are separate decisions. The sync controller owns the PR description.

## Execution details

One maintainer owns the following integration steps in a single merge of `07edf244ed` into the sync branch based on `242a2a2023`. Resolve the 24 paths reported by Git for these parents. Touch an automatically merged path only to correct an integration failure demonstrated by a check or a specific lost parent contract. Leave unrelated defects outside the sync. Validate each step against both parents.

| Order and paths | Behavior to preserve | Existing evidence to run |
| --- | --- | --- |
| 1. Response API, response worker and Prisma package manifests, workspace and lockfile | Retain both sets of scripts, logging and adaptive packages, Next.js versions and transitive fixes | Pinned pnpm frozen install, importer verification and syncpack |
| 2. Staging image plan test, app instrumentation, backend app, LTI entry point and Auth proxy | Reject invalid isolated configuration before serving, keep service logging and preserve image selection | Staging and preview image plan and receipt tests, deployment build environment and preview runtime tests |
| 3. Chat API routes, PWA embed, chat proxy, participant token and Apollo client | Preserve scoped cookies, assessment isolation, authorization and safe logging | Auth cookie, chat handoff, assessment mode, backend cookie and response session tests |
| 4. Response API entry point, response worker processor, practice quiz wizard, PWA session and microlearning pages | Preserve grading, adaptive activity behavior and deployment-aware links | Worker processor, grading and affected application checks. Exercise delegated sign-in, activity creation and student navigation on isolated synthetic data |

Run the image and deployment suites with `node --test` against `.github/scripts/{staging-image-plan,preview-image-plan,preview-image-receipt,ci-event-gates}.test.cjs`, `deploy/preview/runtime.test.mjs` and `util/deployment-build-env.test.mjs`. Use the packages’ existing Vitest suites for `auth-cookies`, `auth-handoff-cookie-namespace`, `assessment-mode`, `cookieTokens`, `assessmentSession`, `processor` and `packages/grading/test/index.test.ts`. Run `pnpm run check:all` and `pnpm run build` for the workspace, including the application type checks.

Reuse existing tests. Add a focused regression only for a reproduced gap. Check the integrated user paths with browser captures and inspect any routing or session failure before delivery. A missing required runtime check remains an explicit verification gap. This integration introduces no new interaction design, schema, migration, architecture decision or user documentation contract.

Run the repository checks, build, staged secret scan and independent integration review. Compare the staged tree with each parent and inspect lockfile drift. The first useful proof is a conflict-free combined graph that passes frozen validation. Preserve the branch if a check fails. Correct supported integration failures and recheck the affected evidence. Stop for incompatible policy choices or missing capabilities after bounded recovery.

Confirm `sync-ancestry`, `check`, `check-gitleaks`, `test-graphql-status`, `test-playwright-status`, `test-unit-status`, `test-olat-api-status`, `test-intl-production-status` and `build-images-status` against the pushed draft. Verify run identity, job outcomes and intentional draft skips. Earlier upstream push results cannot establish that the combined revision passes.

## Progress

The draft-resolution request authorizes the full integration through green draft checks. All 24 conflicts are resolved. The initial resolution spans 237 files excluding the lockfile and project plans, with 20,263 additions and 1,074 deletions.

The response service now applies the scoped session checks within the adaptive server. The deployment and image suites, frozen dependency graph, workspace type checks and focused application tests passed. The startup comparison reproduced missing adaptive models with the plain schema. The composed schema matched the disposable database. The preserving startup check, recovery pins and contract test now use the same composition as Prisma.

Delegated lecturer access, the practice quiz wizard, student login and microlearning navigation passed locally. The integrated review identified one more deployment conflict. The preview fixture image loaded a config that writes a schema lock into a root-owned directory. Use the standalone migrator layout in `deploy/preview/Dockerfile.fixtures` and run Prisma validation under the fixture user during the image build. The earlier layout reproduced a permission failure and the corrected layout passed validation with both migration sets. Confirm the draft workflows against the corrected head. Preserve the existing staging source and the draft boundary.

Independent planning review called for explicit integration boundaries, test coverage, browser verification and check provenance. These requirements are included above.
