---
type: App Guide
title: Course Images and Video Frames
description: How chat selects, authorizes and shows document figures and recording stills, and how their storage is configured.
timestamp: '2026-12-22'
tags:
  - chat
  - ai
  - rag
  - storage
---

# Course images and video frames

**Chat shows only images that the current turn's document search returned, and it checks access again on every image request.** The model picks an image with `show_course_image` or `show_video_frame`. The selection is saved in the assistant message, and only saved selections are served.

## Key points

- Only images saved with an assistant message are served, and access is checked again on each request.
- Updating or withdrawing a resource hides its images in old answers too.
- Without storage configuration, the image tools do not appear at all.
- By default the model never sees the images. It selects by caption and description.
- Klicker stores frames of recordings and never the recording itself.

## Access rules

The image route requires the participant's own stored message, the chatbot's current knowledge-base scope, and a `READY`, non-deleted resource whose active version equals the selected one. Updating or withdrawing a resource therefore hides its images in old answers. Chat validates the manifest and the hash of the bytes before serving.

Images load through chat's authenticated transport, including the Bearer fallback for embedded chats. Tokens never appear in image URLs.

## Display

- The tool returns a `placement_marker` that the model puts in its own paragraph. Answers without a marker show the images below the text. Images render after the message has finished, because the route authorizes the saved message.
- Captions are original processor text and also serve as alt text. An ambiguous caption match stays empty.
- Generated descriptions help the model choose. They are untrusted evidence, not lecturer content.
- An ambiguous citation match shows no link.

## Recording stills

Frames follow the same path, with these differences:

- Klicker stores only JPEG frames and manifests. The recording stays with the lecturer's external service. The source link opens the URL supplied at ingestion, and without one there is no link.
- A representative frame can lie outside the time range of the cited transcript passage.
- A citation such as `[1, t. 1:30]` shows its time only when a retrieved passage supports it. It does not seek the external player.
- Verified manifests are cached in process for up to five minutes. Access checks and hash checks still run on each request.

## Storage configuration

Without storage configuration, the tools are not offered.

| Store           | Environment                                                                                                                                | Helm                                                |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| Document images | `COURSE_IMAGE_PROJECTION_STORAGE_CONNECTION_STRING`, `COURSE_IMAGE_PROJECTION_STORAGE_CONTAINER`, `COURSE_IMAGE_PROJECTION_STORAGE_PREFIX` | `chat.courseImages` with `existingSecret`           |
| Video frames    | `BLOB_STORAGE_ACCOUNT_NAME`, `BLOB_STORAGE_ACCESS_KEY`, `CHAT_VIDEO_BLOB_CONTAINER`                                                        | `chat.videoBlob` with `existingSecret`              |
| Both, keyless   | Set by the infrastructure ConfigMap                                                                                                        | `chat.mediaWorkloadIdentity` with a service account |

- Do not combine workload identity with the storage secrets. Grant it read access on the two containers only.
- The image prefix defaults to `projection`. Include a processor subpath before it. An explicitly empty prefix reads the container root.
- For development, `CHAT_COURSE_IMAGE_STORE_PATH` and `CHAT_VIDEO_FRAME_STORE_PATH` read from mounted folders.

Existing documents need a new ingestion before they have figures. Mounted fixtures do not prove the real chain. Qualify it with a lecturer upload, retrieval, display, reload and withdrawal against Blob storage.

## Optional: let the model see the pixels

By default the model chooses from captions and descriptions. `CHAT_COURSE_IMAGE_VISION_ENABLED=true` attaches up to three resized figure previews per turn to the retrieval result, if the effective model supports images.

This sends image previews to the model provider and adds input cost and latency. A small local comparison showed no consistent quality gain, so it stays off by default. Each selection records `model_input` as `pixels` or `description_only`. That value says what the model received, not what it relied on.
