---
type: Decision Record
title: 'Students choose how answers read, never how much help they get'
description: Students can choose the format and tone of answers, but never how much help they get.
---

# 54. Students choose how answers read, never how much help they get

## Key points

- Students choose a format (`balanced`, `bullets`) and a tone (`neutral`, `friendly`, `direct`). There is no free text.
- The choice never changes how much of a solution the Tutor reveals. Lecturer guidance and platform rules win over it.
- With both defaults, the prompt and its cache key stay unchanged.
- The choice lives only in the browser. Lecturers can switch it off per chatbot.
- The product must not claim that the setting improves learning, because research does not support that.

## Status

Accepted

## Context

Some students prefer bullet points, others a warmer or plainer tone. Research limits what such a setting may change and promise:

- **Matching a preferred presentation** has almost no proven effect on learning ([Pashler et al., 2008](https://doi.org/10.1111/j.1539-6053.2009.01038.x)). It is a reading preference, and every option must be a sound way to teach.
- **Learners are not reliable judges of their own instruction** ([Kirschner & van Merriënboer, 2013](https://doi.org/10.1080/00461520.2013.804395)). A few fixed options fit better than full control.
- **Help for beginners can hinder advanced learners** ([Kalyuga & Renkl, 2009](https://doi.org/10.1007/s11251-009-9102-0)), although not in every kind of task ([Nievelstein et al., 2013](https://doi.org/10.1016/j.cedpsych.2012.12.004)). Adapting the depth needs a reliable measure of knowledge, and a self-rating is not one.
- **Shorter answers** were studied as a support for learners who use imperfect chatbots ([Li et al., 2026](https://doi.org/10.1145/3772318.3791940)). This supports the concise default.
- **Polite feedback** led to better learning ([Wang et al., 2008](https://doi.org/10.1016/j.ijhcs.2007.09.003)). A plain tone must stay polite about mistakes.
- **Unrestricted AI help during practice** lowered later exam results, and safeguards largely prevented this ([Bastani et al., 2025](https://doi.org/10.1073/pnas.2422633122); [correction](https://doi.org/10.1073/pnas.2518204122)). No option may weaken the Tutor's safeguards.
- **Prompts lose their value over time** ([Nückles et al., 2009](https://doi.org/10.1007/s11251-009-9106-9)), and students rarely choose to test themselves ([Karpicke et al., 2009](https://doi.org/10.1080/09658210802647009)). The comprehension check therefore stays a default of the mode and is not an option.

## Decision

**Options**

- `answerStyle` changes only the layout: `balanced` (default) or `bullets`.
- `answerTone` changes only the wording: `neutral` (default), `friendly` (warm, without empty praise) or `direct` (plain, and still polite and specific about mistakes).
- Prior knowledge is not an option. It was removed before the release, because depth should follow evidence such as quiz results.

**Place in the prompt**

- One section, `Student answer preferences`, follows the mode sections and precedes the fixed platform rules. It exists only if at least one value differs from the default. Otherwise the prompt, its cache key and `systemPromptHash` stay identical to the byte.
- The last system message of each step remains reserved for correctness and language.

**Precedence**

- The preferences never change how much help a student gets. The Tutor still asks for an attempt and gives hints before a solution. No layout or tone is a reason to work out a result that the student should find.
- They neither add nor remove a comprehension check of the mode.
- They apply to explanations and feedback, and never to quiz questions, answer options or structured output.
- A tone, length or format given by the lecturer wins, and so do all platform rules.

**Storage and control**

- The browser keeps both values in `settings-storage` and sends them with each request. The server treats an unknown value as the default. Nothing is stored with the participant or the conversation.
- A lecturer can switch both options off with `Chatbot.answerPreferencesEnabled` (default on), also on a published chatbot. The server then ignores the values, and the controls are hidden.

**Wording in the product:** the setting changes how answers are written. It promises neither more help nor better learning.

## Consequences

- Students cannot weaken any rule, because both values come from fixed lists and the text belongs to the platform.
- Different choices use different prompt-cache entries.
- The choice does not follow a student to another device. In an embedded frame without third-party storage, it can be lost on reload.
- Unit tests do not prove that a model obeys these rules. A small live evaluation led to the explicit rules on solutions and checks. A larger one is still open.
- Adapting the depth to quiz results would process data about learners and needs its own data-protection review and decision. New options, free text and storage on the server also need a new decision.
