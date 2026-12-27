# Preview deployment configuration and bootstrap

Devrouter resolves the source and selects a profile. Klicker owns the image inputs,
database initialization and synthetic fixtures. The Railway operator records
deadlines and cleanup in a single local journal.
The root preview manifest and rollout plan are prepared. No default workflow is
installed, and live admission remains disabled until qualification completes.
Provider-specific allocation, volume mounts and service environment bindings
stay in the private installation layer.

## Disposable PostgreSQL

`packages/prisma/scripts/previewBootstrap.ts` initializes a newly allocated,
empty preview database. It defaults to dry-run and repeats target validation
under an advisory lock before writing. It refuses retained or partially
initialized targets. A partial failure requires a new environment.

The initial database may contain provider statistics views from
`pg_stat_statements` and `pg_stat_kcache`. Only their exact extension-owned view
names are exempt from the empty-schema check. Ordinary views, lookalike names,
other extension-owned relations and data-bearing relations still refuse initialization.
PostgreSQL 17 or later is required before any role is created.

The trusted runtime job injects these environment variables directly:

| Variable                                 | Purpose                                                              |
| ---------------------------------------- | -------------------------------------------------------------------- |
| `KLICKER_PREVIEW_DISPOSABLE`             | Must equal `1`                                                       |
| `KLICKER_PREVIEW_POSTGRES_HOST`          | Exact private host of the owned addon                                |
| `KLICKER_PREVIEW_BOOTSTRAP_DATABASE_URL` | Privileged TLS URL for the owned `klicker_bootstrap` database        |
| `KLICKER_PREVIEW_APP_PASSWORD`           | Fresh generation-scoped password for the restricted application role |
| `DRY_RUN`                                | Writes require exactly `false`; otherwise validation only            |

The script rejects ambient `PG*` variables and other database URL overrides.
Controller credentials never belong in this job. Do not put injected values in
command arguments, files or logs.

Run from the repository root inside the provisioned development container, or
from `/app` inside the fixture image:

```sh
pnpm --filter @klicker-uzh/prisma exec tsx scripts/previewBootstrap.ts
```

Write mode creates the restricted `klicker_test` role and creates the application
and shadow databases from PostgreSQL's empty `template0`, owned by that role.
Both databases must be absent before initialization and receive the markers
required by the repository's disposable-database guards. The bootstrap verifies
restricted login, schema access and the absence of other sessions in each new
database. Provider activity may remain in the separate bootstrap database.
Hatchet uses its own addon and the manifest’s single `hatchet-init` job. The app bootstrap refuses an addon already containing Hatchet resources. Migration and seed
execution are later jobs using restricted credentials.

`pnpm --filter @klicker-uzh/prisma test:disposable` runs the bootstrap regression
cases alongside the existing disposable-database checks. These tests use
synthetic query clients and perform no database mutation.

Native jobs use `node /app/deploy/preview/bootstrap.mjs bootstrap` for the
one-time database initialization and `node /app/deploy/preview/bootstrap.mjs
fixtures` for guarded migration deployment followed by synthetic seed data.
The wrapper resolves the package directory from its own location, accepts only
these two operations and bounds the complete operation to eight minutes. It
reports phases while suppressing raw child output that could contain runtime
credentials. The existing database identity and dry-run guards still apply.

The helper image compiles its TypeScript entrypoints and copies their traced
runtime files into a separate final stage. That stage retains the Prisma CLI,
schema and migrations, generated client, synthetic seeds, transactional HTML
and MCP harness. It runs Node directly and contains no pnpm, npm, tsx or esbuild.
The full workspace and build dependencies remain in the builder. Tracing is
packaging evidence; the resulting image still requires its own vulnerability
scan and isolated bootstrap, seed and MCP acceptance checks.

Bootstrap CLI failures use exit codes `2` (input refusal), `3` (inspection
refusal before writes), `4` (write failure) and `5` (verification failure).
The wrapper emits `KLICKER_BOOTSTRAP_FAILURE_<code>` for these failures while
keeping raw child output suppressed. Every failed initialization still requires
a new generation.

The trusted installation runs initialization jobs only on creation, using the
provider's `runNodeOnce` fence and zero automatic retries. Refresh and extension
do not rerun successful jobs. Any initialization failure requires teardown and a
new generation, including failure of the verification after ownership changes.

## Remaining qualification

