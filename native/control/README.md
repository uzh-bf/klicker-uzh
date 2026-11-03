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
