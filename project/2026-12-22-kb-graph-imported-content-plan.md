# Knowledge graphs from imported content: build plan

Status: in progress. Supersedes the parked design in PR 7183.

## Goal

A lecturer can build a knowledge graph from recordings and documents that an operator imported into the knowledge base. Today a graph reads only files added in the app, so a knowledge base that holds only imports cannot have one.

Done when a staging knowledge base that holds only imported recordings gets a published graph from one requested build, and scheduled preparation starts no build because of imports.

## Decisions

| Topic | Decision | Reason |
| --- | --- | --- |
| Web pages | Left out. Only sources stored as video, document, Word file, PDF or slides are read. | A crawled web corpus can serve several knowledge bases. It is not specific to a course and would dominate the graph. |
| Where the filter runs | In the retrieval service, before its scan limit. Klicker checks the answer and refuses other types. | A large web corpus could fill the limit and cut off the recordings. |
| Who triggers an export | Only a build a lecturer requests, with the setting switched on. | An import must not spend quota without a request. |
| Where imported sources are kept | With the build, marked as imported. The content digest reads them from the build it is compared with. | A requested rebuild does not make the published graph stale. Students keep the concept map while the new build runs or if it fails. |
| Scheduled preparation | Keeps the imported sources of the published build and never reads new ones. | The next requested build picks up new imports. |
| Graph worker | No change planned. Text files go through document processing like any other file. | That service accepts Markdown and reports the hash of the file it read, which the worker checks. |
| Incomplete text | The build is refused if any selected source cannot be read completely. | A graph that silently misses a lecture looks complete. |
| Access to source text | A separate permission in the scope token. Chat tokens do not carry it, and chat does not offer the tool to the model. | Chat uses the same service with a token for the same knowledge base. |

## Changes from the parked design

- The graph worker change is dropped, subject to the staging check below.
- Web pages are excluded instead of bundled.
- The export runs in the backend when the build is requested, because the build pins its sources and their hashes when it is created.
- The cost estimate stays a fixed amount per quality level. The export refuses more than 200 sources or 10 MiB of text, and the existing cost cap per build still applies.

## Delivery

1. Retrieval service: return the stored text of one source, and filter the source list by type. Merge request 143 in `mcp-doc-query`.
2. Klicker, one pull request into `v3-ai`: one migration, the setting in the graph panel, export and build, digest and preparation, cleanup when a knowledge base is deleted, user documentation.

The retrieval service deploys first. The backend and the general worker must both run the new version before the first build with imports, because an older worker would not publish its result. Until then a build with the setting on is refused with a message and reserves no cost. Knowledge bases without the setting behave as before.

## Checks on staging

- The graph worker accepts an exported text file, and its hash matches.
- An import-only knowledge base gets a published graph. A mixed one keeps its files and adds the imports.
- The recording text is complete and does not repeat the transcript.
- With the setting off, a build matches today's behaviour.
- A chat on the same knowledge base does not offer the source-text tool.

## Known limits

- Imported sources have no material category. An imported syllabus stored as a document enters the graph.
- Sources identified only by a file name or web address cannot be exported.
- If the backend stops while it stores the text files, the build is sent anyway and fails in the graph worker. The quota is released then.
- Replaced text files stay in storage until the knowledge base is deleted.
- The retrieval service lists at most 5,000 stored chunks per request. A knowledge base with more recording and document chunks than that is refused.

## Needs separate approval

Merging, deployment to staging and production, and every paid build.
