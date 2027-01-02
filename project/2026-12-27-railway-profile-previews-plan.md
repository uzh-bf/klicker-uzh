# Profile-aware Railway previews for branches and pull requests

## Approval summary

A maintainer should be able to preview a branch or a specific PR commit, choose the same capabilities used locally, see working links and stop the preview. Devrouter resolves the source and the profile. The existing Klicker adapter selects images and private dependencies, verifies the gateway and cleans up. Start with one disposable environment at a time and a one- or two-hour window. A push cannot spend money or silently replace the reviewed revision.

Deliver the reusable provider and commands as a Devrouter draft against main. Extend Klicker's existing preview draft #6720 against v3-ai with the matching application contract. Each repository has one reviewable package. Neither depends on a new package release for local integration testing. Preserve local development, staging publication, ordinary scan policy and the existing Northflank path.

The approved work covers implementing, testing and delivering the source in draft form. First demonstrate that the built CLI selects the right resources. Then exercise the lifecycle with synthetic GitHub and Railway transports, real planning, gateway and expiry storage. A live run still needs operator credentials, a trusted host, DNS, explicit spending and deployment authority, and a mobile check. No production data, changes to access, paid activation, publication of images, merge or release are part of the source batch.

## Execution details

### Ownership and sequence

The main owner implements and verifies both packages. Build against the reviewed Devrouter revision from the task checkout. Do not run a candidate checkout on a privileged host. The two Git repositories have different targets, so there is no shared Git stack. Preserve the existing Klicker draft and its prior review history. Use ordinary task-branch pushes and review independent of authorship before dependent effects. The existing [rollout](2026-10-26-devrouter-preview-rollout-plan.md) records the earlier pilot.

1. In Devrouter, extend the opt-in preview CLI, GitHub reader and provider code. Use the repository's existing profile and change planners. Resolve exactly one allowed branch or same-repository open PR, authenticate comment commands, and bind the planned source, approved controller, profile and lifetime. Recheck after image preparation and before allocation. Reject changed controls, missing changes, unauthorized commands and stale heads. Reuse the provider's private operator for account-specific effects. A trusted installation hosts the operator and never loads application code from a PR. Document branch and comment invocation and supply an opt-in manual GitHub caller for an isolated operator host.
2. In Klicker, consume only the validated Devrouter selection in the image request, private service graph, environment bindings and gateway. Keep the full project catalog separate from each selected environment. Require the exact selected dependencies, immutable AMD64 receipts and separate trusted producer revision. Use the existing image workflow to resolve or explicitly prepare missing targets. Preserve strict scanning. Do not let an arbitrary plan supply commands, ports, credentials or a fork. Keep unselected hosts closed. Fix selected browser origins, private Chat API routing and authenticated WebSocket forwarding within the current gateway policy.
3. Exercise chat and full first. Add manage, pwa and live-quiz by composing existing profiles. Include Manage for lecturer evaluation and remove unnecessary Chat dependencies from core fixture setup. Preserve the existing Chat synthetic setup and isolate per-generation credentials. Link the installed commands to the existing exclusive reservation, admission, network challenge, stop and independent cleanup. Keep controls and CI authority on the installation side. Verify actual endpoints and TTL in the operator result. Add a cross-project exercise using the built CLI and test-only doubles. Update deployment guidance and tests alongside implementation.

### Product and compatibility

| Primitive | Disposition | Invariant and consumer |
| --- | --- | --- |
| Development profile | Reuse | Local resolution and managed runtime remain unchanged. |
| Remote alias | Extend | Reviewed mappings select complete ordered dependencies and only needed browser routes. |
| Review request | Compose | An explicit branch or original authorized PR command binds a commit, approved control revision, alias and duration. |
| Disposable preview | Extend | A single owner records intent before changes and preserves uncertain outcomes. Stop and expiry remove only verified ownership. |

Devrouter ADR 0014 already establishes the provider boundary. No unrelated product, schema, cloud registry or local runtime ownership change. The Railway-specific gateway implements the same restricted-network requirement. The first implementation keeps different platform state stores separate. Persistent branches, automatic updates, concurrent environments and longer lifetimes would require fresh design and review.

