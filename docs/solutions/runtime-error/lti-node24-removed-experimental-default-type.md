---
type: Solution
title: 'LTI crashed on a flag that Node 24 removed'
description: A removed Node flag stayed hidden until pods restarted, because a floating image tag had not been rolled out.
module: lti
date: 2026-08-05
problem_type: runtime_error
severity: high
symptoms:
  - 'The stg lti Deployment sat in CrashLoopBackOff with over 100 restarts.'
  - 'The container exited immediately with: node: bad option: --experimental-default-type=module'
  - 'https://lti.klicker.stg.df-app.ch returned a 503 with the HAProxy body "No server is available to handle this request."'
  - 'ArgoCD reported app-klicker as Synced but Progressing rather than Healthy.'
root_cause: 'The lti Dockerfile CMD passed --experimental-default-type=module, a flag Node removed before the base image was bumped to a Node 24 Alpine tag. The flag was already redundant because apps/lti/package.json declares "type": "module" and turbo prune copies it into the runner image.'
tags:
  - node24
  - docker
  - esm
  - lti
  - deployment
---

# LTI crashed on a flag that Node 24 removed

## Key points

- **Symptom:** every LTI pod exits with `bad option: --experimental-default-type=module`, and the ingress answers with 503.
- **Cause:** the Dockerfile still passed a flag that no longer exists in Node 24.
- **Fix:** start with plain `node`. The `package.json` already says `"type": "module"`.
- The error stayed hidden for weeks, because a floating image tag did not restart the pods.
- After a rollout that follows a long pause, check that **every** Deployment is ready.

## Problem

The base image had moved to Node 24, but the staging pods kept running the old image until the next real restart. The image build could not catch the error, because nothing runs the start command until a container starts.

In ArgoCD, the application was `Synced` but stayed `Progressing`. One crashing service does not stop the others from rolling out.

## Solution

```dockerfile
CMD ["node", "apps/lti/dist/index.js"]
```

Node takes the module type from the nearest `package.json`. `turbo prune --docker` copies `apps/lti/package.json` into the image, so the flag was not needed. The other services start in the same way.

## Prevention

Staging now deploys exact commits, so an image no longer waits unnoticed ([Staging promotion](../../ci-and-deployment.md#staging-promotion)). For a change of the Node version, start the image once and do not stop at the build.
