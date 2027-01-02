# Knowledge graphs from imported knowledge-base content

Status: proposed design, parked. Nothing is implemented.

## Goal

A knowledge-base graph build can also use content that was imported into a Klicker knowledge base through the operator import lane: PDF sections, web pages and lecture-recording transcripts. Today only uploaded course-content documents (`KBResource`, `COURSE_CONTENT`, active content hash) feed a build.

Done when a staging knowledge base whose content is only imported gets a published graph from one explicit rebuild, and the scheduled preparation neither starts nor loops builds because of the change.

## Facts that shape the design

- A graph source is a URL plus the sha256 of the fetched bytes. Klicker's source digest, staleness check and cost settlement key on `(resourceId, contentSha256)`. Imported content has neither.
- The graph worker sends every remote source through doc-processing. That step is wasted on text that is already chunked.
- Klicker reads imported content only as an inventory, through the scoped `doc_query_sources` companion tool of the knowledge-base MCP server. No tool returns a source's chunk text. The data-ingestion CLI has no chunk export either.
- Scheduled graph preparation rebuilds opted-in knowledge bases whose source digest moved. If imported content silently joined the digest, the next sweep would rebuild every knowledge base with imports and spend quota without a per-build approval.
- Imported content ranges from large sets of one-chunk web pages to knowledge bases with thousands of chunks. Each build has a cost cap.

## Design

1. **doc-query (`mcp-doc-query`).** Add a scoped companion tool `<tool>_source_text`, registered next to `<tool>_sources` under the same token scope. Given a source identity from the inventory, it returns that source's chunk texts in document order, with a cursor. It carries no embeddings and no frame images, and is read-only.
2. **Klicker, opt-in.** Add a per-knowledge-base setting "include imported content in the graph", off by default. Only a lecturer or operator action sets it. Scheduled preparation reads it like the other graph settings, so a knowledge base without the opt-in behaves exactly as today. One migration.
3. **Klicker, snapshots.** When a build starts on an opted-in knowledge base, the worker exports the imported sources through the new tool. It writes them as immutable markdown snapshot blobs in the owner's container and hashes each blob. It then adds them to the build's source list with that hash, so pinning, the digest and settlement work unchanged.
   - Sources are bundled: many small web pages become a few snapshot files grouped by origin, and each recording or document becomes one file.
   - Recording snapshots carry the transcript text and the slide or frame descriptions the import already stored, not images.
4. **Graph worker (`kg-content-generation`).** A source marked as markdown skips doc-processing and is read as prepared markdown. Everything else stays as is.
5. **Cost.** The existing estimate and the per-build cap apply. The estimate counts snapshot size, so a very large knowledge base is refused at the cap instead of running over it.

Student-facing settings are untouched: concept map visibility, graph search and interactive explanations keep their current values. Production rebuilds remain an explicit per-knowledge-base decision.

## Delivery

- doc-query MR: the companion tool and its tests.
- kg-content-generation MR: the markdown-source branch and its test.
- Klicker stack into `v3-ai`:
  1. Schema and setting: the migration, the GraphQL field and the manage toggle.
  2. Snapshot export and dispatch: the worker, the digest and the estimate.
- Order: doc-query and kg-content-generation deploy first, because they are backward compatible. Klicker follows. Staging test on one import-only knowledge base, then on one mixed knowledge base.

## Open points

- Whether existing recording imports carry frame descriptions is not yet checked. The source-text tool can report it once deployed, and that decides whether recording snapshots include them.
