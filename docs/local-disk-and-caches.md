---
type: Guide
title: Local Disk and Caches
description: How Turbo and pnpm caches are laid out across worktrees, why they can grow, and the commands that reclaim space safely.
timestamp: '2026-12-22'
tags:
  - environment
  - caching
  - worktrees
---

# Local Disk and Caches

**Never set a custom Turbo cache directory.** Linked worktrees share the cache of the main checkout automatically. A `cacheDir` override or a `--cache-dir` flag would give every worktree its own copy again.

## Key points

- One Turbo cache serves all worktrees. It is limited to 10 GB and 14 days.
- pnpm uses its default store for the whole machine. A `.pnpm-store` folder in a worktree is a leftover that can be deleted.
- `pnpm disk:usage` reports, and the `clean:*` commands delete. All of them support `--dry-run`.
- Stop the dev stack before you clean generated files.
- When a worktree is finished, stop it, clean it, and remove it, in that order.

## Turbo cache

The cache lives in `.turbo/cache` of the **main checkout**. `turbo.json` sets the limits (`cacheMaxSize`, `cacheMaxAge`). Turbo removes the oldest entries in the background whenever `turbo run` starts, so old worktrees age out without help.

Build outputs exclude `.next/cache` and `.next/dev`. Including them would add about 100 MB to every cached build.

In CI, `check.yml` uses only the remote cache. The Playwright workflow caches the local `.turbo` folder.

## pnpm store

- `pnpm store path --silent` prints the active store. On macOS this is `~/Library/pnpm/store/v11`; pnpm 12 still uses the v11 format. The repository's `.npmrc` sets no `store-dir`.
- The devcontainer mounts the volume `klicker-uzh-pnpm-store-v1` at `/pnpm/.pnpm-store` and at `<workspace>/.pnpm-store`, the old fallback location. See the [devcontainer README](../.devcontainer/README.md).
- When pnpm 12 finds no writable parent folder that supports hard links, for example in a sandbox, it uses `<project>/node_modules/.pnpm-store`. Both this folder and an older `.pnpm-store/` in the worktree can be rebuilt, and `clean:worktree` removes them.

## Cleanup commands

| Command                         | Effect                                                                                                                                                   |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm disk:usage`               | Reports the largest consumers, pnpm stores, generated data per worktree, and worktrees that look finished. Deletes nothing                               |
| `pnpm clean:cache`              | Deletes this worktree's `.turbo`, `node_modules/.cache` and `.next/cache`                                                                                |
| `pnpm clean:generated`          | Deletes build and test output (`.next`, `dist`, `out`, `coverage`, Playwright reports). Refuses while dev server ports answer, unless you pass `--force` |
| `pnpm clean:worktree -- <path>` | Deletes all of the above plus `node_modules` and `.pnpm-store` of a finished worktree. Refuses the main checkout                                         |

The clean commands never touch tracked files or the generated GraphQL client documents that running dev servers need.

## Removing a finished worktree

```bash
devrouter stop <path-to-worktree>   # stop its container and routes
pnpm clean:worktree -- <path>       # delete generated data
git worktree remove <path>          # remove the worktree, keep the branch
```

`pnpm disk:usage` suggests worktrees that are clean, fully merged into `v3`, and inactive for more than 30 days. A branch that was merged only into `v3-ai` does not appear until `v3` contains it.
