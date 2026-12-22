---
type: Solution
title: 'Test a build cache through the packages that use it'
description: Prove a Turbo cache by restoring it and compiling a cold consumer.
module: ci
date: 2026-09-06
problem_type: workflow
severity: low
tags: [turbo, cache, generated-code, ci]
---

# Test a build cache through the packages that use it

## Key points

- A cache is complete when a fresh consumer compiles and passes its tests with it.
- A missing folder of generated source is not automatically a problem. Prisma and GraphQL export files from `dist`.
- Check the exports of the package before you add more folders to the Turbo outputs.
- Caches of different tasks are not interchangeable. `build:test` does not fill the cache for `build`.

## Context

Prisma and GraphQL generate source files outside `dist`. That suggests incomplete caches, but a test showed otherwise. After Prisma was restored from the cache, `src/prisma/client` was missing, and GraphQL and the general worker still compiled. The GraphQL tests passed as well.

## Guidance

1. In a separate checkout, delete the generated and built files of the package. Keep a copy.
2. Restore its cache.
3. Compile a consumer that has no cache, and run its tests.

A consumer that imports generated source directly needs its own test.

## Source

- [Prisma exports](../../../packages/prisma/package.json) and [Rollup configuration](../../../packages/prisma/rollup.config.js)
- [GraphQL Rollup configuration](../../../packages/graphql/rollup.config.js), which copies the public maps into `dist`
- [Results of the hosted test](../../../project/2026-09-06-hosted-build-cache-compatibility.md)