Live proof of native bootstrap, worker startup and task processing, network
access policy, controller expiry, extension and stop behavior, and complete
resource cleanup remains pending. This source slice prepares the manifest and
plan and does not prove native runtime behavior. See the
[approved rollout plan](../../project/2026-10-26-devrouter-preview-rollout-plan.md)
for the remaining acceptance checks.

## Deployment configuration

Serving applications know origins, backing-service endpoints and the optional
server runtime `KLICKER_COOKIE_NAMESPACE`. The same namespace must be supplied
to auth, PWA, Chat, API, response API, response worker, LTI and GraphQL callers.
Unset or empty preserves legacy names. Invalid values and the removed public
preview variable refuse on cookie-name resolution. Namespacing separates
trusted environments on the flat shared domain; access policy stays at ingress.

The five Next images accept optional non-secret
`KLICKER_DEPLOYMENT_BUILD_ENV_JSON`. The build helper validates only declared
keys and supplemental build inputs, requiring explicit overrides for committed
production defaults. Telemetry and optional flags have safe defaults. An absent
envelope preserves ordinary builds; a non-empty old preview envelope refuses.
Build arguments must never carry credentials. Public Next variables remain
build-time values; runtime injection alone cannot change browser bundles.

Devrouter and its provider adapter own lifecycle, generation identity, network
policy and credential injection. This app-owned tooling handles only build
configuration, guarded schema initialization and synthetic fixtures. Bootstrap
credentials belong to the one-time job; serving images keep ordinary commands.

## Chat deployment harness

The Chat profile reuses the local `chat`, `ai` and `mcp` profile union.
Its cloud bindings omit the unused local MCP database. The fixture job migrates
and seeds the restricted application database, then runs
`deploy/preview/configure-fixtures.mjs`. This step binds the known synthetic
chatbot and its existing synthetic knowledge base to the private MCP service, disables its
seeded external documentation tool, and creates Blob containers with CORS for
only the selected browser origins. Conflicting ownership refuses the operation.

`runtime.mjs` starts Chat, MCP or Azurite only when explicitly selected by the
preview manifest. The normal Chat image command remains the Next server.
The wrapper validates P-256 keys, decodes base64 PEM inputs in memory, forwards
termination signals and preserves the child's exit status. Hatchet's existing
private config volume persists one key pair in an atomically installed directory;
incomplete or mismatched keys refuse startup. Only Chat receives the private key
as `KLICKER_PREVIEW_SCOPE_PRIVATE_KEY`, which becomes the existing
`DOC_QUERY_SCOPE_PRIVATE_KEY` for its child process. MCP receives only
`KLICKER_PREVIEW_SCOPE_PUBLIC_KEY`, decoded as `LOCAL_MCP_PUBLIC_KEY`.
The installation supplies the same generation-derived `DOC_QUERY_SCOPE_KID`,
issuer and audience to both. A generated `LOCAL_MCP_TRANSPORT_TOKEN` reaches
MCP directly and the fixture job, which encrypts it into the owned server row
using the application secret. The fixture job never receives the signing key.

MCP accepts the declared private service authority and its resolved RFC1918
IPv4 address. The configurator stores the latter because the existing Chat
transport requires a private address for plain HTTP. A binding-only rerun
retains the generation and encrypted token and updates only the owned endpoint.
Native address stability and automated binding refresh remain unqualified;
refresh must not rerun migrations or seeds. The initial deployment alone does
not establish installed refresh or extension support.

Azurite uses a generated account key shared with the application SDK; its public
endpoint serves browser uploads while server requests use the private endpoint.
The LiteLLM image copies the existing repository configuration. Its upstream
credential is runtime-only. Neither image introduces a new application API.

Run the harness tests with `node --test deploy/preview/runtime.test.mjs
 deploy/preview/configure-fixtures.test.mjs`. The existing Chat authenticator suite also exercises the real signer/verifier
with decoded deployment keys. Run that suite in the provisioned container. These source checks do not enable installed preview admission.

Azurite currently stores data in its ephemeral container filesystem. Restart
persistence for containers, uploaded objects and CORS is unqualified. A
reviewed volume binding or idempotent startup configuration is required before
claiming refresh/restart support; recreating a generation loses uploaded data.

## CI image reuse

The remote manifest maps application resources to logical CI image targets. The
existing image workflow has an opt-in dispatch path for an exact commit, selected
targets and one native CPU platform. Its frontend variants include complete public
build configuration in their identity. Builds publish images only; they do not
start or refresh environments.

