---
type: Solution
title: 'Built Node services need explicit ESM imports'
description: Catch package-directory imports that TypeScript and Vitest accept but the production Node ESM loader rejects.
module: mcp-student
date: 2026-08-26
problem_type: runtime_error
severity: high
symptoms:
  - 'The student MCP container exited with code 1 immediately after startup.'
  - 'Node reported ERR_UNSUPPORTED_DIR_IMPORT for @apollo/client/core.'
  - 'TypeScript compilation and the package unit tests still passed.'
root_cause: 'Apollo Client 3 directory subpaths lack package exports, while TypeScript and Vitest resolved them more permissively than the production Node ESM loader.'
tags:
  - node
  - esm
  - apollo-client
  - mcp
  - docker
  - runtime
---

# Built Node services need explicit ESM imports

## Key points

- **Symptom:** the container exits at startup with `ERR_UNSUPPORTED_DIR_IMPORT` for `@apollo/client/core`.
- **Cause:** Apollo Client 3 has no package exports for its folders. TypeScript and Vitest accept such imports, but Node does not.
- **Fix:** import the file, for example `@apollo/client/core/index.js`.
- Compiling, unit tests and a successful image build do not prove that Node can load the result. Import the built file once.

## Problem

The student MCP image was built without errors and crashed before its health endpoint answered. TypeScript copies the import path into the output unchanged, and Vitest resolves it with its own rules. Loading `dist/graphqlClient.js` with Node showed the same error locally, without credentials or services.

## Solution

[graphqlClient.ts](../../../apps/mcp-student/src/graphqlClient.ts) imports `@apollo/client/core/index.js` and `@apollo/client/link/persisted-queries/index.js`. The build in [package.json](../../../apps/mcp-student/package.json) then loads the compiled file with Node. A wrong import now fails the build before an image is published.

## Prevention

Give every Node service that is not bundled such a step. Load the entrypoint, or the smallest built file that contains all external imports.
