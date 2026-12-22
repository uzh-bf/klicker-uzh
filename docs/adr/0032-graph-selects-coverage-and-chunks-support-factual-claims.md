---
type: Decision Record
title: 'The graph selects coverage; chunks support factual claims'
description: The graph chooses which topics examples cover, and only document passages prove facts.
---

# 32. The graph selects coverage; chunks support factual claims

## Key points

- The knowledge graph selects concepts and coverage for generated examples.
- Every fact in an example must refer to an exact passage of the ingested documents. A graph node or edge alone makes the example invalid.
- The link from graph to passage must therefore be kept.

## Status

Accepted

## Context

Knowledge-graph nodes and edges are useful for selecting concepts and
relationships, but treating graph assertions as independent evidence would make
generated answers difficult to reproduce and could preserve unsupported claims.

## Decision

Response-example generation uses the knowledge graph to select concepts,
relationships, and coverage. Every factual claim in an ideal reply resolves to
exact chunks from the matching ingested corpus. A factual claim supported only
by a graph node or edge makes the candidate invalid.

## Consequences

- The corpus-to-graph manifest must preserve chunk lineage.
- Lecturer review can trace factual claims to the ingested material.
- Graph structure can expand coverage without becoming a second factual source.
