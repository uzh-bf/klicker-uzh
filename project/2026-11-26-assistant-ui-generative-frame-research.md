# assistant-ui generative frame and remote components: fit for KlickerUZH chat canvas artifacts

Date: 2026-11-26. Read-only research. Branch context: `apps/chat` on `v3-ai`.
Claims marked **(unverified)** were not confirmed in source or docs.

> **Corrections, 2026-11-26 (later the same day).** Follow-up plan: [`../plans/2026-11-26-chat-sandboxed-app-artifacts-roadmap.md`](../plans/2026-11-26-chat-sandboxed-app-artifacts-roadmap.md).
>
> - The `@assistant-ui/core ^0.3.26` requirement applies only to the `generative-frame/assistant-ui` toolkit entry. The core and `generative-frame/react` have optional peers and run on our versions. Keeping our own frame is still the recommendation, for maturity and default-policy reasons, not because of a version conflict.
> - The explainer kit's policy is now verified: `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:` (`klicker-uzh-catalyst origin/main:packages/explainer-kit/src/build.ts:29`). A host-written policy for explanations is defence in depth, not a live gap.
> - A frame can still navigate itself with data in the address under any in-frame policy. Whether the embedding page can block that is a browser question the plan settles first.
> - "Stop app" is not a reliable control outside desktop Chrome. The plan uses click-to-run instead.

## Verdict

**Adapt, do not adopt wholesale.** Keep our own explanation frame as the base. Borrow three designs from upstream:

1. A separate site per render (Safe Content Frame).
2. A CSP enforced inside the frame.
3. A message handshake that checks the source window and uses a private `MessagePort`.

Do not use remote components: they are private and unpublished. Do not adopt `generative-frame` yet. It is v0.0.12, its default `connect-src 'none'` is good, but its default CDN allowlist and `sendPrompt` channel are wrong for student code on a public repo, and the stock toolkit pulls in `@assistant-ui/react` 0.15.38.

## 1. Mechanism

### Packages and versions (npm, 2026-11-26)

