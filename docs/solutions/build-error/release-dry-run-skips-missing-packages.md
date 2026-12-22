---
type: Solution
title: 'A successful release dry run can skip packages'
description: standard-version ignores missing bump targets, so check that every configured package was processed.
module: release
date: 2026-09-07
problem_type: build_error
severity: medium
symptoms:
  - Release dry-run exits successfully without processing all intended packages
root_cause: standard-version 9.5.0 ignores missing bump targets while configured directory strings contain missing separators and moved paths
tags: [release, standard-version, monorepo]
---

# A successful release dry run can skip packages

## Key points

- **Symptom:** the dry run exits with 0, but some packages do not get the new version.
- **Cause:** `standard-version` 9.5.0 silently ignores configured files that do not exist.
- **Fix:** correct the paths in [`.versionrc.js`](../../../.versionrc.js). Every directory needs its trailing slash.
- Check that the output lists every configured package. The exit code proves nothing.

## Problem

The release configuration builds each path from a directory and `package.json`. Seven directories had no trailing slash, and LTI and Hatchet still pointed to their old locations. All of these were skipped without a message. Looking at the exit code, the root version and the changelog did not reveal it.

## Solution

The paths were corrected, without adding further packages to the intended set. The dry run then processed every configured target.

## Prevention

Before a release:

1. Run the dry run with the pinned Node version.
2. Compare the packages in its output with the list in `.versionrc.js`, and check that each file exists.
3. Confirm that the dry run changed nothing: no package file, changelog, commit or tag.

The release and its publication need their own approval.