### Research and safety

The [Railway environment API](https://docs.railway.com/integrations/api/manage-environments) can skip initial deployment. [Empty environments](https://docs.railway.com/environments) can lack service instances. Verify the actual private inventory before delivering bindings. Never assume a service definition proves deployment. Verify platform-specific provisioning, TLS templates, trusted client address forwarding and domain ownership in a separate authorized installation. The [edge documentation](https://docs.railway.com/networking/public-networking/specs-and-limits) describes WebSocket support. It does not establish end-to-end policy enforcement.

The controlled installation supplies an explicit repository and project, reviewed manifest and local config, eligible branch policy, immutable controller, pricing bounds and restricted credentials. No PR code receives management credentials. Decline commands when trust, resource limits, cleanup ownership, availability of independent proof or source identity is unclear. Require an actual allowed client and a timely outside rejection before serving apps. Avoid duplicate billing and unconditional resource creation. No estimate authorizes a purchase.

### Verification and recovery

| Risk | Test and action |
| --- | --- |
| Wrong source or unauthorized activation | Extend planner and forge tests for branch allowlist, closed or foreign PR, fresh permission, original comment, replay, incomplete diff, controls, stale and changed sources. Refuse before the dependent effect. |
| Deploying the entire project or a tampered subset | Extend recipe tests across aliases and the actual Devrouter plan. Check images, endpoints, workers and secret recipients. Reject a missing dependency, wrong control or missing scan. |
| Leaking traffic or breaking the app | Exercise the existing gateway over loopback for selected and unselected hosts, origin checks, header sanitation, WebSocket handshakes, expiry and fail-closed access checks. Check browser-only behavior in a real browser. |
| Stranded resources or duplicate effects | Exercise the installed lifecycle using disposable SQLite, synthetic provider responses and real deadlines. Check missing worker, denied access, successful launch, duplicate request, scoped stop, expiry and uncertainty. Retain unresolved ownership. |
| Interface drift across repositories | Run the actual compiled CLI with the trusted application adapter and synthetic external boundaries. Verify request through cleanup without infrastructure credentials. Run applicable local checks, hooks and exact-head CI per draft. |

Do not treat source tests as evidence of a live environment. In a separate authorized run verify real synthetic lecturer and participant login, embedded Chat with persisted tool response, live voting and evaluation, fresh allowed and denied access, bounded usage and resource, volume and DNS absence. Missing capabilities keep activation blocked. Preserve existing local data and use no database reset.

### Review decisions for implementation

The independent plan review identified four high-severity ambiguities. These decisions are part of the contract.

| Owner | Responsibility |
| --- | --- |
| Devrouter | Stateless version 1 requests and responses. Resolve and recheck GitHub source and authorization, plan the exact graph, enforce installation policy, supply Railway transport and return only scoped status and links. |
| Private installer with the Klicker adapter | One authoritative Railway SQLite journal. Claim requests, reserve before creation, bind, record stop requests and failures, verify active deployments and record absence. No second lifecycle store. |
| Independently supervised expiry worker | Use the same journal and cleanup function. Own due and stopped generations, including after launcher loss. Report unresolved leases to the human operator. |

The request names one branch or PR and an immutable request identifier. A start binds control and source SHAs, config and manifest digests, ordered resource IDs, alias, duration, project and a conservative quote. Hold the request identity even after cleanup. A replay cannot allocate or dispatch again. An existing accepted command may report prior state. Stop records a distinct durable request, including before bind. Guard each mutation, private batch and gateway transition with the live lease. An in-flight create must still bind the confirmed ID for cleanup. Never infer ownership from a matching name. For a lost response keep the slot and report the unresolved generation until the operator reconciles creation history, time and complete inventory against the prior absence and proves ownership or independent absence. Never automatically retry creation.

Compare immutable control entries against the approved control commit for branches and PRs, plus the PR's actual merge-base diff. Reject missing or changed profiles, manifest, build workflow and recipe controls. Require complete source, planned status and only reviewed omissions. Separate the exact project catalog from the exact selected environment. The unselected catalog entries must have no active instances, routes or bindings. Activation requires isolated private instances. Explicitly verify whether an empty Railway environment needs service materialization. Stop before binding delivery on ambiguity.

The operator must verify cost inputs, caps, remaining allowance and mobile availability before launch. Quote the selected resource maximums plus gateway, storage, egress, cleanup and AI allowance. This is an estimate. One or two hours start after image preparation at reservation, bounded by the absolute cutoff, with at least an hour remaining. Keep three minutes for cleanup. Confirm the domain and trusted edge separately. If the wildcard cannot be verified, disable activation and retain no failed deployment. During the five-minute canary hand off the exact query to the operator. Require a fresh authenticated mobile denial and UZH success before switching mode. Check access after activation and close established streams at expiry.

Use only a disabled example workflow for a private, protected controller repository with a dedicated runner, no candidate checkout and minimal permissions. Preserve the local operator's independent teardown even when the workflow is cancelled. Review the Devrouter contract before delivery, record the compiled artifact digest and both revisions, and test the real CLI across repositories. Gate smaller aliases on the chat and full path. Source checks cannot qualify account-specific provisioning, network checks or measured bills.

### Portable frontend configuration

One build of a frontend should work for two independent previews. The five applications consume ordinary settings. Any operator can supply them without a profile, branch, CLI, or provider account. Reuse the existing published image identity, application origins, private GraphQL transport, cookie scope and gateway. No new product primitive is needed. This is a revision to the existing Klicker draft. The Devrouter interface stays unchanged.

1. Add an opt-in, versioned isolated build to the deployment helper. Validate its entire shape in both the trusted image plan and the build. Compile with safe inert defaults, disabled analytics and a fixed mode. The normal build and legacy explicit configurations keep their existing behavior. Bind the immutable image to source, target, platform, build contract and scan evidence. Keep dispatch correlation separate per request.
2. Put the provider-independent URL rules next to the shared Next.js configuration. An operator supplies a dedicated DNS suffix and service bindings at startup. Derive a fixed list of sibling HTTPS origins and paths. Reject invalid domains, institutional deployments, mixed environments, unsafe redirects and public values containing private transport settings. Check the server configuration before serving. Keep the GraphQL issuer public and internal transport server-only. Supply an exact subset of hostnames for each authentication audience.
3. Route app endpoint readers, public asset URLs and redirects through a shared helper. The browser uses its own validated HTTPS origin under the same sibling convention. Server rendering uses the configured domain, never a forwarded host. Keep browser values free of secrets. Preserve dynamic rendering and ensure static pages embed no environment-specific URL. Check image optimization, installable metadata, service worker caches and disabled integrations. Leave application behavior, normal builds and scoring unchanged.
4. Make the Railway adapter translate selection into startup settings. Keep unavailable services unrouted and prevent fallbacks to deployed installations. Check every alias with two domains through the existing CLI exercise. Test the standalone application contract without Devrouter, including wrong or missing settings. Exercise real browser navigation and verify isolated output, public and private URL separation and hydration on the same build under two hosts. Keep actual login, quiz, Chat and mobile network evidence separate from synthetic fixtures.

The source batch ends at a reviewed draft update with focused tests, standard checks and source CI. Use the existing task checkout and its managed build tools. If the engine is offline or space is insufficient, preserve retained data and complete independent verification. The operator may choose the legacy build contract for rollback. Never activate an isolated build with incomplete bindings. Paid deployment, publication, DNS, credential changes, data reset, merge and release remain outside this batch.

### Preview image dependency repair

Update the shared HTTP client and database driver resolutions, limit the ZIP reader override to its spreadsheet consumer, and update the Azurite and LiteLLM helper recipes. Keep existing package age rules, staging warnings and mandatory preview scans. Check the dependency graph, spreadsheet streaming and round trips, Prisma, authentication and workers. Exercise storage and the proxy with synthetic data, including the PDF reader on a supported proxy release.

Use one draft against `v3-ai` for the source repair. Check the diff, repository hooks, independent review and source CI. A new publication and hosted verification require separate decisions. A source check cannot qualify a registry image. Keep the operator changes local and verify request limits and pending changes independently with synthetic responses.

## Progress

1 January 2027. The API and student MCP now resolve `ws@8.23.4` under the unchanged 14-day policy. A local subscription delivered two events and closed cleanly. Local ARM64 and translated AMD64 scans found no remaining WebSocket findings in either production dependency tree. A new publication still requires separate approval and scans of the resulting images.

The ExcelJS streaming reader intermittently missed workbook metadata with both ZIP versions. Klicker uses the regular workbook reader. Verify worksheet contents through that API and check the ZIP parser separately against the same exported files.

31 December 2026. The frozen installation, workspace checks, full build and initial spreadsheet tests passed. Local Linux checks covered the production dependency trees, Auth bundle, traced fixtures and both non-root helper processes. Further scans flagged WebSocket advisories in the API and student MCP.

29 December 2026. Reused one standalone build per frontend across two local HTTPS domains with separate disposable databases. The same browser required fresh lecturer and participant logins on the second domain. Both runs checked scoped session cookies, Control, Chat, encrypted GraphQL subscriptions, private server rendering and the QR destination before and after hydration. On the second domain, a course opened Chat in the drawer and passed the current page context. All original package files matched their pre-test hashes. This exercise used a local gateway, synthetic accounts and a stand-in for Blob assets. It made no model requests and did not qualify any hosted environment.

The real Next.js servers caught rejected startup hooks and kept listening. The Node hook now exits on invalid deployment settings. All five applications stopped before serving a page for both a missing domain and a conflicting API origin. The 222 focused contract tests passed. The next gates are normal repository checks, independent source review and draft CI. A live deployment remains separate.

28 December 2026. The baseline creates five different frontend configurations for the full selection when only the deployment domain changes. The first local comparison now shows identical image requirements across two generations for each of the five selections. The domain, generation, controller and image request still identify each publication. Keep the reviewed controller and exact configuration digest mandatory. Rollback uses the previous controller with its matching builds.

Startup validation covers public origins, private GraphQL transport, the cookie namespace, host lists and permitted frames. Isolated packaging removes the generated standalone copy of production defaults. The build mode is a cache input. Isolated previews omit site metadata on static pages, disable offline caching and push, and load images directly from isolated storage.

The CLI exercise passed across all five selections with simulated services. Two independent sets of ordinary variables worked without any deployment tool. Chromium used the same endpoint helper for ten origins across two domains, including encrypted subscriptions, sign-in destinations, API requests, quiz response paths and avatar loading.

27 December 2026. The user approved planning followed by implementation. Devrouter main at 03ca8db and Klicker draft #6720 at b1994e1c27 are the starting points. Offline planning already selects 18 and 28 resources. The Railway installer currently reads the whole manifest and cannot deliver the smaller profile. The CLI, fixtures and gateway must agree on the same plan. No live preview or default-branch installation is enabled.

The first CLI exercise selected Chat and full independently and verified exclusive admission, stop, cleanup and replay behavior in fresh processes. The same path now covers Manage, PWA and live quizzes. The initial independent implementation review identified three gaps. The shared manifest now orders the fixture job after MCP when that service is selected. Cold starts require permission to publish any missing images. The worker also retires expired preparation claims without releasing a reservation after an uncertain create. Use the [Devrouter draft](https://github.com/rschlaefli/devrouter/pull/186) with support for conditional ordering.

The offline check uses real selection, image admission, deployment orchestration and SQLite with simulated external systems. Separate loopback checks verified browser framing and GraphQL subscriptions. The draft itself changes control files, so automatic and explicit live starts must remain blocked. A real branch or PR needs the reviewed controls in place, a trusted private operator, scoped credentials, edge and store verification, a dedicated domain and an approved run window. No preview is enabled by this package.
