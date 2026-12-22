---
type: Decision Record
title: 'Sonar analysis credentials stay out of contributor-controlled execution'
description: The SonarCloud token never reaches code from contributors, and unverified coverage is left out.
---

# 43. Sonar analysis credentials stay out of contributor-controlled execution

## Key points

- Only the trusted analysis workflow gets the SonarCloud token, and it never runs contributor code.
- Pull requests from forks and Dependabot cannot be analyzed. They show a named "unavailable" result, and the check is not required.
- Coverage is imported only from a run that belongs to the analyzed commit. Otherwise it is missing, not zero.

## Status

Accepted

## Context

SonarCloud checks maintainability and duplication, and it also receives test coverage. Two things are hard to correct later:

- **The token.** It allows uploads to our project. If a workflow ran contributor code while the token is available, that code could influence the upload or steal the token. GitHub gives no secrets to pull requests from forks and Dependabot.
- **The coverage.** SonarCloud believes any report. A report from another commit looks reliable but describes different code.

## Decision

- Only the trusted workflow receives the token, and only for the upload. It checks out the code as data and runs no build, test or lifecycle script of the contributor.
- Where the token is not available, the analysis ends with a named "unavailable" result. The check is not required there. Making it required needs a reviewed trusted way to analyze such pull requests first.
- Coverage is imported only if GitHub's metadata links the run to the analyzed commit and the run recorded which source it tested. A missing or unverified report is left out and reported, and coverage then reads "not computed". A wrong identity fails the step.
- A pull request is compared with its base, and a branch is analyzed as itself. Outdated runs of the same pull request are canceled.

## Consequences

- Forks and Dependabot have no Sonar result, and none may be used as proof for their merge.
- There is no minimum for coverage as long as the baseline is unknown.
- The quality gate is awaited only for pull requests. A short-lived branch measures its new code against the merge base and cannot pass a branch gate.
- The settings in SonarCloud itself, including a corrected branch type, are a separate step that needs approval.
