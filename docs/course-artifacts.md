---
type: Architecture
title: Course Artifacts
description: How Klicker shows, remixes, hands in and reviews interactive pages that an external artifact service stores and renders.
timestamp: '2026-12-22'
tags:
  - courses
  - chat
  - integration
---

# Course Artifacts

A course can offer interactive HTML pages. An external artifact service stores the pages and renders them in a sandbox. Klicker is a client of that service and never handles the HTML as markup of its own.

## What Klicker stores

`CourseArtifact` keeps the reference of a page in a course: title, task, hand-in settings and the ids of the artifact and its course deployment. An artifact can be in a course only once unless it was withdrawn; a partial unique index in the migration ensures that, because Prisma cannot express it. `CourseArtifactWork` keeps, per participant, the id of their own version, the revision they handed in, points and feedback. Current content stays in the service. A hand-in names one immutable revision, so later changes by the student do not affect it, and `handedInHtml` keeps a frozen copy as a record that does not depend on the service. Lecturers view the hand-in through the service; Klicker never renders the copy.

## When it is available

The feature exists only where all of `ARTIFACT_SERVICE_URL`, `ARTIFACT_SERVICE_AUDIENCE`, `ARTIFACT_SERVICE_ISSUER` and `ARTIFACT_SERVICE_SIGNING_KEY` are set (backend and chat). `ARTIFACT_SERVICE_SIGNING_KEY_ID` is optional. In the cluster, `artifactService` in the Helm values sets all but the signing key, which comes from the backend and chat Secrets; it is off by default. Without them, Manage shows no tab, the API returns empty lists and answers saved links with "not found", and the chat has no artifact tools. Nothing is deleted, so hand-ins and reviews are back once the settings are. Assessment courses never offer artifacts.

## Who may do what

Klicker decides access and then signs a statement that is valid for at most 60 seconds: who acts, in which role, in which course. `createArtifactServiceClient` in `packages/util` is the only place that signs one. Call it only after the check:

- Lecturers: `withPermission` on the course, in `packages/graphql/src/services/courseArtifacts.ts`.
- Participants: `courseArtifactVisibleTo`, which asks for a `Participation`. `isActive` plays no role, see [Domain Model](./domain-model.md).

## Changing a version in the course chatbot

The page tells the embedded chat which artifact is open. That id is only a hint: `findOpenCourseArtifact` in `apps/chat` checks access again, and the tools `read_artifact` and `change_artifact` are bound to the result. The model cannot name another artifact, and it always works on the student's own version, never on the original. After a change, the chat posts `klicker:artifact-updated` to the page, which loads the new version.

## Rendering

`ArtifactFrame` in `packages/shared-components` asks for a new view address each time it loads, because the addresses expire. Do not store them and do not render artifact HTML in any other way.

## AI replies inside an artifact

A page can call `klicker.reply({ instructions, messages })` and gets a text back. It has no network access, so the question travels as messages: page, viewer of the service, `ArtifactFrame`, then the mutation `replyInCourseArtifact`. The viewer accepts a channel only from Klicker's own sites, and `ArtifactFrame` sends it only to the address it opened. Without `onReply`, as in Manage, the frame answers that replies work for students and no model is called.

The backend checks access and calls `POST /api/chatbots/[chatbotId]/artifact-replies` of the chat app at `APP_ORIGIN_CHAT` with a token that is valid for one minute, one participant and one chatbot. The chat app owns models and credits, so it chooses the model like a chat turn, including the fallback without credits and the monthly budget of the owner, and charges the student. The course chatbot is the first published one.

`CourseArtifactReply` stores the charge and nothing of the conversation. The model provider is told not to store the conversation either (`store: false`), whatever `CHAT_OPENAI_STORE_RESPONSES` says for chats. The id of a reply comes from the page of the student, so a request that arrives twice is answered and charged once. An advisory lock per participant admits one reply at a time, also across pods; otherwise parallel requests could all pass the credit check. The model is chosen only after that, when every earlier reply is charged. There are at most 40 replies in ten minutes, because a page could ask in a loop. A failed model call is not charged. The gateway is asked to keep the texts out of its logs.
