---
type: Data Layer
title: Prisma 8 migration qualification
description: Reproduced compatibility gaps, catalog preservation, and staged migration gates.
timestamp: '2026-12-26'
tags:
  - backend
  - prisma
  - migration
---

# Prisma 8 migration qualification

**Status: preparatory change, not an ORM upgrade.** Prisma 8.0.1 is the first stable
PostgreSQL release ([release](https://github.com/prisma/orm/releases/tag/v8.0.1),
22 December 2026). It replaces the generated Prisma Client API with a contract
and query builder and replaces the SQL migration history with a migration graph.
Node 24 and TypeScript 6 are compatible in principle; the new PostgreSQL runtime
also requires `pg` >= 8.22 (the current shared package pins 8.16.3). This is a
rewrite of the database access layer, not a routine version bump. Prisma 7 is
maintained for 18 months after the release. Prefer the official
[route-by-route guide](https://www.prisma.io/docs/guides/upgrade-prisma-orm/postgresql-incremental)
over the [one-pass guide](https://www.prisma.io/docs/guides/upgrade-prisma-orm/postgresql).
Maintain the existing 14-day dependency release-age policy; do not add exclusions
for a major migration while it is still being qualified.

## Evidence from the current v3 schema

Tested on 26 December 2026 against `v3` commit
[`541bfad92b3e8917adb5c5e29743f245f5e311f2`](https://github.com/uzh-bf/klicker-uzh/commit/541bfad92b3e8917adb5c5e29743f245f5e311f2),
Node 24.21.0, Prisma 7.8.0 and Prisma 8.0.1 (CLI and all five PostgreSQL/platform
packages pinned together). PostgreSQL 15.19 was a newly provisioned disposable
container with no existing data. Prisma 7 applied all 192 historical migrations
successfully. No deployed schema, student data, staging/production connection,
credential injection, or live migration was accessed.

| Step                                                                                                          | Observed result                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Full Prisma 7 schema → v8 `contract emit`                                                                     | Exit 2: two `PSL.PRISMA7_INDEX_ARGUMENT_UNSUPPORTED` findings in `TemporaryLeaderboardEntry` and one `PSL.PRISMA7_VIEW_UNSUPPORTED` for `UserActivities`.                                                                                       |
| Normalize `@@index(id)` → `@@index([id])` and `@@index(quizId)` → `@@index([quizId])`                         | Both original and normalized schemas validated in Prisma 7.8.0; offline `migrate diff --from-schema before --to-schema after --script --exit-code` exited 0 with no SQL. Analytics mirror synchronized. Full v8 emit now reports only the view. |
| Omit `UserActivities` in scratch schema **only**                                                              | v8 emits contract JSON/types (exit 0). Not a complete Klicker contract.                                                                                                                                                                         |
| `db verify --schema-only` against the v7-replayed database                                                    | Exit 4: six native enum member orders differ. After aligning enum order to `pg_enum.enumsortorder` in scratch only, tolerant verification succeeds.                                                                                             |
| `db verify --schema-only --strict` after scratch enum alignment                                               | Exit 4: 22 check constraints and one partial unique index are outside the contract.                                                                                                                                                             |
| v8 `db sign`, `migration plan --name init`, `db migrate` against signed disposable v7 database                | Signing succeeds; baseline plans 535 operations; applying to signed database performs zero operations.                                                                                                                                          |
| Apply unmodified v8 baseline to a second new database                                                         | 535 operations apply, and even full `db verify --strict` passes. **But the database is not equivalent**: 27 historical catalog objects are absent (see below).                                                                                  |
| Apply a separate unpublished scratch baseline with 27 catalog-derived, definition-checked `rawSql` operations | 562 operations apply to a third new database; inventory including enum orders is byte-identical to the v7 replay. This is a proof of a preservation mechanism, not a complete migration approval.                                               |
| v8 runtime read-only smoke on signed v7-replayed database                                                     | Course aggregate count 0 and a synthetic nonexistent-name filter returns an empty array; no application route or populated-data query parity proven.                                                                                            |

Only the two index declaration changes are proposed in the shared schema. The
mirror is synchronized using `util/sync-schema.sh`. No SQL migration is needed
because the declarations are equivalent; the historical index names and columns
remain the same. The view, enum definitions, existing migration history and all
production dependencies remain intact. All other changes above were confined to
scratch. The v8 migration has no merge or deployment approval.

### Native enums: reconcile schema to actual storage, not vice versa

All six mismatches are **member order**, not membership. These are the orders
observed on a fresh replay of the v3 history (not a claim about a live database):

| Enum                | PostgreSQL order                                                                                                             |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| ElementInstanceType | PRACTICE_QUIZ, LIVE_QUIZ, MICROLEARNING, GROUP_ACTIVITY                                                                      |
| ObjectType          | CATALOG_COLLECTION, ANSWER_COLLECTION, ELEMENT, COURSE, LIVE_QUIZ, PRACTICE_QUIZ, MICRO_LEARNING, GROUP_ACTIVITY, USER_GROUP |
| PermissionLevel     | READ, WRITE, ADMIN, EXECUTE, OWNER                                                                                           |
| PublicationStatus   | DRAFT, PUBLISHED, SCHEDULED, ENDED, GRADED, TEMPLATE                                                                         |
| UserLoginScope      | FULL_ACCESS, SESSION_EXEC, READ_ONLY, ACCOUNT_OWNER, OTP, ACTIVATION, EDUID                                                  |
| UserRole            | PARTICIPANT, USER, ADMIN, TEMPORARY_PARTICIPANT                                                                              |

Do not run `db update` or blindly recreate these enums to match the declaration.
PostgreSQL enum order can affect comparisons and ordering. Decide on a compatible
contract that preserves storage order, while retaining intended application/SDL
ordering where consumers rely on declaration or `Object.values` order. Test the
old and new result against the replay and separately verify populated disposable
fixtures before adopting the contract. Keep the order reconciliation in its own
reviewable change, including the Python mirror and public SDL if they change.

### A green signature does not establish migration parity

The catalog inspection showed these omissions from the unmodified v8 baseline:

| Object type                             | v7 replay | naive v8 baseline | repaired scratch baseline |
| --------------------------------------- | --------: | ----------------: | ------------------------: |
| Check constraints                       |        22 |                 0 |                        22 |
| Partial indexes                         |         1 |                 0 |                         1 |
| Non-internal triggers                   |         2 |                 0 |                         2 |
| Functions                               |         1 |                 0 |                         1 |
| Views                                   |         1 |                 0 |                         1 |
| Native enums (including ordered values) |        38 |                38 |                        38 |

Examples include course PIN/SSO and assessment consistency, permission object
requirements, quiz point bounds, the partial active credential uniqueness index,
and the immutable participant data-use event function and two triggers. The SQL
view used for permission-scoped activity listings would also disappear on an
empty database even though Prisma reports a successful migration. Treat all of
these as invariants, not optional drift. Strict verification compared only what
Prisma models; it did not detect the missing view, function or triggers. An
already signed database skips the baseline, so verify the existing database
independently as well as the fresh database.

The [advanced PostgreSQL contract guide](https://www.prisma.io/docs/orm/contract-authoring/advanced-postgresql)
and [migration editing guide](https://www.prisma.io/docs/orm/migrations/editing-a-migration)
provide mechanisms for representing check constraints/partial indexes or preserving
objects with explicit pre- and post-checked SQL operations. Do not edit any
already-applied migration. The temporary repair used `rawSql` for all 27 objects
to test the path; it does not settle whether constraints should ultimately be
represented directly in the v8 contract instead. The catalog query compares
selected object definitions only. It does not compare every table, default,
constraint, data backfill, privilege, extension, runtime behavior, or query plan.

## Repeat the qualification (no production access)

Install the pinned toolchain in a **separate temporary directory**, not into the
workspace. The commands below are for an isolated qualification environment;
keep workspace package manifests and lockfile untouched, and follow the
repository's release-age policy before adding any runtime dependency.

```sh
TOOLCHAIN=$(mktemp -d)
(
  cd "$TOOLCHAIN"
  npm init -y
  npm install --ignore-scripts --save-exact --no-audit --no-fund \
    prisma@8.0.1 @prisma/orm-postgres@8.0.1 \
    @prisma/orm-framework@8.0.1 @prisma/orm-family-sql@8.0.1 \
    @prisma/orm-target-postgres@8.0.1 @prisma/orm-toolchain@8.0.1 \
    pg@8.22.0 @types/pg@8.20.0 temporal-polyfill@1.0.8 typescript@6.0.3
)
node --test util/prisma8-contract-preflight.test.mjs
node util/prisma8-contract-preflight.mjs "$TOOLCHAIN"
# Current expected exit 2: UserActivities only.
node util/prisma8-contract-preflight.mjs "$TOOLCHAIN" --omit-user-activities-view --keep-scratch
# Expected exit 0, explicitly incomplete. Prints the scratch directory.
```

The probe uses the PostgreSQL 15 capability profile (matching current dev/CI),
checks exact platform versions, passes no database credentials, and invokes only
`contract emit`; it neither installs dependencies nor changes the checked-in
schema. Without `--keep-scratch` it removes its own temporary directory.

For the next steps, start a _new_ local PostgreSQL 15 container with separate
synthetic databases (the old replay, fresh baseline, and repaired candidate).
Record and check the container identity and local-only connection strings. Use
the v7 CLI to apply the current migration history to the old database;
`migrate deploy` is the only v7 database operation needed, not a reset or push.
Use `db verify --schema-only --json` in the retained scratch directory to
inspect enum mismatches. Correct the scratch enum order to match the old replay
before re-emitting the contract. Never use the diagnostic contract for real
queries or migration ownership. The following are **disposable-only**, with
explicit local connection strings supplied by the caller:

```sh
# From the retained scratch directory, after correcting the diagnostic enums.
export DO_NOT_TRACK=1 PRISMA_DISABLE_TELEMETRY=1
./node_modules/.bin/prisma contract emit --output-path output
./node_modules/.bin/prisma db verify --schema-only --db "$LOCAL_V7_URL"
./node_modules/.bin/prisma db verify --schema-only --strict --db "$LOCAL_V7_URL"
# Expected strict failure on today's schema; continue only in the experiment.
./node_modules/.bin/prisma db sign --db "$LOCAL_V7_URL"
./node_modules/.bin/prisma migration plan --name init
./node_modules/.bin/prisma db migrate --db "$LOCAL_V7_URL" # zero operations
./node_modules/.bin/prisma db migrate --db "$LOCAL_NAIVE_V8_URL" # fresh DB
```

Back in the repository, compare both catalogs and generate _review-only_
operation objects from the **fresh v7 replay**, not a live database or untrusted
CSV. The SQL is read-only and queries only PostgreSQL catalogs; it returns no
application rows. `LOCAL_*` must not point to retained data.

```sh
psql -X "$LOCAL_V7_URL" --csv -f util/prisma8-schema-parity.sql > /tmp/v7-catalog.csv
psql -X "$LOCAL_NAIVE_V8_URL" --csv -f util/prisma8-schema-parity.sql > /tmp/v8-catalog.csv
diff -u /tmp/v7-catalog.csv /tmp/v8-catalog.csv
python3 util/prisma8-catalog-operations.py /tmp/v7-catalog.csv > /tmp/v8-preserve-ops.json
```

Copy the planned baseline into a **separate, unpublished scratch candidate**.
Review each of the 27 emitted JSON objects, then append each as `rawSql({...})`
to the candidate migration's operations and import `rawSql` from
`@prisma/orm-postgres/migration`. The generator never writes a migration or
executes SQL; do not automate applying its output without review. Regenerate
`ops.json` and `migration.json` by running the candidate `migration.ts` with
Node 24, apply it to the third fresh database, compare the catalog output to
v7, and repeat with nonempty synthetic fixtures. The view operation assumes
`UserActivities` is an ordinary view. The final inventory must match the old
one, excluding only explicitly reviewed changes. Stop/remove only the disposable
container created for the experiment. Keep generated contracts, catalogs, rows,
and migration scratch artifacts out of Git.

## Migration sequence and acceptance gates

Use separate PR layers off `v3`, with `v3-ai` consuming the normal sync chain.
Do not migrate ownership while feature stacks still require the v7 migrator.

1. **Schema compatibility (this PR starts it).** Normalize the index syntax;
   resolve the view deliberately (keep its SQL definition and use a typed,
   parameterized, read-only repository query or an equivalent relation-based
   implementation). The existing `packages/graphql/src/services/activities.ts`
   uses the view for the list and count; test the same authenticated lecturer
   permission scope, owner/shared/derived flags, soft-deleted derived records,
   pending course deletion, search, sorting and pagination including count
   consistency. Never remove the access predicate to make a query compile.
   Resolve enum-order differences without rewriting real database enums. Verify
   analytics schema sync and generated GraphQL ordering. Preserve the physical
   view until old clients and the migrated baseline no longer need it.
2. **Isolated dual client, v7 owns migrations.** Qualify Prisma 7.10.1, the v7
   version used by the incremental guide, independently of v8. Follow its CLI
   alias strategy only when migrator/CI/Docker consumers are accounted for. Add
   the v8 runtime and config in an isolated package or subpath so the existing
   `@klicker-uzh/prisma` index and `/client` exports remain available. Enforce
   exact platform package compatibility and runtime PG pool/disconnect handling.
   Start with a small read-only, authorization-gated route; compare old and new
   against the same nonempty synthetic fixture and record correctness and
   latency. Keep v7 migrations as the sole owner; require qualification of
   signing after each v7 schema change before routing any traffic to v8.
3. **Runtime and generator adapters.** Current source imports the shared Prisma
   client/context in 19 workspace manifests and 253 TS/TSX files match imports
   from that package or `@prisma/client` (scope: v3 snapshot; includes type-only
   imports). Pothos 4.10.0's Prisma plugin expects the v7 generated types/client
   and `packages/graphql/src/builder.ts` passes that client to its plugin.
   `prisma-json-types-generator` 5.1.0 declares Prisma/client `^7.8.0`; preserve
   typed JSON behavior and runtime validation rather than replacing types with
   `any`. Investigate native v8 integrations or a deliberate coexistence layer;
   do not infer compatibility from broad peer ranges. The v7 Auth adapter,
   Python Analytics `prisma==0.15.0`, worker/response paths, LTI, seeds and CLI
   consumers need explicit owner/compatibility decisions. Preserve Python's
   legacy schema/generator until verified independently. See the
   [v7 query mapping](https://www.prisma.io/docs/orm/coming-from-prisma-orm-7).
   Track `undefined` filters (now error), relation counts (`_count` shape),
   unique-index lookups, cursor inclusion, date-only fields (Analytics,
   response timestamps, chat monthly usage), Decimal/JSON, transaction and
   update/increment/error semantics. Do not assume a v7-shaped facade can
   preserve transaction isolation, error codes and permission behavior.
4. **Catalog-complete migration ownership rehearsal.** Keep all historical SQL
   migrations in Git. A v8 baseline must preserve the custom objects above plus
   any additional differences found by comparing full schema and data fixtures.
   Rehearse both existing-database adoption and clean bootstrap; require the
   exact expected catalog, negative database constraint tests (permission,
   course, assessment, credential uniqueness, immutable event), view output
   parity, replay/idempotence and no destructive operation. Ensure rollback of
   the prior app remains possible, and rollback of the migration controller is
   an explicit reviewed operation rather than flipping a dependency pin.
5. **Deployment gate.** The dedicated migration image and ArgoCD PreSync hook
   run while the previous app revision is serving; the existing image pin check
   and raw migration/test guards must not be weakened. Rehearse the image,
   fresh/upgrade paths, all target database scopes including assessment, failed
   migration/retry and app rollback compatibility on disposable environments.
   Validate GraphQL SDL, Auth round-trip, live quiz/response retries, chat and
   assessment, analytics Python, worker/seed and full CI before enabling any
   new migrator or deployment. Production signing is a write and requires a
   separately approved rollout with backup/restore and explicit owner handoff.

No claim is made about the timing or quality of an upstream Pothos v8 adapter,
performance improvements for Klicker, or the deployed DB enum ordering. The
first code change plus repeatable qualification lays groundwork; full migration
is intentionally blocked until the acceptance gates pass.