| Package | Latest | Our checkout | Notes |
| --- | --- | --- | --- |
| `@assistant-ui/react` | 0.15.38 | 0.15.1 | peer `react ^18 \|\| ^19` |
| `generative-frame` | 0.0.12 | not installed | optional peers `@assistant-ui/react ^0.15.0`, `@assistant-ui/core ^0.3.26` |
| `@assistant-ui/generative-ui` | 0.0.13 | not installed | spec mode (JSON spec to your own components); peer `generative-frame ^0.0.12` |
| `safe-content-frame` | 0.0.34 | 0.0.25 (transitive dep of `@assistant-ui/react` 0.15.1) | no peers |
| `@assistant-ui/remote-components-*` | **not on npm** | n/a | `host-react` and `runtime` are `private: true`, version 0.0.1 (PR "move remote components into the monorepo as private 0.0.1", assistant-ui/assistant-ui#10315) |

Sources: `curl registry.npmjs.org/<pkg>/latest`; `gh api repos/assistant-ui/assistant-ui/contents/packages/<pkg>/package.json`.

### Generative frame (`generative-frame`)

Docs: `/generative-frame/docs`, `/generative-frame/docs/security`, `/safe-content-frame/docs/how-it-works` on assistant-ui.com (read via the assistant-ui MCP).

- Model tool `show_widget` (args `title`, `widget_code`) and `edit_widget` (edits applied to prior code). The code streams chunk by chunk into one iframe. Scripts are held until `end()`, then run once in document order.
- **Default frame: Safe Content Frame (SCF).**
  - The iframe is `sandbox="allow-same-origin allow-scripts"` plus optional extras.
  - It loads `shim.html` from `<sha256(product+salt+parent origin)>-h<ver>.scf.auiusercontent.com`.
  - That domain is on the Public Suffix List, so every render is its own site: own cookies, storage and renderer process.
  - Content goes in by `postMessage` to the exact shim origin plus a private `MessageChannel` port. The shim re-checks the hash and renders from a Blob URL.
  - Default salt is random per render. `enableBrowserCaching` or `salt` makes it stable.
  - Self-hosting the shim needs a wildcard DNS record, a wildcard TLS certificate, and **a domain on the Public Suffix List**. Otherwise isolation silently weakens (`unsafeShimDomain` is deliberately named unsafe).
- **Alternative: `opaqueOrigin: true`.**
  - `srcdoc` iframe with `sandbox="allow-scripts"` only, origin `null`, no storage.
  - Host posts with `"*"` and filters by source window and `event.origin === "null"`.
  - A `srcdoc` frame inherits the host page's CSP. A nonce- or hash-based `script-src` on our app would break the inlined runtime.
  - Weaker process isolation: sandboxed frames share one process in desktop Chrome (but apart from the app).
- Protocol: JSON-RPC 2.0 over the port. It also accepts MCP Apps window messages, only when `event.source` is the frame window and `event.origin` is the frame origin. Verified in `node_modules/@assistant-ui/react/dist/sandbox-host/SandboxHost.js:7-60` (`isSandboxFrameMessage`).
- Height: the in-frame runtime reports content height. The host sets the iframe height. `SandboxHost` clamps to `maxHeight` (default 800 px) and ignores non-finite or non-positive values (`SandboxHost.js:70-75`, `app-frame.js` `onSizeChange`).
- Server side: none for rendering. SCF is purely client-side plus the shim host. The model side needs tool definitions and guidance text (`generative-frame/tools`, `/prompts`), plus an optional repair loop.

### MCP Apps renderer (already in our installed `@assistant-ui/react` 0.15.1)

`dist/mcp-apps/*` and `dist/sandbox-host/SandboxHost.js` exist in our version. It mounts MCP App UI resources in SCF with a JSON-RPC bridge (`callTool`, `sendMessage`, `openLink`, `updateModelContext`, display mode). `SandboxHost` calls `new SafeContentFrame(product ?? "assistant-ui-sandbox", ...)`, so the SCF dependency is already in our lockfile. This is a third option for a student-app artifact if apps are served as MCP App resources.

### Remote components

Docs: `/remote-components/docs`, `/remote-components/docs/security`, `.../html`, `.../network`.

- An HTML page from another origin shown in a sandboxed iframe that lays out like an inline element: height from content, width from the host layout, theme and CSS variables cross the frame.
- Props and function props travel over a `MessagePort`. Function props become async calls back into the host.
- Handshake: `rc/initialize` accepted only if `event.source === iframe.contentWindow`, origin matches, and a 128-bit nonce in the URL fragment matches.
- Three sandbox modes:
  - Own origin, the default: `allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox`.
  - Opaque: `null` origin.
  - SCF (`isolation="scf"`).
- The `html` prop is always opaque, or SCF.
- The host refuses a remote whose origin equals the host origin while `allow-same-origin` is set.
- Default network policy is `public`: CSP `connect-src https: wss:`. Set `network="none"` for untrusted code.
- For URL remotes, `<iframe csp>` is enforced only in Chromium (CSP Embedded Enforcement). For `html` and SCF documents the CSP is a `<meta>` inside the document, so it works everywhere.
- Packages are in the monorepo but **private, 0.0.1**, so we cannot depend on them.

## 2. Hardening comparison

### Our current frame

`ExplanationFrame` on `origin/v3-ai` (not in this stale checkout; read via `git show origin/v3-ai:apps/chat/src/components/explanation-card.tsx:94-145`):

- `<iframe srcDoc={html} sandbox="allow-scripts allow-downloads" referrerPolicy="no-referrer">`.
- Opaque origin, no `allow-same-origin`, no popups, no forms, no modals, no top-navigation. This is the same sandbox as upstream `opaqueOrigin`, plus `allow-downloads`.
- Messages: the host listener checks `event.source === frame.contentWindow`, then reads `{explainer: 'ready' | 'state'}` and replies `{explainer: 'restore'}` with `'*'`. The shape of `state` is only checked as "object".
- The comment says the page's "own policy forbids network requests". That CSP lives **inside the HTML produced by the Catalyst explainer service**, not in `apps/chat`.
- HTML is trusted-ish: the model writes only structured content JSON, and the service validates it and builds the page (`explainerService.ts`). The chat never injects model-written script.
- Size cap: the proxy route refuses bodies over 300 KB (`api/chatbots/[chatbotId]/explanations/page/route.ts`).
- App-level headers: `apps/chat/src/proxy.ts:18` sets only `Content-Security-Policy: frame-ancestors 'self' <ALLOWED_FRAME_ANCESTORS>`. No `script-src`/`connect-src` for the chat page itself. This matters because a `srcdoc` frame inherits the parent CSP (see Gaps).
- A separate frame exists in `disclaimer-modal.tsx:84`: `sandbox="allow-downloads allow-forms allow-same-origin allow-scripts ... allow-popups-to-escape-sandbox ... allow-top-navigation-by-user-activation"`. That is a permissive sandbox, and if its src were same-origin it could remove its own sandbox. I did not check what it loads **(unverified)**; it is out of scope but worth a glance.

### Knobs side by side

| Aspect | Ours (explanation) | generative-frame (SCF) | generative-frame (opaque) | remote components |
| --- | --- | --- | --- | --- |
| Where code runs | `srcdoc`, null origin | separate site per render | `srcdoc`, null origin | own origin / opaque / SCF |
| Sandbox tokens | `allow-scripts allow-downloads` | `allow-same-origin allow-scripts` (origin is not ours) | `allow-scripts` | default adds `allow-forms allow-popups allow-popups-to-escape-sandbox` |
| Script execution | on (needed) | on, after stream ends | same | on |
| Network egress | CSP in service-built HTML; no CSP in chat | CSP `connect-src 'none'`, `frame-src 'none'`, `form-action 'none'`, `base-uri 'none'`, `object-src 'none'`, no eval | same, plus the parent CSP | `public` by default (`https: wss:`); `none` available |
| Resource loads | per service HTML | scripts, styles, images, fonts from 4 CDNs by default | same | per policy |
| Storage | none (opaque) | per-site origin storage; `clearWidgetStorage` | none | own-origin or none |
| Popups / forms / top-nav | blocked | not granted by default | not granted | popups and forms granted by default; top-nav absent |
| Height | fixed by us (`FRAME_HEIGHT`) | runtime reports; host clamps to `maxHeight` 800 | same | slot CSS; `max-height` is host's job |
| Host to frame messaging | `'*'` + source check | exact origin + `MessagePort` | `'*'` + source check, best-effort | port after nonce handshake |
| Frame to host actions | state report only | `sendPrompt` (default fills the composer), `openLink`, `copyText`, `callTool`, `updateModelContext`: opt-in handlers | same | only function props the host passes |

### Exposure: can generated code read chat, cookies or the JWT?

- **Cookies and storage.** No, in all three isolating modes. Ours is opaque. SCF is cross-site. The caveat is the same-origin variant: remote components with `allow-same-origin` on our own origin would be refused by the host, but a mistake there removes the sandbox. Never combine `allow-same-origin` with a same-origin URL or `srcdoc`.
- **Chat content.** The frame sees only what the host sends: tool input/result, theme tokens, props. In generative-frame, `updateModelContext` data goes into the system prompt of later requests (capped at 4,000 characters, marked as data). That is a prompt-injection path from student-written code to the model. Turn it off for student apps.
- **JWT.** The learner's JWT never enters the frame unless we pass it. Our chat auth uses cookies or tokens on the chat origin. A null-origin or SCF frame cannot read them, and a `fetch` from it carries no cookies. Never pass tokens as props, and never give the frame a callback that attaches credentials.
- **Exfiltration channels that survive `connect-src 'none'`** (from the generative-frame security page):
  - Text passed to `sendPrompt`. The default handler puts the text in the composer and the student reviews it. Never auto-send.
  - URLs passed to `openLink`, or placed on links. Default with no handler is a new tab without confirmation.
  - Image, style, font and script URLs on allowlisted CDNs. `esm.sh`, `jsdelivr` and `unpkg` serve arbitrary npm and GitHub content, so a malicious package is also a code-source channel. Narrow with `cdnOrigins: []`.
  - Navigation of the frame itself (opaque mode): after the widget navigates, host messages may reach the new page (`"*"` target). Anything the widget could read before navigating can travel with it.
- **Prompt injection.** Student-authored code is an untrusted-by-design source; a classmate could share one. If the model reads the app's source or output (for repair, `updateModelContext`), that text can instruct the model. Treat it as data with delimiters, as upstream does.

### Concrete gaps in ours, relative to a student-app artifact

1. **CSP is not set by the host.** Safety of the explanation frame rests on the service-built HTML. A student app is arbitrary HTML, so the chat must inject its own CSP. For `srcdoc` that means a `<meta http-equiv="Content-Security-Policy">` written by us as the first element, as `generative-frame`'s bootstrap does. Note that `srcdoc` also inherits the chat page's CSP, which today has no `script-src`, so inheritance does not hurt, but a future nonce-based policy on chat would break inline scripts.
2. **No size or time limits** on student code beyond the explanation route's 300 KB. Add a code size cap (for example 200 KB), a render timeout, and a runtime cap on height.
3. **No kill switch** (global flag or per-chatbot setting, plus a "stop app" control in the panel that unmounts the iframe).
4. **Messaging uses `'*'` and trusts the `explainer` message shape** with only an object check on `state`. Fine for a place marker. For apps, define a versioned message schema, validate sizes, and rate-limit.
5. **`allow-downloads` is on.** A student app could trigger downloads. Drop it for student apps, or require a click inside the host UI.
6. **Process isolation** is only that of a sandboxed frame (shared process across opaque frames in a tab). A separate site per app needs a sandbox domain, which we do not have.
7. **Clipboard, popups and modals** are already blocked. Keep it that way. Keep `allow=""` (Permissions Policy) empty: no camera, microphone, geolocation.

### Stronger options, ranked by effort

1. Keep `sandbox="allow-scripts"` (drop `allow-downloads`), add a host-written CSP `<meta>` with `default-src 'none'; connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:`. No CDNs. Libraries are bundled by us or inlined. Same-process frames remain a risk. **This is the recommended first step.**
2. Add a separate sandbox origin for student apps: a dedicated registrable domain on the Public Suffix List with wildcard DNS and TLS, the SCF shim, and `unsafeShimDomain`. Gives per-app site and process isolation, plus working storage. This is the largest infrastructure step and needs a PSL entry. A PSL submission takes time and is outside our control **(unverified how long)**.
3. Use the public SCF at `scf.auiusercontent.com`. Zero hosting, but the content is rendered via a Blob URL on a third-party domain, and the shim host sees nothing of the content (content is passed by `postMessage`, not uploaded, per the docs). The residual risk is a dependency on a third party. A privacy or data-protection review is needed for student content **(unverified: data flow beyond the docs)**.

## 3. Usage fit

### Upgrade needed?

- The MCP Apps renderer and `SandboxHost` are **already in 0.15.1**. No upgrade needed for that.
- `generative-frame` has an optional peer `@assistant-ui/react ^0.15.0`, so 0.15.1 satisfies the range. The `generative-frame/assistant-ui` toolkit also wants `@assistant-ui/core ^0.3.26`; our lockfile has `core@0.3.1`. That is a mismatch **(unverified whether the toolkit entry works on 0.3.1; likely needs a bump of core and react)**. Using only the framework-agnostic `createWidget` / `<Widget>` from `generative-frame/react` avoids the toolkit and its peer pressure.
- Latest react is 0.15.38 (37 patch releases ahead). I did not review the changelog between 0.15.1 and 0.15.38 for breaking changes in tool UI or message APIs **(unverified)**. Upgrading is a separate, larger task.
- Remote components: not installable. They are private.

### Plugging into a canvas artifact registry

The upstream toolkit gives, per `show_widget` tool call, an **inline** widget in the thread. It has no side panel. We need a split: inline card plus panel sharing one artifact id. A workable design:

- Registry entry per artifact type: `{ type: 'student-app', title(args), render(content), actions }`.
- The tool call `toolCallId` is the artifact id. The inline tool UI shows a compact card (title, "Open") and calls the workspace `open({ kind: 'artifact', id, type })`.
- The workspace context stores only `{ type, id }` and **resolves content from the thread**. Upstream does exactly this: `resolveWidgetCode(messages, toolCallId)` replays `show_widget` / `edit_widget` calls from the thread, and `resolveWidgetOrigin` finds the first call so all versions of a widget share one storage id (`generative-frame/src/assistant-ui/history.ts`). Our current explanation item stores `html` in the workspace item (`chat-workspace-context.tsx`, `kind: 'explanation'`); for apps, store the id and look the code up, so edits show up in the open panel.
- Only one live copy of the iframe should exist at a time. The explanation card already does this (the card keeps its height with a spacer while the large view runs the only live copy). Follow the same pattern.

### Persistence across reload

- Code persists as the tool call args in the stored message (`widget_code` is a tool-call argument). Chat messages are stored server-side, so the app source survives reload and is replayed from history. Our explanation path is similar: "the message stores only the content; the page is built on demand".
- UI state inside the app does not persist by default. Upstream has `createSnapshotSaver` (debounced 500 ms, plain JSON only) and a `record(snapshot)` hook that writes snapshots through a host-supplied function, and a per-widget storage id. In opaque mode there is **no** storage, so snapshots must go through the host. Our current `places` Map for explanation state is in memory only (lost on reload).
- For student apps: persist `{ code version, snapshot }` per artifact id in our own message metadata or a small table, with a size cap. This is a data-model change, so it is a separate PR.
- Student-generated code and snapshots may contain personal data typed by the student. Retention and visibility rules apply; see `rs-data-protection-by-design` before adding a store.

## 4. Recommendation and minimal hardened design

**Adapt.** Reuse our `ExplanationFrame` approach, generalized into a `SandboxedApp` component, and take upstream's CSP builder and handshake as the design reference. Do not take the upstream toolkit in PR 1 or PR 2.

### Minimal hardened design for student-authored mini apps

1. **Frame.** `<iframe srcDoc sandbox="allow-scripts" referrerPolicy="no-referrer" allow="">`. Never add `allow-same-origin`, `allow-popups`, `allow-forms`, `allow-modals`, `allow-top-navigation*`, or `allow-downloads`.
2. **CSP.** Host-built `<meta>` CSP as the first child of `<head>`, `default-src 'none'`, `connect-src 'none'`, `frame-src 'none'`, `form-action 'none'`, `base-uri 'none'`, `object-src 'none'`, `worker-src blob:` only if needed, inline scripts and styles, images from `data:` and `blob:` only, no CDN. Keep a `buildCsp(options)` helper that drops anything that is not a plain https origin, as upstream does. The student's HTML cannot lift a CSP that comes first, but cannot be relied on as the only layer: also strip or neutralize a student-provided CSP `<meta>` or `<base>` by parsing and rebuilding the document **(design choice; upstream wraps code in its own bootstrap document instead of editing it)**.
3. **Libraries.** Offer a small set we bundle and inline (for example a chart or a Markdown renderer), versioned and checked by us. This avoids the CDN allowlist.
4. **Messages.** Versioned `{app: 1, type: 'ready'|'state'|'resize'|'prompt'}`. Host verifies `event.source === iframe.contentWindow`, drops anything else, validates types and sizes, and rate-limits. Prefer a `MessageChannel` port transferred after a `ready` message. Host replies with `'*'` is unavoidable for a null origin, so never send secrets down the channel.
5. **No capabilities by default.** No `callTool`, no `updateModelContext`, no `openLink`, no clipboard. `prompt` only fills the composer for review, never sends.
6. **Limits.** Source up to about 200 KB, height clamp (for example 800 px inline, panel height otherwise), render timeout, a `Stop app` control, and unmount on panel close. Pause CPU-heavy apps with a visibility check **(design suggestion)**.
7. **Kill switch.** Per-chatbot lecturer setting plus a GrowthBook flag, like the explanation toggle. Student apps off by default.
8. **Provenance label.** The panel header says the app was written by the student with AI help, and runs isolated without network, to counter UI spoofing (a fake login form is the standard phishing risk).
9. **Persistence.** Source from the stored tool call. UI state through a host-side snapshot with a size cap, and only after a data-protection ruling.
10. **Tests.** Behavior tests only: the sandbox attribute is exactly the allowed set, the CSP string forbids network, a message from another window is ignored, oversize code is rejected. No tests that pin prose.

### Main open risks

- **Same-process frames** without a separate sandbox origin: a renderer exploit or CPU abuse affects the tab. Mitigate with limits and the kill switch. Option 2 above removes it.
- **`srcdoc` inherits the chat page CSP.** A future strict CSP on chat could break student apps silently. Add a Playwright check that a student app renders, under the real chat headers.
- **Exfiltration through allowed channels.** With no CDN and no `openLink`, remaining channels are `prompt` text (reviewed by the student) and in-frame navigation. Low risk; confirm in browser tests that `connect-src 'none'` and `navigate` behave as expected **(unverified, needs a browser run)**.
- **Prompt injection through app source into the model** if we ever feed code or output back (repair loop). Wrap as data.
- **Content moderation and abuse** by students: no bot-detection or content filter exists in any option. Needs a product ruling.
- **Upstream maturity.** `generative-frame` is 0.0.12; its changelog shows recent security fixes (for example GHSA-36w8-pg57-jp97, spec props skipped catalog validation through prototype keys; GHSA-qr6m-wmp5-9mvh, compiler can leave server-only code in the client bundle). Remote components are private. Pin exact versions if adopted later.
- **Privacy of the public SCF host** if option 3 is considered: needs a data-protection review.

## Sources

- assistant-ui docs (MCP `search_docs` / `read_page`): `/generative-frame/docs`, `/generative-frame/docs/security`, `/safe-content-frame/docs/how-it-works`, `/safe-content-frame/docs/mcp-apps`, `/remote-components/docs`, `/remote-components/docs/security`, `/remote-components/docs/html`, `/docs/tools/mcp-apps`, `/examples/artifacts`, `/docs/tools/generative-ui`.
- Upstream source (GitHub `assistant-ui/assistant-ui`, read through `gh api`): `packages/generative-frame/src/csp.ts`, `src/assistant-ui/history.ts`, `src/assistant-ui/snapshotSaver.ts`, `src/assistant-ui/toolkit.tsx`; `packages/*/package.json` for versions and `private` flags. PRs: #9103 (stream widgets), #9268 (shim domain, opaque frames), #10315 (remote components private 0.0.1), #10602 and #10610 (remote-components URL and CORS hardening).
- Advisories listed by `gh api repos/assistant-ui/assistant-ui/security-advisories`: GHSA-36w8-pg57-jp97, GHSA-qr6m-wmp5-9mvh (titles only; I did not read the full text).
- Local: `node_modules/@assistant-ui/react/dist/sandbox-host/SandboxHost.js`, `dist/mcp-apps/app-frame.js` (0.15.1); `origin/v3-ai:apps/chat/src/components/explanation-card.tsx`, `.../services/explainerService.ts`, `.../api/chatbots/[chatbotId]/explanations/page/route.ts`, `.../components/workspace/chat-workspace-context.tsx`, `apps/chat/src/proxy.ts`, `apps/chat/src/components/disclaimer-modal.tsx`.

## Limits of this research

- No code was run and no browser test was done. Everything about runtime behavior comes from docs and source.
- The checkout is 514 commits behind `origin/v3-ai`, so our files were read from `origin/v3-ai` via `git show`.
- I did not read the Catalyst explainer service source, so the CSP inside its HTML is taken from the code comment in `ExplanationFrame`, not verified.
- `gh api` and `npm` calls ran outside the sandbox because TLS verification failed inside it. They were read-only. One mistyped `gh api -f` became a POST to the issues endpoint and was rejected with HTTP 422; nothing was created.