Install a reviewed copy of `resolve-images.mjs` with its trusted CI helpers under
the operator installation directory. Its JSON protocol is the generic Devrouter
image backend contract. Keep publishing/controller credentials in mapped scoped
environment variables. `DEVROUTER_PREVIEW_GITHUB_CONTROL_REF` names the reviewed
producer branch or tag; its resolved commit must equal the installed
`producer.controlRevision`. A moved ref requires review before dispatch. For a
private registry, `DEVROUTER_PREVIEW_DOCKER_CONFIG` can name an existing protected
Docker authentication directory. Its contents stay outside candidate builds and
receipt output. The adapter checks successful CI and immutable registry
platforms; it returns no credentials. Northflank receives admitted digests and
existing registry pull-credential references. A missing CI image never falls back
to a Northflank source build.

Qualification still requires proof of the selected Northflank architecture and an
actual image deployment with no provider build. The previous trial deadline does
not authorize another paid generation. Record CI image waiting/build time
separately from provisioning with available images. The source/contract tests do
not provide those live timings.

## Railway previews by profile

Use the reviewed [Devrouter Railway provider](https://github.com/rschlaefli/devrouter/pull/186)
with both root manifests from this branch. The local profiles in
[.devrouter.yml](../../.devrouter.yml) select capabilities. The
[preview manifest](../../.devrouter.preview.yml) maps those capabilities to
private services, jobs and volumes. Keep the local runtime unchanged.
The adapter reads only reviewed recipes for the selected resource IDs.
One isolated environment runs at a time. A push alone starts nothing.

Use a planner that supports `dependsOnIfSelected`. It waits for local MCP
before starting the Chat fixture job without selecting MCP in a core profile.
All providers receive the same resolved `dependsOn` order. Leave other
providers on their separately reviewed manifests until their operator can
supply the matching fixture scope and origin bindings. Older planners reject
the new field.

| Alias       | Local profiles     | Typical automatic selection               |
| ----------- | ------------------ | ----------------------------------------- |
| `chat`      | `chat,ai,mcp`      | Chat                                      |
| `manage`    | `manage`           | Lecturer UI                               |
| `pwa`       | `pwa`              | Student UI                                |
| `live-quiz` | `live-quiz,manage` | Control, response ingestion or processing |
| `full`      | `full`             | Shared code, API or other runtime paths   |

Unmatched runtime changes select the full stack. A full selection takes
precedence. For other mixed profiles request one alias explicitly.
An automatic docs-only request needs no runtime. Changed controls,
incomplete diffs or unreviewed omissions block deployment. Each source
branch must first contain matching reviewed manifests, deployment controls
and build workflow. Use an explicit installation control revision and
a separate exact application SHA. Keep each control ref fixed during a run.

### Check the integration offline

With repository dependencies present, use Node 24 and a trusted CLI build.
The last command runs fresh CLI processes against simulated GitHub, registry
and Railway responses. It exercises the real planner, scan verification,
journaling, service setup, replay checks, stop and independent cleanup.
It uses no account credentials.

```sh
devrouter preview plan --repo . --alias chat --json
node --test deploy/preview/railway*.test.mjs
node deploy/preview/verify-railway.mjs /path/to/devrouter/dist/devrouter.js
```

For inspection of the full profile, the standalone renderer below reads
local files and writes JSON to stdout. Neither command needs a token.

```sh
# Synthetic example. Choose a fresh generation and a dedicated DNS zone
# before producing images for an actual installation.
revision=$(git rev-parse HEAD)
generation=$(node -p "require('node:crypto').randomBytes(12).toString('hex')")
zone=preview.example.org
node deploy/preview/railway.mjs request "$revision" "$generation" "$zone"
```

The result is a resolve-only request for `resolve-images.mjs`. Five browser
builds embed the preview origins. Changing the zone or generation changes those
configurations. The resolver checks CI, raw scan evidence, registry manifests
and the platform. Use its successful output directly. A saved JSON file is
useful for offline inspection only and cannot establish provenance on its own.

```sh
node deploy/preview/railway.mjs render "$revision" "$generation" "$zone" \
  "$APPROVED_UTC_CUTOFF" < "$RESOLVER_OUTPUT"
```

The result is an installation recipe, not a project-wide `railway.json`.
Each image service has its own digest, [Railway deploy settings](https://docs.railway.com/config-as-code/reference)
and variables. Jobs override the image start command, run once and have
restart disabled. Dependencies must be healthy or have exited successfully
before consumers start. The bootstrap initializes empty PostgreSQL, then the
existing fixture job applies migrations and seeds synthetic data. The controller
must stop on a partial initialization.

### Installation contract

Use the separate operator host for the commands below, only after authorization.
The alias is required for a branch. An open same-repository PR can omit it.
Each start or stop needs its own stable request ID. Reuse that ID on delivery
of the same request. The examples are independent.

```sh
devrouter preview profiles --json
devrouter preview start --branch v3-ai --alias chat --hours 1 --request-id review-ai-1
devrouter preview start --branch v3 --alias full --hours 2 --request-id review-v3-1
devrouter preview start --pr 42 --request-id review-pr-1
devrouter preview status --pr 42
devrouter preview stop --pr 42 --request-id stop-pr-1
devrouter preview comment --pr 42 --comment 123456
devrouter preview closed --pr 42
```

The comment command rereads the original human command, current permissions
and newer commands. It accepts `/preview start [alias]`, `/preview profiles`,
`/preview status` and `/preview stop`. A private caller must forward the PR
number and comment ID. No listener or workflow is activated here.
Use Devrouter's disabled manual caller only in a private control repository
with a protected, isolated runner. Keep candidate code off that runner.

The installed module delegates to `createKlickerRailwayOperator` in
`railway-operator.mjs`. The adapter uses `railway-installer.mjs` to supply
`runRailwayPreview` with a trusted controller. The installation must meet
the following requirements.

1. Use a dedicated preview project. Supply its ID and a scoped GraphQL transport
   that rejects errors, including partial responses, and returns only the data
   object. Resolve images through the trusted CI adapter with strict scans.
   `reserveAndSchedule` must reject duplicate generations, enforce the operator's
   authorization and budget, and persist a cleanup trigger outside the launcher
   **before** [environment creation](https://docs.railway.com/integrations/api/manage-environments).
   Create without cloning variables, routes or deployments. Bind the returned
   environment ID durably. Reconcile an uncertain create or bind by inventory
   and operation history before proceeding. Never retry creation or delete by name.
2. `installPrivate` provisions each named service in that environment. Use a new
   [dual-stack private network](https://docs.railway.com/networking/domains/working-with-domains)
   with the exact service names, TLS PostgreSQL 17 and three TLS Redis services.
   Require fresh databases, private IPv4 for MCP, an isolated Hatchet volume
   at `/config` and no public domains or TCP proxies. Verify the serving AMD64
   digest, jobs' exit and attempt counts, and service readiness. A Railway
   deployment starting does not establish application readiness.
3. Resolve each `{binding}` in memory for the named service only. Use fresh
   generation-scoped 32-byte hex values for generated passwords, keys and
   tokens. Supply separate database admin credentials only to the initialization
   jobs. Derive the application URL from the restricted role, its generated
   password, the private PostgreSQL hostname and `sslmode=require`. Read the
   Hatchet token and base64 P-256 keys through the trusted installation from
   `/config/authdisabled-token` and `/config/doc-scope/{private,public}.pem`.
   Only Chat gets the signing key. Only LiteLLM gets the scoped upstream key.
   No controller token belongs in a service.
4. `verifyIsolation` must establish a private topology and a trusted edge that
   overwrites client IP and protocol headers, with no direct untrusted path.
   [Railway documents the headers](https://docs.railway.com/networking/public-networking/specs-and-limits)
   but that alone cannot prove enforcement. `publishGateway` binds only the
   gateway on its dedicated wildcard and verifies actual settings. No app gets
   a Railway-generated domain. During the five-minute check, only the exact
   generation-specific API health URL is served. `checkAccess` must return
   fresh, paired observations from UZH and an independent phone on mobile data
   with Wi-Fi and VPN off. The former must return 200 and the latter 401 or 403. Only then may the same gateway forward application traffic. Verify real
   synthetic logins, quiz evaluation and persistent Chat separately.
5. Enforce deadlines on every operation. The independent expiry worker invokes
   `cleanupRailwayPreview(controller, generation)` three minutes before the
   earlier of the requested one or two hours and the authorized cutoff. An early failure records the
   failure and invokes the same cleanup. Supply `lease` from durable storage and
   `verifyAbsent` from independent resource, volume and route inventory.
   Retain the reservation on uncertainty. A stopped gateway alone does not
   terminate billable services.

### Connecting the trusted operator

Run only from a reviewed, installed revision outside candidate control.
The package exports functions and has no automatic deployment trigger.

The private installation directory holds the policy, copied manifests and
a pinned `operator.mjs`. Pin all its imports in the trusted installation too.
For example, the entry point can use a local module providing the
account-specific capabilities described below.

```js
import { createKlickerRailwayOperator } from './klicker/deploy/preview/railway-operator.mjs'
import { capabilities } from './installation.mjs'

export default (provider) =>
  createKlickerRailwayOperator(provider, {
    ...capabilities,
    githubToken: process.env.DEVROUTER_PREVIEW_GITHUB_TOKEN,
    allowImagePublication: capabilities.allowImagePublication === true,
  })
```

- Devrouter supplies the project ID, scoped GraphQL transport, service
  preparation, selected inventory and profile resolver. The installation
  supplies a private absolute `directory` on persistent local disk, the fixed
  workflow `controlRef` and a UTC `cutoff`. The project must have exactly one
  service definition per service or job plus `gateway`. No inherited deployment, domain, TCP proxy,
  shared application secrets or automatic deploy triggers are permitted.
  `authorize(input, projectId)` checks the reviewed source, generation, owned
  zone, authorized window, available mobile check and remaining budget.
  Use a reviewed cost policy with CPU and memory caps for every selected
  service, plus storage, gateway, egress, AI and cleanup allowances. The
  quote is an estimate. The journal claims the request before image work.
  Every start generates a new DNS name. Even Auth embeds that name at build
  time, so **every live start needs approval to publish frontend images**.
  Set `allowImagePublication: true` only in that approved installation.
  With publication disabled, a missing target stops the request before
  allocation. Reuse verified backend images where possible.
  Dispatch only the missing targets, once. Preparation has a separate
  30-minute limit and must leave at least an hour for the runtime.
  If the deadline passes, inspect the original run before considering
  another request. A new request gets a new domain and requires new frontend
  images. A timeout never authorizes a retry.
  Stage only selected instances into an empty environment, skip deploys
  and read back caps and private settings before delivering bindings.
- `installStore(lease, spec)` supplies approved private TLS templates and
  attests freshness, host, database, major version and readiness. `readBinding`
  returns the requested installation output for that lease. The adapter generates
  per-run application credentials and derives the restricted database URL.
  `observe(lease, deployment)` verifies the exact deployment, platform, digest,
  health or job exit, and the gateway mode and expiry. `verifyEdge` establishes
  edge trust before publication. `checkAccess` owns the two independent client
  observations. `verifyActive(lease, plan)` checks the active routes after
  the switch. `verifyAbsent` checks independent provider and DNS inventory.
  These account-specific operations must enforce bounded deadlines and must
  never log secrets. A missing capability blocks installation.
- Independently supervise a one-shot program that calls
  `runExpiryWorker({directory, projectId, graphql, verifyAbsent})` every 30
  seconds on the same persistent host. Run one instance at a time. This worker
  needs no application or GitHub secrets. Report any exception, `retained` or
  `unbound` entry to the operator. Keep the worker running through confirmed
  absence. The worker records successful checks in SQLite. A check older than
  60 seconds blocks new reservations. If the launcher disappears before
  reservation, the worker retires the claim at its preparation deadline and
  reports `expiredPreparation`. The original request ID stays spent.
  A lost create response keeps the project
  reserved for manual reconciliation. Preserve the database and its journal
  across restarts. Never reset it to unblock another attempt.

For a Chat selection the server uses `CHAT_GRAPHQL_ENDPOINT` for its private
GraphQL requests. The public API origin remains the token issuer. Allow only
selected PWA and Manage origins to frame Chat. The gateway forwards
GraphQL subscription traffic on `/api/graphql` with `graphql-transport-ws`
and closes upgraded connections at expiry. The API authenticates the session. Without Chat the fixture job
uses `KLICKER_PREVIEW_FIXTURE_SCOPE=core` for Blob setup and receives no
MCP transport credentials. Auth authorities with no selected destination
use a reserved invalid hostname to suppress application defaults.

These are installation instructions only. No timer or provider credentials are
installed by this package. The trusted operator must verify image support,
private storage, edge headers, wildcard routing, browser login and actual
cleanup in a separately approved run.
