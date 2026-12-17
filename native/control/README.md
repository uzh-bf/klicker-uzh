# KlickerUZH Control — iOS app

Control can bundle the existing Next.js UI inside Capacitor 8. The bundled app
uses the system authentication browser for lecturer login and keeps its signed
credential in device-only Keychain storage. It calls the existing GraphQL API;
courses, responses and quiz state still require connectivity.

The native package has a separate pnpm lockfile because Xcode runs on macOS.
Android generation, physical-device edu-ID qualification and store distribution
remain later milestones in the [mobile release plan](../../project/2026-10-23-control-mobile-release-plan.md).

## Build the bundled UI

Use the repository's exact managed runtime and install the standalone native
package without joining the main pnpm workspace:

```bash
devrouter exec . -- pnpm --dir native/control install --ignore-workspace --frozen-lockfile
```

Run the export inside that container, from the repository root:

```bash
devrouter exec . -- env NODE_ENV=production NEXT_PUBLIC_CONTROL_BUNDLE=true \
  CONTROL_NATIVE_DEVELOPMENT=true \
  CONTROL_NATIVE_AUTH_ORIGIN=https://auth.klicker.localhost \
  CONTROL_NATIVE_API_URL=https://api.klicker.localhost/api/graphql \
  pnpm --filter @klicker-uzh/frontend-control build

devrouter exec . -- sh -c 'cd native/control && \
  CAP_STATIC_BUNDLE=true CAP_NATIVE_DEVELOPMENT=true \
  CAP_AUTH_ORIGIN=https://auth.klicker.localhost pnpm exec cap sync ios'
```

Use the exact routed auth/API hosts for a linked worktree. Next exports into
`apps/frontend-control/.next-native`. The root HTML dispatches screens through
`route`, `id` and `locale` query parameters, so course and quiz IDs discovered
after the build work without exported dynamic pages. Hosted Control keeps its
existing paths and localization.

For a production bundle, omit the two development flags and local endpoint
overrides. The UI and native bridge then use fixed production auth/API endpoints.
Keep `NEXT_PUBLIC_CONTROL_BUNDLE=true` and `CAP_STATIC_BUNDLE=true`. The matching
auth/backend implementation must be deployed separately before that build can
sign in. UI changes require a rebuilt, synchronized native app; this milestone
adds no OTA updater.

### Retain operations for TestFlight builds

Each distributed pilot build keeps backend support throughout its full 90-day
TestFlight lifetime. Record the actual App Store Connect expiration; unknown
dates retain support. The policy does not define public App Store support.

Before a selected candidate is distributed, regenerate the GraphQL maps from
its exact source and capture them with the candidate's complete `App.app/public`
tree. From `packages/graphql` inside the container:

```bash
pnpm exec tsx scripts/retainNativeOperations.ts capture \
  <full-source-revision> <app-version> <build-number> <App.app/public>
```

Use a path mounted inside the container. Capture creates an immutable
`retained-operations/control-<version>-<build>.json` and indexes it with null
upload/expiry dates. It refuses an existing build identity. Review and commit
the operation file with the release preparation; the index must include every
file. After upload, set the index's `uploadedAt` and `expiresAt` UTC timestamps
together from App Store Connect; keep both null until both are known. A file remains loaded regardless of dates;
retirement requires explicit reviewed removal after its support window.

Capture serializes writers with `packages/graphql/.native-capture`. If a process
stops abruptly, first confirm that no capture is running, then move the leftover
staging directory outside the checkout for inspection. Repeat capture with the
same source revision, assets, version and build. If an unindexed manifest was
published, capture completes the index only for a byte-identical manifest.
Investigate any mismatch against the archived build before proceeding.

The capture includes the complete generated client operation map and matching
server documents, excluding historical-only documents. It records source/build
identity and digests of the operation pairs and asset tree. Operation digests use
JSON `{client, server}` containing key-sorted arrays of key/value pairs. Asset
digests use JSON containing path-sorted `[relative POSIX path, file SHA256]`
pairs. Compare exact equality with the archive's complete bundled client map
and verify its document pairs; checking only presence of captured hashes cannot
prove a complete capture. Preserve this verification with the candidate archive.

GraphQL codegen validates retained hashes, pairs, digests and schema, then merges
the documents into the existing server map before packaging. Retained files live
in the GraphQL package so the pruned backend build includes them. The complete
map can block schema changes affecting operations used by other web apps; resolve
those conflicts explicitly. Authorization and runtime validation still apply.

Deploy a backend supporting every retained build before distributing a candidate.
Requalify the rollback backend for all supported builds at each release. Hash
retention preserves lookup; schema, resolver and authorization behavior require
separate compatibility tests. An older image that lacks a client's operations
cannot become a rollback target through a manifest added only to the candidate.
No real release manifest exists until a candidate is selected and captured.

## Unsigned iOS verification

Keep the complete committed native project and synchronize the bundle before
compiling. Xcode runs on the host and reads the standalone package's installed
Swift dependencies. Select the existing full SDK for each command without
changing the machine-wide developer directory:

```bash
DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer \
xcodebuild -project native/control/ios/App/App.xcodeproj -scheme App \
  -configuration Release -sdk iphonesimulator \
  -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath project/_local/control-native-unsigned \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO DEVELOPMENT_TEAM= build
```

An unsigned device archive uses `-sdk iphoneos`,
`-destination 'generic/platform=iOS'` and a separate ignored archive path with
the same signing restrictions. Inspect the embedded Capacitor configuration,
canonical auth/API endpoints, assets, dependency privacy manifests and absence
of source maps. Unsigned compilation does not establish native system-browser,
Keychain, institutional login or physical-device acceptance.

## Local modes and acceptance

Bundled Control uses only the fixed native callback and stores credentials in
non-synchronizing device-only Keychain storage. Logout clears local credentials;
there is no separate refresh or server session registry. The system browser
confirms an existing account before returning to the app.

The legacy remote shell remains a development mode when `CAP_STATIC_BUNDLE` is
unset. Its `CAP_SERVER_URL` and optional navigation hosts are not the bundled
release configuration. Android, signing or provisioning changes, installation,
store submission and distribution require separate qualification and authority.
See [the authentication contract](../../docs/adr/0057-share-nextauth-policy-with-native-control.md)
and [the release plan](../../project/2026-10-23-control-mobile-release-plan.md).
