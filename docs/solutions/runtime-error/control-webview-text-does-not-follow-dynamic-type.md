---
module: frontend-control
concept: native WebView text scaling
created: 2026-10-25
updated: 2026-10-25
date: 2026-10-25
problem_type: runtime_error
severity: medium
symptoms:
  - Changing iOS accessibility text size leaves the bundled Control UI unchanged.
root_cause: A fixed CSS root size prevents rem typography from following the native preferred body size.
tags: [capacitor, ios, accessibility, dynamic-type, webview]
---

# Bundled Control text ignores the system text-size preference

## Problem

The same responsive web screen can look correct in a browser and ignore iOS
Dynamic Type inside Capacitor. Enlarging the root font in browser tools proves
reflow only; it does not prove the native preference reaches WKWebView.

## What did not establish the behavior

A screenshot after a root-font override cannot establish native integration.
A successful isolated WKWebView probe cannot establish the real app's typography,
fixed action bars, safe areas or authenticated screens. Applying the Apple body
style to every browser also shrinks desktop Safari's default root size.

## Correction

The [Control root styles](../../../apps/frontend-control/src/globals.css) use
`font: -apple-system-body` only on `html.control-native` when supported.
[The app provider](../../../apps/frontend-control/src/pages/_app.tsx) assigns that
class from the existing native-platform check. Relative font sizes and controls
then follow the preferred body size without adding a native plugin.

An isolated native probe observed a 17 px body/root at default and 53 px at the
largest accessibility category, both live and after relaunch. The real Release
Control sign-in then visibly enlarged and wrapped within the viewport. This
proves the mechanism on the tested OS, not every screen or supported device.

## Verification boundary

Test the actual bundled build after a live preference change and a cold launch.
Keep long labels, error states and critical actions reachable. Verify keyboard,
safe areas and authenticated lecture screens separately. Preserve the ordinary
browser root size. System authentication uses its own browser and does not
inherit the Control WebView's CSS.

See the [native build instructions](../../../native/control/README.md) and the
[mobile release plan](../../../project/2026-10-23-control-mobile-release-plan.md)
for current qualification status. Physical-device VoiceOver, authenticated
maximum-text flows and the oldest supported OS remain distinct acceptance work.
