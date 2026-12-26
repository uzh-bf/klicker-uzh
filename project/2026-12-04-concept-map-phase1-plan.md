# Concept map phase 1: link focus, guided start and answer concepts

Date: 2026-12-04. Target branch: `v3-ai`. Branch: `enhance/concept-map-phase1`.
Approval mode: executable batch (task brief from the coordinating session).
Ceremony tier: full path (visible learner UI in `apps/chat` and the shared
viewer; no schema, API contract or data-flow change beyond one additive
mention field).

## Outcome

Three changes to the learner concept map in the chat app, all automatic, with
no lecturer curation, no learner data and no schema change:

1. A concept link in an answer opens the docked map if it is closed and centres
   the concept in the part of the canvas no overlay covers. The workspace's
   aria label is translated.
2. Guided start: the map opens on 3–5 core concepts and their neighbours
   instead of the whole overview. The full map stays one click away.
3. A "Concepts in this answer" strip under each finished reply shows at most
   five confident concept matches. Each chip offers focus, quiz me and explain.

## Authority

- Granted: local commits, pushes to `enhance/concept-map-phase1`, a draft PR
  into `v3-ai`, `/final-review` per repository standing approval once CI and
  feedback settle, local devrouter stack and a disposable local FalkorDB.
- Withheld: merging, marking ready, adding reviewers, any staging or
  production change.

Terminal: draft PR with green CI, German before/after screenshots inline, the
gitignored roadmap updated, to-dos 104 and 531 ticked.

## Design decisions

- **Guided start scoring.** Candidates are the overview's nodes, which the
  server already selects as the 50 best-connected concepts. The score re-ranks
  that pool by the mean of three percentile ranks:
  - connections: the node's graph-wide degree;
  - source passages: cited pages across its sources (a source without pages
    counts once);
  - teaching order: the earliest relative position at which the concept is
    cited in any of its documents (first cited page divided by the latest page
    any overview concept cites in that document). Documents are never ordered
    against each other, because no field records their teaching order.
  A build without page evidence gives every concept the same order rank, so the
  score falls back to connections and passages. AI-inferred prerequisites are
  not used.
- Core count: 3 below 12 overview concepts, 4 below 20, else 5. Graphs with 8
  or fewer concepts show the whole overview.
- Each core concept brings up to three of its best-connected direct neighbours;
  a neighbour shared by two cores appears once. Only edges that touch a core are
  drawn, so each core forms its own cluster. Core concepts get an emphasised
  outline, and a row above the canvas lists them as buttons.
- Guided start is an opt-in viewer prop: the lecturer viewer is unchanged.
- **Answer concept confidence.** The mention matcher reports how each phrase
  matched: the full label, an alias head, or a singular/plural form. A chip
  needs a concept with at least one source passage; an inflected form of a
  single-word label is left out. Verbatim matches rank first, then text order;
  at most five chips; no chip when nothing qualifies.
- The strip reads the cached per-part mention lookups, so it adds no request.
- Chip actions reuse the map's prompts: focus opens the map, quiz me switches to
  Quizzer like "Teste mich dazu" (hidden without that mode), explain switches to
  Explainer when the chatbot offers it and drafts the explanation prompt.
  Actions draft into the thread composer through a hook shared with the map
  panel, so no in-message edit composer is touched.

## Test portfolio

| Risk or behaviour | Obligation | Seam | Existing protection |
| --- | --- | --- | --- |
| Core selection ranks by the three signals and ignores order without pages | add new | `selectGuidedStart` unit test with synthetic nodes | none |
| Small graphs show the whole overview | add new | same unit test | none |
| Mention match kind (label, alias, form) | extend existing | `packages/knowledge-graph/test/retrieval.test.ts` | matcher tests without kind |
| Chip filter drops unsourced and single-word inflected matches, caps at five | add new | pure filter in `apps/chat/test/concept-links.test.ts` | none |
| Clicked concept lands in the visible canvas area of a newly opened panel | none in CI | host Playwright check and browser verification | `Y-chat-knowledge-graph.spec.ts` covers focus, skips without FalkorDB |

## Slices

1. **Link focus and aria label (to-dos 104, 531).** Reproduce on the local
   stack, then fix the centring in `KnowledgeGraphViewer.tsx` and translate the
   label in `ChatKnowledgeGraphWorkspace.tsx` and `packages/i18n`.
2. **Guided start.** `knowledgeGraphView.ts` (scoring), `knowledgeGraphState.ts`
   (show the stored full overview), `KnowledgeGraphViewer.tsx` (prop, core row,
   full-map button), `knowledgeGraphCytoscape.ts` (core style),
   `knowledgeGraphLabels.ts`, `ChatKnowledgeGraphViewer.tsx`, i18n.
3. **Answer concept strip.** `retrieval.ts` and the chat route types (match
   kind), `ChatGraphConcepts.tsx` (filter and hook), `ChatKnowledgeGraphPanel.tsx`
   (shared prompt hook), `chat-workspace-layout.tsx` (context callbacks),
   `thread.tsx` (strip under finished replies), i18n.
4. **Docs and verification.** `docs/chat-platform.md`, German screenshots,
   draft PR.

## Progress

- 2026-12-04: worktree created from `origin/v3-ai` `15cb7f0f12`. Design
  critique from the advisor applied (teaching-order honesty, opt-in prop,
  composer scope, no extra mention requests). Next: reproduce slice 1.
- 2026-12-04: slice 1 committed. The real cause was a race: a freshly opened
  panel also loaded the overview, so the concept's neighbour read hit the
  one-read-per-participant limit (429), and the error banner shrank the canvas
  after centring. Fix: skip the overview while a focus is pending, retry one
  short 429, re-centre on resize until the learner pans or zooms.
- 2026-12-04: slice 2 built. Guided start opens on core concepts with up to
  three neighbours each (four showed nearly every concept of a 22-concept
  graph), centred on the cores. Verified in German on the local stack with the
  synthetic `guided-start` fixture.
- 2026-12-04: slice 3 built. The matcher reports `label`, `alias` or `form`;
  the strip keeps sourced verbatim matches and multi-word forms (at most five)
  and reads the per-part lookups the answer links already made. Each chip has
  focus, quiz (Quizzer only) and explain (Explainer when offered) actions that
  draft into the thread composer. Verified in German on the local stack.
- 2026-12-04: slice 4. Packaging: about 1,100 substantive lines (including the
  synthetic fixture and tests) in three separable commits, one PR into
  `v3-ai`. Not stacked: a native stack rooted on `v3-ai` cannot use the stack
  final review, and the slices share one reviewer audience and runtime.
