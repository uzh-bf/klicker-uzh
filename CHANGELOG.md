# Changelog

All notable changes to this project will be documented in this file. See [standard-version](https://github.com/conventional-changelog/standard-version) for commit guidelines.

## [3.4.0-alpha.104](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.103...v3.4.0-alpha.104) (2026-12-07)


### Bug Fixes

* **chat:** tag exam traces and log aborted answers in production ([#7184](https://github.com/uzh-bf/klicker-uzh/issues/7184)) ([f59f845](https://github.com/uzh-bf/klicker-uzh/commit/f59f845e2a7a8b0771c405ca340fceb37ddbcf1a))
* **hatchet:** count the graph build timeout from the run start ([#7175](https://github.com/uzh-bf/klicker-uzh/issues/7175)) ([1b3cffa](https://github.com/uzh-bf/klicker-uzh/commit/1b3cffa1c64a616a77ff9e7d850e283016367085))


### Enhancements

* **deploy:** lower the production GraphQL CPU request to 100m ([#7046](https://github.com/uzh-bf/klicker-uzh/issues/7046)) ([57d8210](https://github.com/uzh-bf/klicker-uzh/commit/57d8210f04f750925b160de874cca7903799876d))
* **manage:** copy the LTI link for a published chatbot ([#7185](https://github.com/uzh-bf/klicker-uzh/issues/7185)) ([94b7cd1](https://github.com/uzh-bf/klicker-uzh/commit/94b7cd1119624edccb591a5f2c6f9bd27e25b5c0))

## [3.4.0-alpha.103](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.102...v3.4.0-alpha.103) (2026-12-04)


### Bug Fixes

* **auth:** keep eduID sign-in working when an affiliation belongs to another account ([#7136](https://github.com/uzh-bf/klicker-uzh/issues/7136)) ([364c810](https://github.com/uzh-bf/klicker-uzh/commit/364c810725060efcff07210970c10651f216b650))
* **backend:** skip an expired duplicate participant cookie ([#7093](https://github.com/uzh-bf/klicker-uzh/issues/7093)) ([0e34f08](https://github.com/uzh-bf/klicker-uzh/commit/0e34f0886b791b658f65fe590da07c8b8ccd1a71))
* **chat:** keep escaped dollars from closing inline math ([#7092](https://github.com/uzh-bf/klicker-uzh/issues/7092)) ([51f7739](https://github.com/uzh-bf/klicker-uzh/commit/51f773981618ddef7ba918b71341764db33d47cf))
* **chat:** show an interrupted answer as interrupted, not as stopped by the student ([#7166](https://github.com/uzh-bf/klicker-uzh/issues/7166)) ([a805dd1](https://github.com/uzh-bf/klicker-uzh/commit/a805dd186ed8e885cac9d8d4c2ca0fffcfd27597))
* **chat:** translate concept map relations and keep tapped ones visible ([#7094](https://github.com/uzh-bf/klicker-uzh/issues/7094)) ([6c768c4](https://github.com/uzh-bf/klicker-uzh/commit/6c768c4f79c7e2bb377b86b6fb84421b3b299f96))
* **ci:** keep full-clone history when classifying a push ([#7150](https://github.com/uzh-bf/klicker-uzh/issues/7150)) ([868d410](https://github.com/uzh-bf/klicker-uzh/commit/868d410a0f61566abf8a813c368dafbb27116da5))
* **ci:** keep reusable workflow pins reachable after squash merges ([#7099](https://github.com/uzh-bf/klicker-uzh/issues/7099)) ([5ee9a11](https://github.com/uzh-bf/klicker-uzh/commit/5ee9a116e7e49a795b42cc85418b4dc2463a9eb9))
* **git-hooks:** run script checks in the container and scope host contract tests ([#7095](https://github.com/uzh-bf/klicker-uzh/issues/7095)) ([15cb7f0](https://github.com/uzh-bf/klicker-uzh/commit/15cb7f0f1261540de99a1c2728dd48fb95116e44))
* **kb-graph:** record a run without a terminal result as a missing result ([#7165](https://github.com/uzh-bf/klicker-uzh/issues/7165)) ([e4daef5](https://github.com/uzh-bf/klicker-uzh/commit/e4daef5d764f4755963f52342758fb7342da014a))
* **ocr:** share recoverable advisor errors with the stack reviewer ([#7145](https://github.com/uzh-bf/klicker-uzh/issues/7145)) ([d732324](https://github.com/uzh-bf/klicker-uzh/commit/d7323246c2d94b80085c14d92269dfae4a840e81))
* **ocr:** verify formatting and draft qualification before pinning ([#7106](https://github.com/uzh-bf/klicker-uzh/issues/7106)) ([6644fad](https://github.com/uzh-bf/klicker-uzh/commit/6644fad297736dba8410f2229aa5622498fad587))
* **response-api:** return 500 when an assessment response cannot be enqueued ([#7128](https://github.com/uzh-bf/klicker-uzh/issues/7128)) ([d838ad0](https://github.com/uzh-bf/klicker-uzh/commit/d838ad0dcbec39d8a28912f5db6a1700945442ea))


### Deployment

* **prd:** promote alpha.102 and enable the exam chat ([#7126](https://github.com/uzh-bf/klicker-uzh/issues/7126)) ([73c5603](https://github.com/uzh-bf/klicker-uzh/commit/73c560379b5580b85d443f0731f19872f726dc95))


### Build and CI

* **ocr:** pin the qualified sync runtime ([e695023](https://github.com/uzh-bf/klicker-uzh/commit/e6950235b93f14565a9675810c0832793b49824c))
* remove legacy [@claude](https://github.com/claude) mention workflow ([#7147](https://github.com/uzh-bf/klicker-uzh/issues/7147)) ([cec87bc](https://github.com/uzh-bf/klicker-uzh/commit/cec87bc4334e095e10d5aaeafe256336b879c943))


### Enhancements

* **ci:** call priority executors at v3 instead of pinned commits ([#7151](https://github.com/uzh-bf/klicker-uzh/issues/7151)) ([77566d6](https://github.com/uzh-bf/klicker-uzh/commit/77566d6c8bac61e9314e6d86667bc484a53a612a))
* **ci:** route draft and stack reviews on demand ([#7152](https://github.com/uzh-bf/klicker-uzh/issues/7152)) ([d6b0ae9](https://github.com/uzh-bf/klicker-uzh/commit/d6b0ae9e05fcfddcedbe9cd4cf59342f1116241d))
* **deploy:** use GPT-6.1 Terra for the production KG High tier ([#7129](https://github.com/uzh-bf/klicker-uzh/issues/7129)) ([89ff98d](https://github.com/uzh-bf/klicker-uzh/commit/89ff98d3065f0f19ada01318d14f0c9e2419872b))
* **knowledge-graph:** match singular and plural concept names ([#7104](https://github.com/uzh-bf/klicker-uzh/issues/7104)) ([f18494e](https://github.com/uzh-bf/klicker-uzh/commit/f18494e66d3f713fbdb0ba04c52a8a2d843511b9))


### Documentation

* **ai:** document chatbot self-service, knowledge bases and AI element generation ([#7158](https://github.com/uzh-bf/klicker-uzh/issues/7158)) ([75d9427](https://github.com/uzh-bf/klicker-uzh/commit/75d94277b8bde8182517e747818205b080b017b6))
* **chat:** park the sandboxed app artifacts roadmap with its probe results ([#7123](https://github.com/uzh-bf/klicker-uzh/issues/7123)) ([09ac491](https://github.com/uzh-bf/klicker-uzh/commit/09ac4914b8c7c3f3eab34693bdf7f3355f0ebd06))

## [3.4.0-alpha.102](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.101...v3.4.0-alpha.102) (2026-12-01)


### Bug Fixes

* **chat:** continue matrix cases after a feedback-card-only turn ([#7071](https://github.com/uzh-bf/klicker-uzh/issues/7071)) ([1d993e1](https://github.com/uzh-bf/klicker-uzh/commit/1d993e114ddf33bc1f79edf20873780219f81013))
* **chat:** exam chat media wiring, MCP deadline, no feedback cards ([#7098](https://github.com/uzh-bf/klicker-uzh/issues/7098)) ([c9fe639](https://github.com/uzh-bf/klicker-uzh/commit/c9fe639ec87072c8b83fe4fc805ddadfa811e2ed))
* **chat:** keep partial text on failed exam answers and hide exam ratings ([#7112](https://github.com/uzh-bf/klicker-uzh/issues/7112)) ([3b67003](https://github.com/uzh-bf/klicker-uzh/commit/3b67003ae910bf396f005c0deec4a068468f3637))
* **chat:** stop Tutor repeats and end tool-only turns with text ([#7037](https://github.com/uzh-bf/klicker-uzh/issues/7037)) ([90c7ad7](https://github.com/uzh-bf/klicker-uzh/commit/90c7ad781a10a983bc07e234842c1c2ecea2987d))
* **ci:** make the v3 checks pass after [#7026](https://github.com/uzh-bf/klicker-uzh/issues/7026) and [#7056](https://github.com/uzh-bf/klicker-uzh/issues/7056) ([#7059](https://github.com/uzh-bf/klicker-uzh/issues/7059)) ([22f92b1](https://github.com/uzh-bf/klicker-uzh/commit/22f92b11ed9f99b39be4bfa196bbdf73f75300a0))
* **ci:** pin the v3 check executor to a commit on v3 ([#7029](https://github.com/uzh-bf/klicker-uzh/issues/7029)) ([d160775](https://github.com/uzh-bf/klicker-uzh/commit/d160775c9eba2b594ecb80acd96ffaf5bc307d79))
* **ocr:** allow one draft continuation after verified tool use ([#7074](https://github.com/uzh-bf/klicker-uzh/issues/7074)) ([d3aaa2c](https://github.com/uzh-bf/klicker-uzh/commit/d3aaa2ce272a2bf72d66d3741512aaa733a5f090))
* **ocr:** distinguish truncated advisor output for the reviewer ([#7091](https://github.com/uzh-bf/klicker-uzh/issues/7091)) ([54336b0](https://github.com/uzh-bf/klicker-uzh/commit/54336b03700c010e7149563affbf99f2b19d56a8))
* **ocr:** preserve review continuations beyond diagnostic sampling ([6a3037e](https://github.com/uzh-bf/klicker-uzh/commit/6a3037e9a0d86d7df55cfebd9883962eb423d073))
* **ocr:** retain draft context on unusable compression replies ([#7070](https://github.com/uzh-bf/klicker-uzh/issues/7070)) ([47990f8](https://github.com/uzh-bf/klicker-uzh/commit/47990f8b9f4d4c3d5f6a2314001018efe1ac69b9))


### Deployment

* **prd:** promote alpha.101 application images ([#7028](https://github.com/uzh-bf/klicker-uzh/issues/7028)) ([438d08d](https://github.com/uzh-bf/klicker-uzh/commit/438d08dfd8b6e0faaff788988b89a7cab4ec69cf))


### Refactors

* **chat:** generalize the workspace panel into an artifact canvas ([#7055](https://github.com/uzh-bf/klicker-uzh/issues/7055)) ([c746c85](https://github.com/uzh-bf/klicker-uzh/commit/c746c8541d05c73ef5436547f622edba549157c2))


### Build and CI

* **images:** report fixable scan findings without blocking the deployment ([#7117](https://github.com/uzh-bf/klicker-uzh/issues/7117)) ([d5a4406](https://github.com/uzh-bf/klicker-uzh/commit/d5a4406b35775a60967f1918f6d8f10ab8ac893f))
* **ocr:** pin the reviewed continuation fixes ([55755a0](https://github.com/uzh-bf/klicker-uzh/commit/55755a06118462c6cedc846d2ccf47a1895c249e))
* pin the OCR review action to the sync merge ([6b48238](https://github.com/uzh-bf/klicker-uzh/commit/6b48238db6182b9b5b52917b4e4380a78009380b)), closes [#7056](https://github.com/uzh-bf/klicker-uzh/issues/7056)
* **sync:** pin validation and draft review to the integrated workflows ([3c23c8b](https://github.com/uzh-bf/klicker-uzh/commit/3c23c8b79cfae03427bcc2bfa67748e2fa6b6c6f))


### Enhancements

* **chat:** add a server-only assessment mode for an exam chat deployment ([#6886](https://github.com/uzh-bf/klicker-uzh/issues/6886)) ([01a5ffd](https://github.com/uzh-bf/klicker-uzh/commit/01a5ffd42b048b5094ee9fa8258bc87f87b137f1))
* **chat:** compare models on a deployed chat with one corpus ([#7038](https://github.com/uzh-bf/klicker-uzh/issues/7038)) ([cd3b5ba](https://github.com/uzh-bf/klicker-uzh/commit/cd3b5ba805cbb692a136c0699852617579948696))
* **chat:** enforce exam conversation rules in the assessment chat ([#6895](https://github.com/uzh-bf/klicker-uzh/issues/6895)) ([f2d113d](https://github.com/uzh-bf/klicker-uzh/commit/f2d113dbd30613e5679e370e8d93a8477cc0287d))
* **chat:** fold the auto-v5 model id into auto ([#7110](https://github.com/uzh-bf/klicker-uzh/issues/7110)) ([1a7afea](https://github.com/uzh-bf/klicker-uzh/commit/1a7afea330b598abe764b06267fa8413754aa1d2))
* **chat:** record the model that served each answer ([#7108](https://github.com/uzh-bf/klicker-uzh/issues/7108)) ([29753d0](https://github.com/uzh-bf/klicker-uzh/commit/29753d010657b3eb0c3b909c9532c243e1b5b12a))
* **chat:** reserve GPT-6.1 Sol for exam chatbots ([#7114](https://github.com/uzh-bf/klicker-uzh/issues/7114)) ([dba6659](https://github.com/uzh-bf/klicker-uzh/commit/dba6659e0393aa3b455f5c63a71a80ecfa74a927))
* **chat:** run Doc Query operator proofs on the scoped route ([#7086](https://github.com/uzh-bf/klicker-uzh/issues/7086)) ([b078255](https://github.com/uzh-bf/klicker-uzh/commit/b0782550557dc1f6705652e2190c730e17ae3e8a))
* **chat:** run production Doc Query proofs with scoped credentials ([#7085](https://github.com/uzh-bf/klicker-uzh/issues/7085)) ([b631218](https://github.com/uzh-bf/klicker-uzh/commit/b63121812430deed730e815ef53a5bbfcbcd4583))
* **chat:** show feedback cards in the owner preview ([#7087](https://github.com/uzh-bf/klicker-uzh/issues/7087)) ([87f0bde](https://github.com/uzh-bf/klicker-uzh/commit/87f0bdee04de8a21b9ac0010dc8e711cbb4a3841))
* **chat:** show feedback in the learner's text and beside the chat ([#7057](https://github.com/uzh-bf/klicker-uzh/issues/7057)) ([4dec8c5](https://github.com/uzh-bf/klicker-uzh/commit/4dec8c50f1da7050b0047d1e2ea9f48384f4bfc9))
* **deploy:** enable the production exam chat ([#7122](https://github.com/uzh-bf/klicker-uzh/issues/7122)) ([b3c5a96](https://github.com/uzh-bf/klicker-uzh/commit/b3c5a96d1f6ada24bd9dbb04d6df3427f9bd3562))
* **deploy:** route Klicker Auto through auto-router-v5 ([#7111](https://github.com/uzh-bf/klicker-uzh/issues/7111)) ([0dd5115](https://github.com/uzh-bf/klicker-uzh/commit/0dd51151d8bbbd927bace98a120f42a5fffe08cf))
* **deploy:** run the assessment chat as a separate staging workload ([#6888](https://github.com/uzh-bf/klicker-uzh/issues/6888)) ([55cb310](https://github.com/uzh-bf/klicker-uzh/commit/55cb310ae49d070daa8024cdb39f8205da875b1d))
* **deploy:** set the Langfuse base URL for the production chat ([#7052](https://github.com/uzh-bf/klicker-uzh/issues/7052)) ([de1c100](https://github.com/uzh-bf/klicker-uzh/commit/de1c10013df2c3ee75071d302909e10521e8d50e))
* **deploy:** size the staging exam chat like production ([#7115](https://github.com/uzh-bf/klicker-uzh/issues/7115)) ([15116d4](https://github.com/uzh-bf/klicker-uzh/commit/15116d4db39ceeb75f09144cef03c050d3487a88))
* **deploy:** turn on feedback cards in the staging chat ([#7026](https://github.com/uzh-bf/klicker-uzh/issues/7026)) ([446676d](https://github.com/uzh-bf/klicker-uzh/commit/446676d529692c1da5d510eb8a842d6a4f13ff15))
* **deploy:** turn on metadata-only Langfuse tracing in the production chat ([#7043](https://github.com/uzh-bf/klicker-uzh/issues/7043)) ([9ae54a0](https://github.com/uzh-bf/klicker-uzh/commit/9ae54a0e0494389f702b138612676299d3e427d2))
* **ocr:** guide draft second-pass completion near the deadline ([#7084](https://github.com/uzh-bf/klicker-uzh/issues/7084)) ([7fd2d0e](https://github.com/uzh-bf/klicker-uzh/commit/7fd2d0ef0e3ce0392d68ee277b436be295fa501f))
* **ocr:** outline large single-file draft reviews locally ([#7062](https://github.com/uzh-bf/klicker-uzh/issues/7062)) ([cd1b947](https://github.com/uzh-bf/klicker-uzh/commit/cd1b947e7f98c5311e8fb4844374eb430221e14b))
* **ocr:** use MOAT GLM Flash for reviews and full GLM for advice ([#7056](https://github.com/uzh-bf/klicker-uzh/issues/7056)) ([66cd7de](https://github.com/uzh-bf/klicker-uzh/commit/66cd7de8dfa1b40d4c5c8eac58ed66044f668de5))

## [3.4.0-alpha.101](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.100...v3.4.0-alpha.101) (2026-11-25)


### Features

* **chat:** show explanations and the knowledge graph in one docked workspace panel ([#7006](https://github.com/uzh-bf/klicker-uzh/issues/7006)) ([0945bca](https://github.com/uzh-bf/klicker-uzh/commit/0945bca6e448f43f6009b2ef06835a8d6de0b008))


### Bug Fixes

* **chat:** keep the reader's place when an explanation opens in a new frame ([#7014](https://github.com/uzh-bf/klicker-uzh/issues/7014)) ([75cb00f](https://github.com/uzh-bf/klicker-uzh/commit/75cb00fdfe61080e0694673aa7e5ec77ce8cfa67))
* **ci:** match the sync controller trigger by workflow path ([#6962](https://github.com/uzh-bf/klicker-uzh/issues/6962)) ([75df954](https://github.com/uzh-bf/klicker-uzh/commit/75df954687ea57a32353873fb485c998efaacc92))
* **ci:** promote staging runs after re-runs and stop the course pin flake ([#7005](https://github.com/uzh-bf/klicker-uzh/issues/7005)) ([4a75f71](https://github.com/uzh-bf/klicker-uzh/commit/4a75f71bc45e12f84ce19b3a23b46b7cb8541487))
* **ci:** run required check suites for pull requests into any branch ([#7019](https://github.com/uzh-bf/klicker-uzh/issues/7019)) ([a01d779](https://github.com/uzh-bf/klicker-uzh/commit/a01d7798df4dbb9f53613df505645a7e1799aaaa))
* **control:** keep translations when a page arrives without messages ([#6848](https://github.com/uzh-bf/klicker-uzh/issues/6848)) ([2012f2d](https://github.com/uzh-bf/klicker-uzh/commit/2012f2da574962317f94c9e2993ab54b1fcd9620))
* **deploy:** align the staging explainer URL ([#6978](https://github.com/uzh-bf/klicker-uzh/issues/6978)) ([0554f67](https://github.com/uzh-bf/klicker-uzh/commit/0554f67c28682f5de991c1811101a2be6186930b))


### Deployment

* **prd:** offer interactive explanations in the chat ([#6988](https://github.com/uzh-bf/klicker-uzh/issues/6988)) ([bb5e668](https://github.com/uzh-bf/klicker-uzh/commit/bb5e668dffd9bacd69446561124f94d9ad64f60e))
* **prd:** promote alpha.100 for chat only ([#7003](https://github.com/uzh-bf/klicker-uzh/issues/7003)) ([1c266f7](https://github.com/uzh-bf/klicker-uzh/commit/1c266f7cf30365c84bdd2e382c1a3d3c514d9477))
* **prd:** promote alpha.97 application images ([#6956](https://github.com/uzh-bf/klicker-uzh/issues/6956)) ([0e15aaf](https://github.com/uzh-bf/klicker-uzh/commit/0e15aafc407568c4e9faf7d68e0d1010750068f0))
* **prd:** promote alpha.98 for chat only ([#6986](https://github.com/uzh-bf/klicker-uzh/issues/6986)) ([f55554d](https://github.com/uzh-bf/klicker-uzh/commit/f55554da32f15d0e59d36e58660df716add9e902))
* **prd:** promote alpha.99 for chat only ([#6994](https://github.com/uzh-bf/klicker-uzh/issues/6994)) ([b709b91](https://github.com/uzh-bf/klicker-uzh/commit/b709b91b70fd602ddd3fea7275e26a468c77cb0b))


### Refactors

* **eval:** move evaluation to klicker-uzh-catalyst ([#6845](https://github.com/uzh-bf/klicker-uzh/issues/6845)) ([ff9c37b](https://github.com/uzh-bf/klicker-uzh/commit/ff9c37b362f57d6ca4c054b177811b7e3581ad0a))


### Enhancements

* **chat:** add Sol and Astra 6.2 and Auto v5 ([#6947](https://github.com/uzh-bf/klicker-uzh/issues/6947)) ([bb84a1c](https://github.com/uzh-bf/klicker-uzh/commit/bb84a1cbb3e2f27a2827c9ca0e031220849c2023))
* **chat:** allow custom-only chatbots and Quizzer without a knowledge base ([#7022](https://github.com/uzh-bf/klicker-uzh/issues/7022)) ([4774f53](https://github.com/uzh-bf/klicker-uzh/commit/4774f533e353e0ced92c7a63237ba244f5d8fdf4))
* **manage:** add Chatbots to the main navigation ([#7007](https://github.com/uzh-bf/klicker-uzh/issues/7007)) ([6b7337f](https://github.com/uzh-bf/klicker-uzh/commit/6b7337f41db954c65467fe8c9705a521a71fd51d))


### Build and CI

* repin the check executor to the sync merge and regenerate the envelopes ([1ebdcb7](https://github.com/uzh-bf/klicker-uzh/commit/1ebdcb7b1f361647325c6ca9913fb6ed30c7f873))

## [3.4.0-alpha.100](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.99...v3.4.0-alpha.100) (2026-11-23)


### Bug Fixes

* **chat:** dash inferred concept map relations ([#6991](https://github.com/uzh-bf/klicker-uzh/issues/6991)) ([2792982](https://github.com/uzh-bf/klicker-uzh/commit/2792982427bd27279fc5c66b741ef1a062c311cf))
* **chat:** keep a tapped concept visible above the details sheet ([#6999](https://github.com/uzh-bf/klicker-uzh/issues/6999)) ([b1aa06c](https://github.com/uzh-bf/klicker-uzh/commit/b1aa06c4d2ffb4341fe612e856d0b998f8733728))
* **chat:** show a repeated concept map description once ([#6996](https://github.com/uzh-bf/klicker-uzh/issues/6996)) ([5e202a9](https://github.com/uzh-bf/klicker-uzh/commit/5e202a9997509f4acf24a3004735eca00ac8fda9))


### Enhancements

* **chat:** write interactive explanations with a pinned writer model ([#6995](https://github.com/uzh-bf/klicker-uzh/issues/6995)) ([2c0d9c6](https://github.com/uzh-bf/klicker-uzh/commit/2c0d9c6e044729626c85dfa7c3b0d7edd269a0db))

## [3.4.0-alpha.99](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.98...v3.4.0-alpha.99) (2026-11-23)


### Bug Fixes

* **chat:** show the preparing state while an interactive explanation is generated ([#6992](https://github.com/uzh-bf/klicker-uzh/issues/6992)) ([dc62235](https://github.com/uzh-bf/klicker-uzh/commit/dc622352b7bcf990891e4e02c2a7a4fe448b65b5))
* **chat:** stop treating exam practice as assessed work ([#6982](https://github.com/uzh-bf/klicker-uzh/issues/6982)) ([5e74bdb](https://github.com/uzh-bf/klicker-uzh/commit/5e74bdbe0228acbc9833fbc6b7591bfbe65a86e6))


### Enhancements

* **chat:** keep rejected feedback drafts in the collapsed tool-call trace ([#6981](https://github.com/uzh-bf/klicker-uzh/issues/6981)) ([f107c56](https://github.com/uzh-bf/klicker-uzh/commit/f107c5670f2e076e1fd7868f8147214982f50cd0))
* **chat:** show only that a calculation ran in the calculator chip ([#6983](https://github.com/uzh-bf/klicker-uzh/issues/6983)) ([a619d09](https://github.com/uzh-bf/klicker-uzh/commit/a619d09f4120d82459233aa835e12eef3381fc46))


### Other

* **chat:** pin the feedback tool flag off in the chat route tests ([#6987](https://github.com/uzh-bf/klicker-uzh/issues/6987)) ([4fcff15](https://github.com/uzh-bf/klicker-uzh/commit/4fcff15a199556580fb0f81af3e6ee5046d25be6))


### Deployment

* **prd:** offer interactive explanations in the chat ([#6989](https://github.com/uzh-bf/klicker-uzh/issues/6989)) ([d3aa58a](https://github.com/uzh-bf/klicker-uzh/commit/d3aa58a8cb36d4efc9eae4356ecf15f72925f829))

## [3.4.0-alpha.98](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.97...v3.4.0-alpha.98) (2026-11-22)


### Features

* **chat:** prototype structured feedback cards ([#6964](https://github.com/uzh-bf/klicker-uzh/issues/6964)) ([d0f141d](https://github.com/uzh-bf/klicker-uzh/commit/d0f141daffbca2c7dec504cf888b082a667d6c4d))


### Bug Fixes

* **chat:** distinct concept type shapes and no overlaps after expanding in the concept map ([#6974](https://github.com/uzh-bf/klicker-uzh/issues/6974)) ([d9bf1d5](https://github.com/uzh-bf/klicker-uzh/commit/d9bf1d5974922409668b3df4f22912ffb486d39a))
* **chat:** hide raw relationship properties from students in the concept map ([#6968](https://github.com/uzh-bf/klicker-uzh/issues/6968)) ([0819227](https://github.com/uzh-bf/klicker-uzh/commit/0819227f4e38c90134c6ae0393e274ea8b023f98))
* **chat:** hide the new-tab button in the embedded chat layout ([#6967](https://github.com/uzh-bf/klicker-uzh/issues/6967)) ([2a02f19](https://github.com/uzh-bf/klicker-uzh/commit/2a02f1946cd65591432ccfd419cc2b4c074a7147))
* **chat:** let guarded evaluations run against local chat ([#6971](https://github.com/uzh-bf/klicker-uzh/issues/6971)) ([cf440c0](https://github.com/uzh-bf/klicker-uzh/commit/cf440c007d59071371558739cafc0c8f9a10857a))
* **devcontainer:** route graph blob sources through devrouter so worktree stacks stop colliding ([#6969](https://github.com/uzh-bf/klicker-uzh/issues/6969)) ([b392cb7](https://github.com/uzh-bf/klicker-uzh/commit/b392cb7f3ae9f500f782ecae3e76f0064f74f62d))
* **manage:** show Writing Coach in chatbot approval summary ([#6959](https://github.com/uzh-bf/klicker-uzh/issues/6959)) ([dab67ff](https://github.com/uzh-bf/klicker-uzh/commit/dab67ff18a7d67ad4a95f6d19292788631d344de))


### Other

* **chat:** check declared model registry policy ([#6966](https://github.com/uzh-bf/klicker-uzh/issues/6966)) ([8503d60](https://github.com/uzh-bf/klicker-uzh/commit/8503d602c0ed1318bbc420b2ca7ad8766ba00349))


### Enhancements

* **chat:** add Sol and Astra 6.2 and Auto v5 ([#6948](https://github.com/uzh-bf/klicker-uzh/issues/6948)) ([14e2b4e](https://github.com/uzh-bf/klicker-uzh/commit/14e2b4ed9a8f8c3ad4906851efcc232194d0c9ca))
* **chat:** give the Explainer the calculator for stated numbers ([#6979](https://github.com/uzh-bf/klicker-uzh/issues/6979)) ([271e0b0](https://github.com/uzh-bf/klicker-uzh/commit/271e0b0d0dbe107a9e702b3348cf9babec338ca8))
* **chat:** keep rejected explanation drafts in the collapsed tool-call trace ([#6977](https://github.com/uzh-bf/klicker-uzh/issues/6977)) ([b1cff3b](https://github.com/uzh-bf/klicker-uzh/commit/b1cff3b66709d04bb1c5e114f3b3e27fe4dea500))
* **chat:** let lecturers turn on interactive explanations per chatbot behind a feature flag ([#6957](https://github.com/uzh-bf/klicker-uzh/issues/6957)) ([310292d](https://github.com/uzh-bf/klicker-uzh/commit/310292d04bf67f599b59f5db92748d69bc7a171c))
* **chat:** open framed chat in a new tab with a session handoff ([#6958](https://github.com/uzh-bf/klicker-uzh/issues/6958)) ([7e69ecb](https://github.com/uzh-bf/klicker-uzh/commit/7e69ecbb8308fdcd8c5b31876340bd01b02c8e3a))
* **chat:** tighten the Writing Coach coaching contract ([#6953](https://github.com/uzh-bf/klicker-uzh/issues/6953)) ([23efe76](https://github.com/uzh-bf/klicker-uzh/commit/23efe763b186497e26dd5854f9bf1765a73d0b47))

## [3.4.0-alpha.97](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.96...v3.4.0-alpha.97) (2026-11-22)


### Features

* **chat:** show interactive explanations in the tutor chat (prototype) ([#6840](https://github.com/uzh-bf/klicker-uzh/issues/6840)) ([7abb744](https://github.com/uzh-bf/klicker-uzh/commit/7abb744e35366d2963064a789a7c7f6eeebe5390))


### Bug Fixes

* **chat:** answer safety refusals in the learner's language ([#6954](https://github.com/uzh-bf/klicker-uzh/issues/6954)) ([e4e23d5](https://github.com/uzh-bf/klicker-uzh/commit/e4e23d5586c44cb7a8fd2b5fa6187ff6442ccd0c))
* **chat:** fullscreen focus, detection and fine-pointer selector ([#6939](https://github.com/uzh-bf/klicker-uzh/issues/6939)) ([68a1344](https://github.com/uzh-bf/klicker-uzh/commit/68a1344e33fc85a43a3a7e6582d18b79ddbbbdf7))
* **chat:** stop hiding Writing Coach behind other modes' bindings ([#6938](https://github.com/uzh-bf/klicker-uzh/issues/6938)) ([2d26717](https://github.com/uzh-bf/klicker-uzh/commit/2d26717fae992006cec9e1ced5caef39551dc16b))
* **chat:** tighten framed welcome, clear history trigger and enlarge touch targets ([#6950](https://github.com/uzh-bf/klicker-uzh/issues/6950)) ([0db522a](https://github.com/uzh-bf/klicker-uzh/commit/0db522aec0c8b6273db80023d385389917b2f4f3))
* **deploy:** restore production CPU requests dropped by a sync merge ([#6905](https://github.com/uzh-bf/klicker-uzh/issues/6905)) ([5dbc688](https://github.com/uzh-bf/klicker-uzh/commit/5dbc68811041d9b3b154787bbcfbd6e2e04dcd34))
* **deps:** lift effect in the migrator image for CVE-2026-121707 ([#6943](https://github.com/uzh-bf/klicker-uzh/issues/6943)) ([84fc8e4](https://github.com/uzh-bf/klicker-uzh/commit/84fc8e4e0840410b627c0911bcdd5e6c98b27859))
* **deps:** lift effect to 3.22.1 for CVE-2026-121707 ([#6941](https://github.com/uzh-bf/klicker-uzh/issues/6941)) ([2d35385](https://github.com/uzh-bf/klicker-uzh/commit/2d3538506ea797255e57a26ba09fcee11f3a97cc))
* **deps:** point fastmcp effect peers at 3.22.1 after sync merge ([cdd8a56](https://github.com/uzh-bf/klicker-uzh/commit/cdd8a56408995cfdfd28b68343f96e3018f70512))


### Deployment

* **prd:** promote alpha.96 application images ([#6920](https://github.com/uzh-bf/klicker-uzh/issues/6920)) ([2389250](https://github.com/uzh-bf/klicker-uzh/commit/238925053ed246f67c0af20875850d3a648bfe36))


### Enhancements

* **chat:** compact framed layout with fullscreen and consistent controls ([#6936](https://github.com/uzh-bf/klicker-uzh/issues/6936)) ([897986d](https://github.com/uzh-bf/klicker-uzh/commit/897986dbc99f333ab2a738b5d4e38c7ff2d8d205))
* **chat:** explain then check in Tutor and keep answers grounded ([#6933](https://github.com/uzh-bf/klicker-uzh/issues/6933)) ([7dc232e](https://github.com/uzh-bf/klicker-uzh/commit/7dc232e17aa3dd387feaa03d2ddc1841f884b5e1))
* **chat:** make the concept map readable in the docked panel ([#6937](https://github.com/uzh-bf/klicker-uzh/issues/6937)) ([ebf492d](https://github.com/uzh-bf/klicker-uzh/commit/ebf492d7dca6f886d4f9c15663b3736e2c40c768))
* **chat:** make the concept map usable, transparent and practice-oriented ([#6951](https://github.com/uzh-bf/klicker-uzh/issues/6951)) ([ede241f](https://github.com/uzh-bf/klicker-uzh/commit/ede241fa71d903bf0d1e2c2210bff767263b9702))
* **chat:** make Tutor attempt-first for tasks and protect graded work ([#6949](https://github.com/uzh-bf/klicker-uzh/issues/6949)) ([8e406e5](https://github.com/uzh-bf/klicker-uzh/commit/8e406e5dd22974f21715fa565f25ccad3984751b))
* **chat:** read course media with workload identity ([#6896](https://github.com/uzh-bf/klicker-uzh/issues/6896)) ([9de3af8](https://github.com/uzh-bf/klicker-uzh/commit/9de3af8bee89a1ef6f82f8ed96f493b36e0e5594))
* **deploy:** enable question revisions in production ([#6900](https://github.com/uzh-bf/klicker-uzh/issues/6900)) ([9c43593](https://github.com/uzh-bf/klicker-uzh/commit/9c435933751ebda8fbce203f7f8e7265a1a74a9b))
* **deploy:** raise the knowledge-graph semester quota to CHF 100 ([#6912](https://github.com/uzh-bf/klicker-uzh/issues/6912)) ([ac967b5](https://github.com/uzh-bf/klicker-uzh/commit/ac967b5abb9d0b978dfa2bf20c38eb5705cd1a8a))
* **deploy:** test GPT-6.1 Terra low for the staging KG High tier ([#6932](https://github.com/uzh-bf/klicker-uzh/issues/6932)) ([0f15ff3](https://github.com/uzh-bf/klicker-uzh/commit/0f15ff36de9ab6666d39402db902c1fe0fc3b3aa))
* **deploy:** turn on interactive explanations in the staging chat ([#6946](https://github.com/uzh-bf/klicker-uzh/issues/6946)) ([8271fa3](https://github.com/uzh-bf/klicker-uzh/commit/8271fa3f3fc3d4b8d913a04dd0e7f8f2595eaddd))

## [3.4.0-alpha.96](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.95...v3.4.0-alpha.96) (2026-11-17)


### Bug Fixes

* **chat:** contain collapsed source-panel overflow ([#6917](https://github.com/uzh-bf/klicker-uzh/issues/6917)) ([baec161](https://github.com/uzh-bf/klicker-uzh/commit/baec1616f03f803c3fd2f157c2537876c46d295a))


### Enhancements

* **deploy:** raise the knowledge-graph semester quota to CHF 100 ([#6911](https://github.com/uzh-bf/klicker-uzh/issues/6911)) ([9e8b09d](https://github.com/uzh-bf/klicker-uzh/commit/9e8b09d34a55d4af797bcd087a89a1384f70c19f))


### Documentation

* **agents:** confirm release versions and release to production only on explicit go ([#6910](https://github.com/uzh-bf/klicker-uzh/issues/6910)) ([86be74b](https://github.com/uzh-bf/klicker-uzh/commit/86be74bf4d5f8e7d98e1f49b39c6b1e86e657fc3))

## [3.4.0-alpha.95](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.94...v3.4.0-alpha.95) (2026-11-16)


### Bug Fixes

* **chat:** include retry handling and terminal tool classification in alpha.95 ([a7515ab](https://github.com/uzh-bf/klicker-uzh/commit/a7515ab6bc18810ad5ce506217c263d4240926fa))
* **chat:** preserve retry state for reasoning-only responses ([#6914](https://github.com/uzh-bf/klicker-uzh/issues/6914)) ([c5564fc](https://github.com/uzh-bf/klicker-uzh/commit/c5564fc8a17f6b1832fedcc970c06af42400c8bd))
* **deploy:** restore production CPU requests dropped by a sync merge ([#6904](https://github.com/uzh-bf/klicker-uzh/issues/6904)) ([07d16cc](https://github.com/uzh-bf/klicker-uzh/commit/07d16cc0da6eb07219068aa986baaea4d34bbc06))


### Enhancements

* **deploy:** enable question revisions in production ([#6899](https://github.com/uzh-bf/klicker-uzh/issues/6899)) ([52af0e1](https://github.com/uzh-bf/klicker-uzh/commit/52af0e17352b35226d6e9e6b2beaf97ca25257f2))
* **graphql:** settle the full metered cost of a KB graph build ([#6898](https://github.com/uzh-bf/klicker-uzh/issues/6898)) ([d6fde95](https://github.com/uzh-bf/klicker-uzh/commit/d6fde95e4edb303646157f1e1bfc40f5f28bc30c))

## [3.4.0-alpha.94](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.93...v3.4.0-alpha.94) (2026-11-12)


### Features

* **chat:** cite the source card a course figure came from ([fa9e6aa](https://github.com/uzh-bf/klicker-uzh/commit/fa9e6aa600181d1dc24cef896f6723a5b124f66c))
* **chat:** consume generated picture descriptions ([6445621](https://github.com/uzh-bf/klicker-uzh/commit/644562161915e5c2f7b0f7dd72022bbad7cbd7f8))
* **chat:** display retrieved course figures with verified page labels ([114c7dd](https://github.com/uzh-bf/klicker-uzh/commit/114c7dd68cbb943d71e306d77ca36905a2ae4fcc))
* **chat:** expand course images in a zoomable viewer ([88ca8fc](https://github.com/uzh-bf/klicker-uzh/commit/88ca8fc3258c014fed74de4d1f6923340bd75e99))
* **chat:** gate retrieved figure vision behind an opt-in toggle ([894d21d](https://github.com/uzh-bf/klicker-uzh/commit/894d21d9f812006e7875ac16d446e81799fe3ed4))
* **chat:** place selected course figures inline with original captions ([e44c9c5](https://github.com/uzh-bf/klicker-uzh/commit/e44c9c5c06632a16bd2c89998ebb32c8d6f3f1a2))
* **chat:** show recording frames with shared image viewer and citations ([#6315](https://github.com/uzh-bf/klicker-uzh/issues/6315)) ([20c6959](https://github.com/uzh-bf/klicker-uzh/commit/20c6959d2e39183faa49a17de8318f1d3fa9ebc1))
* **chat:** validate and serve resource-bound course images ([18a02b2](https://github.com/uzh-bf/klicker-uzh/commit/18a02b26aeb8a50076920599b1ac7961671a3e65))
* **generation:** let lecturers request a revision of one generated question ([#6837](https://github.com/uzh-bf/klicker-uzh/issues/6837)) ([01bb4fa](https://github.com/uzh-bf/klicker-uzh/commit/01bb4fa1ded2e0c99b23a47f108c60f8e72a5d1e))


### Bug Fixes

* **chat:** address course image review findings ([a0901eb](https://github.com/uzh-bf/klicker-uzh/commit/a0901eb581220b730a84e1d4a2a275695d5ecf2d))
* **chat:** address course image review findings ([a7cb9e8](https://github.com/uzh-bf/klicker-uzh/commit/a7cb9e8be5b9221a1a9aad3c68a36c88482ee0b5))
* **chat:** address final course image review findings ([695421f](https://github.com/uzh-bf/klicker-uzh/commit/695421f7f642398680d20debf1f74d7014a50c0b))
* **chat:** align video citations with retrieved passages ([#6865](https://github.com/uzh-bf/klicker-uzh/issues/6865)) ([3212d15](https://github.com/uzh-bf/klicker-uzh/commit/3212d15a121567427ab63e5e4237d2267de7f8c7))
* **chat:** cache course image source matches ([a56c9f7](https://github.com/uzh-bf/klicker-uzh/commit/a56c9f789f1a87c5be7743a8bb9373c15ccbabc5))
* **chat:** close course image edge cases ([8bcc32c](https://github.com/uzh-bf/klicker-uzh/commit/8bcc32c0bbd7e841a7b52d23d59c303a58730b5b))
* **chat:** harden course image evidence registry ([174ce1b](https://github.com/uzh-bf/klicker-uzh/commit/174ce1b589c3da0325e326d5149b0c4053f20401))
* **chat:** harden course image retrieval ([5a943a6](https://github.com/uzh-bf/klicker-uzh/commit/5a943a6e8b534b7de97e56763c508082494f9954))
* **chat:** harden inline course image placement ([8645074](https://github.com/uzh-bf/klicker-uzh/commit/8645074ae5b7dc39b629f56911fc6623cd78c155))
* **chat:** improve course image viewer accessibility ([fdee9b0](https://github.com/uzh-bf/klicker-uzh/commit/fdee9b03eb012146f7d2776253709d205394c830))
* **chat:** integrate v3-ai figure and video source citations ([0546f54](https://github.com/uzh-bf/klicker-uzh/commit/0546f543d6c33616255ba6c5735d9b1c2d3843d6))
* **chat:** preserve figures with malformed captions ([6aef1e9](https://github.com/uzh-bf/klicker-uzh/commit/6aef1e9554474a48ca99bd4831fe57a11b700326))
* **chat:** preserve fixture content identities ([f8971a9](https://github.com/uzh-bf/klicker-uzh/commit/f8971a95f4fcc8b56026f20cada2c5a0d8bbd35f))
* **chat:** preserve multiline generated image descriptions ([6dc9e77](https://github.com/uzh-bf/klicker-uzh/commit/6dc9e777e84daed379f4cbff8dc84cceb83f56ad))
* **chat:** propagate image validation fixes to descriptions ([cd867ce](https://github.com/uzh-bf/klicker-uzh/commit/cd867ce4af00e9fb53df6e3f5078949381d03ead))
* **chat:** propagate image validation fixes to display ([8fd621b](https://github.com/uzh-bf/klicker-uzh/commit/8fd621bf96c83696f5e3638cd96cfa5885e89be7))
* **chat:** propagate image validation fixes to inline captions ([212f8bc](https://github.com/uzh-bf/klicker-uzh/commit/212f8bca9dd0111174f1914f95e390c70a8af3dc))
* **chat:** propagate image validation fixes to viewer ([9abe98c](https://github.com/uzh-bf/klicker-uzh/commit/9abe98c0e55d367dadba56b37e327d92b05f2b0e))
* **chat:** reconcile course image selection and browser coverage ([4ae5135](https://github.com/uzh-bf/klicker-uzh/commit/4ae5135f689cdc10ef0dcf95a3420fb80ca711d7))
* **chat:** recover passage times from plain video citations ([#6877](https://github.com/uzh-bf/klicker-uzh/issues/6877)) ([a379883](https://github.com/uzh-bf/klicker-uzh/commit/a379883e673693df62f14af70488874188be993b))
* **chat:** reject course image tool collisions ([adc5e93](https://github.com/uzh-bf/klicker-uzh/commit/adc5e9373d4e3b1f7bf35e4b2b7b9d6355f904e0))
* **chat:** reject invisible description controls ([4756e9d](https://github.com/uzh-bf/klicker-uzh/commit/4756e9dfb28f50d8b0ab7d022a09ed80f96dfdb5))
* **chat:** resolve course images under the processor Blob prefix ([79bdbc8](https://github.com/uzh-bf/klicker-uzh/commit/79bdbc82b9a047a52d4f260211e86544d28e7204))
* **chat:** retain the first question during thread hydration ([c0b4b57](https://github.com/uzh-bf/klicker-uzh/commit/c0b4b57820d561403b0890377a83db81849f3515))
* **chat:** scope course image display tooling ([7b2aec9](https://github.com/uzh-bf/klicker-uzh/commit/7b2aec9985e0e03c1133402790b064af338dc115))
* **chat:** size the course image viewer before its first paint ([81b21e7](https://github.com/uzh-bf/klicker-uzh/commit/81b21e7a4847e19501a6825314e63f7b754160c9))
* **chat:** skip conflicting course image tools ([9259f83](https://github.com/uzh-bf/klicker-uzh/commit/9259f83bc50ef01322b43d9eb874f7954f875ba9))
* **chat:** validate Azure image reads and concurrent selections ([5d76c73](https://github.com/uzh-bf/klicker-uzh/commit/5d76c739146bd3fcb57664c100e5780a27130051))
* **ci:** retain saved KB settings after base synchronization ([92a0cc1](https://github.com/uzh-bf/klicker-uzh/commit/92a0cc1cafb6b19649708acfa07bb5367b61a01d))
* **generation:** send the graph version with a slot revision request ([#6859](https://github.com/uzh-bf/klicker-uzh/issues/6859)) ([c16d908](https://github.com/uzh-bf/klicker-uzh/commit/c16d9088bc7f707503007fd241655194219f4644))
* **kb-graph:** read the failure result of a failed graph build ([#6875](https://github.com/uzh-bf/klicker-uzh/issues/6875)) ([1b7d77d](https://github.com/uzh-bf/klicker-uzh/commit/1b7d77d7a58d0633273cbfff6b30888ec33f3d1d))
* **local-kb:** accept immutable local candidate image IDs ([18edb76](https://github.com/uzh-bf/klicker-uzh/commit/18edb762132ae2d770e48b72a0896767ce528769))
* **local-kb:** bind startup recovery to retained app ([58c70b7](https://github.com/uzh-bf/klicker-uzh/commit/58c70b7cebb7e15e6755c7a7c21de6a41c3c462d))
* **local-kb:** compare processor resume filenames explicitly ([c23d857](https://github.com/uzh-bf/klicker-uzh/commit/c23d857f641d2e8df539b1fcf7e21b69cfcfa2c5))
* **local-kb:** complete bounded inference configuration ([f60bfec](https://github.com/uzh-bf/klicker-uzh/commit/f60bfec84961353efb078c43c76188d204095b57))
* **local-kb:** continue a stopped initial startup ([17ada09](https://github.com/uzh-bf/klicker-uzh/commit/17ada099a5f6f794fbe4c0a43c1d9a79daa4a245))
* **local-kb:** continue after retained processor recovery ([d2aea8b](https://github.com/uzh-bf/klicker-uzh/commit/d2aea8b3aef0b11f59ccac7e7162ed913173c7f6))
* **local-kb:** preserve failed startup recovery ancestry ([0275cee](https://github.com/uzh-bf/klicker-uzh/commit/0275cee7c3c7c385f1d5fc4bbe38c6a7eaea2b3e))
* **local-kb:** recover setup before processor preparation ([f465fa6](https://github.com/uzh-bf/klicker-uzh/commit/f465fa62dd1d8f106f7facfc339d87b7878fe296))
* **lti:** validate exact origin for recovered iframe launches ([#6864](https://github.com/uzh-bf/klicker-uzh/issues/6864)) ([e17fcbb](https://github.com/uzh-bf/klicker-uzh/commit/e17fcbbb4a6757cbfb4ed153e9e4f6276cf635c4))
* **question-generation:** ignore unknown top-level sections in the final bank ([#6872](https://github.com/uzh-bf/klicker-uzh/issues/6872)) ([002cde3](https://github.com/uzh-bf/klicker-uzh/commit/002cde3ad62d1ad45a91056f65e10426414cd712))
* **question-generation:** pair revision slots by design slot id ([#6879](https://github.com/uzh-bf/klicker-uzh/issues/6879)) ([9a1c998](https://github.com/uzh-bf/klicker-uzh/commit/9a1c998f10b9b4ae4d01b8050f444e5bc8cfce38))


### Refactors

* **chat:** make course image card props readonly ([915d350](https://github.com/uzh-bf/klicker-uzh/commit/915d3503f893cdab0a0ab70cbb14285ea572e4c8))
* **chat:** remove unused image viewer helpers ([c853f40](https://github.com/uzh-bf/klicker-uzh/commit/c853f40e5fc66f3ea6101bcd788a2821cab4be37))
* **chat:** share course image digest validation ([cdf7d39](https://github.com/uzh-bf/klicker-uzh/commit/cdf7d39900d80bea4e02a9285c81cbf676cb31f3))


### Other

* **chat:** format course image fixtures ([59e4d49](https://github.com/uzh-bf/klicker-uzh/commit/59e4d4909ab51286a6667b2c3ff32cb12f1e8922))
* **chat:** scope image fixture to its seeded course ([6052ddf](https://github.com/uzh-bf/klicker-uzh/commit/6052ddf7bfa79018ba1d4abe403fdaaac7bd2523))
* **local-kb:** remove duplicate setup failure scenario ([54e715a](https://github.com/uzh-bf/klicker-uzh/commit/54e715a561ba2d6413a10497b866f495de44a09c))


### Enhancements

* **chat:** label course image model input evidence ([d49bca1](https://github.com/uzh-bf/klicker-uzh/commit/d49bca1e88e8e1bb4c8b8577cf11a6028eb82a9a))
* **chat:** retrieve, explain and display course images ([#6312](https://github.com/uzh-bf/klicker-uzh/issues/6312)) ([64bba04](https://github.com/uzh-bf/klicker-uzh/commit/64bba0422ca0fe792a6d391b342e4c0482e2e68e))
* **deploy:** run the production PWA baseline at three replicas ([#6860](https://github.com/uzh-bf/klicker-uzh/issues/6860)) ([6e39de5](https://github.com/uzh-bf/klicker-uzh/commit/6e39de5abf62bbe751fc834c0e4b553e14eb499e))
* **deploy:** serve release assets and the PWA burst tier in production ([#6856](https://github.com/uzh-bf/klicker-uzh/issues/6856)) ([a71ce5a](https://github.com/uzh-bf/klicker-uzh/commit/a71ce5ae59e58d5df66c05ccad8b43481a48dde6))
* **deploy:** turn on question revision requests on staging ([#6869](https://github.com/uzh-bf/klicker-uzh/issues/6869)) ([8d116a1](https://github.com/uzh-bf/klicker-uzh/commit/8d116a1a25f8c4da72b80f755b5e191dcd07a857))
* **generation:** accept a revision request on a generated question ([#6835](https://github.com/uzh-bf/klicker-uzh/issues/6835)) ([127ea0c](https://github.com/uzh-bf/klicker-uzh/commit/127ea0c8683c6d4f4e4c4dd5784dd57cef2cd7f2))
* **generation:** fulfil a revision request with a one-slot child build ([#6836](https://github.com/uzh-bf/klicker-uzh/issues/6836)) ([d4f0cfd](https://github.com/uzh-bf/klicker-uzh/commit/d4f0cfd40709f3b650ca1fbcfee804f483c838f2))
* **local-kb:** support guarded candidate qualification ([6ac5bd7](https://github.com/uzh-bf/klicker-uzh/commit/6ac5bd7af4ed11ba09e5f5c14ec1ab5495b3684c))
* **local-kb:** wire staged CPU image publication ([af54a66](https://github.com/uzh-bf/klicker-uzh/commit/af54a661f056a8ffab0e5eade3bc3711c2db960a))

## [3.4.0-alpha.93](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.92...v3.4.0-alpha.93) (2026-11-12)


### Bug Fixes

* **lti:** backport exact-origin recovery validation ([d64eb7d](https://github.com/uzh-bf/klicker-uzh/commit/d64eb7d595ba93bd708ddf09777a74110db953a3))


### Documentation

* **project:** add isolated LTI hotfix release plan ([d198240](https://github.com/uzh-bf/klicker-uzh/commit/d198240bdb951bc26781d0f9a5b6fbb3c25f59c1))

## [3.4.0-alpha.92](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.91...v3.4.0-alpha.92) (2026-11-10)


### Bug Fixes

* **chat:** show remaining credits as a percentage in every view ([#6819](https://github.com/uzh-bf/klicker-uzh/issues/6819)) ([bca850b](https://github.com/uzh-bf/klicker-uzh/commit/bca850b0f8a86a757a5c38f56e22754ced41c77b))
* **ci:** find the previous staging image behind imageless stg-release commits ([#6850](https://github.com/uzh-bf/klicker-uzh/issues/6850)) ([4a209da](https://github.com/uzh-bf/klicker-uzh/commit/4a209da8b9791ff0bbb36c5943be2ed77b9b9a2e))
* **ci:** pin the staging image executor to its squash commit ([#6833](https://github.com/uzh-bf/klicker-uzh/issues/6833)) ([f10d2b7](https://github.com/uzh-bf/klicker-uzh/commit/f10d2b778b42eae2bc315fe6035f33b1000fe570))
* **ci:** pin the unit executor to a commit on v3-ai ([#6823](https://github.com/uzh-bf/klicker-uzh/issues/6823)) ([645df09](https://github.com/uzh-bf/klicker-uzh/commit/645df09b3cbf4097c692e8c85465599461c3e6e1))
* **deploy:** roll staging Deployments instead of recreating them ([#6825](https://github.com/uzh-bf/klicker-uzh/issues/6825)) ([fa84966](https://github.com/uzh-bf/klicker-uzh/commit/fa84966358b98400c1c29c024da7c744cb8908d1))
* **generation:** normalize partial bank design slot identities ([d3c7fd9](https://github.com/uzh-bf/klicker-uzh/commit/d3c7fd948fc86fe303e57bc165168403b46c7bdf))
* **generation:** validate partial results before draft completion ([0a4f637](https://github.com/uzh-bf/klicker-uzh/commit/0a4f63707da3afee9b2426139956abdca314de2e))
* **generation:** validate partial results before draft completion ([#6804](https://github.com/uzh-bf/klicker-uzh/issues/6804)) ([afae1e2](https://github.com/uzh-bf/klicker-uzh/commit/afae1e20f981a24768d8376fee13bcfa32bce109))
* **kb-graph:** read the terminal result from its own task ([#6841](https://github.com/uzh-bf/klicker-uzh/issues/6841)) ([48c037e](https://github.com/uzh-bf/klicker-uzh/commit/48c037e5e963378ce4628380c478ea7eb34bd928))
* **lti:** log launch failures without authentication data ([#6817](https://github.com/uzh-bf/klicker-uzh/issues/6817)) ([3f0b3e7](https://github.com/uzh-bf/klicker-uzh/commit/3f0b3e7aa0e38e0c80ace240e1f0969e24ff1c17))


### Documentation

* **project:** add partial question result validation plan ([bf1ce16](https://github.com/uzh-bf/klicker-uzh/commit/bf1ce16d9028961de232871cf43ecfee9d854a61))
* **project:** record fresh runtime qualification boundary ([9375525](https://github.com/uzh-bf/klicker-uzh/commit/93755256cc8371e611b602808dfba8992d34e3a1))
* **project:** record verified local partial-result qualification ([22cb472](https://github.com/uzh-bf/klicker-uzh/commit/22cb4727568e9527d68f7788a754d9ef4ba480c0))


### Enhancements

* **deploy:** size and spread the PWA burst tier ([#6818](https://github.com/uzh-bf/klicker-uzh/issues/6818)) ([d817c5c](https://github.com/uzh-bf/klicker-uzh/commit/d817c5c4b5e7fa17beef36cbe86128cfd28d3c03))
* **pwa:** serve retained release assets during rollouts ([#6832](https://github.com/uzh-bf/klicker-uzh/issues/6832)) ([406d9bf](https://github.com/uzh-bf/klicker-uzh/commit/406d9bfa2aa867c57d396f0699d1c6df39107a51))


### Other

* **generation:** cover idempotent saves of partial builds ([b057e69](https://github.com/uzh-bf/klicker-uzh/commit/b057e696e41d8831932cfd32e164a1ae0b64aec9))
* **generation:** enable rollout in partial completion fixture ([#6839](https://github.com/uzh-bf/klicker-uzh/issues/6839)) ([5d949cc](https://github.com/uzh-bf/klicker-uzh/commit/5d949cc60a60492af98ed8141f20b7a1fab9fb53))
* **generation:** hold bootstrap setup behind CI compatibility ([e76c322](https://github.com/uzh-bf/klicker-uzh/commit/e76c322f6cd4cc5eb4a1757211dda4f1567c868c))
* **generation:** keep partial delivery caller checks focused ([eab2708](https://github.com/uzh-bf/klicker-uzh/commit/eab2708f927839669bfb5265771769eeed032698))
* **generation:** qualify partial delivery with guarded SQL ([60fcc89](https://github.com/uzh-bf/klicker-uzh/commit/60fcc89b3742045c90db0d00367d720ca1541024))
* **generation:** use the canonical graph fixture artifact ([1daf194](https://github.com/uzh-bf/klicker-uzh/commit/1daf1944c94db6a3c675d4c0474e6e7a018bf995))


### Build and CI

* pin the staging image executor to the merged fallback fix ([#6851](https://github.com/uzh-bf/klicker-uzh/issues/6851)) ([441eacf](https://github.com/uzh-bf/klicker-uzh/commit/441eacfe84c6f56195e29bb1a7c82f63cdf63e67))

## [3.4.0-alpha.91](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.90...v3.4.0-alpha.91) (2026-11-04)


### Bug Fixes

* **auth:** allow control frontend as lecturer redirect target ([#6813](https://github.com/uzh-bf/klicker-uzh/issues/6813)) ([d1e0438](https://github.com/uzh-bf/klicker-uzh/commit/d1e04387f5883e101fd94d298b903ca04190fa2c))


### Enhancements

* **ai:** open the assistant to Catalyst and AI features to UZH lecturers ([#6812](https://github.com/uzh-bf/klicker-uzh/issues/6812)) ([bb832af](https://github.com/uzh-bf/klicker-uzh/commit/bb832af19785722cda2b08421a12c015f5162170))

## [3.4.0-alpha.90](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.89...v3.4.0-alpha.90) (2026-11-02)


### Features

* **control:** add Capacitor iOS shell and local controller routing ([#6539](https://github.com/uzh-bf/klicker-uzh/issues/6539)) ([5bd20b7](https://github.com/uzh-bf/klicker-uzh/commit/5bd20b73f6a9c1f8932bc084c48cbf2ae4326660))


### Bug Fixes

* **analytics:** pin Node for Prisma client generation ([#6779](https://github.com/uzh-bf/klicker-uzh/issues/6779)) ([ec53f87](https://github.com/uzh-bf/klicker-uzh/commit/ec53f87a9bca3288e7dfecbbbd95f1668b5a278c))
* **ci:** correct Sonar metadata and source classification ([#6780](https://github.com/uzh-bf/klicker-uzh/issues/6780)) ([46770a4](https://github.com/uzh-bf/klicker-uzh/commit/46770a48c789df4669088fbdfb3e5155e46cbf05))
* **deploy:** apply the PWA burst budget split and add its dashboard ([#6797](https://github.com/uzh-bf/klicker-uzh/issues/6797)) ([50da5e8](https://github.com/uzh-bf/klicker-uzh/commit/50da5e85b6cccfa9acf2b3f52ebd238884a4ebd9))
* **deploy:** apply the PWA burst budget split and add its dashboard ([#6798](https://github.com/uzh-bf/klicker-uzh/issues/6798)) ([43b6320](https://github.com/uzh-bf/klicker-uzh/commit/43b63200b8b5cbff9dcb664cdd0097eb7edd101b))
* **deploy:** give the general worker the graph cost settings ([#6366](https://github.com/uzh-bf/klicker-uzh/issues/6366)) ([deaac5b](https://github.com/uzh-bf/klicker-uzh/commit/deaac5b99f539f646222e5362ab6d2ddbe113e06))
* **deps:** lift backend image dependencies past the 2026-10-31 scan ([#6785](https://github.com/uzh-bf/klicker-uzh/issues/6785)) ([5525d36](https://github.com/uzh-bf/klicker-uzh/commit/5525d364811e1aff892ff039a9fa2e50936143ce))
* **deps:** lift follow-redirects to 1.16.2 for the backend image scan ([#6784](https://github.com/uzh-bf/klicker-uzh/issues/6784)) ([9cb4c00](https://github.com/uzh-bf/klicker-uzh/commit/9cb4c00c732f8abcda8774dc6dcc2827e75c67ec))
* **devcontainer:** preserve retained databases during recovery ([#6772](https://github.com/uzh-bf/klicker-uzh/issues/6772)) ([8d56d46](https://github.com/uzh-bf/klicker-uzh/commit/8d56d46fe389f6c0a2b2cce7476a3cf55293a23c))
* **dx:** make local verification and launcher inspection reliable ([#6786](https://github.com/uzh-bf/klicker-uzh/issues/6786)) ([74e7d99](https://github.com/uzh-bf/klicker-uzh/commit/74e7d99eebfec1810b7584ff5aa060bd990d9bfc))
* **live-quiz:** persist late results in delayed block aggregation ([#6536](https://github.com/uzh-bf/klicker-uzh/issues/6536)) ([6d7a809](https://github.com/uzh-bf/klicker-uzh/commit/6d7a809e9046ff30bafad26eb13424ba7cfe05d5))
* **manage:** reload tabs whose persisted queries a new release rejects ([#6781](https://github.com/uzh-bf/klicker-uzh/issues/6781)) ([4a4afc8](https://github.com/uzh-bf/klicker-uzh/commit/4a4afc8f21cbf6bc11108233b1c3f0a09ac6b9e3))


### Build and CI

* prepare Devrouter 0.6.3 profile planning ([#6778](https://github.com/uzh-bf/klicker-uzh/issues/6778)) ([e82bd86](https://github.com/uzh-bf/klicker-uzh/commit/e82bd8649c7f5116b12dbb76490a31cb2caece11))


### Documentation

* **project:** record the W11 restore, the chat ruling, and the staging read ([#6293](https://github.com/uzh-bf/klicker-uzh/issues/6293)) ([bada681](https://github.com/uzh-bf/klicker-uzh/commit/bada68161386da6455ac3d8559061b1ea7b823c8))


### Other

* **devcontainer:** check post-create delegation to recover-bootstrap ([5c0d8e0](https://github.com/uzh-bf/klicker-uzh/commit/5c0d8e030d060297bdddd305c0b07497ba603ad5))


### Enhancements

* **ai:** open knowledge base and graph features to the AI beta and add a settings switch ([#6799](https://github.com/uzh-bf/klicker-uzh/issues/6799)) ([2903348](https://github.com/uzh-bf/klicker-uzh/commit/290334863dcce9b3ecb538eb134067816f027218))
* **chatbots:** give lecturers a simplified chatbot surface and a workable credit default ([#6254](https://github.com/uzh-bf/klicker-uzh/issues/6254)) ([fcb7366](https://github.com/uzh-bf/klicker-uzh/commit/fcb73662ec20926adb90db95754ecc958ab2ac19))
* **chatbots:** set up every chatbot on one page of sections ([#6625](https://github.com/uzh-bf/klicker-uzh/issues/6625)) ([18ac9be](https://github.com/uzh-bf/klicker-uzh/commit/18ac9be917f26833be7775f9b0b4c96890aa9b6f))
* **control:** add audience feedback and remove embedding links ([#6686](https://github.com/uzh-bf/klicker-uzh/issues/6686)) ([6afc189](https://github.com/uzh-bf/klicker-uzh/commit/6afc189ec21647a7928304620e1362fda6f73152))
* **control:** redesign the lecturer live quiz controller ([#6509](https://github.com/uzh-bf/klicker-uzh/issues/6509)) ([9ae9198](https://github.com/uzh-bf/klicker-uzh/commit/9ae9198c01996820692a7e49fd8d8a6be655a7d5))
* **deploy:** add an opt-in spot burst tier for the PWA ([#6294](https://github.com/uzh-bf/klicker-uzh/issues/6294)) ([3e7d605](https://github.com/uzh-bf/klicker-uzh/commit/3e7d605236c5c74640406ecfbb59a8c7169dabc7))
* **deploy:** add an opt-in spot burst tier for the PWA ([#6295](https://github.com/uzh-bf/klicker-uzh/issues/6295)) ([e6d813a](https://github.com/uzh-bf/klicker-uzh/commit/e6d813a530f1d9d148ca90e299a54beca0fdba0e))
* **deploy:** enable the PWA spot burst tier on staging ([#6782](https://github.com/uzh-bf/klicker-uzh/issues/6782)) ([f7941e4](https://github.com/uzh-bf/klicker-uzh/commit/f7941e4f8f79e99d90ef5fdd4efd84523d489c90))
* **deploy:** enable the PWA spot burst tier on staging ([#6783](https://github.com/uzh-bf/klicker-uzh/issues/6783)) ([fcae8e4](https://github.com/uzh-bf/klicker-uzh/commit/fcae8e45bea188ba5a90c745793cc05e548a4338))
* **deploy:** route chat Auto through auto-router-v4 ([#6796](https://github.com/uzh-bf/klicker-uzh/issues/6796)) ([0c438ac](https://github.com/uzh-bf/klicker-uzh/commit/0c438acb59565d553eb681d5cca6f3916786b9c4))
* **graphql:** extend controller and projection APIs ([#6537](https://github.com/uzh-bf/klicker-uzh/issues/6537)) ([f367d56](https://github.com/uzh-bf/klicker-uzh/commit/f367d56894104c8a8b128abb613b2d9b52cd866f))
* **graphql:** resolve question generation from the selected knowledge base and revalidate its basis ([#6302](https://github.com/uzh-bf/klicker-uzh/issues/6302)) ([63f6e7e](https://github.com/uzh-bf/klicker-uzh/commit/63f6e7eb077e0f90e6f0091ef91c0d1e080024dc))
* **graphql:** share graph build admission with a trusted system trigger ([#6300](https://github.com/uzh-bf/klicker-uzh/issues/6300)) ([965f15b](https://github.com/uzh-bf/klicker-uzh/commit/965f15b4553c45287a3cd72fe01c7c23eec742a1))
* **hatchet:** prepare knowledge graphs on a schedule for the automation cohort ([#6301](https://github.com/uzh-bf/klicker-uzh/issues/6301)) ([e543afe](https://github.com/uzh-bf/klicker-uzh/commit/e543afecabb3a91a0658fe688833e427ee9d644d))
* **kb:** add several knowledge base documents in one drop ([#6259](https://github.com/uzh-bf/klicker-uzh/issues/6259)) ([ce6ad57](https://github.com/uzh-bf/klicker-uzh/commit/ce6ad5793002aadff4edbcff1974a5bf0d99bebe))
* **kb:** choose the subject area and language on the knowledge base ([#6261](https://github.com/uzh-bf/klicker-uzh/issues/6261)) ([1f55655](https://github.com/uzh-bf/klicker-uzh/commit/1f55655aab3b11f9c40e215afb7078b071ebb6e7))
* **kb:** own the subject area and language at the knowledge base ([#6260](https://github.com/uzh-bf/klicker-uzh/issues/6260)) ([132eb92](https://github.com/uzh-bf/klicker-uzh/commit/132eb923420f20a8013f96e9b5dc295d32792ed5))
* **kb:** start ingestion when a resource is added instead of waiting for a manual trigger ([#6255](https://github.com/uzh-bf/klicker-uzh/issues/6255)) ([637f4f5](https://github.com/uzh-bf/klicker-uzh/commit/637f4f5610c66f04173125ea6d45c8e721542646))
* **manage:** apply controller settings to projected evaluations ([#6538](https://github.com/uzh-bf/klicker-uzh/issues/6538)) ([7357f08](https://github.com/uzh-bf/klicker-uzh/commit/7357f08e4beee7017d3234972b6265b78a55979a))
* **manage:** connect and create chatbot material from the chatbot workspace ([#6290](https://github.com/uzh-bf/klicker-uzh/issues/6290)) ([dcf8934](https://github.com/uzh-bf/klicker-uzh/commit/dcf89342aa2d6ce353337b354ae8334547f3f015))
* **manage:** show materials readiness and publication guidance during chatbot setup ([#6298](https://github.com/uzh-bf/klicker-uzh/issues/6298)) ([d3f10c9](https://github.com/uzh-bf/klicker-uzh/commit/d3f10c910ca9abbbe0d573fa07f37edb0eb5a87f))
* **manage:** show question generation readiness on knowledge bases ([#6367](https://github.com/uzh-bf/klicker-uzh/issues/6367)) ([f174d36](https://github.com/uzh-bf/klicker-uzh/commit/f174d36b97db5df5707a1020bf609ecd991203bc))
* **manage:** show question preparation states in the generation form ([#6362](https://github.com/uzh-bf/klicker-uzh/issues/6362)) ([31a9a32](https://github.com/uzh-bf/klicker-uzh/commit/31a9a32eacf3a6e287977d3d4b97a9f30c572555))

## [3.4.0-alpha.89](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.88...v3.4.0-alpha.89) (2026-10-28)


### Features

* **chat:** add on-device dictation to the composer ([#6631](https://github.com/uzh-bf/klicker-uzh/issues/6631)) ([7f9d57b](https://github.com/uzh-bf/klicker-uzh/commit/7f9d57be6f653dd8c3ec9a692833573ddc920ac9))
* **chat:** capture preview answers as response examples ([#5764](https://github.com/uzh-bf/klicker-uzh/issues/5764)) ([d786ffb](https://github.com/uzh-bf/klicker-uzh/commit/d786ffbe2b2e5750bdd5c5de7c9da871cbe80580))
* **chat:** read assistant answers aloud with on-device voices ([#6638](https://github.com/uzh-bf/klicker-uzh/issues/6638)) ([d4247e8](https://github.com/uzh-bf/klicker-uzh/commit/d4247e8dd2c3157859bb8b7648768bd681daf28d))


### Bug Fixes

* **admin:** include answer preferences in revision approvals ([64e158a](https://github.com/uzh-bf/klicker-uzh/commit/64e158a98ba7ad51183f12fec6d6f306d0edfc24))
* align Quizzer example eligibility with retrieval capability ([f4f48d8](https://github.com/uzh-bf/klicker-uzh/commit/f4f48d8e74fd2118a171da0ae5f619f4d08c9b2c))
* **build:** force one-shot rollup builds to exit ([c5120a3](https://github.com/uzh-bf/klicker-uzh/commit/c5120a39fb60ab7948114c76837f9e9186737543))
* **build:** force one-shot rollup builds to exit ([#6646](https://github.com/uzh-bf/klicker-uzh/issues/6646)) ([67234d3](https://github.com/uzh-bf/klicker-uzh/commit/67234d302a6e8ea47aebb205d02650c556f340db))
* **chat:** clarify document presentation and dictation focus ([#6696](https://github.com/uzh-bf/klicker-uzh/issues/6696)) ([6dad21c](https://github.com/uzh-bf/klicker-uzh/commit/6dad21cc7a6da46eb4931b1195e99f9c9d0d2216))
* **chat:** clear stale preview status and future timestamps ([#6695](https://github.com/uzh-bf/klicker-uzh/issues/6695)) ([f9d4144](https://github.com/uzh-bf/klicker-uzh/commit/f9d4144ee755ba9173dfda383ea6398f297df521))
* **chat:** keep currency amounts out of inline math ([#6756](https://github.com/uzh-bf/klicker-uzh/issues/6756)) ([de18003](https://github.com/uzh-bf/klicker-uzh/commit/de180038aa97d2c9bfde9bea75f959457a8b0475))
* **chat:** keep ordinary evidence when fusing graph-assisted document results ([#6613](https://github.com/uzh-bf/klicker-uzh/issues/6613)) ([ad826af](https://github.com/uzh-bf/klicker-uzh/commit/ad826af393c210694e05a4015ecff9689a6ba36b))
* **chat:** keep owner preview independent of student preferences ([685668e](https://github.com/uzh-bf/klicker-uzh/commit/685668e09104dc9251f313f6d1933756356f3e20))
* **chat:** keep video citations number-only ([#6612](https://github.com/uzh-bf/klicker-uzh/issues/6612)) ([78c182d](https://github.com/uzh-bf/klicker-uzh/commit/78c182d4f62b51b7a67fa3856bebb17f88a2e671))
* **chat:** preserve dictation dialog keyboard focus ([fe76699](https://github.com/uzh-bf/klicker-uzh/commit/fe76699ee6d970bd7e182da933535ab35a6b9ce7))
* **chat:** recover document reads, retry evidence and dictation ([#6693](https://github.com/uzh-bf/klicker-uzh/issues/6693)) ([8c6fff7](https://github.com/uzh-bf/klicker-uzh/commit/8c6fff7ec4f1fa55d0955f42837c37479fb093bd))
* **chat:** replace unbilled provider refusals with a platform line ([#6643](https://github.com/uzh-bf/klicker-uzh/issues/6643)) ([d2847dd](https://github.com/uzh-bf/klicker-uzh/commit/d2847dd5eab15bcd92efb5bf1286a2681954f8a1))
* **chat:** use graph retrieval in owner preview and require exact course logistics ([#6645](https://github.com/uzh-bf/klicker-uzh/issues/6645)) ([b9962dc](https://github.com/uzh-bf/klicker-uzh/commit/b9962dc838cca469bd2983f5aa1e91af098c2c8d))
* **ci:** accept custom runner platform labels ([#6610](https://github.com/uzh-bf/klicker-uzh/issues/6610)) ([2feb421](https://github.com/uzh-bf/klicker-uzh/commit/2feb421788a2b6e1acca91f343563edcd12aa3fe))
* **ci:** enforce trusted overflow preparation contracts ([#6624](https://github.com/uzh-bf/klicker-uzh/issues/6624)) ([e8aa3c9](https://github.com/uzh-bf/klicker-uzh/commit/e8aa3c94579b42f8f54f8a6a1a69a6e5f48187dc))
* **ci:** let staging candidates without the priority router promote ([#6747](https://github.com/uzh-bf/klicker-uzh/issues/6747)) ([8088511](https://github.com/uzh-bf/klicker-uzh/commit/80885112ac9889dc67b4dea1820ffa89c9cd08eb))
* **ci:** pin review executables and handle rejected cleanup ([#6697](https://github.com/uzh-bf/klicker-uzh/issues/6697)) ([b865fad](https://github.com/uzh-bf/klicker-uzh/commit/b865fad566065ef36902282118f2552aebb62472))
* **ci:** preserve image status evidence on API failures ([#6632](https://github.com/uzh-bf/klicker-uzh/issues/6632)) ([46a9a96](https://github.com/uzh-bf/klicker-uzh/commit/46a9a969917c3b0f27375aa0a32bc5525d4fc6d4))
* **ci:** preserve Playwright work on draft conversion ([#6615](https://github.com/uzh-bf/klicker-uzh/issues/6615)) ([f4cc928](https://github.com/uzh-bf/klicker-uzh/commit/f4cc928aad957e99c123e1fbef6f96832848c887))
* **ci:** prevent OCR compression churn and oversized review groups ([#6531](https://github.com/uzh-bf/klicker-uzh/issues/6531)) ([a576e96](https://github.com/uzh-bf/klicker-uzh/commit/a576e96117df20de7af2bc576a14c1ed518fcff3))
* **ci:** repair Mistral stack topology schema ([#6600](https://github.com/uzh-bf/klicker-uzh/issues/6600)) ([f50c46b](https://github.com/uzh-bf/klicker-uzh/commit/f50c46bcb16193876f2ba60da1651d4364947d8d))
* **ci:** report the actual Playwright shard outcome ([#6642](https://github.com/uzh-bf/klicker-uzh/issues/6642)) ([e48fc5c](https://github.com/uzh-bf/klicker-uzh/commit/e48fc5c29f71613bbc7278f2292f08fb94d1a2ef))
* **ci:** respect candidate pnpm pins in trusted Playwright actions ([#6691](https://github.com/uzh-bf/klicker-uzh/issues/6691)) ([5f8257b](https://github.com/uzh-bf/klicker-uzh/commit/5f8257b2a1a79ebb168bb0436042f438db2cd4f0))
* **ci:** reuse verified validation across PR lifecycle and merges ([#6664](https://github.com/uzh-bf/klicker-uzh/issues/6664)) ([c129c84](https://github.com/uzh-bf/klicker-uzh/commit/c129c84c6187590e07b70963088e3e974b8f0dcb))
* **ci:** settle review-tool request cleanup safely ([#6759](https://github.com/uzh-bf/klicker-uzh/issues/6759)) ([b92770a](https://github.com/uzh-bf/klicker-uzh/commit/b92770a07d89fb755f7559418d9da2328fabc3bf))
* **ci:** unblock producer-hosted Sonar analysis ([#6585](https://github.com/uzh-bf/klicker-uzh/issues/6585)) ([8b37dd5](https://github.com/uzh-bf/klicker-uzh/commit/8b37dd56368f0edfd7b1ea06431c3d0816a20c79))
* **ci:** validate prefixed OCR installation ([#6698](https://github.com/uzh-bf/klicker-uzh/issues/6698)) ([9d28af3](https://github.com/uzh-bf/klicker-uzh/commit/9d28af324d43ec6f10c03f85c795f32cb150f65f))
* **deps:** lift the MCP SDK and follow-redirects for the 2026-10-21 image advisories ([1366181](https://github.com/uzh-bf/klicker-uzh/commit/13661812e7fcaffd91d733e40e4661cdcc6d8813))
* **deps:** lift the MCP SDK and follow-redirects for the 2026-10-21 image advisories ([#6668](https://github.com/uzh-bf/klicker-uzh/issues/6668)) ([aee7c99](https://github.com/uzh-bf/klicker-uzh/commit/aee7c99754e5ad4b39e769fd11c9e364f9579c6a))
* **deps:** patch request parsers and migrate Zod validation ([#6699](https://github.com/uzh-bf/klicker-uzh/issues/6699)) ([285d96f](https://github.com/uzh-bf/klicker-uzh/commit/285d96fc673dfcdd321a19b5c9c8c603193b882b))
* **deps:** remove legacy Next dependencies ([#6683](https://github.com/uzh-bf/klicker-uzh/issues/6683)) ([28b670c](https://github.com/uzh-bf/klicker-uzh/commit/28b670c75c9b249825512e3f458274785e8420a7))
* **deps:** upgrade Next to 16.4.3 for the Turbopack dev chunk fix ([#6716](https://github.com/uzh-bf/klicker-uzh/issues/6716)) ([8e5b72f](https://github.com/uzh-bf/klicker-uzh/commit/8e5b72fa21b96cdc3a22f75e6923a637d7218e02))
* **dev:** bypass proxies for local Blob endpoints ([3f8e650](https://github.com/uzh-bf/klicker-uzh/commit/3f8e6501a6fc4ece8c416c6cfec34b2382696d8a))
* **devcontainer:** run the local Blob setup after dependency preparation ([#6725](https://github.com/uzh-bf/klicker-uzh/issues/6725)) ([110d082](https://github.com/uzh-bf/klicker-uzh/commit/110d082d402311085717cd975f1ff8aa53b152a7))
* **devcontainer:** support managed HTTPS proxy trust ([#6591](https://github.com/uzh-bf/klicker-uzh/issues/6591)) ([206bcd1](https://github.com/uzh-bf/klicker-uzh/commit/206bcd1715de75dc0ce23d32d19081c054471c0c))
* **devcontainer:** write post-create build output to a log file ([#6619](https://github.com/uzh-bf/klicker-uzh/issues/6619)) ([6a03f1f](https://github.com/uzh-bf/klicker-uzh/commit/6a03f1f78a6b7d948e69c4a08acd92c58c357f21))
* **elements:** preserve decimal exact solutions and legacy precision ([#6741](https://github.com/uzh-bf/klicker-uzh/issues/6741)) ([5371cba](https://github.com/uzh-bf/klicker-uzh/commit/5371cba7be9586b92f76364b3a80262c884d6270))
* **evaluation:** prevent hidden judge retry amplification ([#6603](https://github.com/uzh-bf/klicker-uzh/issues/6603)) ([c12d6c9](https://github.com/uzh-bf/klicker-uzh/commit/c12d6c93fab59eff700a95afe6b2ac900fc0fd45))
* **lti:** keep LMS platforms that only ltijs 5 still knew ([#6749](https://github.com/uzh-bf/klicker-uzh/issues/6749)) ([18dd8e4](https://github.com/uzh-bf/klicker-uzh/commit/18dd8e4ebf46518e3e43ac9f317c9bc656e8debc))
* **manage:** keep activity wizard controls usable on mobile ([#6653](https://github.com/uzh-bf/klicker-uzh/issues/6653)) ([3c78ec4](https://github.com/uzh-bf/klicker-uzh/commit/3c78ec4a50bb91177d6c8b09e7812f4cae93a134))
* **ocr:** adopt composite pause input runtime ([#6733](https://github.com/uzh-bf/klicker-uzh/issues/6733)) ([3d096cf](https://github.com/uzh-bf/klicker-uzh/commit/3d096cf8e38360bac4309ebc756d1a54cc586fbc))
* **ocr:** adopt provider availability runtime ([#6729](https://github.com/uzh-bf/klicker-uzh/issues/6729)) ([d2ead53](https://github.com/uzh-bf/klicker-uzh/commit/d2ead5336e753e025531b6c521b58b25bb05a410))
* **ocr:** classify Git input startup failures ([#6687](https://github.com/uzh-bf/klicker-uzh/issues/6687)) ([691a639](https://github.com/uzh-bf/klicker-uzh/commit/691a63930e303e0f8f8a077aa89433d6ceab27da))
* **ocr:** diagnose provider errors and verify clean review URLs ([#6608](https://github.com/uzh-bf/klicker-uzh/issues/6608)) ([e46665b](https://github.com/uzh-bf/klicker-uzh/commit/e46665b01aba5da50292eaf4c8e971d39f458993))
* **ocr:** expose sanitized documentation failures ([#6599](https://github.com/uzh-bf/klicker-uzh/issues/6599)) ([0b7c62f](https://github.com/uzh-bf/klicker-uzh/commit/0b7c62fefa84d5c04a4ad8b8f9d597e6a37cadde))
* **ocr:** ground stack topology review in immutable source ([#6684](https://github.com/uzh-bf/klicker-uzh/issues/6684)) ([2d78d78](https://github.com/uzh-bf/klicker-uzh/commit/2d78d788e2fb6ce245ca15061b4e9a6d72857423))
* **ocr:** handle unavailable providers without repeated dispatch ([#6721](https://github.com/uzh-bf/klicker-uzh/issues/6721)) ([8163bb4](https://github.com/uzh-bf/klicker-uzh/commit/8163bb43ea5ea56ab125a5bc27fc1db7d44ecf1c))
* **ocr:** pass provider pause through a composite input ([#6732](https://github.com/uzh-bf/klicker-uzh/issues/6732)) ([4f88b8b](https://github.com/uzh-bf/klicker-uzh/commit/4f88b8ba46ecc711e305df2ce5db00d68f0972bc))
* **ocr:** publish skipped draft reviews instead of failing them ([#6757](https://github.com/uzh-bf/klicker-uzh/issues/6757)) ([ea330a6](https://github.com/uzh-bf/klicker-uzh/commit/ea330a628b985cdebca47811d2da93c8f9ac8ce0))
* **ocr:** use only completed final plan guidance ([#6735](https://github.com/uzh-bf/klicker-uzh/issues/6735)) ([6df4a47](https://github.com/uzh-bf/klicker-uzh/commit/6df4a47f68c3070e0b35b50befb0e6d16e5a817d))
* preserve integrated chatbot and review contracts ([6a93a8b](https://github.com/uzh-bf/klicker-uzh/commit/6a93a8b60548a657d2b9aefb1af1dd3ae7066747))
* **prisma-data:** seed the test chatbot with platform default prompts ([#6666](https://github.com/uzh-bf/klicker-uzh/issues/6666)) ([996794a](https://github.com/uzh-bf/klicker-uzh/commit/996794ab05ff4fc6355843739c5f5d9c002e5aec))
* **security:** harden token handling, sharing guards and numerical grading ([#6714](https://github.com/uzh-bf/klicker-uzh/issues/6714)) ([7d156de](https://github.com/uzh-bf/klicker-uzh/commit/7d156de56e3333c05bbb5157030c450d1bd76ed8))


### Refactors

* **ci:** remove redundant validated coverage check ([32ec611](https://github.com/uzh-bf/klicker-uzh/commit/32ec6118b706a85852dcf56a6fd5b121fdbd5c9d))


### Build and CI

* **ocr:** adopt diagnostics runtime ([#6712](https://github.com/uzh-bf/klicker-uzh/issues/6712)) ([256e461](https://github.com/uzh-bf/klicker-uzh/commit/256e461610e5055251863239d770ad0089e69713))
* **ocr:** adopt response-shape diagnostics runtime ([#6718](https://github.com/uzh-bf/klicker-uzh/issues/6718)) ([712cb42](https://github.com/uzh-bf/klicker-uzh/commit/712cb42d0d061564577be4852880b8714c88989e))
* **playwright:** separate public build and shard runner roles ([#6602](https://github.com/uzh-bf/klicker-uzh/issues/6602)) ([00a1906](https://github.com/uzh-bf/klicker-uzh/commit/00a1906405669a38c9caf683641d0f1e6e392b6c))


### Enhancements

* **chat:** add feedback-only Writing Coach and useful lecturer context ([#5867](https://github.com/uzh-bf/klicker-uzh/issues/5867)) ([894225d](https://github.com/uzh-bf/klicker-uzh/commit/894225d893552c51ae246bc1bd77eb59681f6199))
* **chat:** end new-concept explanations with one higher-order check ([#6649](https://github.com/uzh-bf/klicker-uzh/issues/6649)) ([8ab99bd](https://github.com/uzh-bf/klicker-uzh/commit/8ab99bd5fe2ec651856d9087b79a3126f6b8d49e))
* **chat:** export the open thread as Markdown ([#6634](https://github.com/uzh-bf/klicker-uzh/issues/6634)) ([3acbb70](https://github.com/uzh-bf/klicker-uzh/commit/3acbb7004305d29dd75b1373604dbfbeadff5ddd))
* **chat:** filter conversation history by title ([#6635](https://github.com/uzh-bf/klicker-uzh/issues/6635)) ([45b63ec](https://github.com/uzh-bf/klicker-uzh/commit/45b63ec9aa1f448cff9866f1e22dd3bed7633a83))
* **chat:** guide meaning-preserving Explainer revisions ([#6607](https://github.com/uzh-bf/klicker-uzh/issues/6607)) ([50a289d](https://github.com/uzh-bf/klicker-uzh/commit/50a289d1470cfbbc824cc145eef8c090a90232e0))
* **chat:** let lecturers turn off answer format and tone choices ([#6669](https://github.com/uzh-bf/klicker-uzh/issues/6669)) ([aa387a8](https://github.com/uzh-bf/klicker-uzh/commit/aa387a8fb01581dcc09823233f7a63e2a6fb9c61))
* **chat:** let students choose answer format and tone ([#6648](https://github.com/uzh-bf/klicker-uzh/issues/6648)) ([4f8b5d2](https://github.com/uzh-bf/klicker-uzh/commit/4f8b5d2720f6dd59b798d6c4dc11528850f83406))
* **chat:** link answer concepts to the knowledge-graph panel ([#6647](https://github.com/uzh-bf/klicker-uzh/issues/6647)) ([4883997](https://github.com/uzh-bf/klicker-uzh/commit/48839978f4d86307ab013c7ad033ae2962471718))
* **chat:** read attached PDF, Word and text documents in the browser ([#6637](https://github.com/uzh-bf/klicker-uzh/issues/6637)) ([e8d3572](https://github.com/uzh-bf/klicker-uzh/commit/e8d3572f1e3fe5c9d802ba5bf212265d54b2cc9d))
* **chat:** remind students what they may share before attaching documents ([#6665](https://github.com/uzh-bf/klicker-uzh/issues/6665)) ([465f832](https://github.com/uzh-bf/klicker-uzh/commit/465f8322a7e45c3998c7caebd72e2af53c017a42))
* **chat:** review PDF pages visually on models that read images ([#6662](https://github.com/uzh-bf/klicker-uzh/issues/6662)) ([7445841](https://github.com/uzh-bf/klicker-uzh/commit/74458418b35fb56cb1198f4db39a51c8670ade6e))
* **chat:** support role-play custom modes with persona voice, reply-language lock and meeting clock ([#6636](https://github.com/uzh-bf/klicker-uzh/issues/6636)) ([5faab94](https://github.com/uzh-bf/klicker-uzh/commit/5faab94ee9cbbeca93c4fba42afbeec0e98d834a))
* **ci:** add opt-in WarpBuild overflow ([#6620](https://github.com/uzh-bf/klicker-uzh/issues/6620)) ([dc47fec](https://github.com/uzh-bf/klicker-uzh/commit/dc47fecf65ed5885cd63dcdb291cc84fdc30a6fe))
* **ci:** bound finite priority canary job durations ([#6748](https://github.com/uzh-bf/klicker-uzh/issues/6748)) ([a3286cc](https://github.com/uzh-bf/klicker-uzh/commit/a3286cc5cc77b98c7255b596084fd1032682bdaf))
* **ci:** expose sanitized OCR compression telemetry ([#6633](https://github.com/uzh-bf/klicker-uzh/issues/6633)) ([afb58e8](https://github.com/uzh-bf/klicker-uzh/commit/afb58e8d668e3110054e7b5c6eda287e629a63dd))
* **ci:** reserve cloud overflow during trusted preparation ([#6651](https://github.com/uzh-bf/klicker-uzh/issues/6651)) ([4a93057](https://github.com/uzh-bf/klicker-uzh/commit/4a9305739a516480e2b1e948a1eda8f61c974749))
* **ci:** route priority PR validation through WarpBuild ([#6734](https://github.com/uzh-bf/klicker-uzh/issues/6734)) ([4b09b2f](https://github.com/uzh-bf/klicker-uzh/commit/4b09b2f2b2bac1d5e028af2203942a50edcfbf41))
* **eval:** connect bounded capture to budget leases ([#6641](https://github.com/uzh-bf/klicker-uzh/issues/6641)) ([3b19ca4](https://github.com/uzh-bf/klicker-uzh/commit/3b19ca4226473af4899e5896932c306637f1a412))
* **git-hooks:** validate proven Markdown without app runtime ([#6724](https://github.com/uzh-bf/klicker-uzh/issues/6724)) ([432dd7b](https://github.com/uzh-bf/klicker-uzh/commit/432dd7bdc927a6ee49300ee6d2f41a6933daee31))
* **knowledge-graph:** read the extended kg-relations/v1 types ([#6672](https://github.com/uzh-bf/klicker-uzh/issues/6672)) ([7e2b765](https://github.com/uzh-bf/klicker-uzh/commit/7e2b76566644d786de295dc7bf1d4e9e51e04aaf))
* **knowledge-graph:** show typed relations and source pages from generated graphs ([#6616](https://github.com/uzh-bf/klicker-uzh/issues/6616)) ([d865e1d](https://github.com/uzh-bf/klicker-uzh/commit/d865e1dde377a12083e7ff0d15240f688dbefd66))
* **lti:** move the LTI service to ltijs 7 with cookieless launch state ([#6728](https://github.com/uzh-bf/klicker-uzh/issues/6728)) ([17ca2d3](https://github.com/uzh-bf/klicker-uzh/commit/17ca2d38ccefef3d2e4813f7073e3286c6acc02d))
* **manage:** show answer format and tone in chatbot approvals ([#6758](https://github.com/uzh-bf/klicker-uzh/issues/6758)) ([cac6bbf](https://github.com/uzh-bf/klicker-uzh/commit/cac6bbf4dcd2caa973737abfe25d19d144069c42))
* **ocr:** add bounded Context7 documentation lookup ([#6596](https://github.com/uzh-bf/klicker-uzh/issues/6596)) ([0679e80](https://github.com/uzh-bf/klicker-uzh/commit/0679e808d84080786b4d987d6232a74f82ae41ac))
* **ocr:** add bounded draft advice and trusted review guidance ([#6593](https://github.com/uzh-bf/klicker-uzh/issues/6593)) ([f6df1bb](https://github.com/uzh-bf/klicker-uzh/commit/f6df1bbb83ccf07e52e5bb7e9dee0eec3fae98a0))
* **ocr:** adopt the pinned shared runtime in Klicker ([#6703](https://github.com/uzh-bf/klicker-uzh/issues/6703)) ([4448b8a](https://github.com/uzh-bf/klicker-uzh/commit/4448b8ad3e122c9a38b6711aa61a969ed67b5b4a))
* **ocr:** capture content-free response shape diagnostics ([#6715](https://github.com/uzh-bf/klicker-uzh/issues/6715)) ([28a3ffe](https://github.com/uzh-bf/klicker-uzh/commit/28a3ffe3e025707d1c136e95b339ed7fde0eb000))
* **ocr:** deliver runtime and caller in one PR ([#6739](https://github.com/uzh-bf/klicker-uzh/issues/6739)) ([1c2dbe5](https://github.com/uzh-bf/klicker-uzh/commit/1c2dbe5317224726bc10d5542c6ee980fbfa02cc))
* **ocr:** diagnose bounded advisor consultations ([#6617](https://github.com/uzh-bf/klicker-uzh/issues/6617)) ([78100ba](https://github.com/uzh-bf/klicker-uzh/commit/78100ba5e1febb248830d375be8c994976687051))
* **ocr:** distinguish advisor validation failures ([#6650](https://github.com/uzh-bf/klicker-uzh/issues/6650)) ([eccb64b](https://github.com/uzh-bf/klicker-uzh/commit/eccb64b4cb20d390a5612cf62ed486a1bd78d8e7))
* **ocr:** distribute a verified shared GitHub runtime ([#6702](https://github.com/uzh-bf/klicker-uzh/issues/6702)) ([0032c99](https://github.com/uzh-bf/klicker-uzh/commit/0032c990d40985ce120179ded2c9d4b6e6a1d940))
* **ocr:** expose sanitized budget and coverage failure reasons ([#6640](https://github.com/uzh-bf/klicker-uzh/issues/6640)) ([d5086c7](https://github.com/uzh-bf/klicker-uzh/commit/d5086c7be88cfe953f47dc5ecf833339c4bd9f34))
* **ocr:** focus advisor answers on one review question ([#6644](https://github.com/uzh-bf/klicker-uzh/issues/6644)) ([c58e111](https://github.com/uzh-bf/klicker-uzh/commit/c58e111ea3d606b3a99dd0664351b5df97fd90c8))
* **ocr:** retain usage and context diagnostics ([686e999](https://github.com/uzh-bf/klicker-uzh/commit/686e99940dd914aba2dabf2ed1b36d27d833b3e7))
* **ocr:** route draft reviews through Mistral GLM Flash ([#6685](https://github.com/uzh-bf/klicker-uzh/issues/6685)) ([4f11f22](https://github.com/uzh-bf/klicker-uzh/commit/4f11f2251daa36ed6f75e641ed531d5e9ff90618))
* **ocr:** share trusted runtime context and harden draft review ([#6700](https://github.com/uzh-bf/klicker-uzh/issues/6700)) ([dbe9115](https://github.com/uzh-bf/klicker-uzh/commit/dbe911583c33c7d0ca096da1ef977e9d4da0ceb3))
* **ocr:** skip automatic sync PR update reviews ([#6708](https://github.com/uzh-bf/klicker-uzh/issues/6708)) ([51e8e72](https://github.com/uzh-bf/klicker-uzh/commit/51e8e7259f2f31d220cc78ff64e54d205837fb76))
* **ocr:** use Flash reviewers with focused GLM advisors ([#6752](https://github.com/uzh-bf/klicker-uzh/issues/6752)) ([d01b6d2](https://github.com/uzh-bf/klicker-uzh/commit/d01b6d2a47769277f18925edb47d0813b9964321))
* **ocr:** use Mistral DeepSeek with focused GLM advice ([#6760](https://github.com/uzh-bf/klicker-uzh/issues/6760)) ([9919e64](https://github.com/uzh-bf/klicker-uzh/commit/9919e64edba8ef49e9f5b787623388d119ba7e90))
* **playwright:** match CI locally with --ci-runtime and dev test servers ([#6722](https://github.com/uzh-bf/klicker-uzh/issues/6722)) ([7ec31d7](https://github.com/uzh-bf/klicker-uzh/commit/7ec31d79a69f25c883abc8eeb93826e26c003f41))


### Other

* **chat:** target the embedded mode selector ([ed44d5c](https://github.com/uzh-bf/klicker-uzh/commit/ed44d5ce632cfeb1e92ee94aa39454d7f9f0c1e8))
* **ci:** align staging contracts with priority execution ([d74d2e2](https://github.com/uzh-bf/klicker-uzh/commit/d74d2e2ecf97f45f62c8378159f690768b40c75b))


### Documentation

* **chat:** focus learner roadmap on delivery and acceptance ([#6667](https://github.com/uzh-bf/klicker-uzh/issues/6667)) ([f2edd0a](https://github.com/uzh-bf/klicker-uzh/commit/f2edd0afcbdc36a687d4df4564bda75b67e475eb))
* **project:** add LTI production release plan ([a85ad64](https://github.com/uzh-bf/klicker-uzh/commit/a85ad644c27edc0d57cad1b7f8d2afdc42f8f448))
* **project:** add v3-ai conflict resolution implementation plan ([accc45e](https://github.com/uzh-bf/klicker-uzh/commit/accc45e1cace621e6b96fcb19573351a873793b0))
* **project:** extend sync correction plan for Quizzer eligibility ([be6ecbf](https://github.com/uzh-bf/klicker-uzh/commit/be6ecbf8ed16c63090d9c21a1fd63f9fa9a0f2ba))
* **project:** record chat UX staging sync plan ([ddc9d96](https://github.com/uzh-bf/klicker-uzh/commit/ddc9d96e2dc10b6da1b38025991286521e484cb9))
* **project:** record sync verification and remaining gates ([94b618d](https://github.com/uzh-bf/klicker-uzh/commit/94b618d7d564dca2688052f77cf75f8e96446b40))
* **project:** record the October 19 GraphRAG checkpoint and plan W9b ([#6611](https://github.com/uzh-bf/klicker-uzh/issues/6611)) ([cf240dd](https://github.com/uzh-bf/klicker-uzh/commit/cf240ddb1ed74e7e11369183b9cd54693a3ed88f))
* **project:** record the October 23 and 27 knowledge-graph checkpoints ([#6682](https://github.com/uzh-bf/klicker-uzh/issues/6682)) ([8df0efb](https://github.com/uzh-bf/klicker-uzh/commit/8df0efb23281b6b33c5eaafda90ad864c97ca774))
* **project:** scope approved sync review corrections ([5511b73](https://github.com/uzh-bf/klicker-uzh/commit/5511b73e1741f13e4de82d17b86777a23dc425a3))
* **release:** clarify completed preparation and verification ownership ([d3540c9](https://github.com/uzh-bf/klicker-uzh/commit/d3540c9178f33b69b66241de36d05f9029249443))

## [3.4.0-alpha.88](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.87...v3.4.0-alpha.88) (2026-10-18)


### Bug Fixes

* **assessment:** show peer comparison in every report after course end ([#6510](https://github.com/uzh-bf/klicker-uzh/issues/6510)) ([cd90f8e](https://github.com/uzh-bf/klicker-uzh/commit/cd90f8edb3577a7512a224dc17951750377b4d18))
* **chat:** align draft eligibility and cost-center backfill ([#6552](https://github.com/uzh-bf/klicker-uzh/issues/6552)) ([a12bd82](https://github.com/uzh-bf/klicker-uzh/commit/a12bd8260500d5b3d24b668564dab09d442afdc4))
* **chat:** hide model reasoning from participants in custom modes ([#6567](https://github.com/uzh-bf/klicker-uzh/issues/6567)) ([c2dbc14](https://github.com/uzh-bf/klicker-uzh/commit/c2dbc145c2d9d54e7e6c05f0cc168ebd3732eaf5))
* **chat:** make custom-mode knowledge retrieval optional ([#6506](https://github.com/uzh-bf/klicker-uzh/issues/6506)) ([be6ae67](https://github.com/uzh-bf/klicker-uzh/commit/be6ae67368b3249dc01c2284bd6a8d66812a062d))
* **chat:** preserve approved custom-mode KB retrieval ([#6247](https://github.com/uzh-bf/klicker-uzh/issues/6247)) ([e2ac86f](https://github.com/uzh-bf/klicker-uzh/commit/e2ac86f836c3fe78986f9ac51316d1e76bdd2556))
* **chat:** provide shared cookie domain on release branch ([#6497](https://github.com/uzh-bf/klicker-uzh/issues/6497)) ([eb6e579](https://github.com/uzh-bf/klicker-uzh/commit/eb6e579ba3e9cb04e516a2012cc31f1714d6d257))
* **chat:** show custom mode names in answer footers ([#6568](https://github.com/uzh-bf/klicker-uzh/issues/6568)) ([618e94f](https://github.com/uzh-bf/klicker-uzh/commit/618e94fb129403351b222482f39a78889655c9eb))
* **ci:** bind OCR config checks to the opened file ([30a5153](https://github.com/uzh-bf/klicker-uzh/commit/30a515347d6c774ea2276daec512122bdc1bdd80))
* **ci:** bound OCR conversation replay and enforce tool completion ([#6518](https://github.com/uzh-bf/klicker-uzh/issues/6518)) ([b0816ed](https://github.com/uzh-bf/klicker-uzh/commit/b0816ed467609ce7d056a31e405a293aa7fabdbe))
* **ci:** continue interrupted OCR tool conversations once ([#6571](https://github.com/uzh-bf/klicker-uzh/issues/6571)) ([8e9b39c](https://github.com/uzh-bf/klicker-uzh/commit/8e9b39c2b6386992466ab936f79e09db04a4dd01))
* **ci:** honor OCR task deadlines and expose safe CLI failures ([0f22278](https://github.com/uzh-bf/klicker-uzh/commit/0f222786e86c625c7bfbff594a952de770d15ac5))
* **ci:** let large final reviews finish on a billable token budget ([#6558](https://github.com/uzh-bf/klicker-uzh/issues/6558)) ([2c94cbb](https://github.com/uzh-bf/klicker-uzh/commit/2c94cbb8906eb647bb3bc821ab40edeed4c06533))
* **ci:** observe completed test jobs within analysis hosts ([24f8e03](https://github.com/uzh-bf/klicker-uzh/commit/24f8e03275a301379d74118bc370e6c982365bbf))
* **ci:** preserve deferred coverage and forced full validation ([0ebe20b](https://github.com/uzh-bf/klicker-uzh/commit/0ebe20b087cbaeafb48eddcb6e278f210d8f9e0d))
* **ci:** preserve OCR prompt caching and bound concurrency ([#6548](https://github.com/uzh-bf/klicker-uzh/issues/6548)) ([8757713](https://github.com/uzh-bf/klicker-uzh/commit/8757713aaf8d93b4c67a64909a2074e965202f33))
* **ci:** reject blocking config inputs and keep route ordering stable ([f884c93](https://github.com/uzh-bf/klicker-uzh/commit/f884c9303f95f83ddc9fc6f420d4a832d2fa28a8))
* **ci:** reject truncated OCR completion and retain review diagnostics ([#6549](https://github.com/uzh-bf/klicker-uzh/issues/6549)) ([8e55d00](https://github.com/uzh-bf/klicker-uzh/commit/8e55d0003709c1e3a46b72232a5123d6c06b406d))
* **ci:** require current and explicit validation reuse evidence ([c12ea3e](https://github.com/uzh-bf/klicker-uzh/commit/c12ea3e854a5a32e783115a81070406313c2ce07))
* **ci:** restore OCR affinity and clarify review outcomes ([#6573](https://github.com/uzh-bf/klicker-uzh/issues/6573)) ([7f2722d](https://github.com/uzh-bf/klicker-uzh/commit/7f2722ddec45e7510ec8782b81361379f5c304c6))
* **ci:** restore OCR prompt capacity and include PR requirements ([#6535](https://github.com/uzh-bf/klicker-uzh/issues/6535)) ([b552ac4](https://github.com/uzh-bf/klicker-uzh/commit/b552ac4b752a15bd18dae53f3be1b5c143562789))
* **devcontainer:** add a db profile that routes Postgres for host tools ([#6547](https://github.com/uzh-bf/klicker-uzh/issues/6547)) ([eede339](https://github.com/uzh-bf/klicker-uzh/commit/eede33916acd1ae62ab86467fb9c699ee4c8e255))
* **eval:** match chat citations and cap model spending ([#6489](https://github.com/uzh-bf/klicker-uzh/issues/6489)) ([14d2314](https://github.com/uzh-bf/klicker-uzh/commit/14d231418092b6313ae6b8aca571ac919b45c1bb))
* **evaluation:** close OpenRouter provider routing in spend guard ([#6542](https://github.com/uzh-bf/klicker-uzh/issues/6542)) ([83dc8a8](https://github.com/uzh-bf/klicker-uzh/commit/83dc8a82cf3c3f7ceb6ef8857b642a58eb2f4912))
* **evaluation:** keep capture translation application-owned ([#6578](https://github.com/uzh-bf/klicker-uzh/issues/6578)) ([df493c6](https://github.com/uzh-bf/klicker-uzh/commit/df493c6b7ed4d9718ccf5fafde4be9fa70f16c19))
* **manage:** keep live quiz interaction switches from shrinking ([#6559](https://github.com/uzh-bf/klicker-uzh/issues/6559)) ([cf2a610](https://github.com/uzh-bf/klicker-uzh/commit/cf2a61063ff99d0dd5c3754ebd37f32d094ffcd6))
* **tooling:** preserve review context and validate guarded requests ([15e5669](https://github.com/uzh-bf/klicker-uzh/commit/15e5669e6d693ec588b348f5a6c39031a89697bf))
* **tooling:** reject missing worktree namespaces and partial installs ([bf2c7b6](https://github.com/uzh-bf/klicker-uzh/commit/bf2c7b6405351cdc550df000b9a031a208009bf8))


### Other

* **ci:** clarify analysis receipt failure coverage ([20d6ae5](https://github.com/uzh-bf/klicker-uzh/commit/20d6ae55ced9d7e5dfc06c1f523faa4f80f50eb4))


### Documentation

* align setup and CI plans with current contracts ([a2b3977](https://github.com/uzh-bf/klicker-uzh/commit/a2b3977e805db86b9f91cf84de9114a08453de6e))
* clarify mode regression coverage and backfill scope ([891daa5](https://github.com/uzh-bf/klicker-uzh/commit/891daa5e9c1cee34e43186349df8442b2e4d2906))
* **evaluation:** clarify guarded tool schemas and persistence ([d88cda1](https://github.com/uzh-bf/klicker-uzh/commit/d88cda120d7ab462739e53ab1ee1f03deeff3e46))
* keep release plans independent of environment records ([ef863c1](https://github.com/uzh-bf/klicker-uzh/commit/ef863c10e94f6bf4a1f9e1b867d76d6e73027e0d))
* point to STG_SOURCE_BRANCH for the staging source ([#6554](https://github.com/uzh-bf/klicker-uzh/issues/6554)) ([f387004](https://github.com/uzh-bf/klicker-uzh/commit/f38700446e361d04ae96af2613c0ac4ecc60253f))
* **project:** add ethics production rollout plan ([2a80086](https://github.com/uzh-bf/klicker-uzh/commit/2a8008650d5fae30d4d25ba69e3d232665b3ecd9))
* **release:** align rollout plan with refreshed source ([013e588](https://github.com/uzh-bf/klicker-uzh/commit/013e588ce1da7f1f373fb66b187ac7c94847e73b))
* **tooling:** retain the container hook contract during sync ([e0bf16f](https://github.com/uzh-bf/klicker-uzh/commit/e0bf16f2f40459ddb5084ea6726ffa2cc4b539ba))


### Build and CI

* **devrouter:** install devrouter 0.4.0 in CI ([#6529](https://github.com/uzh-bf/klicker-uzh/issues/6529)) ([29f7d68](https://github.com/uzh-bf/klicker-uzh/commit/29f7d68e3c56b29bf4d4baeeb1aac3a9c747d843))
* **devrouter:** install devrouter 0.5.1 in CI ([#6566](https://github.com/uzh-bf/klicker-uzh/issues/6566)) ([2b24fbc](https://github.com/uzh-bf/klicker-uzh/commit/2b24fbca8b45d8c695fbcd8a98dbc75eebcf1917))
* **playwright:** limit public build task concurrency ([#6592](https://github.com/uzh-bf/klicker-uzh/issues/6592)) ([81ee074](https://github.com/uzh-bf/klicker-uzh/commit/81ee074cfdede873e5d6d573c709df67c715492a))
* raise the individual final review ceiling to 6M ([#6520](https://github.com/uzh-bf/klicker-uzh/issues/6520)) ([f308246](https://github.com/uzh-bf/klicker-uzh/commit/f308246a3479e8d0abbd571c23620122eda2912f))
* raise the individual final review token budget ([#6508](https://github.com/uzh-bf/klicker-uzh/issues/6508)) ([fa920c8](https://github.com/uzh-bf/klicker-uzh/commit/fa920c84024cc251fd5f9f99e02982180c50ba77))


### Enhancements

* **chat:** customize welcomes and starters for custom modes ([#6534](https://github.com/uzh-bf/klicker-uzh/issues/6534)) ([08598ba](https://github.com/uzh-bf/klicker-uzh/commit/08598ba92ec94dfd4fa2606e7bd4376af4bbb7bb))
* **chat:** gate advanced models on the AI subscription tier ([#6491](https://github.com/uzh-bf/klicker-uzh/issues/6491)) ([6229c03](https://github.com/uzh-bf/klicker-uzh/commit/6229c0379e1c86128e0a8ce402d67a5ca5d5bda7))
* **ci:** add bounded runner recovery and memory evidence ([#6581](https://github.com/uzh-bf/klicker-uzh/issues/6581)) ([142cf03](https://github.com/uzh-bf/klicker-uzh/commit/142cf03f074e7152c7a0f6e8d710141c55420671))
* **ci:** categorize sync changelogs and prevent missed refreshes ([#6590](https://github.com/uzh-bf/klicker-uzh/issues/6590)) ([6c209c1](https://github.com/uzh-bf/klicker-uzh/commit/6c209c140b86075744aab1eec50140be9a9f3f9d))
* **ci:** generate deterministic sync PR changelogs ([#6584](https://github.com/uzh-bf/klicker-uzh/issues/6584)) ([2742163](https://github.com/uzh-bf/klicker-uzh/commit/27421631db7a7c39d80e494ee1c00489622685fc))
* **ci:** improve OCR diagnostics and draft model routing ([#6579](https://github.com/uzh-bf/klicker-uzh/issues/6579)) ([405575b](https://github.com/uzh-bf/klicker-uzh/commit/405575b90fd79b178ab6b1380f50b9b8603ec753))
* **ci:** improve OCR progress and cost reporting ([#6569](https://github.com/uzh-bf/klicker-uzh/issues/6569)) ([34fcadc](https://github.com/uzh-bf/klicker-uzh/commit/34fcadc0328a768f68f14aa9f09842afc06e3dab))
* **ci:** maintain v3-ai -> v3-adaptive-learning sync PRs ([#6500](https://github.com/uzh-bf/klicker-uzh/issues/6500)) ([992ad53](https://github.com/uzh-bf/klicker-uzh/commit/992ad530d5ef13dfab18a1db19182668a7c24f84))
* **ci:** opt the Playwright caller into merged pull request push reuse ([#6574](https://github.com/uzh-bf/klicker-uzh/issues/6574)) ([733b6e7](https://github.com/uzh-bf/klicker-uzh/commit/733b6e7c9456fb11cb75001dbe111820d9c3b009))
* **ci:** print OCR cost estimates in job logs ([#6564](https://github.com/uzh-bf/klicker-uzh/issues/6564)) ([47755d1](https://github.com/uzh-bf/klicker-uzh/commit/47755d1faa66324ad37f277d379f6da144ba8df7))
* **ci:** report OCR cost and stream review progress ([#6555](https://github.com/uzh-bf/klicker-uzh/issues/6555)) ([7ddd789](https://github.com/uzh-bf/klicker-uzh/commit/7ddd789fe461d2a9c6f8747ef8ff73ea621a9bdd))
* **ci:** review Playwright tests in final reviews ([#6565](https://github.com/uzh-bf/klicker-uzh/issues/6565)) ([64f02c4](https://github.com/uzh-bf/klicker-uzh/commit/64f02c4e85d62e39d42a023836e1829fb528cd0f))
* **ci:** skip redundant Playwright runs for sync PRs and their merges ([#6572](https://github.com/uzh-bf/klicker-uzh/issues/6572)) ([6828cb3](https://github.com/uzh-bf/klicker-uzh/commit/6828cb321ba70266927ec2c9aa8bc233cfd49a4a))
* **ci:** use high reasoning for draft OCR reviews ([#6503](https://github.com/uzh-bf/klicker-uzh/issues/6503)) ([dcbec1e](https://github.com/uzh-bf/klicker-uzh/commit/dcbec1ede200f6f7482d32b82bf7aff172e97b60))
* **ci:** use Mistral GLM 5.3 max for OCR 1.13 ([#6493](https://github.com/uzh-bf/klicker-uzh/issues/6493)) ([34e6e56](https://github.com/uzh-bf/klicker-uzh/commit/34e6e56a8cabfa73e4e609de6c26aaa201fe25f0))
* **evaluation:** add bounded budget initializer opt-in ([#6576](https://github.com/uzh-bf/klicker-uzh/issues/6576)) ([d2b8d57](https://github.com/uzh-bf/klicker-uzh/commit/d2b8d5797fb54e744a5adc6b4325b2194f4a58c5))
* **playwright:** keep host launcher runs from breaking Git hooks ([#6521](https://github.com/uzh-bf/klicker-uzh/issues/6521)) ([17ab596](https://github.com/uzh-bf/klicker-uzh/commit/17ab59640b19efd85e8d3a503de4e2ee0a74c5a5))

## [3.4.0-alpha.87](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.86...v3.4.0-alpha.87) (2026-10-13)


### Bug Fixes

* **chat:** keep the reply language in owner preview after tool output ([#6475](https://github.com/uzh-bf/klicker-uzh/issues/6475)) ([d48bd2a](https://github.com/uzh-bf/klicker-uzh/commit/d48bd2a08ed53ca0b4dd810be9f83d69b4884899))
* **chat:** preserve citations beyond the source preview limit ([#6483](https://github.com/uzh-bf/klicker-uzh/issues/6483)) ([0a8d465](https://github.com/uzh-bf/klicker-uzh/commit/0a8d4652915c9ee6d86136050186bb97e054387d))
* **chat:** send reasoning effort to Azure reasoning deployments ([#6473](https://github.com/uzh-bf/klicker-uzh/issues/6473)) ([8484788](https://github.com/uzh-bf/klicker-uzh/commit/8484788dea7db4090d6088b40c2f84714158fdb6))
* **chat:** validate registries with the released model policy ([#6467](https://github.com/uzh-bf/klicker-uzh/issues/6467)) ([df2bfa4](https://github.com/uzh-bf/klicker-uzh/commit/df2bfa41d8753c04af2f07f185b78d842cbdcd92))
* **ci:** head sync PRs with bot-owned branches and guard sync direction ([#6477](https://github.com/uzh-bf/klicker-uzh/issues/6477)) ([bcdccb8](https://github.com/uzh-bf/klicker-uzh/commit/bcdccb81cd05886510133f6a1b9106d89f987575))
* **deps:** bump manage-assistant eval pyjwt to 2.14.0 ([#6471](https://github.com/uzh-bf/klicker-uzh/issues/6471)) ([60dc8bf](https://github.com/uzh-bf/klicker-uzh/commit/60dc8bfe1645c0d28fbf7dc820186f9cab89c984))
* **knowledge:** keep ingestion and graph workflows independent ([#6460](https://github.com/uzh-bf/klicker-uzh/issues/6460)) ([b2f839f](https://github.com/uzh-bf/klicker-uzh/commit/b2f839f34ff8071131e19f3e52d778e8ed67eca3))
* **mcp-student:** report the data-use gate instead of a backend outage ([#6474](https://github.com/uzh-bf/klicker-uzh/issues/6474)) ([b35104f](https://github.com/uzh-bf/klicker-uzh/commit/b35104f97aab070388559c65da0ffdf1455dc70b))


### Build and CI

* **devrouter:** install devrouter 0.3.0 in CI ([#6479](https://github.com/uzh-bf/klicker-uzh/issues/6479)) ([01945fa](https://github.com/uzh-bf/klicker-uzh/commit/01945fadbc2696e712fdf3d92686b42ffb2542ff))


### Enhancements

* **chat:** render supported video links inline ([#6484](https://github.com/uzh-bf/klicker-uzh/issues/6484)) ([5f8ff74](https://github.com/uzh-bf/klicker-uzh/commit/5f8ff74716f15c44eceaae9b3d2c6308462d6352))
* **deploy:** make Auto the production automatic primary ([#6472](https://github.com/uzh-bf/klicker-uzh/issues/6472)) ([537b3f3](https://github.com/uzh-bf/klicker-uzh/commit/537b3f3a8440e965bd37316c1c909713fe302cd4))
* **deploy:** promote Auto as the production automatic primary to v3 ([#6482](https://github.com/uzh-bf/klicker-uzh/issues/6482)) ([ff54b0b](https://github.com/uzh-bf/klicker-uzh/commit/ff54b0b0ec04a0fe2dcdafb53d328fcc71aee968))
* **devrouter:** require devrouter 0.3.0 for Docker leftover cleanup ([#6485](https://github.com/uzh-bf/klicker-uzh/issues/6485)) ([bf96b70](https://github.com/uzh-bf/klicker-uzh/commit/bf96b7059b8b07c52f874245361b0547f2daf17d))

## [3.4.0-alpha.86](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.85...v3.4.0-alpha.86) (2026-10-10)


### Bug Fixes

* **chat:** honor doc_query question input in GraphRAG ([#6461](https://github.com/uzh-bf/klicker-uzh/issues/6461)) ([4a7040e](https://github.com/uzh-bf/klicker-uzh/commit/4a7040ee3612ab1b6c5ccc822c8226ba1c997022))
* **chat:** supply citation indices in the owner preview ([#6123](https://github.com/uzh-bf/klicker-uzh/issues/6123)) ([9892fcb](https://github.com/uzh-bf/klicker-uzh/commit/9892fcb70cc98f62b11900143e708aec530c935d))

## [3.4.0-alpha.85](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.84...v3.4.0-alpha.85) (2026-10-09)


### Features

* **chat:** add AI subscription tiers and a monthly base budget ([#6046](https://github.com/uzh-bf/klicker-uzh/issues/6046)) ([230ca0f](https://github.com/uzh-bf/klicker-uzh/commit/230ca0f242094e6e1cb578df537691b1e92cded5))
* **chat:** add custom chat modes with lecturer authoring ([#6049](https://github.com/uzh-bf/klicker-uzh/issues/6049)) ([74e38ac](https://github.com/uzh-bf/klicker-uzh/commit/74e38ac1ca0034db20833b46970ebc5c5acd1569))


### Bug Fixes

* **chat:** align tests and docs with the GPT-6 Luna default ([#6399](https://github.com/uzh-bf/klicker-uzh/issues/6399)) ([d4fcdf8](https://github.com/uzh-bf/klicker-uzh/commit/d4fcdf8edaf23e905305c5b2781d5e7611b37d2d))
* **chatbot:** stop treating the suggested disclaimer as unsaved changes ([#6405](https://github.com/uzh-bf/klicker-uzh/issues/6405)) ([570af48](https://github.com/uzh-bf/klicker-uzh/commit/570af489d117a0b1605092a920bbd6dc37712e53))
* **chat:** count the calculator in the traced tool count ([49370b1](https://github.com/uzh-bf/klicker-uzh/commit/49370b1c3284b14e727873e36b9d183031f4a12e))
* **chat:** default staging Auto and keep GPT-6 Luna for new chatbots ([c10e24b](https://github.com/uzh-bf/klicker-uzh/commit/c10e24b2fea1f3083e89b41e66251fd7fc021c1e))
* **chat:** drop retired gpt-4.1 and gpt-5.4 ids from chatbot policies ([#6436](https://github.com/uzh-bf/klicker-uzh/issues/6436)) ([8578cd6](https://github.com/uzh-bf/klicker-uzh/commit/8578cd63d61301520b262c4bf661460e7d7fe409))
* **chat:** drop the duplicated GPT-6 Luna parity cost key ([28f5d7e](https://github.com/uzh-bf/klicker-uzh/commit/28f5d7e87d6482e91a20f4bd7c64dfe6e8e1a49f))
* **chat:** drop the duplicated local GPT-4.1 LiteLLM entry ([b77c89e](https://github.com/uzh-bf/klicker-uzh/commit/b77c89e9c7859055f6acc9493f528f3b1bd84af1))
* **chat:** drop unregistered gpt-4.1-mini and gpt-5.5 ids from chatbot policies ([#6454](https://github.com/uzh-bf/klicker-uzh/issues/6454)) ([aedd530](https://github.com/uzh-bf/klicker-uzh/commit/aedd530c12ce0b89a0dce09fb0be2fc71782b998))
* **chat:** restate the reply language rule after tool output ([#6351](https://github.com/uzh-bf/klicker-uzh/issues/6351)) ([0f67841](https://github.com/uzh-bf/klicker-uzh/commit/0f67841c9fb68c27080a98148b4363efad6246e5))
* **chat:** serialize document retrieval and report graph outcomes ([#6421](https://github.com/uzh-bf/klicker-uzh/issues/6421)) ([b6b5805](https://github.com/uzh-bf/klicker-uzh/commit/b6b580585e78500afa11e7a1db28bcabc273abe8))
* **chat:** share the cached prompt prefix across threads ([#6439](https://github.com/uzh-bf/klicker-uzh/issues/6439)) ([770c8e2](https://github.com/uzh-bf/klicker-uzh/commit/770c8e23f5fdceec5d3ca987d28152f03ec4d733))
* **ci:** run the email login test only on the hosted Playwright route ([#6375](https://github.com/uzh-bf/klicker-uzh/issues/6375)) ([f1e2368](https://github.com/uzh-bf/klicker-uzh/commit/f1e236888c77120f478fea7c9266f455bdb12906))
* **deps:** backport backend image security corrections to v3-ai ([#6407](https://github.com/uzh-bf/klicker-uzh/issues/6407)) ([8add9f2](https://github.com/uzh-bf/klicker-uzh/commit/8add9f27198ccdb1846b602c1a3688c0fb3bbc2b))
* **deps:** clear HIGH advisories in the backend and migrator images ([#6353](https://github.com/uzh-bf/klicker-uzh/issues/6353)) ([de80a3a](https://github.com/uzh-bf/klicker-uzh/commit/de80a3ae3f42aacc0cdda0eb748add93b19c65ff))
* **deps:** clear the backend image advisories on v3 ([#6437](https://github.com/uzh-bf/klicker-uzh/issues/6437)) ([fb43d83](https://github.com/uzh-bf/klicker-uzh/commit/fb43d837e9106c5a80616dc3ee519c7395a4e262))
* **deps:** lift axios and @grpc/grpc-js on v3-ai for image-scan advisories ([#6377](https://github.com/uzh-bf/klicker-uzh/issues/6377)) ([cd0cfdf](https://github.com/uzh-bf/klicker-uzh/commit/cd0cfdfb743cad23248a8baddbc0dfacfcf343f7))
* **deps:** lift sharp and the MCP SDK for the 2026-10-06 image advisories ([#6418](https://github.com/uzh-bf/klicker-uzh/issues/6418)) ([a36af5e](https://github.com/uzh-bf/klicker-uzh/commit/a36af5e6af09e3fa801b521beca6f14f265aee38))
* **e2e:** derive seeded participant-group codes deterministically ([#6404](https://github.com/uzh-bf/klicker-uzh/issues/6404)) ([bf114e6](https://github.com/uzh-bf/klicker-uzh/commit/bf114e6f247c99cd6fb36a7c0f3e480fe2040d51))
* **hooks:** skip pnpm hook steps without a host install ([#6349](https://github.com/uzh-bf/klicker-uzh/issues/6349)) ([af32b23](https://github.com/uzh-bf/klicker-uzh/commit/af32b2304a28fe3392c687098c333c2b01abc326))
* **kb:** keep the graph build button reachable at narrow widths ([#6229](https://github.com/uzh-bf/klicker-uzh/issues/6229)) ([7defb4b](https://github.com/uzh-bf/klicker-uzh/commit/7defb4b680d222a23a8e57b83ac765d9c63d8232))
* **kb:** show ingestion failure reasons ([#6381](https://github.com/uzh-bf/klicker-uzh/issues/6381)) ([06faf02](https://github.com/uzh-bf/klicker-uzh/commit/06faf02be2355f5843984180771788a8258ad009))
* **kg:** release quota for metered failed graph builds ([#6431](https://github.com/uzh-bf/klicker-uzh/issues/6431)) ([c358d42](https://github.com/uzh-bf/klicker-uzh/commit/c358d426773dea74f67f550a9f6a43d821ca7b73))
* **prisma:** drop the retired gpt-5.1 id from chatbot model policies ([549c9eb](https://github.com/uzh-bf/klicker-uzh/commit/549c9eb3c5bf047436bcdb567aa3953e5e1234b8))
* **prisma:** migrate stored chatbot drafts to the GPT-6 base model id ([db00b23](https://github.com/uzh-bf/klicker-uzh/commit/db00b233e815aa7c337612c4e8f18706bdc5bd3b))
* **seed:** enable AI features for the seeded lecturer ([#6348](https://github.com/uzh-bf/klicker-uzh/issues/6348)) ([9bff488](https://github.com/uzh-bf/klicker-uzh/commit/9bff488025c95540932813690a69c2a73ac2a26d))
* **shared-components:** keep back-to-back keyboard resize steps and seed dock size before load ([#6398](https://github.com/uzh-bf/klicker-uzh/issues/6398)) ([a01a201](https://github.com/uzh-bf/klicker-uzh/commit/a01a201a1b5204bcd70113db67a5e2a073ee3537))


### Build and CI

* **devrouter:** install devrouter 0.2.0 in CI ([#6416](https://github.com/uzh-bf/klicker-uzh/issues/6416)) ([032f762](https://github.com/uzh-bf/klicker-uzh/commit/032f7624b5460708c89d00dea5778264d1668d04))
* stop re-running pull-request CI on title and body edits ([#6356](https://github.com/uzh-bf/klicker-uzh/issues/6356)) ([e589870](https://github.com/uzh-bf/klicker-uzh/commit/e589870b8e0f2737adf4e29e1dd20bdec2416645))


### Documentation

* **adr:** record that AI releases tag v3-ai under deploy parity ([#6435](https://github.com/uzh-bf/klicker-uzh/issues/6435)) ([744d30a](https://github.com/uzh-bf/klicker-uzh/commit/744d30addfa93089f3e202d27b239b95f35bdc79))
* **ci:** scope sync-ancestry required check to v3-ai and v3-audit ([#6347](https://github.com/uzh-bf/klicker-uzh/issues/6347)) ([1d3c359](https://github.com/uzh-bf/klicker-uzh/commit/1d3c359ffbcff74c1a3fc20e7ee824fe182f02b0))
* **project:** add chat GPT-6 model migration implementation plan ([34edd9d](https://github.com/uzh-bf/klicker-uzh/commit/34edd9dd4650344e3123f8677d345ef528878988))
* **project:** record the v3 deploy-values PR for the GPT-6 migration ([f981060](https://github.com/uzh-bf/klicker-uzh/commit/f9810601c2bde8d8c9fbcb1162ed49e471aaa1f0))
* **project:** target the GPT-6 chat migration at v3-ai ([c2c74e9](https://github.com/uzh-bf/klicker-uzh/commit/c2c74e947d7ad74ee99ae6c5adc3eb72ea1a1e79))


### Enhancements

* **chat:** add a calculator for tutor and quizzer numbers ([#6364](https://github.com/uzh-bf/klicker-uzh/issues/6364)) ([15b43db](https://github.com/uzh-bf/klicker-uzh/commit/15b43db812cd93119cca20208d8ec252fe2e93a1))
* **chat:** add GPT-6.1 Sol as an advanced model ([02caf66](https://github.com/uzh-bf/klicker-uzh/commit/02caf661f54952a3b0bff86274841f8947578e4d))
* **chat:** keep production Auto on the v1 router ([91a25be](https://github.com/uzh-bf/klicker-uzh/commit/91a25be40e71092b4553bae138705c9de2bc0419))
* **chat:** keep the prompt prefix stable across a thread ([#6379](https://github.com/uzh-bf/klicker-uzh/issues/6379)) ([7995d91](https://github.com/uzh-bf/klicker-uzh/commit/7995d911dd8042698f8ed101920f798cd7851e96))
* **chat:** move the participant base model to GPT-6 Luna ([1f35976](https://github.com/uzh-bf/klicker-uzh/commit/1f35976a84f624957ba7a765410ffb5f4896a0ef))
* **chat:** move the participant base model to GPT-6 Luna and add GPT-6 Sol ([#6330](https://github.com/uzh-bf/klicker-uzh/issues/6330)) ([d428c72](https://github.com/uzh-bf/klicker-uzh/commit/d428c728cbb3881eefd551bace25bb9114d4657d))
* **chat:** route Auto through auto-router v2 on GPT-6.1 Sol ([ddda4a9](https://github.com/uzh-bf/klicker-uzh/commit/ddda4a940912500d7e335d0393ab62a91b9cd429))
* **chat:** route production Auto through auto-router-v2 ([#6445](https://github.com/uzh-bf/klicker-uzh/issues/6445)) ([df00a34](https://github.com/uzh-bf/klicker-uzh/commit/df00a34f3741b662ae91632c8e15f0f35a79b5bb))
* **chat:** separate supplied help from learner work in tutor feedback ([#6368](https://github.com/uzh-bf/klicker-uzh/issues/6368)) ([5956867](https://github.com/uzh-bf/klicker-uzh/commit/595686759057d9e924dce888c8bf5bf59401d713))
* **devrouter:** declare reproducible worktree state and require 0.2.0 ([#6411](https://github.com/uzh-bf/klicker-uzh/issues/6411)) ([103255c](https://github.com/uzh-bf/klicker-uzh/commit/103255c85db481d9ea4f854bd350e69446b43bd5))
* **evaluation:** add repeatable Auto routing analysis ([#6360](https://github.com/uzh-bf/klicker-uzh/issues/6360)) ([304a5d1](https://github.com/uzh-bf/klicker-uzh/commit/304a5d1a4effc6e3a8ea9a8ad5e157535ce32d88))


### Other

* **chat:** apply Biome formatting after the entitlements merge ([61de9c2](https://github.com/uzh-bf/klicker-uzh/commit/61de9c214527dc4acccece00b15955f7b3c65237))
* **chat:** drop the per-thread cache key assertion ([#6448](https://github.com/uzh-bf/klicker-uzh/issues/6448)) ([372b4bb](https://github.com/uzh-bf/klicker-uzh/commit/372b4bbbe154f13538bf7f387837bac207e46196))
* **chat:** isolate tutor trajectories from default model changes ([#6397](https://github.com/uzh-bf/klicker-uzh/issues/6397)) ([aba3579](https://github.com/uzh-bf/klicker-uzh/commit/aba357996e30683163c3ad3fd0c73291ee8bf4cc))
* **chat:** read settings copy from shipped messages ([2dd60d1](https://github.com/uzh-bf/klicker-uzh/commit/2dd60d1a20196b8278572be9a143e4f7ac7f9b3a))
* **e2e:** cover one-time login link email delivery ([#6361](https://github.com/uzh-bf/klicker-uzh/issues/6361)) ([51b10af](https://github.com/uzh-bf/klicker-uzh/commit/51b10afd862c84eacd3e3b5784894fe254f031fb))
* **e2e:** fix the real causes of the Y-chat and case-study flakes ([#6380](https://github.com/uzh-bf/klicker-uzh/issues/6380)) ([6189a74](https://github.com/uzh-bf/klicker-uzh/commit/6189a7487b912a1d9e95769b2f3bb6434c34ccea))
* **e2e:** stabilize the most-retried Playwright tests and surface retries ([#6373](https://github.com/uzh-bf/klicker-uzh/issues/6373)) ([81c6012](https://github.com/uzh-bf/klicker-uzh/commit/81c6012139e9edbdfbecfe9153b7f16ec0895780))

## [3.4.0-alpha.84](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.83...v3.4.0-alpha.84) (2026-09-29)


### Features

* **import:** add standalone Excel template importer ([#6285](https://github.com/uzh-bf/klicker-uzh/issues/6285)) ([51fcf52](https://github.com/uzh-bf/klicker-uzh/commit/51fcf526102d7a3e67b98a96be8f26f14c742ec3))


### Bug Fixes

* **deps:** lift fast-uri to 3.1.8 for CVE-2026-84292 and CVE-2026-84394 ([#6334](https://github.com/uzh-bf/klicker-uzh/issues/6334)) ([e97579d](https://github.com/uzh-bf/klicker-uzh/commit/e97579d474f5afdf83f501fb3b15ac347d7cfc86))
* **deps:** remove duplicate GraphQL exceljs dev dependency ([3a36755](https://github.com/uzh-bf/klicker-uzh/commit/3a36755491a35d89c5ea33106b0e4eeb97e56b9b))
* **graphql:** adopt raised graph quota limits instead of rejecting admissions ([#6299](https://github.com/uzh-bf/klicker-uzh/issues/6299)) ([9c354cf](https://github.com/uzh-bf/klicker-uzh/commit/9c354cf7918035fea12a075b11e43eb57285b139))
* **leaderboard:** repair React resolution and align Playwright production builds ([#6311](https://github.com/uzh-bf/klicker-uzh/issues/6311)) ([cde7e42](https://github.com/uzh-bf/klicker-uzh/commit/cde7e4274757893a698a6c762a18e4e877a131c0))


### Documentation

* **project:** fold the cost and spot review into the KEDA roadmap ([#6277](https://github.com/uzh-bf/klicker-uzh/issues/6277)) ([5d0940e](https://github.com/uzh-bf/klicker-uzh/commit/5d0940ed02e0e65d9e374b97b4c09fd5dbbf5cc8))


### Enhancements

* **chatbot:** add admin publication approval UI ([#6223](https://github.com/uzh-bf/klicker-uzh/issues/6223)) ([679b582](https://github.com/uzh-bf/klicker-uzh/commit/679b582e12d5005c648ade883c95ede80526371a))
* **chat:** qualify assisted progress and clarify quiz continuation ([#6313](https://github.com/uzh-bf/klicker-uzh/issues/6313)) ([8c48bfb](https://github.com/uzh-bf/klicker-uzh/commit/8c48bfb32a7da960429e6fd75578fec7f4672921))
* **ci:** detect and repair squashed integration syncs ([#6331](https://github.com/uzh-bf/klicker-uzh/issues/6331)) ([daac575](https://github.com/uzh-bf/klicker-uzh/commit/daac575f849229abbcb0989961c60a81976e515d))

## [3.4.0-alpha.83](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.82...v3.4.0-alpha.83) (2026-09-22)


### Bug Fixes

* **chat:** keep Tutor starters out of chatbot-defined modes ([#6275](https://github.com/uzh-bf/klicker-uzh/issues/6275)) ([9578d98](https://github.com/uzh-bf/klicker-uzh/commit/9578d98d1697b374c77ea1ad7b7f744eeae489ed))
* **ci:** defer the staging promotion while a required workflow is still running ([#6242](https://github.com/uzh-bf/klicker-uzh/issues/6242)) ([66ba554](https://github.com/uzh-bf/klicker-uzh/commit/66ba55427d93edf29365a69ed9e383bda5ba010d))
* **deploy:** correct staging auth limit and lti request sizing ([#6232](https://github.com/uzh-bf/klicker-uzh/issues/6232)) ([2520f69](https://github.com/uzh-bf/klicker-uzh/commit/2520f694164b6711c742dbe1e2ffac7db396a786))
* **kb:** retire an already-removed graph without failing the sweep ([#6272](https://github.com/uzh-bf/klicker-uzh/issues/6272)) ([dba80bc](https://github.com/uzh-bf/klicker-uzh/commit/dba80bc43078ddac24b299c1da52305df5e56468))
* **manage:** keep generated draft choices distinct in the review cache ([#6245](https://github.com/uzh-bf/klicker-uzh/issues/6245)) ([9ae0c18](https://github.com/uzh-bf/klicker-uzh/commit/9ae0c18ddc0d8d0808e71e18dfaf0b15a20424bd))


### Other

* **kb:** cover the unmetered reservation release sweep ([#6240](https://github.com/uzh-bf/klicker-uzh/issues/6240)) ([14a0b35](https://github.com/uzh-bf/klicker-uzh/commit/14a0b3540e7a9223a5da8a31f95126be089c0ab2))


### Documentation

* **project:** correct the W12a rollout status in the KG quality roadmap ([#6266](https://github.com/uzh-bf/klicker-uzh/issues/6266)) ([4ec8bfe](https://github.com/uzh-bf/klicker-uzh/commit/4ec8bfe183350a2a7227c11318de8b1d1464f4d2))
* **project:** plan the chat citation and KB-transport debt closure ([#6225](https://github.com/uzh-bf/klicker-uzh/issues/6225)) ([b4a4d66](https://github.com/uzh-bf/klicker-uzh/commit/b4a4d669dca88fb68b8d101499cf371deb108697))
* **project:** record the staging domain and language graph comparison ([#6234](https://github.com/uzh-bf/klicker-uzh/issues/6234)) ([0f9767a](https://github.com/uzh-bf/klicker-uzh/commit/0f9767a522a6380a5d70022989d1732581a4102c))


### Enhancements

* **ci:** guard the Doc Query scope-token ownership on v3-ai ([#6263](https://github.com/uzh-bf/klicker-uzh/issues/6263)) ([0e6fea4](https://github.com/uzh-bf/klicker-uzh/commit/0e6fea4e19657172fb6c7f415511fe4951f3a359))
* **deploy:** bind production KB retrieval to the scoped Doc Query route ([#6251](https://github.com/uzh-bf/klicker-uzh/issues/6251)) ([107265c](https://github.com/uzh-bf/klicker-uzh/commit/107265cc48454ca44f84b73ab1a58b52d21840df))
* **devcontainer:** add a local OIDC mock so Edu-ID login works in every checkout ([#5976](https://github.com/uzh-bf/klicker-uzh/issues/5976)) ([abbf785](https://github.com/uzh-bf/klicker-uzh/commit/abbf785082f9ffb05ef18bfb6d735efb6483264b))
* **element-generation:** deliver partial question banks and retry recoverable builds ([#6268](https://github.com/uzh-bf/klicker-uzh/issues/6268)) ([dd716fb](https://github.com/uzh-bf/klicker-uzh/commit/dd716fbae16358f941cf5cbcf1513cf14cfa3edd))

## [3.4.0-alpha.82](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.81...v3.4.0-alpha.82) (2026-09-22)


### Features

* **prisma:** enforce MCP bearer rotation custody ([3ab30bb](https://github.com/uzh-bf/klicker-uzh/commit/3ab30bb329cf9bb1b7d026e3de4a902b18a459d8))


### Bug Fixes

* **chat:** fall back to the account session when a stale embed session targets another chatbot ([#6230](https://github.com/uzh-bf/klicker-uzh/issues/6230)) ([d447a18](https://github.com/uzh-bf/klicker-uzh/commit/d447a18094563bcc916678cf406be2db9bc5dbd3))
* **chat:** use scope tokens for KB transport authentication ([0c08f23](https://github.com/uzh-bf/klicker-uzh/commit/0c08f2377e492e399891bb7722cf4f4f5ffb3809))
* **chat:** use scope tokens for KB transport authentication ([#6197](https://github.com/uzh-bf/klicker-uzh/issues/6197)) ([ffcd329](https://github.com/uzh-bf/klicker-uzh/commit/ffcd3297c2f49f9694e8da207670142a575f8b68))
* **deploy:** correct staging auth limit and lti request sizing ([#6235](https://github.com/uzh-bf/klicker-uzh/issues/6235)) ([1b19cea](https://github.com/uzh-bf/klicker-uzh/commit/1b19cea803201b4c9fb79be4f2253db7bf0e6f46))
* **deploy:** raise the staging auth memory limit to 512Mi ([e148022](https://github.com/uzh-bf/klicker-uzh/commit/e148022c15b6e979c11ffbc55b095b0fd7250ace))
* **kb:** accept a missing published build id in the graph preview ([#6246](https://github.com/uzh-bf/klicker-uzh/issues/6246)) ([171c3e9](https://github.com/uzh-bf/klicker-uzh/commit/171c3e96cbdefdcccc860f6facd962f523c8d864))
* **kb:** release graph reservations held by unmetered terminal results ([#6238](https://github.com/uzh-bf/klicker-uzh/issues/6238)) ([2c1533f](https://github.com/uzh-bf/klicker-uzh/commit/2c1533f5d208fa5a6df52ed0a34c85b2f2239464))
* **kb:** reload the served graph preview when a rebuild publishes ([#6237](https://github.com/uzh-bf/klicker-uzh/issues/6237)) ([5eaf18c](https://github.com/uzh-bf/klicker-uzh/commit/5eaf18ccbebfe19c188604ea0e0c13bc1a49de71))


### Other

* **chat:** await scoped cancellation arrival ([45997b0](https://github.com/uzh-bf/klicker-uzh/commit/45997b0523942c5d4304d9db597fefb87e2b3b2a))


### Documentation

* **project:** record final DPO staging acceptance evidence ([#6217](https://github.com/uzh-bf/klicker-uzh/issues/6217)) ([542dafe](https://github.com/uzh-bf/klicker-uzh/commit/542dafe88bff612effc396c42e8c6f7341dc9b4c))
* **skills:** document multi-KB prepared corpus imports ([#6207](https://github.com/uzh-bf/klicker-uzh/issues/6207)) ([a14b067](https://github.com/uzh-bf/klicker-uzh/commit/a14b067cdbb00b0bbf9612bf1abbd65da3c5f25e))


### Enhancements

* **chat:** reuse the imported scope signing key ([71c194a](https://github.com/uzh-bf/klicker-uzh/commit/71c194aede348357200d887e77b0f5677e9ca1cc))
* **deploy:** bind production KB retrieval to the scoped Doc Query route (v3-ai parity) ([#6262](https://github.com/uzh-bf/klicker-uzh/issues/6262)) ([c4e1d54](https://github.com/uzh-bf/klicker-uzh/commit/c4e1d54139dcfeb5e19e0b98c0a9dca430362fe8))
* **shared-components:** redesign leaderboard with animations ([#5792](https://github.com/uzh-bf/klicker-uzh/issues/5792)) ([0a7d125](https://github.com/uzh-bf/klicker-uzh/commit/0a7d12597c76bf4abeb329034da6ac92caa1e5fe))

## [3.4.0-alpha.81](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.80...v3.4.0-alpha.81) (2026-09-21)


### Features

* **ci:** fail the codebase check when deploy/ diverges from v3-ai ([#6160](https://github.com/uzh-bf/klicker-uzh/issues/6160)) ([50a1549](https://github.com/uzh-bf/klicker-uzh/commit/50a1549d2c7b0aa1bf4fd00270a503c462bca0a2))
* **dpo:** term-start disclaimer and consent acceptance layer ([#5970](https://github.com/uzh-bf/klicker-uzh/issues/5970)) ([d3ab5f1](https://github.com/uzh-bf/klicker-uzh/commit/d3ab5f1c0460b7a340127fd201e77cd5b034f88c))


### Bug Fixes

* **auth:** enforce stable login audience across the OAuth lifecycle ([#6071](https://github.com/uzh-bf/klicker-uzh/issues/6071)) ([e1d8e18](https://github.com/uzh-bf/klicker-uzh/commit/e1d8e185e868e64cde1d2a2d8479cc92af39ecdc))
* **chat:** show cited pages instead of the retrieval span on source rows ([#6175](https://github.com/uzh-bf/klicker-uzh/issues/6175)) ([5f654bb](https://github.com/uzh-bf/klicker-uzh/commit/5f654bbc117999827e1b70771169756ced54031e))
* **ci:** follow the registry blob redirect when reading image revisions ([#6214](https://github.com/uzh-bf/klicker-uzh/issues/6214)) ([a225835](https://github.com/uzh-bf/klicker-uzh/commit/a2258352dd3af4524a0f4c8f7054799f7dce9c60))
* **ci:** forward public build configuration to the staging image builds ([#6169](https://github.com/uzh-bf/klicker-uzh/issues/6169)) ([de86095](https://github.com/uzh-bf/klicker-uzh/commit/de860955c96c7ab2432063bd4ee7b64022742a3a))
* **ci:** make the staging image reuse guard executable ([#6193](https://github.com/uzh-bf/klicker-uzh/issues/6193)) ([2abdbb9](https://github.com/uzh-bf/klicker-uzh/commit/2abdbb90e8ac0217926a340cc498aa3b7d572845))
* **ci:** match a required CI job by its reusable-workflow name ([#6200](https://github.com/uzh-bf/klicker-uzh/issues/6200)) ([11e48f2](https://github.com/uzh-bf/klicker-uzh/commit/11e48f2aeb2f7d44dbe3ce403f42bfc98891d1b6))
* **ci:** pin the @babel/core spec to the overridden release ([#6158](https://github.com/uzh-bf/klicker-uzh/issues/6158)) ([545a6ef](https://github.com/uzh-bf/klicker-uzh/commit/545a6ef746c2d6585e7e06424c0bd03ec96da096))
* **deploy:** keep FASTMCP_STATELESS on the v3-ai MCP configmaps ([#6159](https://github.com/uzh-bf/klicker-uzh/issues/6159)) ([cf846da](https://github.com/uzh-bf/klicker-uzh/commit/cf846daeb7645d71cea3de7a07897f7113275fb6))
* **deploy:** render production topology spread constraints ([#5694](https://github.com/uzh-bf/klicker-uzh/issues/5694)) ([3e3251c](https://github.com/uzh-bf/klicker-uzh/commit/3e3251cf10ec50579c10ac2ef15b2628bec82314))
* **deploy:** render production topology spread constraints ([#6180](https://github.com/uzh-bf/klicker-uzh/issues/6180)) ([cd9fbe9](https://github.com/uzh-bf/klicker-uzh/commit/cd9fbe9998dec63192438d7e29335d393fe7d6e8))
* **deps:** repair the lockfile resolution for the merged auth vitest devDependency ([0ad7030](https://github.com/uzh-bf/klicker-uzh/commit/0ad7030e90fa8e590f4cc1122cb87b58a4871f45)), closes [#6168](https://github.com/uzh-bf/klicker-uzh/issues/6168)
* **devcontainer:** fail startup fast when a managed process dies early ([#6170](https://github.com/uzh-bf/klicker-uzh/issues/6170)) ([ff94697](https://github.com/uzh-bf/klicker-uzh/commit/ff94697eb870aa6dfb6f65cd9913e508188de063))
* **devcontainer:** publish postgres on an ephemeral loopback port ([#6176](https://github.com/uzh-bf/klicker-uzh/issues/6176)) ([e63cd39](https://github.com/uzh-bf/klicker-uzh/commit/e63cd390e13ac56ff1ef498b6f923724e075fe69))
* **generation:** preserve graph language and scope focus to questions ([4135519](https://github.com/uzh-bf/klicker-uzh/commit/4135519322dc1c617a54c5ec5e5bb84d2ca01e70))
* **graphql:** match the checked-in SDL to the generator output ([ced55b2](https://github.com/uzh-bf/klicker-uzh/commit/ced55b2e9f3d605bc42724c9cd04e8270723465c))
* **kb:** authenticate source inventory with fresh scope tokens ([#6198](https://github.com/uzh-bf/klicker-uzh/issues/6198)) ([938c0f4](https://github.com/uzh-bf/klicker-uzh/commit/938c0f4dad0ac4473c8883d169f27245522a836d))
* **knowledge-graph:** stop sharing rollup output with incremental compiler state ([#6210](https://github.com/uzh-bf/klicker-uzh/issues/6210)) ([327529b](https://github.com/uzh-bf/klicker-uzh/commit/327529bc260e4f539da0241e4cb890bcfd10e934))
* **lti:** register the OLAT platform of the STG Finance I element ([#6162](https://github.com/uzh-bf/klicker-uzh/issues/6162)) ([a97002f](https://github.com/uzh-bf/klicker-uzh/commit/a97002ffeacff1b9c2e84b47fe24bfe1d86623c0))
* **playwright:** de-duplicate the fixture flag blocks ([f04f5d2](https://github.com/uzh-bf/klicker-uzh/commit/f04f5d20c2cf278a4effdfd49d0020def3289444))
* **playwright:** register the knowledge-graph flags in the test payloads ([855a3f8](https://github.com/uzh-bf/klicker-uzh/commit/855a3f814e10eaced6d634cc3771281073bcb82c))
* **util:** export the participant data-use subpath the pwa imports ([9a400e3](https://github.com/uzh-bf/klicker-uzh/commit/9a400e39acc1403421bccbb6d177552ce6ed518a))
* **util:** export the participant data-use subpath the pwa imports ([#6208](https://github.com/uzh-bf/klicker-uzh/issues/6208)) ([4be34ed](https://github.com/uzh-bf/klicker-uzh/commit/4be34ed26d91aead4291e04f2b5de0778ad23591))


### Build and CI

* auto-cancel superseded dependency review runs ([#6196](https://github.com/uzh-bf/klicker-uzh/issues/6196)) ([91db0e9](https://github.com/uzh-bf/klicker-uzh/commit/91db0e9661bcf528d9dadfefc6ce4d57b612f3a4))
* **sync:** maintain draft forward integration PRs ([#6183](https://github.com/uzh-bf/klicker-uzh/issues/6183)) ([fa8ce96](https://github.com/uzh-bf/klicker-uzh/commit/fa8ce963499a69b3b74c85076d3d216bbca64ffd))


### Other

* **devcontainer:** prove managed-process liveness across the grace interval ([#6177](https://github.com/uzh-bf/klicker-uzh/issues/6177)) ([b9e2a56](https://github.com/uzh-bf/klicker-uzh/commit/b9e2a561f181521ab7f73a1cfa237383d5723d26))
* **docs:** normalize the auth model markdown after the merge ([3840d03](https://github.com/uzh-bf/klicker-uzh/commit/3840d03b61bc12424f8e9dd797509a5c8abc9ea4))
* **graphql:** cover the learning analytics release switch ([662314c](https://github.com/uzh-bf/klicker-uzh/commit/662314c5bfadd3132d97754944a9c47edbe84d61))
* **playwright:** align analytics access cases with the closed release gate ([#6213](https://github.com/uzh-bf/klicker-uzh/issues/6213)) ([680bc22](https://github.com/uzh-bf/klicker-uzh/commit/680bc224bcd6d9d2b3855ea397fcd7b49ea8eca0))


### Enhancements

* **ci:** stop paying for work whose inputs did not change ([#6173](https://github.com/uzh-bf/klicker-uzh/issues/6173)) ([bb24e13](https://github.com/uzh-bf/klicker-uzh/commit/bb24e130374b790f83081a21e50dd87b57e10a07))
* **element-generation:** narrow a question batch to a lecturer focus topic ([#5966](https://github.com/uzh-bf/klicker-uzh/issues/5966)) ([97a57c8](https://github.com/uzh-bf/klicker-uzh/commit/97a57c8018ca4d714669032963b67e497e2f2d2e))
* **hatchet:** bound a stuck KB ingestion operation ([#6184](https://github.com/uzh-bf/klicker-uzh/issues/6184)) ([dda8029](https://github.com/uzh-bf/klicker-uzh/commit/dda80290417ed693a6c7fd915adf5fd29f9386ba))
* **kg:** follow graph language and move KB admissions to GrowthBook flags ([#6178](https://github.com/uzh-bf/klicker-uzh/issues/6178)) ([faf4fbe](https://github.com/uzh-bf/klicker-uzh/commit/faf4fbea3b9ea03552f9bd224a1361196d3a24b9))
* **kg:** gate new knowledge-base work on GrowthBook admissions ([1b0401d](https://github.com/uzh-bf/klicker-uzh/commit/1b0401d0f375cf2a78a6b68e66afcf3e610fdb3f))
* **prisma-data:** add guarded chatbot knowledge-base provisioning ([#6187](https://github.com/uzh-bf/klicker-uzh/issues/6187)) ([d831b2b](https://github.com/uzh-bf/klicker-uzh/commit/d831b2bc862c5529d6aa8db6700ede27b8f62fea))


### Documentation

* **project:** add GrowthBook toggle migration roadmap ([d6b8357](https://github.com/uzh-bf/klicker-uzh/commit/d6b8357b00350915ca0618bfc4d373a04e384771))
* **project:** add KG simplification execution plan ([184f51a](https://github.com/uzh-bf/klicker-uzh/commit/184f51acd32d0ceb376df49064e2e21d3c0261ed))
* **project:** close the resolved doc-query canary key checkbox ([#6174](https://github.com/uzh-bf/klicker-uzh/issues/6174)) ([02aaaa8](https://github.com/uzh-bf/klicker-uzh/commit/02aaaa87b14c2d27db8ceb9a8e617ec5a5875fef))
* **project:** record KG consumer delivery and remaining gates ([75d9e33](https://github.com/uzh-bf/klicker-uzh/commit/75d9e339b573cde4f9f732f598bb77b8c748ea72))
* **project:** sequence the DPO release through STG, then PRD ([#6205](https://github.com/uzh-bf/klicker-uzh/issues/6205)) ([812e410](https://github.com/uzh-bf/klicker-uzh/commit/812e4105b9f1d4b6e7b8233ec4c7594026e6b2cc))
* **skills:** make the inventory verification concrete in the video lane ([#6047](https://github.com/uzh-bf/klicker-uzh/issues/6047)) ([0e2c0e8](https://github.com/uzh-bf/klicker-uzh/commit/0e2c0e8b76a91a50e6ba912f5263375f2642135c))

## [3.4.0-alpha.80](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.79...v3.4.0-alpha.80) (2026-09-19)


### Features

* **ci:** narrow draft Playwright plans to the change-based selection ([#6131](https://github.com/uzh-bf/klicker-uzh/issues/6131)) ([b15ac74](https://github.com/uzh-bf/klicker-uzh/commit/b15ac7434e9a427ff00d3b2868ef4821fd0d1bb7))
* **kb:** label indexed source origin in KB detail ([#6149](https://github.com/uzh-bf/klicker-uzh/issues/6149)) ([6a6ab04](https://github.com/uzh-bf/klicker-uzh/commit/6a6ab04ba8e596234ae3f10c81368b1e6be0f660))
* **scientific-visuals:** render chemistry notation across Markdown, Chat, and Docs ([#5870](https://github.com/uzh-bf/klicker-uzh/issues/5870)) ([a9aa837](https://github.com/uzh-bf/klicker-uzh/commit/a9aa8379c0529b5ef71740108567f6c8e6759f6a))


### Bug Fixes

* **chat:** show cited page ranges on source cards ([#6126](https://github.com/uzh-bf/klicker-uzh/issues/6126)) ([b260af3](https://github.com/uzh-bf/klicker-uzh/commit/b260af379a9203763ea365b8a91873d38d7ede8e))
* **ci:** complete the vitest 3.2.4 spec pin ([#6151](https://github.com/uzh-bf/klicker-uzh/issues/6151)) ([b2d1b63](https://github.com/uzh-bf/klicker-uzh/commit/b2d1b63b6567d04c47ce6b4a878941e96089ce2c))
* **ci:** gate metadata-only suite skips on a prior validated success ([#6108](https://github.com/uzh-bf/klicker-uzh/issues/6108)) ([9717193](https://github.com/uzh-bf/klicker-uzh/commit/971719359445e626865f60505a468c529a80accf))
* **ci:** let Playwright shards reuse the seeded pnpm store ([#6104](https://github.com/uzh-bf/klicker-uzh/issues/6104)) ([07aa286](https://github.com/uzh-bf/klicker-uzh/commit/07aa28676320d7f55d177dc86bf43cd8b366f75c))
* **ci:** pin vitest specs to the overridden 3.2.4 release ([#6137](https://github.com/uzh-bf/klicker-uzh/issues/6137)) ([fcbc047](https://github.com/uzh-bf/klicker-uzh/commit/fcbc047eea33c30173388910fd8a6e8db219d38e))
* **ci:** reap redundant queued runs and abandoned pull-request runs ([#6132](https://github.com/uzh-bf/klicker-uzh/issues/6132)) ([c504f78](https://github.com/uzh-bf/klicker-uzh/commit/c504f78776f44437c02d866464c0619770590729))
* **ci:** record staging image digests only on publish events ([#6155](https://github.com/uzh-bf/klicker-uzh/issues/6155)) ([03cfbd6](https://github.com/uzh-bf/klicker-uzh/commit/03cfbd6f21602bf2bc7e7df1dd8d324b6d789c2c))
* **ci:** retry the Playwright pnpm install with bounded backoff ([#6103](https://github.com/uzh-bf/klicker-uzh/issues/6103)) ([904d72f](https://github.com/uzh-bf/klicker-uzh/commit/904d72fd9d5a91e692b59e517c874ce44267a85b))
* **ci:** reuse the codebase check for metadata-only edits ([#6136](https://github.com/uzh-bf/klicker-uzh/issues/6136)) ([71f09ee](https://github.com/uzh-bf/klicker-uzh/commit/71f09eef0dbf522b73a5e8d85e0a8d50d06ec31e))
* **course-duplication:** keep activity owner as admin on copied activities ([#6111](https://github.com/uzh-bf/klicker-uzh/issues/6111)) ([58d0d67](https://github.com/uzh-bf/klicker-uzh/commit/58d0d67b6962707e612ed1a784d9795670ecdf10))
* **generation:** bind the offered language to the knowledge-base policy ([#6143](https://github.com/uzh-bf/klicker-uzh/issues/6143)) ([8e5a929](https://github.com/uzh-bf/klicker-uzh/commit/8e5a92935fef6f9b64bf9c7616faa9f7545b9d3f))


### Documentation

* **agents:** correct the integration mechanics for direct pushes ([#6150](https://github.com/uzh-bf/klicker-uzh/issues/6150)) ([c425a95](https://github.com/uzh-bf/klicker-uzh/commit/c425a955a0846b2b1ec97ca69972b6e262ff9025))
* **agents:** record the integration sync routing convention ([#6145](https://github.com/uzh-bf/klicker-uzh/issues/6145)) ([a18d831](https://github.com/uzh-bf/klicker-uzh/commit/a18d831948165b7c905bcb3383990bd2015d7f72))
* **ci:** record the 2026-09-16 portfolio review in the CI efficiency roadmap ([#6102](https://github.com/uzh-bf/klicker-uzh/issues/6102)) ([987dfc8](https://github.com/uzh-bf/klicker-uzh/commit/987dfc8c2ec566af21f6cfa762f65a811e3f16aa))
* **project:** close out the S7 video import lane ([#6127](https://github.com/uzh-bf/klicker-uzh/issues/6127)) ([71b8328](https://github.com/uzh-bf/klicker-uzh/commit/71b83286a83d9e7f8d13435794a2ba29344adcfa))
* **project:** record the chemistry notation chatbot e2e acceptance ([#6148](https://github.com/uzh-bf/klicker-uzh/issues/6148)) ([f6004b6](https://github.com/uzh-bf/klicker-uzh/commit/f6004b619d92817faf1ee5307942d726d6061d87))
* **project:** record the S7 merge heads and the two deploy gaps ([#6109](https://github.com/uzh-bf/klicker-uzh/issues/6109)) ([819df9b](https://github.com/uzh-bf/klicker-uzh/commit/819df9bc747b330703c48d33847b8f6920d355a9))
* **project:** record the scientific visuals promotion to v3-ai ([cdf50fe](https://github.com/uzh-bf/klicker-uzh/commit/cdf50fe3e18e922a71805e1c16bc204d2d3cba5a))


### Refactors

* **ci:** consolidate the staging image workflows into one target matrix ([#6141](https://github.com/uzh-bf/klicker-uzh/issues/6141)) ([0de1f3d](https://github.com/uzh-bf/klicker-uzh/commit/0de1f3de1b308857483836c650375bdb19ce5f41))


### Enhancements

* **chat:** compact embedded chat layout with close and credit controls ([#6133](https://github.com/uzh-bf/klicker-uzh/issues/6133)) ([a84f8c9](https://github.com/uzh-bf/klicker-uzh/commit/a84f8c9384aa9e2e9f8d6af30c00a41878103cb9))
* **chat:** teach chemistry and biology notation in the output contract ([#6140](https://github.com/uzh-bf/klicker-uzh/issues/6140)) ([d82cb53](https://github.com/uzh-bf/klicker-uzh/commit/d82cb53890c553deaf2c655309e08eaf95420096))
* **element-generation:** surface question-generation failure reasons and partial delivery ([#6152](https://github.com/uzh-bf/klicker-uzh/issues/6152)) ([fde799a](https://github.com/uzh-bf/klicker-uzh/commit/fde799a07884e2dd05a234c974f52cb4eb858168))
* **knowledge-graph:** focus a graph build on a lecturer topic ([#5957](https://github.com/uzh-bf/klicker-uzh/issues/5957)) ([43fb164](https://github.com/uzh-bf/klicker-uzh/commit/43fb164cffbfe27f8edb80c9da775dbc26274434))
* **knowledge-graph:** freeze versioned generation domains ([#5904](https://github.com/uzh-bf/klicker-uzh/issues/5904)) ([61c925a](https://github.com/uzh-bf/klicker-uzh/commit/61c925a79e745290a5911e3a8562ee5f10224674))
* **knowledge-graph:** let lecturers choose the generation language ([#6032](https://github.com/uzh-bf/klicker-uzh/issues/6032)) ([e752c70](https://github.com/uzh-bf/klicker-uzh/commit/e752c70db39e0120fd2f47d8e7d3e98180e373af))
* **knowledge-graph:** select generation domains in the UI ([#5906](https://github.com/uzh-bf/klicker-uzh/issues/5906)) ([571e7f8](https://github.com/uzh-bf/klicker-uzh/commit/571e7f8d6d7d047ac1d747073b01388363f3ced1))

## [3.4.0-alpha.79](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.78...v3.4.0-alpha.79) (2026-09-17)


### Features

* **question-generation:** gate blueprint objective source and surface slot evidence ([518ccc6](https://github.com/uzh-bf/klicker-uzh/commit/518ccc608d93ca2ebd76a1ce1c1647b4aaa261eb))
* **question-generation:** mark synthesized objectives neutral ([1e8e480](https://github.com/uzh-bf/klicker-uzh/commit/1e8e48020a69eaa48fc07ff4a0d0ec25e3ef7ec8))
* **question-generation:** surface per-slot evidence and concentration in design review ([4c654b7](https://github.com/uzh-bf/klicker-uzh/commit/4c654b7313c3bb872a775f115440a01112c0e664))


### Bug Fixes

* **kg:** scope the KB content digest to course content ([770e130](https://github.com/uzh-bf/klicker-uzh/commit/770e1304134d2ed6005c8150d8505a0ed72eccc9))
* **question-generation:** default the design slot evidence on legacy summaries ([4ccf4bc](https://github.com/uzh-bf/klicker-uzh/commit/4ccf4bcba784a3d0d49478c8b333df36f16b875e))
* **question-generation:** repair the fixtures the branch changes invalidated ([fe7d032](https://github.com/uzh-bf/klicker-uzh/commit/fe7d032ecc00ef8f09fb33e560597486bb4abf08))
* **question-generation:** type the review-gate objective view model ([b25334e](https://github.com/uzh-bf/klicker-uzh/commit/b25334e0182eaf59fe51d3ad851b4728a7ff73cb))


### Refactors

* **question-generation:** type the objective-source marker ([d089967](https://github.com/uzh-bf/klicker-uzh/commit/d089967628e9278a9bd1193a858c21a253b1519c))


### Documentation

* **project:** add neutral objective and evidence contract implementation plan ([c4d8f98](https://github.com/uzh-bf/klicker-uzh/commit/c4d8f98619db10962482f611b16f6bf338d02351))
* **project:** record K1 neutral-objective marking as complete ([80eeed6](https://github.com/uzh-bf/klicker-uzh/commit/80eeed64c1ca45063fdcb4139d26b159f3f465d6))
* **project:** record K4 verification baseline and corrections ([9237932](https://github.com/uzh-bf/klicker-uzh/commit/923793235cd3684d458ddaeedab0ca62c6c13012))
* **project:** record the exact-head review fix and its verification ([049e64a](https://github.com/uzh-bf/klicker-uzh/commit/049e64a0042d1bf542fdbe44e34b56699f233978))
* **project:** record the final-review capability blocker and main-session pass ([6dd3ffd](https://github.com/uzh-bf/klicker-uzh/commit/6dd3ffdf03fdfb6263dea66c6e8d5eadcbd777fb))
* **project:** record the K4 slice-review outcome and deploy-safety fix ([616acc5](https://github.com/uzh-bf/klicker-uzh/commit/616acc59ff00db2ceb2b41fb2fa9b75ba307fc2d))


### Enhancements

* **kg:** anchor per-slot evidence and scope the content digest to course content ([#6088](https://github.com/uzh-bf/klicker-uzh/issues/6088)) ([fee7379](https://github.com/uzh-bf/klicker-uzh/commit/fee7379c95d9a93cd0f6ad737854e2cee9b82628))
* **kg:** enable blueprint objective-source emission ([#6120](https://github.com/uzh-bf/klicker-uzh/issues/6120)) ([3741bf3](https://github.com/uzh-bf/klicker-uzh/commit/3741bf3aa10291ba49041eb19f2c503f9cc96b3a))

## [3.4.0-alpha.78](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.77...v3.4.0-alpha.78) (2026-09-17)


### Features

* **chat:** continue an askUZH answer in the course chatbot ([#6037](https://github.com/uzh-bf/klicker-uzh/issues/6037)) ([9865bac](https://github.com/uzh-bf/klicker-uzh/commit/9865bacc7005f7971ab0cb80cc49c91fe02bb15c))


### Bug Fixes

* **chat:** hide chatbot name in embedded welcome ([#6044](https://github.com/uzh-bf/klicker-uzh/issues/6044)) ([fda63f9](https://github.com/uzh-bf/klicker-uzh/commit/fda63f97e4d6f8af776863ddaf0c47c79d957f2f))
* **chat:** preserve custom chat mode casing in preview ([#6025](https://github.com/uzh-bf/klicker-uzh/issues/6025)) ([764ae2e](https://github.com/uzh-bf/klicker-uzh/commit/764ae2effcd1ee1bb1c13350c83a4d9131511b1d))
* **chat:** render labelled page citations and retrieved page ranges ([#6045](https://github.com/uzh-bf/klicker-uzh/issues/6045)) ([28113d6](https://github.com/uzh-bf/klicker-uzh/commit/28113d6c2d4a237684d72ac5efbc3eaa54e4d692))
* **chat:** track streamed answers instead of animating behind them ([#6087](https://github.com/uzh-bf/klicker-uzh/issues/6087)) ([901ce57](https://github.com/uzh-bf/klicker-uzh/commit/901ce575711c3d791156b27b788fce3db846e148))
* **ci:** await the sonar quality gate on pull requests only ([#6089](https://github.com/uzh-bf/klicker-uzh/issues/6089)) ([677598c](https://github.com/uzh-bf/klicker-uzh/commit/677598c7f7c8a9a2a9f9928cb76fc75680c97dff))
* **ci:** clear fixable high/critical advisories from the scanned images ([#6041](https://github.com/uzh-bf/klicker-uzh/issues/6041)) ([cfa279a](https://github.com/uzh-bf/klicker-uzh/commit/cfa279ab22a95f99d85dfec8e74b6c07d9c9605f))
* **ci:** correct the SonarCloud new-code branch-type diagnosis ([#6070](https://github.com/uzh-bf/klicker-uzh/issues/6070)) ([cf4b46e](https://github.com/uzh-bf/klicker-uzh/commit/cf4b46ebd495fa591cec0a286dac5b07142176ad))
* **ci:** scan the arm64 staging image on its own platform ([#6024](https://github.com/uzh-bf/klicker-uzh/issues/6024)) ([7699afd](https://github.com/uzh-bf/klicker-uzh/commit/7699afd64e220429719ee065f4daff80a1199d05))
* **ci:** stop fixture git maintenance from racing the build-status test ([#6091](https://github.com/uzh-bf/klicker-uzh/issues/6091)) ([a3c3a1e](https://github.com/uzh-bf/klicker-uzh/commit/a3c3a1e8029e3158f59eabdf33ad48d61986db38))
* **ci:** stop the draft review from self-updating OpenCodeReview ([#5985](https://github.com/uzh-bf/klicker-uzh/issues/5985)) ([0c2a7a6](https://github.com/uzh-bf/klicker-uzh/commit/0c2a7a6a33896df79f8f5c33b6ca9dd65306ec7a))
* **deploy:** roll backend-graphql when its Secret changes ([#6068](https://github.com/uzh-bf/klicker-uzh/issues/6068)) ([7102b5c](https://github.com/uzh-bf/klicker-uzh/commit/7102b5c062ba999a6bfc75ed6d09fd7e4b2edbd7))
* **deps:** align the lockfile vitest specifier with the vitest override ([8f2d3e6](https://github.com/uzh-bf/klicker-uzh/commit/8f2d3e63612e9ad7bce8625f37fbf1037f3f62cb))
* **deps:** consolidate @babel/core 7.28.x so the translation context is uniform ([f980d66](https://github.com/uzh-bf/klicker-uzh/commit/f980d666a3a4e53ae72986f0649c7a115a78b88c))
* **deps:** lift brace-expansion, ip-address, lodash, tmp to scanned fixes ([d31c3c7](https://github.com/uzh-bf/klicker-uzh/commit/d31c3c7e8b4d33cde3f98981a4a0ca67ef613105))
* **deps:** lift brace-expansion, ip-address, lodash, tmp to scanned fixes ([#6067](https://github.com/uzh-bf/klicker-uzh/issues/6067)) ([cfb5778](https://github.com/uzh-bf/klicker-uzh/commit/cfb577821fa0730a89a184c77a6e522cd1efdf04))
* **kb:** identify public URL source fetches with a user-agent ([#6035](https://github.com/uzh-bf/klicker-uzh/issues/6035)) ([21f4286](https://github.com/uzh-bf/klicker-uzh/commit/21f42868df61629fd12c6c0576ad9af6be08aebc))
* **local-kb:** reconcile inconsistent provider before resume start ([#6060](https://github.com/uzh-bf/klicker-uzh/issues/6060)) ([c4a4727](https://github.com/uzh-bf/klicker-uzh/commit/c4a47273e77cfd874d734f42d44d76cf6b0cf41f))
* **local-kb:** surface bounded launcher diagnostics and idempotent stop ([#5991](https://github.com/uzh-bf/klicker-uzh/issues/5991)) ([bd9936b](https://github.com/uzh-bf/klicker-uzh/commit/bd9936b503d6cdde6757c237846913f9d2eaabe5))
* **local-kb:** surface provider failure codes across all facades ([#6053](https://github.com/uzh-bf/klicker-uzh/issues/6053)) ([f53d384](https://github.com/uzh-bf/klicker-uzh/commit/f53d3849139ef434f757c49dec4341369195d9de))
* **playwright:** wait for client hydration before student login ([#6083](https://github.com/uzh-bf/klicker-uzh/issues/6083)) ([04647c3](https://github.com/uzh-bf/klicker-uzh/commit/04647c361f4e96e7c9f1673b37ca30f75f3a9237))
* **pwa:** keep the course chat drawer out of embedded quizzes ([#6105](https://github.com/uzh-bf/klicker-uzh/issues/6105)) ([6400e96](https://github.com/uzh-bf/klicker-uzh/commit/6400e9628ebedf0e0ce38319a043a7bdcafc752c))
* **seed:** derive test participant-group codes deterministically ([#6085](https://github.com/uzh-bf/klicker-uzh/issues/6085)) ([02ca6dd](https://github.com/uzh-bf/klicker-uzh/commit/02ca6dd2413a4703f3621a816e73762f78fbd4d7))


### Build and CI

* **dependabot:** group update waves to stop the hosted validation fan-out ([#6023](https://github.com/uzh-bf/klicker-uzh/issues/6023)) ([08a58cc](https://github.com/uzh-bf/klicker-uzh/commit/08a58cc6e4a7501561dda4a93765d65060c56f71))
* **sonar:** implement analysis, coverage, and supply-chain security ([#5924](https://github.com/uzh-bf/klicker-uzh/issues/5924)) ([51b0ed1](https://github.com/uzh-bf/klicker-uzh/commit/51b0ed152c8a0da4c31a50557e57fa86161126a0))
* **sonar:** name the new-code boundary in branch analysis ([#6057](https://github.com/uzh-bf/klicker-uzh/issues/6057)) ([60a6ab9](https://github.com/uzh-bf/klicker-uzh/commit/60a6ab9a7e8ff86b73c1c7dce98787280b1f18a6))


### Enhancements

* **ci:** keep Playwright build cache compatible across telemetry-only edits ([#5987](https://github.com/uzh-bf/klicker-uzh/issues/5987)) ([84d93b2](https://github.com/uzh-bf/klicker-uzh/commit/84d93b2c6e6d993cb8c62bcea76887cd09185eed))
* **deploy:** enable element generation for PRD ([#5974](https://github.com/uzh-bf/klicker-uzh/issues/5974)) ([a04838b](https://github.com/uzh-bf/klicker-uzh/commit/a04838b94652884532ce9f0f8dd3d575a8520cb1))
* review generated question titles and tag suggestions ([#5920](https://github.com/uzh-bf/klicker-uzh/issues/5920)) ([6c5edb5](https://github.com/uzh-bf/klicker-uzh/commit/6c5edb5e980d38dd49f30838bc11c2fedd7f946d))


### Documentation

* **agents:** record the v3 -> v3-ai -> v3-audit promotion chain ([#6058](https://github.com/uzh-bf/klicker-uzh/issues/6058)) ([494faa2](https://github.com/uzh-bf/klicker-uzh/commit/494faa2e11eb8c9d22de3fb613dca58bfbd2d33d))
* **ci:** describe the applied v3 long-lived branch type ([#6099](https://github.com/uzh-bf/klicker-uzh/issues/6099)) ([8cf526e](https://github.com/uzh-bf/klicker-uzh/commit/8cf526e6ce66501b12c9260608cd95847c49594d))
* **project:** plan course chatbot video import lane ([#6026](https://github.com/uzh-bf/klicker-uzh/issues/6026)) ([c4adc40](https://github.com/uzh-bf/klicker-uzh/commit/c4adc402410f561d3e6f59c18d348aae08232197))
* **skills:** add course chatbot provisioning skill ([#5998](https://github.com/uzh-bf/klicker-uzh/issues/5998)) ([3d8cc2b](https://github.com/uzh-bf/klicker-uzh/commit/3d8cc2b5f4e5674c011c42b457620cfc671b81e3))
* **skills:** align course chatbot provisioning skill with deployed flows and video lane ([#6022](https://github.com/uzh-bf/klicker-uzh/issues/6022)) ([17e0913](https://github.com/uzh-bf/klicker-uzh/commit/17e0913e048050e449a79af188a8d630e1d4eeba))
* **skills:** document the one-command lecture video import ([#6034](https://github.com/uzh-bf/klicker-uzh/issues/6034)) ([9a08f48](https://github.com/uzh-bf/klicker-uzh/commit/9a08f48910d9f7066c6edce81d49e884c6d81632))

## [3.4.0-alpha.76](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.75-ai.1...v3.4.0-alpha.76) (2026-09-14)


### ⚠ BREAKING CHANGES

* **kb:** remove schema-backed imported source inventory

### Features

* **chat:** add native graph-assisted retrieval and lecturer controls ([#5912](https://github.com/uzh-bf/klicker-uzh/issues/5912)) ([9dc528f](https://github.com/uzh-bf/klicker-uzh/commit/9dc528f5159ba2d34e75c082df908b510a4d2aa0))
* **kb:** display imported sources alongside managed uploads ([1a62606](https://github.com/uzh-bf/klicker-uzh/commit/1a62606023282052cf520ee6fb0037b7f7b1316f))
* **kb:** expose imported source inventory ([eb75342](https://github.com/uzh-bf/klicker-uzh/commit/eb7534257f5d169f1a510cf93e302b69914cfea7))
* **kb:** list imported sources via doc-query inventory ([287f958](https://github.com/uzh-bf/klicker-uzh/commit/287f9586f8f58910d460f7b55769c286e6c71afd))
* **kb:** register imported source metadata safely ([e17d8cd](https://github.com/uzh-bf/klicker-uzh/commit/e17d8cd5735c8ad76bab1c0a731e83387fc8a374))
* **local-kb:** add opt-in runtime AI upstream ([#5934](https://github.com/uzh-bf/klicker-uzh/issues/5934)) ([8207c96](https://github.com/uzh-bf/klicker-uzh/commit/8207c964016b3f1c735c678e6563bfe96d604f5d))


### Bug Fixes

* **chat:** accept singleton plural knowledge-base scopes ([#5914](https://github.com/uzh-bf/klicker-uzh/issues/5914)) ([7d37847](https://github.com/uzh-bf/klicker-uzh/commit/7d378475c027b820aa46ccae5781836b3bbfa8a5))
* **chat:** derive telemetry release from deployed image tag ([#5884](https://github.com/uzh-bf/klicker-uzh/issues/5884)) ([5d358a6](https://github.com/uzh-bf/klicker-uzh/commit/5d358a62c3e40a2da9a491a03134abcbf2adedd7))
* **chat:** display labeled pages and navigate physical PDF pages ([#5911](https://github.com/uzh-bf/klicker-uzh/issues/5911)) ([bebe30b](https://github.com/uzh-bf/klicker-uzh/commit/bebe30b5f906a8d8efb83583755a7645462810b7))
* **chat:** identify Langfuse spans with an explicit OTel service name ([#5873](https://github.com/uzh-bf/klicker-uzh/issues/5873)) ([039e7e1](https://github.com/uzh-bf/klicker-uzh/commit/039e7e17535e28ef4eb487737d8743a2566e3116))
* **chat:** isolate the local MCP fixture from the KB reader contract ([#5941](https://github.com/uzh-bf/klicker-uzh/issues/5941)) ([39b9cb4](https://github.com/uzh-bf/klicker-uzh/commit/39b9cb453daa9835bdaf72a6d08ae0532514fc6d))
* **chat:** keep graph deep link reachable in embedded mode ([#5980](https://github.com/uzh-bf/klicker-uzh/issues/5980)) ([da9fd92](https://github.com/uzh-bf/klicker-uzh/commit/da9fd9281fbcba63c2929c55de969e8f52a69f52))
* **chat:** prevent duplicate model-written source lists ([#5864](https://github.com/uzh-bf/klicker-uzh/issues/5864)) ([5a00502](https://github.com/uzh-bf/klicker-uzh/commit/5a005021aab34c631dd166514fe63450d9bfe67d))
* **chat:** provide canonical citation indices to the model ([#5908](https://github.com/uzh-bf/klicker-uzh/issues/5908)) ([9d25824](https://github.com/uzh-bf/klicker-uzh/commit/9d258244535f855b96d9548262f57ac639f83124))
* **chat:** register Langfuse telemetry before chat turns ([#5871](https://github.com/uzh-bf/klicker-uzh/issues/5871)) ([0f04342](https://github.com/uzh-bf/klicker-uzh/commit/0f04342182fb51c7fc8102042ebfe59ef2d2d561))
* **chat:** use consistent 14px text in embedded chat ([#5960](https://github.com/uzh-bf/klicker-uzh/issues/5960)) ([55a840c](https://github.com/uzh-bf/klicker-uzh/commit/55a840caa267a414f8a0faa902f7a1c9b59d5a30))
* **ci:** align MCP publisher event triggers ([ff49769](https://github.com/uzh-bf/klicker-uzh/commit/ff49769a6f606d78380488a5c550212da4fa4910))
* **ci:** apply the staging image cache policy to the MCP builds ([b8c1386](https://github.com/uzh-bf/klicker-uzh/commit/b8c1386d523b5a5d29005de50b7669ab838f44ef))
* **ci:** cover integration-branch MCP workflows in closed-PR sweeper ([#5967](https://github.com/uzh-bf/klicker-uzh/issues/5967)) ([69290cb](https://github.com/uzh-bf/klicker-uzh/commit/69290cb4cb3e4e4d186500b94a64fcd71c020345))
* **ci:** drop redundant ready_for_review trigger from lecturer MCP checks ([e6a753d](https://github.com/uzh-bf/klicker-uzh/commit/e6a753db055b6bb442247f4feb4e9b3c18b0d4d0))
* **ci:** enforce required tests and qualify staging candidates ([#5919](https://github.com/uzh-bf/klicker-uzh/issues/5919)) ([8c6a4c7](https://github.com/uzh-bf/klicker-uzh/commit/8c6a4c74f3bba3b73a5b5c3a185f6a1f0d3e89f5))
* **ci:** filter staging promotion triggers by source branch ([#5952](https://github.com/uzh-bf/klicker-uzh/issues/5952)) ([b8ea900](https://github.com/uzh-bf/klicker-uzh/commit/b8ea900c8e7c51660f9a92ccfa2a8de3a6e4c7e2))
* **ci:** let pull-request reuse reach its completed predecessor ([#5977](https://github.com/uzh-bf/klicker-uzh/issues/5977)) ([6bcd91e](https://github.com/uzh-bf/klicker-uzh/commit/6bcd91e4c95d975f8cab9a7ebcc3bf59485772b2))
* **ci:** reconcile image path filters with the integration dependency graph ([7cb80ae](https://github.com/uzh-bf/klicker-uzh/commit/7cb80ae14dcfee8e535341cb359e421e2fd49fb3))
* **ci:** select image builds from event merge base ([#5936](https://github.com/uzh-bf/klicker-uzh/issues/5936)) ([dfadccd](https://github.com/uzh-bf/klicker-uzh/commit/dfadccd1dbf74d890d3eb039be120f5695877d36))
* **ci:** stabilize final review execution and diagnostics ([#5850](https://github.com/uzh-bf/klicker-uzh/issues/5850)) ([bb0b173](https://github.com/uzh-bf/klicker-uzh/commit/bb0b17374a5b093b0f2f691a94049caff2e54c32))
* **ci:** start chat for chatbot authoring tests ([#5929](https://github.com/uzh-bf/klicker-uzh/issues/5929)) ([927f233](https://github.com/uzh-bf/klicker-uzh/commit/927f23366f0b80867240382c40af81994b0b7fc9))
* **ci:** stop the identity guard from rescanning merged upstream history ([#5942](https://github.com/uzh-bf/klicker-uzh/issues/5942)) ([0627194](https://github.com/uzh-bf/klicker-uzh/commit/062719406b254c0666ddc36c824b9fc406306e8f))
* **ci:** teach the trusted selector about production-lane specs ([#5953](https://github.com/uzh-bf/klicker-uzh/issues/5953)) ([621a61e](https://github.com/uzh-bf/klicker-uzh/commit/621a61e43016604f4184a71df71da358fc74c3fe))
* **deploy:** configure KB ingestion for PRD hatchet worker ([#5875](https://github.com/uzh-bf/klicker-uzh/issues/5875)) ([880987f](https://github.com/uzh-bf/klicker-uzh/commit/880987ffa122ac2d3364516fd217421929b27e76))
* **devcontainer:** add /AddResponse path to the response API URL ([#5935](https://github.com/uzh-bf/klicker-uzh/issues/5935)) ([604ca66](https://github.com/uzh-bf/klicker-uzh/commit/604ca66d1538dd8865c7de193e5c9f738bbddb77))
* **devcontainer:** refresh dev-runtime recovery pins for mcp-lecturer probes ([352f47f](https://github.com/uzh-bf/klicker-uzh/commit/352f47fd7443d93aa5720e863d6285b801cceebe))
* **dev:** run Git hooks with isolated container dependencies ([#5913](https://github.com/uzh-bf/klicker-uzh/issues/5913)) ([a4a41b6](https://github.com/uzh-bf/klicker-uzh/commit/a4a41b6ef256347f832283d41797a55cc8cfec92))
* **element-generation:** preserve generated question tags in drafts ([#5932](https://github.com/uzh-bf/klicker-uzh/issues/5932)) ([0f84121](https://github.com/uzh-bf/klicker-uzh/commit/0f841214d779d43d8a8b925730d21da39bef480e))
* **generation:** clarify review status and quality feedback ([#5938](https://github.com/uzh-bf/klicker-uzh/issues/5938)) ([4943651](https://github.com/uzh-bf/klicker-uzh/commit/4943651a5b82844c42faf8ed43f1ed8c5b146846))
* **generation:** distinguish review and completion notifications ([ecd208c](https://github.com/uzh-bf/klicker-uzh/commit/ecd208c73207dc748215643341ae12f57c00db26))
* **generation:** explain generated question attention reasons ([da0d937](https://github.com/uzh-bf/klicker-uzh/commit/da0d937bd9c2ded33ef8167b67533d496954b3fd))
* increase course deletion timeout to twenty minutes ([#5899](https://github.com/uzh-bf/klicker-uzh/issues/5899)) ([3cfc730](https://github.com/uzh-bf/klicker-uzh/commit/3cfc730a71b57486ef922d3f10c5af8dfcfb31a2))
* **kb:** build knowledge graphs only from course-content resources ([#5910](https://github.com/uzh-bf/klicker-uzh/issues/5910)) ([529bd0c](https://github.com/uzh-bf/klicker-uzh/commit/529bd0cf6416b3a9af19f3bed1c3362354fc4b2d))
* **kb:** preserve signing failure cause in doc-query scope token ([42a2229](https://github.com/uzh-bf/klicker-uzh/commit/42a2229c4caa2a92c0989e82cab0006d112b0b65))
* **kb:** preserve truncation notice and surface refetch errors in imported sources ([ea91ec6](https://github.com/uzh-bf/klicker-uzh/commit/ea91ec63ecbb949bfcd171046f3ce15d3822865c))
* **kb:** reject non-boolean inventory truncation flag ([421b2a2](https://github.com/uzh-bf/klicker-uzh/commit/421b2a2850c6044dd1e01fe409b03c0ef92779e0))
* **kb:** share transport security guard and refine imported source errors ([c18fd82](https://github.com/uzh-bf/klicker-uzh/commit/c18fd821be527d247946ea198895ef91290f94e9))
* **load-test:** align chatbot smoke checks with the participant auth contract ([#5955](https://github.com/uzh-bf/klicker-uzh/issues/5955)) ([f34f631](https://github.com/uzh-bf/klicker-uzh/commit/f34f631bc1c9ab2cfc0c551535bcc73ac620e0d0))
* **local-kb:** continue verified interrupted preparation ([#5951](https://github.com/uzh-bf/klicker-uzh/issues/5951)) ([3854bae](https://github.com/uzh-bf/klicker-uzh/commit/3854bae9f25d98d67f9e192df46129989aae0626))
* **lti:** support additional OLAT platform registrations ([#5916](https://github.com/uzh-bf/klicker-uzh/issues/5916)) ([21ef2e9](https://github.com/uzh-bf/klicker-uzh/commit/21ef2e9818b3e50e592fca3db8bdd9e22f8df524))
* **manage:** align production TypeScript import settings ([1d85533](https://github.com/uzh-bf/klicker-uzh/commit/1d85533a65ea71552cca290c9fa75908ebcac922))
* **manage:** match course title link styling to element/activity titles ([#5880](https://github.com/uzh-bf/klicker-uzh/issues/5880)) ([3514e5d](https://github.com/uzh-bf/klicker-uzh/commit/3514e5d4a8c0ade094287f912cae7a0498a6d518))
* **playwright:** restore broad-run reconciliation and steady local host runs ([#5949](https://github.com/uzh-bf/klicker-uzh/issues/5949)) ([218ca61](https://github.com/uzh-bf/klicker-uzh/commit/218ca61b8861f7d5bfdd71ffe1d3d5dddbed4f7b))
* **testing:** make graph e2e deterministic on clean CI shards ([#5959](https://github.com/uzh-bf/klicker-uzh/issues/5959)) ([4f3d294](https://github.com/uzh-bf/klicker-uzh/commit/4f3d2948796b22d2a20a75351408c5096ff9d4b9))


### Refactors

* **kb:** drop unused doc-query client timeout constant ([a80298b](https://github.com/uzh-bf/klicker-uzh/commit/a80298bd9a7ed6c19c8a91d6ea03d6885bfefce2))
* **kb:** remove schema-backed imported source inventory ([068b621](https://github.com/uzh-bf/klicker-uzh/commit/068b621798107b5a3d04080c7c2329f15304a193))


### Documentation

* **ci:** record synchronization and media qualification blockers ([b6b64f1](https://github.com/uzh-bf/klicker-uzh/commit/b6b64f15672abf7e6714d8b2914932ab5ba77bc7))
* **ci:** record the v3 merge override and active staging promotion ([#5956](https://github.com/uzh-bf/klicker-uzh/issues/5956)) ([d298a6e](https://github.com/uzh-bf/klicker-uzh/commit/d298a6e8508ec81442b1c2932b97e05921c90093))
* **ci:** record verified audit regression repairs ([874487e](https://github.com/uzh-bf/klicker-uzh/commit/874487e7699f1f915e8e295c9b0fe7b392e76d71))
* **generation:** record feedback verification and review outcomes ([9857b13](https://github.com/uzh-bf/klicker-uzh/commit/9857b1348b57714e05c6f7e2492949ad8982a16c))
* **kb:** document imported source registration and verification ([10bc8bc](https://github.com/uzh-bf/klicker-uzh/commit/10bc8bcdbc79ea4ec92e8b84f7d66a82234573fd))
* **kb:** reconcile imported source inventory plan ([6dd151c](https://github.com/uzh-bf/klicker-uzh/commit/6dd151cf64ff4d45f0bcade811d3aeda47b26416))
* **kb:** record final-review gate outcome ([709c323](https://github.com/uzh-bf/klicker-uzh/commit/709c3237937862aa162433463993a6e149bb9a93))
* **kb:** record terminal CI evidence for imported-source inventory ([9957cb0](https://github.com/uzh-bf/klicker-uzh/commit/9957cb012c0dee8b8c6e36b73e3d39d1354b06ca))
* **project:** add imported KB source inventory plan ([c4896a1](https://github.com/uzh-bf/klicker-uzh/commit/c4896a14ff9c1cacbe408df9c2b68505db9cec37))
* **project:** checkpoint imported inventory delivery blockers ([c11ba5a](https://github.com/uzh-bf/klicker-uzh/commit/c11ba5ab6b1820eddfabecf32578135f575c25b7))
* **project:** plan doc-query-backed source inventory ([de79d46](https://github.com/uzh-bf/klicker-uzh/commit/de79d464560b346dab69a5a639d3f1bae96c3a88))
* **project:** plan generation status and quality feedback ([851e543](https://github.com/uzh-bf/klicker-uzh/commit/851e5433439d6558027479fb508316ccb45b714c))
* **project:** record final review verification ([6eff114](https://github.com/uzh-bf/klicker-uzh/commit/6eff114b017442b3042f25f5475da1e8ebc3fc58))
* **project:** record imported inventory final review ([c7f9037](https://github.com/uzh-bf/klicker-uzh/commit/c7f9037db3dcec550e095cf35f8c382d8e06c977))
* **project:** record imported source inventory PR delivery ([99d56b8](https://github.com/uzh-bf/klicker-uzh/commit/99d56b8f171e0b362631fd5304e4d7a26404fb6d))


### Other

* **chat:** mock telemetry registration in account usage routes ([5cb1e44](https://github.com/uzh-bf/klicker-uzh/commit/5cb1e445df5b41496b0051850c94031dbdc956df))
* **kb:** clear imported inventory override during cleanup ([ce179a6](https://github.com/uzh-bf/klicker-uzh/commit/ce179a6f703443c705dc3cc1c8dcd647334ec6bc))
* **kb:** cover imported source empty and error states ([1bcabf1](https://github.com/uzh-bf/klicker-uzh/commit/1bcabf1ab25202d33f3fefc91b401263531dec11))
* **kb:** read pagination cursor from persisted-query GET ([747ddc4](https://github.com/uzh-bf/klicker-uzh/commit/747ddc4fc2ad639244dbbab571187fa88fcae05c))
* **kb:** scope resource table lookup by accessible name ([ab5164b](https://github.com/uzh-bf/klicker-uzh/commit/ab5164bc109ca62268f83d794dee95755e953e99))


### Build and CI

* align MCP staging workflows with the shared image cache contract ([c04e019](https://github.com/uzh-bf/klicker-uzh/commit/c04e01994f46a1f6d1549bf0fe646e828568595c))
* apply staging draft-deferral policy to mcp stg image workflows ([fdf5fdf](https://github.com/uzh-bf/klicker-uzh/commit/fdf5fdf98351a727f4154dd5b85c3eaf6296f447))
* **build:** defer staging image builds for draft pull requests ([#5962](https://github.com/uzh-bf/klicker-uzh/issues/5962)) ([2b1c660](https://github.com/uzh-bf/klicker-uzh/commit/2b1c660ffb2b6d81c526e7a3476b1ed247297bb6))
* **deps:** bump alibaba/open-code-review from 1.9.10 to 1.11.0 ([#5888](https://github.com/uzh-bf/klicker-uzh/issues/5888)) ([828d82b](https://github.com/uzh-bf/klicker-uzh/commit/828d82b1dad03a5ea3916a9c8250cfb9a00162a5))
* **identity:** tolerate published integration commits in the guard ([#5943](https://github.com/uzh-bf/klicker-uzh/issues/5943)) ([3d31c0d](https://github.com/uzh-bf/klicker-uzh/commit/3d31c0d9cb67f80c1ec09d0f954c555eed46e467))
* **ocr:** use DeepSeek V4.1 Flash for draft reviews ([#5900](https://github.com/uzh-bf/klicker-uzh/issues/5900)) ([ee6bad5](https://github.com/uzh-bf/klicker-uzh/commit/ee6bad5a65675ae0eb9dc615d56e70f86128e239))
* **playwright:** sample bounded in-job resource pressure ([#5909](https://github.com/uzh-bf/klicker-uzh/issues/5909)) ([48403f5](https://github.com/uzh-bf/klicker-uzh/commit/48403f59789dca35df106002d1b2ec4e31d70a81))
* reduce redundant validation and queue overhead ([#5866](https://github.com/uzh-bf/klicker-uzh/issues/5866)) ([d1ab122](https://github.com/uzh-bf/klicker-uzh/commit/d1ab122e811e113fba8fae7bcbc19d386044ba58))
* **runners:** harden and optimize public ARM64 pool ([#5655](https://github.com/uzh-bf/klicker-uzh/issues/5655)) ([42864be](https://github.com/uzh-bf/klicker-uzh/commit/42864be70b0a9059aaa1c81e265a153a842aac96))


### Enhancements

* add the local KB ingestion and retrieval stack ([#5887](https://github.com/uzh-bf/klicker-uzh/issues/5887)) ([307003b](https://github.com/uzh-bf/klicker-uzh/commit/307003b06637a3e91a788a8bfaa1c3971d85e4b6))
* **chat:** add edge resizing to floating chat panels ([#5950](https://github.com/uzh-bf/klicker-uzh/issues/5950)) ([bf80dee](https://github.com/uzh-bf/klicker-uzh/commit/bf80deed22eaf2e9103893a4c9d42bf0e8e1ea69))
* **chatbot:** improve cost controls ([#5771](https://github.com/uzh-bf/klicker-uzh/issues/5771)) ([e1c95f3](https://github.com/uzh-bf/klicker-uzh/commit/e1c95f3b027c21c81cd9d82596ac1312d5cba14c))
* **chatbot:** support plural knowledge-base readers ([#5879](https://github.com/uzh-bf/klicker-uzh/issues/5879)) ([1f13942](https://github.com/uzh-bf/klicker-uzh/commit/1f139428d506cb6a647a9021f9830eb65f983c13))
* **chat:** embedded eLearning contextual chat with provenance ([#5926](https://github.com/uzh-bf/klicker-uzh/issues/5926)) ([92630b2](https://github.com/uzh-bf/klicker-uzh/commit/92630b2444ed6daae8ddd427c0005d8ca9695354))
* **chat:** unify OLAT LTI chatbot access for accounts and guests ([#5892](https://github.com/uzh-bf/klicker-uzh/issues/5892)) ([41038e8](https://github.com/uzh-bf/klicker-uzh/commit/41038e8b5b5b46d8953017a697917613fa7170fc))
* **ci:** cache staging image builds on same-repo PRs ([#5971](https://github.com/uzh-bf/klicker-uzh/issues/5971)) ([136a867](https://github.com/uzh-bf/klicker-uzh/commit/136a867280865f2ba4ad930758ce5258cba514bd))
* **ci:** cancel queued checks for closed pull requests ([#5964](https://github.com/uzh-bf/klicker-uzh/issues/5964)) ([f045580](https://github.com/uzh-bf/klicker-uzh/commit/f045580e294a246df183345b9348694f1e2cdd47))
* **ci:** rebalance Playwright shards and add per-route workers ([#5921](https://github.com/uzh-bf/klicker-uzh/issues/5921)) ([b824ae2](https://github.com/uzh-bf/klicker-uzh/commit/b824ae26126bd33b44112dc27aad0ce42dbe1c4b))
* **ci:** reuse validated playwright runs across unchanged PR lifecycles ([#5948](https://github.com/uzh-bf/klicker-uzh/issues/5948)) ([1431b9a](https://github.com/uzh-bf/klicker-uzh/commit/1431b9aca3c0a253421fb93c1f71a1c15b08061e))
* **ci:** select image builds by workspace dependency closure ([#5973](https://github.com/uzh-bf/klicker-uzh/issues/5973)) ([f668d2b](https://github.com/uzh-bf/klicker-uzh/commit/f668d2b284efcab899d51a5874703424e7f49bfd))
* **ci:** skip path-filtered suites on metadata-only PR edits ([#5981](https://github.com/uzh-bf/klicker-uzh/issues/5981)) ([df13094](https://github.com/uzh-bf/klicker-uzh/commit/df1309453e00af2520ad1433f70b7756888dfadc))
* **ci:** supersede obsolete final-review envelope runs ([#5961](https://github.com/uzh-bf/klicker-uzh/issues/5961)) ([6e814d0](https://github.com/uzh-bf/klicker-uzh/commit/6e814d0e7c63e262aabf1d3674b7b2c8b5973c28))
* **ci:** tag and protect architecture-specific Playwright timings ([#5972](https://github.com/uzh-bf/klicker-uzh/issues/5972)) ([912fb6d](https://github.com/uzh-bf/klicker-uzh/commit/912fb6d394e919ed8709997e86fdca982a2af105))
* **deploy:** enable KB knowledge-graph generation for PRD ([#5891](https://github.com/uzh-bf/klicker-uzh/issues/5891)) ([2fc5952](https://github.com/uzh-bf/klicker-uzh/commit/2fc59528354d6e552ad6c34e112ee39d194226fa))
* **element-generation:** keep generated question tags ([#5927](https://github.com/uzh-bf/klicker-uzh/issues/5927)) ([b7dd78a](https://github.com/uzh-bf/klicker-uzh/commit/b7dd78ac441e00cbd09be57e35780a3a2c51dba2))
* **kb:** imported source inventory ([#5922](https://github.com/uzh-bf/klicker-uzh/issues/5922)) ([7f77756](https://github.com/uzh-bf/klicker-uzh/commit/7f777565f0fbe484b90f7f799b55ae258aa9f66c))
* **kb:** present imported sources as a table ([ddf7978](https://github.com/uzh-bf/klicker-uzh/commit/ddf7978fc3856ceb0ae7e306723735878bc00f69))
* **kb:** scoped managed KB capacity ([#5876](https://github.com/uzh-bf/klicker-uzh/issues/5876)) ([9cb4042](https://github.com/uzh-bf/klicker-uzh/commit/9cb4042334751fd80fde5b95319a6c41cdd4cdaa))
* **local-kb:** integrate provider-owned ingestion and retrieval launchers ([#5931](https://github.com/uzh-bf/klicker-uzh/issues/5931)) ([d1e1faf](https://github.com/uzh-bf/klicker-uzh/commit/d1e1fafadd62be82cb68273659c94ac913ea2e5b))
* **playwright:** fast local host runs and ready-only Playwright CI ([#5868](https://github.com/uzh-bf/klicker-uzh/issues/5868)) ([492e5f1](https://github.com/uzh-bf/klicker-uzh/commit/492e5f1e4302167557336488d4a2ee009cbb67de))

## [3.4.0-alpha.75](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.74...v3.4.0-alpha.75) (2026-09-09)


### Bug Fixes

* **chat:** distinguish cited sources from retrieved material ([#5842](https://github.com/uzh-bf/klicker-uzh/issues/5842)) ([a0472c6](https://github.com/uzh-bf/klicker-uzh/commit/a0472c6732430ddc35b3372b9292069d3e504acf))
* **chat:** show retrieved chunks with stable source citations ([#5831](https://github.com/uzh-bf/klicker-uzh/issues/5831)) ([7936b6e](https://github.com/uzh-bf/klicker-uzh/commit/7936b6e51a1158d4b6218aa384f39b5c43462edc))
* **ci:** align Devrouter planner and repository at 0.0.59 ([#5834](https://github.com/uzh-bf/klicker-uzh/issues/5834)) ([1a270f3](https://github.com/uzh-bf/klicker-uzh/commit/1a270f33053e12d56df6e4536133753edcaae636))
* **ci:** restore release manifest order and deterministic OLAT fixtures ([#5829](https://github.com/uzh-bf/klicker-uzh/issues/5829)) ([7592bc8](https://github.com/uzh-bf/klicker-uzh/commit/7592bc8e2b246c1a6f5e6883d24968ad022cb3f1))
* **i18n:** restore shared translation context in production ([#5854](https://github.com/uzh-bf/klicker-uzh/issues/5854)) ([236ecd4](https://github.com/uzh-bf/klicker-uzh/commit/236ecd4fef9c9fddb6f4e6dd252e7e2f2226ddc4))
* **playwright:** make focused activity runs repeatable ([#5835](https://github.com/uzh-bf/klicker-uzh/issues/5835)) ([cbcede7](https://github.com/uzh-bf/klicker-uzh/commit/cbcede79718e8e60ff04d3f8376ab6a3f4bb64ed))
* **tooling:** isolate host and container dependencies ([#5821](https://github.com/uzh-bf/klicker-uzh/issues/5821)) ([e3fb987](https://github.com/uzh-bf/klicker-uzh/commit/e3fb9873c98a664987cc48f0ec9bbf51c9337e8a))


### Deployment

* **prd:** roll out v3.4.0-alpha.74 ([#5830](https://github.com/uzh-bf/klicker-uzh/issues/5830)) ([7f81442](https://github.com/uzh-bf/klicker-uzh/commit/7f81442ad98138f99a88277d59ba06eada2abe9a))


### Enhancements

* **chat:** improve Langfuse tracing ([#5761](https://github.com/uzh-bf/klicker-uzh/issues/5761)) ([825a5a5](https://github.com/uzh-bf/klicker-uzh/commit/825a5a55d4b783f480ebfdea832ac5af36a47653))

## [3.4.0-alpha.74](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.73...v3.4.0-alpha.74) (2026-09-07)


### Features

* **chat:** add grounded quizzer mode ([#5656](https://github.com/uzh-bf/klicker-uzh/issues/5656)) ([6502b7e](https://github.com/uzh-bf/klicker-uzh/commit/6502b7edebe707d9c7aafb669975f65d08354cb7))
* **chatbot:** add chatbot publication request UI ([#5619](https://github.com/uzh-bf/klicker-uzh/issues/5619)) ([fa142df](https://github.com/uzh-bf/klicker-uzh/commit/fa142dfd38f322442e046b4645283e2ff92d573b))
* **chatbot:** add lecturer authoring and model policy ([#5744](https://github.com/uzh-bf/klicker-uzh/issues/5744)) ([07a30dd](https://github.com/uzh-bf/klicker-uzh/commit/07a30ddd7e2a62dd511896753d73800c528ca1da))
* **chatbot:** add lecturer authoring contract ([#5593](https://github.com/uzh-bf/klicker-uzh/issues/5593)) ([9e0f8dc](https://github.com/uzh-bf/klicker-uzh/commit/9e0f8dcb7d109627d7ee7e8de7cbb4884eaa08f9))
* **chatbot:** add lecturer draft authoring UI ([#5614](https://github.com/uzh-bf/klicker-uzh/issues/5614)) ([42fb11e](https://github.com/uzh-bf/klicker-uzh/commit/42fb11eb21078c14eee0532ce2cdde6d9c4875dc))
* **chat:** lecturer config + two-tier publication gate ([#5460](https://github.com/uzh-bf/klicker-uzh/issues/5460)) ([c8411c5](https://github.com/uzh-bf/klicker-uzh/commit/c8411c56799fd4f5bca6804a3fb48cab1b597d51))
* **devcontainer:** dependency-aware runtime profiles ([#5574](https://github.com/uzh-bf/klicker-uzh/issues/5574)) ([e36ca60](https://github.com/uzh-bf/klicker-uzh/commit/e36ca609dcecd683491490e6602a75510207e411))
* **manage:** add gated beta feature enrollment ([#5773](https://github.com/uzh-bf/klicker-uzh/issues/5773)) ([bff48d7](https://github.com/uzh-bf/klicker-uzh/commit/bff48d7d065631efdb481179df5344a0e490fbcf))


### Bug Fixes

* **auth:** recover participant login after stale LTI cookies ([#5807](https://github.com/uzh-bf/klicker-uzh/issues/5807)) ([dd9e0c0](https://github.com/uzh-bf/klicker-uzh/commit/dd9e0c0bb42e1ac1fcb90e62ca3c8ebf20841302))
* **chat:** align model rates and base class ([#5524](https://github.com/uzh-bf/klicker-uzh/issues/5524)) ([2d60516](https://github.com/uzh-bf/klicker-uzh/commit/2d605161501eaa4513803c33903ea5cee4297cbe))
* **chat:** authenticate local doc query and preserve source links ([#5817](https://github.com/uzh-bf/klicker-uzh/issues/5817)) ([52a6b59](https://github.com/uzh-bf/klicker-uzh/commit/52a6b59b952a46757f8f59286d2551b4edc0a9e8))
* **chat:** harden participant access and lifecycle rollout ([#5691](https://github.com/uzh-bf/klicker-uzh/issues/5691)) ([9e5f44e](https://github.com/uzh-bf/klicker-uzh/commit/9e5f44e196fa089a0267c83437c199234f4788ff))
* **chat:** keep disclaimer accept button visible in dark colour schemes ([#5696](https://github.com/uzh-bf/klicker-uzh/issues/5696)) ([b8a3e9f](https://github.com/uzh-bf/klicker-uzh/commit/b8a3e9f04d02b90165c4647c52a179c1ab7c632a))
* **chat:** restore disclaimer accept button contrast ([#5596](https://github.com/uzh-bf/klicker-uzh/issues/5596)) ([59e5748](https://github.com/uzh-bf/klicker-uzh/commit/59e57481057a601a8fdb1e57208ca6392e20068b))
* **chat:** restore disclaimer accept button contrast ([#5596](https://github.com/uzh-bf/klicker-uzh/issues/5596)) ([c672bde](https://github.com/uzh-bf/klicker-uzh/commit/c672bde9a76f71b610c29f8ffff2e99d96f64220))
* **ci:** improve final review signal and runtime bounds ([#5680](https://github.com/uzh-bf/klicker-uzh/issues/5680)) ([3e30aed](https://github.com/uzh-bf/klicker-uzh/commit/3e30aedf5d08a999e6965d77bfaf9a7d24ca9c49))
* **ci:** include feature flags in Playwright artifacts ([#5762](https://github.com/uzh-bf/klicker-uzh/issues/5762)) ([d45b289](https://github.com/uzh-bf/klicker-uzh/commit/d45b289c1c716a264715217b57c5a21c08ec58a3))
* **ci:** include knowledge graph Playwright artifact ([#5745](https://github.com/uzh-bf/klicker-uzh/issues/5745)) ([271492a](https://github.com/uzh-bf/klicker-uzh/commit/271492ad824285e98ecb7e071ed13e2efcaf88d7))
* **ci:** preserve pnpm caches across task script changes ([#5793](https://github.com/uzh-bf/klicker-uzh/issues/5793)) ([1387f88](https://github.com/uzh-bf/klicker-uzh/commit/1387f884ba731400b251e5646d83de6a9aa9e3b9))
* **ci:** prevent fixture Git identity leaks ([#5743](https://github.com/uzh-bf/klicker-uzh/issues/5743)) ([60c8328](https://github.com/uzh-bf/klicker-uzh/commit/60c83280e3033f859e1a6b6c6e28ef657789c7db))
* **ci:** remove invalid composite action timeout ([#5722](https://github.com/uzh-bf/klicker-uzh/issues/5722)) ([fcafc3e](https://github.com/uzh-bf/klicker-uzh/commit/fcafc3e517777fc059b8eba8f6e04ccfa844d89c))
* **ci:** restore Playwright workflow execution ([#5711](https://github.com/uzh-bf/klicker-uzh/issues/5711)) ([88cc043](https://github.com/uzh-bf/klicker-uzh/commit/88cc043944ef90093c7c9785f7ac07b5dcfc4dab))
* **ci:** restore reliable Playwright profile runs ([#5690](https://github.com/uzh-bf/klicker-uzh/issues/5690)) ([5a21988](https://github.com/uzh-bf/klicker-uzh/commit/5a21988fb1b4acd285d60d3c41f481f0a96be892))
* **ci:** resume partial final reviews once ([#5687](https://github.com/uzh-bf/klicker-uzh/issues/5687)) ([5d159bd](https://github.com/uzh-bf/klicker-uzh/commit/5d159bd1ba5a00df39b13c2b2c196f7abf4218bc))
* **ci:** sanitize staging promotion Git failures ([#5824](https://github.com/uzh-bf/klicker-uzh/issues/5824)) ([a96af37](https://github.com/uzh-bf/klicker-uzh/commit/a96af37a89cfe3bd46d36610f8553e09de64484a))
* **ci:** separate staging release write credentials ([#5823](https://github.com/uzh-bf/klicker-uzh/issues/5823)) ([2b8e671](https://github.com/uzh-bf/klicker-uzh/commit/2b8e6716fc83c2067c5a69480c2871c45445313f))
* **ci:** skip submodule fetches during staging promotion ([#5822](https://github.com/uzh-bf/klicker-uzh/issues/5822)) ([65ae8a3](https://github.com/uzh-bf/klicker-uzh/commit/65ae8a3523f6230290b0b99f8a8e263b61e562a6))
* **ci:** use OpenCodeReview runtime config path ([e841036](https://github.com/uzh-bf/klicker-uzh/commit/e8410360680a5ebb96c9e8108ecece52f9923a36))
* **ci:** validate OCR review results ([#5728](https://github.com/uzh-bf/klicker-uzh/issues/5728)) ([7f55d17](https://github.com/uzh-bf/klicker-uzh/commit/7f55d17e03035a54d966f80655d90a6f2282f22a))
* **ci:** widen individual final-review headroom for oversized groups ([#5692](https://github.com/uzh-bf/klicker-uzh/issues/5692)) ([16c9a0a](https://github.com/uzh-bf/klicker-uzh/commit/16c9a0a0b3628babf02b539bc3b15c53c3b656d7))
* **deploy:** allow FernUni Moodle quiz embedding ([#5705](https://github.com/uzh-bf/klicker-uzh/issues/5705)) ([fed364a](https://github.com/uzh-bf/klicker-uzh/commit/fed364a338104b4cdd12f97649d22edb5b124a8b))
* **deploy:** correct assessment affinity values ([#5731](https://github.com/uzh-bf/klicker-uzh/issues/5731)) ([50fc439](https://github.com/uzh-bf/klicker-uzh/commit/50fc439749282b0b390c422369890a2da41885f0))
* **devcontainer:** enforce completed bootstrap before startup ([#5646](https://github.com/uzh-bf/klicker-uzh/issues/5646)) ([c942cd2](https://github.com/uzh-bf/klicker-uzh/commit/c942cd246d573974e6054c6a38479e010d74868b))
* **devcontainer:** prepare dependencies before readiness checks ([#5790](https://github.com/uzh-bf/klicker-uzh/issues/5790)) ([ed46d5f](https://github.com/uzh-bf/klicker-uzh/commit/ed46d5f6eac0fce9a3b9a4e9467baa0f4eaaf034))
* **devcontainer:** use one validated workspace root ([#5659](https://github.com/uzh-bf/klicker-uzh/issues/5659)) ([f1bfa8a](https://github.com/uzh-bf/klicker-uzh/commit/f1bfa8a434d087fb9050700f682d9eef49e8046a))
* **devrouter:** use explicit host and CI tool installations ([#5814](https://github.com/uzh-bf/klicker-uzh/issues/5814)) ([fddc5b3](https://github.com/uzh-bf/klicker-uzh/commit/fddc5b38b95d32bf9e5f9a603420d01ba116a903))
* **doc-query:** preserve source state through cohort activation ([#5813](https://github.com/uzh-bf/klicker-uzh/issues/5813)) ([7162b82](https://github.com/uzh-bf/klicker-uzh/commit/7162b8278b9fd3f799b597cc33838aa7bd262a02))
* **evaluation:** fetch judge key via standard Infisical CLI ([#5747](https://github.com/uzh-bf/klicker-uzh/issues/5747)) ([fa41086](https://github.com/uzh-bf/klicker-uzh/commit/fa41086f251b83fffccbc9ec849c62ce5ba438b1))
* **evaluation:** make Klicker evals operator-independent ([#5734](https://github.com/uzh-bf/klicker-uzh/issues/5734)) ([328d9cf](https://github.com/uzh-bf/klicker-uzh/commit/328d9cf0514e732e8dc68fba8d4e98c19d933cfe))
* **evaluation:** repair FineCo LiteLLM integration ([#5712](https://github.com/uzh-bf/klicker-uzh/issues/5712)) ([72096fa](https://github.com/uzh-bf/klicker-uzh/commit/72096fafe50827c3ea3f50465f0a76d492e0a4c2))
* **manage:** gate chat account usage with AI beta ([#5693](https://github.com/uzh-bf/klicker-uzh/issues/5693)) ([653ee18](https://github.com/uzh-bf/klicker-uzh/commit/653ee18143d4abd51e656cab1ece443de7beaef4))
* **manage:** require start date for course duplication ([#5636](https://github.com/uzh-bf/klicker-uzh/issues/5636)) ([cd7426e](https://github.com/uzh-bf/klicker-uzh/commit/cd7426e3c59dbd8a63208a0afb162427918d9367))
* **markdown:** restore video embed aspect ratio ([#5652](https://github.com/uzh-bf/klicker-uzh/issues/5652)) ([aaf7cdf](https://github.com/uzh-bf/klicker-uzh/commit/aaf7cdf3430a309da6587ab2bdbb91291e3963dc))
* **playwright:** enforce host-only local execution ([#5610](https://github.com/uzh-bf/klicker-uzh/issues/5610)) ([d0eab76](https://github.com/uzh-bf/klicker-uzh/commit/d0eab767345bf5213f56c0f3e5bfa0092fab5a12))
* **pwa:** correct focused embed feedback, handshake gating, and message versions ([#5456](https://github.com/uzh-bf/klicker-uzh/issues/5456)) ([3345799](https://github.com/uzh-bf/klicker-uzh/commit/3345799089f240e3ddd7999dfd7227301e602824))
* **pwa:** restore focused quiz progress, results, and actions ([#5536](https://github.com/uzh-bf/klicker-uzh/issues/5536)) ([75628b4](https://github.com/uzh-bf/klicker-uzh/commit/75628b4315053a3ea956555e52e24cb6b00e35f3))
* **release:** patch framework dependencies and verify v3 candidate ([#5778](https://github.com/uzh-bf/klicker-uzh/issues/5778)) ([fbc5f4f](https://github.com/uzh-bf/klicker-uzh/commit/fbc5f4fcc2ffa1c8d25695679823134985c5a8d8))
* **release:** qualify v3 candidate and restore version targets ([#5827](https://github.com/uzh-bf/klicker-uzh/issues/5827)) ([4e11ee6](https://github.com/uzh-bf/klicker-uzh/commit/4e11ee6a488c4302be73719aa2a302964217baf7))
* restore Vitest discovery ([#5740](https://github.com/uzh-bf/klicker-uzh/issues/5740)) ([9d26b74](https://github.com/uzh-bf/klicker-uzh/commit/9d26b749965146e4796cd301a4bfc7c62a007942))


### Other

* **chat:** add Doc Query cutover proof ([#5738](https://github.com/uzh-bf/klicker-uzh/issues/5738)) ([7182adf](https://github.com/uzh-bf/klicker-uzh/commit/7182adf2a1b821729a1ed238573c08cece15390d))
* **chat:** format evaluation target files ([#5742](https://github.com/uzh-bf/klicker-uzh/issues/5742)) ([86e9e06](https://github.com/uzh-bf/klicker-uzh/commit/86e9e0625d184dce7091d36bb8586c3e5c7b5ce4))
* format klicker-graphql-api skill doc ([#5751](https://github.com/uzh-bf/klicker-uzh/issues/5751)) ([5906ef1](https://github.com/uzh-bf/klicker-uzh/commit/5906ef19c4fd80cc9beb86a618b517603d6a9b8c))
* **playwright:** seed question library layout fixtures ([#5767](https://github.com/uzh-bf/klicker-uzh/issues/5767)) ([3f79823](https://github.com/uzh-bf/klicker-uzh/commit/3f798234044e7e9744ed5a6a996b7e04216c5a00))


### Performance

* **ci:** improve Playwright cache reuse and timing feedback ([#5783](https://github.com/uzh-bf/klicker-uzh/issues/5783)) ([dd305b7](https://github.com/uzh-bf/klicker-uzh/commit/dd305b7c26dbab8387c92a97e0ddf6a5e0b2bdfa))


### Build and CI

* add generic ARM64 runner pools ([#5576](https://github.com/uzh-bf/klicker-uzh/issues/5576)) ([46f75e2](https://github.com/uzh-bf/klicker-uzh/commit/46f75e2f8a3d084036ee42361e38b210eb26f41b))
* build hosted test dependencies through scoped turbo graphs ([#5796](https://github.com/uzh-bf/klicker-uzh/issues/5796)) ([27f2474](https://github.com/uzh-bf/klicker-uzh/commit/27f2474547df045cc11302c7d9e195798ec66870))
* consolidate redundant workflows ([#5553](https://github.com/uzh-bf/klicker-uzh/issues/5553)) ([97d2029](https://github.com/uzh-bf/klicker-uzh/commit/97d20293f9263a0e3898d9675b1c3e07c2fae18a))
* deduplicate hosted pnpm cache writes ([#5811](https://github.com/uzh-bf/klicker-uzh/issues/5811)) ([1fb8b85](https://github.com/uzh-bf/klicker-uzh/commit/1fb8b852684c4155f5d375f7c211c5d0be1f923d))
* **deploy:** activate source-aligned staging promotion ([#5609](https://github.com/uzh-bf/klicker-uzh/issues/5609)) ([ba5bcf1](https://github.com/uzh-bf/klicker-uzh/commit/ba5bcf1cd7cc88a36ac20f9542e8758a52899e5e))
* **devrouter:** upgrade local dev routing CLI to 0.0.55 ([#5805](https://github.com/uzh-bf/klicker-uzh/issues/5805)) ([c38e7f9](https://github.com/uzh-bf/klicker-uzh/commit/c38e7f9be8d61a197b7e66a3927d4540b1e31e29))
* **final-review:** accept native stacks rooted on consolidation branches ([#5800](https://github.com/uzh-bf/klicker-uzh/issues/5800)) ([d2ce6b5](https://github.com/uzh-bf/klicker-uzh/commit/d2ce6b517f76cc82f44317a3d6b0c42c1a61fdb2))
* **final-review:** add tool-bearing OpenRouter canary ([#5664](https://github.com/uzh-bf/klicker-uzh/issues/5664)) ([1546892](https://github.com/uzh-bf/klicker-uzh/commit/1546892653faf404226ae9ec686d5899d256b29d))
* **final-review:** allow reviews on consolidation branches ([#5674](https://github.com/uzh-bf/klicker-uzh/issues/5674)) ([e24287c](https://github.com/uzh-bf/klicker-uzh/commit/e24287c97470f7ca4621e7d9646b40ae114ee371))
* **final-review:** echo captured CLI output into job log ([ada997b](https://github.com/uzh-bf/klicker-uzh/commit/ada997bb67e5b3a6f65dd12f50d7e8678832223c))
* **final-review:** echo captured CLI output into job log ([#5641](https://github.com/uzh-bf/klicker-uzh/issues/5641)) ([8ddafd0](https://github.com/uzh-bf/klicker-uzh/commit/8ddafd0d8dcfdb2fc7f79ecec7682f8ee4021c65))
* **final-review:** fix OpenRouter provider preflight ([#5649](https://github.com/uzh-bf/klicker-uzh/issues/5649)) ([49d58ec](https://github.com/uzh-bf/klicker-uzh/commit/49d58ecd38aa635b00ccdef42bcce6fc9863c082))
* **final-review:** fix trusted workflow SHA lookup ([#5634](https://github.com/uzh-bf/klicker-uzh/issues/5634)) ([0892b61](https://github.com/uzh-bf/klicker-uzh/commit/0892b61dc5c35694faa4e7ed90d36cddffadb8aa))
* **final-review:** pin OCR config path to runner temp ([a0c00b9](https://github.com/uzh-bf/klicker-uzh/commit/a0c00b9172251543c97af8cea5812c796471f186))
* **final-review:** pin OCR config path to runner temp ([#5639](https://github.com/uzh-bf/klicker-uzh/issues/5639)) ([8057b3e](https://github.com/uzh-bf/klicker-uzh/commit/8057b3e0389f9d40e2edf237cee297f41f0a6746))
* **final-review:** prefer tool-capable GLM providers ([#5654](https://github.com/uzh-bf/klicker-uzh/issues/5654)) ([05d3797](https://github.com/uzh-bf/klicker-uzh/commit/05d379714738d6dca124bc973d81b4bd0206258e))
* **final-review:** provide LLM endpoint via OCR_* environment variables ([8d3698c](https://github.com/uzh-bf/klicker-uzh/commit/8d3698ccd6152934769185e6f8e11fef4a5ece76))
* **final-review:** provide LLM endpoint via OCR_* environment variables ([#5642](https://github.com/uzh-bf/klicker-uzh/issues/5642)) ([ab6064c](https://github.com/uzh-bf/klicker-uzh/commit/ab6064ca66fc855682fbee837b28bc5449a45492))
* **final-review:** surface CLI failure output in job summary ([4d65cac](https://github.com/uzh-bf/klicker-uzh/commit/4d65cac0731ef56c63b3975b9ea5f9486cc6805c))
* **final-review:** surface CLI failure output in job summary ([#5638](https://github.com/uzh-bf/klicker-uzh/issues/5638)) ([7ea3f8b](https://github.com/uzh-bf/klicker-uzh/commit/7ea3f8ba61c2de7d7303e557ed6e4481931ee63e))
* **ocr:** add manual final AI review lifecycle ([#5573](https://github.com/uzh-bf/klicker-uzh/issues/5573)) ([339d8a0](https://github.com/uzh-bf/klicker-uzh/commit/339d8a0da8af0abe88db99e7207ad614510fe611))
* **ocr:** retain rejected publisher payloads ([#5685](https://github.com/uzh-bf/klicker-uzh/issues/5685)) ([acf56b5](https://github.com/uzh-bf/klicker-uzh/commit/acf56b5331a24d4f53729046d9784d4aed006f65))
* **ocr:** review stacks with Claude Opus ([#5660](https://github.com/uzh-bf/klicker-uzh/issues/5660)) ([bb495a1](https://github.com/uzh-bf/klicker-uzh/commit/bb495a1b20886b8744798dd2b3d188b3cfabf982))
* **playwright:** add smart routing and trusted caching ([#5706](https://github.com/uzh-bf/klicker-uzh/issues/5706)) ([c9683ca](https://github.com/uzh-bf/klicker-uzh/commit/c9683ca1bbda0ad937c899fe1002668e1fd60501))
* **playwright:** cancel obsolete PR runs and preserve selector history ([#5816](https://github.com/uzh-bf/klicker-uzh/issues/5816)) ([ac5c8a6](https://github.com/uzh-bf/klicker-uzh/commit/ac5c8a64442f6d7ef0a54afa068d63b6d1fdaf56))
* **playwright:** move public PR preparation to ARM64 ([#5583](https://github.com/uzh-bf/klicker-uzh/issues/5583)) ([ff9e9fa](https://github.com/uzh-bf/klicker-uzh/commit/ff9e9fae3b58c5955ff80ec58559ecd655c071d8))
* **playwright:** prevent stale runs blocking ARM64 jobs ([#5587](https://github.com/uzh-bf/klicker-uzh/issues/5587)) ([4f20cff](https://github.com/uzh-bf/klicker-uzh/commit/4f20cff96d315a076008d9485aaa13fe161d6738))
* **playwright:** provision dedicated disposable test databases ([#5812](https://github.com/uzh-bf/klicker-uzh/issues/5812)) ([d8e29ee](https://github.com/uzh-bf/klicker-uzh/commit/d8e29ee75168b61e5c6902a5a8d8afa12495e261))
* **playwright:** reduce public ARM64 critical path ([#5648](https://github.com/uzh-bf/klicker-uzh/issues/5648)) ([f0659e1](https://github.com/uzh-bf/klicker-uzh/commit/f0659e1301254320b2f67a0a4be752ebf6a41c0f))
* **playwright:** reuse Devrouter profile plans ([#5683](https://github.com/uzh-bf/klicker-uzh/issues/5683)) ([b0a824e](https://github.com/uzh-bf/klicker-uzh/commit/b0a824e09fffde585332b48c9de41dab9b2177dc))
* promote qualified staging builds through a release ref ([#5781](https://github.com/uzh-bf/klicker-uzh/issues/5781)) ([6af9532](https://github.com/uzh-bf/klicker-uzh/commit/6af9532fe9b1ffd5a92e0466ada93121a90ba8ce))
* **reviews:** raise full-stack OCR review token ceiling to 20M ([#5741](https://github.com/uzh-bf/klicker-uzh/issues/5741)) ([54b8eed](https://github.com/uzh-bf/klicker-uzh/commit/54b8eed91d92169b32d1f3c39d94452d225c317b))
* **runners:** scale and accelerate public ARM64 pool ([#5620](https://github.com/uzh-bf/klicker-uzh/issues/5620)) ([c7bc6b5](https://github.com/uzh-bf/klicker-uzh/commit/c7bc6b5d51cbc82ef0f8f58c5e1340d458619f8b))


### Enhancements

* **chat:** add account usage foundation ([#5475](https://github.com/uzh-bf/klicker-uzh/issues/5475)) ([fe63a9f](https://github.com/uzh-bf/klicker-uzh/commit/fe63a9fb2d81e614ee5599d7335940f7b5de3dc2))
* **chat:** add lecturer usage controls ([#5490](https://github.com/uzh-bf/klicker-uzh/issues/5490)) ([df5becf](https://github.com/uzh-bf/klicker-uzh/commit/df5becfc0671c0880a480379135c15b184773289))
* **chat:** add Quizzer formative checkpoints ([#5707](https://github.com/uzh-bf/klicker-uzh/issues/5707)) ([f94e59d](https://github.com/uzh-bf/klicker-uzh/commit/f94e59d2fbbe11eef1d1da10f9e522d926f04d18))
* **chat:** add scoped Doc Query runtime ([#5736](https://github.com/uzh-bf/klicker-uzh/issues/5736)) ([9a31af8](https://github.com/uzh-bf/klicker-uzh/commit/9a31af8c0117819fffa67e4df2c28688e29dbe1a))
* **chat:** authorize multiple KBs in one Doc Query call ([#5776](https://github.com/uzh-bf/klicker-uzh/issues/5776)) ([0c08e08](https://github.com/uzh-bf/klicker-uzh/commit/0c08e083a60bdac6f5130d15f88159d83f9cdfd8))
* **chat:** enforce course language and grounding policy ([#5608](https://github.com/uzh-bf/klicker-uzh/issues/5608)) ([86e8ac2](https://github.com/uzh-bf/klicker-uzh/commit/86e8ac2e13c77e90a9bcd45d0f6b5f03fff18eed))
* **chat:** enforce runtime usage charging ([#5480](https://github.com/uzh-bf/klicker-uzh/issues/5480)) ([cb1188f](https://github.com/uzh-bf/klicker-uzh/commit/cb1188f32114840ff1264896b46eb1b2c0ffacda))
* delete courses asynchronously with Hatchet ([#5730](https://github.com/uzh-bf/klicker-uzh/issues/5730)) ([9884529](https://github.com/uzh-bf/klicker-uzh/commit/98845290c773ff67c962d6619d15c28dd6073b78))
* **manage:** clarify activity wizard feedback ([#5714](https://github.com/uzh-bf/klicker-uzh/issues/5714)) ([816e4eb](https://github.com/uzh-bf/klicker-uzh/commit/816e4ebb0c8b7608ec6950ed0aa0b453932ef52a))
* **manage:** clarify question card actions ([#5715](https://github.com/uzh-bf/klicker-uzh/issues/5715)) ([6f8e811](https://github.com/uzh-bf/klicker-uzh/commit/6f8e811b6e46f65fdb4c4e7831dfc7a7cc82cf48))
* **manage:** clarify question library states ([#5719](https://github.com/uzh-bf/klicker-uzh/issues/5719)) ([1212dcb](https://github.com/uzh-bf/klicker-uzh/commit/1212dcbb6dce653a234ba4f7ecc851d31e60da54))
* **manage:** guide chatbot setup ([#5723](https://github.com/uzh-bf/klicker-uzh/issues/5723)) ([de71387](https://github.com/uzh-bf/klicker-uzh/commit/de7138715f7454e1ff0e794071b6c227bdfa0230))
* **manage:** guide element creation choices ([#5717](https://github.com/uzh-bf/klicker-uzh/issues/5717)) ([f2a5f98](https://github.com/uzh-bf/klicker-uzh/commit/f2a5f98179ad116f749d756df5b448a8cf735c15))
* **manage:** improve question library scanning ([#5718](https://github.com/uzh-bf/klicker-uzh/issues/5718)) ([84c2430](https://github.com/uzh-bf/klicker-uzh/commit/84c2430c3451ee18d31248a4706b9d8492691225))
* **manage:** improve question library workflows ([#5720](https://github.com/uzh-bf/klicker-uzh/issues/5720)) ([86fc70c](https://github.com/uzh-bf/klicker-uzh/commit/86fc70c77f756827d55ea9d0afc5cac3344630cf))
* **manage:** recover interrupted activity wizards ([#5716](https://github.com/uzh-bf/klicker-uzh/issues/5716)) ([fcc1ad2](https://github.com/uzh-bf/klicker-uzh/commit/fcc1ad25d04024e67fb00a5676bdaf07dbe3e5f3))
* **migrations:** harden runtime migrations with retries and advisory locks ([#5772](https://github.com/uzh-bf/klicker-uzh/issues/5772)) ([c5aeaee](https://github.com/uzh-bf/klicker-uzh/commit/c5aeaee2fdc1bedc82d9080085a8d1aeba1c08b7))
* persist beta preferences and guard test databases ([#5799](https://github.com/uzh-bf/klicker-uzh/issues/5799)) ([7c73ed2](https://github.com/uzh-bf/klicker-uzh/commit/7c73ed231ce89885f634d37fece86c621424f617))
* **playwright:** improve ARM64 runner throughput ([#5592](https://github.com/uzh-bf/klicker-uzh/issues/5592)) ([77dc63a](https://github.com/uzh-bf/klicker-uzh/commit/77dc63ab2dd803f523fa5dc58cc0b1c5902489dd))
* **pwa:** add focused practice quiz embeds ([#5442](https://github.com/uzh-bf/klicker-uzh/issues/5442)) ([091ceaf](https://github.com/uzh-bf/klicker-uzh/commit/091ceaf122e578aed57f4a3ad339fb21c9ba3af9))
* **pwa:** keep practice completion in course context ([#5757](https://github.com/uzh-bf/klicker-uzh/issues/5757)) ([0b5c5e1](https://github.com/uzh-bf/klicker-uzh/commit/0b5c5e1536cc037872af629d13d560a3c2cc52f5))
* **pwa:** promote course practice pool entry point ([#5733](https://github.com/uzh-bf/klicker-uzh/issues/5733)) ([afba912](https://github.com/uzh-bf/klicker-uzh/commit/afba9120512cdd6d6ba43cc87997520a3a0d0a1a))
* share and bound the Turbo local cache, add worktree disk tooling ([#5775](https://github.com/uzh-bf/klicker-uzh/issues/5775)) ([468f05b](https://github.com/uzh-bf/klicker-uzh/commit/468f05b91503b133670dda235be9a4b38bba2155))


### Documentation

* add practice overview sharing guidance ([#5748](https://github.com/uzh-bf/klicker-uzh/issues/5748)) ([3c99fa2](https://github.com/uzh-bf/klicker-uzh/commit/3c99fa26b913a9e8afa237ea1a01aa1583ff2d33))
* **adr:** add ADRs 0023-0028 and project notes; merge glossary terms into CONTEXT.md ([#5774](https://github.com/uzh-bf/klicker-uzh/issues/5774)) ([795568a](https://github.com/uzh-bf/klicker-uzh/commit/795568a4a1155991d4f2909c5903cd15735e23b4))
* **chatbot:** reconcile HITL roadmap with live state ([#5726](https://github.com/uzh-bf/klicker-uzh/issues/5726)) ([e0f5dfe](https://github.com/uzh-bf/klicker-uzh/commit/e0f5dfee86875fe4448a55985f92e644e81475ed))
* **project:** close FineCo evaluation roadmap after Docker judge ([#5752](https://github.com/uzh-bf/klicker-uzh/issues/5752)) ([8bee405](https://github.com/uzh-bf/klicker-uzh/commit/8bee4053a8bda16c2b39e581f14619b946caaee3))
* **project:** record failure-visibility w-item evidence ([693e056](https://github.com/uzh-bf/klicker-uzh/commit/693e056f614379e78b0b3309fc3a922adeb9f88c))

## [3.4.0-alpha.73](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.72...v3.4.0-alpha.73) (2026-08-26)


### Bug Fixes

* **auth:** allow same-origin redirect callbacks ([#5570](https://github.com/uzh-bf/klicker-uzh/issues/5570)) ([c6f7c05](https://github.com/uzh-bf/klicker-uzh/commit/c6f7c058fcb8b1dc604d67f830e8a595973fef0b))
* **course-duplication:** limit Hatchet worker concurrency ([#5568](https://github.com/uzh-bf/klicker-uzh/issues/5568)) ([378be34](https://github.com/uzh-bf/klicker-uzh/commit/378be3443ce97fdb56526b01f7250ddef114ff9b))


### Refactors

* **graphql:** build generated client artifacts ([#5537](https://github.com/uzh-bf/klicker-uzh/issues/5537)) ([7515632](https://github.com/uzh-bf/klicker-uzh/commit/7515632f229c9421a7ac7d62668e1743147ba158))


### Enhancements

* **dev:** reuse local devcontainer caches ([#5556](https://github.com/uzh-bf/klicker-uzh/issues/5556)) ([861afd1](https://github.com/uzh-bf/klicker-uzh/commit/861afd19383412a7338f491de46ad4ce3b761750))


### Build and CI

* **playwright:** restore generated client artifact ([#5567](https://github.com/uzh-bf/klicker-uzh/issues/5567)) ([ac84460](https://github.com/uzh-bf/klicker-uzh/commit/ac84460d2209c51842f0857da75cf7d7f258ae09))
* **playwright:** update shard timings ([#5565](https://github.com/uzh-bf/klicker-uzh/issues/5565)) ([de103a5](https://github.com/uzh-bf/klicker-uzh/commit/de103a52d982a29af72022069ad668bc68f84094))

## [3.4.0-alpha.72](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.71...v3.4.0-alpha.72) (2026-08-26)


### Bug Fixes

* **dev:** self-heal stale Next.js runtime state ([#5535](https://github.com/uzh-bf/klicker-uzh/issues/5535)) ([2619be5](https://github.com/uzh-bf/klicker-uzh/commit/2619be5a20c60884e725711bb739b37e6ac9376b))
* **manage:** harden course duplication timeouts ([#5446](https://github.com/uzh-bf/klicker-uzh/issues/5446)) ([cd5cfd5](https://github.com/uzh-bf/klicker-uzh/commit/cd5cfd5743bf6ef5d2350a493ee6635b156db6ed))


### Enhancements

* **chat:** polish conversation controls and sources ([#5500](https://github.com/uzh-bf/klicker-uzh/issues/5500)) ([f02aa7b](https://github.com/uzh-bf/klicker-uzh/commit/f02aa7b27fe903d09eb440d268efdbe3d80e1730))
* **manage:** add batch deletion and element archiving ([#5496](https://github.com/uzh-bf/klicker-uzh/issues/5496)) ([2b8c95d](https://github.com/uzh-bf/klicker-uzh/commit/2b8c95d7b85a9a2b65c663a9c3c72e4809d61f96))
* **manage:** gate learning analytics with GrowthBook ([#5323](https://github.com/uzh-bf/klicker-uzh/issues/5323)) ([4d8d654](https://github.com/uzh-bf/klicker-uzh/commit/4d8d654b2c6e85b72fe89b4bfc68c7dd9f934c93))
* **manage:** pin and compact list pagination controls ([#5184](https://github.com/uzh-bf/klicker-uzh/issues/5184)) ([4f29a2d](https://github.com/uzh-bf/klicker-uzh/commit/4f29a2d39f098da49675bb322fcfd62c4fca0761))


### Build and CI

* consolidate checks and lightweight unit workflows ([#5551](https://github.com/uzh-bf/klicker-uzh/issues/5551)) ([e4ef09e](https://github.com/uzh-bf/klicker-uzh/commit/e4ef09e5bfc64a4019bace0b472630d5a21408c5))
* disable AMD image builds ([#5554](https://github.com/uzh-bf/klicker-uzh/issues/5554)) ([b8ce110](https://github.com/uzh-bf/klicker-uzh/commit/b8ce110513a65dc5f882f3adc3676a489cfdeb94))
* **ocr:** add manual final AI review gate ([#5538](https://github.com/uzh-bf/klicker-uzh/issues/5538)) ([b924af4](https://github.com/uzh-bf/klicker-uzh/commit/b924af4830dacc875cb69ee5c8ca5b6ffd261435))
* **ocr:** tolerate slow draft reviews ([#5544](https://github.com/uzh-bf/klicker-uzh/issues/5544)) ([1d19ad9](https://github.com/uzh-bf/klicker-uzh/commit/1d19ad9efc6e7af57cff2b805255b4746de25c29))

## [3.4.0-alpha.71](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.70...v3.4.0-alpha.71) (2026-08-24)


### Features

* **feature-flags:** add shared GrowthBook foundation ([#5444](https://github.com/uzh-bf/klicker-uzh/issues/5444)) ([c4d69c7](https://github.com/uzh-bf/klicker-uzh/commit/c4d69c7f610a9e639ff9a99d6dcb60228c20af9f))
* **manage:** add assessment participant invitations ([#5394](https://github.com/uzh-bf/klicker-uzh/issues/5394)) ([e2f1bee](https://github.com/uzh-bf/klicker-uzh/commit/e2f1bee2c88d2486528ae21f56f78637da265642))


### Bug Fixes

* **auth:** port remaining actionable items from [#5111](https://github.com/uzh-bf/klicker-uzh/issues/5111) onto v3 ([#5516](https://github.com/uzh-bf/klicker-uzh/issues/5516)) ([e0b04d7](https://github.com/uzh-bf/klicker-uzh/commit/e0b04d711d2ef23a788dc1c5511fdbdd891498fb))
* **deploy:** keep successful migration jobs until next sync ([#5505](https://github.com/uzh-bf/klicker-uzh/issues/5505)) ([c4446a5](https://github.com/uzh-bf/klicker-uzh/commit/c4446a5ae8367e3ab584807b134fe43ed6a8a099))
* **deploy:** update Hatchet API endpoints ([#5447](https://github.com/uzh-bf/klicker-uzh/issues/5447)) ([03bf805](https://github.com/uzh-bf/klicker-uzh/commit/03bf805bff2d965e85689384465f122d276a0d50))


### Documentation

* add a shared CONTEXT.md and agent skill configuration ([#5488](https://github.com/uzh-bf/klicker-uzh/issues/5488)) ([3ff732d](https://github.com/uzh-bf/klicker-uzh/commit/3ff732d59079b0db127bdea526afe00072f7e5f4))
* **agents:** clarify Infisical profile mapping ([#5522](https://github.com/uzh-bf/klicker-uzh/issues/5522)) ([3a1bc9f](https://github.com/uzh-bf/klicker-uzh/commit/3a1bc9fe9d77a82c75556ab207ab6a58d60c07ee))
* **load-test:** document chatbot k6 suite and record live-proof roadmap ([#5506](https://github.com/uzh-bf/klicker-uzh/issues/5506)) ([b67cceb](https://github.com/uzh-bf/klicker-uzh/commit/b67cceb09221e39ea2297f9b993a40e737ecf823))
* **project:** reconcile chatbot k6 roadmap after publication ([#5513](https://github.com/uzh-bf/klicker-uzh/issues/5513)) ([4ef2024](https://github.com/uzh-bf/klicker-uzh/commit/4ef2024920a60b00f0e3d49c811584df65b3adb6))
* remove conflict-prone wiki indexes and logs ([#5450](https://github.com/uzh-bf/klicker-uzh/issues/5450)) ([9f38b4e](https://github.com/uzh-bf/klicker-uzh/commit/9f38b4e9a48b6f9ae34979e959825c84b6cde1d2))


### Enhancements

* **assessment:** store edu-ID participant identity ([#5452](https://github.com/uzh-bf/klicker-uzh/issues/5452)) ([2dc517a](https://github.com/uzh-bf/klicker-uzh/commit/2dc517aed27db7e02aab8cd90bc7c55ee70affc6))
* **catalyst:** add in-app access request form ([#5510](https://github.com/uzh-bf/klicker-uzh/issues/5510)) ([c33204b](https://github.com/uzh-bf/klicker-uzh/commit/c33204bea9b10f1221e49e6db99ef27c85953594))
* **chat:** compact source citation previews ([#5479](https://github.com/uzh-bf/klicker-uzh/issues/5479)) ([d9e9b46](https://github.com/uzh-bf/klicker-uzh/commit/d9e9b46a945c481476d2dcd97b2cf7349e49e5a2))
* **frontend-pwa:** improve assessment report comparison visualization ([#5459](https://github.com/uzh-bf/klicker-uzh/issues/5459)) ([bcfdba3](https://github.com/uzh-bf/klicker-uzh/commit/bcfdba333b7dcb5ffedff613e23e8864da189344))
* **manage:** add show-all pagination option ([#5451](https://github.com/uzh-bf/klicker-uzh/issues/5451)) ([41e1411](https://github.com/uzh-bf/klicker-uzh/commit/41e1411f286081f0cd550bc1731d034bbfd28c79))
* **manage:** add video embedding to element editor ([#5497](https://github.com/uzh-bf/klicker-uzh/issues/5497)) ([2c225da](https://github.com/uzh-bf/klicker-uzh/commit/2c225da09212f3197e2bfed6a867caee4d535802))
* **manage:** optionally delete draft activities with courses ([#5449](https://github.com/uzh-bf/klicker-uzh/issues/5449)) ([65b4ac4](https://github.com/uzh-bf/klicker-uzh/commit/65b4ac4a983e6dc2fe01880c9409a87e30dbbc7b))
* **manage:** support element batch sharing ([#5423](https://github.com/uzh-bf/klicker-uzh/issues/5423)) ([3f3af82](https://github.com/uzh-bf/klicker-uzh/commit/3f3af82953ab91c6c51a38dfef44f6bc8e72bc85))


### Build and CI

* add advisory OpenCodeReview PR review ([#5526](https://github.com/uzh-bf/klicker-uzh/issues/5526)) ([ae9bc7e](https://github.com/uzh-bf/klicker-uzh/commit/ae9bc7ea526b32cdc964057c00f1b1e8e7d045ee))
* **evaluation:** add eval framework as a private submodule ([#5190](https://github.com/uzh-bf/klicker-uzh/issues/5190)) ([5918af1](https://github.com/uzh-bf/klicker-uzh/commit/5918af158c5236a6b4c3647b6a51e9f5ca2914d8))

## [3.4.0-alpha.70](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.68...v3.4.0-alpha.70) (2026-08-19)


### Bug Fixes

* **build:** self-host application fonts ([#5381](https://github.com/uzh-bf/klicker-uzh/issues/5381)) ([c1f4d95](https://github.com/uzh-bf/klicker-uzh/commit/c1f4d95e1d647a9de9e07420fde471b7433a82b3))
* **chat:** align recovery E2E selectors with data-cy ([#5416](https://github.com/uzh-bf/klicker-uzh/issues/5416)) ([34f301b](https://github.com/uzh-bf/klicker-uzh/commit/34f301bb9e1f35813d53fec88dc538f71742a494))
* **chat:** correct history rail turn navigation ([#5420](https://github.com/uzh-bf/klicker-uzh/issues/5420)) ([3fd5259](https://github.com/uzh-bf/klicker-uzh/commit/3fd5259adac2c36ca1431aeba3a858d53e009bc8))
* **chat:** preserve sources on terminal tool-only turns ([#5393](https://github.com/uzh-bf/klicker-uzh/issues/5393)) ([9f39304](https://github.com/uzh-bf/klicker-uzh/commit/9f39304915e0c6d336983db16c7b2f98f8cca87a))
* **chat:** render streamed formulas atomically ([#5396](https://github.com/uzh-bf/klicker-uzh/issues/5396)) ([4eae216](https://github.com/uzh-bf/klicker-uzh/commit/4eae2165d65d8b2212b16466e218ecdc7dac2743))
* **chat:** separate exact and prompt cache boundaries ([#5387](https://github.com/uzh-bf/klicker-uzh/issues/5387)) ([548cf2e](https://github.com/uzh-bf/klicker-uzh/commit/548cf2e1ae5d6c113be1b582c9d5013e9f45f011))
* **chat:** student chat accessibility and UX review fixes ([#5425](https://github.com/uzh-bf/klicker-uzh/issues/5425)) ([e397a0d](https://github.com/uzh-bf/klicker-uzh/commit/e397a0d1bd2a75e8cc726085ad2d6b8fb98d6b7e))
* **chat:** unwrap structured MCP results ([#5414](https://github.com/uzh-bf/klicker-uzh/issues/5414)) ([2ad68d0](https://github.com/uzh-bf/klicker-uzh/commit/2ad68d057acfe972b505d930e52e721a41f2fd94))
* **graphql:** decouple assessment results from leaderboard participation ([#5428](https://github.com/uzh-bf/klicker-uzh/issues/5428)) ([2423099](https://github.com/uzh-bf/klicker-uzh/commit/24230994e90f5a1689ed4769034f9304a9d83b2e))


### Dependencies

* **chat:** upgrade assistant-ui to 0.15 ([#5382](https://github.com/uzh-bf/klicker-uzh/issues/5382)) ([f0c858a](https://github.com/uzh-bf/klicker-uzh/commit/f0c858a2ed0ffd8b5fb9297072518bbd1a9be487))


### Enhancements

* **chat:** add compact history rail ([#5409](https://github.com/uzh-bf/klicker-uzh/issues/5409)) ([19f3afb](https://github.com/uzh-bf/klicker-uzh/commit/19f3afbf540bc306931371a7aadbc6cc76afc042))
* **chat:** brand route recovery states ([#5358](https://github.com/uzh-bf/klicker-uzh/issues/5358)) ([f2d0c9d](https://github.com/uzh-bf/klicker-uzh/commit/f2d0c9dfb93e58367fef0283b8c5865f341e3331))
* **chat:** clarify usage and model choices ([#5359](https://github.com/uzh-bf/klicker-uzh/issues/5359)) ([9b0a38c](https://github.com/uzh-bf/klicker-uzh/commit/9b0a38c7ffa2f0a6402fed573b9e0c884f5ebd3e))
* **chat:** enforce required MCP tools before chat generation ([#5405](https://github.com/uzh-bf/klicker-uzh/issues/5405)) ([fdae7cd](https://github.com/uzh-bf/klicker-uzh/commit/fdae7cd5245ad0079aa4a4b758d5438c10dcd5b1))
* **chat:** guide welcome starters ([#5360](https://github.com/uzh-bf/klicker-uzh/issues/5360)) ([d4b7c3a](https://github.com/uzh-bf/klicker-uzh/commit/d4b7c3a6bf683d88b257625ff6315026c78a2466))
* **chat:** make disclaimer consent gate explicit ([#5355](https://github.com/uzh-bf/klicker-uzh/issues/5355)) ([deceb53](https://github.com/uzh-bf/klicker-uzh/commit/deceb536dd07c4e28d0cdc7ebc882bdfa7694760))
* **chat:** make streamed sources and reasoning visible ([#5380](https://github.com/uzh-bf/klicker-uzh/issues/5380)) ([3dfdbe2](https://github.com/uzh-bf/klicker-uzh/commit/3dfdbe2f9fb2206339553340db96ac2f139e5153))
* **chat:** polish conversation presentation ([#5363](https://github.com/uzh-bf/klicker-uzh/issues/5363)) ([51cc8e3](https://github.com/uzh-bf/klicker-uzh/commit/51cc8e3011ad35f7650323a9084b42cc215be8ef))
* **chat:** render structured video citations ([#5411](https://github.com/uzh-bf/klicker-uzh/issues/5411)) ([9222929](https://github.com/uzh-bf/klicker-uzh/commit/9222929ad8a54ab85bf6cecf1955c285d3f0dea0))


### Documentation

* **adr:** record the public/Catalyst capability floor and the v3-ai reintegration ([#5418](https://github.com/uzh-bf/klicker-uzh/issues/5418)) ([7369525](https://github.com/uzh-bf/klicker-uzh/commit/736952577ea1250a9dfe02db91b9cfad1bf50336))

## [3.4.0-alpha.69](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.68...v3.4.0-alpha.69) (2026-08-18)


### Bug Fixes

* **build:** self-host application fonts ([#5381](https://github.com/uzh-bf/klicker-uzh/issues/5381)) ([c1f4d95](https://github.com/uzh-bf/klicker-uzh/commit/c1f4d95e1d647a9de9e07420fde471b7433a82b3))
* **chat:** align recovery E2E selectors with data-cy ([#5416](https://github.com/uzh-bf/klicker-uzh/issues/5416)) ([34f301b](https://github.com/uzh-bf/klicker-uzh/commit/34f301bb9e1f35813d53fec88dc538f71742a494))
* **chat:** correct history rail turn navigation ([#5420](https://github.com/uzh-bf/klicker-uzh/issues/5420)) ([3fd5259](https://github.com/uzh-bf/klicker-uzh/commit/3fd5259adac2c36ca1431aeba3a858d53e009bc8))
* **chat:** preserve sources on terminal tool-only turns ([#5393](https://github.com/uzh-bf/klicker-uzh/issues/5393)) ([9f39304](https://github.com/uzh-bf/klicker-uzh/commit/9f39304915e0c6d336983db16c7b2f98f8cca87a))
* **chat:** render streamed formulas atomically ([#5396](https://github.com/uzh-bf/klicker-uzh/issues/5396)) ([4eae216](https://github.com/uzh-bf/klicker-uzh/commit/4eae2165d65d8b2212b16466e218ecdc7dac2743))
* **chat:** separate exact and prompt cache boundaries ([#5387](https://github.com/uzh-bf/klicker-uzh/issues/5387)) ([548cf2e](https://github.com/uzh-bf/klicker-uzh/commit/548cf2e1ae5d6c113be1b582c9d5013e9f45f011))
* **chat:** student chat accessibility and UX review fixes ([#5425](https://github.com/uzh-bf/klicker-uzh/issues/5425)) ([e397a0d](https://github.com/uzh-bf/klicker-uzh/commit/e397a0d1bd2a75e8cc726085ad2d6b8fb98d6b7e))
* **chat:** unwrap structured MCP results ([#5414](https://github.com/uzh-bf/klicker-uzh/issues/5414)) ([2ad68d0](https://github.com/uzh-bf/klicker-uzh/commit/2ad68d057acfe972b505d930e52e721a41f2fd94))


### Dependencies

* **chat:** upgrade assistant-ui to 0.15 ([#5382](https://github.com/uzh-bf/klicker-uzh/issues/5382)) ([f0c858a](https://github.com/uzh-bf/klicker-uzh/commit/f0c858a2ed0ffd8b5fb9297072518bbd1a9be487))


### Enhancements

* **chat:** add compact history rail ([#5409](https://github.com/uzh-bf/klicker-uzh/issues/5409)) ([19f3afb](https://github.com/uzh-bf/klicker-uzh/commit/19f3afbf540bc306931371a7aadbc6cc76afc042))
* **chat:** brand route recovery states ([#5358](https://github.com/uzh-bf/klicker-uzh/issues/5358)) ([f2d0c9d](https://github.com/uzh-bf/klicker-uzh/commit/f2d0c9dfb93e58367fef0283b8c5865f341e3331))
* **chat:** clarify usage and model choices ([#5359](https://github.com/uzh-bf/klicker-uzh/issues/5359)) ([9b0a38c](https://github.com/uzh-bf/klicker-uzh/commit/9b0a38c7ffa2f0a6402fed573b9e0c884f5ebd3e))
* **chat:** enforce required MCP tools before chat generation ([#5405](https://github.com/uzh-bf/klicker-uzh/issues/5405)) ([fdae7cd](https://github.com/uzh-bf/klicker-uzh/commit/fdae7cd5245ad0079aa4a4b758d5438c10dcd5b1))
* **chat:** guide welcome starters ([#5360](https://github.com/uzh-bf/klicker-uzh/issues/5360)) ([d4b7c3a](https://github.com/uzh-bf/klicker-uzh/commit/d4b7c3a6bf683d88b257625ff6315026c78a2466))
* **chat:** make disclaimer consent gate explicit ([#5355](https://github.com/uzh-bf/klicker-uzh/issues/5355)) ([deceb53](https://github.com/uzh-bf/klicker-uzh/commit/deceb536dd07c4e28d0cdc7ebc882bdfa7694760))
* **chat:** make streamed sources and reasoning visible ([#5380](https://github.com/uzh-bf/klicker-uzh/issues/5380)) ([3dfdbe2](https://github.com/uzh-bf/klicker-uzh/commit/3dfdbe2f9fb2206339553340db96ac2f139e5153))
* **chat:** polish conversation presentation ([#5363](https://github.com/uzh-bf/klicker-uzh/issues/5363)) ([51cc8e3](https://github.com/uzh-bf/klicker-uzh/commit/51cc8e3011ad35f7650323a9084b42cc215be8ef))
* **chat:** render structured video citations ([#5411](https://github.com/uzh-bf/klicker-uzh/issues/5411)) ([9222929](https://github.com/uzh-bf/klicker-uzh/commit/9222929ad8a54ab85bf6cecf1955c285d3f0dea0))


### Documentation

* **adr:** record the public/Catalyst capability floor and the v3-ai reintegration ([#5418](https://github.com/uzh-bf/klicker-uzh/issues/5418)) ([7369525](https://github.com/uzh-bf/klicker-uzh/commit/736952577ea1250a9dfe02db91b9cfad1bf50336))

## [3.4.0-alpha.68](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.67...v3.4.0-alpha.68) (2026-08-12)


### Features

* **manage:** add course duplication ([#4954](https://github.com/uzh-bf/klicker-uzh/issues/4954)) ([f85b9c1](https://github.com/uzh-bf/klicker-uzh/commit/f85b9c1d86634dea2757dd1ba93a9acbec4efc11))


### Bug Fixes

* **build:** harden Rollup TypeScript state ([#5362](https://github.com/uzh-bf/klicker-uzh/issues/5362)) ([90604a4](https://github.com/uzh-bf/klicker-uzh/commit/90604a44ad267920fdd26a692893b95fa488052c))

## [3.4.0-alpha.67](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.66...v3.4.0-alpha.67) (2026-08-10)


### Bug Fixes

* **chat:** handle sparse streamed tool-call indices ([#5342](https://github.com/uzh-bf/klicker-uzh/issues/5342)) ([5863ab8](https://github.com/uzh-bf/klicker-uzh/commit/5863ab8e6d335a2437942411a9e10afa35af4396))
* **chat:** stabilize streamed conversations and feedback ([#5351](https://github.com/uzh-bf/klicker-uzh/issues/5351)) ([cba6736](https://github.com/uzh-bf/klicker-uzh/commit/cba673628982835bdf9b7834ea5f551e8326b8d3))
* **chat:** stabilize Vorkurs chatbot for staging ([aaa4d09](https://github.com/uzh-bf/klicker-uzh/commit/aaa4d09c4fd9d3a6bf6d65ec68d7b9f2fd5d4a30))
* **pwa:** expose every course chatbot from the header as a real link ([#5339](https://github.com/uzh-bf/klicker-uzh/issues/5339)) ([30df9e9](https://github.com/uzh-bf/klicker-uzh/commit/30df9e9d67c0bc8f2067960478f821f4944d94d8))


### Build and CI

* **security:** scan full branch-creation commit ranges ([dbfe71b](https://github.com/uzh-bf/klicker-uzh/commit/dbfe71bda59390cddd71b603eabdd4c4303c3bc7))


### Enhancements

* **chat:** tailor welcome starters by mode ([#5349](https://github.com/uzh-bf/klicker-uzh/issues/5349)) ([8565b04](https://github.com/uzh-bf/klicker-uzh/commit/8565b047cc9bf9d4216432486105533051ef37bb))
* **graphql:** add selection and case study demo questions ([#5261](https://github.com/uzh-bf/klicker-uzh/issues/5261)) ([8134e3f](https://github.com/uzh-bf/klicker-uzh/commit/8134e3f27526c0d0e0cb2ea0c8a104269c2eaec9))

## [3.4.0-alpha.66](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.65...v3.4.0-alpha.66) (2026-08-07)


### Enhancements

* **pwa:** add course chatbot entry link for participants ([#5335](https://github.com/uzh-bf/klicker-uzh/issues/5335)) ([060b421](https://github.com/uzh-bf/klicker-uzh/commit/060b421535cbdc867440fcd719ba0275e0bdc5b4))

## [3.4.0-alpha.65](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.64...v3.4.0-alpha.65) (2026-08-06)


### Features

* **chat:** render source cards and inline citations from doc_query results ([#5250](https://github.com/uzh-bf/klicker-uzh/issues/5250)) ([102097e](https://github.com/uzh-bf/klicker-uzh/commit/102097eaacae6352eac8c9753b1b10503d2edd4e))
* **export:** export student assessment report with verifiable credentials ([#5141](https://github.com/uzh-bf/klicker-uzh/issues/5141)) ([393a1ff](https://github.com/uzh-bf/klicker-uzh/commit/393a1fffb852ca75da3365f45dcceab585a20467))
* **markdown:** support embedding YouTube and Kaltura videos via link-interception ([#5147](https://github.com/uzh-bf/klicker-uzh/issues/5147)) ([50c4a55](https://github.com/uzh-bf/klicker-uzh/commit/50c4a55a0c506c9f20b50eaebabfb4a5c9c5c3f6))
* **prisma-data:** add chatbot usage analytics export ([#5125](https://github.com/uzh-bf/klicker-uzh/issues/5125)) ([ffa34ba](https://github.com/uzh-bf/klicker-uzh/commit/ffa34bafa0da82476ed4f9b8fd17e1cd8bca6970))


### Bug Fixes

* **chat:** disable staging ai telemetry ([d7c333c](https://github.com/uzh-bf/klicker-uzh/commit/d7c333cbf7726b1b89849df3e3595c2a73364913))
* **chat:** production-readiness fixes for the student chat ([#5299](https://github.com/uzh-bf/klicker-uzh/issues/5299)) ([40556f1](https://github.com/uzh-bf/klicker-uzh/commit/40556f1f23736348d83603bb9714b170c04db6cc))
* **deploy:** restore staging chat primary model ([ab10a1c](https://github.com/uzh-bf/klicker-uzh/commit/ab10a1cd6647c87aa5d2e49fd354e1e0836437a8))
* **deploy:** roll out chat alpha 64 to production ([237f51d](https://github.com/uzh-bf/klicker-uzh/commit/237f51d2e54a19a2721548f351f195b231cf183a))
* **deploy:** use gpt-5.5 on staging chat ([cad94c0](https://github.com/uzh-bf/klicker-uzh/commit/cad94c09741cc68ef0d1009f8877285ec1e5995d))
* **deploy:** use mini as staging chat primary ([e56e365](https://github.com/uzh-bf/klicker-uzh/commit/e56e365faae7a8ec6cf509a089f2e4b7b616f5b7))
* **devcontainer:** harden worktree startup with devrouter ([#5169](https://github.com/uzh-bf/klicker-uzh/issues/5169)) ([3872cae](https://github.com/uzh-bf/klicker-uzh/commit/3872caee79df882e9c56ab438e740b5caf561d50))
* **frontend-pwa:** export assessment reports as PDFs ([#5306](https://github.com/uzh-bf/klicker-uzh/issues/5306)) ([29c7605](https://github.com/uzh-bf/klicker-uzh/commit/29c76054cffdfc4ffd2e3ec7c7b75cb84cd114b7))
* **frontend-pwa:** remove unverified LTI 1.1 login path ([#5260](https://github.com/uzh-bf/klicker-uzh/issues/5260)) ([7812fa7](https://github.com/uzh-bf/klicker-uzh/commit/7812fa71ce7a11aae1d987627190d95e44ef814f))
* **frontend-pwa:** restore Edu-ID login for the assessment build ([#5303](https://github.com/uzh-bf/klicker-uzh/issues/5303)) ([0841b31](https://github.com/uzh-bf/klicker-uzh/commit/0841b3181d9df2a6dcba02c58e4fda6443df9baa))
* **graphql:** give tied leaderboard entries the same rank ([#5170](https://github.com/uzh-bf/klicker-uzh/issues/5170)) ([e057439](https://github.com/uzh-bf/klicker-uzh/commit/e05743901b4a2656612ad0e677e493003a3707b8))
* **lti:** drop the Node flag removed in Node 24 from the runtime CMD ([#5308](https://github.com/uzh-bf/klicker-uzh/issues/5308)) ([31da964](https://github.com/uzh-bf/klicker-uzh/commit/31da9647f4a331ecaebbba98de5795048969bb6b))


### Other

* **playwright:** remove redundant openNextBlockFromCockpit in word cloud test ([#5146](https://github.com/uzh-bf/klicker-uzh/issues/5146)) ([20fb022](https://github.com/uzh-bf/klicker-uzh/commit/20fb022980e857a5d827cadc99e10989f645dcf3))


### Refactors

* **devcontainer:** support parallel workspaces and resolve port conflicts ([#5159](https://github.com/uzh-bf/klicker-uzh/issues/5159)) ([de840fa](https://github.com/uzh-bf/klicker-uzh/commit/de840fa78b4c95c25b9551c7bce59f0a02e40a73))
* **prisma-data:** consolidate chatbot export script ([2e10c2f](https://github.com/uzh-bf/klicker-uzh/commit/2e10c2f0030257a2b5f6c98fff3b1ef3fdc298b8))


### Enhancements

* add playwright test cases based on cypress suite ([#5127](https://github.com/uzh-bf/klicker-uzh/issues/5127)) ([8119fd5](https://github.com/uzh-bf/klicker-uzh/commit/8119fd53e6d25d75de3a4e4d79b8c6ce654afd31))
* **apps/chat:** Add playwright E2E tests and data-cy attributes for chat app ([#5136](https://github.com/uzh-bf/klicker-uzh/issues/5136)) ([d6c7772](https://github.com/uzh-bf/klicker-uzh/commit/d6c7772f8e0f080b9f63ff6c8463380b37225ac9))
* **chat:** close the mockup gaps and pre-merge design findings ([#5251](https://github.com/uzh-bf/klicker-uzh/issues/5251)) ([e8903fc](https://github.com/uzh-bf/klicker-uzh/commit/e8903fc060738917e803797097c5adc54789d623))
* **chat:** reskin Student Chat to the UZH v3 design language ([#5248](https://github.com/uzh-bf/klicker-uzh/issues/5248)) ([2cf34ea](https://github.com/uzh-bf/klicker-uzh/commit/2cf34eaca3e799940c0af7a6a73de731228316c3))
* **chat:** upgrade the chat runtime and harden it for production ([#5249](https://github.com/uzh-bf/klicker-uzh/issues/5249)) ([3fc8158](https://github.com/uzh-bf/klicker-uzh/commit/3fc815809d5897ea9e85811320cec82b8b8dd446))
* **ci:** agent readiness — CI integrity, path-filtered checks, and tooling quick wins ([#5140](https://github.com/uzh-bf/klicker-uzh/issues/5140)) ([bd6df48](https://github.com/uzh-bf/klicker-uzh/commit/bd6df485b3401199468441116feded96c37f484d))
* **devcontainer:** self-contained devcontainer + devrouter local dev ([#5119](https://github.com/uzh-bf/klicker-uzh/issues/5119)) ([51f5a1e](https://github.com/uzh-bf/klicker-uzh/commit/51f5a1ed90bda31ef7e96dcd89de51bee880756c))
* **office-addin:** replace React runtime with plain TypeScript ([#4643](https://github.com/uzh-bf/klicker-uzh/issues/4643)) ([7ed533e](https://github.com/uzh-bf/klicker-uzh/commit/7ed533edf26dcb64fe64c0a9352875a696f719ad))
* **packages/shared-components:** replace tagcloud with wordcloud and filter user input ([#4947](https://github.com/uzh-bf/klicker-uzh/issues/4947)) ([40e36e2](https://github.com/uzh-bf/klicker-uzh/commit/40e36e2f52dac53d141237eed7baf68a99b54ea1))
* **prisma-data:** extend chatbot cost analytics ([1077baa](https://github.com/uzh-bf/klicker-uzh/commit/1077baa98c1844d94459ecd3ceb2936124047c6d))


### Documentation

* add agent-facing engineering wiki (OKF) and lifecycle skills ([#5145](https://github.com/uzh-bf/klicker-uzh/issues/5145)) ([e6f307c](https://github.com/uzh-bf/klicker-uzh/commit/e6f307c160a3e044054845f3efdadb9c25858f5c))
* **agents:** pre-commit data-hygiene rule + ignore internal PM/PII artifacts ([#5171](https://github.com/uzh-bf/klicker-uzh/issues/5171)) ([37153d5](https://github.com/uzh-bf/klicker-uzh/commit/37153d5850a16e0bf84e8d806737579ff8b24f1a))
* **agents:** require stacks for larger features ([#5229](https://github.com/uzh-bf/klicker-uzh/issues/5229)) ([f424f03](https://github.com/uzh-bf/klicker-uzh/commit/f424f03a16d5d823e2283772e5bbd5ffa3b01905))
* align Node/pnpm versions & update devcontainer onboarding ([#5150](https://github.com/uzh-bf/klicker-uzh/issues/5150)) ([5e69e40](https://github.com/uzh-bf/klicker-uzh/commit/5e69e404291457485a0ecdf2c295fb2c008b3566))
* **chat:** student chat v3 readiness report, wiki alignment, and user docs ([#5298](https://github.com/uzh-bf/klicker-uzh/issues/5298)) ([c5072e5](https://github.com/uzh-bf/klicker-uzh/commit/c5072e5e820bfa3857e84ef8a88b55516656d5f2))
* Mastra framework evaluation for the chat platform ([#5118](https://github.com/uzh-bf/klicker-uzh/issues/5118)) ([95593b2](https://github.com/uzh-bf/klicker-uzh/commit/95593b261fb12ae644224833208b9e1981ff5fdb))
* **solutions:** refresh production seed lesson ([#5181](https://github.com/uzh-bf/klicker-uzh/issues/5181)) ([dfdc278](https://github.com/uzh-bf/klicker-uzh/commit/dfdc278037dc4df9e77380b60910970da264ce14))


### Build and CI

* **backend-docker:** gate the app image build on the migrator build ([#5301](https://github.com/uzh-bf/klicker-uzh/issues/5301)) ([30d2906](https://github.com/uzh-bf/klicker-uzh/commit/30d2906ffd42df446e39daf9b83f8b05507becae))
* **deploy:** auto-promote merged commits to staging ([#5305](https://github.com/uzh-bf/klicker-uzh/issues/5305)) ([4f6990e](https://github.com/uzh-bf/klicker-uzh/commit/4f6990e33274239580cada933a77887e3ca712b6))
* **deploy:** automate DB migrations via ArgoCD PreSync hook ([#5183](https://github.com/uzh-bf/klicker-uzh/issues/5183)) ([d43a1b4](https://github.com/uzh-bf/klicker-uzh/commit/d43a1b420aea564ab2e288255165f6e21755ad8c))
* **deps:** upgrade Next.js 16 and React 19 ([#5166](https://github.com/uzh-bf/klicker-uzh/issues/5166)) ([212a924](https://github.com/uzh-bf/klicker-uzh/commit/212a924c1c53e71bb1973388658c3fd66877a0cb))
* **deps:** upgrade workspace to Prisma 7 ([#5185](https://github.com/uzh-bf/klicker-uzh/issues/5185)) ([f16b9ce](https://github.com/uzh-bf/klicker-uzh/commit/f16b9ceb4d2e98e59a1cfcc5cfc81d4aa553e3d5))
* **deps:** upgrade workspace to TypeScript 6 ([#5167](https://github.com/uzh-bf/klicker-uzh/issues/5167)) ([15feded](https://github.com/uzh-bf/klicker-uzh/commit/15fededdb78a69b09eb80f81b522ef6bc024f18e))

## [3.4.0-alpha.64](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.63...v3.4.0-alpha.64) (2026-06-15)


### Features

* **packages/export:** add @klicker-uzh/export package for assessment course data export ([#5043](https://github.com/uzh-bf/klicker-uzh/issues/5043)) ([7d51542](https://github.com/uzh-bf/klicker-uzh/commit/7d5154210c33c11ac9f4f7c0bba6024e566cbaf8))


### Bug Fixes

* **chat:** route fallback models through chat completions ([#5121](https://github.com/uzh-bf/klicker-uzh/issues/5121)) ([b6ed437](https://github.com/uzh-bf/klicker-uzh/commit/b6ed43799a29428d5f9e6cbd0c0c298b04f99281))
* **packages/graphql:** authenticate against every email candidate ([#5069](https://github.com/uzh-bf/klicker-uzh/issues/5069)) ([059d348](https://github.com/uzh-bf/klicker-uzh/commit/059d348dd6e1546008ba7ea3208f66b0ab73f996))


### Refactors

* add Playwright PoC workspace and draft PR CI workflow ([#5008](https://github.com/uzh-bf/klicker-uzh/issues/5008)) ([c638d9b](https://github.com/uzh-bf/klicker-uzh/commit/c638d9b393742b8d4507d0aea7c2bd38f287f137))


### Documentation

* slim AGENTS.md to a high-level overview + consolidate skills under .agents ([#5122](https://github.com/uzh-bf/klicker-uzh/issues/5122)) ([1f35b4a](https://github.com/uzh-bf/klicker-uzh/commit/1f35b4a85b263bd9f64f3ca1622daea5cba88128))

## [3.4.0-alpha.62](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.61...v3.4.0-alpha.62) (2026-05-05)


### Features

* **chat:** make reasoning effort registry config-driven ([bb52d44](https://github.com/uzh-bf/klicker-uzh/commit/bb52d4449fe21fa828b38aa7410982e77d0eced0))

## [3.4.0-alpha.61](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.60...v3.4.0-alpha.61) (2026-05-03)


### Bug Fixes

* **apps/chat:** stabilize image attachments and login redirects ([#5079](https://github.com/uzh-bf/klicker-uzh/issues/5079)) ([76c36ff](https://github.com/uzh-bf/klicker-uzh/commit/76c36ff6a63ab30bd8e6ab57d000b4807e063962))
* **deploy:** enable chat image attachments in model registry ([bc31b07](https://github.com/uzh-bf/klicker-uzh/commit/bc31b079c9941a6a783dd3ace43a638a007e6018))

## [3.4.0-alpha.60](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.59...v3.4.0-alpha.60) (2026-04-21)


### Features

* **chat:** add image attachment support ([#5045](https://github.com/uzh-bf/klicker-uzh/issues/5045)) ([9e90bf0](https://github.com/uzh-bf/klicker-uzh/commit/9e90bf0d2d4ab75dc088d7d508df983158b816fb))


### Bug Fixes

* **apps/frontend-pwa:** pin embedded PQ buttons with sticky positioning ([#5071](https://github.com/uzh-bf/klicker-uzh/issues/5071)) ([0cf06a4](https://github.com/uzh-bf/klicker-uzh/commit/0cf06a490a3a8f47567c537b21d00ff6ff474460))

## [3.4.0-alpha.59](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.58...v3.4.0-alpha.59) (2026-04-15)


### Enhancements

* improve embedded PQ display and add postMessage interactions with parent app ([#5065](https://github.com/uzh-bf/klicker-uzh/issues/5065)) ([745d634](https://github.com/uzh-bf/klicker-uzh/commit/745d6347fd9631040248a8d9f5d3b8bd0f4a27ce))

## [3.4.0-alpha.58](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.57...v3.4.0-alpha.58) (2026-04-14)


### Bug Fixes

* **cypress:** move CSP frame-ancestors from Next.js middleware to ingress layer ([#5025](https://github.com/uzh-bf/klicker-uzh/issues/5025)) ([e50a349](https://github.com/uzh-bf/klicker-uzh/commit/e50a349f953872f1f967d3467d33e18a8fed1b63))
* **cypress:** stabilize local cypress seed + F-elements-sc typing ([#5068](https://github.com/uzh-bf/klicker-uzh/issues/5068)) ([3936210](https://github.com/uzh-bf/klicker-uzh/commit/3936210eeb1eb46cb902f5f090d51b3a0b7b16d1))
* **deploy:** remove quotes from CSP response-set-header annotation ([bc3ff35](https://github.com/uzh-bf/klicker-uzh/commit/bc3ff357fe81671935eda64c9e2adf3cbd64e923))


### Enhancements

* **apps/chat:** add litellm proxy ([#5036](https://github.com/uzh-bf/klicker-uzh/issues/5036)) ([23588c9](https://github.com/uzh-bf/klicker-uzh/commit/23588c91949ca1f1d7fcb6975b9acf1518bfa82d))
* **apps/chat:** migrate Azure OpenAI to OpenAI-compatible API, upgrade AI SDK v6 ([#5027](https://github.com/uzh-bf/klicker-uzh/issues/5027)) ([558e27d](https://github.com/uzh-bf/klicker-uzh/commit/558e27dc2a5ad061cc862aa0cacc26e6cdc8e867))

## [3.4.0-alpha.57](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.56...v3.4.0-alpha.57) (2026-02-23)


### Enhancements

* **apps/lti:** allow linking of existing credential-based user account with new LTI ([#5026](https://github.com/uzh-bf/klicker-uzh/issues/5026)) ([2a6a612](https://github.com/uzh-bf/klicker-uzh/commit/2a6a6125fbea8ce6225a1e3972fa5fd552c06523))

## [3.4.0-alpha.56](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.55...v3.4.0-alpha.56) (2026-02-15)


### Bug Fixes

* **deploy:** allow embedding in lms.uzh.ch for staging klicker ([1352f8c](https://github.com/uzh-bf/klicker-uzh/commit/1352f8ce2b9ff9817a282725b736ea85172c8cda))
* **deploy:** allow ius.zone embedding ([564dc74](https://github.com/uzh-bf/klicker-uzh/commit/564dc746ceb8c8e30c0395b34d5205a2e6491bf8))


### Enhancements

* **apps/lti:** add launch target resolver and docs for LTI custom claims to support system-level moodle integration ([#5023](https://github.com/uzh-bf/klicker-uzh/issues/5023)) ([54a01b0](https://github.com/uzh-bf/klicker-uzh/commit/54a01b009b8721284018a20694681315ba71f305))

## [3.4.0-alpha.55](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.54...v3.4.0-alpha.55) (2026-02-15)


### Bug Fixes

* **apps/frontend-pwa:** handle iframe differently for pwa login message ([#5022](https://github.com/uzh-bf/klicker-uzh/issues/5022)) ([c2afb6c](https://github.com/uzh-bf/klicker-uzh/commit/c2afb6c6dc1c0717120478b7469edbb791e7aa28))

## [3.4.0-alpha.54](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.53...v3.4.0-alpha.54) (2026-02-14)


### Bug Fixes

* rework frame ancestors to middleware ([2a0a78c](https://github.com/uzh-bf/klicker-uzh/commit/2a0a78caa8c5bf34612e9bcf5b2618e9c3e3d1bc))

## [3.4.0-alpha.53](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.52...v3.4.0-alpha.53) (2026-02-14)


### Enhancements

* enable import of matriculation number for participant invitations ([#5003](https://github.com/uzh-bf/klicker-uzh/issues/5003)) ([4061cb6](https://github.com/uzh-bf/klicker-uzh/commit/4061cb6305ed6bf4a45635fff10371e4344ad3f8))

## [3.4.0-alpha.52](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.51...v3.4.0-alpha.52) (2026-02-14)


### Bug Fixes

* **apps/chat:** use blob storage url from env to allow avatar display ([339ffe4](https://github.com/uzh-bf/klicker-uzh/commit/339ffe428b543274afac9fd82e767a959c95e3a7))

## [3.4.0-alpha.51](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.50...v3.4.0-alpha.51) (2026-02-13)


### Bug Fixes

* add frame-ancestors config to allow embedding in other apps ([#5019](https://github.com/uzh-bf/klicker-uzh/issues/5019)) ([458f4c7](https://github.com/uzh-bf/klicker-uzh/commit/458f4c7605968f163d52ac0990565da9c3008dec))
* **apps/chat:** ensure that fallback model can always be used, use available model when model selection is disabled ([574c8d4](https://github.com/uzh-bf/klicker-uzh/commit/574c8d48b4a2959d4f5e6887ede35959bceccc26))
* **apps/chat:** prevent duplicate thread creation on first message ([a52ff82](https://github.com/uzh-bf/klicker-uzh/commit/a52ff8203dda637827df2903081ec7a32ca57693))
* **apps/chat:** show modes also when no description is provided ([8ae6ae6](https://github.com/uzh-bf/klicker-uzh/commit/8ae6ae657861b11dad8bab7477d88e5c56e160a5))

## [3.4.0-alpha.50](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.49...v3.4.0-alpha.50) (2026-02-10)


### Enhancements

* **apps/chat:** embedded mode + sidebar/thread UX improvements ([#5005](https://github.com/uzh-bf/klicker-uzh/issues/5005)) ([79750ce](https://github.com/uzh-bf/klicker-uzh/commit/79750ceb33a083692bb58b64932caa5dfaa6d5ea))

## [3.4.0-alpha.49](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.48...v3.4.0-alpha.49) (2026-02-09)


### Bug Fixes

* redirectTo for chatbot no login ([c7378fe](https://github.com/uzh-bf/klicker-uzh/commit/c7378fe6d9aa6e76864f4641d8481f952f5bc39a))

## [3.4.0-alpha.48](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.47...v3.4.0-alpha.48) (2026-02-08)


### Enhancements

* configurable model registry with reasoning, chatbot management UI, and chat UX improvements ([#4989](https://github.com/uzh-bf/klicker-uzh/issues/4989)) ([5bc3460](https://github.com/uzh-bf/klicker-uzh/commit/5bc3460e749bf29536ad50999c87526f69fb3802))


### Deployment

* add model registry config for prd chatbot ([cf700fc](https://github.com/uzh-bf/klicker-uzh/commit/cf700fc02e03e4f4b657dc5bd78bb3daed3c4692))

## [3.4.0-alpha.47](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.46...v3.4.0-alpha.47) (2026-02-04)


### Enhancements

* **apps/frontend-pwa:** add embedded mode for practice quiz ([#4987](https://github.com/uzh-bf/klicker-uzh/issues/4987)) ([79c8628](https://github.com/uzh-bf/klicker-uzh/commit/79c86281999bc2359743d8afa5122197aedbadc2))

## [3.4.0-alpha.46](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.45...v3.4.0-alpha.46) (2025-12-12)

## [3.4.0-alpha.45](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.44...v3.4.0-alpha.45) (2025-12-09)

## [3.4.0-alpha.44](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.43...v3.4.0-alpha.44) (2025-11-29)

## [3.4.0-alpha.43](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.42...v3.4.0-alpha.43) (2025-11-29)


### Bug Fixes

* **apps/auth:** remove prd from eduid client id ([44e7f21](https://github.com/uzh-bf/klicker-uzh/commit/44e7f212c422b2ff37523c511f5efc0fd49c9f0c))

## [3.4.0-alpha.42](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.41...v3.4.0-alpha.42) (2025-11-29)

## [3.4.0-alpha.41](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.40...v3.4.0-alpha.41) (2025-11-29)

## [3.4.0-alpha.40](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.39...v3.4.0-alpha.40) (2025-10-28)


### Features

* add possibility to define point correction for multiple individual students ([#4958](https://github.com/uzh-bf/klicker-uzh/issues/4958)) ([38c92d0](https://github.com/uzh-bf/klicker-uzh/commit/38c92d035956375e28c640b8e90dff207ed1ab96))

## [3.4.0-alpha.39](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.38...v3.4.0-alpha.39) (2025-10-28)


### Bug Fixes

* **apps/chat:** add dedicated healthcheck endpoint ([aad5826](https://github.com/uzh-bf/klicker-uzh/commit/aad58263919f5dc3eb8955156411ee2fa42ea9f9))

## [3.4.0-alpha.38](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.37...v3.4.0-alpha.38) (2025-10-15)


### Enhancements

* **apps/frontend-manage:** add display name to lecturer cockpit ([#4953](https://github.com/uzh-bf/klicker-uzh/issues/4953)) ([41eefef](https://github.com/uzh-bf/klicker-uzh/commit/41eefefa8d0d53e83254479e1e3cc93b950713c8))

## [3.4.0-alpha.37](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.36...v3.4.0-alpha.37) (2025-10-13)


### Bug Fixes

* **cypress:** resolve issues with cypress tests caused by missing element tile in asynchronous activities ([#4952](https://github.com/uzh-bf/klicker-uzh/issues/4952)) ([e5ee90c](https://github.com/uzh-bf/klicker-uzh/commit/e5ee90c430b579018ab4e1d91ed9da4c7e040a98))
* **packages/shared-components:** handle undefined text for slate conversion ([#4956](https://github.com/uzh-bf/klicker-uzh/issues/4956)) ([80897ce](https://github.com/uzh-bf/klicker-uzh/commit/80897ce1ed510670cd0007939f32ccfcb7d06789))

## [3.4.0-alpha.36](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.35...v3.4.0-alpha.36) (2025-09-30)


### Features

* add overview of student assessment performance on course level ([#4951](https://github.com/uzh-bf/klicker-uzh/issues/4951)) ([ff61d9b](https://github.com/uzh-bf/klicker-uzh/commit/ff61d9bc720eef7770dcb56d2ec6676a05f4bfe7))


### Bug Fixes

* **ci:** resolve issues with hatchet usage in graphql integration tests ([#4950](https://github.com/uzh-bf/klicker-uzh/issues/4950)) ([98c5e91](https://github.com/uzh-bf/klicker-uzh/commit/98c5e919e70ee3ee4148b2ebb66f725804fa47da))
* **packages/graphql:** ensure that student reason is shown on student corrections list ([f097b73](https://github.com/uzh-bf/klicker-uzh/commit/f097b73ccfe4ca638282c2fa7609df7f25e42e11))

## [3.4.0-alpha.35](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.34...v3.4.0-alpha.35) (2025-09-29)


### Bug Fixes

* **packages/shared-components:** temporarily open selection question inputs to the top to avoid interference with resizable ([e499344](https://github.com/uzh-bf/klicker-uzh/commit/e499344e1e949fc4748a1f75dad455045f9990cf))

## [3.4.0-alpha.34](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.33...v3.4.0-alpha.34) (2025-09-29)


### Features

* add point correction mechanisms on instance and quiz level ([#4941](https://github.com/uzh-bf/klicker-uzh/issues/4941)) ([5abd6df](https://github.com/uzh-bf/klicker-uzh/commit/5abd6dfca6101a6bc1f1cdc557697823628433d0))
* display point corrections and applied point corrections on overviews and detailed student response listings ([#4945](https://github.com/uzh-bf/klicker-uzh/issues/4945)) ([6c1a03b](https://github.com/uzh-bf/klicker-uzh/commit/6c1a03bc74f0a0f17161f663d7407414af64ebd6))


### Bug Fixes

* **packages/graphql:** avoid hatchet rate limits by using batch task calls for point correction audit logs ([#4949](https://github.com/uzh-bf/klicker-uzh/issues/4949)) ([3e02b4b](https://github.com/uzh-bf/klicker-uzh/commit/3e02b4b3b3a330a5c60b3d1b57f2d24581b8423c))
* **packages/graphql:** ensure that only students with a submitted response are counted as participating ([#4948](https://github.com/uzh-bf/klicker-uzh/issues/4948)) ([0a8c545](https://github.com/uzh-bf/klicker-uzh/commit/0a8c545c4f3f2c5c60c952365d6cf405fe53c9c1))


### Enhancements

* **apps/frontend-manage:** add quick access options to point corrections dialog from assessment results view ([#4944](https://github.com/uzh-bf/klicker-uzh/issues/4944)) ([787dab8](https://github.com/uzh-bf/klicker-uzh/commit/787dab8ff2b590599da55cacee360bc8b6035cde))

## [3.4.0-alpha.33](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.32...v3.4.0-alpha.33) (2025-09-23)


### Bug Fixes

* **apps/frontend-pwa:** pass participantToken as auth header in SSR ([e178c68](https://github.com/uzh-bf/klicker-uzh/commit/e178c68babc18e6d778f49434ec05b2596c83e4a))

## [3.4.0-alpha.32](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.31...v3.4.0-alpha.32) (2025-09-23)


### Bug Fixes

* **apps/frontend-manage:** ensure that live quiz settings are initialized correctly on duplication ([#4940](https://github.com/uzh-bf/klicker-uzh/issues/4940)) ([102cf87](https://github.com/uzh-bf/klicker-uzh/commit/102cf87fd089a78d8c480331b1e92a0238d23033))


### Enhancements

* **apps/chat:** ensure participation before redirect to chat, clear error messages ([#4939](https://github.com/uzh-bf/klicker-uzh/issues/4939)) ([73fe3ee](https://github.com/uzh-bf/klicker-uzh/commit/73fe3ee2582fdc5c00efd97d929ffb11f83126a5))
* **apps/pwa:** add possibility to resize question and feedback areas on live quiz student view ([#4937](https://github.com/uzh-bf/klicker-uzh/issues/4937)) ([9a366cb](https://github.com/uzh-bf/klicker-uzh/commit/9a366cbb7b13950ec66f1f667dd4e44361c04ae3))

## [3.4.0-alpha.31](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.30...v3.4.0-alpha.31) (2025-09-22)


### Enhancements

* **apps/chat:** add dynamic disclaimer system ([#4938](https://github.com/uzh-bf/klicker-uzh/issues/4938)) ([87f1f41](https://github.com/uzh-bf/klicker-uzh/commit/87f1f413e1d05d79dfe6c10ff0e806b6609bb8a4))

## [3.4.0-alpha.30](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.29...v3.4.0-alpha.30) (2025-09-22)


### Features

* introduce overview of student performance in assessment activities in lecturer view ([#4936](https://github.com/uzh-bf/klicker-uzh/issues/4936)) ([eeb0fe2](https://github.com/uzh-bf/klicker-uzh/commit/eeb0fe20499a56058b274143699789866d939e58))

## [3.4.0-alpha.29](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.28...v3.4.0-alpha.29) (2025-09-21)


### Bug Fixes

* **packages/shared-components:** make sure the no points hint is not shown when sample solution is enabled ([f8624f8](https://github.com/uzh-bf/klicker-uzh/commit/f8624f8045c9b4a3690cdd443c419573f63447b9))

## [3.4.0-alpha.28](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.27...v3.4.0-alpha.28) (2025-09-21)


### Bug Fixes

* **packages/graphql:** ensure that demo content elements and flashcards are seeded with correct base points setting ([baa924a](https://github.com/uzh-bf/klicker-uzh/commit/baa924a8d4fe33fe75d66d1eb52013d29feaa5f6))

## [3.4.0-alpha.27](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.26...v3.4.0-alpha.27) (2025-09-21)


### Enhancements

* add functionality to display assessment activity results to students ([#4935](https://github.com/uzh-bf/klicker-uzh/issues/4935)) ([e349657](https://github.com/uzh-bf/klicker-uzh/commit/e3496577addc412e4165fadc2a46444b1d470e16))

## [3.4.0-alpha.26](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.25...v3.4.0-alpha.26) (2025-09-21)


### Bug Fixes

* ensure that base points are always set to false for content elements and flashcards ([#4934](https://github.com/uzh-bf/klicker-uzh/issues/4934)) ([647b832](https://github.com/uzh-bf/klicker-uzh/commit/647b8321eda2e0a63fd588577a586972ebe4a34d))

## [3.4.0-alpha.25](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.24...v3.4.0-alpha.25) (2025-09-21)


### Features

* **apps/chat:** dynamic MCP tools and chatbot parametrization, credit management improvements ([#4932](https://github.com/uzh-bf/klicker-uzh/issues/4932)) ([b3c8497](https://github.com/uzh-bf/klicker-uzh/commit/b3c84978d88144d9946d3c225d9226bb2af44c75))


### Bug Fixes

* **apps/frontend-manage:** ensure that countdown on live quiz blocks starts automatically ([ac535f1](https://github.com/uzh-bf/klicker-uzh/commit/ac535f1193807de9c488786f2aa5e324380289a8))
* ensure that only valid live quiz grading parameters can be defined ([#4929](https://github.com/uzh-bf/klicker-uzh/issues/4929)) ([80546b4](https://github.com/uzh-bf/klicker-uzh/commit/80546b442b52e3d863b0414b63f12878843b9862))
* **packages/graphql:** ensure that gamification and assessment settings are correctly applied to course activities ([#4931](https://github.com/uzh-bf/klicker-uzh/issues/4931)) ([42af351](https://github.com/uzh-bf/klicker-uzh/commit/42af3515aae338182e539a34b582b6b328f572bb))


### Enhancements

* **apps/frontend-manage:** add the possibility to filter for gamified, assessment and pin-protected activities ([#4933](https://github.com/uzh-bf/klicker-uzh/issues/4933)) ([2e3bee7](https://github.com/uzh-bf/klicker-uzh/commit/2e3bee77d87a7edb5cd036ebd0c7b520cc31b422))

## [3.4.0-alpha.24](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.23...v3.4.0-alpha.24) (2025-09-19)


### Bug Fixes

* **apps/frontend-pwa:** move chatbot redirection page into course ([01ef1c3](https://github.com/uzh-bf/klicker-uzh/commit/01ef1c372060959b8077f060b919ec7d69a41de4))

## [3.4.0-alpha.23](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.22...v3.4.0-alpha.23) (2025-09-19)


### Bug Fixes

* use assessment-api.klicker.uzh.ch ([b78447a](https://github.com/uzh-bf/klicker-uzh/commit/b78447a7e71fb1479391bd61dc81aa79e1c90c98))

## [3.4.0-alpha.22](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.21...v3.4.0-alpha.22) (2025-09-19)


### Bug Fixes

* **apps/hatchet-worker-response-processor:** handle NaN values correctly when creating live quiz responses ([03f96a7](https://github.com/uzh-bf/klicker-uzh/commit/03f96a71965352cd5f45bb17de6c3c4dc9ce9e5a))
* **deploy:** restore chat as assessment api ([78f90ea](https://github.com/uzh-bf/klicker-uzh/commit/78f90ea32c886144a9a5471d51ed62132af32758))

## [3.4.0-alpha.21](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.20...v3.4.0-alpha.21) (2025-09-19)


### Bug Fixes

* **apps/frontend-manage:** ensure that open overview functionality only forwards to course overview if sufficient permissions are available ([#4928](https://github.com/uzh-bf/klicker-uzh/issues/4928)) ([f50e492](https://github.com/uzh-bf/klicker-uzh/commit/f50e4925ece84b3d1e3b1c290a2f4d8d17253daa))

## [3.4.0-alpha.20](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.19...v3.4.0-alpha.20) (2025-09-18)

## [3.4.0-alpha.19](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.18...v3.4.0-alpha.19) (2025-09-18)


### Bug Fixes

* **apps/frontend-pwa:** getParticipantToken on PWA chatbot redirection page ([83e22e5](https://github.com/uzh-bf/klicker-uzh/commit/83e22e5f8b8f6c26905c316df094663c72d5a96e))
* **packages/graphql:** make sure that instance cache data is also marked for removal when closing the block without student responses ([482c00c](https://github.com/uzh-bf/klicker-uzh/commit/482c00c2b40af147d096ae3ecb566335ebf099dd))

## [3.4.0-alpha.18](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.17...v3.4.0-alpha.18) (2025-09-18)


### Bug Fixes

* **ci:** add CI workflow for chat production image ([e905e1b](https://github.com/uzh-bf/klicker-uzh/commit/e905e1b4fc08b8c1d24c6df6ebc4e7913cb28b5b))


### Enhancements

* **packages/graphql:** instead of unlinking, set expiration date on instance keys within block closure operation ([#4927](https://github.com/uzh-bf/klicker-uzh/issues/4927)) ([fc7b6a7](https://github.com/uzh-bf/klicker-uzh/commit/fc7b6a769fa15041354891ea3c0d180e13b4896a))
* show owner permission as disabled entry on sharing dialog ([#4923](https://github.com/uzh-bf/klicker-uzh/issues/4923)) ([675b5f1](https://github.com/uzh-bf/klicker-uzh/commit/675b5f1ccc7931648f781e2fc328a5912cde2801))

## [3.4.0-alpha.17](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.16...v3.4.0-alpha.17) (2025-09-17)


### Features

* **apps/chat:** add new chatbot frontend  ([#4863](https://github.com/uzh-bf/klicker-uzh/issues/4863)) ([0f6ec47](https://github.com/uzh-bf/klicker-uzh/commit/0f6ec472a675d14ffc79ab66c6c179ca454768e2))

## [3.4.0-alpha.16](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.15...v3.4.0-alpha.16) (2025-09-17)


### Bug Fixes

* **apps/frontend-manage:** ensure that scoring can be customized for both gamified and assessment live quizzes ([#4924](https://github.com/uzh-bf/klicker-uzh/issues/4924)) ([71ef2e2](https://github.com/uzh-bf/klicker-uzh/commit/71ef2e298d346c19d7e2ba04e7aa13dad1c79f6c))
* **apps/frontend-pwa:** make sure that repsonded at date is loaded correctly for submitted responses ([ed0acda](https://github.com/uzh-bf/klicker-uzh/commit/ed0acda4fcd698e1ac99bcda5dbcae1fea7df6d7))
* **packages/graphql:** ensure that only course re-assignment is blocked for non-admins on course ([933c977](https://github.com/uzh-bf/klicker-uzh/commit/933c97781044ecf7d431112679407ecf211ed267))
* **packages/graphql:** make sure that live quiz pins are modified only in the required cases ([#4925](https://github.com/uzh-bf/klicker-uzh/issues/4925)) ([0426a40](https://github.com/uzh-bf/klicker-uzh/commit/0426a401611a9c489f85ac61a9f4abec8a7f4189))
* **packages/shared-components:** correctly validate case study case status on response loading ([07cf502](https://github.com/uzh-bf/klicker-uzh/commit/07cf502852042fd9595696d73199892abfccd1f4))

## [3.4.0-alpha.15](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.14...v3.4.0-alpha.15) (2025-09-16)


### Bug Fixes

* **apps/frontend-pwa:** resolve validation issues for selection questions with partially missing responses ([c32a38d](https://github.com/uzh-bf/klicker-uzh/commit/c32a38d8718537e8cafc99bc6ef86d6c30d12efd))
* **cypress:** change the existing assessment test case to cover pin-protected quizzes instead ([#4922](https://github.com/uzh-bf/klicker-uzh/issues/4922)) ([447e7e9](https://github.com/uzh-bf/klicker-uzh/commit/447e7e945798ce61356c4f57a9cd9e08cc36dea9))

## [3.4.0-alpha.14](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.13...v3.4.0-alpha.14) (2025-09-16)


### Bug Fixes

* **apps/frontend-manage:** show correct tooltips when hovering over one-dimensional scatter plot items (case study evaluation) ([47b6997](https://github.com/uzh-bf/klicker-uzh/commit/47b69971c893285c7fe3d86bfb4df6df336d6b41))
* **packages/util:** ensure that cache results are correctly loaded for selection and case study questions ([8950660](https://github.com/uzh-bf/klicker-uzh/commit/8950660bef8f5b6a0b7ab81ecf3e772f96fde5d4))
* treat cleared answers for selection questions as missing answers ([#4919](https://github.com/uzh-bf/klicker-uzh/issues/4919)) ([cbb661b](https://github.com/uzh-bf/klicker-uzh/commit/cbb661bc258ade030bec385aa25a4d2327194b3c))


### Enhancements

* **apps/frontend-manage:** add possibility to show complete live quiz qr modal on evaluation ([#4921](https://github.com/uzh-bf/klicker-uzh/issues/4921)) ([22587e4](https://github.com/uzh-bf/klicker-uzh/commit/22587e4b75120b88fdd38b4329716dd8836b6c7d))

## [3.4.0-alpha.13](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.12...v3.4.0-alpha.13) (2025-09-16)


### Bug Fixes

* **deploy:** add http to hatchet prod service url ([a4317e8](https://github.com/uzh-bf/klicker-uzh/commit/a4317e8a8fe1f7335cfd45413521240c8709ba47))
* **deploy:** make sure general worker gets the DB url ([af0b2fe](https://github.com/uzh-bf/klicker-uzh/commit/af0b2fe29311ab18a79ce595cb6d7eaabbe59e5c))

## [3.4.0-alpha.12](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.11...v3.4.0-alpha.12) (2025-09-15)


### Features

* implement initial assessment-readiness ([#4874](https://github.com/uzh-bf/klicker-uzh/issues/4874)) ([0dff544](https://github.com/uzh-bf/klicker-uzh/commit/0dff5442752b1c4ec0adea2d0eaf53bca8c1fc7b))


### Bug Fixes

* **packages/graphql:** correctly skip invalid submissions for case study question in assessment live quiz response aggregation ([#4915](https://github.com/uzh-bf/klicker-uzh/issues/4915)) ([548ef32](https://github.com/uzh-bf/klicker-uzh/commit/548ef320af229c75fcafd73d35536050a73e94e0))


### Enhancements

* **apps/auth:** improve authentication workflow including participant invitations and SSO ([#4916](https://github.com/uzh-bf/klicker-uzh/issues/4916)) ([41a4359](https://github.com/uzh-bf/klicker-uzh/commit/41a435961ef2a45f38d73e9c060f03f0667f82c6))

## [3.4.0-alpha.11](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.10...v3.4.0-alpha.11) (2025-09-15)


### Bug Fixes

* **apps/frontend-pwa:** validate loaded temporarily stored responses before enabling submission ([c56bc56](https://github.com/uzh-bf/klicker-uzh/commit/c56bc5614de819a0fbb57738dc150277b549e664))
* **packages/graphql:** return uzh affiliation email for eduid accounts if available ([c265545](https://github.com/uzh-bf/klicker-uzh/commit/c26554510b7f9d89a5cb1e729ee753681a04c363))

## [3.4.0-alpha.10](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.9...v3.4.0-alpha.10) (2025-09-15)


### Bug Fixes

* **packages/graphql:** last fixes for email_isSSOAccount in LTI login ([56033ca](https://github.com/uzh-bf/klicker-uzh/commit/56033ca68a6e4e06db768b23fbb009f0aecf02c0))

## [3.4.0-alpha.9](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.8...v3.4.0-alpha.9) (2025-09-15)


### Bug Fixes

* BOM issue in invitations ([ae22fc7](https://github.com/uzh-bf/klicker-uzh/commit/ae22fc7d1266b7203967691c73eed23c51a8a43b))
* **deploy:** redis pass from assessment linked to normal ([7718172](https://github.com/uzh-bf/klicker-uzh/commit/771817221827b96c9ab49b6232f6bbfcff63ab35))
* **deploy:** wrong cache connected to assessment ([a360a24](https://github.com/uzh-bf/klicker-uzh/commit/a360a24797f2142835dc6633ca02ec9f5a81f98c))
* **packages/graphql:** ensure that cache keys are cleared correctly on assessment live quiz reset ([03c0706](https://github.com/uzh-bf/klicker-uzh/commit/03c0706304df18e5bf51736b5d058b3023eb3303))
* relax SSO unique constraint ([#4914](https://github.com/uzh-bf/klicker-uzh/issues/4914)) ([bc6b5e6](https://github.com/uzh-bf/klicker-uzh/commit/bc6b5e6133825bfcd4167e55d52ad3295c949698))
* usage of new combined unique constraint on email_isSSOAccount ([4161bc2](https://github.com/uzh-bf/klicker-uzh/commit/4161bc2d1bb19fcbab54edc31ae3c7ed6956ab9b))

## [3.4.0-alpha.8](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.7...v3.4.0-alpha.8) (2025-09-15)


### Bug Fixes

* remove conflicting uniqueness constraint on user account table ([1cb71d1](https://github.com/uzh-bf/klicker-uzh/commit/1cb71d142bb3f227b0c84c8fdfa5d0ef904aa98e))

## [3.4.0-alpha.7](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.6...v3.4.0-alpha.7) (2025-09-15)


### Bug Fixes

* change api domain for assessment pwa ([b21c2a4](https://github.com/uzh-bf/klicker-uzh/commit/b21c2a46c7884164759c027b9b02587205eccd14))


### Enhancements

* distinguish between redis cache for regular and assessment live quizzes ([#4913](https://github.com/uzh-bf/klicker-uzh/issues/4913)) ([72e0d41](https://github.com/uzh-bf/klicker-uzh/commit/72e0d418a2ce4434be5bcf78820a473d27142896))

## [3.4.0-alpha.6](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.5...v3.4.0-alpha.6) (2025-09-15)


### Features

* add Edu-ID authentication for students through auth app ([#4873](https://github.com/uzh-bf/klicker-uzh/issues/4873)) ([a7a6dd4](https://github.com/uzh-bf/klicker-uzh/commit/a7a6dd4f5c4ffafd9b0159cb91d88cad5b21cff5))
* add new processor for student assessment responses ([#4893](https://github.com/uzh-bf/klicker-uzh/issues/4893)) ([d6b90ab](https://github.com/uzh-bf/klicker-uzh/commit/d6b90abab428e65579a91a26fd1f17d3cee62b56))
* implement participant invitations and automated resolving on login and with import script ([#4883](https://github.com/uzh-bf/klicker-uzh/issues/4883)) ([1af42b2](https://github.com/uzh-bf/klicker-uzh/commit/1af42b298fcf944e820a5aec91e337eef65df6e5))


### Bug Fixes

* add util and prisma copy to dockerfile of lti and response processor ([ada322a](https://github.com/uzh-bf/klicker-uzh/commit/ada322a3fe3fcab8e73318ebcb05f6aef14928ba))
* **apps/auth:** allow qa domain for student assessment redirect ([0125992](https://github.com/uzh-bf/klicker-uzh/commit/0125992b23506f7bc9ee8659222c981199ed5b15))
* **apps/auth:** potential issue if not [@uzh](https://github.com/uzh).ch as primary affiliation, issue with cookie prefixes (secure) ([751d21b](https://github.com/uzh-bf/klicker-uzh/commit/751d21b1e0d39897b99323eecd181d9769717488))
* **apps/auth:** seed invited users as isActive false (not on leaderboard) by default ([5dc10d8](https://github.com/uzh-bf/klicker-uzh/commit/5dc10d82aae6bbb9feac0cdf6937c259aae90d2d))
* **apps/frontend-manage:** ensure that audience view links to student assessment frontend on assessment live quizzes ([90db0fc](https://github.com/uzh-bf/klicker-uzh/commit/90db0fcde2fc42ae44c3356cb3e8dd2b5308b281))
* **apps/frontend-pwa:** automatically select last active block if no block is currently active in live quiz ([0ae18a8](https://github.com/uzh-bf/klicker-uzh/commit/0ae18a81be29195ad9aa40f96e7f056ab45565c3))
* **apps/frontend-pwa:** ensure that UI does not jump back to first block on submission of final block response ([905d238](https://github.com/uzh-bf/klicker-uzh/commit/905d238d5c8ba31c7f7258cd8be570a34c288492))
* **apps/frontend-pwa:** fix layout issue with notification buttons on student app home ([3d00c3b](https://github.com/uzh-bf/klicker-uzh/commit/3d00c3b4dedbaca1b95719a2a7d749418f300348))
* **apps/frontend-pwa:** resolve issue that server-side redirect uses window properties ([e60103e](https://github.com/uzh-bf/klicker-uzh/commit/e60103e2b042195b65752bcaa28ca81636d1c5e9))
* **apps/lti:** copy dependency files from deps stage ([c87d5e0](https://github.com/uzh-bf/klicker-uzh/commit/c87d5e085b06be14350f136dcfb7d70624388111))
* **apps/response-api:** add grading package to dockerfile ([c7cb66b](https://github.com/uzh-bf/klicker-uzh/commit/c7cb66b74aa3834bc217f8ceb6eb8a569ab1edb9))
* **apps/response-api:** consistency of prisma dist copy in dockerfile ([2e5bd11](https://github.com/uzh-bf/klicker-uzh/commit/2e5bd115f7b853559c76c264828a3cabfe354cf0))
* **apps/response-api:** make sure prisma is in deps ([75ad5ac](https://github.com/uzh-bf/klicker-uzh/commit/75ad5ace9b127a6362d75fc073c21cbc69043e4f))
* **ci:** resolve issues with graphql testing in ci environment ([#4910](https://github.com/uzh-bf/klicker-uzh/issues/4910)) ([f140489](https://github.com/uzh-bf/klicker-uzh/commit/f140489062625c9da3f6d8f71b618f3848021a15))
* CORS for response-api in .env.example needs port 3001 ([d8d7d26](https://github.com/uzh-bf/klicker-uzh/commit/d8d7d263badbc25de71ecef888fc024272252d3d))
* cypress token script should check for hatchet lite v0.73.1 ([1e96c45](https://github.com/uzh-bf/klicker-uzh/commit/1e96c45bbeef9cb8374e50d36f337e0a1fe23edf))
* **cypress:** createCourse without pin in assessment mode ([bd6452c](https://github.com/uzh-bf/klicker-uzh/commit/bd6452c95804e354d1162d04a9e663bf3e454b49))
* ensure that scheduled publication tasks are cancelled on course deletion and add migration script for transfer from cronjobs to hatchet ([#4908](https://github.com/uzh-bf/klicker-uzh/issues/4908)) ([7659057](https://github.com/uzh-bf/klicker-uzh/commit/7659057de18ae59289a104831fc053090bf0365c))
* **packages/graphql:** make sure that assessment courses are seeded without pin ([2dd4709](https://github.com/uzh-bf/klicker-uzh/commit/2dd470940e8a52c976c2263518dab6a2564bc6bd))
* **packages/prisma:** add engineType to prisma settings ([95bc3f9](https://github.com/uzh-bf/klicker-uzh/commit/95bc3f9120db92e962a97083cf68736439dd1fda))
* response api URL for staging, deployment config updates ([51793e3](https://github.com/uzh-bf/klicker-uzh/commit/51793e3bd07c7fe260bf9dbf577e8ee64361cba3))
* restart script response processor entry ([f86c884](https://github.com/uzh-bf/klicker-uzh/commit/f86c8846ff979b95b2f28e57da79d1048bf6e93e))
* **testing:** authType must be SSO for assessment-enabled courses ([17c2762](https://github.com/uzh-bf/klicker-uzh/commit/17c2762326c2b00cbda212ba9260815cf8ad4aa4))
* update deployment workflows and dockerfiles for assessment staging deployment ([6100c17](https://github.com/uzh-bf/klicker-uzh/commit/6100c17f32515eadab77319438b9661ee879f3d8))


### Deployment

* chart preparations for two-instance deployment ([041fcfc](https://github.com/uzh-bf/klicker-uzh/commit/041fcfc97ca10de3bf5c41ac5badebd1096a607b))


### Refactors

* migrate from jsonwebtoken to jose ([#4871](https://github.com/uzh-bf/klicker-uzh/issues/4871)) ([81d33b7](https://github.com/uzh-bf/klicker-uzh/commit/81d33b724a00e59f9c1ff25654d6016f872cf94c))


### Enhancements

* add the possibility to reset assessment live quizzes ([#4904](https://github.com/uzh-bf/klicker-uzh/issues/4904)) ([e6936dd](https://github.com/uzh-bf/klicker-uzh/commit/e6936ddfa0dd5d5ee3e491e49e87177398c5ee35))
* add validation of student responses in assessment mode through correlation key ([#4895](https://github.com/uzh-bf/klicker-uzh/issues/4895)) ([a457b17](https://github.com/uzh-bf/klicker-uzh/commit/a457b1773f031dc656020f3d8c800ba374a18ae4))
* **apps/hatchet-worker-response-processor:** add student response validation to processors ([#4898](https://github.com/uzh-bf/klicker-uzh/issues/4898)) ([b0a11cf](https://github.com/uzh-bf/klicker-uzh/commit/b0a11cf8909614585c221f6575a5c09de2cf819f))
* correctly display errors from response-api in student frontend and resolve race conditions ([#4899](https://github.com/uzh-bf/klicker-uzh/issues/4899)) ([e7e5725](https://github.com/uzh-bf/klicker-uzh/commit/e7e5725c5770442552e634aea36aa72f27afb7d0))
* correctly redirect student between regular and assessment PWA depending on live quiz assignment ([#4907](https://github.com/uzh-bf/klicker-uzh/issues/4907)) ([7b05917](https://github.com/uzh-bf/klicker-uzh/commit/7b05917917ff78731e8c2ffd3a944a45ebb28f50))
* **deploy:** configurations for full staging deployment, fixes in dockerfiles and dependencies ([1c96e87](https://github.com/uzh-bf/klicker-uzh/commit/1c96e87bfc94199394b523fa737bd3c4ea1eb435))
* ensure that only assessment course participants can access assessment live quizzes ([#4911](https://github.com/uzh-bf/klicker-uzh/issues/4911)) ([baa104a](https://github.com/uzh-bf/klicker-uzh/commit/baa104a12e39cad019192886c3d582a3f901d22d))
* improve frontend components of assessment application and hide irrelevant parts ([#4896](https://github.com/uzh-bf/klicker-uzh/issues/4896)) ([f1434df](https://github.com/uzh-bf/klicker-uzh/commit/f1434df2ba770f461248fab20df231fcf6cb1d49))
* improve stability of student eduid login ([#4905](https://github.com/uzh-bf/klicker-uzh/issues/4905)) ([cef8f2a](https://github.com/uzh-bf/klicker-uzh/commit/cef8f2a2a032dae274a738a9d63508ce70ec31ef))
* migrate cronjobs and scheduled tasks to new hatchet-based setup, improve scripting and cypress setup, migrate to vitest, dependency upgrades ([#4755](https://github.com/uzh-bf/klicker-uzh/issues/4755)) ([05ae21a](https://github.com/uzh-bf/klicker-uzh/commit/05ae21a49fc65df83dc7ef38ee5455ec0e9667e5))
* re-compute instance results on block closure asynchronously based on cache or database data ([#4902](https://github.com/uzh-bf/klicker-uzh/issues/4902)) ([2105176](https://github.com/uzh-bf/klicker-uzh/commit/2105176b8ecaf5e51d64b9cce2410a335a736f1c))
* validate participant login and course participation rigorously in response-api and assessment processor ([#4912](https://github.com/uzh-bf/klicker-uzh/issues/4912)) ([0f45697](https://github.com/uzh-bf/klicker-uzh/commit/0f456977b696e6933d637eadd6ee3778eb07cd42))

## [3.4.0-alpha.5](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.4...v3.4.0-alpha.5) (2025-09-11)


### Bug Fixes

* **apps/frontend-pwa:** ensure that course leaderboard join button is displayed correctly for long course names ([26ae99a](https://github.com/uzh-bf/klicker-uzh/commit/26ae99aedb13ede9fa1de540a1f8654c9de3f32b))
* **apps/frontend-pwa:** resolve issue where locale lead to redirect on student application home ([ee622be](https://github.com/uzh-bf/klicker-uzh/commit/ee622be41608b9e9e8a09ae471bc4d14d2c070cf))
* **cypress:** resolve cypress testing issues caused by erroneous typescript configuration ([#4889](https://github.com/uzh-bf/klicker-uzh/issues/4889)) ([b05436b](https://github.com/uzh-bf/klicker-uzh/commit/b05436bb796fbd8fa15d51948d91d77beb066b62))
* **packages/graphql:** make sure lecturer join link displays shared and owned live quizzes ([#4891](https://github.com/uzh-bf/klicker-uzh/issues/4891)) ([9d125dd](https://github.com/uzh-bf/klicker-uzh/commit/9d125ddd07d788b7a76accc8eb61472ff024e6d5))
* **packages/graphql:** make sure that archived courses are also listed on activity list course filter ([9def97e](https://github.com/uzh-bf/klicker-uzh/commit/9def97e176df58e168a890c0771510f4c92968f6))


### Enhancements

* add possibility to delete own comments on objects ([#4892](https://github.com/uzh-bf/klicker-uzh/issues/4892)) ([a475840](https://github.com/uzh-bf/klicker-uzh/commit/a4758400ee51a3c7f945ae35f26ddcfbc1645835))
* **apps/frontend-pwa:** automatically save student responses every 10 seconds to localforage ([#4890](https://github.com/uzh-bf/klicker-uzh/issues/4890)) ([a1837e9](https://github.com/uzh-bf/klicker-uzh/commit/a1837e97b98da1482e49826846b8b6fe52e24cb8))

## [3.4.0-alpha.4](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.3...v3.4.0-alpha.4) (2025-09-09)


### Features

* add possibility for students to navigate back to answered questions during live quiz ([#4884](https://github.com/uzh-bf/klicker-uzh/issues/4884)) ([9213bce](https://github.com/uzh-bf/klicker-uzh/commit/9213bceb1bdafa1531205c3ac6f4f514cbc90fd7))


### Bug Fixes

* **apps/frontend-pwa:** only show confetti explosion when submitting an answer to the last question of a gamified live quiz block ([b350b23](https://github.com/uzh-bf/klicker-uzh/commit/b350b23ac93aa5b982016a132ce6a7a905a51ae0))


### Documentation

* **apps/frontend-pwa:** update student documentation with new screen shots and updated descriptions of application functionalities ([#4886](https://github.com/uzh-bf/klicker-uzh/issues/4886)) ([26b7910](https://github.com/uzh-bf/klicker-uzh/commit/26b791024bbaa41dfd02c3df9ee3fa8abe2e23d5))

## [3.4.0-alpha.3](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.2...v3.4.0-alpha.3) (2025-09-07)

## [3.4.0-alpha.2](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.1...v3.4.0-alpha.2) (2025-09-07)


### Bug Fixes

* **packages/graphql:** ensure that direct permissions of activities are revoked correctly on soft deletion ([#4882](https://github.com/uzh-bf/klicker-uzh/issues/4882)) ([dad3784](https://github.com/uzh-bf/klicker-uzh/commit/dad378474d545edfdce14320987e440560c5c0f2))

## [3.4.0-alpha.1](https://github.com/uzh-bf/klicker-uzh/compare/v3.4.0-alpha.0...v3.4.0-alpha.1) (2025-09-07)


### Deployment

* update values for hatchet production deployment ([aa4a367](https://github.com/uzh-bf/klicker-uzh/commit/aa4a3676e377b54a5c64e4ae86887a4a277d8769))

## [3.4.0-alpha.0](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.2...v3.4.0-alpha.0) (2025-09-07)


### Features

* introduce possibility to choose PIN protection for live quizzes ([#4870](https://github.com/uzh-bf/klicker-uzh/issues/4870)) ([d9510cb](https://github.com/uzh-bf/klicker-uzh/commit/d9510cbcc0b92ceb6b379980dd70d91e769ad092))


### Bug Fixes

* **apps/frontend-manage:** ensure that course selection is not blocked when duplicating assessment live quiz ([7b1db69](https://github.com/uzh-bf/klicker-uzh/commit/7b1db698b9a5e16b6833cc473ee651e7a957a433))
* make sure that activity batch operations respect constraints for activity removal from assessment courses ([#4876](https://github.com/uzh-bf/klicker-uzh/issues/4876)) ([04913cc](https://github.com/uzh-bf/klicker-uzh/commit/04913ccd7e404bf79fc1f8a56ff6c195fe464108))
* **packages/graphql:** make sure that entire histogram bar is covered by case study likert criterion solution illustration ([#4869](https://github.com/uzh-bf/klicker-uzh/issues/4869)) ([9ea5b37](https://github.com/uzh-bf/klicker-uzh/commit/9ea5b37821f54935395a6d31b195fe1c5fb92126))


### Enhancements

* add hatchet infrastructure (initial deployments for hatchet-ha, hatchet-lite for local development), add initial response-api and response-processor worker based on hatchet ([#4839](https://github.com/uzh-bf/klicker-uzh/issues/4839)) ([5802509](https://github.com/uzh-bf/klicker-uzh/commit/580250949d4be51b4307df3ca3ad28dccc28b1ee))
* ensure uniqueness of live quiz assessment pins through retries and improve UX of assessment quizzes ([#4878](https://github.com/uzh-bf/klicker-uzh/issues/4878)) ([df1db29](https://github.com/uzh-bf/klicker-uzh/commit/df1db29917173bcf1bf071a391e868ba7ea68343))
* extend cases handled in gamified live quiz settings with logged in users ([#4856](https://github.com/uzh-bf/klicker-uzh/issues/4856)) ([b0d0b64](https://github.com/uzh-bf/klicker-uzh/commit/b0d0b64c5c0397e72a8b8b05164136789fa2cdc8))
* restrict the available actions in connection with aborting, deleting or re-assigning assessment live quizzes ([#4875](https://github.com/uzh-bf/klicker-uzh/issues/4875)) ([c9d8edc](https://github.com/uzh-bf/klicker-uzh/commit/c9d8edc5fe19fad5dd317b93196670a21db2a06a))

### [3.3.2](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.1...v3.3.2) (2025-08-29)


### Bug Fixes

* **apps/frontend-pwa:** avoid errors for overviews with missing activities ([5f39264](https://github.com/uzh-bf/klicker-uzh/commit/5f392644e643f099676056bd86bca40b1cfcb434))
* block the deletion of assessment courses ([#4865](https://github.com/uzh-bf/klicker-uzh/issues/4865)) ([d7a5244](https://github.com/uzh-bf/klicker-uzh/commit/d7a52446afb140791df75f01f12516ab6ecc6508))
* **packages/prisma:** fix formula parsing and update flashcards sets for BF1 ([#4826](https://github.com/uzh-bf/klicker-uzh/issues/4826)) ([16536f1](https://github.com/uzh-bf/klicker-uzh/commit/16536f173c88fb60a349f9373c69293b5640a57d))


### Refactors

* **apps/frontend-pwa:** simplify student documentation setup and make it course-independent ([#4864](https://github.com/uzh-bf/klicker-uzh/issues/4864)) ([6113e81](https://github.com/uzh-bf/klicker-uzh/commit/6113e8155269b1bb31d0b268cf4f375d2b48e1e2))
* eliminate all unnecessary refetches in all frontends and replace them with proper cache updates ([#4861](https://github.com/uzh-bf/klicker-uzh/issues/4861)) ([bcad977](https://github.com/uzh-bf/klicker-uzh/commit/bcad977e3b789b26afa2b5a2b38effe353ade4e6))
* update prisma to separate adapter-based approach without rust middleware ([#4853](https://github.com/uzh-bf/klicker-uzh/issues/4853)) ([3155e9a](https://github.com/uzh-bf/klicker-uzh/commit/3155e9aef30e036c3df3cb7a80bbf50b31850651))


### Enhancements

* add dedicated error page that handles server side errors and fix errors on activity overviews ([#4862](https://github.com/uzh-bf/klicker-uzh/issues/4862)) ([cb6396c](https://github.com/uzh-bf/klicker-uzh/commit/cb6396c0b6b3a4c4f8d4a67bb21b10b6b3a9dca0))
* **frontend-manage:** show activity owner in activity details modal information section ([15f7c23](https://github.com/uzh-bf/klicker-uzh/commit/15f7c2333b1187cad5ed71363a68027f4fe810fa))
* show countdown on evaluation results cover for active live quiz blocks ([#4860](https://github.com/uzh-bf/klicker-uzh/issues/4860)) ([defad8b](https://github.com/uzh-bf/klicker-uzh/commit/defad8b21fde158921d52237c3d4cc2eb79b8b57))

### [3.3.1](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0...v3.3.1) (2025-08-25)


### Bug Fixes

* **apps/frontend-manage:** ensure that element edit modal is not closed on element status change ([#4859](https://github.com/uzh-bf/klicker-uzh/issues/4859)) ([6a44ac2](https://github.com/uzh-bf/klicker-uzh/commit/6a44ac2a1ff1bfd6ee26db0b4f4f8cd765b6229c))
* **apps/frontend-manage:** ensure that reset time days are loaded correctly during practice quiz editing ([6c3555e](https://github.com/uzh-bf/klicker-uzh/commit/6c3555ea7b79a0dcd83435b07e5df00ed57c8425))
* **apps/frontend-pwa:** resolve broken image links on student docs ([f82994b](https://github.com/uzh-bf/klicker-uzh/commit/f82994b2bfcc54990a26f1a0fcb9789a502cba3d))
* **apps/lti:** ensure that lti service does not crash on request domain error ([ab37737](https://github.com/uzh-bf/klicker-uzh/commit/ab3773711bc98f20e206962c4313e6c7f0da18b3))
* **ci:** change name of v2 response processor workflows ([b9932c6](https://github.com/uzh-bf/klicker-uzh/commit/b9932c6b26a0f2b40275bf9b374f33bd12b8385a))
* **ci:** update function apps deployment workflows ([b5a1751](https://github.com/uzh-bf/klicker-uzh/commit/b5a1751d3d7ec34d6b4ce6dff66d56e8edf4e84e))
* **packages/graphql:** ensure that correct number of leaderboard entries is shown when aborting live quiz ([afde000](https://github.com/uzh-bf/klicker-uzh/commit/afde000ced43ef02f21c587bcee7b8f096b03419))


### Enhancements

* **apps/docs:** add grading logic description for selection questions and case studies ([#4857](https://github.com/uzh-bf/klicker-uzh/issues/4857)) ([449d428](https://github.com/uzh-bf/klicker-uzh/commit/449d428c018911cbb27b8adcfe3bdd5d29c5884f))
* **apps/frontend-manage:** hide the sample solution and explanation on live quiz evaluations while the block is active ([#4858](https://github.com/uzh-bf/klicker-uzh/issues/4858)) ([f575f31](https://github.com/uzh-bf/klicker-uzh/commit/f575f31693baa54e4468c1b91002d72ab95c92f9))
* hide results of active live quiz blocks in live quiz browser evaluations ([#4852](https://github.com/uzh-bf/klicker-uzh/issues/4852)) ([7ed2d26](https://github.com/uzh-bf/klicker-uzh/commit/7ed2d26a7d1c132c3c4348c509adfb877b1a4218))
* support additional gamification setting on live quiz templates ([#4851](https://github.com/uzh-bf/klicker-uzh/issues/4851)) ([5bde765](https://github.com/uzh-bf/klicker-uzh/commit/5bde76567b4e6147cb524c8873b2f31375fa5532))

## [3.3.0](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-rc.0...v3.3.0) (2025-08-20)


### Bug Fixes

* **apps/frontend-manage:** only validate course group formation deadline date if group creation is enabled ([f6a0340](https://github.com/uzh-bf/klicker-uzh/commit/f6a0340a851b64daff5416059226834e2a6c1344))
* **apps/frontend-manage:** resolve issues with cache updates on removal of own object permissions and other minor bugfixes ([#4850](https://github.com/uzh-bf/klicker-uzh/issues/4850)) ([bbfd8f7](https://github.com/uzh-bf/klicker-uzh/commit/bbfd8f7a8c5f6102488786cadfb62f05d9690945))
* ensure that course overview is accessible for all student users with gamification information blocked for non-participants ([#4847](https://github.com/uzh-bf/klicker-uzh/issues/4847)) ([069530d](https://github.com/uzh-bf/klicker-uzh/commit/069530dc9852f93f68a9df77e9593a3ec306e724))


### Enhancements

* support find shortcuts on overviews, illustrate course progress, fix deleted element edit operation availability ([#4848](https://github.com/uzh-bf/klicker-uzh/issues/4848)) ([101573a](https://github.com/uzh-bf/klicker-uzh/commit/101573a88d1672218f8e299deb009c9719ea409a))

## [3.3.0-rc.0](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.83...v3.3.0-rc.0) (2025-08-19)


### Features

* support gamified live quizzes without assignment to gamified course ([#4844](https://github.com/uzh-bf/klicker-uzh/issues/4844)) ([ad3a976](https://github.com/uzh-bf/klicker-uzh/commit/ad3a976b87973abf8dc6a9cc2454829fa08b95be))


### Bug Fixes

* **packages/shared-components:** make sure that quote and unnumbered list syntax in slate paragraph text is escaped on conversion to markdown ([#4845](https://github.com/uzh-bf/klicker-uzh/issues/4845)) ([84a35f8](https://github.com/uzh-bf/klicker-uzh/commit/84a35f87b8ce1a2e0ec40ac03da7dcc00971dccc))


### Enhancements

* add functionality to filter elements in library by activity usage ([#4841](https://github.com/uzh-bf/klicker-uzh/issues/4841)) ([374223e](https://github.com/uzh-bf/klicker-uzh/commit/374223e13e78cd9c417fe4c4cc62049a968fb1fd))
* **apps/docs:** add section on gamified live quiz usage without login ([#4846](https://github.com/uzh-bf/klicker-uzh/issues/4846)) ([6dbcc95](https://github.com/uzh-bf/klicker-uzh/commit/6dbcc9581e5ca2819099d0c362f879de86d0c108))
* **apps/frontend-manage:** add multiplier and review filters to element and activity lists ([#4843](https://github.com/uzh-bf/klicker-uzh/issues/4843)) ([168b92b](https://github.com/uzh-bf/klicker-uzh/commit/168b92be7f8922ced3936b6391d452f67a46b6b0))
* introduce database view and sorting for activity list ([#4842](https://github.com/uzh-bf/klicker-uzh/issues/4842)) ([1383ed4](https://github.com/uzh-bf/klicker-uzh/commit/1383ed4eb6f7e699f7bf6078e49ebc49230ff2da))

## [3.3.0-alpha.83](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.82...v3.3.0-alpha.83) (2025-08-17)


### Enhancements

* **apps/docs:** update documentation with new review and batch operation functionalities ([#4838](https://github.com/uzh-bf/klicker-uzh/issues/4838)) ([d92cdb7](https://github.com/uzh-bf/klicker-uzh/commit/d92cdb7ada77b96e904a5daf2b4199066d1e96a8))
* **apps/frontend-manage:** re-open activity details view after editing element in activity context ([#4840](https://github.com/uzh-bf/klicker-uzh/issues/4840)) ([5bbe314](https://github.com/uzh-bf/klicker-uzh/commit/5bbe3144a0fff313481a228af85e46f96360309a))

## [3.3.0-alpha.82](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.81...v3.3.0-alpha.82) (2025-08-12)


### Features

* add batch operations for activity list ([#4833](https://github.com/uzh-bf/klicker-uzh/issues/4833)) ([f79e0f5](https://github.com/uzh-bf/klicker-uzh/commit/f79e0f541695a6fa69d267a1e4a2f4e70e69a58c))
* implement batch operations on library view for elements ([#4829](https://github.com/uzh-bf/klicker-uzh/issues/4829)) ([8a4a4be](https://github.com/uzh-bf/klicker-uzh/commit/8a4a4be0548b9ccdf4fd357e33df81dd46e1ef65))
* introduce functionality to mark activities as reviewed ([#4828](https://github.com/uzh-bf/klicker-uzh/issues/4828)) ([576c3bd](https://github.com/uzh-bf/klicker-uzh/commit/576c3bdc53781cca4279b2d285b98f7c7546f3c5))


### Refactors

* introduce proper cache updates for different mutations in manage frontend for improved UX ([#4824](https://github.com/uzh-bf/klicker-uzh/issues/4824)) ([96585f0](https://github.com/uzh-bf/klicker-uzh/commit/96585f0ef8ab0d2c89f2e25140fceb5d1be13509))


### Enhancements

* correctly handle scheduled practice quizzes for activity batch operations and improve UX ([#4837](https://github.com/uzh-bf/klicker-uzh/issues/4837)) ([a2ce821](https://github.com/uzh-bf/klicker-uzh/commit/a2ce82109d9b59f1eeeeb2c9b1a28a029c983a4a))
* update activity details view with table overview and activity comments section ([#4827](https://github.com/uzh-bf/klicker-uzh/issues/4827)) ([c8ec82b](https://github.com/uzh-bf/klicker-uzh/commit/c8ec82b15e33dde7a85861baa7948ca15d8307b9))

## [3.3.0-alpha.81](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.80...v3.3.0-alpha.81) (2025-08-07)


### Bug Fixes

* **apps/frontend-manage:** make sure that element library filters are stored in new variable to avoid conflicts ([7ed270c](https://github.com/uzh-bf/klicker-uzh/commit/7ed270c9895c1351b66890c7962ac9223b55d611))
* **packages/graphql:** only consider accessible tags when filtering element list content for untagged elements ([e5dfb6b](https://github.com/uzh-bf/klicker-uzh/commit/e5dfb6b49de439183333f97a64ac2afed659e013))


### Enhancements

* **apps/docs:** add documentation page dedicated to element updates in activities ([#4823](https://github.com/uzh-bf/klicker-uzh/issues/4823)) ([fca3983](https://github.com/uzh-bf/klicker-uzh/commit/fca398395f17b523caa4b19ae60852141a32d70e))
* **apps/docs:** update documentation of power point integration and core concepts ([#4825](https://github.com/uzh-bf/klicker-uzh/issues/4825)) ([ac13f57](https://github.com/uzh-bf/klicker-uzh/commit/ac13f576d44d7840b301d868355585ab2a3433c7))
* migrate activity list filtering and searching to backend and introduce pagination ([#4821](https://github.com/uzh-bf/klicker-uzh/issues/4821)) ([4864d40](https://github.com/uzh-bf/klicker-uzh/commit/4864d40f045e677f384457c185b2b51a72196680))
* migrate element list filtering and searching to backend and introduce pagination ([#4822](https://github.com/uzh-bf/klicker-uzh/issues/4822)) ([a7b5b00](https://github.com/uzh-bf/klicker-uzh/commit/a7b5b00e07ecd8d8cc9af79bb4adef60ceee218f))

## [3.3.0-alpha.80](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.79...v3.3.0-alpha.80) (2025-08-03)


### Enhancements

* add flags for gamification and assessment on courses and activities (incl. migration, restrictions, UI components) ([#4819](https://github.com/uzh-bf/klicker-uzh/issues/4819)) ([bb7fb5f](https://github.com/uzh-bf/klicker-uzh/commit/bb7fb5f6816f073a68c3cd3061337324b011e55d))
* **apps/docs:** update documentation of LTI integration with new functionalities ([#4820](https://github.com/uzh-bf/klicker-uzh/issues/4820)) ([3ce24dd](https://github.com/uzh-bf/klicker-uzh/commit/3ce24ddeaa00df67a65bf83bb33084191ba871a6))

## [3.3.0-alpha.79](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.78...v3.3.0-alpha.79) (2025-08-03)


### Features

* add possibility to set course language and update all student-facing links to respect this language (if defined) ([#4818](https://github.com/uzh-bf/klicker-uzh/issues/4818)) ([ae40b71](https://github.com/uzh-bf/klicker-uzh/commit/ae40b71242cc7b84b14c5e6c28102ab0fb504a3d))


### Bug Fixes

* **apps/frontend-*:** ensure that locale is correctly handled for redirects and evaluation links ([#4816](https://github.com/uzh-bf/klicker-uzh/issues/4816)) ([c1484a7](https://github.com/uzh-bf/klicker-uzh/commit/c1484a72f6832f343fe07cd82a5fb1bd870a1969))
* **apps/frontend-manage:** make sure to show element edit content recovery modal also on title click ([#4817](https://github.com/uzh-bf/klicker-uzh/issues/4817)) ([3b8df5b](https://github.com/uzh-bf/klicker-uzh/commit/3b8df5bc0e17f4c25f499f607308ede71582df22))
* **apps/olat-api:** make sure that permissions on course are correctly validated during OLAT API request ([#4815](https://github.com/uzh-bf/klicker-uzh/issues/4815)) ([267bd07](https://github.com/uzh-bf/klicker-uzh/commit/267bd07a95543eb1d8d23acd0f0cd2291d4aacb2))


### Enhancements

* **apps/frontend-manage:** extend activity details with student preview and gamification information ([#4806](https://github.com/uzh-bf/klicker-uzh/issues/4806)) ([4b05d3b](https://github.com/uzh-bf/klicker-uzh/commit/4b05d3b63b4d86a808230aa0e12100d09c9b4f29))

## [3.3.0-alpha.78](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.77...v3.3.0-alpha.78) (2025-07-31)


### Features

* add new calendar view for course activities ([#4804](https://github.com/uzh-bf/klicker-uzh/issues/4804)) ([e49a08c](https://github.com/uzh-bf/klicker-uzh/commit/e49a08c73f8ae115edcc19ebc6a63dfc88c0df86))


### Bug Fixes

* **apps/frontend-manage:** add correct dependencies to dnd drop context to avoid loosing stack or block metadata ([#4812](https://github.com/uzh-bf/klicker-uzh/issues/4812)) ([f30c65c](https://github.com/uzh-bf/klicker-uzh/commit/f30c65c879fdf55d3fcae5a4001624992e97cceb))
* **packages/prisma:** update seed of group activity decisions to be consistent with new choices response structure ([1094258](https://github.com/uzh-bf/klicker-uzh/commit/10942583e1dde5c4fec5f9585eeb31e8d393708d))
* resolve typing issues with next-intl based translations across frontend apps ([#4803](https://github.com/uzh-bf/klicker-uzh/issues/4803)) ([5c989a4](https://github.com/uzh-bf/klicker-uzh/commit/5c989a41371fc57644502ced311f51fec4787c7e))


### Enhancements

* allow disabling gamification and group creation as long as no activities were assigned to the course and no participant groups created ([#4802](https://github.com/uzh-bf/klicker-uzh/issues/4802)) ([adc8b4f](https://github.com/uzh-bf/klicker-uzh/commit/adc8b4f67530ae4bfe15e17228e28b030260e2df))
* **apps/control-frontend:** change login method for frontend-control to Edu-ID ([#4807](https://github.com/uzh-bf/klicker-uzh/issues/4807)) ([bd96045](https://github.com/uzh-bf/klicker-uzh/commit/bd96045f0b0680cb0dab1d54c008e30a9e2612d7))
* **apps/docs:** introduce documentation on participant group management and update group activity documentation ([#4810](https://github.com/uzh-bf/klicker-uzh/issues/4810)) ([f28ecb1](https://github.com/uzh-bf/klicker-uzh/commit/f28ecb173dffc228c01fc94ebd4f4de750707d38))
* **apps/docs:** rework documentation for answer collections, live quiz and live q&a ([#4805](https://github.com/uzh-bf/klicker-uzh/issues/4805)) ([cbf945f](https://github.com/uzh-bf/klicker-uzh/commit/cbf945f976079792b68108f09a70609a647aefa0))
* **apps/docs:** update documentation for microlearnings and practice quizzes ([#4809](https://github.com/uzh-bf/klicker-uzh/issues/4809)) ([3bb11eb](https://github.com/uzh-bf/klicker-uzh/commit/3bb11ebc650e609b4c72dfd7833ace21dead2c4c))
* **apps/frontend-manage:** allow to choose language of live quiz embedding links ([#4811](https://github.com/uzh-bf/klicker-uzh/issues/4811)) ([00a5f29](https://github.com/uzh-bf/klicker-uzh/commit/00a5f2927ad83f9676bae400a490f36edf25e7a5))

## [3.3.0-alpha.77](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.76...v3.3.0-alpha.77) (2025-07-25)


### Bug Fixes

* **apps/frontend-pwa:** make sure lti-token is properly removed after setting participant token cookie ([#4801](https://github.com/uzh-bf/klicker-uzh/issues/4801)) ([4b6faa8](https://github.com/uzh-bf/klicker-uzh/commit/4b6faa8835fc8a3f02c608aa452a41ec4e80396e))


### Refactors

* separate query for activity details view and embedding modals from activity list ([#4799](https://github.com/uzh-bf/klicker-uzh/issues/4799)) ([93ef543](https://github.com/uzh-bf/klicker-uzh/commit/93ef543c6e014e5db45c9a2aee1acb6759e5d717))

## [3.3.0-alpha.76](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.75...v3.3.0-alpha.76) (2025-07-24)


### Bug Fixes

* **apps/auth:** ensure that institutional affiliations are created correctly on first login ([#4798](https://github.com/uzh-bf/klicker-uzh/issues/4798)) ([abc6045](https://github.com/uzh-bf/klicker-uzh/commit/abc60459005c8901481a5ec09a54b7b56de228c0))


### Enhancements

* **apps/olat-api:** update OLAT API with new structure for activity overview ([#4796](https://github.com/uzh-bf/klicker-uzh/issues/4796)) ([7a2fed0](https://github.com/uzh-bf/klicker-uzh/commit/7a2fed04b16d85c42b24ee6830c0f30228ae473a))

## [3.3.0-alpha.75](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.74...v3.3.0-alpha.75) (2025-07-23)


### Bug Fixes

* **apps/frontend-manage:** make sure to show correct tooltip when hovering over scatter plot items on case study evaluation ([#4790](https://github.com/uzh-bf/klicker-uzh/issues/4790)) ([a8f104a](https://github.com/uzh-bf/klicker-uzh/commit/a8f104a8f1a4c155b7c64a6fdc07708f4751b68b))
* **apps/func-incoming-responses:** make sure CORS expects https for local development ([a18849f](https://github.com/uzh-bf/klicker-uzh/commit/a18849fdc78e547cf0ac9888753bd6fc881c050d))
* update database user to new username across entire app to be consistent with new development setup ([#4791](https://github.com/uzh-bf/klicker-uzh/issues/4791)) ([1fa4b5b](https://github.com/uzh-bf/klicker-uzh/commit/1fa4b5bf487558caaeebacc24be62dfa7b1758c8))


### Enhancements

* extend choices answer representation ([#4598](https://github.com/uzh-bf/klicker-uzh/issues/4598)) ([a025314](https://github.com/uzh-bf/klicker-uzh/commit/a025314b91c808099f1e8cfd112d15d81fd6a665))

## [3.3.0-alpha.74](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.73...v3.3.0-alpha.74) (2025-07-20)


### Features

* add possibility to update elements to latest versions in activity editor ([#4786](https://github.com/uzh-bf/klicker-uzh/issues/4786)) ([03706f2](https://github.com/uzh-bf/klicker-uzh/commit/03706f26e15b875b33a90cd0566200acf81e202c))


### Build and CI

* adjust claude code review workflow ([06e8477](https://github.com/uzh-bf/klicker-uzh/commit/06e84776dda3f384c4a423f4e2bba05dd0e70e1c))


### Enhancements

* correctly update, load and display if an activity contains oudated element instances ([#4789](https://github.com/uzh-bf/klicker-uzh/issues/4789)) ([0d3beb7](https://github.com/uzh-bf/klicker-uzh/commit/0d3beb700d274c7c7a5acb0653f017280e53143f))
* verify required confirmations for element deletion or removal before showing modal ([#4785](https://github.com/uzh-bf/klicker-uzh/issues/4785)) ([9ac1f52](https://github.com/uzh-bf/klicker-uzh/commit/9ac1f522b9259621694cfe5d9c4aed4fc5a13ebb))

## [3.3.0-alpha.73](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.72...v3.3.0-alpha.73) (2025-07-18)

## [3.3.0-alpha.72](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.71...v3.3.0-alpha.72) (2025-07-15)


### Enhancements

* **apps/frontend-manage:** add possibility to see explanation and answer feedbacks in element preview ([#4780](https://github.com/uzh-bf/klicker-uzh/issues/4780)) ([40fbf64](https://github.com/uzh-bf/klicker-uzh/commit/40fbf6449ee862521570c4114bb0d96ca95fb7ca))
* **apps/frontend-pwa:** add error page for invalid live quiz links instead of persistent loading circle ([#4781](https://github.com/uzh-bf/klicker-uzh/issues/4781)) ([4bcaa91](https://github.com/uzh-bf/klicker-uzh/commit/4bcaa91d85699680f26f059b6c356029b3624f6d))

## [3.3.0-alpha.71](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.70...v3.3.0-alpha.71) (2025-07-13)


### Bug Fixes

* **apps/frontend-manage:** resolve table scrolling and overflow issues on live quiz evaluation ([#4773](https://github.com/uzh-bf/klicker-uzh/issues/4773)) ([9799b67](https://github.com/uzh-bf/klicker-uzh/commit/9799b67389206f27a9cfd3a9bca480c91f21d060))
* ensure that errors due to tags with identical names are handled gracefully ([#4775](https://github.com/uzh-bf/klicker-uzh/issues/4775)) ([fea2ccd](https://github.com/uzh-bf/klicker-uzh/commit/fea2ccd5b1e5ef4d607e62e480221a2de03b11ae))


### Enhancements

* **apps(frontend-manage:** add possibility to set and modify notication email on course ([#4774](https://github.com/uzh-bf/klicker-uzh/issues/4774)) ([e81bdd0](https://github.com/uzh-bf/klicker-uzh/commit/e81bdd0e1e627af0f209b0b1693bc542394a21cd))
* **apps/frontend-manage:** introduce new Live-Q&A view for lecturer ([#4778](https://github.com/uzh-bf/klicker-uzh/issues/4778)) ([5a4fb56](https://github.com/uzh-bf/klicker-uzh/commit/5a4fb569f3b780be1148d728e7e8a32ccd00965f))

## [3.3.0-alpha.70](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.69...v3.3.0-alpha.70) (2025-07-12)


### Bug Fixes

* **packages/graphql:** make sure that all practice quizzes and microlearnings are shown on quiz analytics list ([708896e](https://github.com/uzh-bf/klicker-uzh/commit/708896e42bb7a9c0a11332411441cb1614319442))
* **packages/markdown:** resolve compatibility issues of markdown pipeline with React 19 ([#4768](https://github.com/uzh-bf/klicker-uzh/issues/4768)) ([863fca8](https://github.com/uzh-bf/klicker-uzh/commit/863fca80a88afba27a69e81c7fbfde7c09bb90e2))


### Enhancements

* **apps/frontend-*:** use enhanced modal loading states for consistent UX ([#4771](https://github.com/uzh-bf/klicker-uzh/issues/4771)) ([423f0c1](https://github.com/uzh-bf/klicker-uzh/commit/423f0c10643474cb7351d1e3ab890040eb08e2bd))

## [3.3.0-alpha.69](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.68...v3.3.0-alpha.69) (2025-07-08)


### Features

* **apps/olat-api:** define API for OLAT user activity queries ([#4747](https://github.com/uzh-bf/klicker-uzh/issues/4747)) ([395cd41](https://github.com/uzh-bf/klicker-uzh/commit/395cd41c14b8d16a5c0b0750c3d4e90737bdf573))


### Bug Fixes

* ensure that users cannot share objects with themselves ([#4764](https://github.com/uzh-bf/klicker-uzh/issues/4764)) ([0dfaef8](https://github.com/uzh-bf/klicker-uzh/commit/0dfaef8825068dda0f157f83ffc9ddfdf338339d))


### Other

* **apps/frontend-manage:** improve styling of activity publishing modals for consistency ([79149e7](https://github.com/uzh-bf/klicker-uzh/commit/79149e754d6590603e681fb91e73391555781b04))


### Deployment

* update deployment scripts with new secret injection approach ([#4765](https://github.com/uzh-bf/klicker-uzh/issues/4765)) ([eb99082](https://github.com/uzh-bf/klicker-uzh/commit/eb99082e5b9b7bc6ca6464d8d2247267cf1c8a47))


### Enhancements

* upgrade design-system to v4, react 19, nextjs and other dependencies ([#4761](https://github.com/uzh-bf/klicker-uzh/issues/4761)) ([400d020](https://github.com/uzh-bf/klicker-uzh/commit/400d0208ac7c99c3e0e06cca4cefa1314c95e023))

## [3.3.0-alpha.68](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.67...v3.3.0-alpha.68) (2025-07-01)


### Bug Fixes

* **apps/frontend-pwa:** add proper metadata titles and fix wrong formatting in no questions active message ([8f35e91](https://github.com/uzh-bf/klicker-uzh/commit/8f35e9171470c08640c962693e18bfe8f55601db))
* ensure that only elements with sufficient permissions are archived and toasts clearly indicate the success of the operation ([#4759](https://github.com/uzh-bf/klicker-uzh/issues/4759)) ([b2db115](https://github.com/uzh-bf/klicker-uzh/commit/b2db115d4d21f0a4e1cad8851f69d7e8f5b256a6))


### Enhancements

* **apps/auth:** track additional institutional user affiliations in database for lti login ([77a1958](https://github.com/uzh-bf/klicker-uzh/commit/77a19587f57c8bd3fac570c0b6ce9c62008ad3e8))

## [3.3.0-alpha.67](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.66...v3.3.0-alpha.67) (2025-06-25)


### Bug Fixes

* **apps/auth:** add new swissEduID attributes to ExtendedProfile type ([c31ee47](https://github.com/uzh-bf/klicker-uzh/commit/c31ee4786a7f79e4a0c37648739dc37fe8b2d100))
* **apps/office-addin:** update link to live quiz overview in add-in overview ([18bc37d](https://github.com/uzh-bf/klicker-uzh/commit/18bc37d2fc8d7f2133147f54c90c7c940bb1f85c))

## [3.3.0-alpha.66](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.65...v3.3.0-alpha.66) (2025-06-23)

## [3.3.0-alpha.65](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.64...v3.3.0-alpha.65) (2025-06-23)

## [3.3.0-alpha.64](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.63...v3.3.0-alpha.64) (2025-06-21)


### Enhancements

* **apps/frontend-manage:** update activity view to show essential information for every activity type ([#4743](https://github.com/uzh-bf/klicker-uzh/issues/4743)) ([f0e4564](https://github.com/uzh-bf/klicker-uzh/commit/f0e45642699fb41db28fb63951fe263e2c741761))
* **apps/frontend-pwa:** replace menubar on student course docs with tabs ([#4745](https://github.com/uzh-bf/klicker-uzh/issues/4745)) ([746b866](https://github.com/uzh-bf/klicker-uzh/commit/746b866cd9f6fbceeeab7ba8403090021e7a61e5))
* make new activity overview available to all users and simplify activity query types across platform ([#4744](https://github.com/uzh-bf/klicker-uzh/issues/4744)) ([d1b2ece](https://github.com/uzh-bf/klicker-uzh/commit/d1b2ece034237c1ffc2dd0c361838ecc50a3c243))

## [3.3.0-alpha.63](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.62...v3.3.0-alpha.63) (2025-06-18)


### Enhancements

* add option to enable / disable demo question seeding on first login dialogue ([76f585e](https://github.com/uzh-bf/klicker-uzh/commit/76f585ef9a60910b2b719d01bf99a29fc5e1e89c))
* add subscriptions for live quiz q&a channel and confusion feedback setting changes ([#4742](https://github.com/uzh-bf/klicker-uzh/issues/4742)) ([696a43a](https://github.com/uzh-bf/klicker-uzh/commit/696a43a187cdf3df4f3808894c8b96c1d374327e))
* **apps/frontend-pwa:** add basic animations to gamified live quizzes ([#4741](https://github.com/uzh-bf/klicker-uzh/issues/4741)) ([9c17c58](https://github.com/uzh-bf/klicker-uzh/commit/9c17c580cbcd5d91898d64ce3143b30eb445bee6))

## [3.3.0-alpha.62](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.61...v3.3.0-alpha.62) (2025-06-17)


### Bug Fixes

* **packages/graphql:** make sure avatars and usernames are returned on live quiz leaderboard query with hmac ([#4739](https://github.com/uzh-bf/klicker-uzh/issues/4739)) ([885321c](https://github.com/uzh-bf/klicker-uzh/commit/885321cc35dce597505a09fd649a8d9e70d123ce))


### Refactors

* **apps/frontend-*:** improve rendering efficiency by ensuring that modals are only rendered when required ([#4737](https://github.com/uzh-bf/klicker-uzh/issues/4737)) ([08deed8](https://github.com/uzh-bf/klicker-uzh/commit/08deed839f809b23c3f8a659e4369a5625c2c1a9))


### Enhancements

* **packages/shared-components:** add possibility to override lower and upper bounds of histogram within bounds ([#4738](https://github.com/uzh-bf/klicker-uzh/issues/4738)) ([5c82856](https://github.com/uzh-bf/klicker-uzh/commit/5c828566f25bb74fe491111daac6466bae46a2ec))


### Other

* **apps/frontend-manage:** resolve datepicker and input styling issues, add countdowns to activity details view ([#4740](https://github.com/uzh-bf/klicker-uzh/issues/4740)) ([9cafe74](https://github.com/uzh-bf/klicker-uzh/commit/9cafe74dfb8fa22fc0ed6680c20dea9b4283878b))

## [3.3.0-alpha.61](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.60...v3.3.0-alpha.61) (2025-06-13)


### Features

* add possibility to create temporary pseudonym for participation in gamified live quiz ([#4726](https://github.com/uzh-bf/klicker-uzh/issues/4726)) ([d9f0746](https://github.com/uzh-bf/klicker-uzh/commit/d9f074676177f1f7ae60b0a4b5b6d46b399cec88))


### Bug Fixes

* **apps/func-response-processor:** ensure that all responses stored in redis are stringified ([5008128](https://github.com/uzh-bf/klicker-uzh/commit/500812842f859350a4ff47e374a661483e30f4ee))
* **packages/graphql:** ensure that live quiz leaderboard is not stuck loading when before first block ([ad07caf](https://github.com/uzh-bf/klicker-uzh/commit/ad07cafdad9ad8296eb9c5ee160bc9996ff1e02d))


### Enhancements

* add functionality to change password of existing delegated login ([#4731](https://github.com/uzh-bf/klicker-uzh/issues/4731)) ([72532a7](https://github.com/uzh-bf/klicker-uzh/commit/72532a7b6172c674a9b7eb752554392d1f141e54))
* add possibility to select avatar from selection for temporary accounts without login ([#4730](https://github.com/uzh-bf/klicker-uzh/issues/4730)) ([cf7d558](https://github.com/uzh-bf/klicker-uzh/commit/cf7d5582da8f1fa1e3834b3a1b171fb28c5cf483))
* **apps/frontend-pwa:** add functionality to log out of created temporary live quiz account ([#4734](https://github.com/uzh-bf/klicker-uzh/issues/4734)) ([53fce36](https://github.com/uzh-bf/klicker-uzh/commit/53fce36ac960d998294d98a22545b16c24846ba0))
* **apps/frontend-pwa:** hide functionalities not available to temporary participants on live quiz view and update existing pages to correctly handle temporary participant accounts  ([#4729](https://github.com/uzh-bf/klicker-uzh/issues/4729)) ([73719cb](https://github.com/uzh-bf/klicker-uzh/commit/73719cb830105becea4b47a2155ba6a30163d9c8))
* **apps/frontend-pwa:** improve styling of student application, including sticky live quiz progress and submission ([#4733](https://github.com/uzh-bf/klicker-uzh/issues/4733)) ([5b703c1](https://github.com/uzh-bf/klicker-uzh/commit/5b703c134bde9f23dfbe8f0b22822e565b9809e1))
* **packages/graphql:** remove untouched temporary leaderboard entries on live quiz end and mark temporary participants on live quiz evaluation ([b4ea8aa](https://github.com/uzh-bf/klicker-uzh/commit/b4ea8aae93fdfc85ecb62c7958cc5de7a54edeee))
* update live quiz response logic to support temporary participant accounts ([#4727](https://github.com/uzh-bf/klicker-uzh/issues/4727)) ([1e00e8b](https://github.com/uzh-bf/klicker-uzh/commit/1e00e8b48eb9cac4731d5bef1c803e36e36ac395))

## [3.3.0-alpha.60](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.59...v3.3.0-alpha.60) (2025-06-11)


### Bug Fixes

* **apps/frontend-manage:** resolve rendering loop that blocked creation of case study elements ([#4732](https://github.com/uzh-bf/klicker-uzh/issues/4732)) ([1610ae3](https://github.com/uzh-bf/klicker-uzh/commit/1610ae3dcdf3faadaa61307d9fdc6dafea562434))

## [3.3.0-alpha.59](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.58...v3.3.0-alpha.59) (2025-06-09)


### Bug Fixes

* **apps/frontend-pwa:** make sure that microlearning list does not throw error when empty ([60513db](https://github.com/uzh-bf/klicker-uzh/commit/60513db92441d69ae5488fbfa8d69e545e27749e))
* **packages/graphql:** make sure that emails for failed final group assignments are only sent once per course ([#4716](https://github.com/uzh-bf/klicker-uzh/issues/4716)) ([4246c90](https://github.com/uzh-bf/klicker-uzh/commit/4246c9053409d079615bf3723cf89ff079eba821))


### Other

* **apps/frontend-manage:** move activity list legend into popover ([c32cc03](https://github.com/uzh-bf/klicker-uzh/commit/c32cc03d35f42a9a89a0b7a66898be747ddd0c4d))


### Enhancements

* **apps/frontend-manage:** enhance catalog view and layout ([#4725](https://github.com/uzh-bf/klicker-uzh/issues/4725)) ([0fc67d2](https://github.com/uzh-bf/klicker-uzh/commit/0fc67d20e5144ce228f761908a54910000acaaeb))

## [3.3.0-alpha.58](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.57...v3.3.0-alpha.58) (2025-06-04)


### Bug Fixes

* **apps/frontend-manage:** resolve padding issues on element edit form and button placement on recovery modal ([6db02e6](https://github.com/uzh-bf/klicker-uzh/commit/6db02e6235b362199286ead771093d7a35178c02))
* **apps/frontend-pwa:** update course pin prefill to be compatible with new pin field ([55121b1](https://github.com/uzh-bf/klicker-uzh/commit/55121b181ea768754eab08d7cb5d6d64a890c045))
* update tailwind structure to ensure that design-system styles are properly applied ([#4724](https://github.com/uzh-bf/klicker-uzh/issues/4724)) ([28e624b](https://github.com/uzh-bf/klicker-uzh/commit/28e624b22182f2ba14a750e8901e3fd4c53c8fa6))


### Refactors

* migrate toasts to new sonner-based components ([#4721](https://github.com/uzh-bf/klicker-uzh/issues/4721)) ([9ce6d57](https://github.com/uzh-bf/klicker-uzh/commit/9ce6d577afc25b4186c79fcf2c2d4741d211d76e))


### Enhancements

* **apps/frontend-manage:** replace date picker with improved component and update cypress test suite accordingly ([#4722](https://github.com/uzh-bf/klicker-uzh/issues/4722)) ([ecc9aa8](https://github.com/uzh-bf/klicker-uzh/commit/ecc9aa8b8df70dc2b94908b65501e026f844d6af))
* **apps/frontend-manage:** replace datetime picker component through new version ([#4723](https://github.com/uzh-bf/klicker-uzh/issues/4723)) ([cebd649](https://github.com/uzh-bf/klicker-uzh/commit/cebd64996605737a50e713ae9cfd6ae311655f8b))
* update design through restyled and improved components from design-system and migrate dropdown & modals ([#4719](https://github.com/uzh-bf/klicker-uzh/issues/4719)) ([bc2fe42](https://github.com/uzh-bf/klicker-uzh/commit/bc2fe423d0f9803c6d34f6b3bbc3fb3fd78108b3))

## [3.3.0-alpha.57](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.56...v3.3.0-alpha.57) (2025-05-26)


### Features

* add direct import functionality (read permissions) for public answer collections in catalog ([#4715](https://github.com/uzh-bf/klicker-uzh/issues/4715)) ([964a1ed](https://github.com/uzh-bf/klicker-uzh/commit/964a1ed888e9eba33675b478d95d254f9b5cd149))
* **apps/frontend-manage:** add possibility to open answer collection edit modal directly from element edit modal ([#4713](https://github.com/uzh-bf/klicker-uzh/issues/4713)) ([96b9377](https://github.com/uzh-bf/klicker-uzh/commit/96b9377121940d1fe587ec1f0d96bb0fb0fb8389))


### Enhancements

* add option to duplicate answer collections with at least read permissions ([#4718](https://github.com/uzh-bf/klicker-uzh/issues/4718)) ([3f27b36](https://github.com/uzh-bf/klicker-uzh/commit/3f27b368e69fed7409f14d74815ff5a755228519))

## [3.3.0-alpha.56](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.55...v3.3.0-alpha.56) (2025-05-24)


### Features

* add possibility to define case study items inline in element edit form ([#4704](https://github.com/uzh-bf/klicker-uzh/issues/4704)) ([07fb616](https://github.com/uzh-bf/klicker-uzh/commit/07fb61643cfb43e7b3bfddc064b02edfd92e5421))
* support inline answer collection creation for selection questions ([#4707](https://github.com/uzh-bf/klicker-uzh/issues/4707)) ([a14e036](https://github.com/uzh-bf/klicker-uzh/commit/a14e03689ae63d2aad794aeca38801d0a4badae4))


### Bug Fixes

* **apps/docs:** fix broken links on docs about page ([d477fbe](https://github.com/uzh-bf/klicker-uzh/commit/d477fbe2595368bd399017a56f97bed31350cc79))
* **apps/frontend-manage:** add element list refetch after live quiz creation from template to ensure visibility of created questions ([8271c0e](https://github.com/uzh-bf/klicker-uzh/commit/8271c0ed9921a47f7ae4488aed5fbe52c2791eba))
* **apps/frontend-manage:** ensure that y label is properly centered on recharts plots ([a63f6e5](https://github.com/uzh-bf/klicker-uzh/commit/a63f6e5ad2986c84729e3b0869cbb9c4e45aab68))
* **apps/frontend-manage:** make sure that links on embedding modal are opened in new tabs ([b4e78fa](https://github.com/uzh-bf/klicker-uzh/commit/b4e78fae51a95d926e8609c11b1c1bec7a25a40a))
* resolve minor issues with inline answer collection definition on case study and selection questions ([#4711](https://github.com/uzh-bf/klicker-uzh/issues/4711)) ([310c20d](https://github.com/uzh-bf/klicker-uzh/commit/310c20dd8ae39f310c4f2c7b4428c0cd8e171b5b))


### Other

* **apps/frontend-manage:** fix minor spacing issue in selection element options section ([36d1c11](https://github.com/uzh-bf/klicker-uzh/commit/36d1c11a68f46c211805bbd69479a2ba31239fe3))


### Enhancements

* add proper next-intl based translations for activity log change messages ([#4699](https://github.com/uzh-bf/klicker-uzh/issues/4699)) ([bdae675](https://github.com/uzh-bf/klicker-uzh/commit/bdae67549a72b5a399fddfba4716c77f94fc5c07))
* **apps/docs:** extend docs with new element types, answer collections and new structure for sharing, etc. ([#4701](https://github.com/uzh-bf/klicker-uzh/issues/4701)) ([ae3691c](https://github.com/uzh-bf/klicker-uzh/commit/ae3691ce98ba2f7ffae7f77cd33b8883edf8d52b))
* **apps/frontend-manage:** add confidence intervals when hovering over case study scatter plot items ([#4712](https://github.com/uzh-bf/klicker-uzh/issues/4712)) ([d66fccd](https://github.com/uzh-bf/klicker-uzh/commit/d66fccd9cec358c7704d5e00d4dc7141a43c1084))
* **apps/frontend-manage:** add possibility to filter by course on activity overview ([02f67ae](https://github.com/uzh-bf/klicker-uzh/commit/02f67aeeb82c1af8d774aa9e7a25785863affe6b))
* **apps/frontend-manage:** ensure that newest activity logs are shown at the bottom with automated scrolling ([#4697](https://github.com/uzh-bf/klicker-uzh/issues/4697)) ([313c6c2](https://github.com/uzh-bf/klicker-uzh/commit/313c6c2d06a6a176db93ce8e727a94fa1973e18e))
* **apps/frontend-manage:** improve structure of element actions and show comment functionality to all users with at least read permissions ([#4698](https://github.com/uzh-bf/klicker-uzh/issues/4698)) ([2239cb8](https://github.com/uzh-bf/klicker-uzh/commit/2239cb8075f2938175265525059a5a3f78a1c1b9))
* **packages/graphql:** add proper audit logging to all object removal service functions ([#4703](https://github.com/uzh-bf/klicker-uzh/issues/4703)) ([b138562](https://github.com/uzh-bf/klicker-uzh/commit/b1385627ef3001c6dab95e7490278adb7a0ffd6a))
* support inline answer collection creation for selection and case study questions in templates ([#4709](https://github.com/uzh-bf/klicker-uzh/issues/4709)) ([c01f605](https://github.com/uzh-bf/klicker-uzh/commit/c01f6050739d4bc966ec3b99097a223fc45a8aed))

## [3.3.0-alpha.55](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.54...v3.3.0-alpha.55) (2025-05-19)


### Features

* implement activity log on element with messages and edit changes ([#4692](https://github.com/uzh-bf/klicker-uzh/issues/4692)) ([2358fa1](https://github.com/uzh-bf/klicker-uzh/commit/2358fa120fb8ad543e0916b8264d20b152fd501c))


### Enhancements

* separate element status from remaining element form logic to allow users with read access to change it ([#4694](https://github.com/uzh-bf/klicker-uzh/issues/4694)) ([94d3217](https://github.com/uzh-bf/klicker-uzh/commit/94d3217fd18f50802d9704def7d9a2e9b3032335))
* update permission module with optional propagation of permissions to element level ([#4693](https://github.com/uzh-bf/klicker-uzh/issues/4693)) ([04e4075](https://github.com/uzh-bf/klicker-uzh/commit/04e407527406871de905af3ca600183ac7cbd068))


### Refactors

* eliminate sharing object type form types structure and replace it with prisma object type ([#4696](https://github.com/uzh-bf/klicker-uzh/issues/4696)) ([e74e30c](https://github.com/uzh-bf/klicker-uzh/commit/e74e30ca91822a192dee4207d23f7b8a02579a3d))

## [3.3.0-alpha.54](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.53...v3.3.0-alpha.54) (2025-05-15)


### Enhancements

* add possibility to show information on origin of derived permission ([#4688](https://github.com/uzh-bf/klicker-uzh/issues/4688)) ([7682efa](https://github.com/uzh-bf/klicker-uzh/commit/7682efa04d5b5158d53b20d5308476e3585a6144))
* **apps/frontend-manage:** support activity removal functionality for practice quizzes, microlearning and group activities ([#4689](https://github.com/uzh-bf/klicker-uzh/issues/4689)) ([f095c03](https://github.com/uzh-bf/klicker-uzh/commit/f095c0307d73bc1f6e1a08582e3cc7c8efd1fdfb))

## [3.3.0-alpha.53](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.52...v3.3.0-alpha.53) (2025-05-14)


### Bug Fixes

* **apps/frontend-manage:** add proper cache updates for element archiving and vice versa ([edfa11a](https://github.com/uzh-bf/klicker-uzh/commit/edfa11ac84585f2caf5b770495b832643aca3c1f))
* **apps/frontend-manage:** make sure that redirect on live quiz start works correctly ([015e4a8](https://github.com/uzh-bf/klicker-uzh/commit/015e4a833cddb7545ee774a5353736ac049187b7))


### Enhancements

* **apps/frontend-manage:** store filters and sorting states from library in local storage ([#4687](https://github.com/uzh-bf/klicker-uzh/issues/4687)) ([ee921fa](https://github.com/uzh-bf/klicker-uzh/commit/ee921fa1c48da61383c49f70beaf174c701f1cc4))
* improve display of shared or dependent objects in user accounts ([#4686](https://github.com/uzh-bf/klicker-uzh/issues/4686)) ([73981b8](https://github.com/uzh-bf/klicker-uzh/commit/73981b82cbce3f00de272a721f831872d0759d71))

## [3.3.0-alpha.52](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.51...v3.3.0-alpha.52) (2025-05-12)


### Bug Fixes

* **packages/graphql:** make sure that practice quiz and microlearning previews are only visible to users with sufficient permissions ([98a2e10](https://github.com/uzh-bf/klicker-uzh/commit/98a2e103d19eae36d54be9d32e47cb65bca56dec))
* **packages/graphql:** resolve permission validation issues on element instances when editing or duplicating activity ([#4684](https://github.com/uzh-bf/klicker-uzh/issues/4684)) ([8363b36](https://github.com/uzh-bf/klicker-uzh/commit/8363b369fcbb3ace45dc1923a3b5b3b41b9e1808))
* **packages/grpahql:** make sure that stacks and elements are ordered correctly on activity overview ([d16ccba](https://github.com/uzh-bf/klicker-uzh/commit/d16ccbade3dfd59c86fc64023e30f1e94d0a438e))


### Other

* **apps/frontend-manage:** make direct sharing submission button clearly recognizable ([2d503a8](https://github.com/uzh-bf/klicker-uzh/commit/2d503a805be4db3ca59e9d24874c151cd6fb7da0))


### Enhancements

* **apps/frontend-manage:** activate element instance update trigger by default ([#4685](https://github.com/uzh-bf/klicker-uzh/issues/4685)) ([76ea578](https://github.com/uzh-bf/klicker-uzh/commit/76ea578465ec942cf20568f17eb8fb3c10081c92))

## [3.3.0-alpha.51](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.50...v3.3.0-alpha.51) (2025-05-11)


### Enhancements

* **apps/frontend-manage:** improve styling of activity overview components and add filtering by activity type ([90028c5](https://github.com/uzh-bf/klicker-uzh/commit/90028c5a75edf0369fb6876a578045f60ac07637))

## [3.3.0-alpha.50](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.49...v3.3.0-alpha.50) (2025-05-11)


### Features

* implement direct object sharing functionalities for user groups ([#4655](https://github.com/uzh-bf/klicker-uzh/issues/4655)) ([bdc0367](https://github.com/uzh-bf/klicker-uzh/commit/bdc0367f839955360860bb485cfa2c7593e3144c))
* implement general sharing, import and requesting functionalities for elements ([#4646](https://github.com/uzh-bf/klicker-uzh/issues/4646)) ([39ef723](https://github.com/uzh-bf/klicker-uzh/commit/39ef72349350a92ec8314c92c01ff2443073e954))
* implement new activity overview with support for live quizzes ([#4662](https://github.com/uzh-bf/klicker-uzh/issues/4662)) ([72d67f9](https://github.com/uzh-bf/klicker-uzh/commit/72d67f9b350a6e162f30d81fb11cc416d799f4f9))
* implement sharing functionalities for live quizzes ([#4663](https://github.com/uzh-bf/klicker-uzh/issues/4663)) ([42b7109](https://github.com/uzh-bf/klicker-uzh/commit/42b7109f9d851020453ff2e745c09789f99e1462))
* implement sharing functionality for courses ([#4669](https://github.com/uzh-bf/klicker-uzh/issues/4669)) ([d86b58e](https://github.com/uzh-bf/klicker-uzh/commit/d86b58e4657ef222510da284391f1f5779bcca12))


### Bug Fixes

* add direct link between activity template and required answer collection entries ([#4648](https://github.com/uzh-bf/klicker-uzh/issues/4648)) ([13d984d](https://github.com/uzh-bf/klicker-uzh/commit/13d984d69f398e3c97d14ff4570409f49a08588a))
* ensure that admin permissions are treated as a superset of user permissions and set correctly on login ([#4635](https://github.com/uzh-bf/klicker-uzh/issues/4635)) ([c8f0452](https://github.com/uzh-bf/klicker-uzh/commit/c8f04527df90262ab431d7486b2414fda6524c8a))
* ensure that in addition to user courses, the one linked to an activity is fetched during activity editing ([#4647](https://github.com/uzh-bf/klicker-uzh/issues/4647)) ([9de4142](https://github.com/uzh-bf/klicker-uzh/commit/9de41422d298d0e9da0b2fe5fd5da1ebcf87f9fc))
* handle edge cases during access request updates correctly and extend unit testing for access request update coverage ([#4661](https://github.com/uzh-bf/klicker-uzh/issues/4661)) ([bb49a30](https://github.com/uzh-bf/klicker-uzh/commit/bb49a308a94b2c535752e49e98a2e56f761adaa0))
* hide or disable the object removal option for objects shared through user groups ([#4659](https://github.com/uzh-bf/klicker-uzh/issues/4659)) ([460ab6a](https://github.com/uzh-bf/klicker-uzh/commit/460ab6a5d2d515a9ee9bf6ec62eadd290edaa86b))
* **packages/graphql:** ensure that all required derived permissions are recomputed on object manipulation with dependencies ([#4616](https://github.com/uzh-bf/klicker-uzh/issues/4616)) ([dbe870e](https://github.com/uzh-bf/klicker-uzh/commit/dbe870ef1c4ebd3f5c32ff75a010ab773f545f6a))
* **packages/graphql:** ensure that on new owner or owner permission creation, existing access requests to the object are also extended ([#4628](https://github.com/uzh-bf/klicker-uzh/issues/4628)) ([e214910](https://github.com/uzh-bf/klicker-uzh/commit/e214910421f42d5c914c423f8b9d75525190104c))
* **packages/graphql:** refine logic for access request removal to be limited to cases where users do not retain ADMIN object access through other paths ([#4632](https://github.com/uzh-bf/klicker-uzh/issues/4632)) ([72436f4](https://github.com/uzh-bf/klicker-uzh/commit/72436f4ebc0af169bf3ce12763e666a6cd8517ba))
* **packages/graphql:** resolve issues with uniqueness constraints on answer collection ownership transfer ([50765ba](https://github.com/uzh-bf/klicker-uzh/commit/50765bad9f73aa42e44f3a55c4080fe490d76461))
* **packages/util:** ensure that object ownership also results in minimum required derived permissions and extend unit tests accordingly ([ba72abe](https://github.com/uzh-bf/klicker-uzh/commit/ba72abe4878f6b6f2bd2e9538b665e0e242d872c))
* **packages/util:** ensure that user group owners are also granted permissions on objects shared with the group ([#4656](https://github.com/uzh-bf/klicker-uzh/issues/4656)) ([6e173f7](https://github.com/uzh-bf/klicker-uzh/commit/6e173f77a89635390995985d89ef91fb4cdf3f3b))
* **packages/util:** favor direct permissions with propagation enabled over direct permissions with same permission level without ([#4671](https://github.com/uzh-bf/klicker-uzh/issues/4671)) ([cc72f98](https://github.com/uzh-bf/klicker-uzh/commit/cc72f98fc124c7c82d231d9e64e40cc5f55022b7))
* resolve issue in permission validation for element ownership transfer logic ([#4649](https://github.com/uzh-bf/klicker-uzh/issues/4649)) ([09e30ca](https://github.com/uzh-bf/klicker-uzh/commit/09e30ca46d59f599cd0c31d48c93acf535f15122))
* resolve issues with object removal logic and implement a single graphql endpoint for all object types ([#4678](https://github.com/uzh-bf/klicker-uzh/issues/4678)) ([46d50de](https://github.com/uzh-bf/klicker-uzh/commit/46d50de52c2a85c4f824fb0db919bc8e3665b3fd))


### Other

* **packages/graphql:** add derived permission recomputation calls after every relevant object modification ([3e2abc2](https://github.com/uzh-bf/klicker-uzh/commit/3e2abc2721d319c13eb60e255f8009d41725d206))
* **packages/graphql:** implement derived permission computation logic for all activity types ([#4609](https://github.com/uzh-bf/klicker-uzh/issues/4609)) ([906b16f](https://github.com/uzh-bf/klicker-uzh/commit/906b16fe1bf5261b4f3042ee23da8ff7d8d92b92))
* **packages/graphql:** implement derived permission recomputation logic for courses ([#4610](https://github.com/uzh-bf/klicker-uzh/issues/4610)) ([c05d170](https://github.com/uzh-bf/klicker-uzh/commit/c05d170b13ceab0941b3bac80b0d0fd174f8cc11))
* **packages/graphql:** implement derived permission recomputation logic for elements ([#4608](https://github.com/uzh-bf/klicker-uzh/issues/4608)) ([57145bd](https://github.com/uzh-bf/klicker-uzh/commit/57145bda3b857b71da31ed153c3797ddec665db3))


### Refactors

* **apps/frontend-manage:** simplify structure of live quiz activity list entries in preparation for generalization ([a601eb5](https://github.com/uzh-bf/klicker-uzh/commit/a601eb5905568eab94bc8d9295d6f2c9c5adc3e1))
* migrate existing backend logic for answer and catalog collections to new data structure including computation of derived permissions in these cases ([#4607](https://github.com/uzh-bf/klicker-uzh/issues/4607)) ([6977de9](https://github.com/uzh-bf/klicker-uzh/commit/6977de9746d8b8435900030c6452d04b2b895de3))
* move derived permissions computation to utils package and update seed with corresponding function calls ([#4612](https://github.com/uzh-bf/klicker-uzh/issues/4612)) ([5a8e2c2](https://github.com/uzh-bf/klicker-uzh/commit/5a8e2c2704c7b59b0e53afd15cd1f8cbaa63a031))
* **packages/graphql:** ensure test suite atomicity and improve structure of sharing and resource workflows ([#4626](https://github.com/uzh-bf/klicker-uzh/issues/4626)) ([f084276](https://github.com/uzh-bf/klicker-uzh/commit/f084276b1ab51331dc73c29fb0385e04312a3f43))
* **packages/graphql:** update sharing and template unit test suites to be consistent with new derived permissions approach ([#4615](https://github.com/uzh-bf/klicker-uzh/issues/4615)) ([6b17c60](https://github.com/uzh-bf/klicker-uzh/commit/6b17c60a793f07c195a855281c58b95d9ddfac2b))
* **packages/util:** split permissions functionality into submodules ([#4683](https://github.com/uzh-bf/klicker-uzh/issues/4683)) ([3315c13](https://github.com/uzh-bf/klicker-uzh/commit/3315c13ebf99455c7ea7dcad7e29e530eea9f24e))
* simplify formulation of access checks on mutation and query resolver level ([#4636](https://github.com/uzh-bf/klicker-uzh/issues/4636)) ([47274a6](https://github.com/uzh-bf/klicker-uzh/commit/47274a687565661b85b94e0c4ff0adfddd3aca30))


### Enhancements

* add a list of all derived permissions on a specific object to the sharing dialog ([#4634](https://github.com/uzh-bf/klicker-uzh/issues/4634)) ([04ab726](https://github.com/uzh-bf/klicker-uzh/commit/04ab726bf4bbc22fc84ba0091d23e30589ffe504))
* add functionality to create user groups through UI ([#4637](https://github.com/uzh-bf/klicker-uzh/issues/4637)) ([53366de](https://github.com/uzh-bf/klicker-uzh/commit/53366de28d5fdaa6876345848cb27d04861bf235))
* add functionality to remove shared elements from library and update cypress test suite ([#4652](https://github.com/uzh-bf/klicker-uzh/issues/4652)) ([059d575](https://github.com/uzh-bf/klicker-uzh/commit/059d57559d54bc472ca0f7ed951dba9e6c286571))
* add possibilities to modify user groups (member promotion, demotion, removal, addition; name changes; ownership transfer) ([#4639](https://github.com/uzh-bf/klicker-uzh/issues/4639)) ([63127fd](https://github.com/uzh-bf/klicker-uzh/commit/63127fde610ee23421c735e3d6cd3602e69cf6ae))
* add possibility to remove live quizzes that are not shared through user groups, owner or accessed through group permissions ([#4664](https://github.com/uzh-bf/klicker-uzh/issues/4664)) ([44cb56e](https://github.com/uzh-bf/klicker-uzh/commit/44cb56ea493943b8a6c496e717148fcfecdf09cb))
* add possibility to remove shared courses from account ([#4670](https://github.com/uzh-bf/klicker-uzh/issues/4670)) ([bbae00d](https://github.com/uzh-bf/klicker-uzh/commit/bbae00d49c1fa6c6e5e9ba8d0df0faed0165d7fb))
* add simple admin panel to grant private preview access to other users ([#4633](https://github.com/uzh-bf/klicker-uzh/issues/4633)) ([58b2fc6](https://github.com/uzh-bf/klicker-uzh/commit/58b2fc6c3ed3348e50793ab3b7d64d4f0a751f88))
* add UI components for microlearning sharing functionalities ([#4681](https://github.com/uzh-bf/klicker-uzh/issues/4681)) ([864641f](https://github.com/uzh-bf/klicker-uzh/commit/864641f5601f2525a8b420373067febe8233e870))
* add UI components for practice quiz sharing and improve activity list ([#4680](https://github.com/uzh-bf/klicker-uzh/issues/4680)) ([6220809](https://github.com/uzh-bf/klicker-uzh/commit/62208096604970f1245eb70972587effbb62b283))
* **apps/frontend-manage:** add missing sharing dialog for group activities ([4ba6c30](https://github.com/uzh-bf/klicker-uzh/commit/4ba6c300b01f06929b4fe3ea122632568f9978a6))
* **apps/frontend-manage:** add separate confirmation step for permission revocation including hint to derived permissions ([#4654](https://github.com/uzh-bf/klicker-uzh/issues/4654)) ([2654079](https://github.com/uzh-bf/klicker-uzh/commit/26540798022041758bd2c0c196f5d5bdaaf78082))
* **apps/frontend-manage:** indicate the number of users an element or activity is shared with directly on object ([7b9362e](https://github.com/uzh-bf/klicker-uzh/commit/7b9362ea3bae06df4a796e03b4a8d3cbb110cf3d))
* implement logic to leave or delete user groups ([#4638](https://github.com/uzh-bf/klicker-uzh/issues/4638)) ([b760716](https://github.com/uzh-bf/klicker-uzh/commit/b760716129c06adc2d744bd7ab9dd1fe20362858))
* implement UI components for group activity sharing ([#4682](https://github.com/uzh-bf/klicker-uzh/issues/4682)) ([9a833f9](https://github.com/uzh-bf/klicker-uzh/commit/9a833f98e5cc49b6535ef26954a10967859d0a9f))
* improve and restructure the recomputation logic for access requests (including user group support) ([#4660](https://github.com/uzh-bf/klicker-uzh/issues/4660)) ([83ae5ce](https://github.com/uzh-bf/klicker-uzh/commit/83ae5ce84f9c393f9fc108394ec52941fddde2d7))
* **packages/graphql:** add audit log entries for implemented sharing and catalog functionalities ([#4631](https://github.com/uzh-bf/klicker-uzh/issues/4631)) ([aee8d37](https://github.com/uzh-bf/klicker-uzh/commit/aee8d376559f92d3b862f1b48214ec806335803b))
* **packages/graphql:** add minor improvement to backend sharing logic and extend rigorous coverage of critical functionalities in improved atomic unit tests ([#4627](https://github.com/uzh-bf/klicker-uzh/issues/4627)) ([48e2506](https://github.com/uzh-bf/klicker-uzh/commit/48e25063900afc81f79f52283d5c925d153433bd))
* **packages/graphql:** implement access validation function and corresponding unit tests ([#4622](https://github.com/uzh-bf/klicker-uzh/issues/4622)) ([a4e4bbe](https://github.com/uzh-bf/klicker-uzh/commit/a4e4bbe89731b082f2be07aa5fba4826d1a38cdb))
* **packages/graphql:** implement backend logic for sharing functionalities of practice quizzes, microlearning and group activities ([#4676](https://github.com/uzh-bf/klicker-uzh/issues/4676)) ([592d997](https://github.com/uzh-bf/klicker-uzh/commit/592d99765be0ee9c0fa1927beecd1af6c6d3d60b))
* **packages/graphql:** implement catalog assignment validation function and corresponding unit tests ([#4623](https://github.com/uzh-bf/klicker-uzh/issues/4623)) ([d48f193](https://github.com/uzh-bf/klicker-uzh/commit/d48f1935c29a08bb336a034690cbd704ca104deb))
* **packages/graphql:** validate required access rights directly on mutation list ([#4624](https://github.com/uzh-bf/klicker-uzh/issues/4624)) ([82e7e1f](https://github.com/uzh-bf/klicker-uzh/commit/82e7e1f79cddc9a3386ed79c65c1b19eb715cbce))
* **packages/graphql:** validate required access rights directly on query list ([#4625](https://github.com/uzh-bf/klicker-uzh/issues/4625)) ([031ec7e](https://github.com/uzh-bf/klicker-uzh/commit/031ec7ef2537279a8fa716b4757ae443d28691ad))
* **packages/util:** improve efficiency of derived permission recomputation for entire objects ([#4674](https://github.com/uzh-bf/klicker-uzh/issues/4674)) ([7c28746](https://github.com/uzh-bf/klicker-uzh/commit/7c28746b51d79043b283ff0514341148327843fa))
* **packages/util:** improve efficiency of derived permission recomputation for specific users in permissions module ([1478dc3](https://github.com/uzh-bf/klicker-uzh/commit/1478dc3957e16294e206e1fb44d9ae917138b61e))
* replace live quiz overview on course with new activity list when feature flag is set ([#4668](https://github.com/uzh-bf/klicker-uzh/issues/4668)) ([a31e5d5](https://github.com/uzh-bf/klicker-uzh/commit/a31e5d55b97982c8e641e30405a3242848324f01))
* update frontend and backend logic for existing sharing functionalities to be consistent with new derived permissions scheme ([#4614](https://github.com/uzh-bf/klicker-uzh/issues/4614)) ([e8b8fe2](https://github.com/uzh-bf/klicker-uzh/commit/e8b8fe2e31f5e66b2003bbffd6bb25fee8469c01))

## [3.3.0-alpha.49](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.48...v3.3.0-alpha.49) (2025-04-13)


### Bug Fixes

* **apps/frontend-manage:** make sure that autosaved element content is correctly reset on element save ([#4611](https://github.com/uzh-bf/klicker-uzh/issues/4611)) ([d2e6038](https://github.com/uzh-bf/klicker-uzh/commit/d2e60385191f1a783defb6e99654b01ca08e5b1c))
* **cypress:** resolve flakiness in cypress template workflow ([#4613](https://github.com/uzh-bf/klicker-uzh/issues/4613)) ([0ad28b6](https://github.com/uzh-bf/klicker-uzh/commit/0ad28b6350f5cc7df5b6e1e386f895a7b0e96b9d))

## [3.3.0-alpha.48](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.47...v3.3.0-alpha.48) (2025-04-07)


### Bug Fixes

* **apps/frontend-manage:** ensure that question collapsible is correctly updated on instance switch ([a636a23](https://github.com/uzh-bf/klicker-uzh/commit/a636a23ac5f13cf1d1f16f77672744ffd6773ebc))

## [3.3.0-alpha.47](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.46...v3.3.0-alpha.47) (2025-04-04)


### Features

* add content element support for live quizzes ([#4600](https://github.com/uzh-bf/klicker-uzh/issues/4600)) ([3b11f00](https://github.com/uzh-bf/klicker-uzh/commit/3b11f00cb6821c3076c1ce8a335f2bc00ed0a463))
* **apps/frontend-manage:** add evaluation view for flashcard elements ([#4603](https://github.com/uzh-bf/klicker-uzh/issues/4603)) ([423dd85](https://github.com/uzh-bf/klicker-uzh/commit/423dd8503103b9de85eac495e1af07e366825c0e))


### Bug Fixes

* **apps/frontend-manage:** add scrolling on case study evaluation sidebar on overflow ([86d24fb](https://github.com/uzh-bf/klicker-uzh/commit/86d24fb0337f5e1f1e4384ff09bc6ae7b63069e8))
* **apps/frontend-manage:** resolve issues with height of question collapsible on activity evaluation ([#4604](https://github.com/uzh-bf/klicker-uzh/issues/4604)) ([1609804](https://github.com/uzh-bf/klicker-uzh/commit/16098048ba571d930f4eb63c818e67918c28e5b7))


### Enhancements

* allow lecturer to access activity preview for past microlearnings ([#4601](https://github.com/uzh-bf/klicker-uzh/issues/4601)) ([6554b72](https://github.com/uzh-bf/klicker-uzh/commit/6554b726a55f1091ca718f2d7011f710dd7e0239))
* **apps/frontend-manage:** improve efficiency of live quiz embedding modal ([#4602](https://github.com/uzh-bf/klicker-uzh/issues/4602)) ([b099b78](https://github.com/uzh-bf/klicker-uzh/commit/b099b784071ebd845d6ecac35d58e1367441ffc8))

## [3.3.0-alpha.46](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.45...v3.3.0-alpha.46) (2025-04-02)


### Bug Fixes

* ensure that KPRIM questions are also accepted with all-wrong answer options ([#4599](https://github.com/uzh-bf/klicker-uzh/issues/4599)) ([abe263c](https://github.com/uzh-bf/klicker-uzh/commit/abe263cbba04cd6b16490af244eb783f6ac5ce8c))


### Enhancements

* **apps/frontend-manage:** automatically load template inputs and add option to reset inputs ([#4596](https://github.com/uzh-bf/klicker-uzh/issues/4596)) ([a2f23a3](https://github.com/uzh-bf/klicker-uzh/commit/a2f23a3e3baa838b26e5528b20cb6ef65fe391c5))
* **cypress:** replace repetitive element creation in UI with direct database interations during e2e testing ([#4597](https://github.com/uzh-bf/klicker-uzh/issues/4597)) ([b82b75b](https://github.com/uzh-bf/klicker-uzh/commit/b82b75b7da0d7bbe5adf5e987e533224eb43f897))

## [3.3.0-alpha.45](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.44...v3.3.0-alpha.45) (2025-03-31)


### Bug Fixes

* **packages/graphql:** ensure that links between templates and required resources are updated on element instance update ([#4594](https://github.com/uzh-bf/klicker-uzh/issues/4594)) ([19f5116](https://github.com/uzh-bf/klicker-uzh/commit/19f51167d0009975b8cf6530c971229eeef68439))

## [3.3.0-alpha.44](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.43...v3.3.0-alpha.44) (2025-03-29)


### Documentation

* update grading logic docs to include option to modify base points on element ([822d216](https://github.com/uzh-bf/klicker-uzh/commit/822d216836a9d89f18ea546bfcbbd29bfcdd5d69))


### Other

* **apps/frontend-manage:** fix layout of live quiz qr code modal ([50546a7](https://github.com/uzh-bf/klicker-uzh/commit/50546a7dde1fb5223ecc20dbdc9c50f0776cea9b))


### Enhancements

* add course practice quiz and microlearning lists on student frontend (including LTI integration) ([#4588](https://github.com/uzh-bf/klicker-uzh/issues/4588)) ([72a374f](https://github.com/uzh-bf/klicker-uzh/commit/72a374fe5a7c1665f74cd23bff17e9ca5a9c24f4))
* **apps/frontend-manage:** add option to trigger refetch of answer collections on element edit modal options ([#4592](https://github.com/uzh-bf/klicker-uzh/issues/4592)) ([b0589e0](https://github.com/uzh-bf/klicker-uzh/commit/b0589e051abb98bd19dd5c6076bbe8445a1da200))
* **apps/frontend-manage:** add qr code popover for activity lists ([3cefb7b](https://github.com/uzh-bf/klicker-uzh/commit/3cefb7b879efabe53ae86e5f86759f785004a518))
* **apps/frontend-manage:** extend answer collection viewing modal with accordion and search functionality ([#4591](https://github.com/uzh-bf/klicker-uzh/issues/4591)) ([f6138ce](https://github.com/uzh-bf/klicker-uzh/commit/f6138cee5d6b6aef3c0151b65df2f0e9ae51b47b))
* **apps/frontend-manage:** extend evaluation view for case study elements with step criteria ([#4589](https://github.com/uzh-bf/klicker-uzh/issues/4589)) ([c588638](https://github.com/uzh-bf/klicker-uzh/commit/c5886387e3f23558a1c836e0ab6f19af021a4071))
* **apps/frontend-manage:** improve UI components of for answer collection editing and add search functionality ([#4590](https://github.com/uzh-bf/klicker-uzh/issues/4590)) ([fcc5ff2](https://github.com/uzh-bf/klicker-uzh/commit/fcc5ff2baae0038c395376f152aec47513a5041e))
* **apps/frontend-manage:** track solution and explanation toggle evaluation states in session storage ([531662b](https://github.com/uzh-bf/klicker-uzh/commit/531662b761a99fbe98b866cdd99f41f9cf0ca5f7))
* improve display of content element, improve display of question content on library (raw text with max lines), foundations for content element in LQ ([#4593](https://github.com/uzh-bf/klicker-uzh/issues/4593)) ([d688918](https://github.com/uzh-bf/klicker-uzh/commit/d68891876d92bb041aabde7305bfb9f15d5cbd09))

## [3.3.0-alpha.43](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.42...v3.3.0-alpha.43) (2025-03-25)

## [3.3.0-alpha.42](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.41...v3.3.0-alpha.42) (2025-03-25)


### Bug Fixes

* **apps/frontend-manage:** remove maximum length for labels on case study likert scale criterion ([3f7278f](https://github.com/uzh-bf/klicker-uzh/commit/3f7278f87307e7a4636d3b6bb3095baa08324f86))

## [3.3.0-alpha.41](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.40...v3.3.0-alpha.41) (2025-03-25)


### Bug Fixes

* **apps/frontend-manage:** make sure that missing mode attribute on case study criteria is handled gracefully when loaded from local storage ([6cfb45c](https://github.com/uzh-bf/klicker-uzh/commit/6cfb45c77e2429b3184b84ad81369097f506e0e9))


### Enhancements

* **apps/frontend-manage:** update validation logic for step and likert criteria on case study elements to support exact solutions ([#4584](https://github.com/uzh-bf/klicker-uzh/issues/4584)) ([5d2cdfd](https://github.com/uzh-bf/klicker-uzh/commit/5d2cdfd91445835f6d638365cbd75f1089d550c0))

## [3.3.0-alpha.40](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.39...v3.3.0-alpha.40) (2025-03-25)


### Features

* add possibility to update element instances included in activity templates ([#4583](https://github.com/uzh-bf/klicker-uzh/issues/4583)) ([63e2cbf](https://github.com/uzh-bf/klicker-uzh/commit/63e2cbf87393dd9f62452660eec8fdb475e29eb6))
* add support for step / likert scale criteria on case study elements ([#4582](https://github.com/uzh-bf/klicker-uzh/issues/4582)) ([133d039](https://github.com/uzh-bf/klicker-uzh/commit/133d03998893982b9a0afc3b6a75a27de1741553))

## [3.3.0-alpha.39](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.38...v3.3.0-alpha.39) (2025-03-25)


### Bug Fixes

* **apps/frontend-manage:** fix inconsistencies with filtering and search on catalog ([30922cd](https://github.com/uzh-bf/klicker-uzh/commit/30922cd90b05e0cf75e3fdb0ecdf0e5e2f9e1bc5))
* **packages/graphql:** make sure that base points are set correctly on demo live quiz ([fa07846](https://github.com/uzh-bf/klicker-uzh/commit/fa0784692ed966c27ee65f073c5c39730525c062))


### Enhancements

* **apps/frontend-manage:** improve live quiz template view and template conversion modal ([#4581](https://github.com/uzh-bf/klicker-uzh/issues/4581)) ([0cb3ebe](https://github.com/uzh-bf/klicker-uzh/commit/0cb3ebeae1f33d090a8f391cdde421d6b4fc3570))

## [3.3.0-alpha.38](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.37...v3.3.0-alpha.38) (2025-03-23)


### Bug Fixes

* **apps/frontend-manage:** resolve issues with case study options updates on criterion or item deletion ([#4580](https://github.com/uzh-bf/klicker-uzh/issues/4580)) ([59b846d](https://github.com/uzh-bf/klicker-uzh/commit/59b846d1baf8c686cf33725450b070ee25fbf4c0))


### Enhancements

* **apps/frontend-manage:** add option to show explanation on evaluation view ([#4579](https://github.com/uzh-bf/klicker-uzh/issues/4579)) ([7c68282](https://github.com/uzh-bf/klicker-uzh/commit/7c68282f1c8c81e6929fc1215902fd8f403dd014))

## [3.3.0-alpha.37](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.36...v3.3.0-alpha.37) (2025-03-23)


### Features

* make base points on elements optional and update corresponding grading logic ([#4576](https://github.com/uzh-bf/klicker-uzh/issues/4576)) ([ebcd959](https://github.com/uzh-bf/klicker-uzh/commit/ebcd959d5b17e1128197f37abc6355e9f3b295b1))

## [3.3.0-alpha.36](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.35...v3.3.0-alpha.36) (2025-03-21)


### Features

* rework logic for editing and duplicating activities with respect to instance handling ([#4574](https://github.com/uzh-bf/klicker-uzh/issues/4574)) ([39100ac](https://github.com/uzh-bf/klicker-uzh/commit/39100ac7f94163a26ab24e542cd4605f40803762))


### Bug Fixes

* **apps/frontend-manage:** resolve re-rendering cycle on live quiz template view preview component ([bb2bdf6](https://github.com/uzh-bf/klicker-uzh/commit/bb2bdf69458d96f3cd225c59aa2aff79c872bc3a))
* **apps/frontend-manage:** separate element and element instance previews ([#4573](https://github.com/uzh-bf/klicker-uzh/issues/4573)) ([9803244](https://github.com/uzh-bf/klicker-uzh/commit/9803244d96a8ba50cf65362e5667dfd54720e540))
* **packages/graphql:** make sure that graphql test suite runs sequentially ([#4568](https://github.com/uzh-bf/klicker-uzh/issues/4568)) ([a2beb1d](https://github.com/uzh-bf/klicker-uzh/commit/a2beb1da6ae31074e2d5ba456ed4503ebd9e8209))
* **packages/graphql:** resolve cache update issue when adding templates to catalog collections ([d5a520d](https://github.com/uzh-bf/klicker-uzh/commit/d5a520d5397e3fee06077f477a51e8ea0c36d298))
* **packages/graphql:** resolve issue where options and answer collections need to be correctly fetched and combined for template usage ([38105ba](https://github.com/uzh-bf/klicker-uzh/commit/38105ba62c8c39487918f14787602caf1c82ffab))


### Enhancements

* add creation logic for live quiz templates ([#4553](https://github.com/uzh-bf/klicker-uzh/issues/4553)) ([c3133cb](https://github.com/uzh-bf/klicker-uzh/commit/c3133cbca71a00b08ec369997c51f42ba689eb78))
* add option for owner to use own template through live quiz list ([0e5c447](https://github.com/uzh-bf/klicker-uzh/commit/0e5c447e89767f9eb0c355c14182237a1479a1b7))
* add possibility to replace template instances with existing elements ([#4561](https://github.com/uzh-bf/klicker-uzh/issues/4561)) ([5232771](https://github.com/uzh-bf/klicker-uzh/commit/523277110d65a1d0233cd1971a85e70ae09fdeeb))
* implement functionalities to add and remove live quiz templates to catalog ([#4556](https://github.com/uzh-bf/klicker-uzh/issues/4556)) ([a0193c3](https://github.com/uzh-bf/klicker-uzh/commit/a0193c3fa37f001c347b8d7baa8d4a97f7c56050))
* implement live quiz template element selection or creation functionalities ([#4559](https://github.com/uzh-bf/klicker-uzh/issues/4559)) ([648dff0](https://github.com/uzh-bf/klicker-uzh/commit/648dff07a572d457db16336b668c89785b787cc9))
* implement submission logic for live quiz templates ([#4567](https://github.com/uzh-bf/klicker-uzh/issues/4567)) ([3d6da8b](https://github.com/uzh-bf/klicker-uzh/commit/3d6da8bd61f6a8f7888369dbddacc78a6f841d9c))
* **packages/graphql:** block deletion or removal of answer collections that are linked to activity templates ([#4570](https://github.com/uzh-bf/klicker-uzh/issues/4570)) ([f108904](https://github.com/uzh-bf/klicker-uzh/commit/f10890489ead82eeebc610f72a0587089918214a))
* **packages/graphql:** implement access control for template queries in backend ([#4565](https://github.com/uzh-bf/klicker-uzh/issues/4565)) ([d212b6d](https://github.com/uzh-bf/klicker-uzh/commit/d212b6d2a306699c1103169d75bc68e34b157c58))
* show warning if a template element is already available in the user's account (name comparison) ([#4562](https://github.com/uzh-bf/klicker-uzh/issues/4562)) ([55ee230](https://github.com/uzh-bf/klicker-uzh/commit/55ee2308f91790b20b6420fb71feee5b691fd886))
* support editing and deletion functionalities for live quiz templates ([#4554](https://github.com/uzh-bf/klicker-uzh/issues/4554)) ([d7ac248](https://github.com/uzh-bf/klicker-uzh/commit/d7ac2481b22bd57db7ff9064e277c2ee15209778))
* support the creation of new elements through the live quiz template view ([#4564](https://github.com/uzh-bf/klicker-uzh/issues/4564)) ([aaaf8db](https://github.com/uzh-bf/klicker-uzh/commit/aaaf8db1ef2665f6838ed51fc881de6bc6a10a88))


### Other

* **apps/frontend-manage:** improve UX for element content blocks in live quiz template and switching logic ([4ad7991](https://github.com/uzh-bf/klicker-uzh/commit/4ad7991cb08598409ce7c4a210af6d7c938f64ea))
* **apps/frontend-manage:** improve UX for live quiz template workflow with unified styling logic ([#4571](https://github.com/uzh-bf/klicker-uzh/issues/4571)) ([100a91f](https://github.com/uzh-bf/klicker-uzh/commit/100a91f8de6b84187f4fd427b728d0ca2f4e492e))
* implement structure, live quiz settings, and state management for live quiz templates ([#4558](https://github.com/uzh-bf/klicker-uzh/issues/4558)) ([302df98](https://github.com/uzh-bf/klicker-uzh/commit/302df987bdd9b21df8890843a63207478ebf7c26))


### Refactors

* update pothos input types to standardized reference-based setup ([6f015c6](https://github.com/uzh-bf/klicker-uzh/commit/6f015c63ad15744897a09d3d6fcda9f4b2636cf2))

## [3.3.0-alpha.35](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.34...v3.3.0-alpha.35) (2025-03-12)


### Bug Fixes

* **apps/frontend-manage:** dynamically adapt position of react-select depending on positioning ([213c794](https://github.com/uzh-bf/klicker-uzh/commit/213c794f91cddc330fdbcc8ed0aa7c0ec4896580))
* **packages/shared-components:** update hover and disabled styling for choices question response buttons ([1a40646](https://github.com/uzh-bf/klicker-uzh/commit/1a4064601bb4ed730a87dc5b9659fc50c767e5aa))


### Refactors

* **apps/frontend-manage:** make catalog collection access routing based ([ba170f1](https://github.com/uzh-bf/klicker-uzh/commit/ba170f19f1b442761d87e3b8ce24b58c2fb895b9))

## [3.3.0-alpha.34](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.33...v3.3.0-alpha.34) (2025-03-12)


### Bug Fixes

* **packages/shared-components:** ensure that choices answer options wrap correctly on overflow ([570987b](https://github.com/uzh-bf/klicker-uzh/commit/570987b547a7ec9dd1064196b01ff01a705df3e0))

## [3.3.0-alpha.33](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.32...v3.3.0-alpha.33) (2025-03-11)


### Features

* implement direct sharing functionality for answer collections ([#4527](https://github.com/uzh-bf/klicker-uzh/issues/4527)) ([a783aeb](https://github.com/uzh-bf/klicker-uzh/commit/a783aeb88956c8c5fa842e8a02ea85eedfdac08b))
* introduce catalog collections and corresponding sharing functionalities ([#4536](https://github.com/uzh-bf/klicker-uzh/issues/4536)) ([ac9cf0f](https://github.com/uzh-bf/klicker-uzh/commit/ac9cf0f696cfb4fc65900d6956b562f2c67b7bb5))
* introduce write and admin permission levels for answer collections ([#4529](https://github.com/uzh-bf/klicker-uzh/issues/4529)) ([4f1c0ae](https://github.com/uzh-bf/klicker-uzh/commit/4f1c0ae406773c3c227cc51772c58a2115823d72))


### Bug Fixes

* ensure that live quiz is removed from course on corresponding wizard selection when editing ([#4551](https://github.com/uzh-bf/klicker-uzh/issues/4551)) ([df74b24](https://github.com/uzh-bf/klicker-uzh/commit/df74b24cf4f8b5c4422339eddc1842ea06d4973f))


### Refactors

* combine access change modals into single component and generalize access requests ([#4546](https://github.com/uzh-bf/klicker-uzh/issues/4546)) ([cc0492d](https://github.com/uzh-bf/klicker-uzh/commit/cc0492d38b95ffb30e3f91f69d7591ffb64531a5))
* combine sharing modals into generic approach with properly separated logic ([#4545](https://github.com/uzh-bf/klicker-uzh/issues/4545)) ([67aab2d](https://github.com/uzh-bf/klicker-uzh/commit/67aab2d3502eed0c2f6511bf3587757dc4c33d8e))
* simplify data structures and logic for sharing and catalog collections ([#4541](https://github.com/uzh-bf/klicker-uzh/issues/4541)) ([2db9bf9](https://github.com/uzh-bf/klicker-uzh/commit/2db9bf9ad066de92c4994ba44c75c40fe158a410))
* simplify service functions to leverage shared logic between object types ([#4548](https://github.com/uzh-bf/klicker-uzh/issues/4548)) ([ed91c0b](https://github.com/uzh-bf/klicker-uzh/commit/ed91c0b75d0691627b16b7d78d681b622cef132f))
* unify graphql catalog and sharing operations for different object types with same return types ([#4547](https://github.com/uzh-bf/klicker-uzh/issues/4547)) ([277e868](https://github.com/uzh-bf/klicker-uzh/commit/277e868a96c24ff418cc6ff7adeddfa4733d6db8))
* unify ownership transfer modals across different object types ([#4543](https://github.com/uzh-bf/klicker-uzh/issues/4543)) ([8716bf6](https://github.com/uzh-bf/klicker-uzh/commit/8716bf6f2c9181333a81acade4919dfa1d2559ce))


### Enhancements

* add badges to illustrate access level and make sure permission form clears after submission ([34a1d11](https://github.com/uzh-bf/klicker-uzh/commit/34a1d11968a6802d491d4b0d2406cbd41c12e81b))
* add functionality for editors to change name of catalog collection and approve associated requests ([#4539](https://github.com/uzh-bf/klicker-uzh/issues/4539)) ([aa5715c](https://github.com/uzh-bf/klicker-uzh/commit/aa5715c31ade9c9e62aed692402bde57344213ad))
* add unit testing with database interactions for graphql package ([#4549](https://github.com/uzh-bf/klicker-uzh/issues/4549)) ([8c60f85](https://github.com/uzh-bf/klicker-uzh/commit/8c60f85ee3eaaf548e8a32934bc9c9cd855644d0))
* **apps/frontend-manage:** replace actions on catalog objects with dropdown and update test suite ([#4537](https://github.com/uzh-bf/klicker-uzh/issues/4537)) ([fee8faf](https://github.com/uzh-bf/klicker-uzh/commit/fee8fafa38438d43f47a053dbe7729173fc3759e))
* **apps/frontend-manage:** show sharing functionalities for object admin or owner on catalog object ([#4538](https://github.com/uzh-bf/klicker-uzh/issues/4538)) ([8aca9bb](https://github.com/uzh-bf/klicker-uzh/commit/8aca9bb1915f2f2747b0cb8f8be50224110c9173))
* extend links between objects and catalog collections to many-to-many relation ([#4533](https://github.com/uzh-bf/klicker-uzh/issues/4533)) ([abe2006](https://github.com/uzh-bf/klicker-uzh/commit/abe20062cfc7d028a707bddad24b364358d484b4))
* implement possibility to revoke access to unused answer collections ([#4532](https://github.com/uzh-bf/klicker-uzh/issues/4532)) ([a1230d9](https://github.com/uzh-bf/klicker-uzh/commit/a1230d94d6d7f9745cb1069082a9cc6161f67a1b))
* implement possibility to transfer ownership of an answer collection ([#4531](https://github.com/uzh-bf/klicker-uzh/issues/4531)) ([5329b1b](https://github.com/uzh-bf/klicker-uzh/commit/5329b1b6ab47ea8cca535857813ff28df1b69d68))
* introduce activity template database structures and add hidden UI elements for template creation dialog ([#4550](https://github.com/uzh-bf/klicker-uzh/issues/4550)) ([04e14ab](https://github.com/uzh-bf/klicker-uzh/commit/04e14ab5950e7147bf7272ad0953f680431608c5))
* reorganize page structure and improve actions and modals for answer collections ([#4526](https://github.com/uzh-bf/klicker-uzh/issues/4526)) ([d65f772](https://github.com/uzh-bf/klicker-uzh/commit/d65f772b736373bfe0e4a8d6b99f3e1cb18f8fa7))

## [3.3.0-alpha.32](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.31...v3.3.0-alpha.32) (2025-02-28)


### Bug Fixes

* **packages/graphql:** fetch complete evaluation data for completed microlearnings as well ([925e950](https://github.com/uzh-bf/klicker-uzh/commit/925e950c6785e40451f9e667f79ae5c77b16d11f))

## [3.3.0-alpha.31](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.30...v3.3.0-alpha.31) (2025-02-23)


### Bug Fixes

* **packages/graphql:** make sure correct week start dates are used for timeline entry aggregation ([#4524](https://github.com/uzh-bf/klicker-uzh/issues/4524)) ([43eef34](https://github.com/uzh-bf/klicker-uzh/commit/43eef34b67e75b27976701958437568aaa8664eb))

## [3.3.0-alpha.30](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.29...v3.3.0-alpha.30) (2025-02-22)


### Bug Fixes

* **apps/frontend-pwa:** ensure that level avatars are displayed correctly ([a048f8c](https://github.com/uzh-bf/klicker-uzh/commit/a048f8c484901b49a1acefb71df2aa65ec55808e))
* fetch correct timeline entries based on participation link for student course insights ([ec835f8](https://github.com/uzh-bf/klicker-uzh/commit/ec835f82d7f06535fcee141184ebbc33be2bf999))
* **packages/graphql:** ensure that ordering of course and biweekly leaderboard are identical ([abbdf65](https://github.com/uzh-bf/klicker-uzh/commit/abbdf65d0ba446c1dd821ca6dc92339cd207175f))
* resolve cache issues with course leaderboard joining ([95004cc](https://github.com/uzh-bf/klicker-uzh/commit/95004cc486d8dea26a640f30cde32297f65a01b1))

## [3.3.0-alpha.29](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.28...v3.3.0-alpha.29) (2025-02-20)


### Bug Fixes

* **apps/docs:** ensure that login button in docs menubar directly leads to manage application ([717b495](https://github.com/uzh-bf/klicker-uzh/commit/717b495344c6200e01eb70130f50e8a2e143d208))
* link timeline entry with participation and ensure correct aggregation of collected points depending on participation isActive ([#4519](https://github.com/uzh-bf/klicker-uzh/issues/4519)) ([704d9a6](https://github.com/uzh-bf/klicker-uzh/commit/704d9a64251baa1530641660591d5c85ec966246))
* resolve issues with weekly leaderboard computation and improve data updates ([#4518](https://github.com/uzh-bf/klicker-uzh/issues/4518)) ([9d905e0](https://github.com/uzh-bf/klicker-uzh/commit/9d905e078f67e5170030f0c2f66775c011347438))


### Refactors

* **packages/graphql:** refactor live quiz ending and group activity grading finalization into clean transactions ([#4510](https://github.com/uzh-bf/klicker-uzh/issues/4510)) ([33cc508](https://github.com/uzh-bf/klicker-uzh/commit/33cc508fe5b054a1eb759d75d6129316f3638201))


### Enhancements

* add first version of student insights timeline and bi-weekly leaderboard ([#4517](https://github.com/uzh-bf/klicker-uzh/issues/4517)) ([f4b20e4](https://github.com/uzh-bf/klicker-uzh/commit/f4b20e43e5c17a68dec8aa60b796b64f125d2941))
* add lecturer course leaderboards containing collected points rolling over last 7 or 14 days ([#4521](https://github.com/uzh-bf/klicker-uzh/issues/4521)) ([e8baacc](https://github.com/uzh-bf/klicker-uzh/commit/e8baacc70067515fdf3c5519305e19a858f9df09))
* compute or update weekly timeline entries with daily cronjob ([#4512](https://github.com/uzh-bf/klicker-uzh/issues/4512)) ([aca1b5b](https://github.com/uzh-bf/klicker-uzh/commit/aca1b5bfcb61f222751bea2b164c5128e780e6cb))
* implement bi-weekly course leaderboard view on student frontend ([#4515](https://github.com/uzh-bf/klicker-uzh/issues/4515)) ([febe5ad](https://github.com/uzh-bf/klicker-uzh/commit/febe5ad877f2cd6f581cd269522faefde77a3e26))
* implement weekly and bi-weekly custom leaderboard views on lecturer frontend ([#4514](https://github.com/uzh-bf/klicker-uzh/issues/4514)) ([d628418](https://github.com/uzh-bf/klicker-uzh/commit/d6284183855455d1111a9e71ac35a463c53cfa86))
* set up data structure for student timeline tracking and update corresponding response mutations ([#4509](https://github.com/uzh-bf/klicker-uzh/issues/4509)) ([ae230f3](https://github.com/uzh-bf/klicker-uzh/commit/ae230f3be33d0907f5e98f014cd22c7323010fea))


### Other

* **apps/auth:** update already signed in view with improved labeling ([#4522](https://github.com/uzh-bf/klicker-uzh/issues/4522)) ([a963e3a](https://github.com/uzh-bf/klicker-uzh/commit/a963e3a6e07961d9658c8132394a3a223b3595d4))

## [3.3.0-alpha.28](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.27...v3.3.0-alpha.28) (2025-02-20)


### Bug Fixes

* **packages/graphql:** ensure that course leaderboard entry is correctly removed on leaderboard leaving ([db5e805](https://github.com/uzh-bf/klicker-uzh/commit/db5e80520424abd54a5e3b614de7e78dfaa84059))


### Enhancements

* **apps/frontend-manage:** improve case study evaluation histogram component with extended logic ([#4520](https://github.com/uzh-bf/klicker-uzh/issues/4520)) ([54224e9](https://github.com/uzh-bf/klicker-uzh/commit/54224e96c0a3f8808fbfce11e5648368132ad4eb))

## [3.3.0-alpha.27](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.26...v3.3.0-alpha.27) (2025-02-19)


### Bug Fixes

* **apps/frontend-manage:** disable animation on case study evaluation scatter plots ([dc37349](https://github.com/uzh-bf/klicker-uzh/commit/dc373494f5f6d24d383b31903ed8b780284dd693))
* **apps/frontend-manage:** ensure that chart on evaluation view is initialized correctly ([791c347](https://github.com/uzh-bf/klicker-uzh/commit/791c347cb20d4b3c1786e99794f2df9de3158f30))
* **apps/frontend-manage:** fix number of bins and corresponding labels on case study histogram evaluation plot ([6581f9c](https://github.com/uzh-bf/klicker-uzh/commit/6581f9c20108a147aca760fecee17aa88bb9451f))
* **apps/frontend-manage:** remove white text style from choices sidebar answer options ([78718f4](https://github.com/uzh-bf/klicker-uzh/commit/78718f461fd490b39a63ba2219bedea0618f1edb))
* **packages/shared-components:** ensure that selection answer options are cleared after submission ([8612fa3](https://github.com/uzh-bf/klicker-uzh/commit/8612fa31b66dad5f690880dd78f733691074c97d))
* **packages/shared-components:** resolve issue with table resorting on live quiz evaluation re-fetch ([#4516](https://github.com/uzh-bf/klicker-uzh/issues/4516)) ([5c477fa](https://github.com/uzh-bf/klicker-uzh/commit/5c477fab3beede466f28a0ed3d49b8272c00038a))

## [3.3.0-alpha.26](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.25...v3.3.0-alpha.26) (2025-02-13)


### Bug Fixes

* **apps/frontend-manage:** ensure that course selection in wizards updates correctly ([b70c718](https://github.com/uzh-bf/klicker-uzh/commit/b70c7185ffee5815c67ba231d4f5779c6a55bf43))
* **apps/frontend-manage:** fix translations in stack and block creation step ([49b4920](https://github.com/uzh-bf/klicker-uzh/commit/49b4920a45fd82998c0a381fb33d6901e9919223))


### Enhancements

* **apps/frontend-manage:** add QR modal to live quiz list for embedding ([#4508](https://github.com/uzh-bf/klicker-uzh/issues/4508)) ([7038636](https://github.com/uzh-bf/klicker-uzh/commit/7038636e117bc2871975624e638ac3bb3f1b74b7))

## [3.3.0-alpha.25](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.24...v3.3.0-alpha.25) (2025-02-07)


### Features

* add support for case study elements in group activities ([#4496](https://github.com/uzh-bf/klicker-uzh/issues/4496)) ([c469cda](https://github.com/uzh-bf/klicker-uzh/commit/c469cda7a8c4417b49cc4c57c35ab841fe47321e))
* add support for case study elements in live quizzes ([#4494](https://github.com/uzh-bf/klicker-uzh/issues/4494)) ([43322e8](https://github.com/uzh-bf/klicker-uzh/commit/43322e81a7fab1c778edd4b3eb970196806de391))
* implement frontend components for case study element student view ([#4484](https://github.com/uzh-bf/klicker-uzh/issues/4484)) ([b783a81](https://github.com/uzh-bf/klicker-uzh/commit/b783a81bd71eae6d0ab33baeff450b2c49e48c3e))
* implement support for case study elements in practice quizzes, corresponding grading logic, and evaluation computation ([#4486](https://github.com/uzh-bf/klicker-uzh/issues/4486)) ([8db0541](https://github.com/uzh-bf/klicker-uzh/commit/8db05415f6cee50f2824f3aee44276cc13564018))
* support new case study elements on activity evaluation for asynchronous activities with scatter plots ([#4492](https://github.com/uzh-bf/klicker-uzh/issues/4492)) ([1409952](https://github.com/uzh-bf/klicker-uzh/commit/1409952666eee73f294b8149ea13c7d0ac2d3f79))


### Bug Fixes

* **apps/frontend-manage:** fix redirect from /sessions to /quizzes evaluation and resolve bug with undefined evaluation instance ([#4507](https://github.com/uzh-bf/klicker-uzh/issues/4507)) ([035c81d](https://github.com/uzh-bf/klicker-uzh/commit/035c81d4b630037fd609b7a84031a2fd6b5b8665))
* **apps/frontend-manage:** make sure that live quiz evaluation is shown for past completed live quizzes with feedbacks only ([#4503](https://github.com/uzh-bf/klicker-uzh/issues/4503)) ([edcbafb](https://github.com/uzh-bf/klicker-uzh/commit/edcbafb8df9de368734eb069932c9d879dafd670))
* **apps/frontend-manage:** remove loading states in element edit modal causeed by missing answer collection ([58887c9](https://github.com/uzh-bf/klicker-uzh/commit/58887c99e3b56caa745eac881cc57a6c9c99fcfb))
* **apps/frontend-pwa:** ensure that inputs on case study element are correctly disabled after answer submission ([#4499](https://github.com/uzh-bf/klicker-uzh/issues/4499)) ([8b8908e](https://github.com/uzh-bf/klicker-uzh/commit/8b8908e62067fa1f94018273c05b71a4ead8cd0b))
* **apps/office-addin:** update manifest version and fix URL replacement ([723bf20](https://github.com/uzh-bf/klicker-uzh/commit/723bf202fbac9cd8511849b222e02e97f9cdc808))
* **packages/graphql:** ensure that results and anonymous results are correctly combined for case study element instances ([9f37966](https://github.com/uzh-bf/klicker-uzh/commit/9f37966d9cffd4c6b01267194d72ec15f8ff26c2))
* resolve caching issues related to answer collections and separate querying logic for improved efficiency ([#4498](https://github.com/uzh-bf/klicker-uzh/issues/4498)) ([661f871](https://github.com/uzh-bf/klicker-uzh/commit/661f87198f51958a21eb49572458e249fdc9e790))
* resolve issues with live quiz wizard validation, update student UI components, and upgrade cypress ([#4502](https://github.com/uzh-bf/klicker-uzh/issues/4502)) ([16ccdf6](https://github.com/uzh-bf/klicker-uzh/commit/16ccdf6fd0cb01feda8ba3e0c34cb973b9059eb5))


### Other

* **apps/frontend-manage:** add missing legends and axis labels to case study evaluation views ([ee515e0](https://github.com/uzh-bf/klicker-uzh/commit/ee515e0d83bdb319c6cda9ce25a1317df8f51a4d))


### Enhancements

* add element instance structure and extend seed for case study elements ([#4483](https://github.com/uzh-bf/klicker-uzh/issues/4483)) ([7496832](https://github.com/uzh-bf/klicker-uzh/commit/7496832beb42ef8ea45b21b909c23d06bc906b51))
* add evaluation components and computation logic for case study elements in practice quizzes ([#4487](https://github.com/uzh-bf/klicker-uzh/issues/4487)) ([c628725](https://github.com/uzh-bf/klicker-uzh/commit/c6287259828c97774c59a900d9db1d7973bf9339))
* add histogram evaluation plots for case study elements ([#4493](https://github.com/uzh-bf/klicker-uzh/issues/4493)) ([89d3a67](https://github.com/uzh-bf/klicker-uzh/commit/89d3a67aa10aa97cc86724a8b246f1e1f0243da9))
* add list of activities affected by element instance update to UI and resolve logic issues ([#4504](https://github.com/uzh-bf/klicker-uzh/issues/4504)) ([90230a5](https://github.com/uzh-bf/klicker-uzh/commit/90230a52d0dd3d4168b8359cf555790e8b1fbdfa))
* add manipulation functionality (creation and editing) for case-study elements ([#4481](https://github.com/uzh-bf/klicker-uzh/issues/4481)) ([9c65728](https://github.com/uzh-bf/klicker-uzh/commit/9c6572859a5a05c84172ad883c70f8c7bd60a32f))
* add support for case study elements to microlearnings and enable reloading evaluation ([#4490](https://github.com/uzh-bf/klicker-uzh/issues/4490)) ([a74a738](https://github.com/uzh-bf/klicker-uzh/commit/a74a738180936409913081761005cd884a5a0c26))
* **apps/frontend-manage:** add frontend components for case study sample solution definition ([#4478](https://github.com/uzh-bf/klicker-uzh/issues/4478)) ([597b290](https://github.com/uzh-bf/klicker-uzh/commit/597b2909bd71b9129a5d5789563cce9d18384c29))
* **apps/frontend-manage:** implement element preview for case study elements on modal ([#4485](https://github.com/uzh-bf/klicker-uzh/issues/4485)) ([2234b0f](https://github.com/uzh-bf/klicker-uzh/commit/2234b0f85fc7210e465805533287a39241daa307))
* **apps/frontend-manage:** introduce validation logic and error parsing for case study elements ([#4479](https://github.com/uzh-bf/klicker-uzh/issues/4479)) ([13afc8a](https://github.com/uzh-bf/klicker-uzh/commit/13afc8a281a577008995973ba9c7cceb776a6725))
* **apps/frontend-pwa:** show cases of case study sequentially in live quiz ([#4500](https://github.com/uzh-bf/klicker-uzh/issues/4500)) ([efc26de](https://github.com/uzh-bf/klicker-uzh/commit/efc26de7e3b20e18db7bdc4458fca0c439d2f6ca))
* **cypress:** extend test coverage to include element instance updates ([#4506](https://github.com/uzh-bf/klicker-uzh/issues/4506)) ([b34f1b2](https://github.com/uzh-bf/klicker-uzh/commit/b34f1b292dae3b842f62eb2a2db0d8a64841c997))
* define type structure for case study element and implement element modal UI (no sample solution) ([#4477](https://github.com/uzh-bf/klicker-uzh/issues/4477)) ([05ca31b](https://github.com/uzh-bf/klicker-uzh/commit/05ca31bf73b67b392ed347f32e51010a8d3ce8ae))

## [3.3.0-alpha.24](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.23...v3.3.0-alpha.24) (2025-02-06)


### Enhancements

* **apps/office-addin-v2:** rework office adding for improved stability, add redirect from sessions to quizzes for manage frontend ([#4505](https://github.com/uzh-bf/klicker-uzh/issues/4505)) ([e4bf983](https://github.com/uzh-bf/klicker-uzh/commit/e4bf98352646d9ff239f49d3d9b5d81b5db15e82))

## [3.3.0-alpha.23](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.22...v3.3.0-alpha.23) (2025-01-27)


### Bug Fixes

* resolve minor issues and include minor improvements for selection question and answer collections ([#4480](https://github.com/uzh-bf/klicker-uzh/issues/4480)) ([8ef43f7](https://github.com/uzh-bf/klicker-uzh/commit/8ef43f703cb1be5559517f6d04484e287921d1b5))

## [3.3.0-alpha.22](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.21...v3.3.0-alpha.22) (2025-01-23)


### Features

* add functionalities to import public answer collections and request access to restricted collections ([#4422](https://github.com/uzh-bf/klicker-uzh/issues/4422)) ([d31de0b](https://github.com/uzh-bf/klicker-uzh/commit/d31de0b54beaf31ec3d8a8a66a0dbcbd625f2280))
* add possibility to specify exact solutions for numerical questions ([#4419](https://github.com/uzh-bf/klicker-uzh/issues/4419)) ([4bdc708](https://github.com/uzh-bf/klicker-uzh/commit/4bdc70898ce878b2da81e3ce973881537b26f413))
* **apps/manage-frontend:** auto-save of user inputs in element edit modal ([#4474](https://github.com/uzh-bf/klicker-uzh/issues/4474)) ([367e5c2](https://github.com/uzh-bf/klicker-uzh/commit/367e5c25415bd6b6ca969d40d1ec1607bec87b8d))
* implement creation and editing of new selection question type ([#4437](https://github.com/uzh-bf/klicker-uzh/issues/4437)) ([d11d883](https://github.com/uzh-bf/klicker-uzh/commit/d11d883cb98fda3cb7bebf17a9c8250186dfb171))
* introduce answer collections and mechanisms to manage them ([#4421](https://github.com/uzh-bf/klicker-uzh/issues/4421)) ([3b45bb7](https://github.com/uzh-bf/klicker-uzh/commit/3b45bb76d44a2d1c7b4b6f8c43e7bbdd8f125d1d))


### Bug Fixes

* **apps/frontend-manage:** do not allow duplicate option values in answer collections ([#4449](https://github.com/uzh-bf/klicker-uzh/issues/4449)) ([1a1a69a](https://github.com/uzh-bf/klicker-uzh/commit/1a1a69ab6491fe4eb2f90723b423885878c2e679))
* **apps/frontend-manage:** ensure that element edit modal validation is triggered on element type change ([49da9f6](https://github.com/uzh-bf/klicker-uzh/commit/49da9f6874b2bd8ce2dc88f8e46552cfd87dd95a))
* **apps/frontend-pwa:** ensure that previous selection submissions are loaded correctly in microlearning ([#4443](https://github.com/uzh-bf/klicker-uzh/issues/4443)) ([37d7c83](https://github.com/uzh-bf/klicker-uzh/commit/37d7c8364f2334d808ffa566fc65aa76da2897f0))
* ensure that live quiz abortion modal also takes into account cached responses ([#4462](https://github.com/uzh-bf/klicker-uzh/issues/4462)) ([6b68040](https://github.com/uzh-bf/klicker-uzh/commit/6b68040faf27b4642e6e70d89a207c84aec6ca1e))
* **packages/grading:** ensure that exact numerical solutions are numerical or parse accordingly ([#4463](https://github.com/uzh-bf/klicker-uzh/issues/4463)) ([4aeac8a](https://github.com/uzh-bf/klicker-uzh/commit/4aeac8aa397b7648aeabbbcd0bf231a672ea8916))
* **packages/shared-components:** ensure that sample solutions are always visible on evaluation histogram ([#4420](https://github.com/uzh-bf/klicker-uzh/issues/4420)) ([d73c976](https://github.com/uzh-bf/klicker-uzh/commit/d73c97624f9d3920346eec2d210bfa7b2c2bccb1))


### Build and CI

* update pnpm in github workflows ([c50f772](https://github.com/uzh-bf/klicker-uzh/commit/c50f772fe26bd907d458faf63a58692d37e8d165))


### Dependencies

* add ts-node as dev dependency to grading and graphql packages ([#4456](https://github.com/uzh-bf/klicker-uzh/issues/4456)) ([379ff23](https://github.com/uzh-bf/klicker-uzh/commit/379ff232ae2d4fc34ec4dbe25ad168b989dfdee2))
* downgrade pnpm to latest stable version 9 ([3960220](https://github.com/uzh-bf/klicker-uzh/commit/3960220d97cb8f326a8c9c2f48bca2c7f92f375f))
* update pnpm and turbo, prevent lockfile issue in auth ([0efcd84](https://github.com/uzh-bf/klicker-uzh/commit/0efcd849619ff124d63cbe6e05775394e905e398))


### Refactors

* migrate answer collection sharing logic to new database structure ([#4451](https://github.com/uzh-bf/klicker-uzh/issues/4451)) ([53e3f55](https://github.com/uzh-bf/klicker-uzh/commit/53e3f55813ecd74c731f3bbdbc5ef7f867b8ec81))
* modify sharing logic of answer collections to be compatible with new catalog collection functionalities ([#4471](https://github.com/uzh-bf/klicker-uzh/issues/4471)) ([b55f9b2](https://github.com/uzh-bf/klicker-uzh/commit/b55f9b28e325e0b1d16498b04cbc5455ed4f4b3e))


### Enhancements

* add frontend components, submission logic, evaluation logic and evaluation visualization for selection questions in asynchronous activities ([#4442](https://github.com/uzh-bf/klicker-uzh/issues/4442)) ([3293842](https://github.com/uzh-bf/klicker-uzh/commit/3293842ed4cc015ef7ed8dd0b00b371e7bfc72db))
* add functionality to remove or delete answer collections, withdraw access requests, improve modification logic ([#4448](https://github.com/uzh-bf/klicker-uzh/issues/4448)) ([2ff28a5](https://github.com/uzh-bf/klicker-uzh/commit/2ff28a503250be438f26f42871982ba9310555af))
* add support for selection questions in group activities & grading and extend corresponding test suite ([#4446](https://github.com/uzh-bf/klicker-uzh/issues/4446)) ([6e86d35](https://github.com/uzh-bf/klicker-uzh/commit/6e86d3540964effd6668754aa432a692c6db7dec))
* add support for selection questions in live quiz ([#4447](https://github.com/uzh-bf/klicker-uzh/issues/4447)) ([ee954f1](https://github.com/uzh-bf/klicker-uzh/commit/ee954f117c8abfef69a9dda9436c3656d2025876))
* allow incomplete submissions for selection questions ([#4453](https://github.com/uzh-bf/klicker-uzh/issues/4453)) ([bb03ee1](https://github.com/uzh-bf/klicker-uzh/commit/bb03ee1e8c32767ebda1d05a0b690af6f3ad9a16))
* **apps/frontend-manage:** block deletion of answer collection entries used as solutions ([#4439](https://github.com/uzh-bf/klicker-uzh/issues/4439)) ([6cb6918](https://github.com/uzh-bf/klicker-uzh/commit/6cb69181ae8d68ff3da5339ad4b077a9470afdc2))
* **apps/frontend-manage:** make input on selection questions searchable ([#4452](https://github.com/uzh-bf/klicker-uzh/issues/4452)) ([3a74b12](https://github.com/uzh-bf/klicker-uzh/commit/3a74b12f6728861cb77a5fcfccc4c6563120f0d5))
* **apps/frontend-manage:** replace navigation on lecturer frontend ([#4469](https://github.com/uzh-bf/klicker-uzh/issues/4469)) ([39d3b8f](https://github.com/uzh-bf/klicker-uzh/commit/39d3b8f3fa557f5d2a1df2245eae648293c8dee3))
* implement asynchronous activity evaluation for new selection question type ([#4444](https://github.com/uzh-bf/klicker-uzh/issues/4444)) ([619ad2d](https://github.com/uzh-bf/klicker-uzh/commit/619ad2d5eff809451d5720d88a45e6c2e2926b08))
* implement element instance structure and frontend for selection questions ([#4440](https://github.com/uzh-bf/klicker-uzh/issues/4440)) ([b665f08](https://github.com/uzh-bf/klicker-uzh/commit/b665f08380333e2caa4f9d0f499d7083ee2bad10))
* implement grading logic and extend frontend components for selection question compatibility ([#4441](https://github.com/uzh-bf/klicker-uzh/issues/4441)) ([18dd974](https://github.com/uzh-bf/klicker-uzh/commit/18dd9744e8cce9e2efbbad5013b9d36fdcd74609))
* introduce approval process for requested access to answer collections ([#4425](https://github.com/uzh-bf/klicker-uzh/issues/4425)) ([545deae](https://github.com/uzh-bf/klicker-uzh/commit/545deaea2b295049bb31d61ffb670eadcad61391))
* introduce private and public preview feature flags ([#4473](https://github.com/uzh-bf/klicker-uzh/issues/4473)) ([8171873](https://github.com/uzh-bf/klicker-uzh/commit/8171873c79ef1b66f35f443f53feb6417f7fc400))
* **packages/grpahql:** add proper element options content validation to elements service ([#4468](https://github.com/uzh-bf/klicker-uzh/issues/4468)) ([2a4475c](https://github.com/uzh-bf/klicker-uzh/commit/2a4475cea5eae14ea651191257c8bff1e8fbf564))

## [3.3.0-alpha.21](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.20...v3.3.0-alpha.21) (2025-01-17)


### Bug Fixes

* **apps/frontend-manage:** ensure that answer feedbacks are properly validated and extend corresponding test suite ([#4464](https://github.com/uzh-bf/klicker-uzh/issues/4464)) ([eceb988](https://github.com/uzh-bf/klicker-uzh/commit/eceb9880def7a3e9774b56c6c23c78f4a66458c7))


### Refactors

* **cypress:** move hard-coded cypress test data to fixtures ([#4465](https://github.com/uzh-bf/klicker-uzh/issues/4465)) ([39e55ec](https://github.com/uzh-bf/klicker-uzh/commit/39e55ec4d2fd6a5b824b3b24ec996ca1b39258ae))

## [3.3.0-alpha.20](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.19...v3.3.0-alpha.20) (2025-01-16)


### Bug Fixes

* ensure that sample solutions and answer feedbacks are only stored in questions where the corresponding option is activated ([#4461](https://github.com/uzh-bf/klicker-uzh/issues/4461)) ([87cfc79](https://github.com/uzh-bf/klicker-uzh/commit/87cfc79099ccfd834af1f13a805e6fb12759e983))

## [3.3.0-alpha.19](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.18...v3.3.0-alpha.19) (2025-01-15)


### Bug Fixes

* **packages/graphql:** ensure that correctness attribute is set correctly in aggregated responses for open questions ([#4457](https://github.com/uzh-bf/klicker-uzh/issues/4457)) ([bf44e23](https://github.com/uzh-bf/klicker-uzh/commit/bf44e23d3cfa33bb3b1da2ca416c0d8b1a2ae0a3))


### Enhancements

* add possibility to change points awarded by default and for correct answers in live quizzes ([#4459](https://github.com/uzh-bf/klicker-uzh/issues/4459)) ([532024b](https://github.com/uzh-bf/klicker-uzh/commit/532024b5c8a0e83a22da50b3f621e07a02e870e6))
* **apps/docs:** extend documentation with new customizable live quiz grading functionalities ([#4460](https://github.com/uzh-bf/klicker-uzh/issues/4460)) ([7215369](https://github.com/uzh-bf/klicker-uzh/commit/7215369c4f4f948da2db9eccbc18183188012854))

## [3.3.0-alpha.18](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.17...v3.3.0-alpha.18) (2025-01-06)


### Bug Fixes

* **apps/frontend-pwa:** resolve issue with wrong updates when voting on feedback responses ([#4431](https://github.com/uzh-bf/klicker-uzh/issues/4431)) ([c350ca5](https://github.com/uzh-bf/klicker-uzh/commit/c350ca569ff53d7918c753c677b2a9a6bae99b90))


### Enhancements

* **apps/docs:** extend documentation and restructure static folder ([#4436](https://github.com/uzh-bf/klicker-uzh/issues/4436)) ([c399e25](https://github.com/uzh-bf/klicker-uzh/commit/c399e258d1eb361957a287a860023302da2e28eb))
* **apps/frontend-manage:** implement subscription for pinned feedbacks on live quiz lecturer view ([#4434](https://github.com/uzh-bf/klicker-uzh/issues/4434)) ([ca0fe30](https://github.com/uzh-bf/klicker-uzh/commit/ca0fe30aa8e5174f75712c6eee4e8aa741ff095b))
* **apps/frontend-manage:** make sure that live quiz deletion workflow is consistent with other deletions ([#4433](https://github.com/uzh-bf/klicker-uzh/issues/4433)) ([60c0768](https://github.com/uzh-bf/klicker-uzh/commit/60c076819df9e8e611880dce825a447bdfe53332))
* change published microlearning state to ended after end date and time ([#4435](https://github.com/uzh-bf/klicker-uzh/issues/4435)) ([e1612d6](https://github.com/uzh-bf/klicker-uzh/commit/e1612d65d87929edf00362e856c092f5e48eac0e))

## [3.3.0-alpha.17](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.16...v3.3.0-alpha.17) (2025-01-03)


### Bug Fixes

* ensure that live quiz evaluation continues to work in PPT addin with new paths ([#4428](https://github.com/uzh-bf/klicker-uzh/issues/4428)) ([e8f20d6](https://github.com/uzh-bf/klicker-uzh/commit/e8f20d61fea935c405ec474ed09934ac676235c2))


### Enhancements

* **apps/docs:** add about page ([#4376](https://github.com/uzh-bf/klicker-uzh/issues/4376)) ([62d556a](https://github.com/uzh-bf/klicker-uzh/commit/62d556a0477b65a01aa78a97fe23483f12010779))

## [3.3.0-alpha.16](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.15...v3.3.0-alpha.16) (2024-12-27)


### Bug Fixes

* **apps/frontend-manage:** do not distinguish between results and anonymous results in live quizzes ([77ed91f](https://github.com/uzh-bf/klicker-uzh/commit/77ed91f7116e4939ff3306c8186a2593ec730185))
* **packages/graphql:** ensure that live quiz evaluation for free text questions without sample solution does not break ([#4415](https://github.com/uzh-bf/klicker-uzh/issues/4415)) ([5ca0d5f](https://github.com/uzh-bf/klicker-uzh/commit/5ca0d5f8accf9481ab88d0e7a147fb4af6fd2b81))

## [3.3.0-alpha.15](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.14...v3.3.0-alpha.15) (2024-12-23)


### Other

* **apps/frontend-manage:** add visual separation between selection areas for practice quiz and microlearning activities ([76cdf9b](https://github.com/uzh-bf/klicker-uzh/commit/76cdf9b23aabc42634da5ef101364a6ecccbb90a))

## [3.3.0-alpha.14](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.13...v3.3.0-alpha.14) (2024-12-23)


### Enhancements

* **apps/frontend-manage:** add number of completed activities to participant activity performance table on analytics dashboard ([#4414](https://github.com/uzh-bf/klicker-uzh/issues/4414)) ([1993e1f](https://github.com/uzh-bf/klicker-uzh/commit/1993e1f7117da51d8cfe172b4471226dc6a3518b))

## [3.3.0-alpha.13](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.12...v3.3.0-alpha.13) (2024-12-23)


### Features

* add initial version of learning analytics computation and dashboard illustrations ([#4211](https://github.com/uzh-bf/klicker-uzh/issues/4211)) ([d14d9dc](https://github.com/uzh-bf/klicker-uzh/commit/d14d9dc9ce3bee77da8fe68c441ba7d353525ec0))
* add scripts to compute periodic participant learning analytics from past question response details ([#4213](https://github.com/uzh-bf/klicker-uzh/issues/4213)) ([a1736ff](https://github.com/uzh-bf/klicker-uzh/commit/a1736ff46f6e7ccb43def0b292ea3df977f3e7f9))


### Bug Fixes

* **apps/analytics:** ensure that correct response data is queried for course-duration participant analytics ([#4386](https://github.com/uzh-bf/klicker-uzh/issues/4386)) ([e8f2791](https://github.com/uzh-bf/klicker-uzh/commit/e8f2791bd619d35cea6b933213180c8c32651b3f))
* **apps/analytics:** ensure that free text questions without sample solution are handled correctly ([4ca93c7](https://github.com/uzh-bf/klicker-uzh/commit/4ca93c704f047b0822945e2fb3b42372e255eb33))
* **apps/frontend-manage:** ensure that activity evaluation sidebar rescales during resizing ([1e721db](https://github.com/uzh-bf/klicker-uzh/commit/1e721db621603d1275e995958f0f01a8aabca755))
* **cypress:** resolve translation issue in microlearning test workflow ([#4411](https://github.com/uzh-bf/klicker-uzh/issues/4411)) ([c4b22e0](https://github.com/uzh-bf/klicker-uzh/commit/c4b22e002a027f6ed1c14a3b86980973727db5e1))


### Other

* **apps/analytics:** organize performance analytics in tab structure ([#4404](https://github.com/uzh-bf/klicker-uzh/issues/4404)) ([09b14b1](https://github.com/uzh-bf/klicker-uzh/commit/09b14b11dd246083a5f1fce2e13bf3c44e62b415))


### Dependencies

* upgrade to prisma 6.1.0 ([#4403](https://github.com/uzh-bf/klicker-uzh/issues/4403)) ([1a7b2eb](https://github.com/uzh-bf/klicker-uzh/commit/1a7b2ebf78b96a812058ab7c2684e20ab1de7641))


### Enhancements

* add first version of activity dashboard with daily and weekly student activity charts ([#4393](https://github.com/uzh-bf/klicker-uzh/issues/4393)) ([b8a134a](https://github.com/uzh-bf/klicker-uzh/commit/b8a134aec969f2f369a345ba71ca8930164350ff))
* add python logic to compute daily participant analytics based on question response details ([#4212](https://github.com/uzh-bf/klicker-uzh/issues/4212)) ([ed7e745](https://github.com/uzh-bf/klicker-uzh/commit/ed7e7452f7c7bb5a34a05a3f66f6ad9ab4f4de94))
* **apps/analytics:** add computation logic for activity progress ([#4392](https://github.com/uzh-bf/klicker-uzh/issues/4392)) ([28d64f6](https://github.com/uzh-bf/klicker-uzh/commit/28d64f67f952aa009e0f879a8bba5466f68e15ff))
* **apps/analytics:** add computation logic for instance and activity performance analytics ([#4391](https://github.com/uzh-bf/klicker-uzh/issues/4391)) ([a04be0a](https://github.com/uzh-bf/klicker-uzh/commit/a04be0a2adcc8e9b800987963e89c54d703d17dd))
* **apps/analytics:** add computation logic for participant activity performance ([#4409](https://github.com/uzh-bf/klicker-uzh/issues/4409)) ([ebbb581](https://github.com/uzh-bf/klicker-uzh/commit/ebbb58147adf80ca911a2254bc43f06fa06963d6))
* **apps/analytics:** add computation logic for participant course performance ([#4390](https://github.com/uzh-bf/klicker-uzh/issues/4390)) ([cb471c3](https://github.com/uzh-bf/klicker-uzh/commit/cb471c3f16659b4e763d028815d6b8398718c799))
* **apps/analytics:** add course data comparison for weekly student activity chart ([#4394](https://github.com/uzh-bf/klicker-uzh/issues/4394)) ([a799972](https://github.com/uzh-bf/klicker-uzh/commit/a799972b9e8eeed54620ca78bc4938297b987ddf))
* **apps/analytics:** add illustration of individual student performances ([#4400](https://github.com/uzh-bf/klicker-uzh/issues/4400)) ([5630619](https://github.com/uzh-bf/klicker-uzh/commit/56306191c037922a35b30813c13ce3030919d1f5))
* **apps/analytics:** add illustration of participant activity performance as table ([#4412](https://github.com/uzh-bf/klicker-uzh/issues/4412)) ([f8c8cb1](https://github.com/uzh-bf/klicker-uzh/commit/f8c8cb1e99c88e7bf1f385d0f032629faeca0837))
* **apps/analytics:** add illustrations for asynchronous activity progress on performance dashboard ([#4396](https://github.com/uzh-bf/klicker-uzh/issues/4396)) ([1310b0c](https://github.com/uzh-bf/klicker-uzh/commit/1310b0cf36585ffcc55f6c28dec921b7d801468f))
* **apps/analytics:** add illustrations for performance rates on activities and instances ([#4398](https://github.com/uzh-bf/klicker-uzh/issues/4398)) ([dd3014f](https://github.com/uzh-bf/klicker-uzh/commit/dd3014f22b0028678a44b7a55089427939640b13))
* **apps/analytics:** add logic for computation of participant course analytics ([#4387](https://github.com/uzh-bf/klicker-uzh/issues/4387)) ([4b60b7e](https://github.com/uzh-bf/klicker-uzh/commit/4b60b7e8bf53a7ff07e281243d262a7f1c6693fa))
* **apps/analytics:** add logic for the computation of aggregated course analytics ([#4388](https://github.com/uzh-bf/klicker-uzh/issues/4388)) ([4e11fa1](https://github.com/uzh-bf/klicker-uzh/commit/4e11fa103a6dc4502b32236c3afc90391a2a5d05))
* **apps/analytics:** add overview of element feedbacks on activities and instances ([#4401](https://github.com/uzh-bf/klicker-uzh/issues/4401)) ([990cd6f](https://github.com/uzh-bf/klicker-uzh/commit/990cd6f7031ce03a5a4aab45c83efc09d4b907b9))
* **apps/analytics:** add scripts for the computation of aggregated analytics ([#4385](https://github.com/uzh-bf/klicker-uzh/issues/4385)) ([76c2300](https://github.com/uzh-bf/klicker-uzh/commit/76c2300929e935b253c3fdb6df1200ea3aff3459))
* **apps/analytics:** add student activity to learning analytics activity dashboard ([#4395](https://github.com/uzh-bf/klicker-uzh/issues/4395)) ([69cc23b](https://github.com/uzh-bf/klicker-uzh/commit/69cc23b4fd92a0d7320286642bbb020d2f43e881))
* **apps/analytics:** allow switching between courses and activities on analytics dashboards ([#4406](https://github.com/uzh-bf/klicker-uzh/issues/4406)) ([4a6f88e](https://github.com/uzh-bf/klicker-uzh/commit/4a6f88ee9307e04ab1fdbb7c651b8c843de5dd01))
* **apps/analytics:** implement quiz analytics dashboard for asynchronous activities ([#4405](https://github.com/uzh-bf/klicker-uzh/issues/4405)) ([6fa3bb6](https://github.com/uzh-bf/klicker-uzh/commit/6fa3bb6184c3290302b18b178b9f0d26570c8fd4))
* **apps/frontend-manage:** add links from and to learning analytics pages behind feature flag ([#4408](https://github.com/uzh-bf/klicker-uzh/issues/4408)) ([c8e79fc](https://github.com/uzh-bf/klicker-uzh/commit/c8e79fca7a33649e2d48bf80bb36b02db4221dd2))
* **apps/frontend-manage:** add loading state for comparison course loading on activity analytics dashboard ([189cfed](https://github.com/uzh-bf/klicker-uzh/commit/189cfed0cff359487de333f7672173b04a7e1c60))

## [3.3.0-alpha.12](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.11...v3.3.0-alpha.12) (2024-12-23)


### Dependencies

* upgrade azure functions tooling and pass --javascript flag to start commands ([05343ba](https://github.com/uzh-bf/klicker-uzh/commit/05343ba8943ca4881920b850bcec5b1a03a9003a))

## [3.3.0-alpha.11](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.10...v3.3.0-alpha.11) (2024-12-22)


### Features

* introduce activity preview for practice quizzes and microlearnings ([#4367](https://github.com/uzh-bf/klicker-uzh/issues/4367)) ([b014faa](https://github.com/uzh-bf/klicker-uzh/commit/b014faa40c46f4371e663c05a13474a1dd21f715))


### Bug Fixes

* **apps/frontend-pwa:** correctly indicate student rank difference after live quiz block closure ([#4381](https://github.com/uzh-bf/klicker-uzh/issues/4381)) ([685ff39](https://github.com/uzh-bf/klicker-uzh/commit/685ff397e1387ac3752a403eb422ceda5db8cec4))
* ensure that app replicas variable in helmfile can be correctly read ([ad44023](https://github.com/uzh-bf/klicker-uzh/commit/ad44023f6c3162fdc7ac39ce027f3b743a50d8b2))
* improve live session to live quiz migration script ([#4368](https://github.com/uzh-bf/klicker-uzh/issues/4368)) ([48b5675](https://github.com/uzh-bf/klicker-uzh/commit/48b5675c90ea58c7247dfcdf9b6d63e462aa662f))
* message for PQ start date ([d2f3a43](https://github.com/uzh-bf/klicker-uzh/commit/d2f3a43592883cbb250b74b69ca366b8299c073e))
* migrate numerical question evaluation on asynchronous activities to new histogram ([#4340](https://github.com/uzh-bf/klicker-uzh/issues/4340)) ([9a54f78](https://github.com/uzh-bf/klicker-uzh/commit/9a54f78abf64a1ccfbdc2aea6b9651eaa629ab42))
* only parse solutions in processCachedData if they are not undefined ([20eb487](https://github.com/uzh-bf/klicker-uzh/commit/20eb4871d149f3acab911208f0d9da9ea78a8210))
* **packages/graphql:** await instance migrations in redis migration script ([c4e050f](https://github.com/uzh-bf/klicker-uzh/commit/c4e050f4549b64c9806222a4b1db1d601098d09e))
* **packages/graphql:** ensure we read the old instances by originalId from redis session ([53dcc38](https://github.com/uzh-bf/klicker-uzh/commit/53dcc38abb9465ed8ea1a89ae4178bfe538ccf55))
* **packages/graphql:** update getCachedBlockResults to fetch from redis sequentially to prevent instance mismatches due to ordering ([8fa77cb](https://github.com/uzh-bf/klicker-uzh/commit/8fa77cbe1bae7331b28329e465534248cd8de3ca))
* **packages/graphql:** use originalIds in live quiz migration where missing ([1cfab1c](https://github.com/uzh-bf/klicker-uzh/commit/1cfab1c4f1ca46b883dacf6ae98db2a97ec9311b))
* **packages/shared-components:** fix grid view of options on choices questions ([#4383](https://github.com/uzh-bf/klicker-uzh/issues/4383)) ([51bbba9](https://github.com/uzh-bf/klicker-uzh/commit/51bbba935c90b70aecdbb887dc5681d3d9506f54))
* use full combined results for student evaluation on asynchronous activities ([#4341](https://github.com/uzh-bf/klicker-uzh/issues/4341)) ([25859ff](https://github.com/uzh-bf/klicker-uzh/commit/25859ff0844c7635765b66cc623b5432a16f201b))


### Refactors

* add query components of running live quiz on lecturer and student views ([#4345](https://github.com/uzh-bf/klicker-uzh/issues/4345)) ([1e8b0c5](https://github.com/uzh-bf/klicker-uzh/commit/1e8b0c5f0918b428584a6c881a2f980396381355))
* implement functionalities for live quiz interaction besides question answering workflow ([#4352](https://github.com/uzh-bf/klicker-uzh/issues/4352)) ([6ce6287](https://github.com/uzh-bf/klicker-uzh/commit/6ce62876d7d2b33392d7c0b1c650b706d7ea69c3))
* migrate creation and editing process to new element instance structure ([#4343](https://github.com/uzh-bf/klicker-uzh/issues/4343)) ([524bb29](https://github.com/uzh-bf/klicker-uzh/commit/524bb298fc676ec9e8c02031bb742fc267de13d4))
* migrate live quiz evaluation to new database structure ([#4355](https://github.com/uzh-bf/klicker-uzh/issues/4355)) ([8dd73f1](https://github.com/uzh-bf/klicker-uzh/commit/8dd73f1dcefd14bd344fcfd8cc09be14b93e7e46))
* migrate live quiz execution (including cache operations) to new architecture ([#4353](https://github.com/uzh-bf/klicker-uzh/issues/4353)) ([4a1ddc5](https://github.com/uzh-bf/klicker-uzh/commit/4a1ddc58ed6617baa3fb6c941ff503e51a23888a))
* migrate live quiz to unified data structure (i.e., from question instances/blocks to element block and element instances) ([#4338](https://github.com/uzh-bf/klicker-uzh/issues/4338)) ([801d9f0](https://github.com/uzh-bf/klicker-uzh/commit/801d9f047fce4e348a47ab0f278d5123d0e554f0))
* migrate test seed and demo quiz to new live quiz structure ([#4351](https://github.com/uzh-bf/klicker-uzh/issues/4351)) ([218bdee](https://github.com/uzh-bf/klicker-uzh/commit/218bdeed6823e30ae1293ba549d162de8ad9ffc8))
* **packages/graphql:** merge functions into getCachedBlockResults ([20ab05a](https://github.com/uzh-bf/klicker-uzh/commit/20ab05a866ad5d73b38d05bf15a62ebd80330ee0))
* replace question preview with student element and move artificial instance computation to backend ([#4357](https://github.com/uzh-bf/klicker-uzh/issues/4357)) ([9a82194](https://github.com/uzh-bf/klicker-uzh/commit/9a82194d2a894b8577faa1df65d5e8b8002a744c))
* simplify response logic for element stacks and add unit testing ([#4337](https://github.com/uzh-bf/klicker-uzh/issues/4337)) ([72fa749](https://github.com/uzh-bf/klicker-uzh/commit/72fa74954bc4d56bca6349e78f25b0ca1db97a18))


### Enhancements

* add direct forwarding for live quiz evaluation embedding ([#4359](https://github.com/uzh-bf/klicker-uzh/issues/4359)) ([d56edb2](https://github.com/uzh-bf/klicker-uzh/commit/d56edb256f59aa002e1bc6e825051945a5ffc934))
* **apps/docs:** improve and extend landing page content and layout ([#4304](https://github.com/uzh-bf/klicker-uzh/issues/4304)) ([235b67a](https://github.com/uzh-bf/klicker-uzh/commit/235b67a89ad37c551623f5d3b63bd8df3eb9c5e0))
* **apps/frontend-manage:** extend question pool search with content and tags ([#4377](https://github.com/uzh-bf/klicker-uzh/issues/4377)) ([6a0894f](https://github.com/uzh-bf/klicker-uzh/commit/6a0894f9d042b679c5edba1708b1b55ba521837b))
* **apps/frontend-manage:** make activity evaluation pages resizable ([#4362](https://github.com/uzh-bf/klicker-uzh/issues/4362)) ([192ce17](https://github.com/uzh-bf/klicker-uzh/commit/192ce17551c2491371c58a2cfa4f046144b62d66))
* combine scheduling logic for practice quizzes into publication logic ([#4374](https://github.com/uzh-bf/klicker-uzh/issues/4374)) ([234ec9b](https://github.com/uzh-bf/klicker-uzh/commit/234ec9b9a3997b1ffb998a77a1de4b052ace9865))
* define new element blocks for improved live quiz data structure ([#4342](https://github.com/uzh-bf/klicker-uzh/issues/4342)) ([b8cef82](https://github.com/uzh-bf/klicker-uzh/commit/b8cef827ff5c5e3f442866d40da3163dd5aaa7e6))
* **docs:** add new use cases and improve website structure ([#4399](https://github.com/uzh-bf/klicker-uzh/issues/4399)) ([6d8aa25](https://github.com/uzh-bf/klicker-uzh/commit/6d8aa259b0940788a6cb0686c856a47854fa392a))
* introduce statistics for numerical questions in asynchronous activities ([#4354](https://github.com/uzh-bf/klicker-uzh/issues/4354)) ([7bc80d6](https://github.com/uzh-bf/klicker-uzh/commit/7bc80d6d8042438e1d728c9809f1a8f0d95664bf))
* **packages/graphql:** store correctness along open answers in live quiz results ([#4360](https://github.com/uzh-bf/klicker-uzh/issues/4360)) ([ec964c8](https://github.com/uzh-bf/klicker-uzh/commit/ec964c8c063a036e366e804b8112e1e7ae7fa73e))
* **packages/shared-components:** initially sort evaluation table charts by count ([#4382](https://github.com/uzh-bf/klicker-uzh/issues/4382)) ([371c5ad](https://github.com/uzh-bf/klicker-uzh/commit/371c5ad47e2183fa4351100c433847aed3e7804c))
* show live quiz description to students before first block activation ([#4379](https://github.com/uzh-bf/klicker-uzh/issues/4379)) ([cc424db](https://github.com/uzh-bf/klicker-uzh/commit/cc424dbf930dde270d908610b4ae1366d2e50b02))


### Dependencies

* **apps/frontend-manage:** move react-tagcloud to production deps ([1a789b7](https://github.com/uzh-bf/klicker-uzh/commit/1a789b71dfe7edf12b285ebaa1fa01c8ed34b311))
* remove circular dependency with @klicker-uzh/types and @klicker-uzh/prisma ([c29e798](https://github.com/uzh-bf/klicker-uzh/commit/c29e7988778cdc0a3a44d13a4212a2961deeb682))
* restore necessary production deps ([1d804f2](https://github.com/uzh-bf/klicker-uzh/commit/1d804f2bb00e83af56bd11c234e1590f6a5ca686))
* upgrade design system to include fix in free text field ([8ae67c3](https://github.com/uzh-bf/klicker-uzh/commit/8ae67c34679731cc76f39a6c2e53bf0da796fc5d))
* upgrade to prisma 6.1.0 ([eb7dcbf](https://github.com/uzh-bf/klicker-uzh/commit/eb7dcbfa0d9ea45997bb21c1f54d9173771833c3))

## [3.3.0-alpha.10](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.9...v3.3.0-alpha.10) (2024-11-18)


### Bug Fixes

* **apps/frontend-manage:** ensure edit modal does not load in empty state while network request is ongoing ([3662247](https://github.com/uzh-bf/klicker-uzh/commit/366224710ff888eba56e878cbf3b2a336af16543))

## [3.3.0-alpha.9](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.8...v3.3.0-alpha.9) (2024-11-13)


### Bug Fixes

* **apps/frontend-manage:** sample solution for free text questions should only be required conditionally ([#4371](https://github.com/uzh-bf/klicker-uzh/issues/4371)) ([9eef146](https://github.com/uzh-bf/klicker-uzh/commit/9eef146c15a2337e4d25ba04f0fdaf7be53b9a66))

## [3.3.0-alpha.8](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.7...v3.3.0-alpha.8) (2024-11-08)


### Bug Fixes

* **apps/frontend-manage:** make sure that runtime counter on live quiz cockpit does not trigger re-rendering of timeline ([#4364](https://github.com/uzh-bf/klicker-uzh/issues/4364)) ([d82f896](https://github.com/uzh-bf/klicker-uzh/commit/d82f89621a5b1faf25ca0748e5dcfaba73be156b))
* **apps/frontend-manage:** resolve NaN values on activity evaluation page ([a8c376a](https://github.com/uzh-bf/klicker-uzh/commit/a8c376ae4d033fc360326884625e8f41249f6907))
* **packages/graphql:** use average question response time to update average time on instance ([a05a253](https://github.com/uzh-bf/klicker-uzh/commit/a05a253bf4d13c71ef07d137e0e000daf01c80f6))


### Enhancements

* **apps/frontend-manage:** add completeness states to workflow component in wizards ([#4365](https://github.com/uzh-bf/klicker-uzh/issues/4365)) ([2e80627](https://github.com/uzh-bf/klicker-uzh/commit/2e8062782cdb24f9337a8eae48f7cc13a57f7f06))
* **apps/frontend-manage:** add survey banner to lecturer frontend ([d07ab42](https://github.com/uzh-bf/klicker-uzh/commit/d07ab421ce0adb84343385d984370ced40bff14c))

## [3.3.0-alpha.7](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.6...v3.3.0-alpha.7) (2024-11-05)


### Enhancements

* **apps/frontend-manage:** display QR code on evaluation page for live quizzes ([#4356](https://github.com/uzh-bf/klicker-uzh/issues/4356)) ([7a734d1](https://github.com/uzh-bf/klicker-uzh/commit/7a734d11aae77ae306c951388b8a22360a1162b9))

## [3.3.0-alpha.6](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.5...v3.3.0-alpha.6) (2024-11-03)


### Bug Fixes

* **packages/graphql:** ensure that repetition interval remains below maximum value ([#4348](https://github.com/uzh-bf/klicker-uzh/issues/4348)) ([30f4953](https://github.com/uzh-bf/klicker-uzh/commit/30f495306567711e237b7a3ddc950473aa82343e))

## [3.3.0-alpha.5](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.4...v3.3.0-alpha.5) (2024-10-31)


### Bug Fixes

* ensure that re-ordered answer options on choices questions are displayed consistently ([#4339](https://github.com/uzh-bf/klicker-uzh/issues/4339)) ([e139988](https://github.com/uzh-bf/klicker-uzh/commit/e1399888081f3389f7d0437be1c2e7b2041b3243))
* make sure that participants on group leaderboard are always in correct order ([7fb55ed](https://github.com/uzh-bf/klicker-uzh/commit/7fb55ed2031d26e6c8855f468b60fa9315f6960f))

## [3.3.0-alpha.4](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.3...v3.3.0-alpha.4) (2024-10-24)


### Bug Fixes

* **apps/backend-docker:** add types package in docker build ([7953cdd](https://github.com/uzh-bf/klicker-uzh/commit/7953cdd5049113dadf426758e8efa6e0f87c6103))
* **apps/frontend-manage:** ensure that course dates can be modified independent of stored activities ([#4336](https://github.com/uzh-bf/klicker-uzh/issues/4336)) ([2a12e2c](https://github.com/uzh-bf/klicker-uzh/commit/2a12e2c60d75548fb63efc7345f0e50c75f341b8))
* ensure remark-math does not break the syncpack check ([86cbe69](https://github.com/uzh-bf/klicker-uzh/commit/86cbe6947a88d67ead8bb7270cfd57a14b714a46))
* **packages/shared-components:** automatically show back side of flashcard when previous solution exists ([47d2ca7](https://github.com/uzh-bf/klicker-uzh/commit/47d2ca73d70fd3a087dd42d0462984f5de44c750))
* resolve scrolling issues on asynchronous activity evaluation ([21c8c94](https://github.com/uzh-bf/klicker-uzh/commit/21c8c9415fa1f0c32b0b114755db06e85ec0910c))


### Enhancements

* add possibility to specify multiple exact correct solutions to numerical questions ([#4334](https://github.com/uzh-bf/klicker-uzh/issues/4334)) ([b6b3a32](https://github.com/uzh-bf/klicker-uzh/commit/b6b3a321c4ecbf3e78dfd8f4df86abea7f59406c))


### Refactors

* extend graphql typing, resolve type errors, refactor legacy logic ([#4326](https://github.com/uzh-bf/klicker-uzh/issues/4326)) ([3d6d722](https://github.com/uzh-bf/klicker-uzh/commit/3d6d7229be71a606149ee697f83412afc28f5456))
* introduce proper element-dependent typing for question response and instance evaluation ([#4327](https://github.com/uzh-bf/klicker-uzh/issues/4327)) ([4d1421d](https://github.com/uzh-bf/klicker-uzh/commit/4d1421d58feabac2c518ba6567bed639989006a8))
* restructure question edit modal and resolve type errors ([#4330](https://github.com/uzh-bf/klicker-uzh/issues/4330)) ([b9c7807](https://github.com/uzh-bf/klicker-uzh/commit/b9c7807a3f47713f0b4485d762cbd1ecb935e20f))

## [3.3.0-alpha.3](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.2...v3.3.0-alpha.3) (2024-10-24)


### Features

* **apps/frontend-manage:** add search option for tags list ([#4290](https://github.com/uzh-bf/klicker-uzh/issues/4290)) ([21bb92f](https://github.com/uzh-bf/klicker-uzh/commit/21bb92fd23ca07ce860f8da999b27c5b4699deb7))


### Enhancements

* add possibility to check for single exact solution on numerical questions ([#4333](https://github.com/uzh-bf/klicker-uzh/issues/4333)) ([b5f558c](https://github.com/uzh-bf/klicker-uzh/commit/b5f558ca2315a4c526639c928c1f40926b0fdbd2))
* **apps/frontend-manage:** configure slate editor correctly and introduce typing ([#4324](https://github.com/uzh-bf/klicker-uzh/issues/4324)) ([53bf3cc](https://github.com/uzh-bf/klicker-uzh/commit/53bf3ccd8ebc2c029b944431b052d414baba0b19))

## [3.3.0-alpha.2](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.1...v3.3.0-alpha.2) (2024-10-17)


### Features

* add possibility to end microlearnings immediately including student-side subscriptions ([#4315](https://github.com/uzh-bf/klicker-uzh/issues/4315)) ([1a19b59](https://github.com/uzh-bf/klicker-uzh/commit/1a19b5941a70b3059e714578da43bb2cb82fec33))


### Bug Fixes

* add loading states where required and update live quiz deletion logic ([#4314](https://github.com/uzh-bf/klicker-uzh/issues/4314)) ([3ab1a1a](https://github.com/uzh-bf/klicker-uzh/commit/3ab1a1ab32aba83e42e92d7e37adf923900b0114))
* enforce in backend that no responses to past microlearning are accepted ([#4316](https://github.com/uzh-bf/klicker-uzh/issues/4316)) ([723350d](https://github.com/uzh-bf/klicker-uzh/commit/723350d989d11d8f2270045a1e39d84002a1985c))
* **packages/graphql:** allow moving course start date into the past ([#4311](https://github.com/uzh-bf/klicker-uzh/issues/4311)) ([e402d7e](https://github.com/uzh-bf/klicker-uzh/commit/e402d7ec44ccbc5ceb5078b8cfcdc5f9b270d144))


### Other

* **apps/frontend-manage:** display notification if course description is missing ([#4313](https://github.com/uzh-bf/klicker-uzh/issues/4313)) ([e1a27ac](https://github.com/uzh-bf/klicker-uzh/commit/e1a27ac924b60ee6e94c8912a96b5993cfdc5e08))


### Enhancements

* **apps/frontend-manage:** enforce that activity dates are consistent with course dates ([#4310](https://github.com/uzh-bf/klicker-uzh/issues/4310)) ([24e1bb9](https://github.com/uzh-bf/klicker-uzh/commit/24e1bb99210c57dd6d58ea4257cbf56d6821f62d))
* **apps/frontend-manage:** ensure that group activity can only be started after course start and group formation ([#4312](https://github.com/uzh-bf/klicker-uzh/issues/4312)) ([8fae5d7](https://github.com/uzh-bf/klicker-uzh/commit/8fae5d76bf5c3de83a6dbe9518cc3e01a229e8a3))

## [3.3.0-alpha.1](https://github.com/uzh-bf/klicker-uzh/compare/v3.3.0-alpha.0...v3.3.0-alpha.1) (2024-10-16)


### Bug Fixes

* ensure that feedback and response interactions return correct mutation content and trigger subscriptions ([#4309](https://github.com/uzh-bf/klicker-uzh/issues/4309)) ([140cabd](https://github.com/uzh-bf/klicker-uzh/commit/140cabd1636f2cbb49606aca30390ae8933ab85d))

## [3.3.0-alpha.0](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0...v3.3.0-alpha.0) (2024-10-16)


### Features

* add possibility to end group activity manually and introduce additional ended status ([#4303](https://github.com/uzh-bf/klicker-uzh/issues/4303)) ([fa6c196](https://github.com/uzh-bf/klicker-uzh/commit/fa6c196f8225e976b2d9ea656ed8b9f6a585dcc6))
* add possibility to start group activity synchronously before scheduled start date ([#4306](https://github.com/uzh-bf/klicker-uzh/issues/4306)) ([3e9b53e](https://github.com/uzh-bf/klicker-uzh/commit/3e9b53e93d0eb1f183f2aa81a0e65f4ad9cc3718))


### Refactors

* **cypress:** improve structure of test suite and separate deletion steps ([#4307](https://github.com/uzh-bf/klicker-uzh/issues/4307)) ([ef4e2d4](https://github.com/uzh-bf/klicker-uzh/commit/ef4e2d4611acf27667e3b3ed529106352addaacc))


### Enhancements

* **apps/frontend-pwa:** show scheduled activities on group activity list ([#4308](https://github.com/uzh-bf/klicker-uzh/issues/4308)) ([77fdd39](https://github.com/uzh-bf/klicker-uzh/commit/77fdd39682109149324e115ba77dcac193973d21))
* resolve seed-dependency of group activity through extended test suite ([#4305](https://github.com/uzh-bf/klicker-uzh/issues/4305)) ([dd00908](https://github.com/uzh-bf/klicker-uzh/commit/dd00908932eb6dc18201d9811636765d795dbf4e))

## [3.2.0](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-rc.5...v3.2.0) (2024-10-09)

## [3.2.0-rc.5](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-rc.4...v3.2.0-rc.5) (2024-10-09)


### Enhancements

* switch group activity publication to cronjob-based approach ([#4302](https://github.com/uzh-bf/klicker-uzh/issues/4302)) ([c13fcd9](https://github.com/uzh-bf/klicker-uzh/commit/c13fcd9d40e77c902d5952aa6cecac18145957be))

## [3.2.0-rc.4](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-rc.3...v3.2.0-rc.4) (2024-10-09)


### Bug Fixes

* **apps/frontend-manage:** properly enforce that end dates are after start dates and in the future ([#4301](https://github.com/uzh-bf/klicker-uzh/issues/4301)) ([048d296](https://github.com/uzh-bf/klicker-uzh/commit/048d296f297d8e2d1c6ad1e8e9e433b60fe9a5ed))


### Other

* **apps/frontend-manage:** update messages shown on creation editors and mark past courses ([#4300](https://github.com/uzh-bf/klicker-uzh/issues/4300)) ([9f8be29](https://github.com/uzh-bf/klicker-uzh/commit/9f8be29c87d0cfaf527683a2386496e8aed02462))


### Enhancements

* **cypress:** extend coverage of test suite, extract functions and simplify structure ([#4299](https://github.com/uzh-bf/klicker-uzh/issues/4299)) ([393e53e](https://github.com/uzh-bf/klicker-uzh/commit/393e53e59ed20d3143f23e5e36c63d829a278485))

## [3.2.0-rc.3](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-rc.2...v3.2.0-rc.3) (2024-10-05)


### Enhancements

* implement more detailed deletion confirmation modal for group activities ([#4298](https://github.com/uzh-bf/klicker-uzh/issues/4298)) ([6475876](https://github.com/uzh-bf/klicker-uzh/commit/64758767a68523531c303270b7958cad666892ef))
* implement more detailed deletion confirmation modal for microlearnings ([#4297](https://github.com/uzh-bf/klicker-uzh/issues/4297)) ([71743e5](https://github.com/uzh-bf/klicker-uzh/commit/71743e53ecd9ea8cb5d4e5a75f5369b84ccf6bef))
* implement more detailed deletion confirmation modal for practice quizzes ([#4296](https://github.com/uzh-bf/klicker-uzh/issues/4296)) ([c5e7599](https://github.com/uzh-bf/klicker-uzh/commit/c5e7599d8b6d22a927173cd4197e40d6e386073a))

## [3.2.0-rc.2](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-rc.1...v3.2.0-rc.2) (2024-10-05)


### Features

* allow deletion of all activities independent of status and distinguish between hard and soft deletion in backend ([#4294](https://github.com/uzh-bf/klicker-uzh/issues/4294)) ([6d47105](https://github.com/uzh-bf/klicker-uzh/commit/6d471052850537137138af3eafd7961827dd334e))


### Other

* replace select components through new and improve version ([#4295](https://github.com/uzh-bf/klicker-uzh/issues/4295)) ([57e1019](https://github.com/uzh-bf/klicker-uzh/commit/57e101934e00db44d8e7dbe0b6d96e8528fcb8f3))

## [3.2.0-rc.1](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-rc.0...v3.2.0-rc.1) (2024-10-04)


### Bug Fixes

* **apps/frontend-manage:** remove stopwords filter to ensure that search works as expected ([b7c0831](https://github.com/uzh-bf/klicker-uzh/commit/b7c08313e9542c12ac1aed44e137bc1c0f7eed8c))
* **apps/frontend-pwa:** ensure that LTI workflows are only triggered inside LMS environment ([#4292](https://github.com/uzh-bf/klicker-uzh/issues/4292)) ([8ca6946](https://github.com/uzh-bf/klicker-uzh/commit/8ca6946ae0ef5af97cf522352e47f7a4e76cb49f))
* ensure that lost modal styles are applied throughout application ([#4291](https://github.com/uzh-bf/klicker-uzh/issues/4291)) ([0774ff8](https://github.com/uzh-bf/klicker-uzh/commit/0774ff8cf39e621766137d6d3dfe75d4204c5fce))


### Enhancements

* add deletion confirmation steps to live quiz abortion process ([#4293](https://github.com/uzh-bf/klicker-uzh/issues/4293)) ([26af2c8](https://github.com/uzh-bf/klicker-uzh/commit/26af2c85f1742109f714306cb03549d2617bb9de))
* separate scheduling and publishing logic for microlearnings with cronjob ([#4289](https://github.com/uzh-bf/klicker-uzh/issues/4289)) ([c368dc9](https://github.com/uzh-bf/klicker-uzh/commit/c368dc99bcbd035b2a34b4ceb5c4ce1ec24567d9))

## [3.2.0-rc.0](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.37...v3.2.0-rc.0) (2024-10-03)


### Bug Fixes

* add missing instructions for answer selection on SC and MC questions in asynchronous activities ([c6ecc9c](https://github.com/uzh-bf/klicker-uzh/commit/c6ecc9cc070b3ab6b51d687fe96206ae20264cb9))
* aggregated results on element instance for numerical questions need to be computed based on hashed value ([#4286](https://github.com/uzh-bf/klicker-uzh/issues/4286)) ([2e09c5b](https://github.com/uzh-bf/klicker-uzh/commit/2e09c5beed82dd9406d5a49bb35730993402a86a))
* ensure that aggregated responses for open questions are consistent with response details ([#4288](https://github.com/uzh-bf/klicker-uzh/issues/4288)) ([538caf2](https://github.com/uzh-bf/klicker-uzh/commit/538caf20b14bdc8a94a618755972d88bb55ab645))
* ensure that element instances in microlearning have correct type ([#4285](https://github.com/uzh-bf/klicker-uzh/issues/4285)) ([2d3a9d0](https://github.com/uzh-bf/klicker-uzh/commit/2d3a9d0ddebc29a3bf9a6ca4ea38c865d8062cfb))


### Enhancements

* **apps/docs:** extend documentation with group activity videos and additional sections on gamification ([#4269](https://github.com/uzh-bf/klicker-uzh/issues/4269)) ([f8c1f54](https://github.com/uzh-bf/klicker-uzh/commit/f8c1f547e647c402fdc218671c3705c7717f2ba7))

## [3.2.0-alpha.37](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.36...v3.2.0-alpha.37) (2024-10-03)


### Features

* add possibility to archive past courses ([#4281](https://github.com/uzh-bf/klicker-uzh/issues/4281)) ([e71423a](https://github.com/uzh-bf/klicker-uzh/commit/e71423aea55f3a3027fa373d2c0b549191ea404f))
* add possibility to delete courses ([#4282](https://github.com/uzh-bf/klicker-uzh/issues/4282)) ([8d6cfa0](https://github.com/uzh-bf/klicker-uzh/commit/8d6cfa03768b73f2bdf04a718b3976ece22371ee))
* add possibility to extend microlearnings and group activities before end date ([#4283](https://github.com/uzh-bf/klicker-uzh/issues/4283)) ([7c84a59](https://github.com/uzh-bf/klicker-uzh/commit/7c84a597a3258e0bfdf9dcda6baee0f26408912b))


### Bug Fixes

* ensure that participant group names cannot be empty ([#4280](https://github.com/uzh-bf/klicker-uzh/issues/4280)) ([ba3fdda](https://github.com/uzh-bf/klicker-uzh/commit/ba3fdda3ec8724a6e04caaf09a62740645b839f2))


### Enhancements

* improve live quiz list and show participants on completed quizzes ([#4284](https://github.com/uzh-bf/klicker-uzh/issues/4284)) ([e356d43](https://github.com/uzh-bf/klicker-uzh/commit/e356d437c8fdc47cf0e96c1273e4bc9a75be521b))

## [3.2.0-alpha.36](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.35...v3.2.0-alpha.36) (2024-09-30)


### Bug Fixes

* ensure that originalId uniqueness is only enforced per user to allow same migration into multiple new accounts ([#4279](https://github.com/uzh-bf/klicker-uzh/issues/4279)) ([6e0bf17](https://github.com/uzh-bf/klicker-uzh/commit/6e0bf17221d1e25b62edfc3a4c960c36cf8b2ea7))

## [3.2.0-alpha.35](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.34...v3.2.0-alpha.35) (2024-09-24)


### Bug Fixes

* add missing translation for access link copy to clipboard ([d951488](https://github.com/uzh-bf/klicker-uzh/commit/d951488adb5376678fad1e59eb791fe8581cddec))

## [3.2.0-alpha.34](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.33...v3.2.0-alpha.34) (2024-09-24)


### Bug Fixes

* **apps/frontend-pwa:** do not show collected points when participating anonymously in microlearning ([8d81e80](https://github.com/uzh-bf/klicker-uzh/commit/8d81e8009e326d3a554f197a1c7fe562e34cf9d0))
* create a participation when logging in via LTI from a page within the course directory, redirect to new microlearning page with courseId param ([#4276](https://github.com/uzh-bf/klicker-uzh/issues/4276)) ([d298dda](https://github.com/uzh-bf/klicker-uzh/commit/d298dda96a45881e180c6303931c976f761fe22a))


### Enhancements

* **apps/frontend-pwa:** clearly mark email login to work as forgot password functionality ([#4275](https://github.com/uzh-bf/klicker-uzh/issues/4275)) ([a837902](https://github.com/uzh-bf/klicker-uzh/commit/a83790294bc338d4f316bc63d78259bbb5521e8a))
* ensure that each element stack in microlearning can only be submitted once ([#4278](https://github.com/uzh-bf/klicker-uzh/issues/4278)) ([f97dd60](https://github.com/uzh-bf/klicker-uzh/commit/f97dd6055f785459bb9f6498681624d93d9faa2c))
* show anonymous participant count on async activity evaluation ([#4277](https://github.com/uzh-bf/klicker-uzh/issues/4277)) ([0ac88ee](https://github.com/uzh-bf/klicker-uzh/commit/0ac88ee21d96f7d97672820e2472f97afc7604e1))

## [3.2.0-alpha.33](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.32...v3.2.0-alpha.33) (2024-09-23)


### Bug Fixes

* **apps/frontend-manage:** ensure that question preview on live quiz works as expected ([#4272](https://github.com/uzh-bf/klicker-uzh/issues/4272)) ([977ad2a](https://github.com/uzh-bf/klicker-uzh/commit/977ad2ab1825d55138ae50606da9c5313b466449))
* **apps/frontend-pwa:** show correct avatar and add form validation to group messages ([#4273](https://github.com/uzh-bf/klicker-uzh/issues/4273)) ([9729fd0](https://github.com/uzh-bf/klicker-uzh/commit/9729fd0bf165fbbe250da19774c16a2a2a7b1b90))


### Enhancements

* **apps/frontend-pwa:** improve layout of group messages ([#4274](https://github.com/uzh-bf/klicker-uzh/issues/4274)) ([8744f99](https://github.com/uzh-bf/klicker-uzh/commit/8744f99cf05be83d3f8a500aed79e0d81045677e))

## [3.2.0-alpha.32](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.31...v3.2.0-alpha.32) (2024-09-22)


### Features

* add simple group chat to allow communication in random groups ([#4271](https://github.com/uzh-bf/klicker-uzh/issues/4271)) ([6566344](https://github.com/uzh-bf/klicker-uzh/commit/65663444b2dad50e7bfdfbde68485543c9b159fb))


### Bug Fixes

* **apps/frontend-manage:** make sure that question text size on evaluation adjusts to corresponding setting ([0b00100](https://github.com/uzh-bf/klicker-uzh/commit/0b00100e7af2fab104064f2423c39f3d4ed8c073))


### Enhancements

* **apps/frontend-manage:** introduce new table component on asynchronous activity evaluation ([#4268](https://github.com/uzh-bf/klicker-uzh/issues/4268)) ([28d56d7](https://github.com/uzh-bf/klicker-uzh/commit/28d56d7517495bb1f605e572095829ad0d812dd3))

## [3.2.0-alpha.31](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.30...v3.2.0-alpha.31) (2024-09-19)

## [3.2.0-alpha.30](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.29...v3.2.0-alpha.30) (2024-09-19)


### Features

* add evaluation view for asynchronous activities ([#4265](https://github.com/uzh-bf/klicker-uzh/issues/4265)) ([2ea3b69](https://github.com/uzh-bf/klicker-uzh/commit/2ea3b6998279d07c67c044a2ef4549b32a3c40d5))


### Bug Fixes

* **apps/frontend-pwa:** make sure that practice quiz does not rerender every second due to time tracking ([#4266](https://github.com/uzh-bf/klicker-uzh/issues/4266)) ([533be1b](https://github.com/uzh-bf/klicker-uzh/commit/533be1b445b9de9e479261a090862c59711ebd9f))

## [3.2.0-alpha.29](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.28...v3.2.0-alpha.29) (2024-09-19)


### Bug Fixes

* **apps/frontend-pwa:** move microlearning index to server side props ([33d32cf](https://github.com/uzh-bf/klicker-uzh/commit/33d32cfdd2d6da90e1334f99b3894470ea14ba57))

## [3.2.0-alpha.28](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.27...v3.2.0-alpha.28) (2024-09-18)

## [3.2.0-alpha.27](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.26...v3.2.0-alpha.27) (2024-09-17)


### Features

* add possibility to specify customized bonus points logic for live quizzes ([#4262](https://github.com/uzh-bf/klicker-uzh/issues/4262)) ([9b5d199](https://github.com/uzh-bf/klicker-uzh/commit/9b5d199559987f3b39ca4b03458a3663db9ae901))


### Bug Fixes

* **apps/frontend-manage:** make sure that editor state is reset properly on closing after edit ([5e0be7e](https://github.com/uzh-bf/klicker-uzh/commit/5e0be7e1a02d8d4b0ff4c26ec420dc010e1d2f3d))
* **apps/frontend-manage:** make sure that group activity results are shown correctly on the lecturer grading view ([#4263](https://github.com/uzh-bf/klicker-uzh/issues/4263)) ([6d393db](https://github.com/uzh-bf/klicker-uzh/commit/6d393dbb5b1f93c2fe0cd33a673b9ac2a84ad06f))

## [3.2.0-alpha.26](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.25...v3.2.0-alpha.26) (2024-09-15)


### Enhancements

* **apps/frontend-manage:** add warning if free text questions without sample solution are added to stacks ([#4261](https://github.com/uzh-bf/klicker-uzh/issues/4261)) ([d2d793d](https://github.com/uzh-bf/klicker-uzh/commit/d2d793d23e9f1e87875acc2e460a30df29382c64))

## [3.2.0-alpha.25](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.24...v3.2.0-alpha.25) (2024-09-15)


### Features

* allow adding free text questions without sample solution to practice quizzes and microlearnings ([#4260](https://github.com/uzh-bf/klicker-uzh/issues/4260)) ([3da722c](https://github.com/uzh-bf/klicker-uzh/commit/3da722c3e705ff56dadd599616f0aedbde490259))

## [3.2.0-alpha.24](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.23...v3.2.0-alpha.24) (2024-09-12)


### Enhancements

* **apps/lti:** treat DF_DOMAIN differently in LTI service ([b79bbbb](https://github.com/uzh-bf/klicker-uzh/commit/b79bbbb224097a9923203a00ef5e36c13a606ba2))

## [3.2.0-alpha.23](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.22...v3.2.0-alpha.23) (2024-09-11)


### Enhancements

* **apps/frontend-manage:** limit group activity creation to courses where group creation is enabled ([#4259](https://github.com/uzh-bf/klicker-uzh/issues/4259)) ([2cb5d11](https://github.com/uzh-bf/klicker-uzh/commit/2cb5d110f64089a8612d13d289f3c170a983f727))

## [3.2.0-alpha.22](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.21...v3.2.0-alpha.22) (2024-09-11)


### Bug Fixes

* **packages/shared-components:** illustrate mean, meadian and other statistics with float precision ([#4256](https://github.com/uzh-bf/klicker-uzh/issues/4256)) ([8e15428](https://github.com/uzh-bf/klicker-uzh/commit/8e15428a30620f035ef07e2bb74cc3a76d616581))


### Enhancements

* **apps/docs:** extend documentation on randomized group creation, LTI integration and available element types ([#4255](https://github.com/uzh-bf/klicker-uzh/issues/4255)) ([8c3c62d](https://github.com/uzh-bf/klicker-uzh/commit/8c3c62d31202e1c8ca75013c7f7bcd7aba34a728))
* **apps/frontend-manage:** add back button to activity creation wizards ([#4253](https://github.com/uzh-bf/klicker-uzh/issues/4253)) ([67a20f3](https://github.com/uzh-bf/klicker-uzh/commit/67a20f3f2032c89b4a1c11981b4e1ea13979a26e))

## [3.2.0-alpha.21](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.20...v3.2.0-alpha.21) (2024-09-07)


### Bug Fixes

* ensure that validation in question edit modal works properly ([#4251](https://github.com/uzh-bf/klicker-uzh/issues/4251)) ([5e26453](https://github.com/uzh-bf/klicker-uzh/commit/5e2645381465ccfbf26dac17d2f36b380ef9e4bf))
* require that the user specifies sample solutions for open questions when activated ([#4252](https://github.com/uzh-bf/klicker-uzh/issues/4252)) ([0c5aa6b](https://github.com/uzh-bf/klicker-uzh/commit/0c5aa6b1c15e00813f4485e9380d53728ca527c7))

## [3.2.0-alpha.20](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.19...v3.2.0-alpha.20) (2024-09-06)


### Bug Fixes

* allow to choose group sizes on group enabling and fix final random group generation cronjob function ([#4248](https://github.com/uzh-bf/klicker-uzh/issues/4248)) ([625be35](https://github.com/uzh-bf/klicker-uzh/commit/625be351a87578977b242f5bd792a98a25f24f4a))
* **apps/frontend-manage:** ensure that course sizes remain editable when activating group formation ([69b1d48](https://github.com/uzh-bf/klicker-uzh/commit/69b1d48d3dbf248d7264ef9b1fc333f6745e91bc))
* **packages/graphql:** delete participant groups on deletion of participant if empty ([#4249](https://github.com/uzh-bf/klicker-uzh/issues/4249)) ([dd8a47e](https://github.com/uzh-bf/klicker-uzh/commit/dd8a47e9c2580c1defe465d6f597d171ce5b4075))

## [3.2.0-alpha.19](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.18...v3.2.0-alpha.19) (2024-09-05)


### Dependencies

* **apps/func-*:** upgrade azure functions dependencies ([3148512](https://github.com/uzh-bf/klicker-uzh/commit/3148512e62cc32c845c91f27531332bf0cd5ed50))


### Enhancements

* improve handled edge cases in group assignment cronjobs ([#4247](https://github.com/uzh-bf/klicker-uzh/issues/4247)) ([8c1bdd2](https://github.com/uzh-bf/klicker-uzh/commit/8c1bdd261a1a582b8709005682407cc3ce6c1edb))

## [3.2.0-alpha.18](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.17...v3.2.0-alpha.18) (2024-09-04)


### Enhancements

* **apps/frontend-manage:** improve data table, improve layout on course overview ([#4244](https://github.com/uzh-bf/klicker-uzh/issues/4244)) ([a1b8fcd](https://github.com/uzh-bf/klicker-uzh/commit/a1b8fcdda12e864ace1ace1b34532e56b486ad9c))

## [3.2.0-alpha.17](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.16...v3.2.0-alpha.17) (2024-09-04)


### Features

* add settings for randomized group assignment ([#4218](https://github.com/uzh-bf/klicker-uzh/issues/4218)) ([ca902ab](https://github.com/uzh-bf/klicker-uzh/commit/ca902ab862a46c446f6bdfbfe6256f7ccf6df85d))


### Bug Fixes

* **analytics:** competency aggregation ([aa982fc](https://github.com/uzh-bf/klicker-uzh/commit/aa982fc9a94d26078cd961da4e9b8642edd116cb))
* **apps/frontend-manage:** make sure that element font size on stack creation remains consistent ([f17a414](https://github.com/uzh-bf/klicker-uzh/commit/f17a4149d2f618807d45e0000a120fdac5d82ec6))
* ensure that group deadline and course end dates can be modified ([c151f5f](https://github.com/uzh-bf/klicker-uzh/commit/c151f5f0086fbc87416191bfdbb5fad6fa6b0f9e))


### Enhancements

* add backend logic and cronjobs for randomized group creation ([#4234](https://github.com/uzh-bf/klicker-uzh/issues/4234)) ([bd254c3](https://github.com/uzh-bf/klicker-uzh/commit/bd254c35ba9293d33808b79020c09df27cbc32e5))
* add emails for automated group assignment failures and send teams notifications from cronjobs ([#4241](https://github.com/uzh-bf/klicker-uzh/issues/4241)) ([17f08da](https://github.com/uzh-bf/klicker-uzh/commit/17f08da0b3cadfe0fe8e050c60f180d4d8d8ba5b))
* add frontend components for individual leaderboard and group overview ([#4237](https://github.com/uzh-bf/klicker-uzh/issues/4237)) ([49c5fae](https://github.com/uzh-bf/klicker-uzh/commit/49c5fae10ba18c54b69c8a50c3e767069925e74c))
* add functionality to rename participant groups ([#4239](https://github.com/uzh-bf/klicker-uzh/issues/4239)) ([ef03bc8](https://github.com/uzh-bf/klicker-uzh/commit/ef03bc8159adc4f9b1b0b053b3da42152de4f9ec))
* add logic to join and leave randomized group creation pool ([#4222](https://github.com/uzh-bf/klicker-uzh/issues/4222)) ([276c120](https://github.com/uzh-bf/klicker-uzh/commit/276c120a51065ef9c3035d53cb7dcac1cd6c15d3))
* add trigger for random group creation (triggered by lecturer) ([#4236](https://github.com/uzh-bf/klicker-uzh/issues/4236)) ([49c8f16](https://github.com/uzh-bf/klicker-uzh/commit/49c8f163b8fe2709a96b9b6cc85c23cd5d25769d))
* **apps/frontend-manage:** make TableWithDownload generically usable, display real user emails ([#4238](https://github.com/uzh-bf/klicker-uzh/issues/4238)) ([bf39950](https://github.com/uzh-bf/klicker-uzh/commit/bf39950ef6cd5cc285aacc173d188e41becd9526))
* **docs:** update dev page on website, fix styling issues in docs, upgrade docusaurus ([#4226](https://github.com/uzh-bf/klicker-uzh/issues/4226)) ([f1f9107](https://github.com/uzh-bf/klicker-uzh/commit/f1f91079f7886934b05c90f61d98d4a6d5e8d554))
* hide functionalities for randomized group creation on finalization of assignments ([#4240](https://github.com/uzh-bf/klicker-uzh/issues/4240)) ([1a002d1](https://github.com/uzh-bf/klicker-uzh/commit/1a002d1e8c608012d35f9e111a0891acb84e86a3))
* implement group assignment logic for randomized participant groups ([#4233](https://github.com/uzh-bf/klicker-uzh/issues/4233)) ([4b20b93](https://github.com/uzh-bf/klicker-uzh/commit/4b20b9360f00f186b1e2e223659bf497f009fceb))
* improve leaderboard table on course overview ([#4235](https://github.com/uzh-bf/klicker-uzh/issues/4235)) ([4d00a7b](https://github.com/uzh-bf/klicker-uzh/commit/4d00a7baeb7e6ad8ec4fae4b121c55f4acf2555e))
* improve styling of groups overview and extend tests for random group assignment ([#4242](https://github.com/uzh-bf/klicker-uzh/issues/4242)) ([ec3934c](https://github.com/uzh-bf/klicker-uzh/commit/ec3934cb2df630757fb96ed000e1d7e40dce86a5))
* limit the maximum number of participants that can join a group ([#4230](https://github.com/uzh-bf/klicker-uzh/issues/4230)) ([8987898](https://github.com/uzh-bf/klicker-uzh/commit/89878987fa451a3b64cf6e6cbd73114f5e24cfc5))
* **packages/graphql:** update the average group scores when participants join or leave ([#4231](https://github.com/uzh-bf/klicker-uzh/issues/4231)) ([a1b31a8](https://github.com/uzh-bf/klicker-uzh/commit/a1b31a8cf95fe4f59c11f75f2e3e602d6731562e))

## [3.2.0-alpha.16](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.15...v3.2.0-alpha.16) (2024-09-03)


### Enhancements

* add list of all running live quizzes of a course ([#4232](https://github.com/uzh-bf/klicker-uzh/issues/4232)) ([ea8852b](https://github.com/uzh-bf/klicker-uzh/commit/ea8852b60641566714e954cc967fca0775e2b875))

## [3.2.0-alpha.15](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.14...v3.2.0-alpha.15) (2024-08-31)


### Features

* add duplication functionalities for practice quizzes and microlearnings ([#4229](https://github.com/uzh-bf/klicker-uzh/issues/4229)) ([7333098](https://github.com/uzh-bf/klicker-uzh/commit/7333098b435a73b573d7dd479af0fb37e92b29ef))


### Bug Fixes

* ensure that correct data is loaded into wizard for live quiz editing and duplication ([#4228](https://github.com/uzh-bf/klicker-uzh/issues/4228)) ([e027754](https://github.com/uzh-bf/klicker-uzh/commit/e027754d2c44046ed1fd0bc097c3c04c91753cd7))

## [3.2.0-alpha.14](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.13...v3.2.0-alpha.14) (2024-08-31)


### Bug Fixes

* **apps/frontend-manage:** add missing copy toast for LTI links ([#4227](https://github.com/uzh-bf/klicker-uzh/issues/4227)) ([683e242](https://github.com/uzh-bf/klicker-uzh/commit/683e242f046180a9aea4ca4fc741ac451cefd3b4))


### Enhancements

* **apps/frontend-manage:** display LTI embed links on course overview ([#4224](https://github.com/uzh-bf/klicker-uzh/issues/4224)) ([0604c5c](https://github.com/uzh-bf/klicker-uzh/commit/0604c5cdaf60617e2a8da5b36f6c6b232bf5ff13))


### Refactors

* **apps/frontend-manage:** improve performance of complex operations using useMemo and useCallback ([#4225](https://github.com/uzh-bf/klicker-uzh/issues/4225)) ([4b75d6c](https://github.com/uzh-bf/klicker-uzh/commit/4b75d6c6abf38608bc317ce843bea2d3e91822d5))

## [3.2.0-alpha.13](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.12...v3.2.0-alpha.13) (2024-08-30)


### Bug Fixes

* **packages/graphql:** ensure that explanation on questions can be deleted again ([#4223](https://github.com/uzh-bf/klicker-uzh/issues/4223)) ([19db4c1](https://github.com/uzh-bf/klicker-uzh/commit/19db4c18e602c40c5c9ec4318f2c44cf549cc648))

## [3.2.0-alpha.12](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.11...v3.2.0-alpha.12) (2024-08-30)


### Bug Fixes

* issue with useTranslations in shared components ([4ec9af4](https://github.com/uzh-bf/klicker-uzh/commit/4ec9af4414f880f3c0b82bcac4c906d728f9b90e))
* LTI login should be working with cookies and session storage ([#4220](https://github.com/uzh-bf/klicker-uzh/issues/4220)) ([c1f4487](https://github.com/uzh-bf/klicker-uzh/commit/c1f448723e934f1241e1869ab70e47df4aeecabf))

## [3.2.0-alpha.11](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.10...v3.2.0-alpha.11) (2024-08-29)


### Bug Fixes

* ensure magic link emails are seeded without .html ([#4219](https://github.com/uzh-bf/klicker-uzh/issues/4219)) ([c75ebe8](https://github.com/uzh-bf/klicker-uzh/commit/c75ebe8be7fd5ceb887117f04df0f9867012e2ea))
* **packages/graphql:** ensure that practice quiz stacks are only ordered based on answers when spaced repetition logic is enabled ([d6beef8](https://github.com/uzh-bf/klicker-uzh/commit/d6beef83f8b246133557e8ff92ddee9d39b800b0))

## [3.2.0-alpha.10](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.9...v3.2.0-alpha.10) (2024-08-27)


### Bug Fixes

* **packages/shared-components:** fix debounced validation of username field ([24bb5af](https://github.com/uzh-bf/klicker-uzh/commit/24bb5af4164d57bfbc933cc2c12d1e2242c301c5))


### Other

* simplify styling of element stack and improve placement of element feedback icons ([7055c6d](https://github.com/uzh-bf/klicker-uzh/commit/7055c6d8ba0ba7f7638aa05cf726eabec81cd403))

## [3.2.0-alpha.9](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.8...v3.2.0-alpha.9) (2024-08-25)


### Bug Fixes

* **apps/frontend-pwa:** ensure that message is displayed correctly on login form after account creation ([b74ba6a](https://github.com/uzh-bf/klicker-uzh/commit/b74ba6ab4700f9a71e9d68dc3383a14a042a3407))
* **deploy:** update app version of lti for prod deployment ([e0411a8](https://github.com/uzh-bf/klicker-uzh/commit/e0411a80bf97c778396179f33058de415adc5f8b))


### Enhancements

* add parsing logic for competency trees from JSON and associated test seed ([#4209](https://github.com/uzh-bf/klicker-uzh/issues/4209)) ([2feb200](https://github.com/uzh-bf/klicker-uzh/commit/2feb2009e6cc756ababa9bb32d0fc7f19e00e84a))
* automatically create participation on account creation through course join form ([#4208](https://github.com/uzh-bf/klicker-uzh/issues/4208)) ([b18b7fe](https://github.com/uzh-bf/klicker-uzh/commit/b18b7fe8d7607863669b7f859fe80a615d7223f2))

## [3.2.0-alpha.8](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.7...v3.2.0-alpha.8) (2024-08-23)


### Features

* compute instance statistics (correctness, average timeliness, etc.) on stack submission ([#4205](https://github.com/uzh-bf/klicker-uzh/issues/4205)) ([c83ac2a](https://github.com/uzh-bf/klicker-uzh/commit/c83ac2a1a4d6629964abc5b2b7e59e4836a509c7))


### Bug Fixes

* add EMAIL_STARTTLS config to authenticate with STARTTLS when sending via smtp ([06a9f06](https://github.com/uzh-bf/klicker-uzh/commit/06a9f06cce7dd118a2b41f8825ccf5ebc05b49e9))
* **apps/frontend-pwa:** compare magic link env variable with true ([c213e54](https://github.com/uzh-bf/klicker-uzh/commit/c213e5401a19272898b89ff343e4bb68cd42710f))
* EduID for QA environment, transactional emails based on DB templates, misc fixes ([#4206](https://github.com/uzh-bf/klicker-uzh/issues/4206)) ([c7e5dab](https://github.com/uzh-bf/klicker-uzh/commit/c7e5daba6c0c0db38aaf1b74941840af136bb152))
* **packages/graphql:** rework email templating approach to include html files in graphql dist, improve env variable usage ([d9fc9ec](https://github.com/uzh-bf/klicker-uzh/commit/d9fc9ec6e9e8f163359669463f649076aa66293f))
* **packages/graphql:** use NEXT_PUBLIC_PWA_URL instead of student URL for magic links ([5cab9e2](https://github.com/uzh-bf/klicker-uzh/commit/5cab9e257300e170a03e7c974b9c7707a23e1396))


### Deployment

* clean handling of app domain and subdomain in env ([a29af11](https://github.com/uzh-bf/klicker-uzh/commit/a29af11015d21c3d2b4d92c4103682cfcc397c84))
* remove leftover dot when connecting subdomain and domain ([32297ca](https://github.com/uzh-bf/klicker-uzh/commit/32297ca69134aeb6b8de42862a88db50d726e6a4))


### Enhancements

* automatically track aggregated element feedbacks on instance statistics ([#4204](https://github.com/uzh-bf/klicker-uzh/issues/4204)) ([f711e7c](https://github.com/uzh-bf/klicker-uzh/commit/f711e7c237711ee99b8154e48dd08693b28940e5))
* initialize instance statistics on asynchronous element instance creation and add migration script ([#4202](https://github.com/uzh-bf/klicker-uzh/issues/4202)) ([27e28c5](https://github.com/uzh-bf/klicker-uzh/commit/27e28c590b2c45a3a6c41ff29a9b766c7335fcd1))

## [3.2.0-alpha.7](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.6...v3.2.0-alpha.7) (2024-08-22)


### Build and CI

* skip most jobs on draft PRs ([e743397](https://github.com/uzh-bf/klicker-uzh/commit/e74339733c1d112f0479ffd144029e147aed5a56))

## [3.2.0-alpha.6](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.5...v3.2.0-alpha.6) (2024-08-22)

## [3.2.0-alpha.5](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.4...v3.2.0-alpha.5) (2024-08-22)


### Features

* implement magic link login and activation for student accounts, add react-email infrastructure ([#4108](https://github.com/uzh-bf/klicker-uzh/issues/4108)) ([c3f2710](https://github.com/uzh-bf/klicker-uzh/commit/c3f2710c5bbed4d6b6a2eda6e98242cc6c2a056d))
* separately track results for anonymous and logged in participants on instance ([#4198](https://github.com/uzh-bf/klicker-uzh/issues/4198)) ([2ab53c7](https://github.com/uzh-bf/klicker-uzh/commit/2ab53c7eec6582b16e4dbc2319606d46aa97e734))


### Bug Fixes

* **apps/auth:** change NEXTAUTH_URL ([c45ed61](https://github.com/uzh-bf/klicker-uzh/commit/c45ed61733dd3556728694d182ad46cbad968c5a))
* **deploy:** add remaining LTI configuration from env ([cb322e8](https://github.com/uzh-bf/klicker-uzh/commit/cb322e8a8e95e3a479bf84f1b2f8321ff5ab38a5))
* **packages/graphql:** ensure that identical numerical answer values are correctly aggregated ([033589c](https://github.com/uzh-bf/klicker-uzh/commit/033589ce7c9cd4b83ab921052b7d68c67eafdf79))
* **packages/prisma:** ensure that results separation migration script can be run multiple times ([84fd28d](https://github.com/uzh-bf/klicker-uzh/commit/84fd28d55f3ae41dd097b8ac42b0b20ccb884787))


### Deployment

* add email config ([2ca1cd1](https://github.com/uzh-bf/klicker-uzh/commit/2ca1cd1b98ffbadfe2f519c9bef885dde356d1c7))


### Build and CI

* add more paths to ci workflows ([14c4924](https://github.com/uzh-bf/klicker-uzh/commit/14c49243508c108f8e8e67aecb4f895cb31d484c))
* align node version in CI ([b2d211d](https://github.com/uzh-bf/klicker-uzh/commit/b2d211ddedd4f3be7d062632d2e1709de78718c4))
* deploy migration functions only if their files change ([1f393ee](https://github.com/uzh-bf/klicker-uzh/commit/1f393ee994f5ae5c7f41604f337ad9a62186a47c))
* extend GH workflow for auth app ([ae8939e](https://github.com/uzh-bf/klicker-uzh/commit/ae8939e163d33258a7a40cd03116ab68c8c7d542))
* fix import CI pipeline paths ([aa65c13](https://github.com/uzh-bf/klicker-uzh/commit/aa65c13601d9b0d4961e3411810274a3ce769c1a))
* test grading only when grading changes ([6077381](https://github.com/uzh-bf/klicker-uzh/commit/607738151752ee987e06120d65dd2150e0fbcd8a))
* update turbo version for deployment of functions ([01e25b5](https://github.com/uzh-bf/klicker-uzh/commit/01e25b5b58eae765d74892d2437b15377418a4ce))

## [3.2.0-alpha.4](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.3...v3.2.0-alpha.4) (2024-08-22)

## [3.2.0-alpha.3](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.2...v3.2.0-alpha.3) (2024-08-22)

## [3.2.0-alpha.2](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.1...v3.2.0-alpha.2) (2024-08-22)

## [3.2.0-alpha.1](https://github.com/uzh-bf/klicker-uzh/compare/v3.2.0-alpha.0...v3.2.0-alpha.1) (2024-08-22)


### Bug Fixes

* **apps/frontend-pwa:** only fetch element feedbacks for non-anonymous element stack queries ([#4199](https://github.com/uzh-bf/klicker-uzh/issues/4199)) ([8282a53](https://github.com/uzh-bf/klicker-uzh/commit/8282a5375e708252f4783d06a09b9e56653cb554))


### Enhancements

* track links between question response (details) and corresponding klicker elements ([#4196](https://github.com/uzh-bf/klicker-uzh/issues/4196)) ([e85557c](https://github.com/uzh-bf/klicker-uzh/commit/e85557c3f5297cfac953a9d67fab7b50c16ea102))

## [3.2.0-alpha.0](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.2-rc.2...v3.2.0-alpha.0) (2024-08-22)


### Features

* add possibility for students to provide feedback to questions ([#4184](https://github.com/uzh-bf/klicker-uzh/issues/4184)) ([c8e50a1](https://github.com/uzh-bf/klicker-uzh/commit/c8e50a1482cb6279af73191b5e3ab6298676eae2))
* **apps/frontend-manage:** upgrade live quiz creation editor with new components ([#4151](https://github.com/uzh-bf/klicker-uzh/issues/4151)) ([5b9fae8](https://github.com/uzh-bf/klicker-uzh/commit/5b9fae8b848632ab1dd4ddc39e8eedc9c20c066e))
* introduce new group activity creation wizard ([#4168](https://github.com/uzh-bf/klicker-uzh/issues/4168)) ([775025d](https://github.com/uzh-bf/klicker-uzh/commit/775025d935ff0b21870429cb525397b814303a0f))
* introduce new session creation wizards ([#4152](https://github.com/uzh-bf/klicker-uzh/issues/4152)) ([4d8eb86](https://github.com/uzh-bf/klicker-uzh/commit/4d8eb86bd0b2df57d9e13e64a0be0dc2b6c96c89))
* introduce time tracking for student answers on element stacks ([#4175](https://github.com/uzh-bf/klicker-uzh/issues/4175)) ([734ac3c](https://github.com/uzh-bf/klicker-uzh/commit/734ac3ce4aac93d989cc7ee79b455703660cca75))
* upgrade microlearning creation editor with new styling and possibility to create stacks ([#4154](https://github.com/uzh-bf/klicker-uzh/issues/4154)) ([0b31fa6](https://github.com/uzh-bf/klicker-uzh/commit/0b31fa629b7b6cd256e33eabed6b87d9144e99c3))
* upgrade practice quiz creation editor with new styling and possibility to create stacks ([#4156](https://github.com/uzh-bf/klicker-uzh/issues/4156)) ([87c7674](https://github.com/uzh-bf/klicker-uzh/commit/87c76743ed2122741dd0664a3948aaf8fcc6be72))


### Bug Fixes

* add dev:doppler command, fix lti not running without .env ([07bd554](https://github.com/uzh-bf/klicker-uzh/commit/07bd55448acceed6cc390e609f71a7f8fafe4a77))
* add env declarations to turbo config ([978ee38](https://github.com/uzh-bf/klicker-uzh/commit/978ee38fc032a869acf48e9d542b0257861b2746))
* **apps/frontend-manage:** ensure that forms state is properly reset when selecting to create another element ([#4155](https://github.com/uzh-bf/klicker-uzh/issues/4155)) ([071ed94](https://github.com/uzh-bf/klicker-uzh/commit/071ed94a06c607cac8babbad3d3499afced6d386))
* **apps/frontend-pwa:** ensure that stack description and name are shown on microlearning ([#4157](https://github.com/uzh-bf/klicker-uzh/issues/4157)) ([bffdb41](https://github.com/uzh-bf/klicker-uzh/commit/bffdb410e581caa5964a6660b1146cc7aafad7e6))
* **apps/frontend-pwa:** ensure that tags on question are clickable for filtering ([#4195](https://github.com/uzh-bf/klicker-uzh/issues/4195)) ([de1c888](https://github.com/uzh-bf/klicker-uzh/commit/de1c8882cfb7d573052bcb2aaf96b9a6a8e8f557))
* **apps/frontend-pwa:** use id from element feedback mutation return value for cache update ([#4192](https://github.com/uzh-bf/klicker-uzh/issues/4192)) ([5e49145](https://github.com/uzh-bf/klicker-uzh/commit/5e491450b38c4214f66418d782bc95920cb9bf8b))
* **apps/lti:** enable type-checking in LTI app ([2778b96](https://github.com/uzh-bf/klicker-uzh/commit/2778b96f288139ccf9c9dcaef75325fb8b9c1c30))
* **apps/lti:** ensure that COOKIE_DOMAIN is part of LTI_REDIRECT_URL and redirectTo ([8d502da](https://github.com/uzh-bf/klicker-uzh/commit/8d502da192ab2b15b7d721be57bd453fb24a20da))
* **apps/lti:** load database constructor correctly ([7fb46a1](https://github.com/uzh-bf/klicker-uzh/commit/7fb46a12f5d55af77643d44a1514243bd7f6abe7))
* **apps/lti:** make the LTI endpoints and settings configurable via env ([d2830c0](https://github.com/uzh-bf/klicker-uzh/commit/d2830c0847f7fd78b72ab0d1d0afdfd8329b7af2))
* **deploy:** add defaults to values for host and other db params for lti ([2e13b23](https://github.com/uzh-bf/klicker-uzh/commit/2e13b233c285133c1cd2ef99d9581c070424d7b5))
* **deploy:** add ingress for lti service ([0cd3c74](https://github.com/uzh-bf/klicker-uzh/commit/0cd3c74639d141f9b73662bac3eb16e8318949d1))
* **deploy:** add port for lti and db ([0898cc3](https://github.com/uzh-bf/klicker-uzh/commit/0898cc343bbc0dd9896dadc8573cf9606032ba11))
* **packages/graphql:** ensure that questions in live session are loaded in correct order ([#4172](https://github.com/uzh-bf/klicker-uzh/issues/4172)) ([160d468](https://github.com/uzh-bf/klicker-uzh/commit/160d4682f37ae885bfd849262083db87439b558e))
* **packages/prisma:** add missing migration for required course color and session block order ([2e46aa4](https://github.com/uzh-bf/klicker-uzh/commit/2e46aa4453a8f055fd03ddea74708053bf6d0a65))
* **packages/shared-components:** replace broken free text answer field on live quiz with design-system implementation ([#4189](https://github.com/uzh-bf/klicker-uzh/issues/4189)) ([aa37a71](https://github.com/uzh-bf/klicker-uzh/commit/aa37a710e5016e05caceaeb05f18c6545b2b8ae3))
* replace all primary colors through corresponding new design-system styles ([#4176](https://github.com/uzh-bf/klicker-uzh/issues/4176)) ([923034c](https://github.com/uzh-bf/klicker-uzh/commit/923034cee4d6668f7ea389e49c1083bc6d483bab))


### Dependencies

* upgrade design system to v3 alpha ([#4158](https://github.com/uzh-bf/klicker-uzh/issues/4158)) ([8143620](https://github.com/uzh-bf/klicker-uzh/commit/814362002a29f3a4200162412c229594e2a8d4be))
* upgrade pnpm to v9 and turbo to v2, upgrade other packages ([#4160](https://github.com/uzh-bf/klicker-uzh/issues/4160)) ([1d3bcc8](https://github.com/uzh-bf/klicker-uzh/commit/1d3bcc83183406af759d1de350e4939d77ea1bc3))


### Deployment

* **apps/lti:** extend deployment config for LTI service ([#4173](https://github.com/uzh-bf/klicker-uzh/issues/4173)) ([dcfa7f9](https://github.com/uzh-bf/klicker-uzh/commit/dcfa7f9f39bac83f80f6f66515dfad45a7348159))


### Refactors

* fix typescript code errors across code base and transform to ESM and TSX (part 1) ([#4133](https://github.com/uzh-bf/klicker-uzh/issues/4133)) ([5dd36e4](https://github.com/uzh-bf/klicker-uzh/commit/5dd36e406f715d402651135b928504e56547621b))
* replace all formik fields through revised versions with new layout ([#4177](https://github.com/uzh-bf/klicker-uzh/issues/4177)) ([77d430f](https://github.com/uzh-bf/klicker-uzh/commit/77d430fa2ec7af989038bf9fa1763b1ff41c4bb0))


### Enhancements

* add backend logic and migration scripts to compute separate first and last responses ([#4193](https://github.com/uzh-bf/klicker-uzh/issues/4193)) ([1e8c375](https://github.com/uzh-bf/klicker-uzh/commit/1e8c3755338bea887db8a1b1d96e6a0b7183c3f6))
* add efficient cache updates for element feedback rating and flagging ([#4188](https://github.com/uzh-bf/klicker-uzh/issues/4188)) ([0da8b56](https://github.com/uzh-bf/klicker-uzh/commit/0da8b568b51a7f0e3331269c3a8a8cb04959c984))
* add status for review workflow to elements, improve tag list layout, add sorting by modification date ([#4180](https://github.com/uzh-bf/klicker-uzh/issues/4180)) ([1c92ae6](https://github.com/uzh-bf/klicker-uzh/commit/1c92ae6dc7c87bbcdcb0aa9239a64a353b20445d))
* **apps/frontend-manage:** rewrite multistep wizard to address state, validation and layout issues ([#4171](https://github.com/uzh-bf/klicker-uzh/issues/4171)) ([8fe6d75](https://github.com/uzh-bf/klicker-uzh/commit/8fe6d753aa52666c972b1b3bebe64441fd4c47b3))
* **apps/lti:** enable dynamic redirect for LTI ([e34dd53](https://github.com/uzh-bf/klicker-uzh/commit/e34dd53259730b844db993361e319e17aa60eb04))
* **cypress:** extend test suite with creation and editing workflow for live quiz ([#4153](https://github.com/uzh-bf/klicker-uzh/issues/4153)) ([c252ba5](https://github.com/uzh-bf/klicker-uzh/commit/c252ba5fb0087f4cc533e9c113dc4c891a7d6888))
* extend database schema for learning analytics ([#4190](https://github.com/uzh-bf/klicker-uzh/issues/4190)) ([bec408c](https://github.com/uzh-bf/klicker-uzh/commit/bec408cfd480cc9227f201b6fb04241eaaf166b3))
* fetch previous element feedbacks by participant and display them on element stack ([#4185](https://github.com/uzh-bf/klicker-uzh/issues/4185)) ([2c1638f](https://github.com/uzh-bf/klicker-uzh/commit/2c1638fa26b69b7ddda07979a3c1774656426bd3))
* highlight questions with errors in stack and block creation steps ([#4169](https://github.com/uzh-bf/klicker-uzh/issues/4169)) ([ec313f3](https://github.com/uzh-bf/klicker-uzh/commit/ec313f38ae4eacb20cb0505c9995cce2da129c8c))
* implement LTI 1.3 for PWA, add session-storage based approach for LTI in iframe, and link existing accounts if email is provided ([#4187](https://github.com/uzh-bf/klicker-uzh/issues/4187)) ([d4ea699](https://github.com/uzh-bf/klicker-uzh/commit/d4ea699066edada51a2369d0e4ad3a21fc3ac595))
* **lti:** add new LTI service ([#4159](https://github.com/uzh-bf/klicker-uzh/issues/4159)) ([2e70bc9](https://github.com/uzh-bf/klicker-uzh/commit/2e70bc9ebfd8dc55c484e4c6b6884d1d8aaab513))

### [3.1.2-rc.2](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.2-rc.1...v3.1.2-rc.2) (2024-07-19)


### Enhancements

* **apps/frontend-manage:** allow to enable course gamification after course creation ([#4149](https://github.com/uzh-bf/klicker-uzh/issues/4149)) ([096f76a](https://github.com/uzh-bf/klicker-uzh/commit/096f76a1148af6fede7e571e5c1d7c75a97aac81))
* **apps/frontend-manage:** structure course selection during element creation ([#4150](https://github.com/uzh-bf/klicker-uzh/issues/4150)) ([6b00153](https://github.com/uzh-bf/klicker-uzh/commit/6b00153af26cb420f098f8020a5e4701f1a03a4d))

### [3.1.2-rc.1](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.2-rc.0...v3.1.2-rc.1) (2024-07-16)


### Bug Fixes

* ensure that MC and KPRIM practice quiz evaluation show correct statistics ([#4148](https://github.com/uzh-bf/klicker-uzh/issues/4148)) ([662675b](https://github.com/uzh-bf/klicker-uzh/commit/662675b0c88dfe352ab471004e08c11ad62d6cbc))


### Enhancements

* **apps/frontend-manage:** strongly highlight the effects of session abortion and require confirmation ([#4147](https://github.com/uzh-bf/klicker-uzh/issues/4147)) ([d95b275](https://github.com/uzh-bf/klicker-uzh/commit/d95b27581798aa7283c70124e6434bad45b0e792))

### [3.1.2-rc.0](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.1...v3.1.2-rc.0) (2024-07-16)


### Bug Fixes

* **apps/frontend-manage:** disable reinitialization of element creation forms as this is not required ([#4146](https://github.com/uzh-bf/klicker-uzh/issues/4146)) ([c1bdca5](https://github.com/uzh-bf/klicker-uzh/commit/c1bdca55c0795858697146cf408b48d71ec845cd))
* ensure that hover styles are only shown on devices supporting cursors ([#4144](https://github.com/uzh-bf/klicker-uzh/issues/4144)) ([5c74c63](https://github.com/uzh-bf/klicker-uzh/commit/5c74c6373bf825ead2e4edd229878d9211e4ce11))


### Enhancements

* **apps/frontend-manage:** ensure that course gamification setting is automatically applied to live quiz ([#4143](https://github.com/uzh-bf/klicker-uzh/issues/4143)) ([442ac56](https://github.com/uzh-bf/klicker-uzh/commit/442ac562f613b842324d996e12922815fd48b19b))

### [3.1.1](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0...v3.1.1) (2024-06-27)


### Bug Fixes

* **ci:** use a pinned version of turbo for azure functions deployment ([d9e1df0](https://github.com/uzh-bf/klicker-uzh/commit/d9e1df03ede5df19add23b3d10b887253a30001a))
* **ci:** use pinned turbo for azure funcs for migration ([699bb2a](https://github.com/uzh-bf/klicker-uzh/commit/699bb2a2972d13e0226c855b8f18a217961eb24f))

## [3.1.0](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.41...v3.1.0) (2024-05-25)


### Features

* add group activity management for lecturers (publishing, unpublishing, deletion, and editing) ([#4117](https://github.com/uzh-bf/klicker-uzh/issues/4117)) ([b4e3b2f](https://github.com/uzh-bf/klicker-uzh/commit/b4e3b2f5e95c882df893fb2e414ce7413fe8a3ba))
* add logic for point, xp and achievement distribution on group activity grading ([#4130](https://github.com/uzh-bf/klicker-uzh/issues/4130)) ([09dc01e](https://github.com/uzh-bf/klicker-uzh/commit/09dc01e3975a8e882f8bd444a6f084716ca86b3d))
* creation of group activities ([#4060](https://github.com/uzh-bf/klicker-uzh/issues/4060)) ([394f208](https://github.com/uzh-bf/klicker-uzh/commit/394f208dbe849365cc078d4c031f4bd4b3724c79))
* define data structure and implement student frontend for group activities ([#4116](https://github.com/uzh-bf/klicker-uzh/issues/4116)) ([d1e2940](https://github.com/uzh-bf/klicker-uzh/commit/d1e2940e5c32372f6632ece9c5106503fe369981))
* implement group activity grading ([#4126](https://github.com/uzh-bf/klicker-uzh/issues/4126)) ([eb76668](https://github.com/uzh-bf/klicker-uzh/commit/eb766682acb9b9b8210b1c78a0e0526fa30b2409))
* introduce group activity management and grading ([#4073](https://github.com/uzh-bf/klicker-uzh/issues/4073)) ([a0b0065](https://github.com/uzh-bf/klicker-uzh/commit/a0b00654aced6c530101e78ea61651891be4eef9))


### Bug Fixes

* **apps/frontend-manage:** exclude content elements and flashcards from maximum point computation ([3f8ba0a](https://github.com/uzh-bf/klicker-uzh/commit/3f8ba0adca861f9ca7f243a511de9538727ccf9c))
* **apps/frontend-pwa:** ensure that score is displayed correctly on progress bar of practice quiz ([b485a2a](https://github.com/uzh-bf/klicker-uzh/commit/b485a2a9c40c8e2a734f5d547b3306ee0ac931de))


### Other

* **cypress:** add tests for group activity grading and feedback ([#4129](https://github.com/uzh-bf/klicker-uzh/issues/4129)) ([6a21ee4](https://github.com/uzh-bf/klicker-uzh/commit/6a21ee4e632d20d57e558c597362a37564a13499))


### Enhancements

* add possibility to change live quiz name and displayname independent of status ([#4131](https://github.com/uzh-bf/klicker-uzh/issues/4131)) ([525661c](https://github.com/uzh-bf/klicker-uzh/commit/525661c593ce8fdcef80c4627c8172057b559486))
* **apps/docs:** extend documentation to cover group activity ([#4132](https://github.com/uzh-bf/klicker-uzh/issues/4132)) ([3400fd5](https://github.com/uzh-bf/klicker-uzh/commit/3400fd5918a5cf363ef966c2fdf4d5c8c857067e))
* **apps/frontend-pwa:** add description to course practice area ([8069d22](https://github.com/uzh-bf/klicker-uzh/commit/8069d228f655baf1b825458e9d9107de5b83987b))
* final improvements of group activity student views and grading procedure ([#4128](https://github.com/uzh-bf/klicker-uzh/issues/4128)) ([7d33507](https://github.com/uzh-bf/klicker-uzh/commit/7d33507bda4cf6af63523171f290bd9082fbc8f8))

## [3.1.0-rc.41](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.40...v3.1.0-rc.41) (2024-05-16)


### Features

* **packages/graphql:** introduce spaced repetition logic ([#4127](https://github.com/uzh-bf/klicker-uzh/issues/4127)) ([cf5fab4](https://github.com/uzh-bf/klicker-uzh/commit/cf5fab429540c57fee9eec429273cd78b56da0bf))

## [3.1.0-rc.40](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.39...v3.1.0-rc.40) (2024-05-15)


### Bug Fixes

* **apps/frontend-pwa:** hide survey notification on mobile and resolve state loading issue ([#4125](https://github.com/uzh-bf/klicker-uzh/issues/4125)) ([8c1e6f0](https://github.com/uzh-bf/klicker-uzh/commit/8c1e6f0db4bf256b5d52828b8a7efe22e743a98c))

## [3.1.0-rc.39](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.38...v3.1.0-rc.39) (2024-05-15)

## [3.1.0-rc.38](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.37...v3.1.0-rc.38) (2024-05-11)


### Bug Fixes

* ensure that unit is stored and correctly displayed for numerical questions ([#4123](https://github.com/uzh-bf/klicker-uzh/issues/4123)) ([907e257](https://github.com/uzh-bf/klicker-uzh/commit/907e257d1f67b3c1634fe7bb753eadbe730f3303))


### Other

* **packages/shared-components:** fix content element styling ([8871e4a](https://github.com/uzh-bf/klicker-uzh/commit/8871e4a88d098501cb59ac5e635a0ccc1a316d45))

## [3.1.0-rc.37](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.36...v3.1.0-rc.37) (2024-05-08)


### Dependencies

* **apps/frontend-control:** add missing js-cookie dependence to control frontend ([f89c544](https://github.com/uzh-bf/klicker-uzh/commit/f89c5445358e776d638a60720f37017435ab62ac))

## [3.1.0-rc.36](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.35...v3.1.0-rc.36) (2024-05-08)


### Dependencies

* **apps/frontend-*:** add js-cookie and [@types](https://github.com/types) to all frontend apps ([bb77002](https://github.com/uzh-bf/klicker-uzh/commit/bb77002946491ba30df2cd6f677f25eb0bc7950e))


### Enhancements

* **apps/frontend-manage:** automatically select correct tab on element overview ([#4112](https://github.com/uzh-bf/klicker-uzh/issues/4112)) ([7b342d5](https://github.com/uzh-bf/klicker-uzh/commit/7b342d5fef59da1747032dc4e775f6b006a36b5c))
* **apps/frontend-pwa:** show hint for scheduled practice quiz ([#4111](https://github.com/uzh-bf/klicker-uzh/issues/4111)) ([2f683c8](https://github.com/uzh-bf/klicker-uzh/commit/2f683c8cb4d02794a66cb348dc75192e34e1c9ab))
* **packages/graphql:** seed demo flashcards and content elements ([#4114](https://github.com/uzh-bf/klicker-uzh/issues/4114)) ([2d8e262](https://github.com/uzh-bf/klicker-uzh/commit/2d8e262a1880d7885dfe143449aa4e758814987e))

## [3.1.0-rc.35](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.34...v3.1.0-rc.35) (2024-05-06)


### Bug Fixes

* ensure that practice quiz cronjob name is shorter than maximum name length ([5ea90b2](https://github.com/uzh-bf/klicker-uzh/commit/5ea90b217fd31101c39aa3cefb213864c3125f8c))

## [3.1.0-rc.34](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.33...v3.1.0-rc.34) (2024-05-06)


### Features

* add optional start date and cronjob for automated practice quiz publication ([#4109](https://github.com/uzh-bf/klicker-uzh/issues/4109)) ([efd7d16](https://github.com/uzh-bf/klicker-uzh/commit/efd7d1631ecab3d5912c738de969499fe99d78b6))

## [3.1.0-rc.33](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.32...v3.1.0-rc.33) (2024-05-05)


### Bug Fixes

* **apps/frontend-manage:** remove copy text from display name of duplicated live quiz ([92de510](https://github.com/uzh-bf/klicker-uzh/commit/92de510919bce06e8b0aeacceca3e1b7aa6a4065))


### Deployment

* **apps/func-*:** add initial containerized version of azure functions ([#4105](https://github.com/uzh-bf/klicker-uzh/issues/4105)) ([2fac778](https://github.com/uzh-bf/klicker-uzh/commit/2fac77883d2a03ab16a5791a129f3d8e5dcfc885))


### Enhancements

* **apps/frontend-auth:** improve layout of auth page and highlight ToS ([#4107](https://github.com/uzh-bf/klicker-uzh/issues/4107)) ([47a3970](https://github.com/uzh-bf/klicker-uzh/commit/47a3970c4b358dbf28acfd97a143e43808211a4e))
* update data structure for elaborate spaced repetition algorithm ([#4106](https://github.com/uzh-bf/klicker-uzh/issues/4106)) ([ae6dace](https://github.com/uzh-bf/klicker-uzh/commit/ae6dace36d6e13d6a6cecb3ad9f7abe8f7b1a0d7))

## [3.1.0-rc.32](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.31...v3.1.0-rc.32) (2024-04-25)


### Bug Fixes

* ensure that all element instances are linked to an existing element ([#4102](https://github.com/uzh-bf/klicker-uzh/issues/4102)) ([c12a83f](https://github.com/uzh-bf/klicker-uzh/commit/c12a83f83c5ceb16a6b51b5e7b4065426537f446))


### Enhancements

* track correct, partial and wrong counts for all element types ([#4103](https://github.com/uzh-bf/klicker-uzh/issues/4103)) ([111df0f](https://github.com/uzh-bf/klicker-uzh/commit/111df0f0c8ef3318970978e73c1b251c3b2462a6))

## [3.1.0-rc.31](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.30...v3.1.0-rc.31) (2024-04-19)


### Enhancements

* update types and ensure consistency of aggregated results and instance results ([#4097](https://github.com/uzh-bf/klicker-uzh/issues/4097)) ([21c16b7](https://github.com/uzh-bf/klicker-uzh/commit/21c16b7e38a79883ff5af6b7d1621f9a84f1d629))

## [3.1.0-rc.30](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.29...v3.1.0-rc.30) (2024-04-12)


### Bug Fixes

* ensure that students can only input numbers within range of variable precision ([#4096](https://github.com/uzh-bf/klicker-uzh/issues/4096)) ([3f25d67](https://github.com/uzh-bf/klicker-uzh/commit/3f25d67a7d63429c1595bf852fb7d908b3fc1c83))

## [3.1.0-rc.29](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.28...v3.1.0-rc.29) (2024-04-11)


### Bug Fixes

* **apps/frontend-manage:** ensure that choice feedbacks movements are correctly shown in UI ([602ed14](https://github.com/uzh-bf/klicker-uzh/commit/602ed14a106204266311e86b20cc0862899b56dd))

## [3.1.0-rc.28](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.27...v3.1.0-rc.28) (2024-04-11)


### Other

* **apps/frontend-pwa:** ensure that content of group activity clue is displayed entirely ([d492da1](https://github.com/uzh-bf/klicker-uzh/commit/d492da1ba1dd8ecb3c222a1ddbee8bfef124df31))


### Enhancements

* **apps/frontend-manage:** add possibility to sort answer options on choices questions ([#4092](https://github.com/uzh-bf/klicker-uzh/issues/4092)) ([0737d9e](https://github.com/uzh-bf/klicker-uzh/commit/0737d9e3be266cfceaec89ab4159a2cb6697e04f))
* **apps/frontend-pwa:** ensure that course buttons are never disabled after successful join ([#4091](https://github.com/uzh-bf/klicker-uzh/issues/4091)) ([b68e6cf](https://github.com/uzh-bf/klicker-uzh/commit/b68e6cfe54cac810083100c40aa2afa17c969f66))

## [3.1.0-rc.27](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.26...v3.1.0-rc.27) (2024-04-10)


### Bug Fixes

* **apps/frontend-manage:** ensure that markdown is properly rendered on element explanation preview ([683033f](https://github.com/uzh-bf/klicker-uzh/commit/683033fcb034ea8ce2cdff6282b07e61813c3762))
* **packages/markdown:** ensure that empty lines are not removed during markdown parsing ([#4090](https://github.com/uzh-bf/klicker-uzh/issues/4090)) ([1ee5848](https://github.com/uzh-bf/klicker-uzh/commit/1ee58480176187fd7584907c56de6192c247d248))

## [3.1.0-rc.26](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.25...v3.1.0-rc.26) (2024-04-04)


### Bug Fixes

* **apps/frontend-pwa:** ensure that cache is ignored on participant fetch after login ([#4086](https://github.com/uzh-bf/klicker-uzh/issues/4086)) ([5d563d9](https://github.com/uzh-bf/klicker-uzh/commit/5d563d9d47ab5249bc7b562f8512a6ae47df7122))

## [3.1.0-rc.25](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.24...v3.1.0-rc.25) (2024-04-04)


### Features

* add possibiliy to delete past live quizzes (soft deletion) ([#4087](https://github.com/uzh-bf/klicker-uzh/issues/4087)) ([2ced494](https://github.com/uzh-bf/klicker-uzh/commit/2ced4948c3232c7c5cb982fa4dee6bc45629c2ce))
* show participant count on blocks of live quiz ([#4088](https://github.com/uzh-bf/klicker-uzh/issues/4088)) ([d047a33](https://github.com/uzh-bf/klicker-uzh/commit/d047a335ed4ad926c282277f1d34e211a369089b))


### Bug Fixes

* **apps/frontend-pwa:** ensure that completed content element stacks can be skipped ([#4084](https://github.com/uzh-bf/klicker-uzh/issues/4084)) ([1b3cc39](https://github.com/uzh-bf/klicker-uzh/commit/1b3cc399f25d4b779fa15f1576dac14de4f2cfcd))


### Enhancements

* **apps/frontend-manage:** add possibility to filter for untagged questions ([#4085](https://github.com/uzh-bf/klicker-uzh/issues/4085)) ([4b8b2b2](https://github.com/uzh-bf/klicker-uzh/commit/4b8b2b2c1e71329098fe35ae30998325879105ac))


### Refactors

* **apps/frontend-pwa:** replace dynamic markdown component through shared implementation ([f3e3bb1](https://github.com/uzh-bf/klicker-uzh/commit/f3e3bb10ccbed39cfbc80347f3c0ce0b8e240f74))
* combine deletion modals to single component ([#4089](https://github.com/uzh-bf/klicker-uzh/issues/4089)) ([97f62ac](https://github.com/uzh-bf/klicker-uzh/commit/97f62acc5d985813245ca5c952b19e1341b8dc17))

## [3.1.0-rc.24](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.23...v3.1.0-rc.24) (2024-03-29)


### Bug Fixes

* ensure that user inputs are properly trimmed ([#4082](https://github.com/uzh-bf/klicker-uzh/issues/4082)) ([29756d5](https://github.com/uzh-bf/klicker-uzh/commit/29756d58417bbf305cbcf5f5e4c37b43551afd6f))

## [3.1.0-rc.23](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.22...v3.1.0-rc.23) (2024-03-29)


### Bug Fixes

* ensure that participant emails are always converted to lower case ([#4083](https://github.com/uzh-bf/klicker-uzh/issues/4083)) ([cfd4e6b](https://github.com/uzh-bf/klicker-uzh/commit/cfd4e6b162addcc9e5e32ce5931f28223e5ae7f4))

## [3.1.0-rc.22](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.21...v3.1.0-rc.22) (2024-03-28)


### Bug Fixes

* **apps/frontend-manage:** ensure that live quizzes are sorted correctly ([#4080](https://github.com/uzh-bf/klicker-uzh/issues/4080)) ([5eddace](https://github.com/uzh-bf/klicker-uzh/commit/5eddace4569250c08fd6d0ff56a5f2b087cf1032))


### Enhancements

* **apps/frontend-manage:** add cooldown period to countodwn on lecturer cockpit ([#4081](https://github.com/uzh-bf/klicker-uzh/issues/4081)) ([30eb88f](https://github.com/uzh-bf/klicker-uzh/commit/30eb88f823fac72e0eb14cf64f5b6510d9b20f30))

## [3.1.0-rc.21](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.20...v3.1.0-rc.21) (2024-03-22)


### Bug Fixes

* **packages/markdown:** unescape html signs on markdown parsing ([#4075](https://github.com/uzh-bf/klicker-uzh/issues/4075)) ([5db6132](https://github.com/uzh-bf/klicker-uzh/commit/5db61326462f6bf98d2a95210ae46bf1dcda2539))

## [3.1.0-rc.20](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.19...v3.1.0-rc.20) (2024-03-21)


### Features

* add possibility to convert past microlearning to practice quiz ([#4069](https://github.com/uzh-bf/klicker-uzh/issues/4069)) ([a0f1aa4](https://github.com/uzh-bf/klicker-uzh/commit/a0f1aa42a8d48614544af5b1f1aa64aacd8b66a9))


### Other

* **apps/frontend-pwa:** reorder the elements on the participant profile for better overview ([#4074](https://github.com/uzh-bf/klicker-uzh/issues/4074)) ([6113134](https://github.com/uzh-bf/klicker-uzh/commit/6113134d831170a4ef23a8cd52652f91b16b880a))


### Enhancements

* **apps/frontend-pwa:** show notification in case of missing participant email address ([6a6503e](https://github.com/uzh-bf/klicker-uzh/commit/6a6503ee79ce3498c4589d4108fde219849e6a47))

## [3.1.0-rc.19](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.18...v3.1.0-rc.19) (2024-03-20)


### Bug Fixes

* **apps/frontend-manage:** add styling to media library to fix overlay issues ([#4068](https://github.com/uzh-bf/klicker-uzh/issues/4068)) ([e97abb3](https://github.com/uzh-bf/klicker-uzh/commit/e97abb3205b918cf0b88c41dafdc4c23a995ba88))
* **packages/graphql:** ensure that confusion feedbacks are ordered correctly ([#4067](https://github.com/uzh-bf/klicker-uzh/issues/4067)) ([c076358](https://github.com/uzh-bf/klicker-uzh/commit/c076358973726545ddfe04f35df43a2d25cd4a50))
* **packages/graphql:** ensure that number of questions on microlearning are not reset on publish ([01e105a](https://github.com/uzh-bf/klicker-uzh/commit/01e105a8c247140698a1d51f4aa2804c7422b7d8))


### Enhancements

* allow students to login with email or username ([#4066](https://github.com/uzh-bf/klicker-uzh/issues/4066)) ([2070fc6](https://github.com/uzh-bf/klicker-uzh/commit/2070fc660de7d7bbe260257ac575ad336546f5e4))

## [3.1.0-rc.18](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.17...v3.1.0-rc.18) (2024-03-08)


### Bug Fixes

* **apps/frontend-pwa:** ensure that group activity fields are only disabled if decisions exist already ([44f5fe6](https://github.com/uzh-bf/klicker-uzh/commit/44f5fe6b5ffe56ae87e737964b27ccac58e4b21a))


### Enhancements

* connect practice quiz element stacks to course on publish ([#4063](https://github.com/uzh-bf/klicker-uzh/issues/4063)) ([f6c1025](https://github.com/uzh-bf/klicker-uzh/commit/f6c1025e8479a8b0661b99659339c62d26bc9482))
* **cypress:** add group activity student frontend test ([#4065](https://github.com/uzh-bf/klicker-uzh/issues/4065)) ([e6c61d4](https://github.com/uzh-bf/klicker-uzh/commit/e6c61d47134b8e00145e82c0d67a8fa35b91f5d4))

## [3.1.0-rc.17](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.16...v3.1.0-rc.17) (2024-03-07)


### Features

* introduce student frontend components for group activity ([#4058](https://github.com/uzh-bf/klicker-uzh/issues/4058)) ([76f9e9b](https://github.com/uzh-bf/klicker-uzh/commit/76f9e9b85ce381d072d18b43d661496cd5ce41bf))

## [3.1.0-rc.16](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.15...v3.1.0-rc.16) (2024-03-06)


### Bug Fixes

* **packages/graphql:** ensure builds work for new updateQuestionInstances ([eff3ace](https://github.com/uzh-bf/klicker-uzh/commit/eff3ace669c7bb3915b4e98e70eff8aeccadb71b))

## [3.1.0-rc.15](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.14...v3.1.0-rc.15) (2024-03-06)


### Bug Fixes

* ensure updateQuestionInstances works on old session and new practice quiz and microlearning, remove MicroSession ([#4059](https://github.com/uzh-bf/klicker-uzh/issues/4059)) ([913051e](https://github.com/uzh-bf/klicker-uzh/commit/913051eb490864c78c9af63bb76e9f214fa43b0e))

## [3.1.0-rc.14](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.13...v3.1.0-rc.14) (2024-03-05)


### Bug Fixes

* **apps/func-response-processor:** use pipeline instead of multi in response processor ([8110673](https://github.com/uzh-bf/klicker-uzh/commit/8110673b39d68fd6ccfb2264483aadd0ce5421a3))
* **apps/func-response*:** only verify JWT if not undefined ([b300d6d](https://github.com/uzh-bf/klicker-uzh/commit/b300d6dae098f925c4b69064a280a02ad3932c64))

## [3.1.0-rc.13](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.12...v3.1.0-rc.13) (2024-02-29)


### Bug Fixes

* **packages/graphql:** increase maxAge of student token to 30 days ([f779119](https://github.com/uzh-bf/klicker-uzh/commit/f77911901273711265b740c4de9d65871ec45676))

## [3.1.0-rc.12](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.11...v3.1.0-rc.12) (2024-02-28)


### Bug Fixes

* **apps/func-*:** upgrade sentry in azure functions ([956e9a1](https://github.com/uzh-bf/klicker-uzh/commit/956e9a1f830756674e794029682c8f4cbd82df43))

## [3.1.0-rc.11](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.10...v3.1.0-rc.11) (2024-02-20)


### Bug Fixes

* **packages/graphql:** purge redis entries if quiz is cancelled or ended ([1e45d60](https://github.com/uzh-bf/klicker-uzh/commit/1e45d6054da7c73920c5fa0fec287c559210a40a))

## [3.1.0-rc.10](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.9...v3.1.0-rc.10) (2024-02-20)


### Bug Fixes

* **apps/frontend-manage:** remove need to have questions in a live quiz (for feedback sessions) ([22eef9d](https://github.com/uzh-bf/klicker-uzh/commit/22eef9d0ca053cfea8dc73c5042bc85f952c381b))

## [3.1.0-rc.9](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.8...v3.1.0-rc.9) (2024-02-18)


### Features

* add new microlearning summary view and corresponding logic ([#4048](https://github.com/uzh-bf/klicker-uzh/issues/4048)) ([902a819](https://github.com/uzh-bf/klicker-uzh/commit/902a81979c559f8e03b72dbe4cf70266027277ce))
* **apps/frontend-pwa:** add element stacks for microlearning ([#4047](https://github.com/uzh-bf/klicker-uzh/issues/4047)) ([3f18981](https://github.com/uzh-bf/klicker-uzh/commit/3f18981dbef6f1d04b4fb067884badce24b837ff))
* implement creation and editing of microlearnings, remove and reorganize old code related to micro session ([#4050](https://github.com/uzh-bf/klicker-uzh/issues/4050)) ([61bf02c](https://github.com/uzh-bf/klicker-uzh/commit/61bf02c4928bb1076aa62a137a8252f78a001088))


### Bug Fixes

* **apps/frontend-pwa:** add wrapping Layout component for microlearning ([e264ac4](https://github.com/uzh-bf/klicker-uzh/commit/e264ac4806ea1c41615209aa10ee678d5fb33a32))
* **cypress:** ensure that student cookies and local storage are reset in microlearning test ([912c798](https://github.com/uzh-bf/klicker-uzh/commit/912c79800e90d08de1e3c318ed82ae66faf3eb35))


### Enhancements

* **apps/frontend-pwa:** add introduction page for microlearning on student app ([#4045](https://github.com/uzh-bf/klicker-uzh/issues/4045)) ([c0e8360](https://github.com/uzh-bf/klicker-uzh/commit/c0e836077e91964543c859f036b58d0b7563456d))
* **apps/frontend-pwa:** show microlearnings on student home ([#4043](https://github.com/uzh-bf/klicker-uzh/issues/4043)) ([12cc7a4](https://github.com/uzh-bf/klicker-uzh/commit/12cc7a42cc66084fad251e13455cf471d270b110))
* **cypress:** extend test suite for new student frontend ([3ddc5d5](https://github.com/uzh-bf/klicker-uzh/commit/3ddc5d5d2067f10915c2e6270be65921664b084f))
* restructure course element overview with tabs ([#4049](https://github.com/uzh-bf/klicker-uzh/issues/4049)) ([71ab5e7](https://github.com/uzh-bf/klicker-uzh/commit/71ab5e79a96846865b71992f153955d7ce02c48c))

## [3.1.0-rc.8](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.7...v3.1.0-rc.8) (2024-02-15)


### Bug Fixes

* **apps/frontend-pwa:** remove frontend filtering between learning elements and practice quizzes ([#4042](https://github.com/uzh-bf/klicker-uzh/issues/4042)) ([c5756bb](https://github.com/uzh-bf/klicker-uzh/commit/c5756bb50481611fcc375fac046e9f4bde514e80))

## [3.1.0-rc.7](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.6...v3.1.0-rc.7) (2024-02-12)


### Refactors

* remove or rename code related to learning elements and add scripts to fix db inconsistencies ([#4037](https://github.com/uzh-bf/klicker-uzh/issues/4037)) ([b25feb1](https://github.com/uzh-bf/klicker-uzh/commit/b25feb14679a4e91639b25a17e5193c64027a978))

## [3.1.0-rc.6](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.5...v3.1.0-rc.6) (2024-02-10)


### Bug Fixes

* **apps/frontend-pwa:** ensure external link goes to quiz and not element ([357fa76](https://github.com/uzh-bf/klicker-uzh/commit/357fa76d165051fff96777849dd6cc9f3f4df8f2))

## [3.1.0-rc.5](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.4...v3.1.0-rc.5) (2024-02-10)


### Enhancements

* add typing to sorting and filtering logic of lecturer question pool ([#4041](https://github.com/uzh-bf/klicker-uzh/issues/4041)) ([ce9a4f4](https://github.com/uzh-bf/klicker-uzh/commit/ce9a4f430cc8d88a22973603b73bf494d84cc517))

## [3.1.0-rc.4](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.3...v3.1.0-rc.4) (2024-02-10)


### Bug Fixes

* **apps/frontend-manage:** ensure that filtering for sample solution and answer feedbacks still works ([#4040](https://github.com/uzh-bf/klicker-uzh/issues/4040)) ([c25ba0e](https://github.com/uzh-bf/klicker-uzh/commit/c25ba0edd8b02294da4267214c00e39b88db0081))
* **apps/frontend-pwa:** ensure that anonymous participation in practice quiz is possible ([#4039](https://github.com/uzh-bf/klicker-uzh/issues/4039)) ([4d0900d](https://github.com/uzh-bf/klicker-uzh/commit/4d0900d67f15a95b761746881d67b850bad67d1b))
* **apps/frontend-pwa:** fix arrows on step progress in practice quiz ([#4038](https://github.com/uzh-bf/klicker-uzh/issues/4038)) ([326003d](https://github.com/uzh-bf/klicker-uzh/commit/326003dba6d784e86ecc7ec49f737c4344f6a4e3))

## [3.1.0-rc.3](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.2...v3.1.0-rc.3) (2024-02-10)


### Bug Fixes

* **packages/graphql:** add failure message if old account not found in migration ([a8b3552](https://github.com/uzh-bf/klicker-uzh/commit/a8b35528d453e690a57ce7d5902786e68e2f34d5))

## [3.1.0-rc.2](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.1...v3.1.0-rc.2) (2024-02-09)


### Bug Fixes

* **apps/auth:** award catalystInstitutional to addresses under the uzh.ch domain ([8bc34de](https://github.com/uzh-bf/klicker-uzh/commit/8bc34de342049b6cb65e068d9b1c5b029d9a463f))

## [3.1.0-rc.1](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-rc.0...v3.1.0-rc.1) (2024-02-08)


### Bug Fixes

* **apps/backend-docker:** add util package to runtime image ([23f3252](https://github.com/uzh-bf/klicker-uzh/commit/23f325295491e3bc3018bd2f398e4a3d7c2723d6))

## [3.1.0-rc.0](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.36...v3.1.0-rc.0) (2024-02-08)


### Features

* add content elements and flashcards to element pool and practice quiz ([#4035](https://github.com/uzh-bf/klicker-uzh/issues/4035)) ([ce2218a](https://github.com/uzh-bf/klicker-uzh/commit/ce2218ad829a4a02b8e55c7bc448dd87043bae29))
* **apps/frontend-pwa:** add free text question support for practice quiz ([#4029](https://github.com/uzh-bf/klicker-uzh/issues/4029)) ([33b2115](https://github.com/uzh-bf/klicker-uzh/commit/33b211588aa46cb22a9111dca633801cd1081846))
* **apps/frontend-pwa:** add numerical questions to practice quiz ([#4027](https://github.com/uzh-bf/klicker-uzh/issues/4027)) ([dfe050b](https://github.com/uzh-bf/klicker-uzh/commit/dfe050bda393193d766288b6e4f64d617a5a9f66))
* implement bookmarking for new practice quiz element stacks ([#4036](https://github.com/uzh-bf/klicker-uzh/issues/4036)) ([0ae39d6](https://github.com/uzh-bf/klicker-uzh/commit/0ae39d6b8d671dcd41d6be4d0f72cbbd896a1122))
* implement client-side state tracking and backend response logic for practice quiz stacks ([#4019](https://github.com/uzh-bf/klicker-uzh/issues/4019)) ([6b539b1](https://github.com/uzh-bf/klicker-uzh/commit/6b539b1bffcbdc43c0a9ee3e16d87b6a90c7855b))
* implement frontend and backend components for choices questions in practice quiz ([#4024](https://github.com/uzh-bf/klicker-uzh/issues/4024)) ([fc6d73f](https://github.com/uzh-bf/klicker-uzh/commit/fc6d73f86866d5c7c28032cdfcbf372f1443c342))
* restructure backend for new live quiz, microlearning and practice quiz elements ([#4012](https://github.com/uzh-bf/klicker-uzh/issues/4012)) ([bb89789](https://github.com/uzh-bf/klicker-uzh/commit/bb897893ea8e0fc293d49ed66c6fefccbc042bea))


### Bug Fixes

* **deploy:** use correct email template env variable for the email not found template ([5591c81](https://github.com/uzh-bf/klicker-uzh/commit/5591c81e2df8086e89939bae5156e72233efba6d))


### Enhancements

* add backend components for content element and extend practice quiz frontend ([#4017](https://github.com/uzh-bf/klicker-uzh/issues/4017)) ([5b99749](https://github.com/uzh-bf/klicker-uzh/commit/5b997499257f2115f411dbed7efae3312c29f7fb))
* add evaluation to practice quiz (backend and frontend) ([#4030](https://github.com/uzh-bf/klicker-uzh/issues/4030)) ([940ded9](https://github.com/uzh-bf/klicker-uzh/commit/940ded983289add05070be04daff0a542b4d529b))
* add explanation and feedbacks to practice quiz questions ([#4031](https://github.com/uzh-bf/klicker-uzh/issues/4031)) ([3cf0967](https://github.com/uzh-bf/klicker-uzh/commit/3cf096751410930aac0fda0c3efca104c1a549ef))
* add titles and flagging for elements in stack ([#4034](https://github.com/uzh-bf/klicker-uzh/issues/4034)) ([cd831fa](https://github.com/uzh-bf/klicker-uzh/commit/cd831fa6776d5ec153eb2e075aabd06822ef4fc5))
* **apps/frontend-pwa:** add new frontend components for practice quiz ([#4018](https://github.com/uzh-bf/klicker-uzh/issues/4018)) ([564c997](https://github.com/uzh-bf/klicker-uzh/commit/564c9974654c8b701cf3e9bdd2c644a2b192091f))
* **apps/frontend-pwa:** add possibility to mark all content elements as read ([#4023](https://github.com/uzh-bf/klicker-uzh/issues/4023)) ([26fbe76](https://github.com/uzh-bf/klicker-uzh/commit/26fbe7600c8bd1e4fd5a59b5b61dd5c04d77ff91))
* **apps/frontend-pwa:** add validity logic and previous responses for choice questions in practice quiz ([#4026](https://github.com/uzh-bf/klicker-uzh/issues/4026)) ([fd2d66d](https://github.com/uzh-bf/klicker-uzh/commit/fd2d66d19f9b9ec51e69aeac090dacb60814e281))
* **packages/prisma:** extend seed with group activities with new element stacks ([#4033](https://github.com/uzh-bf/klicker-uzh/issues/4033)) ([91e7b2d](https://github.com/uzh-bf/klicker-uzh/commit/91e7b2d3bf8f49dd8349f9dd852a308d59a1d5f9))
* **packages/prisma:** extend test seed with elements from new schema ([#4032](https://github.com/uzh-bf/klicker-uzh/issues/4032)) ([0621db0](https://github.com/uzh-bf/klicker-uzh/commit/0621db0afb7f82e167a078ec51ae5ce615755e72))

## [3.1.0-beta.36](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.35...v3.1.0-beta.36) (2024-02-04)


### Bug Fixes

* **apps:** remove all middleware due to middleware bug ([44ac74f](https://github.com/uzh-bf/klicker-uzh/commit/44ac74fa6ff8becea7d3b5b2723b03fe7bfa5920))

## [3.1.0-beta.35](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.34...v3.1.0-beta.35) (2024-02-04)


### Dependencies

* upgrade next and next-intl in all apps ([3685fee](https://github.com/uzh-bf/klicker-uzh/commit/3685fee8e2b27987f250e9bf2d44aacec2c1da22))

## [3.1.0-beta.34](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.33...v3.1.0-beta.34) (2024-02-04)

## [3.1.0-beta.33](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.32...v3.1.0-beta.33) (2024-02-04)

## [3.1.0-beta.32](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.31...v3.1.0-beta.32) (2024-02-03)


### Bug Fixes

* **apps/auth:** ensure tosChecked actually parses bool from string, add update date to tos and privacy notice ([79fbbe9](https://github.com/uzh-bf/klicker-uzh/commit/79fbbe9a8644e52f3b246a92800ebef5b6b6d700))
* **apps/frontend-pwa:** fetchSelf only after successful login ([a331994](https://github.com/uzh-bf/klicker-uzh/commit/a331994fe914175fe435ae2e985786abfb8de4cf))

## [3.1.0-beta.31](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.30...v3.1.0-beta.31) (2024-02-01)


### Bug Fixes

* **apps/func-migration-v3-import:** remove deprecated display mode type ([#4015](https://github.com/uzh-bf/klicker-uzh/issues/4015)) ([f97ea03](https://github.com/uzh-bf/klicker-uzh/commit/f97ea03d3ba189eda8be5e0720c40f707e816ed8))
* import issue with validator ([aae4105](https://github.com/uzh-bf/klicker-uzh/commit/aae41054153be1af2a4329c0a5badf0df4182e63))
* increase concurrency for turbo, add logging middleware ([06ed090](https://github.com/uzh-bf/klicker-uzh/commit/06ed090d609c66180eee2eb388c5a0887e94066c))

## [3.1.0-beta.30](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.29...v3.1.0-beta.30) (2024-01-22)


### Bug Fixes

* **apps/frontend-pwa:** refetch student data correctly after login ([#4011](https://github.com/uzh-bf/klicker-uzh/issues/4011)) ([40d0b48](https://github.com/uzh-bf/klicker-uzh/commit/40d0b48ca03abd9e2e11ab46ae23bd6709274ec6))
* send migration failure notification from app backend before triggering service bus if old account email not valid ([#4014](https://github.com/uzh-bf/klicker-uzh/issues/4014)) ([24ec215](https://github.com/uzh-bf/klicker-uzh/commit/24ec2158b838891396954fa9baf938d0b74a2d28))


### Refactors

* move old question attributes completely to questionData ([#3974](https://github.com/uzh-bf/klicker-uzh/issues/3974)) ([55e6da4](https://github.com/uzh-bf/klicker-uzh/commit/55e6da41ca68e9629bfa193f4db6b959292735db))


### Enhancements

* **apps/func-migration-*:** send email to users if their email is not found in the old database ([#4013](https://github.com/uzh-bf/klicker-uzh/issues/4013)) ([5479338](https://github.com/uzh-bf/klicker-uzh/commit/5479338325a6d3a2cb35987f8bc8f51506a29c48))

## [3.1.0-beta.29](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.28...v3.1.0-beta.29) (2024-01-18)


### Bug Fixes

* **apps/func-migration-v2-export:** update error messages to reflect export ([ae68328](https://github.com/uzh-bf/klicker-uzh/commit/ae68328b231e63ecba345db71423cd67b9466d87))
* **apps/func-migration*:** add error logging for export function ([7dd5d59](https://github.com/uzh-bf/klicker-uzh/commit/7dd5d59a078750f6213f682cd54575b1580ebefd))

## [3.1.0-beta.28](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.27...v3.1.0-beta.28) (2024-01-17)


### Bug Fixes

* import of lib util in migration ([9a4a00a](https://github.com/uzh-bf/klicker-uzh/commit/9a4a00a3307db1d4b85e347f1d0d562dbfc7e5dd))


### Dependencies

* upgrade pnpm and turbo versions ([a2931dd](https://github.com/uzh-bf/klicker-uzh/commit/a2931dd1f4269943265b90ccfd2e907e2432d1e1))

## [3.1.0-beta.27](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.26...v3.1.0-beta.27) (2024-01-09)


### Bug Fixes

* **apps/frontend-auth:** add missing translation for signedInAs ([a14ec83](https://github.com/uzh-bf/klicker-uzh/commit/a14ec8309fdc73af9325ae40a4427d2b5090e778))
* **apps/frontend-manage:** only show expired timer for session blocks with time limit ([#3997](https://github.com/uzh-bf/klicker-uzh/issues/3997)) ([f986e13](https://github.com/uzh-bf/klicker-uzh/commit/f986e13f6882e22d0e0ccd2780b482da068a6c47))


### Enhancements

* **apps/docs:** add description of delegated login mechanism ([#4006](https://github.com/uzh-bf/klicker-uzh/issues/4006)) ([45d5122](https://github.com/uzh-bf/klicker-uzh/commit/45d5122a922514a64240fbc0a3ad91d5970cc268))
* **apps/docs:** add docs how to start migration from version 2 ([#4007](https://github.com/uzh-bf/klicker-uzh/issues/4007)) ([8e40f63](https://github.com/uzh-bf/klicker-uzh/commit/8e40f632245cd68f6c0aa62d5c21a820e1589d39))
* **apps/docs:** extend documentation by adding first version of student docs ([#4009](https://github.com/uzh-bf/klicker-uzh/issues/4009)) ([94f9cd0](https://github.com/uzh-bf/klicker-uzh/commit/94f9cd02c390406349eeb456ccddb5e0145d2ae6))
* **apps/frontend-manage:** add support modal to header on lecturer frontend ([#4003](https://github.com/uzh-bf/klicker-uzh/issues/4003)) ([d1d38aa](https://github.com/uzh-bf/klicker-uzh/commit/d1d38aa0e860bb6935af0fbd3859578e508a76b0))
* **apps/frontend-manage:** enhance layout of live session block settings ([#4005](https://github.com/uzh-bf/klicker-uzh/issues/4005)) ([f3b9a06](https://github.com/uzh-bf/klicker-uzh/commit/f3b9a06cc71aca02845dbbc0c6abfae70549dfda))
* **cypress:** add code coverage for apps/backend-docker code through cypress ([#4001](https://github.com/uzh-bf/klicker-uzh/issues/4001)) ([df55ff1](https://github.com/uzh-bf/klicker-uzh/commit/df55ff142411b2ee712769a02a328e5c69f84712))
* **cypress:** add test to cover question bookmarking and flagging ([#4000](https://github.com/uzh-bf/klicker-uzh/issues/4000)) ([44d051f](https://github.com/uzh-bf/klicker-uzh/commit/44d051ffa98ba65fc355ecde1d587e32818517cc))
* **cypress:** extend test suite to include q&a channel ([#4002](https://github.com/uzh-bf/klicker-uzh/issues/4002)) ([85a0948](https://github.com/uzh-bf/klicker-uzh/commit/85a0948217e5de9f7d705917f8dc6542776d680d))

## [3.1.0-beta.26](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.25...v3.1.0-beta.26) (2024-01-01)


### Bug Fixes

* **apps/auth:** fix tos agreeement translation ([201c9be](https://github.com/uzh-bf/klicker-uzh/commit/201c9bed2ea53b54d7f26580b1e31ca51c7e4933))
* **cypress:** fix dates in microlearning test workflows ([#3999](https://github.com/uzh-bf/klicker-uzh/issues/3999)) ([9be1e71](https://github.com/uzh-bf/klicker-uzh/commit/9be1e71ee568b876c72cf5b69fe9632c58e4a844))

## [3.1.0-beta.25](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.24...v3.1.0-beta.25) (2024-01-01)


### Bug Fixes

* **apps/auth:** ensure discourse API route extracts token data correctly ([25b143e](https://github.com/uzh-bf/klicker-uzh/commit/25b143e80df0837e1a6a3b8242fd5d3cec34ba25))

## [3.1.0-beta.24](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.23...v3.1.0-beta.24) (2024-01-01)


### Bug Fixes

* **apps/auth:** ensure token is processed correctly by next-auth on repeated session request ([5bcbae8](https://github.com/uzh-bf/klicker-uzh/commit/5bcbae82183d0e6c7dc8807a0243ceaa2c89899f))


### Build and CI

* run migration export deploy on v3.1-dev ([40192d8](https://github.com/uzh-bf/klicker-uzh/commit/40192d84637b0e4a4791269e95e2b4aebb8a2b6a))


### Dependencies

* upgrade next and next-auth ([9e213a6](https://github.com/uzh-bf/klicker-uzh/commit/9e213a6967805d8ad4ec518b0bbfd35e0a609888))

## [3.1.0-beta.23](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.22...v3.1.0-beta.23) (2023-12-29)


### Bug Fixes

* **apps/func-migration-v3-import:** fix creation of question instances and linking of imported tags to questions ([f63d29f](https://github.com/uzh-bf/klicker-uzh/commit/f63d29f51aac647a23586e36c80b0df7011a5867))


### Enhancements

* **apps/docs:** add catalyst tag to corresponding features on documentation pages ([#3993](https://github.com/uzh-bf/klicker-uzh/issues/3993)) ([7b124c7](https://github.com/uzh-bf/klicker-uzh/commit/7b124c765e89694371c8e48beb87e7bd9f91eaa7))
* **cypress:** add testing attributes to all buttons, links and other components across all apps ([#3996](https://github.com/uzh-bf/klicker-uzh/issues/3996)) ([b1d609e](https://github.com/uzh-bf/klicker-uzh/commit/b1d609eec3ac339f4b471877c4b98f640c5f55fc))
* **cypress:** extend test suites and configure cypress studio ([#3995](https://github.com/uzh-bf/klicker-uzh/issues/3995)) ([7c920e0](https://github.com/uzh-bf/klicker-uzh/commit/7c920e065801a6a4b7c163f340fb47e479a8a615))
* hide delegated access creation when using delegated logins ([#3992](https://github.com/uzh-bf/klicker-uzh/issues/3992)) ([526f65d](https://github.com/uzh-bf/klicker-uzh/commit/526f65dc16d9d1e507f26cd61fa870c6b1678038))

## [3.1.0-beta.22](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.21...v3.1.0-beta.22) (2023-12-18)


### Bug Fixes

* **apps/auth:** add NEXT_PUBLIC_AUTH_URL for discourse redirect ([0379fe0](https://github.com/uzh-bf/klicker-uzh/commit/0379fe0e3480c61229f068258c8eaac6d4908971))

## [3.1.0-beta.21](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.20...v3.1.0-beta.21) (2023-12-18)


### Bug Fixes

* **apps/frontend-manage:** ensure that block time limits are always shown ([#3986](https://github.com/uzh-bf/klicker-uzh/issues/3986)) ([66fc6c9](https://github.com/uzh-bf/klicker-uzh/commit/66fc6c9ead4d444d7b052747a57669d3cad378a8))
* **apps/frontend-manage:** fix texts after completion of form editing ([#3988](https://github.com/uzh-bf/klicker-uzh/issues/3988)) ([4e0933b](https://github.com/uzh-bf/klicker-uzh/commit/4e0933b43c1739e3a35d301f5dbbf8a29853599c))
* ensure that all internationalization strings exist, all keys are correct and linting works ([#3985](https://github.com/uzh-bf/klicker-uzh/issues/3985)) ([c83374f](https://github.com/uzh-bf/klicker-uzh/commit/c83374f1e16ddeee7a5cb1bd9afb2bf34964a8df))


### Enhancements

* **apps/auth:** add endpoint for EduID authentication on community.klicker.uzh.ch ([#3994](https://github.com/uzh-bf/klicker-uzh/issues/3994)) ([0c1727e](https://github.com/uzh-bf/klicker-uzh/commit/0c1727e31e115bfdad5c2d5ed753f19fbefd164d))
* **apps/frontend-manage:** introduce sorting and new icons for element type filters ([#3989](https://github.com/uzh-bf/klicker-uzh/issues/3989)) ([652751c](https://github.com/uzh-bf/klicker-uzh/commit/652751cae1a5211378e06967fec86d7861b72189))
* **bruno:** add bruno for REST/GraphQL testing ([#3983](https://github.com/uzh-bf/klicker-uzh/issues/3983)) ([ee9b618](https://github.com/uzh-bf/klicker-uzh/commit/ee9b618461a81c57b59783a328bf08e16092123d))
* show participant level on course leaderboard ([#3987](https://github.com/uzh-bf/klicker-uzh/issues/3987)) ([84dff60](https://github.com/uzh-bf/klicker-uzh/commit/84dff60584af1db57326f1b09549c60374c0ba3b))

## [3.1.0-beta.20](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.19...v3.1.0-beta.20) (2023-12-11)


### Bug Fixes

* **apps/func-migration-v3-import:** ensure questionData uses computed question id and embeds questionId ([f7074aa](https://github.com/uzh-bf/klicker-uzh/commit/f7074aa970d32e75f5baf179a2dfe35325c6b2cb))

## [3.1.0-beta.19](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.18...v3.1.0-beta.19) (2023-12-09)


### Bug Fixes

* **apps/frontend-manage:** ensure that correct courses is loaded on learning element edit form initialization ([#3982](https://github.com/uzh-bf/klicker-uzh/issues/3982)) ([ac5e76c](https://github.com/uzh-bf/klicker-uzh/commit/ac5e76ce032bc04f7d92c4e23ca20956ae00bb98))


### Enhancements

* **test:** extend test suite for better code base coverage ([#3981](https://github.com/uzh-bf/klicker-uzh/issues/3981)) ([6681db4](https://github.com/uzh-bf/klicker-uzh/commit/6681db4a2a4fa29c9625ee5a1f83188240dc8ea6))

## [3.1.0-beta.18](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.16...v3.1.0-beta.18) (2023-12-05)


### Refactors

* **packages/graphql:** improve typing and consistency in pothos schema and services ([#3914](https://github.com/uzh-bf/klicker-uzh/issues/3914)) ([1f815dc](https://github.com/uzh-bf/klicker-uzh/commit/1f815dc665b7d87c1db7d0e098d9367b6870019e))


### Enhancements

* **cypress:** extend test suite and improve CI caching ([#3979](https://github.com/uzh-bf/klicker-uzh/issues/3979)) ([915af47](https://github.com/uzh-bf/klicker-uzh/commit/915af47e4e8e7e43cba34f7c56555c07c76dfff6))

## [3.1.0-beta.17](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.16...v3.1.0-beta.17) (2023-12-05)


### Refactors

* **packages/graphql:** improve typing and consistency in pothos schema and services ([#3914](https://github.com/uzh-bf/klicker-uzh/issues/3914)) ([1f815dc](https://github.com/uzh-bf/klicker-uzh/commit/1f815dc665b7d87c1db7d0e098d9367b6870019e))


### Enhancements

* **cypress:** extend test suite and improve CI caching ([#3979](https://github.com/uzh-bf/klicker-uzh/issues/3979)) ([915af47](https://github.com/uzh-bf/klicker-uzh/commit/915af47e4e8e7e43cba34f7c56555c07c76dfff6))

## [3.1.0-beta.16](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.15...v3.1.0-beta.16) (2023-11-27)


### Bug Fixes

* **packages/graphql:** revert to OR for catalyst permissions ([98d7e51](https://github.com/uzh-bf/klicker-uzh/commit/98d7e518111f25da0524d2a1028c3e1f773a3e2f))

## [3.1.0-beta.15](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.14...v3.1.0-beta.15) (2023-11-27)


### Bug Fixes

* **packages/graphql:** use QuestionData fragment for editing wizard queries ([96c2165](https://github.com/uzh-bf/klicker-uzh/commit/96c216518b5b9e7b352028e513bfee9ca8394009))

## [3.1.0-beta.14](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.13...v3.1.0-beta.14) (2023-11-27)


### Bug Fixes

* **apps/frontend-*:** initialize edit wizards with .questionId ([c5eeabd](https://github.com/uzh-bf/klicker-uzh/commit/c5eeabdfc4b485de347337cfe94d31886cf09db3))

## [3.1.0-beta.13](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.12...v3.1.0-beta.13) (2023-11-27)


### Bug Fixes

* resolve issues with leaderboard components ([#3978](https://github.com/uzh-bf/klicker-uzh/issues/3978)) ([7f31612](https://github.com/uzh-bf/klicker-uzh/commit/7f316127abfddc7cf8dec7ea9923909fb2ce1164))

## [3.1.0-beta.12](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.11...v3.1.0-beta.12) (2023-11-26)


### Bug Fixes

* **apps/backend-docker:** filtering with array.filter in migration script ([484afb4](https://github.com/uzh-bf/klicker-uzh/commit/484afb405d273a6c7b03f24b0c622dc0db1223b9))

## [3.1.0-beta.11](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.10...v3.1.0-beta.11) (2023-11-26)


### Bug Fixes

* add idempotent mode for startup migrations and extend transaction timeouts ([6392842](https://github.com/uzh-bf/klicker-uzh/commit/63928425da632bdae5d1e5a7c0c250a3a047ca32))

## [3.1.0-beta.10](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.9...v3.1.0-beta.10) (2023-11-26)


### Dependencies

* **apps/*:** upgrade next apps to v14 ([#3926](https://github.com/uzh-bf/klicker-uzh/issues/3926)) ([ac0aa34](https://github.com/uzh-bf/klicker-uzh/commit/ac0aa34d2d808764559aa7bc27b0e37fca25c0f5))


### Enhancements

* change login to frontend control to be based on shortname and token ([#3976](https://github.com/uzh-bf/klicker-uzh/issues/3976)) ([b59a530](https://github.com/uzh-bf/klicker-uzh/commit/b59a5309247da28d97ea18153d6762771dab65b4))

## [3.1.0-beta.9](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.8...v3.1.0-beta.9) (2023-11-23)


### Features

* allow to change questionData in unpublished elements ([#3941](https://github.com/uzh-bf/klicker-uzh/issues/3941)) ([e67fc56](https://github.com/uzh-bf/klicker-uzh/commit/e67fc56d99e389c6507bd7fcdbddf166c3103f97))


### Bug Fixes

* **packages/graphql:** fix feedback subscriptions on student frontend ([#3970](https://github.com/uzh-bf/klicker-uzh/issues/3970)) ([5261636](https://github.com/uzh-bf/klicker-uzh/commit/52616361c6ad4189f8cc5a0c4fc0751b1e14b652))
* **packages/shared-components:** make sure that participant is only shown once on leaderboard ([#3969](https://github.com/uzh-bf/klicker-uzh/issues/3969)) ([0b51b64](https://github.com/uzh-bf/klicker-uzh/commit/0b51b642f1bcaebf1d3daaf3c624880a968ec2cd))
* trim usernames and email addresses in all forms and on submission ([#3971](https://github.com/uzh-bf/klicker-uzh/issues/3971)) ([ecf85fa](https://github.com/uzh-bf/klicker-uzh/commit/ecf85fa2369aa349246b15061f922d6f086550d8))


### Refactors

* **apps/frontend-pwa:** separate account and avatar changes into separate forms ([#3949](https://github.com/uzh-bf/klicker-uzh/issues/3949)) ([7289097](https://github.com/uzh-bf/klicker-uzh/commit/7289097654cd2e19a9e6a0cd2fb8d8d7a1237a3a))
* **apps/frontend-pwa:** standardize pwa buttons to link button ([#3953](https://github.com/uzh-bf/klicker-uzh/issues/3953)) ([f6e2868](https://github.com/uzh-bf/klicker-uzh/commit/f6e28686f93a6d59ea6ff875617c852880685c36))


### Build and CI

* **test:** upgrade github cypress container ([#3954](https://github.com/uzh-bf/klicker-uzh/issues/3954)) ([e5b8bf3](https://github.com/uzh-bf/klicker-uzh/commit/e5b8bf33e07fd18185356ec95ded96a57374cd09))


### Enhancements

* **apps/frontend-manage:** add debounced username fields to for lecturer frontend ([#3972](https://github.com/uzh-bf/klicker-uzh/issues/3972)) ([bfd3998](https://github.com/uzh-bf/klicker-uzh/commit/bfd399842c488db27c0937d75fd5f0a287c5c42a))
* **apps/frontend-pwa:** hide courses without element stacks on practice area ([#3951](https://github.com/uzh-bf/klicker-uzh/issues/3951)) ([5ca75c4](https://github.com/uzh-bf/klicker-uzh/commit/5ca75c4222cef519cbce34beee3984e93824eb9f))
* ensure that quiz list collapsible state persists across reloads ([#3952](https://github.com/uzh-bf/klicker-uzh/issues/3952)) ([c3c92b8](https://github.com/uzh-bf/klicker-uzh/commit/c3c92b8a9e17652497bd84ece694c060de2bbcf6))

## [3.1.0-beta.8](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.7...v3.1.0-beta.8) (2023-11-16)


### Bug Fixes

* **apps/frontend-*:** add background-color: white to all _app.tsx" ([#3955](https://github.com/uzh-bf/klicker-uzh/issues/3955)) ([bc0bc9e](https://github.com/uzh-bf/klicker-uzh/commit/bc0bc9e879feb020b9eef70e5b3efd4e7c6479ef))
* **packages/graphql:** ensure that participant email is saved on change ([#3948](https://github.com/uzh-bf/klicker-uzh/issues/3948)) ([91518c9](https://github.com/uzh-bf/klicker-uzh/commit/91518c9e45135fe20186e826fdd329be6023bb06))

## [3.1.0-beta.7](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.6...v3.1.0-beta.7) (2023-11-13)


### Bug Fixes

* **packages/prisma:** naming of Shootingstar.svg ([a68083a](https://github.com/uzh-bf/klicker-uzh/commit/a68083aa66fdb829feb581138a0127bfd1f8bdb6))


### Enhancements

* add bilingual achievement support ([#3946](https://github.com/uzh-bf/klicker-uzh/issues/3946)) ([171ca25](https://github.com/uzh-bf/klicker-uzh/commit/171ca2599c51bd030f17f88eec251401425515f6))
* **packages/prisma:** add seeding script for group activity results ([#3947](https://github.com/uzh-bf/klicker-uzh/issues/3947)) ([d519c72](https://github.com/uzh-bf/klicker-uzh/commit/d519c722f012496b5de29a62120ec8b354537ddf))

## [3.1.0-beta.6](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.5...v3.1.0-beta.6) (2023-11-13)


### Features

* add automatic live session achievement awarding ([#3940](https://github.com/uzh-bf/klicker-uzh/issues/3940)) ([b9edbcf](https://github.com/uzh-bf/klicker-uzh/commit/b9edbcff3f1390a1b5ac5229144208699f7d9f4a))


### Bug Fixes

* **apps/frontend-*:** ensure that countdown timer is only shown when timer is set ([#3943](https://github.com/uzh-bf/klicker-uzh/issues/3943)) ([b1183e9](https://github.com/uzh-bf/klicker-uzh/commit/b1183e981b2f00bcde7cbe42ebee67bf80d05bd7))
* **apps/frontend-pwa:** ensure that unit fields do not contain line breaks ([#3938](https://github.com/uzh-bf/klicker-uzh/issues/3938)) ([732c3ec](https://github.com/uzh-bf/klicker-uzh/commit/732c3eca6c67cac00b6b5e8908e58b91bebbe5ba))
* **cypress:** do not use nth-child in lecturer login workflow ([39944bb](https://github.com/uzh-bf/klicker-uzh/commit/39944bb1151687fbd519ee27bf401d36483a26ed))


### Enhancements

* **packages/graphql:** ensure that group activity clue distribution is more even ([#3939](https://github.com/uzh-bf/klicker-uzh/issues/3939)) ([0b9bc85](https://github.com/uzh-bf/klicker-uzh/commit/0b9bc852657f68a43c34ac7b9867af40c063743e))

## [3.1.0-beta.5](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.4...v3.1.0-beta.5) (2023-11-01)


### Bug Fixes

* **apps/frontend-manage:** ensure that evaluation does not break in case of missing NR responses ([#3936](https://github.com/uzh-bf/klicker-uzh/issues/3936)) ([4d11a0e](https://github.com/uzh-bf/klicker-uzh/commit/4d11a0e20c80fd45bc8d4d6a38c47e9950944fc7))
* **apps/office-addin:** remove RequestedWidth as it is invalid in the manifest ([ee0fd03](https://github.com/uzh-bf/klicker-uzh/commit/ee0fd0323093ebddb9f1a6d96e4bb4aa68aae653))
* replace countdown with new implementation to resolve wrong answer submissions ([#3935](https://github.com/uzh-bf/klicker-uzh/issues/3935)) ([e6b5bfb](https://github.com/uzh-bf/klicker-uzh/commit/e6b5bfbee22681fa940f90060703d61cc47fb44e))


### Refactors

* **packages/prisma:** update flashcard and achievement seeding scripts to bun ([e279753](https://github.com/uzh-bf/klicker-uzh/commit/e279753b8c7ef85f058b8f79af84a91b288e5f4b))

## [3.1.0-beta.4](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.3...v3.1.0-beta.4) (2023-10-29)

## [3.1.0-beta.3](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.2...v3.1.0-beta.3) (2023-10-29)


### Bug Fixes

* **apps/auth:** add Boolean parsing on sticky state of ToS ([6294b26](https://github.com/uzh-bf/klicker-uzh/commit/6294b2619e86facaf9f3240ef6b94c5d3c4380f7))
* **apps/frontend-manage:** add missing translations for new types ([#3927](https://github.com/uzh-bf/klicker-uzh/issues/3927)) ([bdda9d9](https://github.com/uzh-bf/klicker-uzh/commit/bdda9d9f29d1249a4bf01ccd39a793489cdbbdcc))


### Build and CI

* deploy migration function only on v3.1-dev ([dada3da](https://github.com/uzh-bf/klicker-uzh/commit/dada3da0bde112b6582f35368263ef8af001f5e5))


### Dependencies

* upgrade node to new v20 LTS and improve cypress testing stability ([#3929](https://github.com/uzh-bf/klicker-uzh/issues/3929)) ([01a9cf3](https://github.com/uzh-bf/klicker-uzh/commit/01a9cf3eab2b559dedf46d09462e71870654eab0))

## [3.1.0-beta.2](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.1...v3.1.0-beta.2) (2023-10-26)


### Bug Fixes

* **apps/func-migration-v3-import:** replace question with element ([bb76c61](https://github.com/uzh-bf/klicker-uzh/commit/bb76c61539072f17817f497466b2475440d979c4))


### Build and CI

* do not run migration prod deployment on v3* branches ([8f05016](https://github.com/uzh-bf/klicker-uzh/commit/8f0501619d68ae99da7521e5e0a0d7f27d3d78d7))


### Enhancements

* **apps/frontend-pwa:** allow to reset local storage on practice quiz manually ([#3925](https://github.com/uzh-bf/klicker-uzh/issues/3925)) ([68fa7de](https://github.com/uzh-bf/klicker-uzh/commit/68fa7de667ba1b39b280218aa3e4c8f3c9b2916d))

## [3.1.0-beta.1](https://github.com/uzh-bf/klicker-uzh/compare/v3.1.0-beta.0...v3.1.0-beta.1) (2023-10-25)


### Bug Fixes

* **apps/frontend-pwa:** fix issue with missing local storage for practice pool quiz ([#3924](https://github.com/uzh-bf/klicker-uzh/issues/3924)) ([37d2112](https://github.com/uzh-bf/klicker-uzh/commit/37d21127609f46f1b3bd532b7e9a98a840c1e6fc))

## [3.1.0-beta.0](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.6...v3.1.0-beta.0) (2023-10-25)


### Features

* add course-level practice pool and local persistence on progress ([#3918](https://github.com/uzh-bf/klicker-uzh/issues/3918)) ([d28da76](https://github.com/uzh-bf/klicker-uzh/commit/d28da765f9580d8f6cb55a35d86d8595b1516801))
* **apps/frontend-pwa:** add basic frontend components for flashcard practice elements ([#3911](https://github.com/uzh-bf/klicker-uzh/issues/3911)) ([68e0f39](https://github.com/uzh-bf/klicker-uzh/commit/68e0f39ecf130c1dfed49f73c242495bf63c695e))


### Bug Fixes

* **apps/frontend-manage:** add embedding modal on quiz cockpit ([03f6250](https://github.com/uzh-bf/klicker-uzh/commit/03f6250a9dd8415f72910928676aba01eaf8ebd3))
* **apps/office-addin:** use office settings bag instead of browser storage for persistence ([5987e92](https://github.com/uzh-bf/klicker-uzh/commit/5987e92e25da3cdf09ce4988ff918d1d63720f52))
* build failure because of pothos prisma types ([3b0179d](https://github.com/uzh-bf/klicker-uzh/commit/3b0179d53b08085fa441a1f7b72cc46f302376a6))


### Enhancements

* add backend components to save student responses to flashcard elements ([#3913](https://github.com/uzh-bf/klicker-uzh/issues/3913)) ([a3ad1ff](https://github.com/uzh-bf/klicker-uzh/commit/a3ad1ff24d70cfc042fecd12e664188d18c73a23))
* **apps/frontend-pwa:** add persistent logic to save practice quiz status in local storage ([#3917](https://github.com/uzh-bf/klicker-uzh/issues/3917)) ([04c7d68](https://github.com/uzh-bf/klicker-uzh/commit/04c7d680ac779aa65fd81d9b29c4d1911de3fc76))
* extend data model for elements structure ([#3904](https://github.com/uzh-bf/klicker-uzh/issues/3904)) ([4f25788](https://github.com/uzh-bf/klicker-uzh/commit/4f257884806059c157301267ef7c46dbd148558d))


### Build and CI

* ensure workflows run on v3* branches and PRs ([78935a5](https://github.com/uzh-bf/klicker-uzh/commit/78935a5efdead539e4a5e6d8b6be6ffc5c6f13ca))


### Dependencies

* upgrade nextjs ([5f6e256](https://github.com/uzh-bf/klicker-uzh/commit/5f6e25648c5f3fbdd25d8c004340f1ba224bdfbf))

### [3.0.6](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.5...v3.0.6) (2023-10-22)


### Bug Fixes

* **apps/frontend-pwa:** move imports to shared components ([8a74f30](https://github.com/uzh-bf/klicker-uzh/commit/8a74f3004ec772e24b1e022315a89f67c92f30db))


### Enhancements

* allow kprim questions in live quiz ([04de7b8](https://github.com/uzh-bf/klicker-uzh/commit/04de7b87a65d84f8ce2e6f8ada8a3aa60c2d2982))

### [3.0.5](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.4...v3.0.5) (2023-10-22)


### Bug Fixes

* **apps/office-addin:** regenerate tailwind output ([a356c42](https://github.com/uzh-bf/klicker-uzh/commit/a356c42971a30263dc6f79427c51a0257f1c72dd))

### [3.0.4](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.3...v3.0.4) (2023-10-22)


### Enhancements

* **apps/office-addin:** improve layout and validation of office content add-in, update manifests, remove unneeded dependencies ([#3916](https://github.com/uzh-bf/klicker-uzh/issues/3916)) ([a245b70](https://github.com/uzh-bf/klicker-uzh/commit/a245b70941eaa01c463eca428e25ef08c2850ed7))

### [3.0.3](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.2...v3.0.3) (2023-10-22)


### Features

* allow public access to evaluation page using HMAC verified link ([#3915](https://github.com/uzh-bf/klicker-uzh/issues/3915)) ([9fb42c3](https://github.com/uzh-bf/klicker-uzh/commit/9fb42c38852c96c689be58115a2f27f0ee9f941b))

### [3.0.2](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.1...v3.0.2) (2023-10-10)


### Bug Fixes

* **apps/frontend-pwa:** ensure that username on creation form is initialized with possible value ([58ed435](https://github.com/uzh-bf/klicker-uzh/commit/58ed4352b86cfab2c644eb57d29d07aeadda9fee))


### Enhancements

* **apps/frontend-pwa:** add tab to join course and create account on login page ([#3905](https://github.com/uzh-bf/klicker-uzh/issues/3905)) ([8444e74](https://github.com/uzh-bf/klicker-uzh/commit/8444e7492b4e353b6f6eb91756c8002c948ce2ef))

### [3.0.1](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0...v3.0.1) (2023-10-09)


### Bug Fixes

* **apps/frontend-pwa:**  check username availability before participant account creation ([#3903](https://github.com/uzh-bf/klicker-uzh/issues/3903)) ([62844ad](https://github.com/uzh-bf/klicker-uzh/commit/62844ade2f84a1c45b38e707bd40a98bde71e04c))

## [3.0.0](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.77...v3.0.0) (2023-10-08)


### Enhancements

* **apps/backend-docker:** select JWT based on origin to allow manage and pwa logins within same browser ([#3899](https://github.com/uzh-bf/klicker-uzh/issues/3899)) ([7e59f12](https://github.com/uzh-bf/klicker-uzh/commit/7e59f1299efed57d3d2bdd9d6925f20b45ac0276))
* **apps/docs:** docs v3 and v2 in navbar ([a9ed8e8](https://github.com/uzh-bf/klicker-uzh/commit/a9ed8e87564a225d8c8ad53ed26c615a07f1cef8))


### Refactors

* add types for JSON fields and improve generic type structure ([#3882](https://github.com/uzh-bf/klicker-uzh/issues/3882)) ([0134645](https://github.com/uzh-bf/klicker-uzh/commit/01346450430dc814851e00c0cdcb2d9703bc359e))

## [3.0.0-rc.77](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.76...v3.0.0-rc.77) (2023-10-05)


### Enhancements

* **apps/frontend-manage:** introduce updated print view for feedback channel ([#3898](https://github.com/uzh-bf/klicker-uzh/issues/3898)) ([f53d1b9](https://github.com/uzh-bf/klicker-uzh/commit/f53d1b9079b48e16c5757c677c08767e42b7b071))

## [3.0.0-rc.76](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.75...v3.0.0-rc.76) (2023-10-03)


### Bug Fixes

* **apps/frontend-manage:** hide answer feedbacks on question editor preview when not activated ([93646ea](https://github.com/uzh-bf/klicker-uzh/commit/93646eaa7ab3e374da55cdfeb17065d85c6816f2))
* **packages/graphql:** rework endSession logic to ensure XP and points are assigned consistently ([#3887](https://github.com/uzh-bf/klicker-uzh/issues/3887)) ([5dbab78](https://github.com/uzh-bf/klicker-uzh/commit/5dbab78542c6432aadcd1b14327ecd35ef8714a9))


### Enhancements

* **apps/frontend-manage:** add possibility to select tag on question list element ([#3885](https://github.com/uzh-bf/klicker-uzh/issues/3885)) ([a3526f0](https://github.com/uzh-bf/klicker-uzh/commit/a3526f06e192bc04f6f07d1e7e344e2b741c80b6))
* **apps/frontend-manage:** allow to preset live session settings ([#3883](https://github.com/uzh-bf/klicker-uzh/issues/3883)) ([d0f2d1f](https://github.com/uzh-bf/klicker-uzh/commit/d0f2d1fad050c647cae39f13584b7f6a15682c9b))

## [3.0.0-rc.75](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.74...v3.0.0-rc.75) (2023-09-28)


### Features

* add possibilty to unpublish micro sessions before scheduled start ([#3881](https://github.com/uzh-bf/klicker-uzh/issues/3881)) ([90740db](https://github.com/uzh-bf/klicker-uzh/commit/90740dbd0ce851014184a055e4839f62851685a9))


### Bug Fixes

* **apps/frontend-manage:** add missing design-system styles as comment ([8f5d15d](https://github.com/uzh-bf/klicker-uzh/commit/8f5d15dd9175741121e25b234f36ff0ee8ceeaf4))
* **apps/frontend-pwa:** ensure that potentially missing participant email can be added and profile updated ([#3880](https://github.com/uzh-bf/klicker-uzh/issues/3880)) ([d578cb2](https://github.com/uzh-bf/klicker-uzh/commit/d578cb2f00777e65e8524543e5b1dcd9529169dd))


### Other

* **apps/frontend-*:** fix design-system css imports ([e007dbc](https://github.com/uzh-bf/klicker-uzh/commit/e007dbc32039dc806238a2df20d2a7fd22ea91a4))

## [3.0.0-rc.74](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.73...v3.0.0-rc.74) (2023-09-28)


### Bug Fixes

* **apps/docs:** link to home and docs for v2 on landing page ([0647b15](https://github.com/uzh-bf/klicker-uzh/commit/0647b15a41671f9cad56356d664b2dfffc7ceecc))


### Enhancements

* **apps/docs:** update landing page hero image and add old version hints ([e6c96b8](https://github.com/uzh-bf/klicker-uzh/commit/e6c96b8d66f76fe70b6f9b77ece30b976ecf48ff))

## [3.0.0-rc.73](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.72...v3.0.0-rc.73) (2023-09-27)


### Features

* **apps/frontend-manage:** add demo questions on first login ([#3876](https://github.com/uzh-bf/klicker-uzh/issues/3876)) ([9b9f040](https://github.com/uzh-bf/klicker-uzh/commit/9b9f040050e41369fc3b37ea152acac5970ad774))


### Bug Fixes

* **apps/frontend-manage:** ensure that field arrays are correctly updated in question edit form ([#3872](https://github.com/uzh-bf/klicker-uzh/issues/3872)) ([37041f2](https://github.com/uzh-bf/klicker-uzh/commit/37041f214d491328780a435638bbd34dba1be3b4))
* **apps/func-migration-v3-import:** sort alphabetically on import from v2 ([#3873](https://github.com/uzh-bf/klicker-uzh/issues/3873)) ([adfa841](https://github.com/uzh-bf/klicker-uzh/commit/adfa841c3ec0bbb740c288bd3f5211c31d667690))
* **packages/graphql:** ensure that time on push notifications is fixed to CET ([#3877](https://github.com/uzh-bf/klicker-uzh/issues/3877)) ([1c23e54](https://github.com/uzh-bf/klicker-uzh/commit/1c23e54bb46b99a089fd2389c1c1b365828a8e88))
* **packages/graphql:** only create or update course leaderboard entry for participants with active participation ([c5491f9](https://github.com/uzh-bf/klicker-uzh/commit/c5491f92863ff3cd8a2fdd966acb35d60125bda7))


### Enhancements

* add teams notifications for critical actions ([#3875](https://github.com/uzh-bf/klicker-uzh/issues/3875)) ([c797161](https://github.com/uzh-bf/klicker-uzh/commit/c797161dbdc0604f31bfdade5208fa03f51dfe1d))
* **packages/grading:** update grading logic and test suite ([#3871](https://github.com/uzh-bf/klicker-uzh/issues/3871)) ([07b15db](https://github.com/uzh-bf/klicker-uzh/commit/07b15dbd4d22dfe13c0ca37fdb054ea94a402389))


### Dependencies

* upgrade azure functions to stable v4 ([07b1a40](https://github.com/uzh-bf/klicker-uzh/commit/07b1a408bd9946300c3433449bb4f9f352ce7276))
* upgrade to prisma 5 and prepare for JSON types ([#3874](https://github.com/uzh-bf/klicker-uzh/issues/3874)) ([2608399](https://github.com/uzh-bf/klicker-uzh/commit/2608399e9965ed02e15aa8640846262d7df61000))

## [3.0.0-rc.72](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.71...v3.0.0-rc.72) (2023-09-26)


### Bug Fixes

* **packages/graphql:** remove Object.entries on endSession ([ceec946](https://github.com/uzh-bf/klicker-uzh/commit/ceec946f1768ea4aa033695bcab5918705e4549a))


### Enhancements

* **deploy:** add TEAMS_WEBHOOK_URL ([462329b](https://github.com/uzh-bf/klicker-uzh/commit/462329baf8c7fdf971e152b03a8311227dc6690e))

## [3.0.0-rc.71](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.70...v3.0.0-rc.71) (2023-09-26)


### Bug Fixes

* **packages/graphql:** add existingParticipantsLB on endSession ([790c5d1](https://github.com/uzh-bf/klicker-uzh/commit/790c5d15ee0ab7d530e1bb2e51bd5006b1b133d1))

## [3.0.0-rc.70](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.69...v3.0.0-rc.70) (2023-09-26)


### Bug Fixes

* **apps/auth:** allow usz.ch in affiliations ([77ad65b](https://github.com/uzh-bf/klicker-uzh/commit/77ad65bda2200ebbd8214c7b9db8031784661bc4))

## [3.0.0-rc.69](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.68...v3.0.0-rc.69) (2023-09-25)


### Features

* add duplication possibility for live sessions ([#3862](https://github.com/uzh-bf/klicker-uzh/issues/3862)) ([e58aae4](https://github.com/uzh-bf/klicker-uzh/commit/e58aae4d2b99c40147afbd4d58912964867450ef))


### Bug Fixes

* **apps/auth:** ensure that link on german login page points to german ToS ([38b5818](https://github.com/uzh-bf/klicker-uzh/commit/38b5818a593c14d23020e495edc9c1cd498ec075))
* **apps/frontend-manage:** ensure that gamification settings on save and in UI are consistent ([#3863](https://github.com/uzh-bf/klicker-uzh/issues/3863)) ([ab9887b](https://github.com/uzh-bf/klicker-uzh/commit/ab9887b1205574cbdbcd1f8e496d0f2b6b0f2261))
* **apps/frontend-manage:** ensure that long tags do not cause wrapping ([#3857](https://github.com/uzh-bf/klicker-uzh/issues/3857)) ([77e4719](https://github.com/uzh-bf/klicker-uzh/commit/77e47190fccef1d644dc3de03f8a931db79401a1))
* **apps/frontend-pwa:** hide anonymous profiles to other users ([#3860](https://github.com/uzh-bf/klicker-uzh/issues/3860)) ([91d80cd](https://github.com/uzh-bf/klicker-uzh/commit/91d80cdd286f3edd49c36b9b46bed82655a8a61f))
* **apps/frontend-pwa:** try logout after account deletion ([3169c4c](https://github.com/uzh-bf/klicker-uzh/commit/3169c4cb1da6529de5a51ad772552f2da7325c77))
* **packages/graphql:** ensure only valid participants are being updated when a question block is closed ([62d4d90](https://github.com/uzh-bf/klicker-uzh/commit/62d4d90cdce6cc138fa5da4ca7d757db8f298ddf))
* **packages/graphql:** ensure that execution counter of session block is incremented on session abortion ([#3861](https://github.com/uzh-bf/klicker-uzh/issues/3861)) ([1d19cce](https://github.com/uzh-bf/klicker-uzh/commit/1d19cce99d84ae81e1df196556f80cc07c78dfc1))

## [3.0.0-rc.68](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.67...v3.0.0-rc.68) (2023-09-20)


### Enhancements

* **apps/frontend-manage:** allow deletion of questions during filtering ([#3854](https://github.com/uzh-bf/klicker-uzh/issues/3854)) ([75b175a](https://github.com/uzh-bf/klicker-uzh/commit/75b175a53336d652a648471bbce8103e2a6a8a31))

## [3.0.0-rc.67](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.66...v3.0.0-rc.67) (2023-09-20)


### Bug Fixes

* **apps/frontend-*:** ensure that local time is used in frontend and push notifications ([4730d03](https://github.com/uzh-bf/klicker-uzh/commit/4730d03d36221ec11174c503a1c079129e13444c))
* **apps/frontend-manage:** allow solutionRanges to be null in QuestionModal ([#3853](https://github.com/uzh-bf/klicker-uzh/issues/3853)) ([3b89674](https://github.com/uzh-bf/klicker-uzh/commit/3b8967433234d0706eb228e6df6a25b04e7f96f9))
* **apps/frontend-manage:** ensure correct application of multipliers ([#3855](https://github.com/uzh-bf/klicker-uzh/issues/3855)) ([bf56f0f](https://github.com/uzh-bf/klicker-uzh/commit/bf56f0ff26c846aae92761208cdd31ef321b12b4))
* **apps/frontend-manage:** ensure that descriptions are loaded instantly during element editing ([#3850](https://github.com/uzh-bf/klicker-uzh/issues/3850)) ([09b0ba7](https://github.com/uzh-bf/klicker-uzh/commit/09b0ba74320c49d4e8d2f9fbc8fffd10cc84527e))
* **apps/frontend-manage:** fix histogram bin input field on manage frontend ([#3848](https://github.com/uzh-bf/klicker-uzh/issues/3848)) ([3d80a88](https://github.com/uzh-bf/klicker-uzh/commit/3d80a881a75ffa66d8bdfd6af626b80c50481756))
* **apps/frontend-manage:** set logical start and end date for micro session during creation ([afa6314](https://github.com/uzh-bf/klicker-uzh/commit/afa63140e4698c4c84cceae43cb378f5d92f782f))
* ensure that multipliers of question and element are combined on question instance ([#3849](https://github.com/uzh-bf/klicker-uzh/issues/3849)) ([dfc52e7](https://github.com/uzh-bf/klicker-uzh/commit/dfc52e703cb84533278c945e6dac8d850f26c6e8))
* **push-notifications:** rethrow errors to stop the sending process ([#3847](https://github.com/uzh-bf/klicker-uzh/issues/3847)) ([9903bac](https://github.com/uzh-bf/klicker-uzh/commit/9903bac9af00b978e08d3c81a7b203ea4c3989a5))
* **test:** fix test suite with issues related to KPRIM questions ([#3852](https://github.com/uzh-bf/klicker-uzh/issues/3852)) ([ba7cde7](https://github.com/uzh-bf/klicker-uzh/commit/ba7cde7ba67e5b09f876951deaaaf00aad0d6616))


### Other

* **apps/auth:** improved responsiveness of authentication page ([#3851](https://github.com/uzh-bf/klicker-uzh/issues/3851)) ([32be16a](https://github.com/uzh-bf/klicker-uzh/commit/32be16a98f5f8e1179d8f01d2230671c88b5fa0a))


### Enhancements

* **apps/frontend-manage:** add default sorting for free text and numerical questions by count on evaluation ([2fb6c7a](https://github.com/uzh-bf/klicker-uzh/commit/2fb6c7adcb96d6f2eae47e9da2f45bbddf9909fa))
* **apps/frontend-manage:** monospaced font and copy button for delegated login password ([#3856](https://github.com/uzh-bf/klicker-uzh/issues/3856)) ([55f6ac5](https://github.com/uzh-bf/klicker-uzh/commit/55f6ac505e4002acf133c3639b5fa872d8695fcf))

## [3.0.0-rc.66](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.65...v3.0.0-rc.66) (2023-09-19)


### Bug Fixes

* **apps/func-incoming-responses:** add ping sessionId to ping message ([e867ea4](https://github.com/uzh-bf/klicker-uzh/commit/e867ea474212f16c1e292f6cb62e3c508b41c95a))

## [3.0.0-rc.65](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.64...v3.0.0-rc.65) (2023-09-19)


### Bug Fixes

* **apps/func-response-processor:** always return 200 on ping ([b32986e](https://github.com/uzh-bf/klicker-uzh/commit/b32986ecc92b450f2e4d22b2586803db6c8fe26c))

## [3.0.0-rc.64](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.63...v3.0.0-rc.64) (2023-09-19)


### Bug Fixes

* **apps/frontend-manage:** fix preview for kprim questions ([#3846](https://github.com/uzh-bf/klicker-uzh/issues/3846)) ([e846606](https://github.com/uzh-bf/klicker-uzh/commit/e84660661e9be1e49050c37e927e8d470273bfef))
* **apps/func-incoming-responses:** try/catch around cookie parsing in incoming responses ([9ebae9d](https://github.com/uzh-bf/klicker-uzh/commit/9ebae9d771fa53ea3416be8c27e02d47d87953d9))


### Enhancements

* **apps/frontend-manage:** session quick start and session cockpit improvements ([1183830](https://github.com/uzh-bf/klicker-uzh/commit/118383060745598acb541ded7f2504318de70a4a))

## [3.0.0-rc.63](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.62...v3.0.0-rc.63) (2023-09-17)


### Bug Fixes

* **packages/graphql:** logout the participant when deleting the account ([c954fdf](https://github.com/uzh-bf/klicker-uzh/commit/c954fdf7afc7be4a6ed8290b3974e6a3cfbf17ba))

## [3.0.0-rc.62](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.61...v3.0.0-rc.62) (2023-09-17)


### Bug Fixes

* **apps/frontend-pwa:** allow input of email if account exists but no email set ([0b1a8e6](https://github.com/uzh-bf/klicker-uzh/commit/0b1a8e6f0722dfc6704867625bc432a817467cd1))

## [3.0.0-rc.61](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.60...v3.0.0-rc.61) (2023-09-17)


### Enhancements

* **apps/frontend-pwa:** add confirmation modal when leaving the course leaderboard ([b6744f2](https://github.com/uzh-bf/klicker-uzh/commit/b6744f2923d08a43e8b6ffe6a891d2ae9ab85aed))

## [3.0.0-rc.60](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.59...v3.0.0-rc.60) (2023-09-17)


### Bug Fixes

* **apps/frontend-manage:** NumberField for bin count ([c759c68](https://github.com/uzh-bf/klicker-uzh/commit/c759c68f921480b656016c3c822dfacdc6637273))


### Dependencies

* upgrade turbo ([fd19c63](https://github.com/uzh-bf/klicker-uzh/commit/fd19c63841e94eeb8fe9168303c7202836060264))

## [3.0.0-rc.59](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.58...v3.0.0-rc.59) (2023-09-17)


### Bug Fixes

* **apps/frontend-manage:** cancel session refetches related queries ([dafffd3](https://github.com/uzh-bf/klicker-uzh/commit/dafffd3b8367fce1805c2c741fc387255c90d590))
* **apps/func-*:** ensure only participant logins are processed in response functions ([1cc7de6](https://github.com/uzh-bf/klicker-uzh/commit/1cc7de6da9e26803c70cd7400d7131a9cdb42445))
* **packages/graphql:** cancel session should delete cache ([2ed9ad8](https://github.com/uzh-bf/klicker-uzh/commit/2ed9ad823821a8525fb539d48c3041ca1aa01e81))
* **packages/graphql:** use update instead of updateMany for cancelSession ([ab52871](https://github.com/uzh-bf/klicker-uzh/commit/ab52871801dcca7a20f77c364a5c7e20336048b5))

## [3.0.0-rc.58](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.57...v3.0.0-rc.58) (2023-09-16)


### Bug Fixes

* **apps/frontend-manage:** fix catalyst links ([9da5607](https://github.com/uzh-bf/klicker-uzh/commit/9da5607a698ecccc7c5502ce057b5e9119bba43d))
* **apps/frontend-pwa:** prose on course information text ([c1b8b3b](https://github.com/uzh-bf/klicker-uzh/commit/c1b8b3b6515f14a3181852cbaee9361481256d87))


### Enhancements

* **apps/frontend-manage:** ensure that there are exactly four answers for kprim questions ([#3842](https://github.com/uzh-bf/klicker-uzh/issues/3842)) ([0f762f2](https://github.com/uzh-bf/klicker-uzh/commit/0f762f238a1469c288c299571accd330323e5762))
* **apps/frontend-manage:** gamification displayed on course details page, hide leaderboard if disabled ([1cc8d7a](https://github.com/uzh-bf/klicker-uzh/commit/1cc8d7af27ee50446d522c76970de13521145a2b))
* **apps/frontend-manage:** improve multistep wizard layout ([2764e6d](https://github.com/uzh-bf/klicker-uzh/commit/2764e6d06bb87c7a127ea096e4497fce8dc3be05))

## [3.0.0-rc.57](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.56...v3.0.0-rc.57) (2023-09-15)


### Bug Fixes

* **apps/frontend-pwa:** update WEB PUSH PUBLIC KEY ([be63841](https://github.com/uzh-bf/klicker-uzh/commit/be6384180dfb0e2efee40b26470a17af532424f9))
* **deploy:** NOTIFICATION_SUPPORT_MAIL ([4892e9e](https://github.com/uzh-bf/klicker-uzh/commit/4892e9e00860a5e9c4b75af3d8a0bc058e412340))

## [3.0.0-rc.56](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.55...v3.0.0-rc.56) (2023-09-14)


### Bug Fixes

* **apps/frontend-pwa:** update naming of create account image ([1d9a3bf](https://github.com/uzh-bf/klicker-uzh/commit/1d9a3bfc0827ab23fcccaee0a0b5ace79bb77424))

## [3.0.0-rc.55](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.54...v3.0.0-rc.55) (2023-09-14)


### Bug Fixes

* **apps/frontend-pwa:** await refetch queries for login ([0b35a75](https://github.com/uzh-bf/klicker-uzh/commit/0b35a754d087ba12060782ec7dded1398093fe79))

## [3.0.0-rc.54](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.53...v3.0.0-rc.54) (2023-09-14)


### Enhancements

* **apps/frontend-pwa:** update student docs pages ([#3844](https://github.com/uzh-bf/klicker-uzh/issues/3844)) ([20c1aef](https://github.com/uzh-bf/klicker-uzh/commit/20c1aef434f3824257b4be41c750bbdf4fb2bd38))

## [3.0.0-rc.53](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.52...v3.0.0-rc.53) (2023-09-13)


### Features

* **apps/frontend-pwa:** initialize capacitor apps for iOS and Android ([#3821](https://github.com/uzh-bf/klicker-uzh/issues/3821)) ([5281f17](https://github.com/uzh-bf/klicker-uzh/commit/5281f17818d5d1baf5a02492d942ac789fd3d183))

## [3.0.0-rc.52](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.51...v3.0.0-rc.52) (2023-09-11)


### Bug Fixes

* **packages/shared-components:** ensure number range questions are validated correctly ([991c633](https://github.com/uzh-bf/klicker-uzh/commit/991c63368d7b0dff6e61b4ee3224838c2d8fde4f))

## [3.0.0-rc.51](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.50...v3.0.0-rc.51) (2023-09-11)


### Bug Fixes

* **packages/shared-components:** issues with isNaN ([e05189b](https://github.com/uzh-bf/klicker-uzh/commit/e05189b12b893a93cac0a27e5dc63ed9b14ff5f3))

## [3.0.0-rc.50](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.49...v3.0.0-rc.50) (2023-09-11)


### Bug Fixes

* **email:** remove dot at end of MIGRATION REQUEST line to prevent issues in certain email clients ([06248a4](https://github.com/uzh-bf/klicker-uzh/commit/06248a42935cdffac726574072fcfb7b92b85b15))
* **packages/graphql:** migration link ([b8e11e7](https://github.com/uzh-bf/klicker-uzh/commit/b8e11e74fb67578fd8c68c4fa130a7800c04c2fd))

## [3.0.0-rc.49](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.48...v3.0.0-rc.49) (2023-09-11)


### Bug Fixes

* **packages/graphql:** nullable properties on questionData ([891601e](https://github.com/uzh-bf/klicker-uzh/commit/891601e7a988a5b5b693e38132cc14cd3b568e4f))

## [3.0.0-rc.48](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.47...v3.0.0-rc.48) (2023-09-08)

### Bug Fixes

- **apps/frontend-\*:** ensure COOKIE_DOMAIN does not cause double . ([5fe49f2](https://github.com/uzh-bf/klicker-uzh/commit/5fe49f24d9241eb1b2800d614398892bd6621f50))

## [3.0.0-rc.47](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.46...v3.0.0-rc.47) (2023-09-08)

### Bug Fixes

- **apps/frontend-\*:** ensure API_DOMAIN does not have double . ([9a24e4c](https://github.com/uzh-bf/klicker-uzh/commit/9a24e4cd3cff022cbb3edcaec7a37089f1de4b64))

## [3.0.0-rc.46](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.45...v3.0.0-rc.46) (2023-09-08)

### Bug Fixes

- prevent problems with Safari with updated cookie settings and klicker.com instead klicker.local ([#3843](https://github.com/uzh-bf/klicker-uzh/issues/3843)) ([4e017cc](https://github.com/uzh-bf/klicker-uzh/commit/4e017cc706c13e27384d5f4711e5156f5b047782))

## [3.0.0-rc.45](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.44...v3.0.0-rc.45) (2023-09-07)

### Bug Fixes

- **apps/frontend-manage:** prevent crash when changing from title field to question type select ([#3840](https://github.com/uzh-bf/klicker-uzh/issues/3840)) ([8e36dbd](https://github.com/uzh-bf/klicker-uzh/commit/8e36dbd98f4e8bce73e8f83e5770171eff7541d2))

## [3.0.0-rc.44](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.43...v3.0.0-rc.44) (2023-09-06)

### Bug Fixes

- **apps/frontend-manage:** ensure gamification can only be enabeld if the quiz is part of a course ([7acb05a](https://github.com/uzh-bf/klicker-uzh/commit/7acb05ae8a756fcb89790d8244267a6745518b69))
- **apps/frontend-manage:** reduce klicker logo size in QR to make instantly scannable ([529caad](https://github.com/uzh-bf/klicker-uzh/commit/529caad6e39b7cf934a8477b4f89f5c84fe9189b))

## [3.0.0-rc.43](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.42...v3.0.0-rc.43) (2023-09-06)

### Bug Fixes

- **apps/frontend-manage:** improved validation on session wizards (back and forth with revalidation, questions validation) ([#3839](https://github.com/uzh-bf/klicker-uzh/issues/3839)) ([ed06af5](https://github.com/uzh-bf/klicker-uzh/commit/ed06af53c4ee88d19d225f75ad72a43b4dbc2029))

## [3.0.0-rc.42](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.41...v3.0.0-rc.42) (2023-09-06)

### Bug Fixes

- **apps/frontend-manage:** refetch queries after creation of activities ([#3838](https://github.com/uzh-bf/klicker-uzh/issues/3838)) ([0ae4f72](https://github.com/uzh-bf/klicker-uzh/commit/0ae4f72b9e3423adb7a8b8a5aa570103b4420241))

## [3.0.0-rc.41](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.40...v3.0.0-rc.41) (2023-09-05)

### Enhancements

- **frontend-pwa:** extend manifest.json ([#3837](https://github.com/uzh-bf/klicker-uzh/issues/3837)) ([f47924d](https://github.com/uzh-bf/klicker-uzh/commit/f47924d9f9161bbb249a73dafe070a5630a60730))

## [3.0.0-rc.40](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.39...v3.0.0-rc.40) (2023-09-05)

## [3.0.0-rc.39](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.37...v3.0.0-rc.39) (2023-09-05)

### Bug Fixes

- **migration:** where in LiveSession migration ([6b1de6c](https://github.com/uzh-bf/klicker-uzh/commit/6b1de6c225bdceedaf150a59c4f951df3a86be7f))

## [3.0.0-rc.38](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.37...v3.0.0-rc.38) (2023-09-05)

### Bug Fixes

- **migration:** where in LiveSession migration ([6b1de6c](https://github.com/uzh-bf/klicker-uzh/commit/6b1de6c225bdceedaf150a59c4f951df3a86be7f))

### Other

- initialize android app with capacitor js ([2f283f4](https://github.com/uzh-bf/klicker-uzh/commit/2f283f46e2e40ca6c5807f95e3911651a6b8b8a5))

## [3.0.0-rc.37](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.36...v3.0.0-rc.37) (2023-09-04)

### Bug Fixes

- **migration:** ensure we only look for entities of the currently migrating user ([e462440](https://github.com/uzh-bf/klicker-uzh/commit/e462440a1d001d9fa8b2a5aa275838df576d79ce))

### Enhancements

- **apps/frontend-\*:** improve QR modals on session execution, fix join course page with new account creation form ([#3836](https://github.com/uzh-bf/klicker-uzh/issues/3836)) ([192f449](https://github.com/uzh-bf/klicker-uzh/commit/192f4498c9eee58f217f63573ff0bdee9cabfcbf))

## [3.0.0-rc.36](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.35...v3.0.0-rc.36) (2023-09-01)

### Bug Fixes

- **apps/frontend-pwa:** get the LTI token only from participant_token ([7a1d891](https://github.com/uzh-bf/klicker-uzh/commit/7a1d8916185b5fe9371417253286e91759c444a0))

## [3.0.0-rc.35](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.34...v3.0.0-rc.35) (2023-09-01)

### Bug Fixes

- **apps/frontend-pwa:** redirect from leaderboard to createAccount ([078a558](https://github.com/uzh-bf/klicker-uzh/commit/078a5586039a43b122c866c57c37a8df59aec765))
- **docs:** add trailing slash for uzh ftp ([e6efe59](https://github.com/uzh-bf/klicker-uzh/commit/e6efe5995694c2e0cca16da77fa6765e52b8fe81))

### Documentation

- landing page should not link to second message to prevent scroll-down ([c944175](https://github.com/uzh-bf/klicker-uzh/commit/c9441754b0f076c27bff7799acc7a324a088313f))

## [3.0.0-rc.34](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.33...v3.0.0-rc.34) (2023-09-01)

### Bug Fixes

- **apps/frontend-pwa:** editProfile needs to be LTI enabled to support redirect from createAccount ([23ca6c2](https://github.com/uzh-bf/klicker-uzh/commit/23ca6c2febf3de3593a4febf4133d47f2303d3af))

## [3.0.0-rc.33](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.32...v3.0.0-rc.33) (2023-09-01)

### Bug Fixes

- **apps/frontend-pwa:** log in the user on createAccount to redirect existing users to editProfile ([10c41cc](https://github.com/uzh-bf/klicker-uzh/commit/10c41cc23b55af7c41ac096f7566bc19fd2337b8))

## [3.0.0-rc.32](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.31...v3.0.0-rc.32) (2023-09-01)

### Bug Fixes

- **apps/frontend-pwa:** ensure participant_token contains valid token ([c32fb53](https://github.com/uzh-bf/klicker-uzh/commit/c32fb53307e9d4dfe2c95dd6457d96aa58239960))

## [3.0.0-rc.31](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.30...v3.0.0-rc.31) (2023-09-01)

### Bug Fixes

- **apps/frontend-pwa:** don't fail if query is not defined ([f3f68e2](https://github.com/uzh-bf/klicker-uzh/commit/f3f68e2d4230b4e9038c2f253ef64022d96cf20b))
- **apps/frontend-pwa:** set the participant token cookie when logging in via LTI ([e23ae04](https://github.com/uzh-bf/klicker-uzh/commit/e23ae048f61ca3e8544d8c20e69464f35bbf5213))

## [3.0.0-rc.30](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.29...v3.0.0-rc.30) (2023-09-01)

## [3.0.0-rc.29](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.28...v3.0.0-rc.29) (2023-09-01)

### Bug Fixes

- **migration:** ensure duplicate tags in v2.0 do not break migration ([#3834](https://github.com/uzh-bf/klicker-uzh/issues/3834)) ([c14fd4b](https://github.com/uzh-bf/klicker-uzh/commit/c14fd4b2bca4b4db6f218ae040a984faca77e1c4))

### Documentation

- improve landing page layout ([a525d6f](https://github.com/uzh-bf/klicker-uzh/commit/a525d6fe0106dba61611601cdfc133ac7809fafd))

### Enhancements

- **apps/frontend-pwa:** handle all participant login / participation cases on asynchronous elements ([#3833](https://github.com/uzh-bf/klicker-uzh/issues/3833)) ([9cbd17d](https://github.com/uzh-bf/klicker-uzh/commit/9cbd17db75bb2667726ec7abb901ce606f460b9f))

## [3.0.0-rc.28](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.27...v3.0.0-rc.28) (2023-08-31)

### Bug Fixes

- **apps/frontend-pwa:** redirect from leaderboard if not logged in, add messages to redirect when existing account ([dfd9cf4](https://github.com/uzh-bf/klicker-uzh/commit/dfd9cf4471fe1c64c83da0f4e88e3f0d725f31b3))

## [3.0.0-rc.27](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.26...v3.0.0-rc.27) (2023-08-31)

### Features

- **apps/frontend-manage:** show initial dialogue for edu-id login ([#3820](https://github.com/uzh-bf/klicker-uzh/issues/3820)) ([ff3ef79](https://github.com/uzh-bf/klicker-uzh/commit/ff3ef79dd82c4f3280ec6c9b87186de6046e41f1))

### Bug Fixes

- **apps/frontend-\*:** ensure that the implemented restrictions on number fields are used correctly ([#3827](https://github.com/uzh-bf/klicker-uzh/issues/3827)) ([9f425a7](https://github.com/uzh-bf/klicker-uzh/commit/9f425a704f26a2c6686ee87d108261779abe8e31))
- **apps/frontend-manage:** ensure that shortnames are unique on change ([#3826](https://github.com/uzh-bf/klicker-uzh/issues/3826)) ([2d47441](https://github.com/uzh-bf/klicker-uzh/commit/2d47441477630a3a7d95199acace9b66311ca85f))
- **apps/frontend-manage:** handle coming soon on group activity ([9396131](https://github.com/uzh-bf/klicker-uzh/commit/9396131f32f32f132ec50dd94e1706d9fa7ef1f1))
- **apps/frontend-pwa:** improve display of micro and learning element in anonymous view ([9d16fcf](https://github.com/uzh-bf/klicker-uzh/commit/9d16fcfefd3c4f85484cf292d6c1a99520917900))
- **apps/frontend-pwa:** pass active participation to group leaderboard ([20c25b6](https://github.com/uzh-bf/klicker-uzh/commit/20c25b6544be3dabafd7ffd589708bb2858ff237))
- **apps/func-migration-v3-import:** error is not a constructor ([7d09d2a](https://github.com/uzh-bf/klicker-uzh/commit/7d09d2a4132dc02160e8e4eeb77726c877ab28d8))
- **apps/func-migration-v3-import:** take userid from correct position because of export folder nesting ([5d65454](https://github.com/uzh-bf/klicker-uzh/commit/5d654543875bbc52b750058719420edee2961f7f))
- **apps/function-migration-v3-import:** reduce batch size to 10 and rework questions transaction ([68e3957](https://github.com/uzh-bf/klicker-uzh/commit/68e3957ec426bb544bcb1a834cdc3b9d95df994b))
- **ci:** add debian-openssl binary target to copy command for prisma build ([5a27610](https://github.com/uzh-bf/klicker-uzh/commit/5a276104f8ec91040124280bfd55c220c763e726))
- **ci:** add mv commands to import func build ([0f6a8b3](https://github.com/uzh-bf/klicker-uzh/commit/0f6a8b3732fec3e6745ec09363fb6940bfacf01c))
- **ci:** build before cp in import func build ([110d839](https://github.com/uzh-bf/klicker-uzh/commit/110d8393ac6a5cfb0cd3bb82bc977a1a4b9dc2e5))
- **ci:** copy so.node into dist ([7e83a3e](https://github.com/uzh-bf/klicker-uzh/commit/7e83a3e4891f96f97ab7f4e1b51075baab0443c6))
- **ci:** remove double prisma cp ([ab17687](https://github.com/uzh-bf/klicker-uzh/commit/ab176871058298507de4da19d912caacbcf3812d))
- **ci:** rm -f before cp to prisma directory in import function ([8b23679](https://github.com/uzh-bf/klicker-uzh/commit/8b23679ab9fb76caac5b9580f436c6aba1bd7b5b))
- **frontend-manage:** ensure that active participants are shown on course leaderboard ([#3832](https://github.com/uzh-bf/klicker-uzh/issues/3832)) ([7b4b664](https://github.com/uzh-bf/klicker-uzh/commit/7b4b664508445fdf7a98c518d3ecf0049e879c06))
- **frontend-manage:** ensure that empty explanations are saved as null ([#3831](https://github.com/uzh-bf/klicker-uzh/issues/3831)) ([dc98c0d](https://github.com/uzh-bf/klicker-uzh/commit/dc98c0d72217d2f717ad2df13d715fdc2e2fb73e))
- **packages/graphql:** active count could be NaN ([5f7a9a9](https://github.com/uzh-bf/klicker-uzh/commit/5f7a9a949b409bf8c817f890c36e4c0a04122aa7))
- **packages/graphql:** allow full access delegated users to change initial settings ([ecc046a](https://github.com/uzh-bf/klicker-uzh/commit/ecc046ad697eccc66a791b135c66356570cdfe44))
- **packages/graphql:** allow full access delegated users to change shortname to prevent issues with modal ([97cf62c](https://github.com/uzh-bf/klicker-uzh/commit/97cf62c1805af293c0554bb6f3304567685e79ad))

### Refactors

- **migration:** ensure transactions contain the least amount of logic, misc fixes ([#3824](https://github.com/uzh-bf/klicker-uzh/issues/3824)) ([5285c36](https://github.com/uzh-bf/klicker-uzh/commit/5285c36c3e5399c865658b714d399108cbe80fe9))

### Enhancements

- **apps/frontend-manage:** add open preview button on learning elements and microlearning ([8de292b](https://github.com/uzh-bf/klicker-uzh/commit/8de292bef8e24c991599a484c811d9937a73e59e))

### Documentation

- add initial v3 documentation and website contents ([#3813](https://github.com/uzh-bf/klicker-uzh/issues/3813)) ([66592e4](https://github.com/uzh-bf/klicker-uzh/commit/66592e4ade82231d0270a4479202b26b7703d298))
- fix broken links ([2aaa0b1](https://github.com/uzh-bf/klicker-uzh/commit/2aaa0b17600673357b37ecfedf34651ea279ccfd))
- improve wording on catalyst, fix marks in use cases ([c10f7e0](https://github.com/uzh-bf/klicker-uzh/commit/c10f7e068cfba7ebcb3c1b7bbf8451fd7822171f))

## [3.0.0-rc.26](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.25...v3.0.0-rc.26) (2023-08-28)

### Bug Fixes

- **ci:** copy .so.node to function dist ([015c6a5](https://github.com/uzh-bf/klicker-uzh/commit/015c6a544e576ec6edbaebcf3923350e64949591))

## [3.0.0-rc.25](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.24...v3.0.0-rc.25) (2023-08-28)

### Bug Fixes

- **ci:** copy schema.prisma to azure function for import ([ca7aed2](https://github.com/uzh-bf/klicker-uzh/commit/ca7aed2e044fb5a92b925c749d50e66168b13b18))

## [3.0.0-rc.24](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.23...v3.0.0-rc.24) (2023-08-28)

## [3.0.0-rc.23](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.22...v3.0.0-rc.23) (2023-08-28)

## [3.0.0-rc.22](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.21...v3.0.0-rc.22) (2023-08-28)

## [3.0.0-rc.21](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.20...v3.0.0-rc.21) (2023-08-28)

### Bug Fixes

- **ci:** filtering ([e564432](https://github.com/uzh-bf/klicker-uzh/commit/e564432ba9b0597e602ffb645d76100d795ed69b))

## [3.0.0-rc.20](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.19...v3.0.0-rc.20) (2023-08-27)

## [3.0.0-rc.19](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.18...v3.0.0-rc.19) (2023-08-27)

### Bug Fixes

- **deploy:** add missing LISTMONK_TEMPLATE_MIGRATION_REQUEST ([2950db2](https://github.com/uzh-bf/klicker-uzh/commit/2950db2d260ac19c8eb6282b2e6e85de75a77940))
- **deploy:** update listmonk environment variable naming ([a72edd4](https://github.com/uzh-bf/klicker-uzh/commit/a72edd40d9055eeef2c2420da60a3dfdb08a1f4d))

## [3.0.0-rc.18](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.17...v3.0.0-rc.18) (2023-08-27)

### Features

- image uploads and media library ([#3818](https://github.com/uzh-bf/klicker-uzh/issues/3818)) ([017cbe9](https://github.com/uzh-bf/klicker-uzh/commit/017cbe9656c761977510c7fdafd59aca7daeeb94))

### Bug Fixes

- **packages/prisma:** remove the unused password column on the User model (moved to UserLogin) ([250823e](https://github.com/uzh-bf/klicker-uzh/commit/250823e7f8635a7bb9e800d537624febf135fe09))

### Enhancements

- **migration:** add files migration to media library ([#3819](https://github.com/uzh-bf/klicker-uzh/issues/3819)) ([e0e0b1c](https://github.com/uzh-bf/klicker-uzh/commit/e0e0b1c0c8b265b9985abadd83c605c3b86d797a))

## [3.0.0-rc.17](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.16...v3.0.0-rc.17) (2023-08-26)

### Features

- restricted user accounts (catalyst) ([#3810](https://github.com/uzh-bf/klicker-uzh/issues/3810)) ([6f277e2](https://github.com/uzh-bf/klicker-uzh/commit/6f277e2dba029c69433e5745c5a770a3c037d2fb))

### Bug Fixes

- **apps/frontend-\*:** ensure that links keep the currently selected intl locale ([7f9b115](https://github.com/uzh-bf/klicker-uzh/commit/7f9b11543aa88ec2cec85924edf28bab6e58a7a5))
- types of i18n ([6e9dd90](https://github.com/uzh-bf/klicker-uzh/commit/6e9dd902aa6f514b343f43575f8a475d99fca32b))

### Documentation

- basic layout for use case overview and details page ([#3807](https://github.com/uzh-bf/klicker-uzh/issues/3807)) ([860e61c](https://github.com/uzh-bf/klicker-uzh/commit/860e61cc33b981ed77f9211b446c7638a003e052))

## [3.0.0-rc.16](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.15...v3.0.0-rc.16) (2023-08-26)

### Bug Fixes

- **packages/prisma:** add default - for name on user login ([2970699](https://github.com/uzh-bf/klicker-uzh/commit/2970699d91726a1757e7956caea2c0a517674a20))

## [3.0.0-rc.15](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.14...v3.0.0-rc.15) (2023-08-26)

### Features

- full migration procedure ([#3802](https://github.com/uzh-bf/klicker-uzh/issues/3802)) ([3ec2db7](https://github.com/uzh-bf/klicker-uzh/commit/3ec2db7d8fec48d0c8d1e2bf8c1bcf36dca642f2))
- introduce delegated logins and their management ([#3814](https://github.com/uzh-bf/klicker-uzh/issues/3814)) ([c0fb33b](https://github.com/uzh-bf/klicker-uzh/commit/c0fb33b753796d828e8c6ee8ca48226cc2c1c2db))

### Bug Fixes

- **ci:** update GH actions workflows for migration functions ([54c6ea1](https://github.com/uzh-bf/klicker-uzh/commit/54c6ea1f0e18c207d4d1c18dfad704b77b8024ec))

## [3.0.0-rc.14](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.13...v3.0.0-rc.14) (2023-08-25)

### Bug Fixes

- **apps/auth:** affiliations in token ([4b33a0c](https://github.com/uzh-bf/klicker-uzh/commit/4b33a0c8f37c0b17cd0b549414554723215009b8))

## [3.0.0-rc.13](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.12...v3.0.0-rc.13) (2023-08-25)

### Bug Fixes

- **apps/auth:** install sharp for image optimization in production ([39a996a](https://github.com/uzh-bf/klicker-uzh/commit/39a996a7662ccd70e9065476979e6cfe3e1fbd6b))
- **apps/auth:** update affiliation extraction logic ([deff7d7](https://github.com/uzh-bf/klicker-uzh/commit/deff7d72ac169e87c3ab17aaed288033853fa891))
- **apps/frontend-manage:** re-add cypress data tags to navbar items ([cbf1633](https://github.com/uzh-bf/klicker-uzh/commit/cbf1633cc1cbfa3a015a4cd8af14982c8f8d4876))
- **apps/frontend-manage:** use onClick insteaf of href to prevent a full page reload on navigation ([d3c7bc6](https://github.com/uzh-bf/klicker-uzh/commit/d3c7bc60509d6be3708fecfc7b418b8e2c2c9b7b))
- **packages/graphql:** ensure that language can be switched anonymously without error ([304143d](https://github.com/uzh-bf/klicker-uzh/commit/304143d2a300765efcef5e8a17d8d84d85cac7b0))
- **packages/i18n:** update invalid translation for answerFeedbacks ([8888eeb](https://github.com/uzh-bf/klicker-uzh/commit/8888eeb0b50964c4bbc89434e0a6468d6e015563))

## [3.0.0-rc.12](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.11...v3.0.0-rc.12) (2023-08-25)

### Enhancements

- **apps/frontend-\*:** modernize navbar and translate student docs ([#3812](https://github.com/uzh-bf/klicker-uzh/issues/3812)) ([75f05d0](https://github.com/uzh-bf/klicker-uzh/commit/75f05d001f834db28fa589fa1fa200345d8adbca))
- **apps/frontend-manage:** introduce partial checkbox state and fix layout issues on question pool ([#3811](https://github.com/uzh-bf/klicker-uzh/issues/3811)) ([d125e59](https://github.com/uzh-bf/klicker-uzh/commit/d125e5915aa9aa402f50ae004cf007a8af664211))

## [3.0.0-rc.11](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.10...v3.0.0-rc.11) (2023-08-24)

### Enhancements

- **apps/frontend-manage:** multi-select tag input with dynamic options ([#3809](https://github.com/uzh-bf/klicker-uzh/issues/3809)) ([1d7f69a](https://github.com/uzh-bf/klicker-uzh/commit/1d7f69a61a0ae9b1595ff3e05da2d1b65ef84dcf))

## [3.0.0-rc.10](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.9...v3.0.0-rc.10) (2023-08-24)

## [3.0.0-rc.9](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.8...v3.0.0-rc.9) (2023-08-24)

## [3.0.0-rc.8](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.7...v3.0.0-rc.8) (2023-08-24)

## [3.0.0-rc.7](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.6...v3.0.0-rc.7) (2023-08-24)

## [3.0.0-rc.6](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.5...v3.0.0-rc.6) (2023-08-24)

### Bug Fixes

- **apps/frontend-manage:** use activeParticipation prop to display top 10 on session evaluation page ([7ec9d6e](https://github.com/uzh-bf/klicker-uzh/commit/7ec9d6e2ca4dbfdd75e0662fef55598371800bb1))

## [3.0.0-rc.5](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.4...v3.0.0-rc.5) (2023-08-24)

### Bug Fixes

- **packages/i18n:** manage.evaluation.confusion stored as wrong key ([a989b00](https://github.com/uzh-bf/klicker-uzh/commit/a989b00a1d9362f3f99c826a8630a0d15321ae44))

## [3.0.0-rc.4](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.3...v3.0.0-rc.4) (2023-08-24)

### Bug Fixes

- isActive and activeCount ([50313ba](https://github.com/uzh-bf/klicker-uzh/commit/50313ba36c521a42bb5681e887dc1b3b31d4ec7c))

## [3.0.0-rc.3](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.2...v3.0.0-rc.3) (2023-08-23)

### Bug Fixes

- **apps/auth:** use COOKIE_DOMAIN for allowed callback URL checks ([98af5f2](https://github.com/uzh-bf/klicker-uzh/commit/98af5f260db0338a41b5b26df1290db298ae0f09))

### Enhancements

- **deploy:** add configurations for auth application and eduid ([0ee83d5](https://github.com/uzh-bf/klicker-uzh/commit/0ee83d545f7a00d9108214d9adf94ce990d44894))

## [3.0.0-rc.2](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.1...v3.0.0-rc.2) (2023-08-23)

### Bug Fixes

- use https:// for production urls in manage app ([8efb1f8](https://github.com/uzh-bf/klicker-uzh/commit/8efb1f885cab3fee8e05ddb6d403b7f575cc4cd2))

## [3.0.0-rc.1](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-rc.0...v3.0.0-rc.1) (2023-08-23)

### Bug Fixes

- use https:// for production urls in auth app ([36a4ee4](https://github.com/uzh-bf/klicker-uzh/commit/36a4ee4c03cef2571c1eff2fde40c4786c9a6e14))

## [3.0.0-rc.0](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-beta.4...v3.0.0-rc.0) (2023-08-23)

### Features

- add archive and tag ordering for questionpool ([#3756](https://github.com/uzh-bf/klicker-uzh/issues/3756)) ([2f93cce](https://github.com/uzh-bf/klicker-uzh/commit/2f93cce1a59fcaaac232a80b22308e3ea35af74a))
- **apps/frontend-manage:** add batch operations for live session creation ([#3805](https://github.com/uzh-bf/klicker-uzh/issues/3805)) ([bd93f86](https://github.com/uzh-bf/klicker-uzh/commit/bd93f86160495375cb7b64af9930e4826f9349f5))
- **apps/frontend-manage:** add multi-language support for frontend-manage ([#3794](https://github.com/uzh-bf/klicker-uzh/issues/3794)) ([25d76ba](https://github.com/uzh-bf/klicker-uzh/commit/25d76ba4a821059fc65073891d19a106f37ab7cb))
- authentication with next-auth and Switch EduID, migration to pnpm with improved monorepo workspace ([#3790](https://github.com/uzh-bf/klicker-uzh/issues/3790)) ([acc39a4](https://github.com/uzh-bf/klicker-uzh/commit/acc39a455cdb4d412dd529bc338933b90259dd5f))
- foundations for migration from v2 to v3 ([#3680](https://github.com/uzh-bf/klicker-uzh/issues/3680)) ([8dd21f3](https://github.com/uzh-bf/klicker-uzh/commit/8dd21f35e7aa5a59d28d74fbf2ae03016bfedf45))

### Bug Fixes

- **apps/frontend-\*:** issues with build due to formik ([712155a](https://github.com/uzh-bf/klicker-uzh/commit/712155a57bec36ea5fa00327d736998a87f8ee11))
- **apps/frontend-\*:** use correct import of shared-components for pwa and control frontends ([2513fd1](https://github.com/uzh-bf/klicker-uzh/commit/2513fd137d015ffb4971aab03b96a9c3cbc1bd3e))
- change ordering of privacy and profile form on create account page ([5a69404](https://github.com/uzh-bf/klicker-uzh/commit/5a69404bdb06080733ae2705e45c2e3433a044f2))
- **ci:** build only the specific scope for backend-response\* ([242dc61](https://github.com/uzh-bf/klicker-uzh/commit/242dc617ef2154b1365406b0b6b0df2bf22eb646))
- **ci:** ignore scripts when pruning in functions actions ([c280d32](https://github.com/uzh-bf/klicker-uzh/commit/c280d32f9473ba1cdf698fc7b3a34f8198a3b586))
- **ci:** prune on the top-level in function actions ([87a484c](https://github.com/uzh-bf/klicker-uzh/commit/87a484ce77ed603821b3ea1138118b0957cf0e42))
- **ci:** reverse pnpm build and directory change for function app builds ([9ddc40d](https://github.com/uzh-bf/klicker-uzh/commit/9ddc40dc887d905d1b25c0091877a9fccd8242a0))
- **ci:** update install commands for pnpm ([2edc2fd](https://github.com/uzh-bf/klicker-uzh/commit/2edc2fdf1e58e1f6670c70a3b3662cf6736008ee))
- **ci:** use pnpm instead of pn alias ([7827fe6](https://github.com/uzh-bf/klicker-uzh/commit/7827fe60dac1daf340f1b34293eff58df7047602))
- **docs:** disable dark mode toggle ([46bb249](https://github.com/uzh-bf/klicker-uzh/commit/46bb2499b47f50491cfa90f415c7ee71a1aecb86))
- **packages/lti:** add cross-env to enable build on windows ([e594f67](https://github.com/uzh-bf/klicker-uzh/commit/e594f67b58226189743591c764d5645dd5a96ecb))
- port 8081 and pfctl ([426e5d2](https://github.com/uzh-bf/klicker-uzh/commit/426e5d2aa3e0012e7bd57f0a9184821c806bfeac))
- simplify .gitattributes ([9f18215](https://github.com/uzh-bf/klicker-uzh/commit/9f18215540ea6ff3240f176d713d0b3e7d21a9a0))
- **test:** reload after cookie reset on login page ([#3806](https://github.com/uzh-bf/klicker-uzh/issues/3806)) ([efdd802](https://github.com/uzh-bf/klicker-uzh/commit/efdd8021154fd58a8d3ac70149cc84e047514c68))

### Other

- **apps/frontend-manage:** add tests for question duplication and deletion ([#3776](https://github.com/uzh-bf/klicker-uzh/issues/3776)) ([2f06c4f](https://github.com/uzh-bf/klicker-uzh/commit/2f06c4f1821caa789f5462465653bd2090e455cf))

### Dependencies

- add cross-env everyhwere ([f88bc24](https://github.com/uzh-bf/klicker-uzh/commit/f88bc24d490a7cae1629a6a88e908bb974b1fa9e))

### Enhancements

- **apps/frontend-manage:** add tooltip symbols to workflow items on session creation wizards ([#3793](https://github.com/uzh-bf/klicker-uzh/issues/3793)) ([3647e53](https://github.com/uzh-bf/klicker-uzh/commit/3647e53acc63427e0dd0b91c6c5ea40d4bbc6086))
- **frontend-\*:** add loader and replace written loading states ([#3799](https://github.com/uzh-bf/klicker-uzh/issues/3799)) ([ba04f12](https://github.com/uzh-bf/klicker-uzh/commit/ba04f123bde82abb1de0bac3fe29f5aaa4b20a36))
- logout using auth endpoint ([d53e683](https://github.com/uzh-bf/klicker-uzh/commit/d53e6835aa12e1791e522b386e695b712bc7eb4c))
- migrate azure functions to v4 ([#3653](https://github.com/uzh-bf/klicker-uzh/issues/3653)) ([0583be3](https://github.com/uzh-bf/klicker-uzh/commit/0583be316426466c89d9a513a9a4e41ffcfe1924))
- new privacy policy and terms of service, updates in application for conformity ([#3803](https://github.com/uzh-bf/klicker-uzh/issues/3803)) ([b9f2051](https://github.com/uzh-bf/klicker-uzh/commit/b9f205118a873d87e58670eba0e1f8a96f416be1))
- setup \*.klicker.local routing with traefik ([#3791](https://github.com/uzh-bf/klicker-uzh/issues/3791)) ([c6c15c6](https://github.com/uzh-bf/klicker-uzh/commit/c6c15c61fc0d2bb94c4f8471c534e940215b3d69))
- welcome page and optional participation ([#3797](https://github.com/uzh-bf/klicker-uzh/issues/3797)) ([9d61f0c](https://github.com/uzh-bf/klicker-uzh/commit/9d61f0c9b906b6230e6d3a76f8266f8f43ab99c7))

### Build and CI

- add Azure Static Web Apps workflow file ([3c97e1f](https://github.com/uzh-bf/klicker-uzh/commit/3c97e1f1d8c5fe548bbcccc4b1c70e8c66c50a11))
- add Azure Static Web Apps workflow file ([aecff51](https://github.com/uzh-bf/klicker-uzh/commit/aecff51f882ced2c6c7e1b857de5124396ea7705))
- run code-review-gpt on v3 ([6bf2746](https://github.com/uzh-bf/klicker-uzh/commit/6bf27460000fdf0de4f7e673d4ca19a522904761))
- setup code-review-gpt ([570f707](https://github.com/uzh-bf/klicker-uzh/commit/570f707e4cf233d804ec063a94b22f96963ce5df))
- use gpt-3.5-turbo ([add9865](https://github.com/uzh-bf/klicker-uzh/commit/add98653488d984d07323c74adc1b0698e587dc0))

## [3.0.0-beta.4](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-beta.3...v3.0.0-beta.4) (2023-07-18)

### Bug Fixes

- **apps/frontend-\*:** use relative paths to import shared components in globals.css ([f8e6d50](https://github.com/uzh-bf/klicker-uzh/commit/f8e6d5078a504f03418a2b65a571b33bbd43e698))

## [3.0.0-beta.3](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-beta.2...v3.0.0-beta.3) (2023-07-18)

## [3.0.0-beta.2](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-beta.1...v3.0.0-beta.2) (2023-07-18)

### Other

- **apps/frontend-manage:** improve styling of session components on session list with new collapsible ([#3667](https://github.com/uzh-bf/klicker-uzh/issues/3667)) ([3b8ff7d](https://github.com/uzh-bf/klicker-uzh/commit/3b8ff7d45359e8666ce7e010fc50ca2f528718f5))

### Enhancements

- **apps/frontend-manage:** introduce multistep wizard for session management, improve responsiveness of overall question pool layout ([#3765](https://github.com/uzh-bf/klicker-uzh/issues/3765)) ([cd19c7f](https://github.com/uzh-bf/klicker-uzh/commit/cd19c7f51749de64d15c643ec1b5a5a1d806ad89))
- **docs:** upgrade docusaurus and packages, prepare versioning for v2/v3, update release announcement ([#3766](https://github.com/uzh-bf/klicker-uzh/issues/3766)) ([5f29b7f](https://github.com/uzh-bf/klicker-uzh/commit/5f29b7f50b3ebb2fa6aabf2e25316f9cfee40bb5))

## [3.0.0-beta.1](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-beta.0...v3.0.0-beta.1) (2023-07-12)

### Dependencies

- add prettier-plugin-tailwindcss to pwa and control apps ([92b7ee1](https://github.com/uzh-bf/klicker-uzh/commit/92b7ee19a88d47937f6d7fb66f7070e58376cd07))

## [3.0.0-beta.0](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.84...v3.0.0-beta.0) (2023-07-12)

### Bug Fixes

- **deploy:** add the cron token to the backend configmap ([69ce40a](https://github.com/uzh-bf/klicker-uzh/commit/69ce40ae4ab37c1983d94de50e8234331ec19afa))
- **deploy:** ensure name of push cronjob is shorter than 52 char ([f70a0aa](https://github.com/uzh-bf/klicker-uzh/commit/f70a0aaab51060295d88897463c7f9abda4f24b7))
- **deploy:** update supportEmail ([2f0db5d](https://github.com/uzh-bf/klicker-uzh/commit/2f0db5d3be2d2216f9e645083351c9d4542d092d))

### Refactors

- migrate all apps to new design-system theme approach ([#3757](https://github.com/uzh-bf/klicker-uzh/issues/3757)) ([3cbeb50](https://github.com/uzh-bf/klicker-uzh/commit/3cbeb50eae87f6d0f7a01615cb6bac8b21d19806))

## [3.0.0-alpha.84](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.83...v3.0.0-alpha.84) (2023-06-30)

## [3.0.0-alpha.83](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.82...v3.0.0-alpha.83) (2023-06-30)

### Features

- **apps/frontend-control:** internationalization for frontend-control ([#3652](https://github.com/uzh-bf/klicker-uzh/issues/3652)) ([8635750](https://github.com/uzh-bf/klicker-uzh/commit/86357504fb03a61911289776f7cdf252a242e47c))
- **apps/frontend-manage:** add possibility to duplicate questions ([#3705](https://github.com/uzh-bf/klicker-uzh/issues/3705)) ([7002eca](https://github.com/uzh-bf/klicker-uzh/commit/7002eca48e22af5d636f5854f6c87dea3284b6de))

### Bug Fixes

- **apps/frontend-pwa:** hide evaluation box for text blocks on question stacks ([#3585](https://github.com/uzh-bf/klicker-uzh/issues/3585)) ([ac93c1b](https://github.com/uzh-bf/klicker-uzh/commit/ac93c1b2b6c04a153df8c1cd8e853958083bdfe6))
- ensure that only integer point amounts are collectable ([#3555](https://github.com/uzh-bf/klicker-uzh/issues/3555)) ([b9be295](https://github.com/uzh-bf/klicker-uzh/commit/b9be2951aa6f8121fae4cc361b5a3c94959f3a99))
- update the version of azure core tools ([68cef2f](https://github.com/uzh-bf/klicker-uzh/commit/68cef2fb06cca9ddbb9ea8e380b40d113e95bbc1))

### Other

- **apps/frontend-\*:** fix hover styles on mobile ([#3587](https://github.com/uzh-bf/klicker-uzh/issues/3587)) ([0f055e1](https://github.com/uzh-bf/klicker-uzh/commit/0f055e1c9c046a4885c4373354dc170d1dfe1721))

### Enhancements

- add course creation form and backend mutation ([#3679](https://github.com/uzh-bf/klicker-uzh/issues/3679)) ([e1097cf](https://github.com/uzh-bf/klicker-uzh/commit/e1097cf9f3756d5fe65d098656b9bec43aa5adf6))
- **apps/frontend-\*:** unify login page layouts ([#3625](https://github.com/uzh-bf/klicker-uzh/issues/3625)) ([37b98bb](https://github.com/uzh-bf/klicker-uzh/commit/37b98bb045e509d17a304d9d29ca498e820a2ed1))
- **apps/frontend-manage:** rework layout and fix question pool scrolling issues ([#3613](https://github.com/uzh-bf/klicker-uzh/issues/3613)) ([36f4382](https://github.com/uzh-bf/klicker-uzh/commit/36f438261a2e5ea0cc077776793373a6e653f5e4))
- **apps/frontend-pwa:** add notification for users that are not logged in on pwa elements ([#3607](https://github.com/uzh-bf/klicker-uzh/issues/3607)) ([e3077a6](https://github.com/uzh-bf/klicker-uzh/commit/e3077a648f05bee0eb6ebe79575a4ea33f25a253))
- automate push notifications and implement unsubscribe functionality ([#3574](https://github.com/uzh-bf/klicker-uzh/issues/3574)) ([b6deca5](https://github.com/uzh-bf/klicker-uzh/commit/b6deca507ccef513a966c94890339f5259a85f4a))
- **cypress:** add mobile-specific test cases and basic test coverage setup for backend ([#3586](https://github.com/uzh-bf/klicker-uzh/issues/3586)) ([fec6091](https://github.com/uzh-bf/klicker-uzh/commit/fec6091dbb198002257650cf59758f8a53d1f7b1))
- ensure that only logged in participants can flag questions ([#3588](https://github.com/uzh-bf/klicker-uzh/issues/3588)) ([a5f3299](https://github.com/uzh-bf/klicker-uzh/commit/a5f3299c693f0415c37fb3d6226d6e2ce889d37c))
- **frontend-manage:** convert frontend-manage to PWA ([#3614](https://github.com/uzh-bf/klicker-uzh/issues/3614)) ([344fbf2](https://github.com/uzh-bf/klicker-uzh/commit/344fbf21ffd392db0aa64642075b43992583ff03))
- implement learning element editing ([#3623](https://github.com/uzh-bf/klicker-uzh/issues/3623)) ([36cd625](https://github.com/uzh-bf/klicker-uzh/commit/36cd625f8aa8ccc9c59a3d3d54d49b3345e71a80))
- **packages/prisma:** implement parametrized approach for level derivation from xp ([#3558](https://github.com/uzh-bf/klicker-uzh/issues/3558)) ([5059ec6](https://github.com/uzh-bf/klicker-uzh/commit/5059ec61783d52dd2bdecb5f8cb82a74bf9aa474))
- **test:** add test for frontend-control application ([#3651](https://github.com/uzh-bf/klicker-uzh/issues/3651)) ([4a7c289](https://github.com/uzh-bf/klicker-uzh/commit/4a7c2892fd1bfdcd982d2d194b11fcd5d33d3ea0))

## [3.0.0-alpha.82](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.81...v3.0.0-alpha.82) (2023-04-24)

### Bug Fixes

- **apps/frontend-pwa:** ensure that home button works on learning element stacks ([#3566](https://github.com/uzh-bf/klicker-uzh/issues/3566)) ([c4f0365](https://github.com/uzh-bf/klicker-uzh/commit/c4f0365743db6e0702c3a31fa737db10849d0b36))

## [3.0.0-alpha.81](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.80...v3.0.0-alpha.81) (2023-04-21)

### Bug Fixes

- ensure that running sessions query works for lecturer and student frontends ([#3546](https://github.com/uzh-bf/klicker-uzh/issues/3546)) ([80ae835](https://github.com/uzh-bf/klicker-uzh/commit/80ae8354350777cb67b3953ff2255df6c8c58473))

### Other

- **apps/frontend-pwa:** add layout wrapper around join page ([#3557](https://github.com/uzh-bf/klicker-uzh/issues/3557)) ([2b7c966](https://github.com/uzh-bf/klicker-uzh/commit/2b7c9664135c8e830d365c12ed5116501a561b00))
- **apps/frontend-pwa:** add offset to progress bar to subtract xp of previous level visually ([#3497](https://github.com/uzh-bf/klicker-uzh/issues/3497)) ([94e5d24](https://github.com/uzh-bf/klicker-uzh/commit/94e5d24b2b332d4ac350f777ce5d088d7d173e5b))

### Enhancements

- display bookmarks on student view ([#3466](https://github.com/uzh-bf/klicker-uzh/issues/3466)) ([49c8f96](https://github.com/uzh-bf/klicker-uzh/commit/49c8f9685a859819cf4917287e3a1d81a80cf6cb))

## [3.0.0-alpha.80](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.79...v3.0.0-alpha.80) (2023-03-30)

### Enhancements

- **apps/frontend-pwa:** allow markdown in clues ([867bd3c](https://github.com/uzh-bf/klicker-uzh/commit/867bd3cb5234cd01f20da27cd7fc2789cbd09155))

## [3.0.0-alpha.79](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.78...v3.0.0-alpha.79) (2023-03-30)

### Bug Fixes

- **apps/frontend-manage:** ensure that sorting of tables works as to be expected ([#3489](https://github.com/uzh-bf/klicker-uzh/issues/3489)) ([7bfcb5a](https://github.com/uzh-bf/klicker-uzh/commit/7bfcb5a8fce2b139298cbab78da326d89bb9bcc2))
- **apps/frontend-pwa:** display accuracy info if options.accuracy is a number ([fe52399](https://github.com/uzh-bf/klicker-uzh/commit/fe52399d2d6c0d0862785b188844b8dbc506c934))
- **packages/shared-components:** update translations of accuracy string ([cc8da7d](https://github.com/uzh-bf/klicker-uzh/commit/cc8da7d3a6987ab6e1b4515c4ec9ed28f0bd7f87))

### Enhancements

- **ci:** update pipelines with turbo and add pipeline and workflow for type checks ([25a023f](https://github.com/uzh-bf/klicker-uzh/commit/25a023f003d90873091583d00109bd9ed958578c))

## [3.0.0-alpha.78](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.77...v3.0.0-alpha.78) (2023-03-24)

### Bug Fixes

- **apps/frontend-pwa:** only display points if they have been set ([ee88704](https://github.com/uzh-bf/klicker-uzh/commit/ee8870402654eb08efa9f9b7a4b692bfba50fec1))
- **packages/graphql:** use participants groups instead of course groups ([44259dd](https://github.com/uzh-bf/klicker-uzh/commit/44259dd4135407cf838500dcd5d683d35ed773e4))

## [3.0.0-alpha.77](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.76...v3.0.0-alpha.77) (2023-03-24)

### Enhancements

- **apps/frontend-manage:** allow users to reset table sorting ([#3485](https://github.com/uzh-bf/klicker-uzh/issues/3485)) ([56ebd4b](https://github.com/uzh-bf/klicker-uzh/commit/56ebd4baf4db8c391eafe7b2bdad6e0354cad8ea))
- implement group deadline and activity results display ([#3488](https://github.com/uzh-bf/klicker-uzh/issues/3488)) ([2c700ed](https://github.com/uzh-bf/klicker-uzh/commit/2c700ed6032c84a6bdc61c2728ccc17f85d7b4f7))

## [3.0.0-alpha.76](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.75...v3.0.0-alpha.76) (2023-03-23)

### Bug Fixes

- **packages/prisma:** fix invalid include on learning element creation ([c0cc4a1](https://github.com/uzh-bf/klicker-uzh/commit/c0cc4a1240a292e2642eec5245fcd70bd81f1787))

## [3.0.0-alpha.75](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.74...v3.0.0-alpha.75) (2023-03-23)

### Bug Fixes

- **cypress:** fix failing CI tests ([#3486](https://github.com/uzh-bf/klicker-uzh/issues/3486)) ([75a1457](https://github.com/uzh-bf/klicker-uzh/commit/75a145791d795c2c57764498bd1970ad2da60cba))

## [3.0.0-alpha.74](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.73...v3.0.0-alpha.74) (2023-03-21)

### Enhancements

- **apps/frontend-manage:** dispay explanation and feedback in preview ([9fdeb11](https://github.com/uzh-bf/klicker-uzh/commit/9fdeb11d993a5f3db9ff04a197c68f70e8ff2ce0))

## [3.0.0-alpha.73](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.72...v3.0.0-alpha.73) (2023-03-18)

### Bug Fixes

- **apps/frontend-pwa:** rename eating bubble image ([1bbdadf](https://github.com/uzh-bf/klicker-uzh/commit/1bbdadf1ba81938770b12277e614517ff15b6b2e))

## [3.0.0-alpha.72](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.71...v3.0.0-alpha.72) (2023-03-18)

## [3.0.0-alpha.71](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.70...v3.0.0-alpha.71) (2023-03-18)

### Bug Fixes

- **packages/prisma:** mark src/util.ts as ESM to allow usage in seed ([6a45d86](https://github.com/uzh-bf/klicker-uzh/commit/6a45d86e22c3b3923ab86d5d04eeb655046106cc))
- **packages/shared-components:** fix type issues ([e4e3ab1](https://github.com/uzh-bf/klicker-uzh/commit/e4e3ab1dd133dfdb9a945b143a061cf663da87a2))

### Dependencies

- fix turbo DAG by making grading and prisma direct dependencies of the graphql package ([9707a06](https://github.com/uzh-bf/klicker-uzh/commit/9707a0607eaa73ae873538f8b373ec2ead852421))

### Other

- add GH workflows for cypress execution, lint, and format check ([#3465](https://github.com/uzh-bf/klicker-uzh/issues/3465)) ([e3f641f](https://github.com/uzh-bf/klicker-uzh/commit/e3f641f658df5d5caf7bced1eefacbd77ff8655c))

### Enhancements

- **apps/frontend-pwa:** integrate new visualizations ([#3444](https://github.com/uzh-bf/klicker-uzh/issues/3444)) ([cd32743](https://github.com/uzh-bf/klicker-uzh/commit/cd327435092f69a47f6b5de869d980b040fba7e5))
- **cypress:** refactor and extend current cypress test suite ([#3447](https://github.com/uzh-bf/klicker-uzh/issues/3447)) ([8df4376](https://github.com/uzh-bf/klicker-uzh/commit/8df43767a16ff2ac39883c91a5743a123960297e))
- enable simplified learning element creation ([#3467](https://github.com/uzh-bf/klicker-uzh/issues/3467)) ([6687145](https://github.com/uzh-bf/klicker-uzh/commit/6687145523f1a6db52566ac0784064bb16b8ad64))
- fetch and display available group activities dynamically ([035aec1](https://github.com/uzh-bf/klicker-uzh/commit/035aec140ea29e2f3e921dc445e405f950cfea2e))
- implement derived levels and display collected XP after learning element completion ([#3445](https://github.com/uzh-bf/klicker-uzh/issues/3445)) ([1ab4de6](https://github.com/uzh-bf/klicker-uzh/commit/1ab4de6882800368baac2ba6b7f0a03e1c396583))
- **packages/graphql:** add date restrictions on group activities ([8c8e51c](https://github.com/uzh-bf/klicker-uzh/commit/8c8e51c08b5588e4e2b150e6541a34ff892e6dd8))
- **packages/graphql:** ensure that authentication is implemented correctly ([#3434](https://github.com/uzh-bf/klicker-uzh/issues/3434)) ([442958d](https://github.com/uzh-bf/klicker-uzh/commit/442958d95cca14838afbdbcd3de25d25d740c3ee))
- **packages/prisma:** add status to group activity ([70061a5](https://github.com/uzh-bf/klicker-uzh/commit/70061a5c25f506e8accf046fc71cb729a65729c2))

## [3.0.0-alpha.70](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.69...v3.0.0-alpha.70) (2023-03-10)

### Features

- question stacks on learning elements ([#3431](https://github.com/uzh-bf/klicker-uzh/issues/3431)) ([b4e219b](https://github.com/uzh-bf/klicker-uzh/commit/b4e219bfd9c21175b858c67a840eb9305176b0d3))

### Bug Fixes

- **apps/frontend-pwa:** do not display level on avatar for missing participant ([#3443](https://github.com/uzh-bf/klicker-uzh/issues/3443)) ([afaea01](https://github.com/uzh-bf/klicker-uzh/commit/afaea013e775c61fef4c00a6fd9794524554e981))
- **packages/prisma:** ensure tags are deleted on user deletion ([33e72d1](https://github.com/uzh-bf/klicker-uzh/commit/33e72d15282ebc9805908eb2bf9ba6cb172f56ee))
- update validation logic for numerical questions ([#3432](https://github.com/uzh-bf/klicker-uzh/issues/3432)) ([66a477b](https://github.com/uzh-bf/klicker-uzh/commit/66a477b9c2a5f25d6fad54ba4a432a89f4d55bd8))

### Other

- **apps/frontend-pwa:** ensure that header text in pwa layout is only small on mobile ([#3433](https://github.com/uzh-bf/klicker-uzh/issues/3433)) ([4601afe](https://github.com/uzh-bf/klicker-uzh/commit/4601afe817025083a4247e737911d3856f8f5157))

### Enhancements

- add possibility to delete live sessions ([#3430](https://github.com/uzh-bf/klicker-uzh/issues/3430)) ([efffb76](https://github.com/uzh-bf/klicker-uzh/commit/efffb7626fd5dc008e66f7984e523d4b9b2e476c))
- migrate learning elements to new stack-based approach ([#3446](https://github.com/uzh-bf/klicker-uzh/issues/3446)) ([9d0a7a1](https://github.com/uzh-bf/klicker-uzh/commit/9d0a7a170b83e68499c2edde992146cde565e459))

## [3.0.0-alpha.69](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.68...v3.0.0-alpha.69) (2023-03-03)

### Bug Fixes

- **apps/frontend-manage:** base ui solely on draft logic and not on dates ([#3429](https://github.com/uzh-bf/klicker-uzh/issues/3429)) ([fd4a574](https://github.com/uzh-bf/klicker-uzh/commit/fd4a574375fcf2b79e14dbf91a3ab6b8e28feedf))
- **apps/frontend-manage:** fix micro session times to local time ([#3428](https://github.com/uzh-bf/klicker-uzh/issues/3428)) ([bfd3667](https://github.com/uzh-bf/klicker-uzh/commit/bfd3667d93be6a38586ab48857cdceccdf2bffbd))
- **packages/graphql:** connectOrCreate in deactivate question block ([e6b8ad7](https://github.com/uzh-bf/klicker-uzh/commit/e6b8ad7e3e701d4a1b0a17cba5fa6286cb1b3bf6))
- **packages/graphql:** fix bug in editing questions with zero index ([#3427](https://github.com/uzh-bf/klicker-uzh/issues/3427)) ([1e1f496](https://github.com/uzh-bf/klicker-uzh/commit/1e1f49664bc9eac3948a2efda3a394fb2585e621))

### Enhancements

- **apps/frontend-pwa:** show achievements on student views and augment seeding function ([#3416](https://github.com/uzh-bf/klicker-uzh/issues/3416)) ([2640fbd](https://github.com/uzh-bf/klicker-uzh/commit/2640fbd11b18e6712d30d695916047948f7ecc4a))

## [3.0.0-alpha.68](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.67...v3.0.0-alpha.68) (2023-03-02)

### Bug Fixes

- **packages/graphql:** undo ID changes in question manipulation ([386deb0](https://github.com/uzh-bf/klicker-uzh/commit/386deb0ce5f2f8fc097d665a7205d4487a4c5c27))

## [3.0.0-alpha.67](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.66...v3.0.0-alpha.67) (2023-03-01)

### Features

- learning elements and micro sessions draft management and various improvements ([#3417](https://github.com/uzh-bf/klicker-uzh/issues/3417)) ([7c7fd1e](https://github.com/uzh-bf/klicker-uzh/commit/7c7fd1e815e6de6d176700614e6650a7d2ae0023))

### Enhancements

- **apps/frontend-manage:** add points multiplier to question forms ([#3425](https://github.com/uzh-bf/klicker-uzh/issues/3425)) ([79deb60](https://github.com/uzh-bf/klicker-uzh/commit/79deb6029f77c618f4383a092382ecd1733a30b7))
- **apps/frontend-pwa:** visualization level in header ([#3399](https://github.com/uzh-bf/klicker-uzh/issues/3399)) ([d9a8214](https://github.com/uzh-bf/klicker-uzh/commit/d9a8214885ee08bd752eec9adf5cbe68fb11101b))
- award xp during live sessions ([#3403](https://github.com/uzh-bf/klicker-uzh/issues/3403)) ([a2880ed](https://github.com/uzh-bf/klicker-uzh/commit/a2880ed283832e886ef39206cc85c6fa452fc27b))

## [3.0.0-alpha.66](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.65...v3.0.0-alpha.66) (2023-03-01)

### Bug Fixes

- **packages/shared-components:** ensure that options do not appear selected on mobile devices ([#3419](https://github.com/uzh-bf/klicker-uzh/issues/3419)) ([8ea7910](https://github.com/uzh-bf/klicker-uzh/commit/8ea7910ac86c8e8f2adfe3ebc87881d03c6e39aa))

## [3.0.0-alpha.65](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.64...v3.0.0-alpha.65) (2023-03-01)

### Bug Fixes

- **apps/frontend-manage:** fix pre-filling fields when editing micro sessions ([#3418](https://github.com/uzh-bf/klicker-uzh/issues/3418)) ([f7aad42](https://github.com/uzh-bf/klicker-uzh/commit/f7aad4223a43d2c4210f489f9c0fdb10df58ff3e))

### Refactors

- flex-based layout for PWA ([0be2fff](https://github.com/uzh-bf/klicker-uzh/commit/0be2fffd5f55774c093de23e3bf5c0542ee8279c))

## [3.0.0-alpha.64](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.63...v3.0.0-alpha.64) (2023-02-27)

### Bug Fixes

- **packages/graphql:** create a participation if none exists for a past klicker participant in a new course ([fce0be4](https://github.com/uzh-bf/klicker-uzh/commit/fce0be4a230a0723531d674a6df0a89337c9a9d9))

### Refactors

- replace number fields through new design-system implementation ([#3406](https://github.com/uzh-bf/klicker-uzh/issues/3406)) ([a9244a0](https://github.com/uzh-bf/klicker-uzh/commit/a9244a0d66ae3d6a0a068f7a655f99292bc0d47e))

## [3.0.0-alpha.63](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.62...v3.0.0-alpha.63) (2023-02-24)

### Enhancements

- **apps/frontend-pwa:** improvements for profile view and learning elements ([#3404](https://github.com/uzh-bf/klicker-uzh/issues/3404)) ([1814ca5](https://github.com/uzh-bf/klicker-uzh/commit/1814ca55488bdc0a6d60ec30bdb5b3e9f8a2ece9))

## [3.0.0-alpha.62](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.61...v3.0.0-alpha.62) (2023-02-24)

### Bug Fixes

- **packages/graphql:** float instead of int for confusion summary ([475f703](https://github.com/uzh-bf/klicker-uzh/commit/475f7031f69eea14316b28952d502ea0f93ff113))

## [3.0.0-alpha.61](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.60...v3.0.0-alpha.61) (2023-02-24)

### Features

- **frontend-pwa:** extend profile with level data and display profiles of other participants ([#3396](https://github.com/uzh-bf/klicker-uzh/issues/3396)) ([22b6f48](https://github.com/uzh-bf/klicker-uzh/commit/22b6f48433eb1510819f275a0c17ffa5c1678e9a))

### Bug Fixes

- **packages/graphql:** fix issue in xp awarding ([#3402](https://github.com/uzh-bf/klicker-uzh/issues/3402)) ([798f95a](https://github.com/uzh-bf/klicker-uzh/commit/798f95a52aa017e6f2d521e44c2ad0ef1022903b))

### Enhancements

- add DRAFT and PUBLISHED for async elements, add course.isGamificationEnabled, add button for markdown links, improve layout and location of flag interaction, fix matomo integration ([#3400](https://github.com/uzh-bf/klicker-uzh/issues/3400)) ([5c573d8](https://github.com/uzh-bf/klicker-uzh/commit/5c573d8d2ab8fa3aa00ddcec3cd555c8166b0180))
- **apps/frontend-pwa:** create smaller language switcher ([#3398](https://github.com/uzh-bf/klicker-uzh/issues/3398)) ([e74eb22](https://github.com/uzh-bf/klicker-uzh/commit/e74eb227d2bb463e229461506042ff77656eb84e))
- **packages/graphql:** implement backend logic for participants to get xp from questions ([#3401](https://github.com/uzh-bf/klicker-uzh/issues/3401)) ([9f45500](https://github.com/uzh-bf/klicker-uzh/commit/9f45500593c83c08788dabfa940266289a56205b))

## [3.0.0-alpha.60](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.59...v3.0.0-alpha.60) (2023-02-22)

### Bug Fixes

- **apps/frontend-pwa:** consistency in margin on docs pages ([f70bba9](https://github.com/uzh-bf/klicker-uzh/commit/f70bba9a6467b16437884a53f4246260996e668c))
- **packages/graphql:** ensure that feedback and correct are nullable on question feedbacks ([f874dd0](https://github.com/uzh-bf/klicker-uzh/commit/f874dd0baa1025d60d7a81c237378fa049c87027))

## [3.0.0-alpha.59](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.58...v3.0.0-alpha.59) (2023-02-22)

### Features

- **apps/frontend-\*:** add internationalization to student frontend ([#3395](https://github.com/uzh-bf/klicker-uzh/issues/3395)) ([d1140fb](https://github.com/uzh-bf/klicker-uzh/commit/d1140fb96fc16138c12adc904d0f90a4a9905911))

### Bug Fixes

- **packages/prisma:** handle free text questions in import ([454afb2](https://github.com/uzh-bf/klicker-uzh/commit/454afb2ef34ee8c8aabdcb0c7e9018dd0f3c76e2))

### Refactors

- **apps/frontend-\*:** replace date changer with design-system component ([#3364](https://github.com/uzh-bf/klicker-uzh/issues/3364)) ([0195139](https://github.com/uzh-bf/klicker-uzh/commit/01951398d0f305710cbb628a1444fcd1bc57181d))

### Enhancements

- **apps/frontend-manage:** add proper custom 404 error page ([#3366](https://github.com/uzh-bf/klicker-uzh/issues/3366)) ([188ae21](https://github.com/uzh-bf/klicker-uzh/commit/188ae2160bec5cc21125eca38f276ab4fd9c72b1))

### Documentation

- **apps/frontend-pwa:** rework structure and contents of student docs ([#3397](https://github.com/uzh-bf/klicker-uzh/issues/3397)) ([e71e24e](https://github.com/uzh-bf/klicker-uzh/commit/e71e24e470f0f7ae57a12afb71856e345fe2aab5))

## [3.0.0-alpha.58](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.57...v3.0.0-alpha.58) (2023-02-19)

### Bug Fixes

- **apps/frontend-manage:** handle nullable question explanation ([34f5de3](https://github.com/uzh-bf/klicker-uzh/commit/34f5de339b4c1993af02515bad6360409e3ab624))
- **apps/frontend-manage:** use question type for validation in creation wizard ([d42f1d2](https://github.com/uzh-bf/klicker-uzh/commit/d42f1d2f7b2237e25b72e25851c82bb818e654e7))

## [3.0.0-alpha.57](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.56...v3.0.0-alpha.57) (2023-02-19)

### Dependencies

- **packages/markdown:** install recharts ([d529b7d](https://github.com/uzh-bf/klicker-uzh/commit/d529b7dda35ac46b9151ba10398a22ccbf6ff7ba))

## [3.0.0-alpha.56](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.55...v3.0.0-alpha.56) (2023-02-19)

### Bug Fixes

- **packages/markdown:** use next/image.js ([37f4b5e](https://github.com/uzh-bf/klicker-uzh/commit/37f4b5ee414ee3cf0b15a71b926f3dc66c3786de))

## [3.0.0-alpha.55](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.54...v3.0.0-alpha.55) (2023-02-19)

### Features

- add support for NR questions in learning elements ([#3361](https://github.com/uzh-bf/klicker-uzh/issues/3361)) ([8bd4496](https://github.com/uzh-bf/klicker-uzh/commit/8bd44965b72cd87ce0480b3e55c1c3a653e65079))
- image embedding, grid layout, editing preview, numerical questions in learning elements, and many more ([#3362](https://github.com/uzh-bf/klicker-uzh/issues/3362)) ([3b4b8ac](https://github.com/uzh-bf/klicker-uzh/commit/3b4b8ac3a94dc2f6a42a2e62c359197df5bb4db3))

## [3.0.0-alpha.54](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.53...v3.0.0-alpha.54) (2023-02-18)

### Enhancements

- **apps/frontend-\*:** add matomo for production environments ([d8016f6](https://github.com/uzh-bf/klicker-uzh/commit/d8016f638e45f0669d136dbc35dc69cf2ea4dd25))

## [3.0.0-alpha.53](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.52...v3.0.0-alpha.53) (2023-02-18)

## [3.0.0-alpha.52](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.51...v3.0.0-alpha.52) (2023-02-18)

### Features

- add question level explanation ([#3358](https://github.com/uzh-bf/klicker-uzh/issues/3358)) ([90c2f5e](https://github.com/uzh-bf/klicker-uzh/commit/90c2f5e679f470b8a7c7cdd69c618ea3d81e36c2))

### Enhancements

- **apps/frontend-\*, apps/office-addin:** Source Sans Pro, Sentry removal ([#3359](https://github.com/uzh-bf/klicker-uzh/issues/3359)) ([ab9d373](https://github.com/uzh-bf/klicker-uzh/commit/ab9d37367efc294766652e704b2bdfb3bdf04ff3))

## [3.0.0-alpha.51](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.50...v3.0.0-alpha.51) (2023-02-17)

### Bug Fixes

- **apps/frontend-pwa:** remove setToastOpen ([85ece0b](https://github.com/uzh-bf/klicker-uzh/commit/85ece0be8879982adff6a41a6bdb7c126099931c))

## [3.0.0-alpha.50](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.49...v3.0.0-alpha.50) (2023-02-17)

### Features

- flag questions ([#3352](https://github.com/uzh-bf/klicker-uzh/issues/3352)) ([f2c8c1d](https://github.com/uzh-bf/klicker-uzh/commit/f2c8c1dc4e5d6be5f303d14b91a8cd79e6e6a470))

## [3.0.0-alpha.49](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.48...v3.0.0-alpha.49) (2023-02-17)

### Bug Fixes

- **packages/prisma:** ensure start and end date of courses are required ([3e3b57a](https://github.com/uzh-bf/klicker-uzh/commit/3e3b57a11d59dddceeeae2a9cb6744e8b546ae3e))

## [3.0.0-alpha.48](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.47...v3.0.0-alpha.48) (2023-02-17)

### Features

- add course start and end date and editing feature ([#3355](https://github.com/uzh-bf/klicker-uzh/issues/3355)) ([52c417d](https://github.com/uzh-bf/klicker-uzh/commit/52c417d56f15cfe56a28b53eda98b304a587aaad))

### Enhancements

- **apps/frontend-pwa:** add possibility to join course from pwa home ([#3354](https://github.com/uzh-bf/klicker-uzh/issues/3354)) ([622a353](https://github.com/uzh-bf/klicker-uzh/commit/622a35396106f0206b7b4600ab0d73745d669228))
- **apps/frontend-pwa:** add proper error page ([#3353](https://github.com/uzh-bf/klicker-uzh/issues/3353)) ([20d2065](https://github.com/uzh-bf/klicker-uzh/commit/20d2065cdf265252d1a7710e2ebf20fbdfcf7a52))

## [3.0.0-alpha.47](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.46...v3.0.0-alpha.47) (2023-02-16)

### Bug Fixes

- disable caching temporarily ([db830e6](https://github.com/uzh-bf/klicker-uzh/commit/db830e663ebaa270e220404129950555c0122b0d))

## [3.0.0-alpha.46](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.45...v3.0.0-alpha.46) (2023-02-16)

### Bug Fixes

- **apps/frontend-pwa:** add server side props for docs index page to allow for LTI integration ([110c0e6](https://github.com/uzh-bf/klicker-uzh/commit/110c0e6117c02fb7c976a2d5a07ca4856d37b2a5))

## [3.0.0-alpha.45](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.44...v3.0.0-alpha.45) (2023-02-16)

### Bug Fixes

- **apps/frontend-pwa:** update course prop ([c2e96de](https://github.com/uzh-bf/klicker-uzh/commit/c2e96deecda928903b690f10f0774cb05050ae88))

## [3.0.0-alpha.44](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.43...v3.0.0-alpha.44) (2023-02-16)

### Features

- add possibility for students to bookmark questions ([#3351](https://github.com/uzh-bf/klicker-uzh/issues/3351)) ([ff1aade](https://github.com/uzh-bf/klicker-uzh/commit/ff1aade674196c900093f0992cdfef7591ac46d6))

### Bug Fixes

- **frontend-manage:** fix session editing functionality ([#3349](https://github.com/uzh-bf/klicker-uzh/issues/3349)) ([3ff5c8a](https://github.com/uzh-bf/klicker-uzh/commit/3ff5c8a5850ddea6c6af9e60e77e9c5079f61f27))

### Other

- **frontend:** improve styling of session wizzard ([#3348](https://github.com/uzh-bf/klicker-uzh/issues/3348)) ([bad8a1c](https://github.com/uzh-bf/klicker-uzh/commit/bad8a1c9c62566e12ab544f9fd6daf8208904f78))

### Enhancements

- **apps/frontend-pwa:** add built-in documentation pages for students ([#3350](https://github.com/uzh-bf/klicker-uzh/issues/3350)) ([a8c99b2](https://github.com/uzh-bf/klicker-uzh/commit/a8c99b29a95d672e63161025aa502fd62e987428))

## [3.0.0-alpha.43](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.42...v3.0.0-alpha.43) (2023-02-16)

### Bug Fixes

- **packages/graphql:** ensure all auth conditions are checked ([3736f7c](https://github.com/uzh-bf/klicker-uzh/commit/3736f7c6b91dc77ea2f413fc9946496df62d6264))

## [3.0.0-alpha.42](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.41...v3.0.0-alpha.42) (2023-02-16)

### Bug Fixes

- **apps/frontend-manage:** issue with multiple images in the same paragraph ([4dcc823](https://github.com/uzh-bf/klicker-uzh/commit/4dcc823289457f2e9e04f7bab2f402cbf57df4dd))

### Enhancements

- **packages/markdown:** sanitize links in markdown ([d9d5453](https://github.com/uzh-bf/klicker-uzh/commit/d9d5453320904da990e92a1aaa131d3d67d9be9c))

## [3.0.0-alpha.41](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.40...v3.0.0-alpha.41) (2023-02-16)

### Bug Fixes

- **apps/frontend-\*:** add prod AWS url ([037a57b](https://github.com/uzh-bf/klicker-uzh/commit/037a57b1102a567d156360c936c00ad0ca7c9ca4))

## [3.0.0-alpha.40](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.39...v3.0.0-alpha.40) (2023-02-15)

### Bug Fixes

- **apps/frontend-\*:** add remote pattern for AWS images ([23cc5e4](https://github.com/uzh-bf/klicker-uzh/commit/23cc5e447e1c266231ca783fbb118c3fbbf28eb2))
- **packages/shared-components:** display alt text of image in ImgWithModal ([3e98535](https://github.com/uzh-bf/klicker-uzh/commit/3e9853545b2e643ca027f93f02967a5fc9079598))

## [3.0.0-alpha.39](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.38...v3.0.0-alpha.39) (2023-02-15)

### Bug Fixes

- **apps/frontend-manage:** ensure that question preview works without a value in free text ([3e187cf](https://github.com/uzh-bf/klicker-uzh/commit/3e187cfd072a2a1d0cce603ea43032d05ada02cc))

## [3.0.0-alpha.38](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.37...v3.0.0-alpha.38) (2023-02-15)

### Bug Fixes

- **apps/frontend-manage:** add default course color to color picker ([7144c9a](https://github.com/uzh-bf/klicker-uzh/commit/7144c9a8c26cd741bfbec9b1f5652b2bcb1a2a47))
- **apps/frontend-pwa:** extract formatResponse logic and reuse in microlearning for kprim ([f2a8919](https://github.com/uzh-bf/klicker-uzh/commit/f2a8919034dd0b7f30b5391f62457494371c5823))
- **packages/graphql:** ensure user role is participant before persisting question response ([2ff2944](https://github.com/uzh-bf/klicker-uzh/commit/2ff2944177e32b613b81bdbfeb55e0b855e41a2c))
- **packages/prisma:** add a default color for courses ([8cd4c96](https://github.com/uzh-bf/klicker-uzh/commit/8cd4c96aea50c7819f2e3a42c8092584f8833caa))

### Dependencies

- update design system for tooltip tabindex ([ab043b4](https://github.com/uzh-bf/klicker-uzh/commit/ab043b4d41aa1af624170b56a202f6d0e691fdf2))

### Enhancements

- **apps/frontend-manage:** add preview of question contents for presentation purpose ([d18c8cc](https://github.com/uzh-bf/klicker-uzh/commit/d18c8cc73de9a89ec3b1330e861b7ede94471848))
- **apps/frontend-manage:** add wizard completion step to creation wizard ([7fef3d7](https://github.com/uzh-bf/klicker-uzh/commit/7fef3d7a703ce58789786b7516566f2bfd587aea))

## [3.0.0-alpha.37](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.36...v3.0.0-alpha.37) (2023-02-15)

### Bug Fixes

- **packages/graphql:** ensure that learning elements can be responded to anonymously ([e613e5f](https://github.com/uzh-bf/klicker-uzh/commit/e613e5f48b79e33533f879925b354d79520ed870))

## [3.0.0-alpha.36](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.35...v3.0.0-alpha.36) (2023-02-15)

### Bug Fixes

- **apps/frontend-\*:** several fixes for kprim questions ([#3346](https://github.com/uzh-bf/klicker-uzh/issues/3346)) ([d31b02c](https://github.com/uzh-bf/klicker-uzh/commit/d31b02c7d6b5eee89859c4531b10bea5552d19e1))
- **packages/graphql:** make displayMode nullable ([876dd4d](https://github.com/uzh-bf/klicker-uzh/commit/876dd4d7883d38dafed69c5787555deb113d1ff1))

## [3.0.0-alpha.35](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.34...v3.0.0-alpha.35) (2023-02-14)

### Features

- add displayMode for choice-based questions (as a list or as a grid) ([#3345](https://github.com/uzh-bf/klicker-uzh/issues/3345)) ([3874f10](https://github.com/uzh-bf/klicker-uzh/commit/3874f10e8d251eea558b347205739407d3f108f7))

### Bug Fixes

- **packages/prisma:** add migration for question display mode ([378424c](https://github.com/uzh-bf/klicker-uzh/commit/378424caabacaeb2006fc886f926cb1d0b4bb92e))

## [3.0.0-alpha.34](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.33...v3.0.0-alpha.34) (2023-02-14)

### Bug Fixes

- **packages/graphql:** make self query unauthenticated but return null if not logged in ([3525354](https://github.com/uzh-bf/klicker-uzh/commit/352535459ceab0ec29864411e2dbaaf25625006d))

## [3.0.0-alpha.33](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.32...v3.0.0-alpha.33) (2023-02-14)

### Bug Fixes

- **packages/graphql:** mismatch in context of basic course info ([4fdede2](https://github.com/uzh-bf/klicker-uzh/commit/4fdede2e8432b1846105f28512dd8ad5f33ce1d4))

## [3.0.0-alpha.32](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.31...v3.0.0-alpha.32) (2023-02-14)

### Bug Fixes

- **packages/graphql:** make basic course information publicly accessible ([1862b04](https://github.com/uzh-bf/klicker-uzh/commit/1862b047c6c980c221a1da43f2dc8fadefe5fc75))

## [3.0.0-alpha.31](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.30...v3.0.0-alpha.31) (2023-02-14)

### Bug Fixes

- **packages/graphql:** make pointsMultiplier nullable on questionData ([e07ee0c](https://github.com/uzh-bf/klicker-uzh/commit/e07ee0c956aa99d64905c395e6af223bcb320897))

## [3.0.0-alpha.30](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.29...v3.0.0-alpha.30) (2023-02-14)

### Enhancements

- **apps/frontend-manage:** misc. layout improvements on the question pool ([c0dea69](https://github.com/uzh-bf/klicker-uzh/commit/c0dea696b0b181c91d4f801a0f8ea5e05f8d8395))

## [3.0.0-alpha.29](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.28...v3.0.0-alpha.29) (2023-02-13)

### Enhancements

- basic handling for images within question contents and answer options ([280ef2f](https://github.com/uzh-bf/klicker-uzh/commit/280ef2f92129b1cdaa0c3765c8d785a492bf6d27))

## [3.0.0-alpha.28](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.27...v3.0.0-alpha.28) (2023-02-13)

### Bug Fixes

- **apps/frontend-\*:** update SSR api url, reduce editor height ([5d5ae72](https://github.com/uzh-bf/klicker-uzh/commit/5d5ae72643adc1fb8533254202433d95bc07651e))

### Deployment

- use dynamic APP_VERSION to prevent commits ([0069ca6](https://github.com/uzh-bf/klicker-uzh/commit/0069ca631e4c19a7cb94f4a69efe71e35f1bfcb4))

## [3.0.0-alpha.27](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.26...v3.0.0-alpha.27) (2023-02-13)

### Bug Fixes

- **apps/frontend-\*:** update SSR domain for continued v2 naming ([3c4e360](https://github.com/uzh-bf/klicker-uzh/commit/3c4e360c0f71bf4d57956e93921e06931e3a6696))

## [3.0.0-alpha.26](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.25...v3.0.0-alpha.26) (2023-02-13)

### Bug Fixes

- **apps/frontend-\*:** ensure that Unauthorized error matches what is sent by the backend ([cd7db32](https://github.com/uzh-bf/klicker-uzh/commit/cd7db32d0edbe912384707ab1b56b2e0d7984d65))

### Deployment

- latest alpha ([d72061c](https://github.com/uzh-bf/klicker-uzh/commit/d72061cf8b864f8db410e41414b58f45abe62cc4))

## [3.0.0-alpha.25](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.24...v3.0.0-alpha.25) (2023-02-13)

### Deployment

- ensure that tag still matches current v2 naming, fix checksum generation, add control frontend ([d37fb4c](https://github.com/uzh-bf/klicker-uzh/commit/d37fb4c7644e02ae8258ab798588b871cc3adf60))

## [3.0.0-alpha.24](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.23...v3.0.0-alpha.24) (2023-02-13)

### Bug Fixes

- **apps/frontend-\*:** update overrides for next apps ([f533035](https://github.com/uzh-bf/klicker-uzh/commit/f533035e126b9ebaf5b5b3f39ddd17385d6489ec))

## [3.0.0-alpha.23](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.22...v3.0.0-alpha.23) (2023-02-13)

### Bug Fixes

- **frontend-manage:** fix NaN values in tables and bar charts ([#3327](https://github.com/uzh-bf/klicker-uzh/issues/3327)) ([418f01e](https://github.com/uzh-bf/klicker-uzh/commit/418f01eb05dd6ac61275f5e2e580f365c7279e11))

### Enhancements

- **frontend-manage:** separate toggle functionality for live Q&A and confusion feedback ([#3325](https://github.com/uzh-bf/klicker-uzh/issues/3325)) ([d8f8c5f](https://github.com/uzh-bf/klicker-uzh/commit/d8f8c5f453911d7c102417a174f44fb62b2ccd22))

### Refactors

- move from nexus to pothos with prisma integration and plugins ([#3189](https://github.com/uzh-bf/klicker-uzh/issues/3189)) ([b525faf](https://github.com/uzh-bf/klicker-uzh/commit/b525faffd6aeb98fa507325f4040f93e6f3be009))

## [3.0.0-alpha.22](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.21...v3.0.0-alpha.22) (2023-02-09)

### Features

- **frontend-manage:** add session creation wizard ([#3320](https://github.com/uzh-bf/klicker-uzh/issues/3320)) ([c22c82a](https://github.com/uzh-bf/klicker-uzh/commit/c22c82abecbdded1bf65058fd5cace6bc6e19c65))

### Refactors

- **frontend-manage:** ensure that state logic on evaluation view works as expected ([#3306](https://github.com/uzh-bf/klicker-uzh/issues/3306)) ([1dae48b](https://github.com/uzh-bf/klicker-uzh/commit/1dae48b46e235fc3c5e592b68d4bc57cc539cbc0))

### Other

- **frontend-manage:** add pause button between session blocks ([#3308](https://github.com/uzh-bf/klicker-uzh/issues/3308)) ([61abd7c](https://github.com/uzh-bf/klicker-uzh/commit/61abd7c16425a7aadf3905d813414f45cc59d580))

### Enhancements

- **frontend-control:** various improvements for the controller app ([#3309](https://github.com/uzh-bf/klicker-uzh/issues/3309)) ([e9e3a7e](https://github.com/uzh-bf/klicker-uzh/commit/e9e3a7e56ea0189c7e3bd32cb40e3ca73caba9c6))

## [3.0.0-alpha.21](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.20...v3.0.0-alpha.21) (2023-02-03)

## [3.0.0-alpha.20](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.19...v3.0.0-alpha.20) (2023-02-03)

## [3.0.0-alpha.19](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.16...v3.0.0-alpha.19) (2023-02-03)

### Features

- **frontend-manage:** enable configuration of colors for courses ([#3301](https://github.com/uzh-bf/klicker-uzh/issues/3301)) ([e1fb124](https://github.com/uzh-bf/klicker-uzh/commit/e1fb124d6f021477d89b90838556ec93d0ba232b))
- **frontend-manage:** enable searching and sorting in question pool ([#3284](https://github.com/uzh-bf/klicker-uzh/issues/3284)) ([542d9b7](https://github.com/uzh-bf/klicker-uzh/commit/542d9b71fb0734ea79db84c96a3911adacaf1662))

### Bug Fixes

- **apps/backend-docker:** ensure that session-based caching works with the new yoga app ([c092ad7](https://github.com/uzh-bf/klicker-uzh/commit/c092ad7d63f97a491d4103005b4b27159c358747))
- **packages/graphql:** add manual unauthorized error on fetching participations to ensure PWA login redirect ([681d5e9](https://github.com/uzh-bf/klicker-uzh/commit/681d5e932248e97eb98db40890a8e59117088a85))

### Enhancements

- **apps/backend-docker:** upgrade graphql-yoga and set-up CSRF protection plug-in ([4065288](https://github.com/uzh-bf/klicker-uzh/commit/4065288936565a0a11b6da487f99e081c93d9fd3))
- set-up persisted queries and CSRF ([#3288](https://github.com/uzh-bf/klicker-uzh/issues/3288)) ([f1956b3](https://github.com/uzh-bf/klicker-uzh/commit/f1956b3fd5824f75488e358058b9d06e7d07d9f6))

## [3.0.0-alpha.18](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.17...v3.0.0-alpha.18) (2023-01-29)

### Enhancements

- **apps/backend-docker:** upgrade graphql-yoga and set-up CSRF protection plug-in ([4065288](https://github.com/uzh-bf/klicker-uzh/commit/4065288936565a0a11b6da487f99e081c93d9fd3))
- set-up persisted queries and CSRF ([#3288](https://github.com/uzh-bf/klicker-uzh/issues/3288)) ([f1956b3](https://github.com/uzh-bf/klicker-uzh/commit/f1956b3fd5824f75488e358058b9d06e7d07d9f6))

## [3.0.0-alpha.17](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.16...v3.0.0-alpha.17) (2023-01-29)

### Bug Fixes

- **apps/backend-docker:** ensure that session-based caching works with the new yoga app ([c092ad7](https://github.com/uzh-bf/klicker-uzh/commit/c092ad7d63f97a491d4103005b4b27159c358747))
- **packages/graphql:** add manual unauthorized error on fetching participations to ensure PWA login redirect ([681d5e9](https://github.com/uzh-bf/klicker-uzh/commit/681d5e932248e97eb98db40890a8e59117088a85))

## [3.0.0-alpha.16](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.15...v3.0.0-alpha.16) (2023-01-28)

### Deployment

- move podAnnotations back into template ([394559e](https://github.com/uzh-bf/klicker-uzh/commit/394559e362160cc718edf7182f17a313c443bf60))

## [3.0.0-alpha.15](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.14...v3.0.0-alpha.15) (2023-01-28)

### Deployment

- move pod annotations to values.yaml ([32d0d84](https://github.com/uzh-bf/klicker-uzh/commit/32d0d842209cdf1cf97259263c27f0ef0bf14da8))

### Enhancements

- **apps/frontend-manage:** improve evaluation layout (resize/scroll) and show notification if questionIx not available ([#3285](https://github.com/uzh-bf/klicker-uzh/issues/3285)) ([1fa60d7](https://github.com/uzh-bf/klicker-uzh/commit/1fa60d72fde34db742dfb1a30bbd5542dcb00298))

## [3.0.0-alpha.14](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.13...v3.0.0-alpha.14) (2023-01-28)

### Deployment

- add annotations for config, secret, and release to ensure redeploy on changes ([87ca3aa](https://github.com/uzh-bf/klicker-uzh/commit/87ca3aa36dce6470deda2d0c80259b6c412a9b98))

## [3.0.0-alpha.13](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.12...v3.0.0-alpha.13) (2023-01-28)

### Bug Fixes

- **apps/frontend-\*:** ensure URLs for pwa, manage, and control are set in QA configs ([99e24b1](https://github.com/uzh-bf/klicker-uzh/commit/99e24b1a759cc28b77836b6bb8c7e8b13ad43373))

## [3.0.0-alpha.12](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.11...v3.0.0-alpha.12) (2023-01-28)

## [3.0.0-alpha.11](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.10...v3.0.0-alpha.11) (2023-01-28)

### Deployment

- use chart version for image tag to ensure correct image is deployed ([3305d7d](https://github.com/uzh-bf/klicker-uzh/commit/3305d7d17c1403d52d782296799593dd393cfca8))

## [3.0.0-alpha.10](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.9...v3.0.0-alpha.10) (2023-01-28)

### Bug Fixes

- **apps/frontend-\*:** update SSR api urls for new chart naming ([99ee2f1](https://github.com/uzh-bf/klicker-uzh/commit/99ee2f18ed536162179d53de11bdc66c003fb428))

### Other

- **packages/response\*:** ensure that eslint does not reference nonexistent base config ([49ecc96](https://github.com/uzh-bf/klicker-uzh/commit/49ecc9607d8c32a478c3ccaaad7c811725e5e5c8))

## [3.0.0-alpha.9](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.8...v3.0.0-alpha.9) (2023-01-28)

## [3.0.0-alpha.8](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.7...v3.0.0-alpha.8) (2023-01-28)

### Features

- **apps/office-addin:** add initial POC for content/taskpane add-in in Microsoft PowerPoint ([#3173](https://github.com/uzh-bf/klicker-uzh/issues/3173)) ([81ff43f](https://github.com/uzh-bf/klicker-uzh/commit/81ff43f4a0298f2107894386fef2b1a58c4eab70))
- **frontend-control:** embed links on controller frontend ([#3282](https://github.com/uzh-bf/klicker-uzh/issues/3282)) ([103bcc4](https://github.com/uzh-bf/klicker-uzh/commit/103bcc44dece9b5175404bc48c2e0f386706df28))

### Build and CI

- apply codeql only to the v3 branch ([10b29fb](https://github.com/uzh-bf/klicker-uzh/commit/10b29fb47c074fc965fd8e348702269185ced4fb))
- update codeql actions to v2 ([1b6c226](https://github.com/uzh-bf/klicker-uzh/commit/1b6c226caa11afa89f3030fd7ba3848963a3a3a5))
- update dependabot branch to v3 ([8b2065f](https://github.com/uzh-bf/klicker-uzh/commit/8b2065f89348497d01235faed79832d8dfa5279b))

### Enhancements

- **frontend-control:** show next block on controller app as well ([#3283](https://github.com/uzh-bf/klicker-uzh/issues/3283)) ([78a099a](https://github.com/uzh-bf/klicker-uzh/commit/78a099a0e0a8ba74347b4bed6c9c40af36d03ab2))

## [3.0.0-alpha.7](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.6...v3.0.0-alpha.7) (2023-01-25)

### Bug Fixes

- **deploy:** ensure that the secret for frontend-control is present ([4889b27](https://github.com/uzh-bf/klicker-uzh/commit/4889b2751b00fb754d2180aeb649a5177e4c34d2))

## [3.0.0-alpha.6](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.5...v3.0.0-alpha.6) (2023-01-25)

### Bug Fixes

- **deploy:** add config map for frontend-control ([0fad5ef](https://github.com/uzh-bf/klicker-uzh/commit/0fad5ef4ec3c2590eb18f93e2b8ec9b24a48e19b))

## [3.0.0-alpha.5](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.4...v3.0.0-alpha.5) (2023-01-25)

### Enhancements

- **deploy:** add frontend-control to helm chart ([3890e49](https://github.com/uzh-bf/klicker-uzh/commit/3890e49e6e197130c905c8503b05344b8c806659))

## [3.0.0-alpha.4](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.3...v3.0.0-alpha.4) (2023-01-25)

### Other

- **packages/prisma:** use TEST seed in QA ([b41d41d](https://github.com/uzh-bf/klicker-uzh/commit/b41d41d25eae87975e91f19e41d94a810ff073c2))

### Deployment

- use /login as routes for readiness and liveness probes ([3cd7b94](https://github.com/uzh-bf/klicker-uzh/commit/3cd7b9431e05496d152288d14da1a52e684d7004))

## [3.0.0-alpha.3](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.2...v3.0.0-alpha.3) (2023-01-24)

### Other

- add seed directory to gitignore ([b5d92a8](https://github.com/uzh-bf/klicker-uzh/commit/b5d92a8b2412f4ad8bc17bb9ba9bcf5b1a520282))
- readd seed submodule ([d9e3c44](https://github.com/uzh-bf/klicker-uzh/commit/d9e3c44abebee697792c690b41e1c2cc95df1c8e))
- remove seed submodule ([1d70b79](https://github.com/uzh-bf/klicker-uzh/commit/1d70b799886cb7aaa4a5c77d1db6b610f88221f7))

## [3.0.0-alpha.2](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.1...v3.0.0-alpha.2) (2023-01-24)

### Build and CI

- try chart release action with SKIP_EXISTING=false ([ed2d1d9](https://github.com/uzh-bf/klicker-uzh/commit/ed2d1d981ccf28e37480df8339dd63fd82dc4734))

## [3.0.0-alpha.1](https://github.com/uzh-bf/klicker-uzh/compare/v3.0.0-alpha.0...v3.0.0-alpha.1) (2023-01-24)

### Features

- introduce token-based login mechanism for controller app ([#3262](https://github.com/uzh-bf/klicker-uzh/issues/3262)) ([e49c555](https://github.com/uzh-bf/klicker-uzh/commit/e49c55587fdae378970ddda77b2225b168499e99))

### Enhancements

- **frontend-manage:** add basic tag management ([#3255](https://github.com/uzh-bf/klicker-uzh/issues/3255)) ([aec7c9e](https://github.com/uzh-bf/klicker-uzh/commit/aec7c9e1601e4b03b0950b1d7a8d1853f4390910))
- **frontend-manage:** introduce session cancellation functionality ([#3256](https://github.com/uzh-bf/klicker-uzh/issues/3256)) ([032394d](https://github.com/uzh-bf/klicker-uzh/commit/032394dc3a56f5b7e3c73ce9814faef070a2f1bb))

### Refactors

- **frontend-manage:** extract useNavigationArrow component to design-system ([9474e45](https://github.com/uzh-bf/klicker-uzh/commit/9474e4543ddbfb952be98317d49882d395fd3e62))

### Deployment

- update chart lockfiles for latest redis bitnami chart ([8277731](https://github.com/uzh-bf/klicker-uzh/commit/82777314e95ad50ebfe1d3fd6c7398e615027d8a))
- update redis bitnami chart version to latest ([fb2cd1c](https://github.com/uzh-bf/klicker-uzh/commit/fb2cd1cba3adfbc812e0e3bd2b3c8455299c5156))

### Build and CI

- add the bitnami repo before running chart release ([992f165](https://github.com/uzh-bf/klicker-uzh/commit/992f1654ece922844dfb4a67aa27b1a077ba4dfe))
- add workflow for chart releases to gh pages ([d69e3d9](https://github.com/uzh-bf/klicker-uzh/commit/d69e3d9411f251b2b7a2f8dd470fdb786851e541))

### Other

- more updates for the new v3 naming ([2511d41](https://github.com/uzh-bf/klicker-uzh/commit/2511d41224128602892aef3d9008e930bf406673))
- **packages/prisma:** adjust tsconfig ([#3261](https://github.com/uzh-bf/klicker-uzh/issues/3261)) ([329346a](https://github.com/uzh-bf/klicker-uzh/commit/329346a6c6f8601ddc74bb40d9389e4ee9fa592c))
- **packages/prisma:** merge seed data from submodule ([#3259](https://github.com/uzh-bf/klicker-uzh/issues/3259)) ([1dc61ed](https://github.com/uzh-bf/klicker-uzh/commit/1dc61ed5f3ec580bbec00e23dc1136f55e391cfb))
- **packages/prisma:** remove seed submodule, reclone ([6f3cbbb](https://github.com/uzh-bf/klicker-uzh/commit/6f3cbbb1dbb9a619d88d5e846cf0548ab648cbd7))
- update versions in package files to fix npm install ([d0db610](https://github.com/uzh-bf/klicker-uzh/commit/d0db610e85d7795f18c7b5bdf95a6ec7a1a3f403))

## [3.0.0-alpha.0](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.117...v3.0.0-alpha.0) (2023-01-22)

### Features

- **frontend-control:** introduce new controller app for live sessions ([#3224](https://github.com/uzh-bf/klicker-uzh/issues/3224)) ([5b6f4ad](https://github.com/uzh-bf/klicker-uzh/commit/5b6f4ad5d2dc470dbc030f82ea2c9616c1e47eb5))

### Bug Fixes

- **frontend-manage:** fix issue with scrolling on menu bar ([#3254](https://github.com/uzh-bf/klicker-uzh/issues/3254)) ([826679a](https://github.com/uzh-bf/klicker-uzh/commit/826679ac69cbda1f0a0930da4240be91436ae794))
- **frontend-manage:** fix session editing bugs ([#3191](https://github.com/uzh-bf/klicker-uzh/issues/3191)) ([bbef64a](https://github.com/uzh-bf/klicker-uzh/commit/bbef64a88933585b85ed9070eb8e50cbb6402058))
- **frontend-pwa:** remove wrong notification badges from pwa mobile menu bar ([19746cc](https://github.com/uzh-bf/klicker-uzh/commit/19746ccf18335f677a88e01b7773dbae98c86033))

### Dependencies

- upgrade turbo and prisma packages ([854090b](https://github.com/uzh-bf/klicker-uzh/commit/854090b788ec96f8d448efbc87b417303cdbdf86))

### Enhancements

- **cypress:** rework selectors for data-cy, add draft workflow for GH actions ([#3187](https://github.com/uzh-bf/klicker-uzh/issues/3187)) ([85f3358](https://github.com/uzh-bf/klicker-uzh/commit/85f3358352586f723093eca091eb32292e702a9a))
- **frontend-control:** update layout and add navigation elements in menu bar on mobile ([aa2d321](https://github.com/uzh-bf/klicker-uzh/commit/aa2d321c36a60765ab70208b53bb36f9708f720d))
- **frontend-manage:** add custom toast component to sesson creation forms ([#3207](https://github.com/uzh-bf/klicker-uzh/issues/3207)) ([3335b03](https://github.com/uzh-bf/klicker-uzh/commit/3335b030dd65fdb9189fdb3207f6f058f25487ff))
- **frontend-manage:** add possibility to embed evaluation leaderboard ([61532c6](https://github.com/uzh-bf/klicker-uzh/commit/61532c6c95e4620339af0da8b1ada763a39249de))
- **frontend-manage:** add reordering possiblities for session creation forms ([#3206](https://github.com/uzh-bf/klicker-uzh/issues/3206)) ([12f8fe9](https://github.com/uzh-bf/klicker-uzh/commit/12f8fe9f89d052189e025a7625101fc120dbc5e6))
- **frontend-manage:** allow editing micro and live sessions ([#3190](https://github.com/uzh-bf/klicker-uzh/issues/3190)) ([b13035b](https://github.com/uzh-bf/klicker-uzh/commit/b13035b55a8785bf6424ccd059401e3b77f0bbf1))
- **frontend-manage:** display course join link and PIN through QR code ([#3192](https://github.com/uzh-bf/klicker-uzh/issues/3192)) ([e760a0c](https://github.com/uzh-bf/klicker-uzh/commit/e760a0c720fc2090f7517865345aa8304c91491d))
- **frontend-manage:** navigation on evaluation using keyboard arrow keys ([#3253](https://github.com/uzh-bf/klicker-uzh/issues/3253)) ([cf78738](https://github.com/uzh-bf/klicker-uzh/commit/cf787384a521fac45240e945b807ddfa74849558))

### Other

- **frontend-manage:** fix minor style issues on manage frontend ([#3249](https://github.com/uzh-bf/klicker-uzh/issues/3249)) ([a6bfd67](https://github.com/uzh-bf/klicker-uzh/commit/a6bfd67166938422a88417e7f6b342c81368f07a))
- **frontend-manage:** minor improvements on session creation and histogram statistics ([30f12c8](https://github.com/uzh-bf/klicker-uzh/commit/30f12c8280874492e204460ed83cff3a864049ba))
- **frontend-manage:** refactor shortening logic of choices on evaluation view ([#3205](https://github.com/uzh-bf/klicker-uzh/issues/3205)) ([56e251e](https://github.com/uzh-bf/klicker-uzh/commit/56e251e3bea85a8da3574a7c0fd2f07b6fa9a094))
- rename deployment artifacts to v3 ([1ac3573](https://github.com/uzh-bf/klicker-uzh/commit/1ac35738a50a22caabf1cd667442f4535575991b))
- update maintainers and contributors ([40576d9](https://github.com/uzh-bf/klicker-uzh/commit/40576d9262a986dda629a003aaa44c5a55030813))
- upgrade node to 18.13 ([be7a828](https://github.com/uzh-bf/klicker-uzh/commit/be7a8280eff4a377b2d236c21ad0ff748aa34458))

## [2.0.0-alpha.117](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.116...v2.0.0-alpha.117) (2022-12-28)

### Bug Fixes

- **frontend-\*:** add prettier and imports plugin as explicit deps ([d1e3e21](https://github.com/uzh-bf/klicker-uzh/commit/d1e3e21dd6dbf5ab3022134b889e6ab73fc0dbae))

## [2.0.0-alpha.116](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.115...v2.0.0-alpha.116) (2022-12-28)

### Dependencies

- upgrade design system with relaxed peer deps ([5cd9fdb](https://github.com/uzh-bf/klicker-uzh/commit/5cd9fdb1581cc4979665f3862e6b960815fc2a44))

## [2.0.0-alpha.115](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.114...v2.0.0-alpha.115) (2022-12-28)

### Bug Fixes

- **frontend-\*:** update override for new next version ([8f89cba](https://github.com/uzh-bf/klicker-uzh/commit/8f89cba6eed93218337458c68f08f0c7f83fe0b0))

## [2.0.0-alpha.114](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.113...v2.0.0-alpha.114) (2022-12-28)

### Features

- **frontend-manage:** add session creation forms for micro-sessions and learning elements ([#3176](https://github.com/uzh-bf/klicker-uzh/issues/3176)) ([481a48c](https://github.com/uzh-bf/klicker-uzh/commit/481a48cd4f7c1af60d3c4af6ab69797e0279e9b1))

### Deployment

- prod upgrade ([dbf009c](https://github.com/uzh-bf/klicker-uzh/commit/dbf009c7559864c608d61f83b432cb292f261a33))

### Other

- add devbox.json for initial testing ([747f737](https://github.com/uzh-bf/klicker-uzh/commit/747f737c9e118d380b8de75aefd417007d8fb811))
- cleanup of deps files for devcontainer ([ae31f60](https://github.com/uzh-bf/klicker-uzh/commit/ae31f6099e21808ca07048cdb982323824051c50))
- generate initial devcontainer with devbox ([a42c9dc](https://github.com/uzh-bf/klicker-uzh/commit/a42c9dc520635366aeb17532348a0681014198fb))
- lockfile maintenance ([318f0ac](https://github.com/uzh-bf/klicker-uzh/commit/318f0ac1857cf1c65e567da02a7be47a8265931f))
- remove devbox.json from .dockerignore to allow devcontainer build ([e83e633](https://github.com/uzh-bf/klicker-uzh/commit/e83e6334a9600e1f731f593fb611acdeb36dfa7c))
- remove experimental devcontainer ([0c7c2c9](https://github.com/uzh-bf/klicker-uzh/commit/0c7c2c9568c49e5f3b5bd36b58ba9066f9a1cf57))
- update recommended vscode extensions ([d59c54f](https://github.com/uzh-bf/klicker-uzh/commit/d59c54ff3b8a64f9bd897a81381293bd26a13475))

### Dependencies

- upgrade graphql-yoga to v3 and minor upgrades for other packages ([#3186](https://github.com/uzh-bf/klicker-uzh/issues/3186)) ([84e312a](https://github.com/uzh-bf/klicker-uzh/commit/84e312a99ba34b06a784a9c6987c1bad456414a2))

## [2.0.0-alpha.113](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.112...v2.0.0-alpha.113) (2022-12-22)

### Bug Fixes

- **packages/prisma:** build openssl musl lib ([2469232](https://github.com/uzh-bf/klicker-uzh/commit/2469232e7cf91e266f9070d0c7d1edec2c0399a3))

## [2.0.0-alpha.112](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.111...v2.0.0-alpha.112) (2022-12-22)

### Dependencies

- upgrade prisma ([9b186bf](https://github.com/uzh-bf/klicker-uzh/commit/9b186bff0d23c5c36ccfc151db6a24c1246d1eb6))

## [2.0.0-alpha.111](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.110...v2.0.0-alpha.111) (2022-12-22)

### Deployment

- update production version ([be0b44f](https://github.com/uzh-bf/klicker-uzh/commit/be0b44fe6776716e1e2fa78718fc0a1ae9caf940))

## [2.0.0-alpha.110](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.109...v2.0.0-alpha.110) (2022-12-22)

### Bug Fixes

- **apps/frontend-manage:** remove scrolling in creation forms for now ([7a9a60a](https://github.com/uzh-bf/klicker-uzh/commit/7a9a60afd927c0dcf6df56f6c68cd9f3e71ea631))
- **frontend-\*:** fix issues with numerical questions ([#3167](https://github.com/uzh-bf/klicker-uzh/issues/3167)) ([e841590](https://github.com/uzh-bf/klicker-uzh/commit/e84159093988cb2eb3f2212e4a6038014db36217))
- **frontend-manage:** ensure that statistics checkboxes are rescaled on evaluation on textSize change ([7338a1e](https://github.com/uzh-bf/klicker-uzh/commit/7338a1e1e73a044fdca208d4c6688a6b39ed5348))
- **frontend-manage:** fix issues that session list is not up to date on session creation forwarding ([fc72c44](https://github.com/uzh-bf/klicker-uzh/commit/fc72c44b13898a4beea077ca51dec0b0dc0d2bd1))
- **frontend-pwa:** fix footer position on learning elements and micro learnings ([6d5fd61](https://github.com/uzh-bf/klicker-uzh/commit/6d5fd61ae13d12ae06f0a84882b59c6175943cdc))
- **packages/prisma:** add migration for achievements ([efe1722](https://github.com/uzh-bf/klicker-uzh/commit/efe17223819f5b8706372ee55302d46bff22a6df))

### Refactors

- extend theme and replace custom colors through theme colors ([#3168](https://github.com/uzh-bf/klicker-uzh/issues/3168)) ([aaa8533](https://github.com/uzh-bf/klicker-uzh/commit/aaa8533bfc5ad16c68c4f630441e126d1f4200b3))

### Enhancements

- **frontend-manage:** add possibility to embed direct evaluation links ([#3175](https://github.com/uzh-bf/klicker-uzh/issues/3175)) ([0cc20bc](https://github.com/uzh-bf/klicker-uzh/commit/0cc20bcbd637bd7be8cc12a619bd6ea136ff9393))
- **frontend-manage:** reintroduce dnd-functionality to live session creation ([#3174](https://github.com/uzh-bf/klicker-uzh/issues/3174)) ([ef34999](https://github.com/uzh-bf/klicker-uzh/commit/ef349990ff2219daa7508e866271ddb699e40bcb))
- **manage-frontend:** add additional confirmation for question deletion ([#3166](https://github.com/uzh-bf/klicker-uzh/issues/3166)) ([cd955ce](https://github.com/uzh-bf/klicker-uzh/commit/cd955ce1c8ea18b1b60b9191916da4733d57bc9e))

### Other

- adapt commands for achievement seeding ([29169d9](https://github.com/uzh-bf/klicker-uzh/commit/29169d9e936c45e9bf09a188651b43b5ceeea5fa))
- add achievements seed ([3780c27](https://github.com/uzh-bf/klicker-uzh/commit/3780c27aebe7b5b38e13058a900363a792b46efb))
- add cypress setup and initial e2e tests ([#3126](https://github.com/uzh-bf/klicker-uzh/issues/3126)) ([4f4945c](https://github.com/uzh-bf/klicker-uzh/commit/4f4945c811d648d883896ff214f78fc857d1b7b1))
- lockfile maintenance ([a5e6f78](https://github.com/uzh-bf/klicker-uzh/commit/a5e6f781039a20c90203a23e94dc322143884001))
- release prod 109 ([43fc674](https://github.com/uzh-bf/klicker-uzh/commit/43fc6747d5bb6d61a35b4c29d819c4bd55e6e3c0))
- seed update ([12d6fdf](https://github.com/uzh-bf/klicker-uzh/commit/12d6fdf18c7493b7c9504106f8904504efb6ccb7))
- seed update ([4e2aeea](https://github.com/uzh-bf/klicker-uzh/commit/4e2aeeaf99753e4d3c289068fd8ba48d7bc9af6d))
- seed update for week 13 ([4a21d1b](https://github.com/uzh-bf/klicker-uzh/commit/4a21d1b4a561cd4c5d149fba8dc265e616775cbf))

## [2.0.0-alpha.109](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.108...v2.0.0-alpha.109) (2022-12-12)

### Features

- foundations of customizable achievements and rewards ([#3150](https://github.com/uzh-bf/klicker-uzh/issues/3150)) ([b469693](https://github.com/uzh-bf/klicker-uzh/commit/b4696939ce44700ce3ad8ab5763a7d7496660ad4))

### Bug Fixes

- **packages/grading:** ensure that solution ranges contain at least one of the borders ([c8883bc](https://github.com/uzh-bf/klicker-uzh/commit/c8883bc7d05db06bc70883a25bf3dfc990cd92bb))

### Refactors

- **frontend-manage:** update and adapt select component ([#3129](https://github.com/uzh-bf/klicker-uzh/issues/3129)) ([6778ac3](https://github.com/uzh-bf/klicker-uzh/commit/6778ac38c981b3b2c38ef231c43a866b39b4d4f2))
- restructure className attributes across all components after design-system update ([#3148](https://github.com/uzh-bf/klicker-uzh/issues/3148)) ([a4e72fd](https://github.com/uzh-bf/klicker-uzh/commit/a4e72fd5708fffce89e03cf67cff93c4bd93b541))

### Other

- **deploy:** update production version ([58c8c36](https://github.com/uzh-bf/klicker-uzh/commit/58c8c36bfb5afa77bc748d39718ac7be2b4c3614))
- seed update ([31c837b](https://github.com/uzh-bf/klicker-uzh/commit/31c837bf1827676b311ab80c6da828d64c6d865d))
- seed update ([cb0afe1](https://github.com/uzh-bf/klicker-uzh/commit/cb0afe1318738476403a1d81f431321df1b07ba3))
- submodule update ([fe8b36d](https://github.com/uzh-bf/klicker-uzh/commit/fe8b36d5292eda1803b4b88e1aced2b8641b59c3))

### Enhancements

- **frontend-manage:** add possibility to change text size on evaluation ([#3149](https://github.com/uzh-bf/klicker-uzh/issues/3149)) ([e7a0671](https://github.com/uzh-bf/klicker-uzh/commit/e7a06712a956120105e192b789a6923332c64aba))
- **frontend-manage:** replace custom header with navbar component from design-system ([#3132](https://github.com/uzh-bf/klicker-uzh/issues/3132)) ([3af70e2](https://github.com/uzh-bf/klicker-uzh/commit/3af70e293bf979e1c20988a31a31e3f28c940212))

## [2.0.0-alpha.108](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.107...v2.0.0-alpha.108) (2022-12-01)

### Enhancements

- **frontend-manage:** add course leaderboard statistics ([#3127](https://github.com/uzh-bf/klicker-uzh/issues/3127)) ([b1c76be](https://github.com/uzh-bf/klicker-uzh/commit/b1c76bed990793c4a5336e131f9118e891d06d74))
- implement basic sorting for sessions depending on status ([#3128](https://github.com/uzh-bf/klicker-uzh/issues/3128)) ([88a7f61](https://github.com/uzh-bf/klicker-uzh/commit/88a7f61d5f013c5e1bfded3363760aec7df2c79c))

### Other

- lockfile maintenance ([2e9fc48](https://github.com/uzh-bf/klicker-uzh/commit/2e9fc483d12fd968293673cad732c06bf18bb25a))
- lockfile maintenance ([b4738bd](https://github.com/uzh-bf/klicker-uzh/commit/b4738bd7aca8727d3a0f8e99cdc2053853172931))
- seed update ([4ccbda1](https://github.com/uzh-bf/klicker-uzh/commit/4ccbda115cfb638603d943c561bc164c1905d8f8))
- seed update for BF1 week 12 ([9cce7a8](https://github.com/uzh-bf/klicker-uzh/commit/9cce7a85674a6aa4a68231234380256854a1c6bb))
- submodule update ([8a1fe93](https://github.com/uzh-bf/klicker-uzh/commit/8a1fe938900c634b193a3bbb0e8fbf7d809e7941))

## [2.0.0-alpha.107](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.106...v2.0.0-alpha.107) (2022-11-29)

### Other

- production version ([10b49c8](https://github.com/uzh-bf/klicker-uzh/commit/10b49c86316a3b9b781a2908b891a3c5472014df))

### Enhancements

- **packages/graphql:** shuffle instances before ordering by last response ([c99f0f4](https://github.com/uzh-bf/klicker-uzh/commit/c99f0f4d52d071f20f561db5e505b42d9c8addf6))

## [2.0.0-alpha.106](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.105...v2.0.0-alpha.106) (2022-11-29)

### Bug Fixes

- leaderboard logic ([d4e735a](https://github.com/uzh-bf/klicker-uzh/commit/d4e735aa031d9c5b56d4457233acfc8fb086fd0d))

## [2.0.0-alpha.105](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.104...v2.0.0-alpha.105) (2022-11-29)

### Bug Fixes

- **packages/graphql:** ensure that score and pointsawarded can be floats ([33e619e](https://github.com/uzh-bf/klicker-uzh/commit/33e619ee489cfdde477eb3b99140bb9298bb23fe))

### Other

- lockfile maintenance ([aa703b2](https://github.com/uzh-bf/klicker-uzh/commit/aa703b2790144c0375bb0c7f25fc7cf6c25e874f))

## [2.0.0-alpha.104](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.103...v2.0.0-alpha.104) (2022-11-29)

### Features

- add points multiplicator on learning elements and questions ([#3124](https://github.com/uzh-bf/klicker-uzh/issues/3124)) ([56a651f](https://github.com/uzh-bf/klicker-uzh/commit/56a651febabda2b601c148a0d0fb47227cfce042))

### Bug Fixes

- **frontend-manage:** fix initialization of choices on question creation ([0e5f713](https://github.com/uzh-bf/klicker-uzh/commit/0e5f713cc7fc305c7a2935800e39f23e66693f28))

### Deployment

- update production version ([b908e56](https://github.com/uzh-bf/klicker-uzh/commit/b908e561da7b9891b5211e324d55129ed203d2b0))

### Documentation

- update README for v3 ([#3080](https://github.com/uzh-bf/klicker-uzh/issues/3080)) ([6f196ea](https://github.com/uzh-bf/klicker-uzh/commit/6f196ea4642daf85765876300a7ecfb70a306077))

### Dependencies

- upgrade to next 13 ([#3100](https://github.com/uzh-bf/klicker-uzh/issues/3100)) ([5c21755](https://github.com/uzh-bf/klicker-uzh/commit/5c21755bf4ada5d9b07055d9fed31bf66f566f9d))

### Other

- **packages/graphql:** add .env.template ([e3db957](https://github.com/uzh-bf/klicker-uzh/commit/e3db957d9ca3501badef9d7b8bb3e8f176a0443c))
- **packages/prisma:** add INITIAL_PASSWORD to .env.template ([0e05cb0](https://github.com/uzh-bf/klicker-uzh/commit/0e05cb07760c826c2bdde63426ab67c91a4988f6))
- **packages/prisma:** seed update ([7ff53e7](https://github.com/uzh-bf/klicker-uzh/commit/7ff53e76ac972ea970eaacc8f3620265f4a5e000))
- **packages/prisma:** seed update ([9e09d3c](https://github.com/uzh-bf/klicker-uzh/commit/9e09d3c9589c96d9ae515f899f6f9f00b8db0137))
- **packages/prisma:** seed update ([5cb7aa8](https://github.com/uzh-bf/klicker-uzh/commit/5cb7aa8051f93553db498f968f9f437840cb0398))
- **README:** fix docs link and add discussion link ([5703b48](https://github.com/uzh-bf/klicker-uzh/commit/5703b48cfa92b0b29924a5ab4435ef502ba784dd))
- seed update for week 11 BF1 ([213f608](https://github.com/uzh-bf/klicker-uzh/commit/213f608951408bd45683356c824a4f4dac3aee0e))

### Refactors

- **frontend-manage:** move collapsible on session list to design-system ([#3105](https://github.com/uzh-bf/klicker-uzh/issues/3105)) ([5c3377e](https://github.com/uzh-bf/klicker-uzh/commit/5c3377e8a794a8edd9104493d75b5c8677be1460))

### Enhancements

- create course overview ([#3074](https://github.com/uzh-bf/klicker-uzh/issues/3074)) ([a2975cb](https://github.com/uzh-bf/klicker-uzh/commit/a2975cbfa350e4c7beda9147138612efadaa0148))
- **frontend-\*:** add maximum length to feedbacks and responses ([#3123](https://github.com/uzh-bf/klicker-uzh/issues/3123)) ([571f7ce](https://github.com/uzh-bf/klicker-uzh/commit/571f7ce3e6311baa2b9336082362adecdd342ab5))
- **frontend-manage:** add question collapse to evaluation page ([#3063](https://github.com/uzh-bf/klicker-uzh/issues/3063)) ([69d8481](https://github.com/uzh-bf/klicker-uzh/commit/69d84815d3e7fa2f43283753ae561ecccbae5a80))
- **frontend-manage:** add tag highlighting for filtered tags ([#3125](https://github.com/uzh-bf/klicker-uzh/issues/3125)) ([eb3639d](https://github.com/uzh-bf/klicker-uzh/commit/eb3639de4173498356f835262a1ddcd97f27f2c3))
- **frontend-manage:** reintroduce tag filtering ([#3073](https://github.com/uzh-bf/klicker-uzh/issues/3073)) ([789e23b](https://github.com/uzh-bf/klicker-uzh/commit/789e23ba7381acb588d1fd176c573e804e37ed68))
- implement improved session list ([#3077](https://github.com/uzh-bf/klicker-uzh/issues/3077)) ([66310e4](https://github.com/uzh-bf/klicker-uzh/commit/66310e48f44ba19d450c7d67718540816b501def))

## [2.0.0-alpha.103](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.102...v2.0.0-alpha.103) (2022-11-21)

### Bug Fixes

- quickfix to ensure that login buttons do not influence style on landing page ([d25acf7](https://github.com/uzh-bf/klicker-uzh/commit/d25acf7551f81f9c2aeaac9d1efe2cc3d795ef77))

### Enhancements

- finalize evaluation page ([#3057](https://github.com/uzh-bf/klicker-uzh/issues/3057)) ([220c012](https://github.com/uzh-bf/klicker-uzh/commit/220c0125ad93bedaf3bf28e1b6aef1c8791f6a9d))

### Other

- **docs:** add updates to development page and link to concept ([b2a96ef](https://github.com/uzh-bf/klicker-uzh/commit/b2a96ef90100180fe7e0c98d583750c5349f7236))
- **docs:** ensure that sticky login and signup buttons are again shown on the entire landing page ([0f284c2](https://github.com/uzh-bf/klicker-uzh/commit/0f284c2eea3fd7490bbdda69722b3cd941d9f756))
- prod release upgrade ([5b42d27](https://github.com/uzh-bf/klicker-uzh/commit/5b42d27b8eba335289a69c54fef7949bcc978575))
- seed update ([bfa8417](https://github.com/uzh-bf/klicker-uzh/commit/bfa8417746b65b60d19305834d10cea348e16a65))

## [2.0.0-alpha.102](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.101...v2.0.0-alpha.102) (2022-11-11)

### Bug Fixes

- ensure that courseId is fetched for learning element repetition ([8df5a12](https://github.com/uzh-bf/klicker-uzh/commit/8df5a12084531988f114500afc05b96b558f2c50))

## [2.0.0-alpha.101](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.100...v2.0.0-alpha.101) (2022-11-10)

### Features

- learning element repetition on index page ([8575bc9](https://github.com/uzh-bf/klicker-uzh/commit/8575bc944eb8346d5d6db5fd0cfbf32086b84519))

### Other

- **packages/prisma:** update seed with draft microlearning bf1 week 09 ([7850490](https://github.com/uzh-bf/klicker-uzh/commit/7850490d9a0c219d75f8c73393f1c9e3eda36e4d))

## [2.0.0-alpha.100](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.99...v2.0.0-alpha.100) (2022-11-10)

### Features

- new evaluation page ([#3023](https://github.com/uzh-bf/klicker-uzh/issues/3023)) ([64ef4e3](https://github.com/uzh-bf/klicker-uzh/commit/64ef4e3d3ae79b85890eed63e543248d9f92f53b))

### Other

- **deploy:** update production version ([d7af987](https://github.com/uzh-bf/klicker-uzh/commit/d7af987efcb9cddf1ea1b77b7ebce6c55da91daf))

## [2.0.0-alpha.99](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.98...v2.0.0-alpha.99) (2022-11-09)

### Enhancements

- **apps/frontend-pwa:** enlarge text for podium ([3c8cea0](https://github.com/uzh-bf/klicker-uzh/commit/3c8cea078b837fc5588c447a274028e74ebe8046))

## [2.0.0-alpha.98](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.97...v2.0.0-alpha.98) (2022-11-09)

### Other

- **deploy:** update version of prod deployment ([a9cbf9f](https://github.com/uzh-bf/klicker-uzh/commit/a9cbf9fc01070826c9bb05ad9c0bb36171c2585a))

### Enhancements

- **frontend-pwa:** add survey promotion and remove points on podium ([e574566](https://github.com/uzh-bf/klicker-uzh/commit/e5745660ca95218faa2f4c5b122564247e992e37))

## [2.0.0-alpha.97](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.96...v2.0.0-alpha.97) (2022-11-08)

### Bug Fixes

- **apps/frontend-pwa:** only show bf champion if any awards are defined ([293eafd](https://github.com/uzh-bf/klicker-uzh/commit/293eafd7f4ee6cea825fdb4ba45b156debc1eb36))

### Other

- lockfile maintenance ([0bb53fb](https://github.com/uzh-bf/klicker-uzh/commit/0bb53fb342ff6dd91e2b6562f30f6125281e6a3b))

## [2.0.0-alpha.96](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.95...v2.0.0-alpha.96) (2022-11-08)

### Features

- basic awards with manual assignment ([#3042](https://github.com/uzh-bf/klicker-uzh/issues/3042)) ([499ead8](https://github.com/uzh-bf/klicker-uzh/commit/499ead8c115f789ee34484f25a4631ac8179d1c1))

### Enhancements

- implement modified and improved grading functions for point distribution ([#3031](https://github.com/uzh-bf/klicker-uzh/issues/3031)) ([e7b433b](https://github.com/uzh-bf/klicker-uzh/commit/e7b433bb40370d715af53636a38862da1b7362e4))

## [2.0.0-alpha.95](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.94...v2.0.0-alpha.95) (2022-11-08)

### Enhancements

- **apps/frontend-pwa:** add text-ellipsis on overflowing participant name ([6f39af8](https://github.com/uzh-bf/klicker-uzh/commit/6f39af8bdd8244f4db69cd5efd3f71e3721f2098))

## [2.0.0-alpha.94](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.93...v2.0.0-alpha.94) (2022-11-08)

### Enhancements

- **apps/frontend-\*:** small styling improvements for in-frame pages ([351a351](https://github.com/uzh-bf/klicker-uzh/commit/351a351711742aac145e840fbecbcaefead7d232))

## [2.0.0-alpha.93](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.92...v2.0.0-alpha.93) (2022-11-07)

### Other

- **apps/backend-responses:** log the request method ([1e42eb7](https://github.com/uzh-bf/klicker-uzh/commit/1e42eb7f81ddc70521f5a4d6403861afae95612f))

## [2.0.0-alpha.92](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.91...v2.0.0-alpha.92) (2022-11-07)

### Bug Fixes

- add 20 seconds buffer at the end of scheduled block close ([19dd416](https://github.com/uzh-bf/klicker-uzh/commit/19dd41691dca93298aaf0dff50875ca79aaea035))

## [2.0.0-alpha.91](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.90...v2.0.0-alpha.91) (2022-11-07)

### Bug Fixes

- dates for group task, sizing of clue text ([f3816b2](https://github.com/uzh-bf/klicker-uzh/commit/f3816b2778b18c5cd0fc8eb328bbd7dbc1ebfb4c))

## [2.0.0-alpha.90](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.89...v2.0.0-alpha.90) (2022-11-07)

### Bug Fixes

- **apps/frontend-manage:** remove sample solution coloring on entries of evaluation ([57e2879](https://github.com/uzh-bf/klicker-uzh/commit/57e2879a374e6bb0e8f7353426e8e7de3989cabf))

## [2.0.0-alpha.89](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.88...v2.0.0-alpha.89) (2022-11-07)

### Bug Fixes

- show unavailability of group activity and link to it from the group page ([3ea971a](https://github.com/uzh-bf/klicker-uzh/commit/3ea971adaab054b02a86784c6a9652fcb7c08ca3))

## [2.0.0-alpha.88](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.87...v2.0.0-alpha.88) (2022-11-07)

### Enhancements

- **apps/backend-response-processor:** add a heartbeat when pinged ([cace206](https://github.com/uzh-bf/klicker-uzh/commit/cace2063088270360c685464d52a4cd8aa4c288a))

## [2.0.0-alpha.87](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.86...v2.0.0-alpha.87) (2022-11-07)

### Features

- add group activities ([#3027](https://github.com/uzh-bf/klicker-uzh/issues/3027)) ([5224744](https://github.com/uzh-bf/klicker-uzh/commit/52247440dc492cfeb4a738f66653099bea397fc9))

### Enhancements

- basic live session creation form ([#3002](https://github.com/uzh-bf/klicker-uzh/issues/3002)) ([78afb74](https://github.com/uzh-bf/klicker-uzh/commit/78afb745b8ccaec9226687f0845b53bdf616c2cb))

### Other

- **packages/prisma:** seed update ([c03dd84](https://github.com/uzh-bf/klicker-uzh/commit/c03dd84c176eb7689a7813af87d5e0f7fa47a7a7))
- prod release ([e38d0da](https://github.com/uzh-bf/klicker-uzh/commit/e38d0da00df5e4d0ce9e9958aa180a71404f9d69))
- seed update ([d7c0d7f](https://github.com/uzh-bf/klicker-uzh/commit/d7c0d7f9b60fbb77a0dfec297c9aa3ec413ba1bc))
- seed update ([689e66d](https://github.com/uzh-bf/klicker-uzh/commit/689e66d69fad75dc33c3f30ac89b40d65c6d23fa))
- seed update for ami week 7 ([d1c2602](https://github.com/uzh-bf/klicker-uzh/commit/d1c26024265e74d48a80195cef40c98c8c8024ea))
- seed update for ami week 7 ([f469852](https://github.com/uzh-bf/klicker-uzh/commit/f469852cda2896ae451d655975e67242e2d59711))
- update local settings files with new queue name ([fa09602](https://github.com/uzh-bf/klicker-uzh/commit/fa09602c7260b1f8246762f3796a5fd1071fd247))

## [2.0.0-alpha.86](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.85...v2.0.0-alpha.86) (2022-10-31)

### Bug Fixes

- **packages/prisma:** update seed for TEST ([2783730](https://github.com/uzh-bf/klicker-uzh/commit/27837305f0cd60a0c57198b95c70829984e33b41))

### Other

- seed update ([cca623f](https://github.com/uzh-bf/klicker-uzh/commit/cca623f501793a49a4733cd526d126890744e39b))

### Enhancements

- implement quick wins for timed session blocks and session timeline ([db2d1e9](https://github.com/uzh-bf/klicker-uzh/commit/db2d1e963a5be97a5bc2dc42a088e930635a05ed))

## [2.0.0-alpha.85](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.84...v2.0.0-alpha.85) (2022-10-29)

### Deployment

- upgrade to 84 ([10418e2](https://github.com/uzh-bf/klicker-uzh/commit/10418e2a29c20a166cd31e3d3b7accb891f7b7c1))

### Enhancements

- add scheduled deactivation of session blocks with time limit ([7346406](https://github.com/uzh-bf/klicker-uzh/commit/734640694c1cd61ad5501ab9803a6b2dc21bf42c))
- **apps/frontend-pwa:** allow nonsequential execution of learning element ([16b1fdd](https://github.com/uzh-bf/klicker-uzh/commit/16b1fdd0ca025496ea9038cdacad100db28467a6))

## [2.0.0-alpha.84](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.83...v2.0.0-alpha.84) (2022-10-27)

### Bug Fixes

- **apps/frontend-pwa:** return if no previous entry ([267c2cd](https://github.com/uzh-bf/klicker-uzh/commit/267c2cd3173c2e75e1d9394c1473eb3b6de39024))

## [2.0.0-alpha.83](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.82...v2.0.0-alpha.83) (2022-10-27)

### Bug Fixes

- **apps/backend-docker:** allow session leaderboard for everyone ([feb98ae](https://github.com/uzh-bf/klicker-uzh/commit/feb98ae0936ccdca7bf23ca9785549cb840f7589))

### Other

- **deploy:** scale to 3 replicas ([35a8582](https://github.com/uzh-bf/klicker-uzh/commit/35a858201e8a1167a7d32483785b7b49f563ea48))

## [2.0.0-alpha.82](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.81...v2.0.0-alpha.82) (2022-10-26)

### Bug Fixes

- parse cookie ([97baed4](https://github.com/uzh-bf/klicker-uzh/commit/97baed43468941b66b1c243529254855535d021f))

## [2.0.0-alpha.81](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.80...v2.0.0-alpha.81) (2022-10-26)

### Bug Fixes

- leaderboard when nothing active ([d5eb5b5](https://github.com/uzh-bf/klicker-uzh/commit/d5eb5b57ca1cb544c053d3baf752c8ab7c0aea73))

## [2.0.0-alpha.80](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.79...v2.0.0-alpha.80) (2022-10-26)

### Bug Fixes

- final fixes ([7ef7470](https://github.com/uzh-bf/klicker-uzh/commit/7ef74703d181d9323bf56e93a2b1689aa2caa99d))

### Other

- release update for prod ([738625d](https://github.com/uzh-bf/klicker-uzh/commit/738625d80a46810a3ee44003ca5d539e4048c338))

## [2.0.0-alpha.79](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.78...v2.0.0-alpha.79) (2022-10-26)

### Features

- **apps/frontend-manage:** add session leaderboard to evaluation screen ([256f130](https://github.com/uzh-bf/klicker-uzh/commit/256f130f4f9a8c11566519a94f39850913892289))

### Other

- **deploy:** update production image tag ([62753aa](https://github.com/uzh-bf/klicker-uzh/commit/62753aa927af0f9099121ad5d24ea0efa9edab20))

## [2.0.0-alpha.78](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.77...v2.0.0-alpha.78) (2022-10-26)

### Other

- seed week 6 ([a8601ea](https://github.com/uzh-bf/klicker-uzh/commit/a8601eaca9150ce613fac282637235201c67ee0b))

## [2.0.0-alpha.77](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.76...v2.0.0-alpha.77) (2022-10-26)

### Features

- add a basic version of the session leaderboard ([#2993](https://github.com/uzh-bf/klicker-uzh/issues/2993)) ([41c7a01](https://github.com/uzh-bf/klicker-uzh/commit/41c7a0162e384e2a5fab24c7111f48c960d2338a))

### Bug Fixes

- **apps/backend-response-processor:** round points awarded before commit ([bdb79b0](https://github.com/uzh-bf/klicker-uzh/commit/bdb79b08ea71b4c4cec60e12b2bf48493cc54018))
- **apps/backend-response\*:** improve points scheme for gamified sessions ([339e598](https://github.com/uzh-bf/klicker-uzh/commit/339e5980460049e3b09661c07b01c0f3d2aa827b))
- **apps/backend-responses:** ensure that response timestamp is in seconds ([b38b438](https://github.com/uzh-bf/klicker-uzh/commit/b38b4384b2cd78987f48667089af6699fb828f37))

### Dependencies

- upgrade all dependencies ([#2983](https://github.com/uzh-bf/klicker-uzh/issues/2983)) ([d393d77](https://github.com/uzh-bf/klicker-uzh/commit/d393d77b1751efa00b4b8018cb2d09a07030a99a))

### Other

- **apps/frontend-pwa:** mention null groups on leaderboard ([5b4cba4](https://github.com/uzh-bf/klicker-uzh/commit/5b4cba4a60a2ee1f7dea28021da154c96509a068))
- lockfile maintenance ([4a45118](https://github.com/uzh-bf/klicker-uzh/commit/4a45118d42ecf7739a43a629140fe69e9147f927))
- seed update ([0dae20c](https://github.com/uzh-bf/klicker-uzh/commit/0dae20c63f1b93d119f92e6001f3defe7014eb72))

### Enhancements

- **apps/backend-response\*:** add sentry for errors ([22f3d63](https://github.com/uzh-bf/klicker-uzh/commit/22f3d6343da2f3312ff982b8e78167291e7c4073))
- **apps/backend-response\*:** improve logic in response backends ([#2994](https://github.com/uzh-bf/klicker-uzh/issues/2994)) ([95ea244](https://github.com/uzh-bf/klicker-uzh/commit/95ea244746fa94be5ad1688aee75d1bce0801bbd))
- **apps/frontend-pwa:** improve group leaderboard structure ([2a6d813](https://github.com/uzh-bf/klicker-uzh/commit/2a6d8134fc5c9a72a14c35471ca995443a761215))
- **apps/frontend-pwa:** refetch queries after pin-based join ([5bc7533](https://github.com/uzh-bf/klicker-uzh/commit/5bc7533a66632bd773bbfc373e2af9e46b0edc3a))
- create page that allows users to join courses based on ID and PIN ([#2979](https://github.com/uzh-bf/klicker-uzh/issues/2979)) ([ee17023](https://github.com/uzh-bf/klicker-uzh/commit/ee17023247a525ba75364b32016a8da688bf8aef))
- implement pin structure for joining courses ([#2984](https://github.com/uzh-bf/klicker-uzh/issues/2984)) ([5a2b402](https://github.com/uzh-bf/klicker-uzh/commit/5a2b4026f84340f044b2e0c2e0120f3d02194c67))

## [2.0.0-alpha.76](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.75...v2.0.0-alpha.76) (2022-10-24)

### Bug Fixes

- **apps/backend-response-processor:** don't throw on missing response or instance info (ignore) ([18393b2](https://github.com/uzh-bf/klicker-uzh/commit/18393b2449251c60bf61021a0b6b582a5248c030))

### Other

- lockfile maintenance ([4ad3cf0](https://github.com/uzh-bf/klicker-uzh/commit/4ad3cf0707b8d449607e6b01653ce3c50279753c))
- seed update ([0f191fb](https://github.com/uzh-bf/klicker-uzh/commit/0f191fb3c82749c0c9f45355a55e39221f631311))
- seed update ([b13a581](https://github.com/uzh-bf/klicker-uzh/commit/b13a581f70172a66d1403f57db1ab1cbe6e86707))

## [2.0.0-alpha.75](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.74...v2.0.0-alpha.75) (2022-10-24)

## [2.0.0-alpha.74](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.73...v2.0.0-alpha.74) (2022-10-24)

### Deployment

- **apps/backend-response-processor:** update workflow ([50d8eac](https://github.com/uzh-bf/klicker-uzh/commit/50d8eac3612ae5648ca20f301bfbe785cbf7418a))

## [2.0.0-alpha.73](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.72...v2.0.0-alpha.73) (2022-10-24)

### Bug Fixes

- **apps/frontend-manage:** ensure that strings in answer feedbacks etc. are nullable ([c78f9f3](https://github.com/uzh-bf/klicker-uzh/commit/c78f9f3d0c5e4226239a1b99a84a7c1f1966753a))

### Other

- **frontend-manage:** fix line height issues and remove ctrl c combination for code formatting ([aea2b2e](https://github.com/uzh-bf/klicker-uzh/commit/aea2b2e672c9ca1fc734dc1bcdf7d0d33ac392ce))
- lockfile maintenance ([b8b5706](https://github.com/uzh-bf/klicker-uzh/commit/b8b5706c10cad0f53ae3ca4824d22ce42603b8db))
- **packages/prisma:** update seed commands ([db1c19f](https://github.com/uzh-bf/klicker-uzh/commit/db1c19f0c18f447074618a1c88c9481c120f02d2))
- seed update ([77fceaf](https://github.com/uzh-bf/klicker-uzh/commit/77fceafcf19c789178997003510ae9c32dfbf99e))

## [2.0.0-alpha.72](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.71...v2.0.0-alpha.72) (2022-10-23)

### Other

- **apps/backend-response-processor:** assert that redis is available ([0fdacad](https://github.com/uzh-bf/klicker-uzh/commit/0fdacad8c838651a6779a200fe1e19f76f6c027d))
- **apps/backend-response-processor:** remove ping function ([9736c14](https://github.com/uzh-bf/klicker-uzh/commit/9736c1453621b2b1d8d6c5bd491dabb8dcff6204))

## [2.0.0-alpha.71](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.70...v2.0.0-alpha.71) (2022-10-23)

### Bug Fixes

- **apps/backend-response\*:** use cross-env to not fail windows build in GH actions ([f4c15cf](https://github.com/uzh-bf/klicker-uzh/commit/f4c15cf5073f19b3e937a6eedf7641f732de56cf))
- **apps/backend-responses:** install tsup in dev mode ([c83f296](https://github.com/uzh-bf/klicker-uzh/commit/c83f296a0563200e07f176b2f3110053f8258869))
- remove .ts from funcignore ([b738a4f](https://github.com/uzh-bf/klicker-uzh/commit/b738a4f22000865472e529318d25cfee0a49fead))

### Other

- **packages/prisma:** seed update ([4c3678b](https://github.com/uzh-bf/klicker-uzh/commit/4c3678bef8930ec9db74c06f60aa225313145ec1))

## [2.0.0-alpha.70](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.69...v2.0.0-alpha.70) (2022-10-23)

### Features

- refactor response inflow to queue-based processing ([#2978](https://github.com/uzh-bf/klicker-uzh/issues/2978)) ([6a6aa3f](https://github.com/uzh-bf/klicker-uzh/commit/6a6aa3f103663b4cc82c68584ddb185fc97df43a))

### Bug Fixes

- **apps/backend-response-processor:** add app setting binding for dynamic queue name ([2440bf3](https://github.com/uzh-bf/klicker-uzh/commit/2440bf36659dac41c61e27e3f714b43d3787093c))
- **apps/backend-response-processor:** ensure that jsonwebtoken is installed ([4f9a82d](https://github.com/uzh-bf/klicker-uzh/commit/4f9a82d2c769db8717d524ed8de9b9a6797c0afe))
- **apps/backend-responses:** remove out binding ([8b9ca52](https://github.com/uzh-bf/klicker-uzh/commit/8b9ca52bed0b652ad4a3df9cab1ed12d5afdf361))
- **apps/frontend-pwa:** update layouts on leaderboard ([af8e1b0](https://github.com/uzh-bf/klicker-uzh/commit/af8e1b094bdf7bebd50d00197e722931bd47fbda))
- naming of backend response processor function in workflow ([6f24482](https://github.com/uzh-bf/klicker-uzh/commit/6f2448214bb2cdcede2546fe61fb7a97c5cd737f))
- update deploy for qa response-processor function ([4eb8313](https://github.com/uzh-bf/klicker-uzh/commit/4eb8313ebdb67b34b2ee9b8b116f5ad551876791))

### Enhancements

- improve response queue logic ([85f35c8](https://github.com/uzh-bf/klicker-uzh/commit/85f35c85b22687ff53e7aeba47aba9e3bde6338c))

### Other

- **apps/backend-response-processor:** add ping trigger for uptime ([f42e4a6](https://github.com/uzh-bf/klicker-uzh/commit/f42e4a6be1f882f46981ce87eb0705c199bba277))
- deployment of alpha 69 ([573e7ea](https://github.com/uzh-bf/klicker-uzh/commit/573e7ea5fb9df7648e76693f915e2cb41fd559e7))
- lockfile maintenance ([2355bd2](https://github.com/uzh-bf/klicker-uzh/commit/2355bd2089e2bb8fb55cc84b10018ebc4c8c45eb))
- lockfile maintenance ([047b777](https://github.com/uzh-bf/klicker-uzh/commit/047b777fd8d5f8a415ea5d41a4023af4bd423298))
- migrate azure functions to tsup ([9d2ef06](https://github.com/uzh-bf/klicker-uzh/commit/9d2ef06d3eb57eb1ef3c719d9cac7d3ebd3ca618))
- **packages/graphql:** microlearning bf1 week 5 ([9dea526](https://github.com/uzh-bf/klicker-uzh/commit/9dea526bba0886fc52ad8d1ec0f44ae4e0283d1b))
- **packages/prisma:** add migration for question response details ([ebd11af](https://github.com/uzh-bf/klicker-uzh/commit/ebd11af7a8c8741dd0623615c25627ca0b0d9307))
- **packages/prisma:** update prisma interactions to enforce correct .env files per environment ([30efcbf](https://github.com/uzh-bf/klicker-uzh/commit/30efcbf0eac89fa2d22078d8cf45344668d17dc4))
- seed update ([467392d](https://github.com/uzh-bf/klicker-uzh/commit/467392dacf31b2596ce8cfb46f49d38c2d17bc77))

## [2.0.0-alpha.69](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.68...v2.0.0-alpha.69) (2022-10-18)

### Bug Fixes

- update build structure for shared-components ([2f37e43](https://github.com/uzh-bf/klicker-uzh/commit/2f37e43363757ff97cc43ab20a7b38379dc375ef))

## [2.0.0-alpha.68](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.67...v2.0.0-alpha.68) (2022-10-18)

### Features

- add question pool and manipulation capabilities ([#2913](https://github.com/uzh-bf/klicker-uzh/issues/2913)) ([6013cd8](https://github.com/uzh-bf/klicker-uzh/commit/6013cd868d120d33e060afcfe636b085c66c0b13))

### Other

- **deploy/env-prod:** update production deployment with apha 67 ([cc7b65b](https://github.com/uzh-bf/klicker-uzh/commit/cc7b65b74ca17745faa738183573fdf7dc54a2d6))

## [2.0.0-alpha.67](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.66...v2.0.0-alpha.67) (2022-10-18)

### Bug Fixes

- remove question type import ([3f75d49](https://github.com/uzh-bf/klicker-uzh/commit/3f75d49a80cdf59b891908f247c0c98a0ffd14dd))

### Other

- **deploy:** upgrade production environment ([529e372](https://github.com/uzh-bf/klicker-uzh/commit/529e3720254016099668df6e6e2af6eb2c11bc8a))
- lockfile maintenance ([be74335](https://github.com/uzh-bf/klicker-uzh/commit/be74335638c633d8859b9aa09d4dda5fea54cc2b))
- **packages/prisma:** update seed commands ([6f4ab09](https://github.com/uzh-bf/klicker-uzh/commit/6f4ab0989bd3d0bf2d49374348074f85d5eebdfa))
- seed update ([47ebf52](https://github.com/uzh-bf/klicker-uzh/commit/47ebf52c7a6ab21eaa4b3beb5d49137691737c3c))
- seed update ([21e13b4](https://github.com/uzh-bf/klicker-uzh/commit/21e13b460c10790d5a8187f84b114152916fbaf9))
- seed update ([420f28d](https://github.com/uzh-bf/klicker-uzh/commit/420f28d7dea17957d79269658ec9be467301605b))
- seed update ([be0b377](https://github.com/uzh-bf/klicker-uzh/commit/be0b377141298be0e0c7b3b042c4362ec8038fa8))
- seed update ([4559942](https://github.com/uzh-bf/klicker-uzh/commit/4559942939a990e89e4bffb2c9c2967133b7c855))
- update seed with test data ([95f7f2a](https://github.com/uzh-bf/klicker-uzh/commit/95f7f2ad4494a19ca1c1421fca31227fdb89856a))

### Enhancements

- **apps/frontend-pwa:** new group visualization ([0808419](https://github.com/uzh-bf/klicker-uzh/commit/08084198a139782513a91e4430b90fd916e911ea))

## [2.0.0-alpha.66](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.65...v2.0.0-alpha.66) (2022-10-09)

### Bug Fixes

- **deploy:** ensure that cron schedule is quoted ([eaf3b04](https://github.com/uzh-bf/klicker-uzh/commit/eaf3b048cf3e6b912704a13c2cf4e3c17613dc56))
- **packages/graphql:** ensure that singleplayer groups get zero points for members ([4a87a82](https://github.com/uzh-bf/klicker-uzh/commit/4a87a826543d98cddcf11ba5c45998bc040ba330))

### Enhancements

- **deploy:** dynamic cron schedules in chart ([be94751](https://github.com/uzh-bf/klicker-uzh/commit/be9475104ffb197e2eccfa4d03433280187d019e))

### Other

- **deploy:** update production deployment ([8641cbf](https://github.com/uzh-bf/klicker-uzh/commit/8641cbff848bdb8954ae461744bc76034e5e2231))

## [2.0.0-alpha.65](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.64...v2.0.0-alpha.65) (2022-10-09)

### Bug Fixes

- **deploy:** use args for the curl container ([167d026](https://github.com/uzh-bf/klicker-uzh/commit/167d026f7ba7def7ac84852440925516bc3eacff))
- **packages/graphql:** ensure the matching leaderboard is used in average group score computation ([7243ce0](https://github.com/uzh-bf/klicker-uzh/commit/7243ce0cac6ada8af53f977ae3fd0e139fad11b6))

### Enhancements

- **apps/frontend-pwa:** improve group and leaderboard display ([06ad275](https://github.com/uzh-bf/klicker-uzh/commit/06ad2750c800a3ced1fba0c030b353c4e156af89))

### Other

- **deploy:** add heartbeats for group scores ([a896fba](https://github.com/uzh-bf/klicker-uzh/commit/a896fba370baa809a851e65fb1f9a6bc0ae36fad))

## [2.0.0-alpha.64](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.63...v2.0.0-alpha.64) (2022-10-09)

### Enhancements

- improve groups logic with average score cronjob ([#2955](https://github.com/uzh-bf/klicker-uzh/issues/2955)) ([4d86e60](https://github.com/uzh-bf/klicker-uzh/commit/4d86e60a769e08baea65e3bd43f93bbb4aa4cd41))

## [2.0.0-alpha.63](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.62...v2.0.0-alpha.63) (2022-10-08)

### Features

- participant groups and leaderboards ([#2905](https://github.com/uzh-bf/klicker-uzh/issues/2905)) ([0833cca](https://github.com/uzh-bf/klicker-uzh/commit/0833cca54fe2945bf33b55da26fd1465997d7b5d))

### Other

- final seed update for AMI week 3 ([02d6177](https://github.com/uzh-bf/klicker-uzh/commit/02d6177db91160fbfbbcee3f872926829d9b22cb))
- lockfile maintenance ([478ab07](https://github.com/uzh-bf/klicker-uzh/commit/478ab07f94a8504c56afe868e6df259d24dc63e5))
- **packages/graphql:** add npm script for push send ([63fd7be](https://github.com/uzh-bf/klicker-uzh/commit/63fd7beaaeb3787080f300f0bddefe97a13212db))
- seed update ([0d7fec6](https://github.com/uzh-bf/klicker-uzh/commit/0d7fec6c9834df7fa898bd13cb4604af5f3e6aff))
- seed update ([c9719fc](https://github.com/uzh-bf/klicker-uzh/commit/c9719fc81c210c4bdf38f5d282b92fa8d7fe913e))
- seed update ([0c31291](https://github.com/uzh-bf/klicker-uzh/commit/0c3129163257bc86f53ef510ef17c8627b4ed306))
- seed update ([d51af43](https://github.com/uzh-bf/klicker-uzh/commit/d51af438dacf72f1e2f32eed69e19c2b9fcf312b))
- seed update ([b0a9ded](https://github.com/uzh-bf/klicker-uzh/commit/b0a9ded595b45ff27118fce9629c8cd2129451ba))
- seed update ([a22b5f3](https://github.com/uzh-bf/klicker-uzh/commit/a22b5f306843c6e1db76154c5b031916f69a800a))
- seed update ([f5b88b1](https://github.com/uzh-bf/klicker-uzh/commit/f5b88b11843cd21bf05ba2e2cadc2f9a4c0741e3))
- update seed ([5dee789](https://github.com/uzh-bf/klicker-uzh/commit/5dee7899391fadfd131c4df0f9e26f5a1f572f64))

## [2.0.0-alpha.62](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.61...v2.0.0-alpha.62) (2022-09-29)

### Other

- disable sentry in frontends for now ([974641a](https://github.com/uzh-bf/klicker-uzh/commit/974641a8e6dc45611cff48e947ac30e1b4096379))

## [2.0.0-alpha.61](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.60...v2.0.0-alpha.61) (2022-09-29)

### Features

- **frontend-manage:** readd filtering possibilities for feedback section ([#2922](https://github.com/uzh-bf/klicker-uzh/issues/2922)) ([5ba37ee](https://github.com/uzh-bf/klicker-uzh/commit/5ba37ee23d719a658ee7fa61a97d2003364e8820))

### Bug Fixes

- **apps/frontend-pwa:** participant token before redirect on join page ([846b2f0](https://github.com/uzh-bf/klicker-uzh/commit/846b2f0aa638af06a32d4e3a90d3e3761efd3834))

### Deployment

- add sentry config to deployments ([b848476](https://github.com/uzh-bf/klicker-uzh/commit/b848476e9d220de44418cd85f78ef4c734550677))

### Other

- **apps/frontend-manage:** basic sentry setup ([2bf09c6](https://github.com/uzh-bf/klicker-uzh/commit/2bf09c6c41e2e65d8cb2830a4d70535818d90c1f))
- **apps/frontend-pwa:** basic sentry setup ([f487be5](https://github.com/uzh-bf/klicker-uzh/commit/f487be5a572271e25754bab58c7dde8941cf0579))
- **packages/graphql:** improve push sending util to loop through subscriptions ([6d9eb3b](https://github.com/uzh-bf/klicker-uzh/commit/6d9eb3b7382ca74411febc0ba7aaea041697ec4f))
- **packages/prisma:** update seed ([8ff3830](https://github.com/uzh-bf/klicker-uzh/commit/8ff3830100735642781cad53def84619b04a043d))
- submodule seed update ([a1c6297](https://github.com/uzh-bf/klicker-uzh/commit/a1c629759e4c5bda383d9a0026f2c1fe7872bbf3))
- upgrade deployed version ([fa9a440](https://github.com/uzh-bf/klicker-uzh/commit/fa9a44090c1a3f8f51773ebe35ecdb30c4d257de))

### Enhancements

- **apps/frontend-manage:** add evaluation link to a session ([73b70a4](https://github.com/uzh-bf/klicker-uzh/commit/73b70a465641d2efba5bb24547b7be670e57f938))
- rework of navigation on session evaluation, improve coloring of charts ([#2936](https://github.com/uzh-bf/klicker-uzh/issues/2936)) ([86e5401](https://github.com/uzh-bf/klicker-uzh/commit/86e5401aa6158cdaef0e0b376de571ca7cdc0aec))

## [2.0.0-alpha.60](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.59...v2.0.0-alpha.60) (2022-09-26)

### Other

- **packages/graphql:** rebuild generated artifacts ([98954ea](https://github.com/uzh-bf/klicker-uzh/commit/98954eaacad0032a151b4b123bb1b7705eeb805e))

### Enhancements

- basic evaluation page for SC ([7a7a6db](https://github.com/uzh-bf/klicker-uzh/commit/7a7a6db13fa3dc0de69d4e9eb5d50bd02b27bb3d))

## [2.0.0-alpha.59](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.58...v2.0.0-alpha.59) (2022-09-25)

### Features

- graphql subscriptions for feedbacks with websockets ([#2912](https://github.com/uzh-bf/klicker-uzh/issues/2912)) ([5c50541](https://github.com/uzh-bf/klicker-uzh/commit/5c50541fb51124361f66d4958b13cb2ecbacb2e3))

### Deployment

- add rollout scripts for container restart ([50b8dfd](https://github.com/uzh-bf/klicker-uzh/commit/50b8dfd0d681be0b8e66b44e27d9976294b3d042))
- use app version for sentry release, add DEBUG env value for backend ([8ed0441](https://github.com/uzh-bf/klicker-uzh/commit/8ed0441000d1fbf66ee6f80591a6b4b32c032966))

### Other

- **apps/backend-docker:** add DEBUG to disable error masking ([9ba8684](https://github.com/uzh-bf/klicker-uzh/commit/9ba8684a329d7fcc552e83ea39b90ad3a675cd96))
- **apps/backend-docker:** disable sentry envelop plugin for now ([e8e84f3](https://github.com/uzh-bf/klicker-uzh/commit/e8e84f3de9ef7133c7876eafeaab8f8860c01072))
- lockfile maintenance ([aab69aa](https://github.com/uzh-bf/klicker-uzh/commit/aab69aa702536e5132e81fa092e3b2d458a7b673))
- **packages/prisma:** add initial migration based on qa/prod db state ([d07f2c0](https://github.com/uzh-bf/klicker-uzh/commit/d07f2c02a917c0dbd24521e632f18e71ff0bb7b7))
- **packages/prisma:** ensure that migrate reset runs the seeds afterwards ([07d8539](https://github.com/uzh-bf/klicker-uzh/commit/07d85391dd71393453b8484928087b2463fb38f6))
- remove migrations ([98c6a08](https://github.com/uzh-bf/klicker-uzh/commit/98c6a08d9d0edacfce0b83b21e822b37c768152a))

## [2.0.0-alpha.58](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.57...v2.0.0-alpha.58) (2022-09-25)

### Bug Fixes

- **apps/frontend-pwa:** ensure negative numbers can be entered for numerical questions ([db7d147](https://github.com/uzh-bf/klicker-uzh/commit/db7d147c2dfe3f6144d06606d2de0aa9fcfcaaf7))
- enable retry link in PWA to allow for SSE after initial failure ([#2911](https://github.com/uzh-bf/klicker-uzh/issues/2911)) ([93b1e60](https://github.com/uzh-bf/klicker-uzh/commit/93b1e6080ed0cc566526da2d770e0ba6517c7af6))

### Deployment

- move vercel dev deployments to workflow drafts (disable) ([f27c724](https://github.com/uzh-bf/klicker-uzh/commit/f27c724a94690606ad509602601ae378a2c065b2))

### Other

- add priority classname to deployments, add empty AMI micro rep to seed ([10a9532](https://github.com/uzh-bf/klicker-uzh/commit/10a9532b1116c0eed8e8251f16feb1c67d23c094))
- add submodule for seeding ([c3c5ca8](https://github.com/uzh-bf/klicker-uzh/commit/c3c5ca8df75cb16985d8261c991c1a07767db905))
- evaluate yoga link ([277a51e](https://github.com/uzh-bf/klicker-uzh/commit/277a51e92ece3b832dfd2fc541ee9c51a864ad62))
- lockfile maintenance ([620a7d0](https://github.com/uzh-bf/klicker-uzh/commit/620a7d0cb5cd0a9ac8d510121a082d63ba8ae09a))
- **packages/prisma:** add seed for AMI lecture ([0ecd4f4](https://github.com/uzh-bf/klicker-uzh/commit/0ecd4f489cf567512a02127a0a16b983f136907d))
- update dependabot config ([a459bd9](https://github.com/uzh-bf/klicker-uzh/commit/a459bd9e4b7c9cb7c9f33bb75ca92df65a0b70e0))
- update seed submodule ([d64458c](https://github.com/uzh-bf/klicker-uzh/commit/d64458c0b56afada20f7ca947ff365528bfe33c7))
- update seed submodule ([e9c465b](https://github.com/uzh-bf/klicker-uzh/commit/e9c465be06f33e7b9fbc5a61fb46aa53a4260ab0))

## [2.0.0-alpha.57](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.56...v2.0.0-alpha.57) (2022-09-24)

### Deployment

- use redis master as a caching connection ([6c8e61a](https://github.com/uzh-bf/klicker-uzh/commit/6c8e61a84058888ee4c0f808e6709ce24152bc8d))

### Enhancements

- **frontend-\*:** improve header and tab title naming, upgrade next to 12.3.1 ([8b2044b](https://github.com/uzh-bf/klicker-uzh/commit/8b2044b8365068062bab352dc5bb4d05e0d9308e))
- **packages/prisma:** improve upsertion of existing elements, extend seed for BF1 and AMI ([caf454a](https://github.com/uzh-bf/klicker-uzh/commit/caf454ac34fcb5f96329d042fad06df3b57e3d65))

## [2.0.0-alpha.56](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.55...v2.0.0-alpha.56) (2022-09-22)

### Features

- session leaderboards and evaluation, subscriptions ([#2894](https://github.com/uzh-bf/klicker-uzh/issues/2894)) ([e06a59d](https://github.com/uzh-bf/klicker-uzh/commit/e06a59d7413d4d5bc163264cd56cbd708dada2c6))

### Bug Fixes

- **apps/frontend-pwa:** only show profile creation button if logged in ([eaf9e4a](https://github.com/uzh-bf/klicker-uzh/commit/eaf9e4a46f9a9efcb0d320e82f5b21d61c2bded7))

### Deployment

- update chart for redis and sentry ([09a3f61](https://github.com/uzh-bf/klicker-uzh/commit/09a3f618a40891f3250527d3e183f11c8d93b091))

### Enhancements

- **packages/prisma:** add order for blocks and instances ([31cdb3c](https://github.com/uzh-bf/klicker-uzh/commit/31cdb3c86f8ffe5f5d9e6ce5632227bb803f5fc4))

### Other

- add version update for chart v2 version ([00f70f2](https://github.com/uzh-bf/klicker-uzh/commit/00f70f2f2ebc12688863069eb013c4f590112c0c))
- **apps/frontend-pwa:** stubs for group join and group create ([c25c522](https://github.com/uzh-bf/klicker-uzh/commit/c25c522899ebcc9d35186ebb87f1640408c1eb7a))
- **packages/prisma:** add AMI color ([8794ea6](https://github.com/uzh-bf/klicker-uzh/commit/8794ea6ade70dab817a0ef10cd168aeefe12d91c))
- seed updates ([5524ed7](https://github.com/uzh-bf/klicker-uzh/commit/5524ed7f81e30479b9a2c905f5c618028cddb3b3))
- update AMI seed for first question set ([#2896](https://github.com/uzh-bf/klicker-uzh/issues/2896)) ([66dcee0](https://github.com/uzh-bf/klicker-uzh/commit/66dcee034a18323a393651a4d4c75252e5fbf401))

## [2.0.0-alpha.55](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.54...v2.0.0-alpha.55) (2022-09-20)

### Bug Fixes

- show all participations (not only active), show all leaderboard entries ([9206cb1](https://github.com/uzh-bf/klicker-uzh/commit/9206cb1fe907051dafaf02d3652c7644634c1790))

### Other

- **packages/prisma:** update seed ([387d237](https://github.com/uzh-bf/klicker-uzh/commit/387d23777626c4f9d938f8eaaead25501815b647))

## [2.0.0-alpha.54](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.53...v2.0.0-alpha.54) (2022-09-20)

### Other

- lockfile maintenance ([3309ed9](https://github.com/uzh-bf/klicker-uzh/commit/3309ed90b0511fda8171c213332c39b098cc5273))

## [2.0.0-alpha.53](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.52...v2.0.0-alpha.53) (2022-09-20)

### Other

- **apps/backend-docker:** ensure SENTRY env variables are read implicitly ([3529e82](https://github.com/uzh-bf/klicker-uzh/commit/3529e8253a506435891e7ab6282d10e8fa49d25f))

## [2.0.0-alpha.52](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.51...v2.0.0-alpha.52) (2022-09-20)

### Enhancements

- **apps/backend-docker:** setup sentry with envelop integration ([b9abfd2](https://github.com/uzh-bf/klicker-uzh/commit/b9abfd29e8d27e008c1ee4dd6c94386d989e5f00))

## [2.0.0-alpha.51](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.50...v2.0.0-alpha.51) (2022-09-20)

### Enhancements

- improve layout of formulas in feedbacks ([d4b7ac1](https://github.com/uzh-bf/klicker-uzh/commit/d4b7ac1759144104c43ee5e36770227ee3ab2824))

## [2.0.0-alpha.50](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.49...v2.0.0-alpha.50) (2022-09-20)

### Bug Fixes

- **apps/frontend-pwa:** show self entry on leaderboard even when not included ([feefaee](https://github.com/uzh-bf/klicker-uzh/commit/feefaee38eb444f19e0c5a54ff0f8f15552f82d7))

### Deployment

- setup local redis cache for the QA environment ([0ac8855](https://github.com/uzh-bf/klicker-uzh/commit/0ac88552bfb7e4d2469d535b8fb4b9480b93d64b))

### Enhancements

- **packages/graphql:** return the participant id on leaderboard entries ([3b2fbac](https://github.com/uzh-bf/klicker-uzh/commit/3b2fbac52bb696ffd5d94e3812b657e6cd593e28))
- **packages/prisma:** add question instance type ([32ca9b3](https://github.com/uzh-bf/klicker-uzh/commit/32ca9b302b7738cec9249b9756ed59102fabf96c))

### Other

- lockfile maintenance ([f052e83](https://github.com/uzh-bf/klicker-uzh/commit/f052e832d6e84f935061caf70c216048d32de2b1))
- lockfile maintenance ([4bab93f](https://github.com/uzh-bf/klicker-uzh/commit/4bab93f1bc32e518fb9169a211358115ccff02b2))

## [2.0.0-alpha.49](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.48...v2.0.0-alpha.49) (2022-09-20)

### Bug Fixes

- **apps/frontend-pwa:** issue in courseID index ([1727795](https://github.com/uzh-bf/klicker-uzh/commit/17277955ec018882f7e86338ac4af8ec87a438be))

### Other

- move frontend .env to klicker.uzh.ch ([b12d7b8](https://github.com/uzh-bf/klicker-uzh/commit/b12d7b8be6cf0623931f5c768595a7590e599d0a))
- update BF seed for micro testing ([63a9264](https://github.com/uzh-bf/klicker-uzh/commit/63a92640e6658b0debfbdd74c4883eb446164405))

## [2.0.0-alpha.48](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.47...v2.0.0-alpha.48) (2022-09-19)

### Other

- add templates for SC and KPRIM ([144898f](https://github.com/uzh-bf/klicker-uzh/commit/144898ffe3dad0b256c1d3715bb85a12464cfe11))
- lockfile maintenance ([cb79507](https://github.com/uzh-bf/klicker-uzh/commit/cb79507a9b348802fc94868dedda18d3c52f23bf))
- **packages/graphql:** prepare basic web push example script ([9bd480d](https://github.com/uzh-bf/klicker-uzh/commit/9bd480dfdc2f6d10396acd7bc42062ac9c698833))

### Enhancements

- **apps/frontend-pwa:** improve layout across micro session and learning element, improve consistency, add markdown for feedbacks on options ([88afc13](https://github.com/uzh-bf/klicker-uzh/commit/88afc13982e5499d31bb28847183fd8be5e7f6ce))
- mark micro sessions as completed, show evaluation screen ([40922be](https://github.com/uzh-bf/klicker-uzh/commit/40922be4c8d5fd228a266c35d77cf3c100f0b89b))

## [2.0.0-alpha.47](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.46...v2.0.0-alpha.47) (2022-09-19)

### Bug Fixes

- **apps/backend-docker:** finalize sorting logic for leaderboard ([e0490cf](https://github.com/uzh-bf/klicker-uzh/commit/e0490cfe6d7a76567db513f4cc8b430e46075c19))

## [2.0.0-alpha.46](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.45...v2.0.0-alpha.46) (2022-09-19)

### Enhancements

- improve leaderboard logic for removal of self on leave ([82cf837](https://github.com/uzh-bf/klicker-uzh/commit/82cf8372f97565fe4a05b577c791a80deefb5f32))

## [2.0.0-alpha.45](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.44...v2.0.0-alpha.45) (2022-09-19)

### Bug Fixes

- **apps/frontend-pwa:** ensure a message is displayed on the learning element evaluation ([3772295](https://github.com/uzh-bf/klicker-uzh/commit/3772295837b88ddae30dd979d033eba0f784d0a6))

## [2.0.0-alpha.44](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.43...v2.0.0-alpha.44) (2022-09-19)

### Bug Fixes

- **apps/backend-docker:** evaluate ARG ENV approach for NODE_ENV ([b09dbf4](https://github.com/uzh-bf/klicker-uzh/commit/b09dbf4f680fb8832351c245e74eb66d0e499c93))
- ensure leaderboard entries are not cached ([8f72ea8](https://github.com/uzh-bf/klicker-uzh/commit/8f72ea8c0d68b11eb296238530e413c5d0d10c20))
- use dynamic start url redirect ([f90e585](https://github.com/uzh-bf/klicker-uzh/commit/f90e585d5d622225293a25a94360f6ce8af3323c))

### Other

- release update ([7a47e50](https://github.com/uzh-bf/klicker-uzh/commit/7a47e5095c0023618136b1edeebd7645d4308789))

### Enhancements

- quick wins and sorting of leaderboard ([dc6099f](https://github.com/uzh-bf/klicker-uzh/commit/dc6099f28eadc2471d62796cfb414c5cc2a73de1))

## [2.0.0-alpha.43](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.42...v2.0.0-alpha.43) (2022-09-19)

### Bug Fixes

- **apps/frontend-pwa:** ensure that participation can be undefined ([7226eee](https://github.com/uzh-bf/klicker-uzh/commit/7226eeee4d30ca03271348cfbc2b59fe5feb418b))
- **apps/frontend-pwa:** use placeholder svg avatar from s3 ([1ab3069](https://github.com/uzh-bf/klicker-uzh/commit/1ab3069ef3bdc9d76cc6d71cb5aee30a03659350))

### Other

- **packages/prisma:** rename BF1 stuff to BFI ([6c896dd](https://github.com/uzh-bf/klicker-uzh/commit/6c896ddf61ee5d6c292d83cc969742ddbbdcd785))

### Deployment

- update params for deployments of v2 ([9778d7e](https://github.com/uzh-bf/klicker-uzh/commit/9778d7e5a52ed99a0dc51a306801cbf89b118b41))

## [2.0.0-alpha.42](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.41...v2.0.0-alpha.42) (2022-09-18)

### Other

- lockfile maintenance ([84c6a09](https://github.com/uzh-bf/klicker-uzh/commit/84c6a095c529125291c71d8cbcf599b6ea639d40))

### Enhancements

- **apps/frontend-pwa:** extend leaderboard for real data ([8a0a63e](https://github.com/uzh-bf/klicker-uzh/commit/8a0a63ec4c0bd2717f5968e41a2e289ca3f74e70))
- **packages/graphql:** implement logic for leaderboard ([810dcfd](https://github.com/uzh-bf/klicker-uzh/commit/810dcfd4126d33395d93c9b65f754d5302ec9090))

## [2.0.0-alpha.41](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.40...v2.0.0-alpha.41) (2022-09-18)

### Features

- **packages/graphql:** implement logic for points award in learning elements ([122b501](https://github.com/uzh-bf/klicker-uzh/commit/122b5011d1b927ab8d3a87172177575132894841))

### Bug Fixes

- **apps/backend-docker:** ensure that self query is public, update caching logic ([dd5899c](https://github.com/uzh-bf/klicker-uzh/commit/dd5899c6b9f9de1889303601c393e1df3db82e2c))

### Deployment

- build docker backend on tags ([b38c43b](https://github.com/uzh-bf/klicker-uzh/commit/b38c43b6c2211220729136790d94a73fd99a39c6))

### Enhancements

- **apps/frontend-pwa:** add initial display of points awarded ([d10e521](https://github.com/uzh-bf/klicker-uzh/commit/d10e521bf05f35c925748c30fb46d5fef208c6a7))
- **packages/prisma:** add lastAwardedAt timestamp for question responses ([3fe6f33](https://github.com/uzh-bf/klicker-uzh/commit/3fe6f33b11e856a148c9980f9c2977e3de06c575))
- **packages/prisma:** improve data model for points logic ([4cb5a18](https://github.com/uzh-bf/klicker-uzh/commit/4cb5a18c8c3a96e6c5d791b017f3e54a27390754))

## [2.0.0-alpha.40](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.39...v2.0.0-alpha.40) (2022-09-18)

### Bug Fixes

- add sameSite none to cookies ([204f02c](https://github.com/uzh-bf/klicker-uzh/commit/204f02cfcf90f65607638ec5282012eca9293c2e))
- **apps/frontend-pwa:** ensure window is used from optional global ([a037f68](https://github.com/uzh-bf/klicker-uzh/commit/a037f68135cd1a5b763b50d3da7101c6dc72fb05))

## [2.0.0-alpha.39](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.38...v2.0.0-alpha.39) (2022-09-18)

### Enhancements

- **apps/frontend-pwa:** profile update and dynamic redirect if avatar is unset, hide buttons when in frames ([70e9de5](https://github.com/uzh-bf/klicker-uzh/commit/70e9de5c7e1d9a585cee8177368eadc234639152))
- **packages/graphql:** basic password update via profile ([32637c1](https://github.com/uzh-bf/klicker-uzh/commit/32637c1ffec62ae3e02555fd9e002d0b5a1170fb))

## [2.0.0-alpha.38](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.37...v2.0.0-alpha.38) (2022-09-18)

### Bug Fixes

- **apps/frontend-\*:** use status code for server side redirects ([d1732d3](https://github.com/uzh-bf/klicker-uzh/commit/d1732d3cbff71edaacd5de9674869360e1dbfb91))

## [2.0.0-alpha.37](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.36...v2.0.0-alpha.37) (2022-09-18)

### Other

- cleanup docker files, add docker compose for frontends ([5e7d624](https://github.com/uzh-bf/klicker-uzh/commit/5e7d624b707fd991b28b2691d6cfb9ed05d34f9c))
- lockfile maintenance ([49ea727](https://github.com/uzh-bf/klicker-uzh/commit/49ea727b5bc4deb6d36a5c9cebca57b69607372b))

### Enhancements

- **apps/frontend-manage:** disable compression on nextjs side, add modularize imports for ramda ([2746172](https://github.com/uzh-bf/klicker-uzh/commit/2746172827375cfa18131f24c58193dbd42a1c36))
- **apps/frontend-pwa:** improve LTI flow with welcome page redirect, APP_SECRET from process.env ([4508000](https://github.com/uzh-bf/klicker-uzh/commit/4508000e25bebb5c415a4d1b695538463fbe12fa))
- **packages/prisma:** add cascade delete on push subscription ([7daf62e](https://github.com/uzh-bf/klicker-uzh/commit/7daf62ea9e3b0f94b86442462b1732b7466ef6ac))
- rework docker-based deployment approach with build arguments and SSR api urls ([a76f0ca](https://github.com/uzh-bf/klicker-uzh/commit/a76f0ca4d7f3efef2421c0cb27750f66fbc81553))

## [2.0.0-alpha.36](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.35...v2.0.0-alpha.36) (2022-09-18)

### Bug Fixes

- **packages/graphql:** fix type issues and add logging in LTI participant ([d224352](https://github.com/uzh-bf/klicker-uzh/commit/d2243526a572e28e82a4c146e812a8547494cb9d))

### Deployment

- add basic rollout script for QA environment ([746e4f9](https://github.com/uzh-bf/klicker-uzh/commit/746e4f9209fc266759c52ab52ec29db74eab47ff))

### Other

- add prettierrc in all directories, remove design system dependency ([f9154bd](https://github.com/uzh-bf/klicker-uzh/commit/f9154bde3e53fc69d7a78c4266fe1b1b7d9a940d))
- lockfile maintenance ([5258d6c](https://github.com/uzh-bf/klicker-uzh/commit/5258d6c60d0efeb8c100cbe5dbe722c505a8a13e))
- modify prettierrc in markdown package for cjs, reformat everything ([31648ce](https://github.com/uzh-bf/klicker-uzh/commit/31648ce7cb9d9434b6a7b751e97aa7cce29b2241))
- move seeding to the prisma package ([ad02533](https://github.com/uzh-bf/klicker-uzh/commit/ad02533b27d259d738ae6fbd27cd129a4f2aaaac))
- **packages/prisma:** update seed for learning elements (module 2) ([8059a35](https://github.com/uzh-bf/klicker-uzh/commit/8059a359818ac62a88241f3106d94b80da7ffd83))

## [2.0.0-alpha.35](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.34...v2.0.0-alpha.35) (2022-09-18)

### Bug Fixes

- **apps/frontend-pwa:** add clothing avatar options ([0d6e2ae](https://github.com/uzh-bf/klicker-uzh/commit/0d6e2ae685c7532b2b4200dc266e7ba8381124c4))
- **packages/graphql:** add option for avatar clothing ([eff19ab](https://github.com/uzh-bf/klicker-uzh/commit/eff19ab32d63d05c9395d5b29a7b6df0747d65bd))

### Other

- add linkTo for BF1 seeded sessions ([8192182](https://github.com/uzh-bf/klicker-uzh/commit/8192182129086781780a17bd01e4f285af963081))
- **apps/backend-docker:** add local dev mode ([28944f6](https://github.com/uzh-bf/klicker-uzh/commit/28944f64c29d7b2c177b7bd4ebb0d0f616554926))

### Enhancements

- **apps/frontend-pwa:** improve index page display, add error handlin in participant token fetcher ([e0dc902](https://github.com/uzh-bf/klicker-uzh/commit/e0dc902b5021987d81982e8dacbcf265fddddc27))
- **packages/graphql:** add linkTo and micro session start and end date to graphql schema ([258675b](https://github.com/uzh-bf/klicker-uzh/commit/258675b14cfac959f18c47f0561d96cd59dd911b))
- **packages/prisma:** add linkTo to datamodel of sessions ([b0dd219](https://github.com/uzh-bf/klicker-uzh/commit/b0dd219f2cf90eaf07ce89637c27a67a894d3400))

## [2.0.0-alpha.34](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.33...v2.0.0-alpha.34) (2022-09-18)

### Bug Fixes

- **apps/frontend-pwa:** ensure request from lti is passed correctly ([5132fcc](https://github.com/uzh-bf/klicker-uzh/commit/5132fcc9328eaa79b623b9563a96fc0a57c59139))

### Other

- move backend-sls workflows to drafts ([1820037](https://github.com/uzh-bf/klicker-uzh/commit/18200374ebfa09fa330ca05b56174c323f023919))
- reformat ([4fccddb](https://github.com/uzh-bf/klicker-uzh/commit/4fccddb53360dc7897a534d5fdf41cc51d12fa64))

## [2.0.0-alpha.33](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.32...v2.0.0-alpha.33) (2022-09-18)

### Bug Fixes

- **packages/graphql:** make everything in ParticipantLearningData optional ([cf2c47e](https://github.com/uzh-bf/klicker-uzh/commit/cf2c47e6b6e40d2b470f0e81f70b7266b17fbe8e))

### Other

- lockfile maintenance ([acb4039](https://github.com/uzh-bf/klicker-uzh/commit/acb40393ae4bb8f13e6cca99bbd925120e419a56))

### Deployment

- add extended config for production deployment with backend-docker ([0f243f9](https://github.com/uzh-bf/klicker-uzh/commit/0f243f9642ba6dbd92fd865ab62ed30800bd8926))

## [2.0.0-alpha.32](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.31...v2.0.0-alpha.32) (2022-09-18)

### Bug Fixes

- **apps/backend-docker:** ensure api is under /api/graphql ([e312b07](https://github.com/uzh-bf/klicker-uzh/commit/e312b078ae85ac062b88aa78491180749e3c3026))
- **apps/backend-responses:** add get to methods that should be handled ([66bde66](https://github.com/uzh-bf/klicker-uzh/commit/66bde66df7b94f7cbd9d69250d9c5e976b1ebaeb))
- **apps/backend-sls:** add get to methods that should be handled ([019eb2c](https://github.com/uzh-bf/klicker-uzh/commit/019eb2cf59c9efcb7bf07c4ee3cbda2bb14d1af6))

### Deployment

- **apps/backend-docker:** extend chart for v2 deployment with doppler-based config ([48cc293](https://github.com/uzh-bf/klicker-uzh/commit/48cc2935b6b2933d5a036b74d354733908c7aed8))

### Other

- add docker backend to docker-compose definition for local testing ([4e46b20](https://github.com/uzh-bf/klicker-uzh/commit/4e46b20b81776bc17a14060534f1586553d72627))
- **apps/backend-\*:** move singleton initializers out of handler function ([6467b67](https://github.com/uzh-bf/klicker-uzh/commit/6467b6799942a9d3aa23ac96f5da04358c3eb8bd))
- **apps/backend-docker:** add initial alternative backend with docker-based express ([811e5dc](https://github.com/uzh-bf/klicker-uzh/commit/811e5dce2243afac7deee8fef16274aef28b7b9b))
- **apps/backend-responses:** evaluate getRedis approach ([23b2dde](https://github.com/uzh-bf/klicker-uzh/commit/23b2dde58f9e97d32717c120488c15bb43d9770e))
- **apps/backend-sls:** add console logging in host.json ([ea63b19](https://github.com/uzh-bf/klicker-uzh/commit/ea63b198d7cf61324f7e0b4cc519d8dd42f6a2c1))
- **apps/backend-sls:** evaluate disabling all envelop plugins ([1378047](https://github.com/uzh-bf/klicker-uzh/commit/13780477d89786aa41b8953cdda88b2485c4525c))
- **apps/backend-sls:** investigate singleton-based approach for cached app ([c928123](https://github.com/uzh-bf/klicker-uzh/commit/c9281233c88973f05287cddc333300812948d289))
- **apps/backend-sls:** use only parser and validation cache and no redis response cache ([2ef84bf](https://github.com/uzh-bf/klicker-uzh/commit/2ef84bff2355565853675bda29955a8a78dbe56e))
- **packages/prisma:** switch to musl prisma client ([c41573a](https://github.com/uzh-bf/klicker-uzh/commit/c41573a852e35faf15db113569721a918678eb4f))

## [2.0.0-alpha.31](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.30...v2.0.0-alpha.31) (2022-09-17)

### Bug Fixes

- **apps/frontend-pwa:** always use chest as body type ([12b332e](https://github.com/uzh-bf/klicker-uzh/commit/12b332e1bdd3a85dbcf88aaef68190fe315d34e4))

### Deployment

- update tag for production deploy ([d7ba94d](https://github.com/uzh-bf/klicker-uzh/commit/d7ba94d01254eecec884a091e5e01b782ff01c6e))

### Other

- **apps/backend-sls:** improve tests with extended matchers ([222d6a7](https://github.com/uzh-bf/klicker-uzh/commit/222d6a777004c0f45e95ade5b02ef5aaaa1512be))
- **apps/frontend-pwa:** replace body with clothing in avatar generation script ([71b723b](https://github.com/uzh-bf/klicker-uzh/commit/71b723b872ccbb6ef1c5573de03c321ca858db24))
- lockfile maintenance ([ea0fe15](https://github.com/uzh-bf/klicker-uzh/commit/ea0fe150452be6e9be12639c542b390ba70e25df))

### Enhancements

- add JWT-based verification on LTI registration endpoint ([d1f9800](https://github.com/uzh-bf/klicker-uzh/commit/d1f98000b23c7a0e1a72927bc90f48d567f99927))
- **apps/backend-responses:** return 200 on GET to the add response endpoint ([40cbf04](https://github.com/uzh-bf/klicker-uzh/commit/40cbf047cce8d6c8f7b97f5b2d46cb74c4dcf241))
- **apps/backend-sls:** return 200 on GET to the add response endpoint ([d159ef9](https://github.com/uzh-bf/klicker-uzh/commit/d159ef9ef992140c962170b3db193e13bce87fa4))
- **apps/frontend-pwa:** improve page data fetching logic and use participant token in embeddable pages ([390b4e3](https://github.com/uzh-bf/klicker-uzh/commit/390b4e3eda9d830e07bbf76796340c798ca43c55))
- **packages/graphql:** improve logic for participant registration from LTI ([4da5ce0](https://github.com/uzh-bf/klicker-uzh/commit/4da5ce0428e993342882a196b3ddd0a6520239d9))

## [2.0.0-alpha.30](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.29...v2.0.0-alpha.30) (2022-09-17)

### Deployment

- add initial HPA for new prod deployment ([e04a2eb](https://github.com/uzh-bf/klicker-uzh/commit/e04a2ebba0e1a7edfbd6bc2fd83c107a162dd0ef))
- use double domains for production v2 deploy ([eda8b84](https://github.com/uzh-bf/klicker-uzh/commit/eda8b8471b76a9905099c95975f73195b7d8548d))

### Enhancements

- add dynamic redirect after login in PWA ([3cbce1c](https://github.com/uzh-bf/klicker-uzh/commit/3cbce1cbcaaf0284811e53255d5df39bbe4b1114))

## [2.0.0-alpha.29](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.28...v2.0.0-alpha.29) (2022-09-17)

### Deployment

- create separate actions workflow for production and qa images ([1cef351](https://github.com/uzh-bf/klicker-uzh/commit/1cef3514879d833530421c5e676556117b0fadfc))
- ensure that .env.qa in frontend-manage build action is renamed correctly ([4127e06](https://github.com/uzh-bf/klicker-uzh/commit/4127e06b128ead844210e09a5135ace8705955db))
- improve restrictions on when actions are run ([1c94b3a](https://github.com/uzh-bf/klicker-uzh/commit/1c94b3ac26a69e39e70337141872d067abcd8b59))

## [2.0.0-alpha.28](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.27...v2.0.0-alpha.28) (2022-09-17)

### Other

- **packages/graphql:** improve queries to ensure ids are included ([30d9819](https://github.com/uzh-bf/klicker-uzh/commit/30d981941264d7cbacb2579829847a249a49be54))

### Enhancements

- **apps/frontend-\*:** ensure all headers contain name, course name, color; update favicons ([ae6e68d](https://github.com/uzh-bf/klicker-uzh/commit/ae6e68d8caffb6de8927a6fa3b9379b40cd1579f))
- **apps/frontend-pwa:** improve PWA layout and ensure course color is displayed ([137a288](https://github.com/uzh-bf/klicker-uzh/commit/137a2882ac5893847310641cd629d0b0623b44c4))

## [2.0.0-alpha.27](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.26...v2.0.0-alpha.27) (2022-09-17)

### Bug Fixes

- **apps/frontend-pwa:** add vapid public key to env ([4ee31c0](https://github.com/uzh-bf/klicker-uzh/commit/4ee31c08420cdbb1c77e272b776543e178370473))
- **apps/frontend-pwa:** inject thesans font declarations and preload the fonts ([40bcd80](https://github.com/uzh-bf/klicker-uzh/commit/40bcd803be615cda5b0e85c3fa7d77dfdc1e08e8))

### Other

- **apps/backend-sls:** ensure seeded microlearning is active for testing ([12cc7f0](https://github.com/uzh-bf/klicker-uzh/commit/12cc7f03dbb41ed4003095e7b265ebcc79f01e3c))
- **apps/frontend-pwa:** hardcoded chest for avatar ([7be0a84](https://github.com/uzh-bf/klicker-uzh/commit/7be0a8435481194b22f654a6ebd1af3221db4bd8))
- lockfile maintenance ([ccde59c](https://github.com/uzh-bf/klicker-uzh/commit/ccde59cda4dedcdfb2670bf2e325147e10315e64))
- upgrade design system and reformat ([6a8ab48](https://github.com/uzh-bf/klicker-uzh/commit/6a8ab48ea9bdaf1757bf538a4174d150babcdaf7))

### Deployment

- **env-prod-v2:** create initial deployment config for production env ([b649c1c](https://github.com/uzh-bf/klicker-uzh/commit/b649c1c1c055954277fb1d4d46b91374b7a9f2ab))

### Dependencies

- upgrade to latest design system package ([dd6aec1](https://github.com/uzh-bf/klicker-uzh/commit/dd6aec1f59b13e15ffcd94eb946a33303d0c7ded))

### Enhancements

- **apps/frontend-pwa:** miscellaneous layouting improvements ([b22de24](https://github.com/uzh-bf/klicker-uzh/commit/b22de24e8999e9c47434eeb96c3c290e0a7eb7fb))
- improve logic for subscribe to push, make avatar optional ([7526810](https://github.com/uzh-bf/klicker-uzh/commit/7526810821aeb2c788c04f00abbd2c3e718c4fd4))
- **packages/prisma:** make the avatar optional and unset per default ([658e9b6](https://github.com/uzh-bf/klicker-uzh/commit/658e9b6c9735fc8b31ca80e55871bd9e905a5bb6))

## [2.0.0-alpha.26](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.25...v2.0.0-alpha.26) (2022-09-16)

### Features

- add cockpit lecturer view for running session including db interactions ([#2879](https://github.com/uzh-bf/klicker-uzh/issues/2879)) ([3adb461](https://github.com/uzh-bf/klicker-uzh/commit/3adb4616696640c4ec1fae69b100f9480f95865c))
- **apps/frontend-pwa:** create very basic leaderboard ([c142803](https://github.com/uzh-bf/klicker-uzh/commit/c142803334184163a1fbb87858dc751e4c76fd28))

### Bug Fixes

- **apps/frontend-pwa:** use server side props on join page to allow embed in OLAT ([8c54f31](https://github.com/uzh-bf/klicker-uzh/commit/8c54f31b52a8aaf5cbaeb78883766f996f8f6ae9))

### Other

- lockfile maintenance ([3e3da0b](https://github.com/uzh-bf/klicker-uzh/commit/3e3da0b77d90e7f2c9c798fd10b3ff261a0211e9))

## [2.0.0-alpha.25](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.24...v2.0.0-alpha.25) (2022-09-16)

### Bug Fixes

- **apps/frontend-manage:** ensure build outputs standalone and does not fail for eslint issues ([56b8746](https://github.com/uzh-bf/klicker-uzh/commit/56b87461ac344d498405ad21608ff6b1a7b543a0))
- **apps/frontend-pwa:** ensure avatar paths are dynamic, use svg for avatars for now ([e5258b1](https://github.com/uzh-bf/klicker-uzh/commit/e5258b1e3c83f55ab4b1cbbc2c2a27e36ae75012))
- **apps/frontend-pwa:** ensure default production endpoints are matching schema: ([68d9921](https://github.com/uzh-bf/klicker-uzh/commit/68d9921c713dbf7f5c611042621d6539ddaf3992))
- **apps/frontend-pwa:** ensure installation prompt for PWA shows up ([#2892](https://github.com/uzh-bf/klicker-uzh/issues/2892)) ([8668d53](https://github.com/uzh-bf/klicker-uzh/commit/8668d53b11cb2ea512e48fd2fead2019c2680b01))
- **apps/frontend-pwa:** improve cookie redirection login on learning element ([ee166d4](https://github.com/uzh-bf/klicker-uzh/commit/ee166d450c364e4bfd02dc9f1f622708ea0abec8))
- **apps/frontend-pwa:** migrate learning element to server side props ([e0c5975](https://github.com/uzh-bf/klicker-uzh/commit/e0c597517a63cd9002a320fc6ba3e6056502049a))
- **apps/frontend-pwa:** remove trailing slash from avatar base path ([5755389](https://github.com/uzh-bf/klicker-uzh/commit/5755389350549e608429be3ed74cc23fe6c04013))
- **apps/frontend-pwa:** use .next() to return from middleware ([02d8472](https://github.com/uzh-bf/klicker-uzh/commit/02d8472b2ea1c3adb2b154c40258bc3ed51001fc))
- **apps/frontend-pwa:** use server side props for learning element ([ba249cd](https://github.com/uzh-bf/klicker-uzh/commit/ba249cd4ac1bf1a2ebcbaf8557f405e6081266d3))

### Other

- **apps/frontend-manage:** install missing packages and add some for consistency ([28f6bfd](https://github.com/uzh-bf/klicker-uzh/commit/28f6bfdbc717c791a15b7ed581d57ebb11d9be5b))
- **apps/frontend-pwa:** evaluate middleware instead of server side props ([a844ffb](https://github.com/uzh-bf/klicker-uzh/commit/a844ffb4165409689b10f12fbe943f299307386c))
- lockfile maintenance ([d121f31](https://github.com/uzh-bf/klicker-uzh/commit/d121f315374563ee36c9b58bc1cc19efcb65ebc5))

### Enhancements

- **apps/frontend-pwa:** add notifications to prompt user to install PWA ([#2891](https://github.com/uzh-bf/klicker-uzh/issues/2891)) ([6a5a985](https://github.com/uzh-bf/klicker-uzh/commit/6a5a98512f08f660e8bb3193e56c634d49d16c65))
- **apps/frontend-pwa:** ensure middleware is skipped if a participant token is available ([c1bbc0c](https://github.com/uzh-bf/klicker-uzh/commit/c1bbc0c2e180a74426211649f00c83e0a896d687))

### Deployment

- add a new chart for klicker-uzh-v2 deployment ([46283b2](https://github.com/uzh-bf/klicker-uzh/commit/46283b29fd764a2ff594789f78895676e1c2e1f4))
- add basic action for frontend-pwa docker build ([31114f2](https://github.com/uzh-bf/klicker-uzh/commit/31114f2d362c054b7e805e86704e38988283688c))
- add basic docker build action for manage frontend ([4006c29](https://github.com/uzh-bf/klicker-uzh/commit/4006c29c8f8cff9b21be6bf6db64790347a79bdc))
- add frontend manage to chart v2 ([2a40aac](https://github.com/uzh-bf/klicker-uzh/commit/2a40aace62b4a650e4dbf11138719ce1608a84be))
- adjust generated actions workflows for production and QA azure functions ([f4b2865](https://github.com/uzh-bf/klicker-uzh/commit/f4b28651ada530eb0fed96a79f4e65b4e22dd744))
- **apps/frontend-pwa:** initial docker setup for production deploy ([cb702f8](https://github.com/uzh-bf/klicker-uzh/commit/cb702f8903433fe0eef28941f7336316aacda985))
- ensure workflows are only triggered on v2 and tags ([7a36ce6](https://github.com/uzh-bf/klicker-uzh/commit/7a36ce6d6fb7471e34cd99bb1212dd2ac84d1f44))
- fix dockerfile path for PWA image ([cbdcf30](https://github.com/uzh-bf/klicker-uzh/commit/cbdcf300ef3fbccd4557f348849eb083c8f82e6f))
- remove old workflows for azure function deployment (rs) ([225644b](https://github.com/uzh-bf/klicker-uzh/commit/225644b030a6ee95ceedb496e1bec214415c4320))
- update resource definitions and use rolling update ([5ac1507](https://github.com/uzh-bf/klicker-uzh/commit/5ac1507be994b8480f5bc5d90f05a13cfbd49268))

## [2.0.0-alpha.24](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.23...v2.0.0-alpha.24) (2022-09-16)

### Features

- add backend persistence for push subscriptions ([7a42ad3](https://github.com/uzh-bf/klicker-uzh/commit/7a42ad391b9747bf0e76f54489428feb8df6e4bf))
- **apps/frontend-manage:** add qr page that displays qr to join page with new logo ([9d87ccf](https://github.com/uzh-bf/klicker-uzh/commit/9d87ccff17d83b9b0a67a0f3b88c207997983c29))
- **apps/frontend-pwa:** add logic to login page and connect index to backend ([#2878](https://github.com/uzh-bf/klicker-uzh/issues/2878)) ([9b5bc78](https://github.com/uzh-bf/klicker-uzh/commit/9b5bc78ff2069504ae66acae9648e4bed503d831))
- profile setup (username, avatar) and PWA layout improvements ([#2809](https://github.com/uzh-bf/klicker-uzh/issues/2809)) ([3ffc30d](https://github.com/uzh-bf/klicker-uzh/commit/3ffc30d0eb960fcbcd045a99c3eeb998ebfa993b))

### Bug Fixes

- **apps/backend-responses:** ensure that grading package is installed ([29b0630](https://github.com/uzh-bf/klicker-uzh/commit/29b0630cfc35cf7c62519adba3777b66e7b8ed38))
- more efficient implementations and fixes for session list and logout functionalities ([#2877](https://github.com/uzh-bf/klicker-uzh/issues/2877)) ([1afc57b](https://github.com/uzh-bf/klicker-uzh/commit/1afc57bc476215f001ce4cb245c0e12bbed9282f))
- **packages/graphql:** remove ids from logout mutations ([bb7d35e](https://github.com/uzh-bf/klicker-uzh/commit/bb7d35e0f1334760824d3716c3d04730c34fb4b5))

### Dependencies

- upgrade everything to latest version ([#2880](https://github.com/uzh-bf/klicker-uzh/issues/2880)) ([ba28b47](https://github.com/uzh-bf/klicker-uzh/commit/ba28b47902ca8d5766705c21d79978ac2df7cb3d))

### Enhancements

- rework seed, improve layout of PWA, error boundary and error pages ([#2887](https://github.com/uzh-bf/klicker-uzh/issues/2887)) ([f58b8f6](https://github.com/uzh-bf/klicker-uzh/commit/f58b8f6ee416211c8d8fdbcbd8897d31aae71033))

### Other

- add script for avatar generation ([d3b0cec](https://github.com/uzh-bf/klicker-uzh/commit/d3b0cecc832490cbb7a41c35b4ba8cab5ffa5f22))
- adjust test timeout ([ccb7d9c](https://github.com/uzh-bf/klicker-uzh/commit/ccb7d9ccb42fc69a37cb08efda0ae183687c9831))
- disable typescript build checks for nextjs apps ([d6e8043](https://github.com/uzh-bf/klicker-uzh/commit/d6e80437c5c904b330799a0cb40e6e8203624431))
- lockfile maintenance ([1d6a0a6](https://github.com/uzh-bf/klicker-uzh/commit/1d6a0a6671abf9343c0731946aeb12db4de0145c))
- lockfile maintenance ([6e78239](https://github.com/uzh-bf/klicker-uzh/commit/6e7823910ad270d771c549f43200fcb1ae1552b8))
- lockfile maintenance ([4610a5c](https://github.com/uzh-bf/klicker-uzh/commit/4610a5c2b2d827c25e60a4b01dbc0bc903ec7f71))
- redeploy ([4dcaa65](https://github.com/uzh-bf/klicker-uzh/commit/4dcaa659ad42752d3f6ca3c71a8ce44775d9eca7))
- remove cruft ([23bce5c](https://github.com/uzh-bf/klicker-uzh/commit/23bce5c5a44a481495e013d7d19cd7af72a8731f))

## [2.0.0-alpha.23](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.21...v2.0.0-alpha.23) (2022-09-14)

### Features

- add confusion feedback functionality to live sessions ([#2865](https://github.com/uzh-bf/klicker-uzh/issues/2865)) ([a5baac8](https://github.com/uzh-bf/klicker-uzh/commit/a5baac84e95d9687a7c34aa3c05c295949b98df7))
- add feedback structure and corresponding queries and mutations for live sessions ([#2852](https://github.com/uzh-bf/klicker-uzh/issues/2852)) ([3de9fd0](https://github.com/uzh-bf/klicker-uzh/commit/3de9fd0463125db087655e15483b703bc025b020))
- **apps/frontend-pwa:** add a join page with next ISR ([#2871](https://github.com/uzh-bf/klicker-uzh/issues/2871)) ([586f123](https://github.com/uzh-bf/klicker-uzh/commit/586f123e356f0203e1b078b98f6f4c542cb57d7b))
- basic index page in PWA ([#2843](https://github.com/uzh-bf/klicker-uzh/issues/2843)) ([02783ff](https://github.com/uzh-bf/klicker-uzh/commit/02783ff6ecdfd05c7697d142ea3e835486eefdd1))
- block deactivation with redis persistence, leaderboard computation ([#2851](https://github.com/uzh-bf/klicker-uzh/issues/2851)) ([2df3c1a](https://github.com/uzh-bf/klicker-uzh/commit/2df3c1a6b5e16a502e5367d21f1c11b5a1a62815))
- implement session list with corresponding query and logout functionality ([#2875](https://github.com/uzh-bf/klicker-uzh/issues/2875)) ([3f10950](https://github.com/uzh-bf/klicker-uzh/commit/3f10950c6d7f12ea8031bada2dbf67601706fe8f))
- implement user login functionality for manage frontend ([#2873](https://github.com/uzh-bf/klicker-uzh/issues/2873)) ([24e5a01](https://github.com/uzh-bf/klicker-uzh/commit/24e5a0101a7cd74727bd3409c91c06825d397eab))
- initial microlearning session playthrough ([#2872](https://github.com/uzh-bf/klicker-uzh/issues/2872)) ([359598e](https://github.com/uzh-bf/klicker-uzh/commit/359598e597a79f78bb49277d1a0590caf6246109))
- initial session creation and start ([#2819](https://github.com/uzh-bf/klicker-uzh/issues/2819)) ([deed5c8](https://github.com/uzh-bf/klicker-uzh/commit/deed5c87a1f6854f462fcb5a6768c128330aadea))
- processing responses ([#2840](https://github.com/uzh-bf/klicker-uzh/issues/2840)) ([3e7c62d](https://github.com/uzh-bf/klicker-uzh/commit/3e7c62d8c0012afd7c81127f40eba3f63ce77c4b))
- rebuild join page ([#2800](https://github.com/uzh-bf/klicker-uzh/issues/2800)) ([3fa059c](https://github.com/uzh-bf/klicker-uzh/commit/3fa059c934bcd389fc3863e6f217e678e926eb94))

### Bug Fixes

- **apps/backend-\*:** fix builds for azure functions ([7556261](https://github.com/uzh-bf/klicker-uzh/commit/7556261ae85bd003b74054d0dbc356089672921c))
- **apps/frontend-learning:** fix type issues ([a35e02a](https://github.com/uzh-bf/klicker-uzh/commit/a35e02a259557064c90033648ff2fdd08cb95073))
- **apps/frontend-manage:** fix missing base url in tsconfig ([2922505](https://github.com/uzh-bf/klicker-uzh/commit/2922505019fec8966f1313602b676751cbd296e7))
- **apps/frontend-pwa:** fix type issues ([d5e18de](https://github.com/uzh-bf/klicker-uzh/commit/d5e18de7c730bd65e1ded70d8f468062249e9eaf))
- **packages/graphql:** pass the color param to create course ([e764a5c](https://github.com/uzh-bf/klicker-uzh/commit/e764a5c8b527bbac8dce63cc6d2066ab190aac52))
- remove duplicate tests ([2a9b6cb](https://github.com/uzh-bf/klicker-uzh/commit/2a9b6cb53934babfdabd641e106fa3ca0d9b23e7))

### Refactors

- merge frontend-learning into frontend-pwa ([#2863](https://github.com/uzh-bf/klicker-uzh/issues/2863)) ([8904d3d](https://github.com/uzh-bf/klicker-uzh/commit/8904d3d6294b7e60df93f75e6d091af2bc931f55))

### Enhancements

- add responses, mobile layout changes ([#2842](https://github.com/uzh-bf/klicker-uzh/issues/2842)) ([1fba672](https://github.com/uzh-bf/klicker-uzh/commit/1fba672925720d125ed44e71af52aac0739937d9))
- add simple self query for profile page ([b4ba1bc](https://github.com/uzh-bf/klicker-uzh/commit/b4ba1bc788b9d5be44a34872d74bad837a628111))
- **apps/frontend-pwa:** add api endpoint for avatar generation ([05f99ba](https://github.com/uzh-bf/klicker-uzh/commit/05f99ba1ec4aa9e70e9f03e0c4b5d3b68ee61150))
- **apps/frontend-pwa:** further improvements for feedbacks ([6b5ec65](https://github.com/uzh-bf/klicker-uzh/commit/6b5ec6530163b8e2b0dafc80153c6d8e7bad820c))
- **apps/frontend-pwa:** improve layout of learning element ([92b319d](https://github.com/uzh-bf/klicker-uzh/commit/92b319d0738c87e363c3626e4eb14e2be4a7cbb3))
- **backend-sls:** implement feedback creation in test suite ([#2864](https://github.com/uzh-bf/klicker-uzh/issues/2864)) ([94b74a6](https://github.com/uzh-bf/klicker-uzh/commit/94b74a61ce7a14e8e73b39ba87b89992a3fbb8b2))
- create course and extend integration test ([#2850](https://github.com/uzh-bf/klicker-uzh/issues/2850)) ([9b64e2c](https://github.com/uzh-bf/klicker-uzh/commit/9b64e2c1d967f600cfd5b8077e0c6e19ff7e295c))
- display leaderboard entries and small PWA improvements ([#2862](https://github.com/uzh-bf/klicker-uzh/issues/2862)) ([f111dc4](https://github.com/uzh-bf/klicker-uzh/commit/f111dc463d6e625c3aa3e514ee61ea3e9e34bcba))
- features and improvements for the live session page ([#2867](https://github.com/uzh-bf/klicker-uzh/issues/2867)) ([b4a0bcd](https://github.com/uzh-bf/klicker-uzh/commit/b4a0bcd60942bff08ea30e95e3e3cd6bc991547d))
- **frontend-pwa:** add react-loader-spinner ([1c2ec17](https://github.com/uzh-bf/klicker-uzh/commit/1c2ec17e0a45ecc20add40523ec32f554608d4b6))
- improve learning element ([474ef06](https://github.com/uzh-bf/klicker-uzh/commit/474ef066dc891f439a6b8b037e23489ecacd7579))
- initial add response procedure ([fe11d25](https://github.com/uzh-bf/klicker-uzh/commit/fe11d25b5efe1ccdc89ca7deb83151f97552c62d))
- initial improvements on learning element design ([#2868](https://github.com/uzh-bf/klicker-uzh/issues/2868)) ([bd4df0b](https://github.com/uzh-bf/klicker-uzh/commit/bd4df0b133a2f28a0c150f3bd806520a389f00dc))
- mobile layout framework and logic for local response storage ([#2841](https://github.com/uzh-bf/klicker-uzh/issues/2841)) ([56e80f5](https://github.com/uzh-bf/klicker-uzh/commit/56e80f51fee9b9eff2583ea6ffc0867efc643c16))

### Other

- add API_DOMAIN and COOKIE_DOMAIN to templates ([456a16b](https://github.com/uzh-bf/klicker-uzh/commit/456a16b803abe449efa9bbe9762602c484dca791))
- adjust naming of workflow for backend-responses ([5d6dfb5](https://github.com/uzh-bf/klicker-uzh/commit/5d6dfb59e731532eb919ad9afd03b7208bb6ec78))
- **apps/frontend-pwa:** update webp with lossless ([2c16354](https://github.com/uzh-bf/klicker-uzh/commit/2c163543b014b9f8794df3b23c43cdf1500ebeb4))
- **backend-\*:** fix text suite and config for the cache to work as expected ([a39874e](https://github.com/uzh-bf/klicker-uzh/commit/a39874e37578a980b1a754726a7509c2a8ad8ec1))
- **frontend-pwa:** replace next image by next future image for question attachment rendering ([6206659](https://github.com/uzh-bf/klicker-uzh/commit/62066595b3f2eb99d82d72aef7cd6c5a1e0a2591))
- local development with docker-based redis and postgres ([237ba16](https://github.com/uzh-bf/klicker-uzh/commit/237ba16bb6afee0062048c594998c69c6544b6c6))
- lockfile maintenance ([b935137](https://github.com/uzh-bf/klicker-uzh/commit/b93513777a7b4677f57e0cdb4849e5a4bdc5d16b))
- lockfile maintenance ([70115fb](https://github.com/uzh-bf/klicker-uzh/commit/70115fb9f260fb18edbb21c88a7209eeeaea964a))
- one more upgrade of design system ([24e95d0](https://github.com/uzh-bf/klicker-uzh/commit/24e95d0fb7c150b695465f1a290b7116e568923e))
- **release:** 2.0.0-alpha.22 ([8aa6043](https://github.com/uzh-bf/klicker-uzh/commit/8aa6043be8f64898679e8efcb80a58a983ddd75a))
- update [@klicker-uzh](https://github.com/klicker-uzh) packages as peer deps ([30ebb3c](https://github.com/uzh-bf/klicker-uzh/commit/30ebb3c5003593faeada7cffe8957c410152d586))
- update design system and run prettier across packages ([71ed011](https://github.com/uzh-bf/klicker-uzh/commit/71ed0113458320e64962f27484a32775efbde71f))
- update versioning ([c0f8a50](https://github.com/uzh-bf/klicker-uzh/commit/c0f8a506f42ed76bcf39819b574b8d693d8e3f0f))
- version bump ([fb69b1e](https://github.com/uzh-bf/klicker-uzh/commit/fb69b1e399f263aeef627ce8c2f5193e90da4fb1))

## [2.0.0-alpha.22](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.21...v2.0.0-alpha.22) (2022-09-08)

### Features

- basic index page in PWA ([#2843](https://github.com/uzh-bf/klicker-uzh/issues/2843)) ([02783ff](https://github.com/uzh-bf/klicker-uzh/commit/02783ff6ecdfd05c7697d142ea3e835486eefdd1))
- initial session creation and start ([#2819](https://github.com/uzh-bf/klicker-uzh/issues/2819)) ([deed5c8](https://github.com/uzh-bf/klicker-uzh/commit/deed5c87a1f6854f462fcb5a6768c128330aadea))
- processing responses ([#2840](https://github.com/uzh-bf/klicker-uzh/issues/2840)) ([3e7c62d](https://github.com/uzh-bf/klicker-uzh/commit/3e7c62d8c0012afd7c81127f40eba3f63ce77c4b))
- rebuild join page ([#2800](https://github.com/uzh-bf/klicker-uzh/issues/2800)) ([3fa059c](https://github.com/uzh-bf/klicker-uzh/commit/3fa059c934bcd389fc3863e6f217e678e926eb94))

### Enhancements

- add simple self query for profile page ([b4ba1bc](https://github.com/uzh-bf/klicker-uzh/commit/b4ba1bc788b9d5be44a34872d74bad837a628111))
- **frontend-pwa:** add react-loader-spinner ([1c2ec17](https://github.com/uzh-bf/klicker-uzh/commit/1c2ec17e0a45ecc20add40523ec32f554608d4b6))
- initial add response procedure ([fe11d25](https://github.com/uzh-bf/klicker-uzh/commit/fe11d25b5efe1ccdc89ca7deb83151f97552c62d))
- mobile layout framework and logic for local response storage ([#2841](https://github.com/uzh-bf/klicker-uzh/issues/2841)) ([56e80f5](https://github.com/uzh-bf/klicker-uzh/commit/56e80f51fee9b9eff2583ea6ffc0867efc643c16))

### Other

- local development with docker-based redis and postgres ([237ba16](https://github.com/uzh-bf/klicker-uzh/commit/237ba16bb6afee0062048c594998c69c6544b6c6))
- lockfile maintenance ([70115fb](https://github.com/uzh-bf/klicker-uzh/commit/70115fb9f260fb18edbb21c88a7209eeeaea964a))
- one more upgrade of design system ([24e95d0](https://github.com/uzh-bf/klicker-uzh/commit/24e95d0fb7c150b695465f1a290b7116e568923e))
- update design system and run prettier across packages ([71ed011](https://github.com/uzh-bf/klicker-uzh/commit/71ed0113458320e64962f27484a32775efbde71f))
- update versioning ([c0f8a50](https://github.com/uzh-bf/klicker-uzh/commit/c0f8a506f42ed76bcf39819b574b8d693d8e3f0f))
- version bump ([fb69b1e](https://github.com/uzh-bf/klicker-uzh/commit/fb69b1e399f263aeef627ce8c2f5193e90da4fb1))

## [2.0.0-alpha.21](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.20...v2.0.0-alpha.21) (2022-08-29)

### Build and CI

- remove old workflows ([d632f40](https://github.com/uzh-bf/klicker-uzh/commit/d632f40cbdd20efee83fae2ab6dd0325a72d8780))

### Other

- bump version ([c8cf4a6](https://github.com/uzh-bf/klicker-uzh/commit/c8cf4a6864d13bf15cfc43e982ffb31dd60f3667))
- **packages/prisma:** use windows query engine ([fbba2bb](https://github.com/uzh-bf/klicker-uzh/commit/fbba2bb82a152c668487f9b5b92b843b258a57ca))

## [2.0.0-alpha.20](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.18...v2.0.0-alpha.20) (2022-08-29)

### Features

- session start and getSession query ([#2774](https://github.com/uzh-bf/klicker-uzh/issues/2774)) ([a4cf7ca](https://github.com/uzh-bf/klicker-uzh/commit/a4cf7ca5a549394cc1ff7ab65a0d9bbc7332e49b))

### Bug Fixes

- **frontend-learning:** fix type issue with request in participant token ([1306667](https://github.com/uzh-bf/klicker-uzh/commit/1306667de03110d564077841f05b7fa9aa73bb38))
- **frontend-x:** use nodejs >=16 to allow for vercel deploy ([7f0c700](https://github.com/uzh-bf/klicker-uzh/commit/7f0c7006b4c1c32c2ffb863acef11dce9e4513d9))

### Enhancements

- add envelop plugins for performance and monitoring, upgrade deps and nodejs ([#2801](https://github.com/uzh-bf/klicker-uzh/issues/2801)) ([0b3ab2e](https://github.com/uzh-bf/klicker-uzh/commit/0b3ab2e82a7208c196c234ba6c9660c512cde7f1))

### Build and CI

- ensure powershell commands work ([ca1abb0](https://github.com/uzh-bf/klicker-uzh/commit/ca1abb0f8a91562b9263bc5ee5fa1e41b2df334c))
- update windows deploy for function ([942f2f0](https://github.com/uzh-bf/klicker-uzh/commit/942f2f0359b759d695081b75c6508b87df24197e))

### Other

- add config for graphql inspector ([a521f82](https://github.com/uzh-bf/klicker-uzh/commit/a521f82dd6ed422feadc309c2962c03673aa6389))
- lockfile maintenance ([11528bc](https://github.com/uzh-bf/klicker-uzh/commit/11528bc9ee5d116d0024e36ca8dc306190cfb95a))
- **release:** 2.0.0-alpha.19 ([0e0ce2d](https://github.com/uzh-bf/klicker-uzh/commit/0e0ce2da35cb1d852162bbe6e35d3e20aaa82f5c))
- remove old workflows ([c789b62](https://github.com/uzh-bf/klicker-uzh/commit/c789b62d7a0c9e30ff5aedd71466a11ea3fbe01f))
- replace bcrypt with bcryptjs ([7f022b9](https://github.com/uzh-bf/klicker-uzh/commit/7f022b935497e3e938d600f7caf341ba1adb912b))
- upgrade to node 18 ([89e28e4](https://github.com/uzh-bf/klicker-uzh/commit/89e28e40ffbfc50059553066027564d365b061df))

## [2.0.0-alpha.19](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.17...v2.0.0-alpha.19) (2022-08-28)

### Features

- add participant login in PWA ([4e78442](https://github.com/uzh-bf/klicker-uzh/commit/4e78442c4b1e647d29dec73a818a84adf5868d7d))
- session start and getSession query ([#2774](https://github.com/uzh-bf/klicker-uzh/issues/2774)) ([a4cf7ca](https://github.com/uzh-bf/klicker-uzh/commit/a4cf7ca5a549394cc1ff7ab65a0d9bbc7332e49b))

### Other

- add config for graphql inspector ([a521f82](https://github.com/uzh-bf/klicker-uzh/commit/a521f82dd6ed422feadc309c2962c03673aa6389))
- **release:** 2.0.0-alpha.18 ([3bb28ba](https://github.com/uzh-bf/klicker-uzh/commit/3bb28baa949065e2cddafc936cd6140b092e01c6))
- upgrade to node 18 ([89e28e4](https://github.com/uzh-bf/klicker-uzh/commit/89e28e40ffbfc50059553066027564d365b061df))

### Enhancements

- add envelop plugins for performance and monitoring, upgrade deps and nodejs ([#2801](https://github.com/uzh-bf/klicker-uzh/issues/2801)) ([0b3ab2e](https://github.com/uzh-bf/klicker-uzh/commit/0b3ab2e82a7208c196c234ba6c9660c512cde7f1))

## [2.0.0-alpha.18](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.17...v2.0.0-alpha.18) (2022-08-25)

### Features

- add participant login in PWA ([4e78442](https://github.com/uzh-bf/klicker-uzh/commit/4e78442c4b1e647d29dec73a818a84adf5868d7d))

## [2.0.0-alpha.17](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.16...v2.0.0-alpha.17) (2022-08-23)

### Refactors

- **frontend-learning:** move evaluation and options display to separate files ([1f62539](https://github.com/uzh-bf/klicker-uzh/commit/1f6253979ca3e5aa4d76138020775b123ae5a4d4))

### Enhancements

- add MC visualization for questions ([de3b67d](https://github.com/uzh-bf/klicker-uzh/commit/de3b67d1b4067ad0c7f61b86064579ad20190347))
- **frontend-learning:** display the answer distribution and correct option ([abb0715](https://github.com/uzh-bf/klicker-uzh/commit/abb0715f8b252e181ea396d1a753da9987203fc8))

## [2.0.0-alpha.16](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.15...v2.0.0-alpha.16) (2022-08-23)

### Features

- persist learning element responses ([6b78c04](https://github.com/uzh-bf/klicker-uzh/commit/6b78c0438691fc82b5fa39a3adcf56310f4089fe))

### Bug Fixes

- **frontend-learning:** fix type errors ([d99188f](https://github.com/uzh-bf/klicker-uzh/commit/d99188ff976f6da40e81649ef5262bde2f918544))

### Build and CI

- add --force to vercel deployments ([f9e8a36](https://github.com/uzh-bf/klicker-uzh/commit/f9e8a3602cbd9fe39a65b100a697176d096cde01))

### Enhancements

- **frontend-learning:** ensure next question is displayed after change ([8d10bc8](https://github.com/uzh-bf/klicker-uzh/commit/8d10bc89bb31c929f8cb865166486c9e55dbf7f9))

### Other

- **frontend-learning:** small change to trigger workflow ([bc51ce2](https://github.com/uzh-bf/klicker-uzh/commit/bc51ce2b9e577c0e4ed68cad4cc0bda83d05fb6f))
- **frontend-learning:** update routing structure so courseId is in the URL ([d756652](https://github.com/uzh-bf/klicker-uzh/commit/d7566521b8308a3b4e2c39eea51c7cf1a3298896))
- lockfile maintenance ([3cb3b46](https://github.com/uzh-bf/klicker-uzh/commit/3cb3b4676dc95b0ce5ac4bdd2525f139db4080b7))

## [2.0.0-alpha.15](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.14...v2.0.0-alpha.15) (2022-08-23)

### Bug Fixes

- **frontend-learning:** ensure linting does not break the build ([da62875](https://github.com/uzh-bf/klicker-uzh/commit/da6287520aec19a3681aa52386e8a06f63ea74b2))
- **frontend-learning:** fix missing any ([a59bca7](https://github.com/uzh-bf/klicker-uzh/commit/a59bca7a5d189c54fe3419fc59eebcbcfed7fb32))

### Other

- **backend-sls:** add second question to the learning element in seed ([b059d44](https://github.com/uzh-bf/klicker-uzh/commit/b059d44489dd6bce98ecaaa5198b768d524d624d))
- lockfile maintenance ([0434cfa](https://github.com/uzh-bf/klicker-uzh/commit/0434cfa1cd999fb368f107e70922667ca1471d18))

## [2.0.0-alpha.14](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.12...v2.0.0-alpha.14) (2022-08-23)

### Features

- add basic possibility to join and leave a course (participation) ([#2767](https://github.com/uzh-bf/klicker-uzh/issues/2767)) ([30356af](https://github.com/uzh-bf/klicker-uzh/commit/30356af7b8e58b30346610e4ac459a26c39f6004))
- enhance learning element display ([#2773](https://github.com/uzh-bf/klicker-uzh/issues/2773)) ([765011f](https://github.com/uzh-bf/klicker-uzh/commit/765011f28b7a3754e03485925466273e1fae8d45))

### Other

- lockfile maintenance ([867953d](https://github.com/uzh-bf/klicker-uzh/commit/867953d737c5bcf09b0e8a7671a3767942315bb7))
- **release:** 2.0.0-alpha.13 ([4f841be](https://github.com/uzh-bf/klicker-uzh/commit/4f841be9c866a932e9733085fe542791cb415358))

## [2.0.0-alpha.13](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.12...v2.0.0-alpha.13) (2022-08-21)

### Features

- add basic possibility to join and leave a course (participation) ([#2767](https://github.com/uzh-bf/klicker-uzh/issues/2767)) ([30356af](https://github.com/uzh-bf/klicker-uzh/commit/30356af7b8e58b30346610e4ac459a26c39f6004))

## [2.0.0-alpha.12](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.11...v2.0.0-alpha.12) (2022-08-21)

### Features

- display course and participant details on the learning embed page ([#2766](https://github.com/uzh-bf/klicker-uzh/issues/2766)) ([ec168e6](https://github.com/uzh-bf/klicker-uzh/commit/ec168e64c46075f361a43c4fa5d4112f021f39c6))

### Build and CI

- ensure that actions run only if anything in the relevant app was changed ([6042186](https://github.com/uzh-bf/klicker-uzh/commit/60421868178eb3326426547a42f1bd47d3f62e63))
- **frontend-learning:** add caching for Next.js to the GH action ([9e8b8f5](https://github.com/uzh-bf/klicker-uzh/commit/9e8b8f5e67cdc31842fe065a858b6e8266746029))
- **frontend-learning:** use vercel to build the project ([684ad70](https://github.com/uzh-bf/klicker-uzh/commit/684ad7006460a9f5380236859f180f7388392f2c))
- **frontend-manage:** ensure we deploy manage frontend to the correct vercel project ([c7de996](https://github.com/uzh-bf/klicker-uzh/commit/c7de99697b0f92a24dcb4c014ee2c04b11fc1139))
- move all next.js builds to the vercel platform ([92f3350](https://github.com/uzh-bf/klicker-uzh/commit/92f3350135e642acf54691aa6b25b3bb7e08cf8f))
- **packages/prisma:** add initial GH workflow for NPM publish ([7f01c8a](https://github.com/uzh-bf/klicker-uzh/commit/7f01c8af04900f138e714c8770c220f72caec7e6))
- **packages/prisma:** move actions workflow to drafts ([2073f8e](https://github.com/uzh-bf/klicker-uzh/commit/2073f8e50a90ae087d9fa0dd9b529b56b726a797))
- remove builds property from vercel.json files ([5e81be0](https://github.com/uzh-bf/klicker-uzh/commit/5e81be07acd85c8250c093aa9f2a37310fb11f52))

### Other

- add publish command to turbo and ensure apps/ and docs/ will not be published ([90a164a](https://github.com/uzh-bf/klicker-uzh/commit/90a164a79272569048e800faf562555cc785c6f7))
- add turbo publish command ([be60bb4](https://github.com/uzh-bf/klicker-uzh/commit/be60bb4d42090bfaf776e14cc030f81e020d177d))
- **docs:** use npm start instead of dev ([69f1d5d](https://github.com/uzh-bf/klicker-uzh/commit/69f1d5d9acc6ef6183484e3a96a42859ff6e1b09))
- **frontend-learning:** add stub index page ([2e05fe8](https://github.com/uzh-bf/klicker-uzh/commit/2e05fe88f48bfc18cccc5eec5c8a1c4219d07992))
- lockfile maintenance ([3d3d283](https://github.com/uzh-bf/klicker-uzh/commit/3d3d28334787a4afa78bba9cab1f28a6a8c5af88))

## [2.0.0-alpha.11](https://github.com/uzh-bf/klicker-uzh/compare/v2.0.0-alpha.10...v2.0.0-alpha.11) (2022-08-20)

### Build and CI

- add sonarcloud workflow ([8f55d37](https://github.com/uzh-bf/klicker-uzh/commit/8f55d376318ff80f75b246059f3fd8c1d1f50f51))
- **frontend-learning:** add github actions workflow for dev vercel deployment ([719639d](https://github.com/uzh-bf/klicker-uzh/commit/719639d483a2e8ae74e5efc0b28f29c38a112b9d))
- **frontend-learning:** remove top-level package definitions for action to work ([e6ec876](https://github.com/uzh-bf/klicker-uzh/commit/e6ec87656e93f1d780e9779eb6233761a709ce59))
- **frontend-manage:** add vercel deployment with github actions ([b14cf06](https://github.com/uzh-bf/klicker-uzh/commit/b14cf06e33ca45673a9f3520e07c981ea2761316))
- **frontend-pwa:** add github action for frontend-pwa deploy ([daa79d8](https://github.com/uzh-bf/klicker-uzh/commit/daa79d8ff7f663fd523aa1c2c2ee6dfe4fed8a47))
- move sources config to sonar-project.properties ([c5c9b4d](https://github.com/uzh-bf/klicker-uzh/commit/c5c9b4d0df378e423f38bc54080b9c7d9a61f97b))
- remove azure static web app deploy and fix frontend-learning deploy ([0381837](https://github.com/uzh-bf/klicker-uzh/commit/0381837c5be973b919849f37dda5c351429984d4))

### Other

- add docs/ to versionrc ([0e6926c](https://github.com/uzh-bf/klicker-uzh/commit/0e6926c2f6df6ef988c7abc3f4a570ed6dd2a015))
- **backend-sls:** downgrade node [@types](https://github.com/types) to match v16 ([d87ec45](https://github.com/uzh-bf/klicker-uzh/commit/d87ec450ad11594164935e0a77cd9e1992719165))
- **deps-dev:** bump @types/passport from 1.0.9 to 1.0.10 in /apps/backend-sls ([#2751](https://github.com/uzh-bf/klicker-uzh/issues/2751)) ([92ec18c](https://github.com/uzh-bf/klicker-uzh/commit/92ec18c4d71415badfb6d1dd1ca8ba213306bcc1))
- **deps-dev:** bump @types/react from 18.0.15 to 18.0.17 in /apps/frontend-manage ([#2744](https://github.com/uzh-bf/klicker-uzh/issues/2744)) ([b724a78](https://github.com/uzh-bf/klicker-uzh/commit/b724a78f597a558a22f437a1f9c587bf0250a112))
- **deps-dev:** bump @types/react from 18.0.15 to 18.0.17 in /apps/frontend-pwa ([#2747](https://github.com/uzh-bf/klicker-uzh/issues/2747)) ([09aa4db](https://github.com/uzh-bf/klicker-uzh/commit/09aa4db70698145d734e2b3b3ede813cc184ca1e))
- **deps-dev:** bump eslint from 8.20.0 to 8.22.0 in /apps/frontend-manage ([#2757](https://github.com/uzh-bf/klicker-uzh/issues/2757)) ([e35adaf](https://github.com/uzh-bf/klicker-uzh/commit/e35adaffd03a5c31c0e6a3a0a700396c2ef6d781))
- **deps-dev:** bump postcss from 8.4.14 to 8.4.16 in /apps/frontend-learning ([#2756](https://github.com/uzh-bf/klicker-uzh/issues/2756)) ([98dd568](https://github.com/uzh-bf/klicker-uzh/commit/98dd568f17f45e356609d272fea7a5b3d7105f35))
- **deps-dev:** bump postcss from 8.4.14 to 8.4.16 in /apps/frontend-manage ([#2753](https://github.com/uzh-bf/klicker-uzh/issues/2753)) ([50aabd1](https://github.com/uzh-bf/klicker-uzh/commit/50aabd1463aca8fe4a27ca48cb6ff7f9a735cfb9))
- **deps-dev:** bump postcss from 8.4.14 to 8.4.16 in /apps/frontend-pwa ([#2750](https://github.com/uzh-bf/klicker-uzh/issues/2750)) ([70aad47](https://github.com/uzh-bf/klicker-uzh/commit/70aad47a9889c1f8adfa93234d944da63eded617))
- **deps-dev:** bump prettier-plugin-organize-imports from 3.0.3 to 3.1.0 in /packages/graphql ([#2764](https://github.com/uzh-bf/klicker-uzh/issues/2764)) ([043b6c0](https://github.com/uzh-bf/klicker-uzh/commit/043b6c03d7ca5522af4bfe74803c38fc8a8ac345))
- **deps-dev:** bump prisma-erd-generator from 1.0.2 to 1.1.0 in /packages/prisma ([#2743](https://github.com/uzh-bf/klicker-uzh/issues/2743)) ([611a375](https://github.com/uzh-bf/klicker-uzh/commit/611a37531a1b0a8b80af235e413f0a857f594acc))
- **deps-dev:** bump size-limit from 8.0.0 to 8.0.1 in /apps/backend-sls ([#2759](https://github.com/uzh-bf/klicker-uzh/issues/2759)) ([8975b4e](https://github.com/uzh-bf/klicker-uzh/commit/8975b4e6f1e3a0dee53303a40ab2970fb10867b0))
- **deps:** bump @graphql-yoga/node from 2.13.6 to 2.13.8 in /apps/backend-sls ([#2763](https://github.com/uzh-bf/klicker-uzh/issues/2763)) ([b0c0e04](https://github.com/uzh-bf/klicker-uzh/commit/b0c0e04d6d1521e55009ab1e52b34d08327015e8))
- **deps:** bump graphql from 16.5.0 to 16.6.0 in /apps/backend-sls ([#2765](https://github.com/uzh-bf/klicker-uzh/issues/2765)) ([5db0ef6](https://github.com/uzh-bf/klicker-uzh/commit/5db0ef6298dc95f42806b42027b0c7fdcc7b38e4))
- **deps:** bump graphql from 16.5.0 to 16.6.0 in /apps/frontend-learning ([#2761](https://github.com/uzh-bf/klicker-uzh/issues/2761)) ([e6eaaa3](https://github.com/uzh-bf/klicker-uzh/commit/e6eaaa35d5f37e34d637fb4dc9d8fa93b4333ba4))
- **deps:** bump graphql from 16.5.0 to 16.6.0 in /apps/frontend-pwa ([#2758](https://github.com/uzh-bf/klicker-uzh/issues/2758)) ([e8f040a](https://github.com/uzh-bf/klicker-uzh/commit/e8f040aa995d504efd126f2cba27dc16ffe986ca))
- **deps:** bump graphql from 16.5.0 to 16.6.0 in /packages/graphql ([#2755](https://github.com/uzh-bf/klicker-uzh/issues/2755)) ([c981b5a](https://github.com/uzh-bf/klicker-uzh/commit/c981b5a04c69fc29765f97e44d55b72a0fa85809))
- **docs:** move docs from legacy to top-level ([7928e17](https://github.com/uzh-bf/klicker-uzh/commit/7928e1770b33ab6971f6a545058c83924eb89b36))
- **frontend-\*:** ensure consistency in apollo setup ([31b3d09](https://github.com/uzh-bf/klicker-uzh/commit/31b3d09c33697415252da43149d489535e8b7441))
- lockfile maintenance ([d8c8919](https://github.com/uzh-bf/klicker-uzh/commit/d8c89199197dd7f17ef0730e8f294b0a00bb027d))
- lockfile maintenance ([8ece2dc](https://github.com/uzh-bf/klicker-uzh/commit/8ece2dc794d0daf404975647544c3e852dadbfdb))
- move shibboleth and functions to legacy dir ([146df07](https://github.com/uzh-bf/klicker-uzh/commit/146df072b2b08991b27a37fd5e140210fb034d99))
- update dependabot config for new repo structure ([b6177d8](https://github.com/uzh-bf/klicker-uzh/commit/b6177d883920c8687732812816b973746fa460e4))

## [2.0.0-alpha.10](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.1...v2.0.0-alpha.10) (2022-08-20)

### Features

- add simple LTI participant registration on a course overview page ([#2741](https://github.com/uzh-bf/klicker-uzh/issues/2741)) ([a4cc12f](https://github.com/uzh-bf/klicker-uzh/commit/a4cc12f2f4f230fd6b59cdcbb90bfccb99ac91ab))

### Bug Fixes

- **apps/frontend-pwa:** ensure that prettier config is imported correctly ([c2bc054](https://github.com/uzh-bf/klicker-uzh/commit/c2bc054ae06fd27cfd93eab819348118ac6bf848))
- **docs:** add react import to all files with jsx ([fe1a9d8](https://github.com/uzh-bf/klicker-uzh/commit/fe1a9d863a2b5f98414ecf63a116974339365b83))
- **packages/prisma:** generate openssl-1.1 target beside native ([42127ab](https://github.com/uzh-bf/klicker-uzh/commit/42127ab0466a4daa8576211f8ead82ea87aef690))

### Refactors

- **frontend:** replace all buttons by design system component ([#2737](https://github.com/uzh-bf/klicker-uzh/issues/2737)) ([8336a27](https://github.com/uzh-bf/klicker-uzh/commit/8336a27038e1faa9f84a4bdc7d2de58796cf5950))

### Build and CI

- add Azure Static Web Apps workflow file ([c3d86ca](https://github.com/uzh-bf/klicker-uzh/commit/c3d86cacfb7f5e46d32863cd6ea70c346748352b))

### Other

- **apps/backend-sls:** add node16 tsconfig ([235149e](https://github.com/uzh-bf/klicker-uzh/commit/235149efba9b4becaac5828fdeff978f136ed8d4))
- **apps/backend-sls:** update paths to serverless app ([96d725b](https://github.com/uzh-bf/klicker-uzh/commit/96d725b6538c10f9dbd799635d6e52f56f65683a))
- **apps/frontend-learning:** add basic lti integration ([7eb0209](https://github.com/uzh-bf/klicker-uzh/commit/7eb02099a50054c1b0f3d567ca5ed938546f9d60))
- **apps/frontend-learning:** integrate with own lti package ([0eb17ed](https://github.com/uzh-bf/klicker-uzh/commit/0eb17ed9a0a5ef626c886b1c9d311786957860ea))
- **apps/frontend-pwa:** add .map files to gitignore ([5b58ee8](https://github.com/uzh-bf/klicker-uzh/commit/5b58ee88252b7a2017e1dc179c7861ccec3f65cf))
- **backend-sls:** make dependent on new prisma package ([8f061d8](https://github.com/uzh-bf/klicker-uzh/commit/8f061d8c1054451154cd903822570f80303ada2c))
- **backend-sls:** use current alpha version of @klicker-uzh/graphql ([318b857](https://github.com/uzh-bf/klicker-uzh/commit/318b857c6a3e9597a54cbefdf614f1832362366a))
- **ci:** install in repo root and move node_modules ([b2d7c48](https://github.com/uzh-bf/klicker-uzh/commit/b2d7c486423a1f058f9b3d84d521b217edbc17ff))
- **ci:** omit dev dependencies after build ([019ab11](https://github.com/uzh-bf/klicker-uzh/commit/019ab11098b94c64447a66f466ad391ec546203d))
- **ci:** print additional info ([189da44](https://github.com/uzh-bf/klicker-uzh/commit/189da446b7e239a41c788bfea5f5257a43b12e58))
- **ci:** remove monorepo package definitions in PWA build ([e1f4432](https://github.com/uzh-bf/klicker-uzh/commit/e1f44328ac574784bf7a67814b424d73d3bd9b5f))
- **ci:** try npm install without package lock ([cd593ab](https://github.com/uzh-bf/klicker-uzh/commit/cd593ab3bc066f1d98c98be5514448f4d3be0196))
- **ci:** try to disable monorepo in action ([48bc43d](https://github.com/uzh-bf/klicker-uzh/commit/48bc43d66e4641cd45c69b45754d96a0dfe1e1b9))
- **ci:** update package path for azure functions ([3b3b94e](https://github.com/uzh-bf/klicker-uzh/commit/3b3b94e21d7a4bd140a0d55073b0584f9429e4b1))
- **ci:** use node 16 in azure static web app deploy ([d1d3b5c](https://github.com/uzh-bf/klicker-uzh/commit/d1d3b5ca1ffc7c7fb37198770272b84e69a4bbb1))
- **deploy:** update redis dependency in helm chart ([9cfbed4](https://github.com/uzh-bf/klicker-uzh/commit/9cfbed45d36a504a2c746830d68c6bc735b84724))
- **docs:** remove blog page from klicker website and replace it by corresponding community entries ([1f3d2fb](https://github.com/uzh-bf/klicker-uzh/commit/1f3d2fb68a7fa582ee1c678d8b38bf89724315f5))
- ensure prettier, prettier-plugin-organize-imports, tailwind-merge are installed where needed ([fbc6f97](https://github.com/uzh-bf/klicker-uzh/commit/fbc6f970de3d768819fd78f18b3a004ae93480f9))
- **frontend-pwa:** use current alpha version of @klicker-uzh/graphql ([d4c734a](https://github.com/uzh-bf/klicker-uzh/commit/d4c734a92e93b721c081b503df5228466fa7e856))
- lockfile maintenance ([6bfde89](https://github.com/uzh-bf/klicker-uzh/commit/6bfde896bd2471a9f7b52f4ada140be9aa2f2e26))
- lockfile maintenance ([5f74ff2](https://github.com/uzh-bf/klicker-uzh/commit/5f74ff2cf97d46ec7de609610899cacca7e69eca))
- lockfile maintenance ([f7da61a](https://github.com/uzh-bf/klicker-uzh/commit/f7da61ae6735156d3b4b5f8ea42b969c78cb01d0))
- lockfile maintenance ([5762f11](https://github.com/uzh-bf/klicker-uzh/commit/5762f11e6c35f77bbc072bbe44bf97fa0a25ffb3))
- lockfile maintenance ([89d13c3](https://github.com/uzh-bf/klicker-uzh/commit/89d13c3fc6d394f23d64ccf2ef2f6f0ce22aa98c))
- lockfile maintenance ([3834e01](https://github.com/uzh-bf/klicker-uzh/commit/3834e012fcacb357d2e85fe3b8819e740dbda505))
- lockfile maintenance ([9760935](https://github.com/uzh-bf/klicker-uzh/commit/9760935e857c9bf853c039bf4136c3f059368652))
- **packages/graphql:** make dependant on new prisma package ([2be0026](https://github.com/uzh-bf/klicker-uzh/commit/2be00269fa12afe0776794dbf3e0d8e99d40dd60))
- **packages/graphql:** move prisma client to built directory ([73d3a68](https://github.com/uzh-bf/klicker-uzh/commit/73d3a687a182482b85201acf5b1c3e715f181ba9))
- **packages/graphql:** version bump ([e70a5fd](https://github.com/uzh-bf/klicker-uzh/commit/e70a5fd538ebb91365ca986cf11548a143dbe347))
- **packages/graphql:** version bump ([0f83bf8](https://github.com/uzh-bf/klicker-uzh/commit/0f83bf831b37f0e620d25f16cae6f1d310bd6c84))
- **packages/lti:** initial work on lti package ([809f99a](https://github.com/uzh-bf/klicker-uzh/commit/809f99a20090793878568962132130493137edcb))
- **packages/prisma:** copy query engine to dist ([283f421](https://github.com/uzh-bf/klicker-uzh/commit/283f4214b471c2ecbdedef396cea2682a6f197cf))
- **packages/prisma:** generate prisma SVG ([23af08c](https://github.com/uzh-bf/klicker-uzh/commit/23af08ce8d909536cf90cf9f1c1ac1880edd51a3))
- **packages/prisma:** move prisma to a dedicated package ([731d137](https://github.com/uzh-bf/klicker-uzh/commit/731d137c310a72cee209ffa5aab913d0e43d777b))
- **packages/prisma:** use a copy script to copy dist files ([47b2760](https://github.com/uzh-bf/klicker-uzh/commit/47b27605299f9e5322c5286c1419fc4961a28724))
- **packages/prisma:** version bump ([1bcaa22](https://github.com/uzh-bf/klicker-uzh/commit/1bcaa22d34e0480bbf48818318803081e3e74cdc))
- reformat codebase including prettier-plugin-organize-imports ([#2739](https://github.com/uzh-bf/klicker-uzh/issues/2739)) ([f8019c6](https://github.com/uzh-bf/klicker-uzh/commit/f8019c6af4ed3faf04b11e47b892b1ac168d6c3b))
- regenerate lockfile ([15eafb2](https://github.com/uzh-bf/klicker-uzh/commit/15eafb207683c9d562fed43a293d485eaaab6312))
- remove cruft ([e2458a2](https://github.com/uzh-bf/klicker-uzh/commit/e2458a2f97144e749872885b312cf724121dd507))
- stub out new backend and frontend apps ([41414b2](https://github.com/uzh-bf/klicker-uzh/commit/41414b23c1a5434b434e128a7b46ebf8b179dd59))
- update readme with required setup steps ([1aa726d](https://github.com/uzh-bf/klicker-uzh/commit/1aa726d1869d28b776cb08e6ca0ce77843b24b31))
- upgrade design system ([f2aa914](https://github.com/uzh-bf/klicker-uzh/commit/f2aa9147ed754c9aa67165a09f88d5968e7e46f0))
- volta upgrades ([4e1007b](https://github.com/uzh-bf/klicker-uzh/commit/4e1007b08c53c60713944ce408d5e671d9046539))

### Dependencies

- **packages/graphql:** install prettier and imports plugin ([8965ef8](https://github.com/uzh-bf/klicker-uzh/commit/8965ef81ea40a45880998c1eb55fefbf5eeac9d9))
- upgrade [@klicker-uzh](https://github.com/klicker-uzh) dependencies ([81b007e](https://github.com/uzh-bf/klicker-uzh/commit/81b007e1a255fa0d734d0cdfe14ae66528253fe1))

### Enhancements

- **apps/backend-sls:** ensure learning elements and instances are exposed as a list ([920cb2c](https://github.com/uzh-bf/klicker-uzh/commit/920cb2ca301d6a6bc7aaf41bfdc6ab0ab1a23870))
- **apps/frontend-learning:** make the cookie domain configurable ([b771399](https://github.com/uzh-bf/klicker-uzh/commit/b771399d11616e47eb71706b2400a3ce5ef10d77))
- **apps/frontend-learning:** stub pages for elements and courses ([7c5302d](https://github.com/uzh-bf/klicker-uzh/commit/7c5302d3f780abb5c26584790036c7f838eb5ff1))
- **apps/frontend-pwa:** setup foundations for next-pwa ([#2740](https://github.com/uzh-bf/klicker-uzh/issues/2740)) ([7faabfe](https://github.com/uzh-bf/klicker-uzh/commit/7faabfeebfcde76951a4f1547485c6e83806b686))
- bootstrap new app architecture ([#2736](https://github.com/uzh-bf/klicker-uzh/issues/2736)) ([6e7d7c4](https://github.com/uzh-bf/klicker-uzh/commit/6e7d7c4799273bd6ae1098d2c22d112f24d53502))
- **db:** add initial stats generation script ([8e696d2](https://github.com/uzh-bf/klicker-uzh/commit/8e696d20565c483b86ff0da80290b8e6295784bb))
- ensure that the participant is only registered if there is no cookie present yet ([9857c52](https://github.com/uzh-bf/klicker-uzh/commit/9857c522bc291ce270506484027f2dd4206ff2aa))
- **frontend:** add percentage figures to multiple choice question evaluation ([e4d6aad](https://github.com/uzh-bf/klicker-uzh/commit/e4d6aade403f201647b2b0b8b4b2cc03e010624d))
- **frontend:** integrate with uzh-bf/design-system ([0191e95](https://github.com/uzh-bf/klicker-uzh/commit/0191e9595fab9a0bf5777fe759fb4b1de97c28b3))
- **frontend:** redesigned question pool, simplified session creation and quick start functionality ([#2731](https://github.com/uzh-bf/klicker-uzh/issues/2731)) ([3f090d2](https://github.com/uzh-bf/klicker-uzh/commit/3f090d2326572270f37866a833ccd7e9a0ae41f3))
- **frontend:** revised show solution logic on evaluation ([ffc4397](https://github.com/uzh-bf/klicker-uzh/commit/ffc439739da8db3407ff1f45301e2ecc523c819f))
- **frontend:** turn off showGraph and showSolution on change of active instance on running session evaluation ([0df3316](https://github.com/uzh-bf/klicker-uzh/commit/0df331632380312f9c88fc09b112fdb9e2e2bbed))
- **packages/graphql:** improve login process for user ([3dbcf18](https://github.com/uzh-bf/klicker-uzh/commit/3dbcf18de91e9fb5b9305a9dd91cba74c8c14565))
- **packages/graphql:** make all instances accessible ([169c379](https://github.com/uzh-bf/klicker-uzh/commit/169c379e92f430e69f9955b60f266ce78b47959c))

### [1.8.1](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0...v1.8.1) (2022-08-02)

### Bug Fixes

- **docs:** add client-side redirects for old tos and privacy links ([1010e39](https://github.com/uzh-bf/klicker-uzh/commit/1010e3900701d73484318427e0f2b65e2e1f1763))
- **README:** update link to FAQ ([8f1de36](https://github.com/uzh-bf/klicker-uzh/commit/8f1de3612b544717efb8fb5d87cd2fd5b7c21730))

### Enhancements

- **docs:** adjust documentation for movo export to KlickerUZH ([#2730](https://github.com/uzh-bf/klicker-uzh/issues/2730)) ([58c44eb](https://github.com/uzh-bf/klicker-uzh/commit/58c44eb14b07c832ff10b5e761f85cfcad2276d2))

### Documentation

- **frontend:** added link to movo community page on corresponding docs page ([91a1c5e](https://github.com/uzh-bf/klicker-uzh/commit/91a1c5ea29a66eae56fbe98eba63853a9c7c1fc3))

### Other

- **deploy:** update pulumi scripts ([ca9afc8](https://github.com/uzh-bf/klicker-uzh/commit/ca9afc8cedf42d928b0aa41196ca076128ddf8c8))
- **docs:** add redirect to MS Teams ([52f3df7](https://github.com/uzh-bf/klicker-uzh/commit/52f3df76b657f7b645727821217de0935110f89d))
- **frontend:** fix links to privacy policy and tos on signup page ([a893a8b](https://github.com/uzh-bf/klicker-uzh/commit/a893a8be24931f0d444d87befb4ab9a4100839db))
- lockfile maintenance ([be134c8](https://github.com/uzh-bf/klicker-uzh/commit/be134c8eb67707166e91cccc1242fd9419e07774))
- **shibboleth:** replace certificate path ([4d7e6cb](https://github.com/uzh-bf/klicker-uzh/commit/4d7e6cb23529b4515045ff9d6ea842d5142babd0))

## [1.8.0](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.37...v1.8.0) (2022-05-12)

## [1.8.0-rc.37](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.36...v1.8.0-rc.37) (2022-05-12)

### Bug Fixes

- **frontend:** double encode the href for aai login ([a0cd461](https://github.com/uzh-bf/klicker-uzh/commit/a0cd4611a7e6b40389a14182d7ebea618ff3f328))

## [1.8.0-rc.36](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.35...v1.8.0-rc.36) (2022-05-12)

### Bug Fixes

- **frontend:** encode the redirect link for aai ([e3c365f](https://github.com/uzh-bf/klicker-uzh/commit/e3c365f6902651aa18db03a60febea2f1afb4f86))

## [1.8.0-rc.35](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.34...v1.8.0-rc.35) (2022-05-12)

### Bug Fixes

- **shibboleth:** ensure query is available in login ([4c4b4c9](https://github.com/uzh-bf/klicker-uzh/commit/4c4b4c9155d81c4c4fa3ab617fb47b502368683a))

## [1.8.0-rc.34](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.33...v1.8.0-rc.34) (2022-05-12)

### Other

- **frontend:** replace websocket link with official implementation ([8469585](https://github.com/uzh-bf/klicker-uzh/commit/84695858ff7fdfafb81022669ba2328653d64fb7))

## [1.8.0-rc.33](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.32...v1.8.0-rc.33) (2022-05-12)

### Other

- **frontend:** use encoded redirectPath for aai login ([202e3a7](https://github.com/uzh-bf/klicker-uzh/commit/202e3a7a8379147cc4f920b31aac3ec73d38be69))

## [1.8.0-rc.32](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.31...v1.8.0-rc.32) (2022-05-12)

### Other

- add redirect_to for AAI login ([805356c](https://github.com/uzh-bf/klicker-uzh/commit/805356cd1e5214dc233959d64238cf6fc02dcb0e))
- **frontend:** use uri component encoding and useEffect for redirect_to ([f0402b7](https://github.com/uzh-bf/klicker-uzh/commit/f0402b74ad7412a8ff604f962cb399d5c53c1a6f))

## [1.8.0-rc.31](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.30...v1.8.0-rc.31) (2022-05-12)

### Other

- **backend:** adjust email text for movo ([6769938](https://github.com/uzh-bf/klicker-uzh/commit/6769938da3abcee9b2d4323d47135a6d0a82e2bd))
- **docs:** add announcements and feedback to docs navbar ([80da897](https://github.com/uzh-bf/klicker-uzh/commit/80da89788bddd8772b942a98a2a6088790412c76))

## [1.8.0-rc.30](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.29...v1.8.0-rc.30) (2022-05-11)

### Enhancements

- **frontend:** automatically redirect the user to his previously visited site on login ([#2726](https://github.com/uzh-bf/klicker-uzh/issues/2726)) ([4513697](https://github.com/uzh-bf/klicker-uzh/commit/4513697fc447f2215ca335a9e4e6cd00b512965f))

### Other

- **deploy:** enable movo on prod ([f949aae](https://github.com/uzh-bf/klicker-uzh/commit/f949aae419be961b61ef1b80f246e2ecf2bbbe00))
- **deploy:** use existing postgres password ([9d92482](https://github.com/uzh-bf/klicker-uzh/commit/9d92482c54e650dd892d4e087a891eca5b4f4698))
- **docs:** remove blog link and add community ([07f0547](https://github.com/uzh-bf/klicker-uzh/commit/07f0547ebe1204b939c287783aba5e73836f8ea8))
- **docs:** update link to community ([5051beb](https://github.com/uzh-bf/klicker-uzh/commit/5051beb36e6ffe3981a0ff0b226e614bcc2ddb85))
- **frontend:** add redirect_to parameter when login missing ([0bf1c00](https://github.com/uzh-bf/klicker-uzh/commit/0bf1c0089989910cda1942f1be873badb193b37c))

## [1.8.0-rc.29](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.28...v1.8.0-rc.29) (2022-05-11)

## [1.8.0-rc.28](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.27...v1.8.0-rc.28) (2022-05-11)

### Other

- add apps/functions to version upgrader ([5abba62](https://github.com/uzh-bf/klicker-uzh/commit/5abba62126f59d0ed58a2b9db420853e347197d0))
- add movo and discourse to deployment configs ([52ee8ad](https://github.com/uzh-bf/klicker-uzh/commit/52ee8add76d275e0b066078af39bbc25e20b3c4c))
- **deploy:** add production config for klicker community discourse ([e2dbb97](https://github.com/uzh-bf/klicker-uzh/commit/e2dbb97dc0a115fd5470abf971d765d6534317c4))
- **functions:** add teams notification ([aca521d](https://github.com/uzh-bf/klicker-uzh/commit/aca521dc9097390e4c52e5fd4af633d8d0cbb715))
- **functions:** move to separate root-level directory ([73d1b76](https://github.com/uzh-bf/klicker-uzh/commit/73d1b768b661593bd5689fd68f5a3476ae3bb0f0))
- update version upgrader for new location of functions ([8b39b57](https://github.com/uzh-bf/klicker-uzh/commit/8b39b5711b6d2df182b625321462de23db59d84c))

## [1.8.0-rc.27](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.26...v1.8.0-rc.27) (2022-05-09)

### Bug Fixes

- remove browser tooltips on SC MC answer options on evaluation ([ab509e4](https://github.com/uzh-bf/klicker-uzh/commit/ab509e4ffec9b7b7a78fcdfd0f174c4f2d8f1e01))

### Enhancements

- initial work on serverless functions (movo import, add response) ([#2722](https://github.com/uzh-bf/klicker-uzh/issues/2722)) ([1d0d3c6](https://github.com/uzh-bf/klicker-uzh/commit/1d0d3c60907951ce1dd5103ac818dcd2f9caf935))

### Other

- add or replace links for new community platform ([da40464](https://github.com/uzh-bf/klicker-uzh/commit/da4046421fcc370b86021fb66dc43e09633f7d3d))
- lockfile maintenance ([3abd001](https://github.com/uzh-bf/klicker-uzh/commit/3abd001f70359cae63ac37dfed6826fcb1c7e505))
- lockfile maintenance ([f4d2d8a](https://github.com/uzh-bf/klicker-uzh/commit/f4d2d8abae4d3428fe909001e89e99c7884311e9))
- remove internal support email for external users ([167f40b](https://github.com/uzh-bf/klicker-uzh/commit/167f40b0a4b8676f4538ef84ee1499d834633fb9))
- replace missing user group form with link to community ([915baee](https://github.com/uzh-bf/klicker-uzh/commit/915baeee79abe59b8d63d8d99b0b3b29b2967160))

## [1.8.0-rc.26](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.25...v1.8.0-rc.26) (2022-05-08)

### Bug Fixes

- **frontend:** fixed markdown parsing issue in regex ([31ec878](https://github.com/uzh-bf/klicker-uzh/commit/31ec878d78b9650c2bced05a27f74aa616037546))

### Other

- **deploy:** update config for containers ([390bf25](https://github.com/uzh-bf/klicker-uzh/commit/390bf254bbd2a2e4c042a258ef193c45740a5188))
- lockfile maintenance ([d119e0d](https://github.com/uzh-bf/klicker-uzh/commit/d119e0dd561f9371cbd9ea0559268082b29e49f0))

## [1.8.0-rc.25](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.24...v1.8.0-rc.25) (2022-05-02)

### Enhancements

- **backend:** add the shortname to the redirect url as a username for discourse ([ffb042e](https://github.com/uzh-bf/klicker-uzh/commit/ffb042e392278ccb47b1856469f015840b6b3512))

## [1.8.0-rc.24](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.23...v1.8.0-rc.24) (2022-05-02)

### Features

- add endpoint to validate discourse login and redirect to the platform ([1a928be](https://github.com/uzh-bf/klicker-uzh/commit/1a928bed60c7cd671a39842b5d6842af45d0b86f))

### Other

- lockfile maintenance ([257dfe5](https://github.com/uzh-bf/klicker-uzh/commit/257dfe5263ae783cb8d508b4ef3b5ba16ab84814))

## [1.8.0-rc.23](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.22...v1.8.0-rc.23) (2022-05-02)

### Bug Fixes

- escaping special chars for slate state ([e19fd00](https://github.com/uzh-bf/klicker-uzh/commit/e19fd000c71aebf684ff8634135eb9e2aa810fbb))

## [1.8.0-rc.22](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.21...v1.8.0-rc.22) (2022-05-02)

### Bug Fixes

- **backend:** double escape backslashes to ensure correct latex rendering ([#2723](https://github.com/uzh-bf/klicker-uzh/issues/2723)) ([0405d7e](https://github.com/uzh-bf/klicker-uzh/commit/0405d7e355afa19e91f842b5fa773c7fbc669d23))

### Enhancements

- **docs:** add documentation for movo import to KlickerUZH ([2f0ddd5](https://github.com/uzh-bf/klicker-uzh/commit/2f0ddd5ddb78cccefb10464f404ccc691a935afb))

### Other

- **backend:** ignore db scripts .env ([5170951](https://github.com/uzh-bf/klicker-uzh/commit/51709516cdd8b20e58c46d936bf845fd7e61f177))
- **backend:** update copyright year in docs footer ([e5e93a2](https://github.com/uzh-bf/klicker-uzh/commit/e5e93a27eb5b0ba129f472df33d801eecad1511f))
- **docs:** adapt sponsoring docs ([90bb79a](https://github.com/uzh-bf/klicker-uzh/commit/90bb79a9792edcfaba1a61cf32640473885d7fea))
- **docs:** ensure description is not added redundantly ([7994474](https://github.com/uzh-bf/klicker-uzh/commit/799447495981843d09802cd1dfedfaaa8939d53d))
- **frontend:** add link to documentation from migration page instead of support email ([fb7322c](https://github.com/uzh-bf/klicker-uzh/commit/fb7322ceb9c30b0c13b65bf7a84ee0ca46e3292b))
- **frontend:** remove usage history from language build ([4a99806](https://github.com/uzh-bf/klicker-uzh/commit/4a99806826e0ea1c7ef2d417b72dbd018d171bd7))
- lockfile maintenance ([c836413](https://github.com/uzh-bf/klicker-uzh/commit/c83641379cde978b89705f39e665a15fad197301))
- update wording in movo documentation file ([96eaee9](https://github.com/uzh-bf/klicker-uzh/commit/96eaee95a8e5196fe7ca907ee9c912e5b9a39255))

## [1.8.0-rc.21](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.20...v1.8.0-rc.21) (2022-04-19)

### Bug Fixes

- **ui:** ensure that the package builds in docker ([04ff08b](https://github.com/uzh-bf/klicker-uzh/commit/04ff08b0398a29d40cf5a682a7ed90712f13a47f))

### Other

- **docs:** add keywords and description for blog posts and use cases ([f3140a8](https://github.com/uzh-bf/klicker-uzh/commit/f3140a85e874d25ab4eb6e9bdedda3bdd81c77a8))
- **docs:** update sponsoring contents ([3192858](https://github.com/uzh-bf/klicker-uzh/commit/31928582b35fc47016152730def28b8fac3042d0))

## [1.8.0-rc.20](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.19...v1.8.0-rc.20) (2022-04-19)

### Enhancements

- **frontend:** hide usage history and version dropdown if only one version of a question is available ([e332e25](https://github.com/uzh-bf/klicker-uzh/commit/e332e250683205ccaa11995da6e5ba23632feae4))

## [1.8.0-rc.19](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.18...v1.8.0-rc.19) (2022-04-19)

### Bug Fixes

- ensure that ui package is built in dev mode ([2f9a477](https://github.com/uzh-bf/klicker-uzh/commit/2f9a4777da49c2b0cae14aa921b16fff5c562c28))
- **ui:** ensure that dev mode of the ui package integrates well with apps ([36cb2ea](https://github.com/uzh-bf/klicker-uzh/commit/36cb2eac294b39a15a5701880a68ba1ebbf97f6f))

### Other

- **docs:** add draft for sponsoring ([7b6522d](https://github.com/uzh-bf/klicker-uzh/commit/7b6522d583c1939d81a9a35f77012ecc705f570b))
- **frontend:** hide contact info on movo page ([933833a](https://github.com/uzh-bf/klicker-uzh/commit/933833a967c2831396c4170073dc26f0447852fb))
- lockfile maintenance ([93101ab](https://github.com/uzh-bf/klicker-uzh/commit/93101ab15f240a590e3f8b397169e20d25f9371d))

## [1.8.0-rc.18](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.17...v1.8.0-rc.18) (2022-04-18)

### Other

- **deploy:** migrate transactional emails to SES with new replyTo option ([9b4933e](https://github.com/uzh-bf/klicker-uzh/commit/9b4933e2dcdc11e5b7c18f08f767cc76dab42ae4))
- **docs:** use png logo ([dc694fe](https://github.com/uzh-bf/klicker-uzh/commit/dc694fe685b0f4807d11913ef78fe114c0170838))

### Enhancements

- **backend:** enable question import from movo.ch ([#2720](https://github.com/uzh-bf/klicker-uzh/issues/2720)) ([88999b5](https://github.com/uzh-bf/klicker-uzh/commit/88999b5b6709108ad78bdffef4209520cce38875))

## [1.8.0-rc.17](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.16...v1.8.0-rc.17) (2022-04-09)

### Bug Fixes

- **backend:** allow email to be a string to include a display name ([ea16d51](https://github.com/uzh-bf/klicker-uzh/commit/ea16d516c27c904ea279fbcc42db208854fe6650))

## [1.8.0-rc.16](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.15...v1.8.0-rc.16) (2022-04-09)

### Other

- lockfile maintenance ([2932686](https://github.com/uzh-bf/klicker-uzh/commit/29326864ecf529734c6f2f5fd3be84bfb867236a))

### Enhancements

- **backend:** add replyTo for emails ([7b7291e](https://github.com/uzh-bf/klicker-uzh/commit/7b7291e3fe38be862a0c4c26c33d873cccba2006))

## [1.8.0-rc.15](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.14...v1.8.0-rc.15) (2022-04-09)

### Bug Fixes

- **ui:** embed necessary tailwind styles in the ui package ([bdc8d94](https://github.com/uzh-bf/klicker-uzh/commit/bdc8d94d5f6ef108e95159dec21188cf67d8aa23))

### Enhancements

- **docs:** improve page performance and SEO ([e4f946b](https://github.com/uzh-bf/klicker-uzh/commit/e4f946b338b1a2518ab5158c9174f0d58fd51e4e))
- **frontend:** add klicker favicon ([ee2414c](https://github.com/uzh-bf/klicker-uzh/commit/ee2414c99ddac1ab795de0c1cb31bda1dbd3d70e))

### Other

- add app .env files to repo as they contain only dev values ([d164056](https://github.com/uzh-bf/klicker-uzh/commit/d1640566cebd1bb5dceb712045d7cdb891df00c6))
- **deploy:** adapt autoscaling params ([4d5bd44](https://github.com/uzh-bf/klicker-uzh/commit/4d5bd44a208a7fa54387246d80672ed272342188))
- **docs:** add robots.txt, favicon, and extended caching config ([3127c4b](https://github.com/uzh-bf/klicker-uzh/commit/3127c4b12038c3628e51becdcd953117145b990a))
- **docs:** improve image quality and embed SVG logo ([9f9e427](https://github.com/uzh-bf/klicker-uzh/commit/9f9e427e2c983ea5398b550bd81c6e9b62242b77))
- **docs:** update algolia search api key and matmomo url ([d771dc7](https://github.com/uzh-bf/klicker-uzh/commit/d771dc74d3b9612bcd42b68b36255609efd4e25a))
- **docs:** update config for matomo, ideal image, and algolia ([832497e](https://github.com/uzh-bf/klicker-uzh/commit/832497e5be426541e224ec4a82cb224f8aac33bd))
- **README:** update links ([05b6de3](https://github.com/uzh-bf/klicker-uzh/commit/05b6de3ec9f8aab4aa127b945fa74d5f65bb4fac))
- remove cruft related to draft.js ([cfb2e58](https://github.com/uzh-bf/klicker-uzh/commit/cfb2e5808835c7bcc99a69cddfeb9dc66cb93787))

## [1.8.0-rc.14](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.13...v1.8.0-rc.14) (2022-04-04)

### Other

- **deploy:** add repositories to helmfiles and update doppler app ([8014688](https://github.com/uzh-bf/klicker-uzh/commit/80146885bec18a93b3a9cbdc7e0c54308d02e6cd))
- **frontend:** actionbar migration to tailwind, eslint fixes ([c1507ea](https://github.com/uzh-bf/klicker-uzh/commit/c1507ea7f3a294cd880a8aa7da50e184d8842eaa))
- **frontend:** fix typos from migration ([60b9e53](https://github.com/uzh-bf/klicker-uzh/commit/60b9e5371e147d5026476415fe9c3903122bb8f8))
- **frontend:** migrate question component to tailwind ([16da031](https://github.com/uzh-bf/klicker-uzh/commit/16da031ce3e238a2d5307263bc4b9ddd5053e873))
- **frontend:** sessionlist migration to tailwind, eslint fixes ([59b0a82](https://github.com/uzh-bf/klicker-uzh/commit/59b0a8226cc4e83fdbcbc309240bd8a3a48bde59))
- lockfile maintenance ([613d435](https://github.com/uzh-bf/klicker-uzh/commit/613d43597db2a056763fd4902593a359b84a1b4e))

### Enhancements

- **backend:** populate new user accounts with demo data ([#2650](https://github.com/uzh-bf/klicker-uzh/issues/2650)) ([6237069](https://github.com/uzh-bf/klicker-uzh/commit/6237069055e620f2d8cca2a6086fe68d06156c08))

## [1.8.0-rc.13](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.12...v1.8.0-rc.13) (2022-03-28)

### Bug Fixes

- **frontend:** fixed pdf export/print of session evaluation ([e8c4cbf](https://github.com/uzh-bf/klicker-uzh/commit/e8c4cbf42b8d4da91ada714dfbb7a9f0a011503e))
- **frontend:** ignore md list syntax at the beginning of SC and MC responses ([1c4afc9](https://github.com/uzh-bf/klicker-uzh/commit/1c4afc999b7a9e7e9d2a85dc13899eeadd6fbd25))
- **frontend:** improve ellipsis shortened answers on evaluation layout and add compatibility with formulas ([937ed3d](https://github.com/uzh-bf/klicker-uzh/commit/937ed3dcdc20aac20d7f56e7fe767b19ec181fea))
- **frontend:** match all markdown list styles in answering options and reduce font weight ([9e1b4c3](https://github.com/uzh-bf/klicker-uzh/commit/9e1b4c387853ec82aa01b01daafae8b2eceeb983))
- **frontend:** only show ellipsis if something is cut after including all partially included formulas ([0487fa6](https://github.com/uzh-bf/klicker-uzh/commit/0487fa6f36aa725e36fbd1f4ac80aad181a248e3))
- **frontend:** solve issue with NR questions on evaluation ([0a52ce8](https://github.com/uzh-bf/klicker-uzh/commit/0a52ce875bfb8277715ef61c2cc75c159910192d))

### Other

- **docs:** create stub file for movo migration ([a6c21ca](https://github.com/uzh-bf/klicker-uzh/commit/a6c21ca86f0d5aea962ee36d4653e4c0e1dbda93))
- **frontend:** migrate most of the evaluation layout to tailwind to prepare restyling ([995d2cb](https://github.com/uzh-bf/klicker-uzh/commit/995d2cbc39de1a8960395cce2e8c8a766a1e0afa))
- **frontend:** reworked evaluation layout without css grid ([e924b1e](https://github.com/uzh-bf/klicker-uzh/commit/e924b1e63203ce303e6bc926463d71a6c2143f0c))
- **frontend:** simplify tailwind logic in multiple components ([3f55654](https://github.com/uzh-bf/klicker-uzh/commit/3f55654aba8dc614adffb09f2b35b19d3d087d98))

### Enhancements

- **frontend:** added functionality to collapse long questions on evaluation view ([663e3ee](https://github.com/uzh-bf/klicker-uzh/commit/663e3ee3fe8d92e8380d1bca574f96e563759011))

## [1.8.0-rc.12](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.11...v1.8.0-rc.12) (2022-03-08)

### Bug Fixes

- **backend:** remove break tags from description and add parsing for question editing ([018ec3e](https://github.com/uzh-bf/klicker-uzh/commit/018ec3e2bb77d18240e06fc5ee5831548eff7d47))
- **backend:** special characters now included in unescaped form in description ([c2932ed](https://github.com/uzh-bf/klicker-uzh/commit/c2932ede335a57878a687508feaeb3486f232aa5))
- **frontend:** ensure that something is returned from ellipsis ([25e0695](https://github.com/uzh-bf/klicker-uzh/commit/25e06953db242be68c9a918f5acad89e51ae54af))

## [1.8.0-rc.11](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.10...v1.8.0-rc.11) (2022-03-06)

### Bug Fixes

- **deploy:** ensure that ingress is not recreated on deployments and update QA deployment for sentry ([c6e31ff](https://github.com/uzh-bf/klicker-uzh/commit/c6e31ffa0d3e57710e8876db67a45aa9d61a70c1))
- **frontend:** update apollo cache config based on next example changes ([56f2528](https://github.com/uzh-bf/klicker-uzh/commit/56f25282d84d86ae4ad01ca7e5ae4a51301c018b))

## [1.8.0-rc.10](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.9...v1.8.0-rc.10) (2022-03-04)

### Bug Fixes

- **frontend:** try/catch on Notification constructor ([63d3bc1](https://github.com/uzh-bf/klicker-uzh/commit/63d3bc1a29b32d2a784ba8bfda5c9f49ef0b29ee))

## [1.8.0-rc.9](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.8...v1.8.0-rc.9) (2022-03-04)

### Bug Fixes

- **frontend:** ensure that sentry config is read correctly using next/config ([01e657a](https://github.com/uzh-bf/klicker-uzh/commit/01e657af99faaea5ab01a4beb6caf05af42e7751))

## [1.8.0-rc.8](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.7...v1.8.0-rc.8) (2022-03-03)

### Other

- **build:** ensure that node 16.14 is used in all stages of the docker container ([c2f7e24](https://github.com/uzh-bf/klicker-uzh/commit/c2f7e24be22eb5fd87018499482b55967fe3364c))

## [1.8.0-rc.7](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.6...v1.8.0-rc.7) (2022-03-03)

### Bug Fixes

- **frontend:** ensure sentry client is injected correctly ([0e482eb](https://github.com/uzh-bf/klicker-uzh/commit/0e482eb4c30b97914d63b627b015f8a9693d76e4))

### Other

- **frontend:** ensure dsn will be read from env ([86af2d9](https://github.com/uzh-bf/klicker-uzh/commit/86af2d998fd02da1e8628517d7f2da5947d96b87))

## [1.8.0-rc.6](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.5...v1.8.0-rc.6) (2022-03-03)

### Bug Fixes

- **deploy:** ensure public env sentry dsn is set ([6ec8301](https://github.com/uzh-bf/klicker-uzh/commit/6ec830115a7e6687a76b72ebfe71a66f1e0f0f44))
- **frontend:** get sentry dsn from public env ([db338e0](https://github.com/uzh-bf/klicker-uzh/commit/db338e0ee34cd33014ef5a16afaeff1853abc7a3))

## [1.8.0-rc.5](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.4...v1.8.0-rc.5) (2022-03-03)

### Other

- **frontend:** sentry rework ([49f33ee](https://github.com/uzh-bf/klicker-uzh/commit/49f33ee7ec33f8fb88b212733d097fbde1eb3206))

## [1.8.0-rc.4](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.3...v1.8.0-rc.4) (2022-03-03)

### Bug Fixes

- **deploy:** ensure that public is injected into the docker image ([a01ed39](https://github.com/uzh-bf/klicker-uzh/commit/a01ed396e6040bffee96a0c621be980388faa5b7))

### Other

- **deploy:** add sentry config for frontend ([c0eb641](https://github.com/uzh-bf/klicker-uzh/commit/c0eb641bde7ed5f2782bee18a2ba21642fc3955b))
- **frontend:** upgrade @sentry/nextjs ([c31900c](https://github.com/uzh-bf/klicker-uzh/commit/c31900cf06a07596308d6c0af0f5b07320071007))

## [1.8.0-rc.3](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.2...v1.8.0-rc.3) (2022-03-03)

### Other

- update resources and loaderio ([cdda203](https://github.com/uzh-bf/klicker-uzh/commit/cdda20358165436623ed76704a20e436bc99f65e))

## [1.8.0-rc.2](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.1...v1.8.0-rc.2) (2022-03-01)

### Bug Fixes

- ensure that public evaluation works ([7557012](https://github.com/uzh-bf/klicker-uzh/commit/7557012f09455ba0c51553eaf53b04a9de2eabf1))
- ensure that questions are not shown again to students ([479e7fb](https://github.com/uzh-bf/klicker-uzh/commit/479e7fb22bdbf9598bf028430b943c1915c45896))

### Other

- lockfile maintenance ([3953804](https://github.com/uzh-bf/klicker-uzh/commit/39538042bf1bf1416b1a6d4f55fd1bb4faa088d4))

## [1.8.0-rc.1](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-rc.0...v1.8.0-rc.1) (2022-02-22)

### Bug Fixes

- **deploy:** update prd environment configuration ([08c33c5](https://github.com/uzh-bf/klicker-uzh/commit/08c33c5b15c772814f2e5e2255f6468025e420c9))
- **frontend:** apply markdown pipeline only on contents longer than 2 characters ([08eece9](https://github.com/uzh-bf/klicker-uzh/commit/08eece9db60c7830658bb1fec236c0204c3dd5ba))

### Other

- **backend:** add version of the 22FS newsletter ([7dbc47a](https://github.com/uzh-bf/klicker-uzh/commit/7dbc47a5f00b3ae1807bee1dd5dac04e8f38d2f2))
- **deploy:** increase replica counts for prod env ([4b4e5ef](https://github.com/uzh-bf/klicker-uzh/commit/4b4e5ef24b94c8aaea2b6cc3190d92a826b81721))
- **deploy:** remove staging env ([e143a53](https://github.com/uzh-bf/klicker-uzh/commit/e143a53127f54519665d68477389d79b007c4e93))
- **deploy:** update resource configuration of chart ([fc61bd4](https://github.com/uzh-bf/klicker-uzh/commit/fc61bd4090b696fb137ec006e8052d88ee821192))
- **frontend:** update survey links ([8e89a5b](https://github.com/uzh-bf/klicker-uzh/commit/8e89a5b0064d75a57103133818239e074982e986))
- lockfile maintenance ([3dc9adb](https://github.com/uzh-bf/klicker-uzh/commit/3dc9adb631de1e422cb92915072ade2712b8e8cf))

## [1.8.0-rc.0](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-beta.5...v1.8.0-rc.0) (2022-02-20)

### Bug Fixes

- **frontend:** miscellaneous issues with latex display ([929e3e5](https://github.com/uzh-bf/klicker-uzh/commit/929e3e5d805751eb7795e640ee93ba1526fcffcc))
- **frontend:** use rem for formula font sizes ([a97137e](https://github.com/uzh-bf/klicker-uzh/commit/a97137ede6cdbe8d8868e0ac64f609dbf1e956fe))

### Documentation

- update docs with new slate editor component screenshots and short description ([11cbdde](https://github.com/uzh-bf/klicker-uzh/commit/11cbdde729a3fe8f8dd7775ce06affba24a66d82))

### Other

- adapt formula font size ([a02d2a4](https://github.com/uzh-bf/klicker-uzh/commit/a02d2a45bd9350cad23c3826fb9972393b2004af))
- **frontend:** add tooltip to available choices SC MC to mention markdown and latex support ([6112fdf](https://github.com/uzh-bf/klicker-uzh/commit/6112fdfea645e5924dc98ccab7b2dadee184d1bc))
- **frontend:** reduce font size of formulas in answer options ([20c4dd2](https://github.com/uzh-bf/klicker-uzh/commit/20c4dd29c0f59c575bccb3cd7ddf773098d08070))

### Enhancements

- **deploy:** add the aks storage class for ZRS and increase node count ([b30426a](https://github.com/uzh-bf/klicker-uzh/commit/b30426a4929e433175744c9d40927da5ed5ec1f6))
- **docs:** add better uptime announcement script ([610929b](https://github.com/uzh-bf/klicker-uzh/commit/610929b32909376d0cd3e269ad8a642072050490))

## [1.8.0-beta.5](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-beta.4...v1.8.0-beta.5) (2022-02-19)

### Bug Fixes

- **deploy:** ensure that next config is available in dockerfile ([efcbb02](https://github.com/uzh-bf/klicker-uzh/commit/efcbb02151cc8219fc6f47edaf9339edce7305fb))
- **frontend:** ensure that the SC option input does not lose focus after one char ([af3aa7a](https://github.com/uzh-bf/klicker-uzh/commit/af3aa7aa74d9c0f4f52ec95d4d5b2ff649cd9a31))

## [1.8.0-beta.4](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-beta.3...v1.8.0-beta.4) (2022-02-19)

### Bug Fixes

- **frontend:** use params.shortname on the join page ([86f4665](https://github.com/uzh-bf/klicker-uzh/commit/86f466521cdbd4a611334266a62dd2bde12526a4))

## [1.8.0-beta.3](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-beta.2...v1.8.0-beta.3) (2022-02-19)

### Other

- **frontend:** refactor code to allow for ESM imports ([#2715](https://github.com/uzh-bf/klicker-uzh/issues/2715)) ([8eada87](https://github.com/uzh-bf/klicker-uzh/commit/8eada870f80121363d26be5ce5f181e8282cbd5a))
- **frontend:** remove unused logging ([9661aff](https://github.com/uzh-bf/klicker-uzh/commit/9661aff2c5f3265a95e20a11d9750668e42e51c5))
- **frontend:** update docs links throughout frontend ([d03cb75](https://github.com/uzh-bf/klicker-uzh/commit/d03cb75cff0b793846f7bdeca2e5d0be2b0afdb0))

## [1.8.0-beta.2](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-beta.1...v1.8.0-beta.2) (2022-02-19)

### Enhancements

- **frontend:** add question preview to question edit modal ([0a9678f](https://github.com/uzh-bf/klicker-uzh/commit/0a9678f131f73010680bd018c92aeb67454d0204))
- **frontend:** render formulas in answer options ([ab5d41a](https://github.com/uzh-bf/klicker-uzh/commit/ab5d41aa4718b2cbd8d8d760fac8f5d9d06225ed))
- **frontend:** split buttons for inline and centered formulas ([e0d40e4](https://github.com/uzh-bf/klicker-uzh/commit/e0d40e4441dfb02176bf784f50c5c6fcaf0e8aa2))

### Other

- **db:** add migration script for 1.8 upgrade ([#2714](https://github.com/uzh-bf/klicker-uzh/issues/2714)) ([18ff160](https://github.com/uzh-bf/klicker-uzh/commit/18ff160018ec8e614f2234d007f4aaba9db4a2de))
- **frontend:** remove references to confusion flag ([ac9bc14](https://github.com/uzh-bf/klicker-uzh/commit/ac9bc14ad3f93208f6d702c36e9622f4e7984992))
- minor style fix after modifications of custom tooltips ([b8a1961](https://github.com/uzh-bf/klicker-uzh/commit/b8a196122d492f832cb14460e460f87a9685a5e5))
- remove cruft helmfile ([a827ff6](https://github.com/uzh-bf/klicker-uzh/commit/a827ff6fa5260623e139cdc702e82270743474a3))

## [1.8.0-beta.1](https://github.com/uzh-bf/klicker-uzh/compare/v1.8.0-beta.0...v1.8.0-beta.1) (2022-02-18)

### Bug Fixes

- **frontend:** add params for useMarkdown ([a079372](https://github.com/uzh-bf/klicker-uzh/commit/a079372c489b9d29365585ab779a6be27f64ae1b))

### Other

- **deploy:** pin versions of faculties and prod deployments ([0b8a5ca](https://github.com/uzh-bf/klicker-uzh/commit/0b8a5ca29758eb756506d71a01daea4d02eceaec))

## [1.8.0-beta.0](https://github.com/uzh-bf/klicker-uzh/compare/v1.7.0...v1.8.0-beta.0) (2022-02-18)

### Features

- **deploy:** add azure deployment automations with pulumi ([#2712](https://github.com/uzh-bf/klicker-uzh/issues/2712)) ([2795e1e](https://github.com/uzh-bf/klicker-uzh/commit/2795e1e7285f37182f90d84707f47716e4ee5a57))
- **frontend:** new question content editor with formula capabilities ([#2707](https://github.com/uzh-bf/klicker-uzh/issues/2707)) ([bffb112](https://github.com/uzh-bf/klicker-uzh/commit/bffb1128cc2f030fa044c292bf96d40a9359c20d))

### Bug Fixes

- **docs:** disable ideal image plugin for now ([9b234c7](https://github.com/uzh-bf/klicker-uzh/commit/9b234c739bf8e2b81a4d63d1221843465e71752c))
- **frontend:** fixed session evaluation button disabling logic ([7532c79](https://github.com/uzh-bf/klicker-uzh/commit/7532c792c7025c69279ab2cbfb94470553e35e4d))
- **README:** update link to hero image ([90b8bed](https://github.com/uzh-bf/klicker-uzh/commit/90b8bedfae6d980f29bd20e6fdc1392b7d8418de))
- **README:** update link to KlickerUZH logo ([42e188e](https://github.com/uzh-bf/klicker-uzh/commit/42e188eba35360f001731a035460b0f1cefac837))

### Dependencies

- add turborepo ([6fc9075](https://github.com/uzh-bf/klicker-uzh/commit/6fc907573f254f326f0289aaf0e20025d91c07aa))

### Enhancements

- **docs:** add a use case for the confusion barometer ([#2668](https://github.com/uzh-bf/klicker-uzh/issues/2668)) ([9bb47a3](https://github.com/uzh-bf/klicker-uzh/commit/9bb47a32e2f735fd9bd5f4949965ce21d6796282))
- **docs:** add december 21 project update ([d1cdc17](https://github.com/uzh-bf/klicker-uzh/commit/d1cdc17f8e77ed62c71479b92210017cc54d1b4e))
- **docs:** add new audience interaction features to docs ([fbdc51b](https://github.com/uzh-bf/klicker-uzh/commit/fbdc51b0c451b068bcfa9819f9ec35e78ee868e3))
- **docs:** add remote teaching to QA use case ([13e05b4](https://github.com/uzh-bf/klicker-uzh/commit/13e05b4f019cbefa458d0439c35bdaab4324586a))
- **docs:** add use case listing to roadmap items ([5ffe677](https://github.com/uzh-bf/klicker-uzh/commit/5ffe6778ba8bd869d82996e98a64098d91fecbfd))
- **docs:** initial use case for q&a ([eaf27bb](https://github.com/uzh-bf/klicker-uzh/commit/eaf27bb541ed0acbf7a09e9521fa34161150fc3c))
- **docs:** migrate landing page into docusaurus documentation and new monorepo solution ([#2659](https://github.com/uzh-bf/klicker-uzh/issues/2659)) ([9275120](https://github.com/uzh-bf/klicker-uzh/commit/927512043e8b978c5874bb524eac5c5ff321e28b))
- **docs:** update use cases with feedbacks ([f7f431d](https://github.com/uzh-bf/klicker-uzh/commit/f7f431d7a9338e8f0ff860607df45177fd74faf0))
- **landing:** redirect /community to MS teams ([a39f7fa](https://github.com/uzh-bf/klicker-uzh/commit/a39f7fa5ded2e6ba70c012f9cdc1d1e2f025d484))

### Other

- create new stub dockerfiles ([004c7b8](https://github.com/uzh-bf/klicker-uzh/commit/004c7b87ed16261005882e0124c4d3e9fd54643a))
- **docs:** hide the implementation part ([4ef1bd4](https://github.com/uzh-bf/klicker-uzh/commit/4ef1bd43d98b319b6b81b94b123eac6c0bda4e75))
- **docs:** upgrade docusaurus and change port to 5000 ([0692cba](https://github.com/uzh-bf/klicker-uzh/commit/0692cbadcc8fdd46ba0d572c80167d1dc46e054b))
- **frontend:** migration of session list to tailwind css where possible ([eefe9fe](https://github.com/uzh-bf/klicker-uzh/commit/eefe9fedbc2adabf23970c490cb5c6cb4617ac3a))
- **frontend:** migration of several small components to tailwind css ([549cd48](https://github.com/uzh-bf/klicker-uzh/commit/549cd48ec6efcaff63b181a8304ebd724a742532))
- update docker configurations and monorepo setup ([#2710](https://github.com/uzh-bf/klicker-uzh/issues/2710)) ([1918191](https://github.com/uzh-bf/klicker-uzh/commit/1918191f491000bc5f1fc8bd20325ab78d47ab72))

## [1.7.0](https://github.com/uzh-bf/klicker-uzh/compare/v1.7.0-rc.0...v1.7.0) (2021-12-07)

### Other

- **deploy:** update appVersion on faculties instance ([6d20824](https://github.com/uzh-bf/klicker-uzh/commit/6d2082462158f5c060994706047bbdf5c009e99c))

## [1.7.0-rc.0](https://github.com/uzh-bf/klicker-uzh/compare/v1.7.0-beta.3...v1.7.0-rc.0) (2021-12-05)

### Bug Fixes

- **frontend:** also show confusionbarometer on evaluation page for a single feedback ([183d91e](https://github.com/uzh-bf/klicker-uzh/commit/183d91e00c483e9bd885243019f68116e6bf98b4))

### Enhancements

- add teams notifications on important events ([5f9675c](https://github.com/uzh-bf/klicker-uzh/commit/5f9675c0a2df72f85565245174d395458b9f1505))

## [1.7.0-beta.3](https://github.com/uzh-bf/klicker-uzh/compare/v1.7.0-beta.2...v1.7.0-beta.3) (2021-12-04)

### Other

- **deploy:** ensure that prod and faculties are not deployed by default ([8f0cf24](https://github.com/uzh-bf/klicker-uzh/commit/8f0cf241c5a2bb9ef01d5a39d79f37404246ecb4))
- **docs:** pin node to 16 ([ae6119f](https://github.com/uzh-bf/klicker-uzh/commit/ae6119fda46799b44ab90eb7c8813217741a1b0a))

### Enhancements

- **frontend:** rework welcome page with tailwind and updated contents ([#2647](https://github.com/uzh-bf/klicker-uzh/issues/2647)) ([2701914](https://github.com/uzh-bf/klicker-uzh/commit/2701914999b4426b8f0856e2f2c41a556fa485c4))

## [1.7.0-beta.2](https://github.com/uzh-bf/klicker-uzh/compare/v1.7.0-beta.1...v1.7.0-beta.2) (2021-12-02)

### Other

- **backend:** remove duplicated code for confusion aggregation ([f3b417f](https://github.com/uzh-bf/klicker-uzh/commit/f3b417f3679de36b81e98046729cb562a0a6aba6))
- **deploy:** don't install qa deployment by default ([9f47bc3](https://github.com/uzh-bf/klicker-uzh/commit/9f47bc3bc9f35295dbdc2fe1c01b01283d0ae734))
- **deploy:** fix faculties to 1 replica ([8a92c4b](https://github.com/uzh-bf/klicker-uzh/commit/8a92c4bfe158fc209883343b7078f13877dee3d8))
- **deploy:** tune resources based on monitoring ([9184260](https://github.com/uzh-bf/klicker-uzh/commit/918426001837a3304bf8747f8186c01d0630e8b3))

### Enhancements

- **deploy:** add vertical pod autoscaler and enable instead of HPA ([cf702e8](https://github.com/uzh-bf/klicker-uzh/commit/cf702e8b0b5bc48f91b26f87fa3ea53eba3c8424))
- **frontend:** improve layout of running session page ([#2637](https://github.com/uzh-bf/klicker-uzh/issues/2637)) ([4e003a5](https://github.com/uzh-bf/klicker-uzh/commit/4e003a5267a04794220bd3fbe9d97446f48fe4db))
- **landing:** update page for betteruptime integration ([df82aa1](https://github.com/uzh-bf/klicker-uzh/commit/df82aa186795cb2666efce79b7f5058c48f9e0b7))

## [1.7.0-beta.1](https://github.com/uzh-bf/klicker-uzh/compare/v1.7.0-beta.0...v1.7.0-beta.1) (2021-11-30)

### Bug Fixes

- **frontend:** ensure that the survey dismiss icon is always visible and that the banner is not shown in creation mode ([e0cac4f](https://github.com/uzh-bf/klicker-uzh/commit/e0cac4fabd4491f60b45badd85e3218ab259d322))

### Enhancements

- **deploy:** add priority classes to redis ([fc6d151](https://github.com/uzh-bf/klicker-uzh/commit/fc6d1512c3151fdb59ac5b3cf800db50e35a363c))
- **frontend:** put open feedbacks on top of resolved ([b62f02f](https://github.com/uzh-bf/klicker-uzh/commit/b62f02f092f40b82503387155ae9edfac203cd9f))

## [1.7.0-beta.0](https://github.com/uzh-bf/klicker-uzh/compare/v1.7.0-alpha.7...v1.7.0-beta.0) (2021-11-28)

### Bug Fixes

- **frontend:** replace invalid tailwind color for top-border on lecturer cockpit ([cf51d5f](https://github.com/uzh-bf/klicker-uzh/commit/cf51d5f36c523c8d9797ee7db17ea1b111ba6472))

### Enhancements

- **deploy:** add deployment strategies and priority classes ([1f72e47](https://github.com/uzh-bf/klicker-uzh/commit/1f72e4788453396399665aaf0c33d9dfc4dcd026))

## [1.7.0-alpha.7](https://github.com/uzh-bf/klicker-uzh/compare/v1.7.0-alpha.6...v1.7.0-alpha.7) (2021-11-28)

### Other

- **ci:** add chart releaser action ([fccc09c](https://github.com/uzh-bf/klicker-uzh/commit/fccc09c2c9b61b387c1c4dd99e4640b10e7c7649))
- **deploy:** move chart into subdirectory of charts dir ([f52cb55](https://github.com/uzh-bf/klicker-uzh/commit/f52cb55e8396a4b714d71102cdee5df75cf7155e))
- remove cruft nvmrc ([0a11bf1](https://github.com/uzh-bf/klicker-uzh/commit/0a11bf193aaa6352f92bb00485a6bda2f4163b41))

### Enhancements

- chatwoot only on selected pages and with custom base url ([4b57e26](https://github.com/uzh-bf/klicker-uzh/commit/4b57e266e381b6583c4907b1e5b8c912bc81e056))

## [1.7.0-alpha.6](https://github.com/uzh-bf/klicker-uzh/compare/v1.7.0-alpha.5...v1.7.0-alpha.6) (2021-11-28)

### Bug Fixes

- **backend:** corrected range of output values for real-time confusion barometer ([b9e4fbf](https://github.com/uzh-bf/klicker-uzh/commit/b9e4fbf13cc9e2d37a1ee4bb092208d94ee01a95))
- **frontend:** feedback field on student view only shrinks if empty ([7bc5b99](https://github.com/uzh-bf/klicker-uzh/commit/7bc5b99870b1e12b2c24bb1196f7c1a52a3bb5f2))
- **frontend:** layout shift on login page on AAI login ([278ff97](https://github.com/uzh-bf/klicker-uzh/commit/278ff97ede349a6d20e0bbf4371805be74364d87))

### Enhancements

- add confusion data with color bar on lecturer cockpit screen ([#2640](https://github.com/uzh-bf/klicker-uzh/issues/2640)) ([d560c80](https://github.com/uzh-bf/klicker-uzh/commit/d560c80a1b17049665cca0ee2064eab21b6d8b2a))
- display aggregated confusionBarometer data on evaluation page ([#2631](https://github.com/uzh-bf/klicker-uzh/issues/2631)) ([4132260](https://github.com/uzh-bf/klicker-uzh/commit/4132260fc693ca2b92711013e8892fbf8bc6789c))
- indicate number of feedbacks on lecturer confusion barometer ([a21e5af](https://github.com/uzh-bf/klicker-uzh/commit/a21e5af42a4bee205820a10d1a0fb60419794f9c))

### Other

- **deploy:** add saskia to persisted users ([bbbb19c](https://github.com/uzh-bf/klicker-uzh/commit/bbbb19cba0294ee300728b6638073ec44d84b5b2))
- **deploy:** move persistedUsers to secret ([e8a3838](https://github.com/uzh-bf/klicker-uzh/commit/e8a38382130a4dc07b5951eaf1fd462f82ee4223))
- **deploy:** update deployment settings with specific kube context ([c115f09](https://github.com/uzh-bf/klicker-uzh/commit/c115f0946b1ed25aef14d218d2f38e36644b7919))
- **deps:** small upgrade of next deps ([9b209ae](https://github.com/uzh-bf/klicker-uzh/commit/9b209ae438e521ece827fed277122e0580a3da35))
- **frontend:** add chatwoot token ([0b12e6e](https://github.com/uzh-bf/klicker-uzh/commit/0b12e6e00daab1fa161b4c82ab3f89dc10b3057c))

## [1.7.0-alpha.5](https://github.com/uzh-bf/klicker-uzh/compare/v1.7.0-alpha.4...v1.7.0-alpha.5) (2021-11-16)

### Enhancements

- add random selection of questions within a block for experimental polling ([#2622](https://github.com/uzh-bf/klicker-uzh/issues/2622)) ([005c952](https://github.com/uzh-bf/klicker-uzh/commit/005c9526837aff8097382ed57ad68d7a0426eae9))

## [1.7.0-alpha.4](https://github.com/uzh-bf/klicker-uzh/compare/v1.7.0-alpha.3...v1.7.0-alpha.4) (2021-11-16)

### Enhancements

- **frontend:** add alternative confusion input with a 5-point slider ([#2629](https://github.com/uzh-bf/klicker-uzh/issues/2629)) ([f27ef82](https://github.com/uzh-bf/klicker-uzh/commit/f27ef820a3e4e6d739a00560fda07313f81d7523))

## [1.7.0-alpha.3](https://github.com/uzh-bf/klicker-uzh/compare/v1.7.0-alpha.2...v1.7.0-alpha.3) (2021-11-16)

### Bug Fixes

- **frontend:** ensure that words break naturally and that there is no max-width on join ([560681c](https://github.com/uzh-bf/klicker-uzh/commit/560681ca29a59b76db7e0d8b2c4314dc1aaab24b))

## [1.7.0-alpha.2](https://github.com/uzh-bf/klicker-uzh/compare/v1.7.0-alpha.1...v1.7.0-alpha.2) (2021-11-16)

### Bug Fixes

- **frontend:** ensure that storedResponses do not break the join screen ([848c07e](https://github.com/uzh-bf/klicker-uzh/commit/848c07ee8aceac000c976b17a63f2c933a4f333c))

### Other

- add happo config ([751e6ca](https://github.com/uzh-bf/klicker-uzh/commit/751e6ca393ef5116124f872e2c82b98c7e815de1))
- **deploy:** add new instance ([f76a35d](https://github.com/uzh-bf/klicker-uzh/commit/f76a35da374cdce8cb18b57bc7b0141b4f319f91))

## [1.7.0-alpha.1](https://github.com/uzh-bf/klicker-uzh/compare/v1.7.0-alpha.0...v1.7.0-alpha.1) (2021-11-14)

### Bug Fixes

- **backend:** return feedbacks for Q&A in the same sort order as expected ([64696ce](https://github.com/uzh-bf/klicker-uzh/commit/64696cea684c86681d37136a0612a7417253ad41))
- **frontend:** improve sorting of feedbacks on join session ([34aa30b](https://github.com/uzh-bf/klicker-uzh/commit/34aa30b2069537008cbfb7dc3aa38c95f31edaeb))
- **frontend:** reverse sorting of resolved feedbacks ([dd9f59b](https://github.com/uzh-bf/klicker-uzh/commit/dd9f59b294d1659d64e3401b6e3db25b77b67b08))

### Other

- **frontend:** push web vitals ([9328608](https://github.com/uzh-bf/klicker-uzh/commit/9328608315318dabc91abdc30e1afad4c2cfecac))
- **frontend:** reverse order of route path and web vital name ([8d222c7](https://github.com/uzh-bf/klicker-uzh/commit/8d222c7d6bdbed962f07111cfe6955fb1cad7dd4))

## [1.7.0-alpha.0](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.3-alpha.25...v1.7.0-alpha.0) (2021-11-14)

### Features

- **frontend:** reintroduce confusion barometer ([#2619](https://github.com/uzh-bf/klicker-uzh/issues/2619)) ([040881b](https://github.com/uzh-bf/klicker-uzh/commit/040881bc5bfd11ac70681bf90435d12974cedbd1))

### [1.6.3-alpha.25](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.3-alpha.24...v1.6.3-alpha.25) (2021-11-12)

### Bug Fixes

- **deploy:** ensure that shib service is deployed on klicker-prod ([e4e3cbd](https://github.com/uzh-bf/klicker-uzh/commit/e4e3cbd7e81ca866ce368a5e80198334dbe5eaaa))
- **frontend:** add try/catch in SSR of join page ([7ea1b8d](https://github.com/uzh-bf/klicker-uzh/commit/7ea1b8d8cf59cf436554d2d251d9dcd1ccfa434e))

### [1.6.3-alpha.24](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.3-alpha.23...v1.6.3-alpha.24) (2021-11-12)

### Bug Fixes

- **frontend:** both student view parts visible when starting on mobile feedback view and expanding window size ([02bdc09](https://github.com/uzh-bf/klicker-uzh/commit/02bdc09c66935ef119e07a5fcb8e8bdf2d07ff61))
- **frontend:** fixed feedback ordering on student view ([6d6902d](https://github.com/uzh-bf/klicker-uzh/commit/6d6902d63abe1f65e7c5b81adcdc80e17c1e0f14))
- typo in docker compose file ([953bc12](https://github.com/uzh-bf/klicker-uzh/commit/953bc1259c569ec513f4df8a6a2eb151ee484678))

### Other

- add question pool image to README ([1a8c958](https://github.com/uzh-bf/klicker-uzh/commit/1a8c958717aa3d9ac03a784b4e764e1f706ff049))
- **frontend:** add links and mentions of our active surveys ([#2625](https://github.com/uzh-bf/klicker-uzh/issues/2625)) ([4bf67a0](https://github.com/uzh-bf/klicker-uzh/commit/4bf67a06aebe7e8d2fcac4f07144f822944383fc))
- **frontend:** convert studentView to tailwind ([aa0d15e](https://github.com/uzh-bf/klicker-uzh/commit/aa0d15e169876654c3e0299f38881e2cf77be70a))
- **landing:** add scaled question pool image ([2d1e007](https://github.com/uzh-bf/klicker-uzh/commit/2d1e007321777a0eb8038d1ba21b23d96b59193a))
- **README:** use scaled question pool image ([732143a](https://github.com/uzh-bf/klicker-uzh/commit/732143a247f08475064aba1fee6e915b53673fc5))

### [1.6.3-alpha.23](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.3-alpha.22...v1.6.3-alpha.23) (2021-11-07)

### Other

- **deploy:** add BW to persisted users ([61c4c80](https://github.com/uzh-bf/klicker-uzh/commit/61c4c80a9195f2aad7c13bab5f58fd5762ad3f89))
- **deploy:** make GA optional and update resources ([e2cb019](https://github.com/uzh-bf/klicker-uzh/commit/e2cb019e42a2fb23898c16fca64d07d28ca4cfde))
- **deps:** upgrade node -> 16 and bump minor package versions ([#2620](https://github.com/uzh-bf/klicker-uzh/issues/2620)) ([41d784a](https://github.com/uzh-bf/klicker-uzh/commit/41d784a785a0cf75e99b0452861272e37cecb981))

### [1.6.3-alpha.22](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.3-alpha.21...v1.6.3-alpha.22) (2021-11-05)

### Bug Fixes

- move joinLink to serverRuntimeConfig ([a37ca95](https://github.com/uzh-bf/klicker-uzh/commit/a37ca95cebd0a9c779167bbda988da61230a4352))

### [1.6.3-alpha.21](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.3-alpha.20...v1.6.3-alpha.21) (2021-11-05)

### Enhancements

- **frontend:** added tabular question view ([#2618](https://github.com/uzh-bf/klicker-uzh/issues/2618)) ([e4d2e99](https://github.com/uzh-bf/klicker-uzh/commit/e4d2e9956067383e958cbbffed4955a4923ee8df))

### Other

- **deploy:** add julius.schlapbach@bf.uzh.ch to persisted users ([b5c10c4](https://github.com/uzh-bf/klicker-uzh/commit/b5c10c4212ee06a9c518a59f0f2da0fca3bd9ea0))
- **deploy:** update autoscaling settings ([f2f9101](https://github.com/uzh-bf/klicker-uzh/commit/f2f9101928dab0e294a06a228f441bd863c84ac4))
- **frontend:** add missing .env keys to template ([357794c](https://github.com/uzh-bf/klicker-uzh/commit/357794c866ab2b2bcd3f3feffabe016a6d9e35cc))

### [1.6.3-alpha.20](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.3-alpha.19...v1.6.3-alpha.20) (2021-11-04)

### Other

- add data axtraction script for feedback channel usage analysis ([738216a](https://github.com/uzh-bf/klicker-uzh/commit/738216a637b02a918952b21b30ce8a77a61edcba))
- **frontend:** ensure that question skipped is not logged when a response is added ([3619264](https://github.com/uzh-bf/klicker-uzh/commit/3619264245ab34f2fe8f81ba1a7095bde7c9f382))

### [1.6.3-alpha.19](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.3-alpha.18...v1.6.3-alpha.19) (2021-11-03)

### Enhancements

- **frontend:** incorporate matomo events for improved observability ([#2616](https://github.com/uzh-bf/klicker-uzh/issues/2616)) ([2317818](https://github.com/uzh-bf/klicker-uzh/commit/2317818e5844fd8307459dce9f65cf32ebb009b8))

### [1.6.3-alpha.18](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.3-alpha.17...v1.6.3-alpha.18) (2021-11-03)

### Other

- remove useLogging and other analytics cruft ([af36505](https://github.com/uzh-bf/klicker-uzh/commit/af365051c8b5f309e73302927bf88cfdb04839d2))

### Enhancements

- incorporate matomo for site analytics ([f6112d2](https://github.com/uzh-bf/klicker-uzh/commit/f6112d23589a5b43e2716584d463cbfacd4894e5))

### [1.6.3-alpha.17](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.3-alpha.16...v1.6.3-alpha.17) (2021-11-03)

### Bug Fixes

- use a links to redirect from the index page ([5785a06](https://github.com/uzh-bf/klicker-uzh/commit/5785a066a237f052dd3e68790391e1453257029a))

### [1.6.3-alpha.16](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.3-alpha.15...v1.6.3-alpha.16) (2021-11-03)

### Bug Fixes

- ensure unauthenticated pages are excluded ([447088e](https://github.com/uzh-bf/klicker-uzh/commit/447088e67ecaabda489745fbd66070cd2fc9fbac))

### Other

- **deploy:** increase resources ([51d3391](https://github.com/uzh-bf/klicker-uzh/commit/51d3391afc627af4cb415d504d730f26647d4742))

### [1.6.3-alpha.15](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.3-alpha.14...v1.6.3-alpha.15) (2021-11-03)

### Bug Fixes

- ensure that people are not redirected from login due to spurious UNAUTHORIZED errors ([c6afa6e](https://github.com/uzh-bf/klicker-uzh/commit/c6afa6ec25324ba3b6d1811359f9305e733f0ea2))

### Other

- **deploy:** upgrade to GA4 ([899c927](https://github.com/uzh-bf/klicker-uzh/commit/899c9273542b276786c5b5a56ec87018adafe16f))

### [1.6.3-alpha.14](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.3-alpha.13...v1.6.3-alpha.14) (2021-11-01)

### Bug Fixes

- **frontend:** use publicRuntimeConfig instead of NEXT_PUBLIC envs and ensure pages are not static ([1142e46](https://github.com/uzh-bf/klicker-uzh/commit/1142e46bfd941ea131484180cc336ad011028244))

### [1.6.3-alpha.13](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.3-alpha.12...v1.6.3-alpha.13) (2021-11-01)

### Refactors

- **frontend:** move to the new apollo example with a user context in \_app ([#2609](https://github.com/uzh-bf/klicker-uzh/issues/2609)) ([e4ba7f6](https://github.com/uzh-bf/klicker-uzh/commit/e4ba7f6ec1f3b001abf54180119e09797d2654e1))

### Other

- **frontend:** lockfile maintenance ([aa1400c](https://github.com/uzh-bf/klicker-uzh/commit/aa1400c6e2df4941f7b2e62cb66c9ba70b2ddcda))

### Enhancements

- **frontend:** use static generation capabilities and apply feature flags conditionally ([#2611](https://github.com/uzh-bf/klicker-uzh/issues/2611)) ([acb2b18](https://github.com/uzh-bf/klicker-uzh/commit/acb2b18838f49d81352b11141003fac129b242a1))

### [1.6.3-alpha.12](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.3-alpha.11...v1.6.3-alpha.12) (2021-11-01)

### Other

- **ci:** disable docker container build on dev pushes ([1093446](https://github.com/uzh-bf/klicker-uzh/commit/1093446f7b707d92ef923661883e16aaa5f5a7a9))

### Refactors

- **frontend:** move user info to a context on the TeacherLayout ([873eeb1](https://github.com/uzh-bf/klicker-uzh/commit/873eeb13e0b5dc447d554028feb8bf4e7ea0c9bb))

### [1.6.3-alpha.11](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.3-alpha.10...v1.6.3-alpha.11) (2021-11-01)

### Bug Fixes

- **frontend:** try happykit config with publicRuntimeConfig ([e509c27](https://github.com/uzh-bf/klicker-uzh/commit/e509c27e632d6e034c0b242d696362b55b668506))

### [1.6.3-alpha.10](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.3-alpha.9...v1.6.3-alpha.10) (2021-11-01)

### Refactors

- **frontend:** ensure that happykit is initialized before using it ([bdbe18d](https://github.com/uzh-bf/klicker-uzh/commit/bdbe18d88e6954476d8054d34f5dab4f3f2206bb))

### [1.6.3-alpha.9](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.3-alpha.8...v1.6.3-alpha.9) (2021-11-01)

### Bug Fixes

- **backend:** ensure feedbacks have a resolvedAt property ([2e9b7ad](https://github.com/uzh-bf/klicker-uzh/commit/2e9b7ad2a02ce2dd01b8a076f79e759e03dcf1a3))
- **backend:** ensure resolvedAt is also returned in the respondToFeedback subscription ([59eaddd](https://github.com/uzh-bf/klicker-uzh/commit/59eaddd96283dc3a4b3fd54393294914079f4569))

### Enhancements

- **frontend:** add translations for missing strings on feedback area and switch sorting of resolved questions ([31c7149](https://github.com/uzh-bf/klicker-uzh/commit/31c71495dec085c270b98e50b9eb04d044116b0e))

### [1.6.3-alpha.8](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.3-alpha.7...v1.6.3-alpha.8) (2021-11-01)

### Bug Fixes

- **frontend:** make the happykit flags integration conditional on the variable ([0b158ed](https://github.com/uzh-bf/klicker-uzh/commit/0b158ed52e81b95b2a30db60f3d124beb6ee802e))
- update happykit flag integration ([0ddf6e5](https://github.com/uzh-bf/klicker-uzh/commit/0ddf6e5ad48c71d66288b81695b6de9a0524ea1c))

### Dependencies

- **frontend:** upgrade next to latest patch release ([304a206](https://github.com/uzh-bf/klicker-uzh/commit/304a20619587768514e888ae3f084a0d720b14e6))

### Enhancements

- **frontend:** make the question title clickable ([a6fa181](https://github.com/uzh-bf/klicker-uzh/commit/a6fa1813d558afbc0d0c12cd556aa1dcc71608e9))

### [1.6.3-alpha.7](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.3-alpha.6...v1.6.3-alpha.7) (2021-11-01)

### Other

- **deploy:** adapt autoscaling and replica settings ([5876c14](https://github.com/uzh-bf/klicker-uzh/commit/5876c1409c2da7deaa0b11f6c9ffaac022d4ab11))
- **deploy:** adapt resource quota based on initial monitoring ([071b9b0](https://github.com/uzh-bf/klicker-uzh/commit/071b9b0d6e70b5f8970ed788177b0febb379ef38))

### Enhancements

- **frontend:** integrate feature flags with happykit ([#2605](https://github.com/uzh-bf/klicker-uzh/issues/2605)) ([7c313ef](https://github.com/uzh-bf/klicker-uzh/commit/7c313eff8c8d1dff2fe0add582056f347006e2c6))

### [1.6.3-alpha.6](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.3-alpha.5...v1.6.3-alpha.6) (2021-11-01)

### Other

- ensure that yaml updater changes appVersion ([4b937a6](https://github.com/uzh-bf/klicker-uzh/commit/4b937a6295781b030d365f7eec008450992630d9))

### [1.6.3-alpha.5](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.3-alpha.4...v1.6.3-alpha.5) (2021-11-01)

### Bug Fixes

- **frontend:** replace svg logo with png version ([d541829](https://github.com/uzh-bf/klicker-uzh/commit/d541829c0a2d6c274e7301487b9e2534aaa4fe9f))

### Other

- **deploy:** bump appVersion to v1.6.3-alpha.4 ([268cb76](https://github.com/uzh-bf/klicker-uzh/commit/268cb76e51ddcd3d3acb92a2b61027b5d8da16a5))
- setup custom yaml updater and ensure docs versioning is updated as well ([0d3232c](https://github.com/uzh-bf/klicker-uzh/commit/0d3232c32fb954579222065d08d53a1013061b57))

### [1.6.3-alpha.4](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.3-alpha.3...v1.6.3-alpha.4) (2021-10-31)

### Features

- **frontend:** notification badges for new activated questions and new feedbacks on mobile menu ([#2596](https://github.com/uzh-bf/klicker-uzh/issues/2596)) ([754a70e](https://github.com/uzh-bf/klicker-uzh/commit/754a70e666a0019d7b15d84c1dc6cb78404f535f))

### Other

- **deploy:** bump appVersion to v1.6.3-alpha.3 ([45226cc](https://github.com/uzh-bf/klicker-uzh/commit/45226ccf4b76059a6f6077e620c08b366c667bc3))

### Enhancements

- **frontend:** browser notifications for incoming feedbacks (lecturer) and questions (student) ([#2590](https://github.com/uzh-bf/klicker-uzh/issues/2590)) ([6dba614](https://github.com/uzh-bf/klicker-uzh/commit/6dba614052da4d257f0bedeeccada7be4e1b0201))

### [1.6.3-alpha.3](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.3-alpha.2...v1.6.3-alpha.3) (2021-10-31)

### Bug Fixes

- **frontend:** ensure that images config does not break build ([322d717](https://github.com/uzh-bf/klicker-uzh/commit/322d717504536ae539966b56145a01d470e8b4d8))

### [1.6.3-alpha.2](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.3-alpha.1...v1.6.3-alpha.2) (2021-10-31)

### Bug Fixes

- **frontend:** ensure that the images config is only used in a server setting ([fe14616](https://github.com/uzh-bf/klicker-uzh/commit/fe14616c89e6cb2b282ac94eb59f3c7785d56f4d))

### [1.6.3-alpha.1](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.3-alpha.0...v1.6.3-alpha.1) (2021-10-31)

### Bug Fixes

- **docs:** ensure that docs root directory reroutes correctly ([610588f](https://github.com/uzh-bf/klicker-uzh/commit/610588feba721acb3f30ad6c432b0a916a954c2e))
- **docs:** update link on blog post to new release notes on feedbear ([b618d3c](https://github.com/uzh-bf/klicker-uzh/commit/b618d3c69ddb1db90e132a05cd1da860425b96e6))
- **frontend:** disable the session creation button in the sidebar if the question pool is active ([c0632c6](https://github.com/uzh-bf/klicker-uzh/commit/c0632c66486ccf9836ca220d27e7aa266b399dae))
- **frontend:** rework table chart sorting to custom implementation ([c66b57f](https://github.com/uzh-bf/klicker-uzh/commit/c66b57f9ee4d5364336f1989860fcd3b4585c8a9))
- **frontend:** use next/link for the support entry outgoing links ([822c21f](https://github.com/uzh-bf/klicker-uzh/commit/822c21fbf63b5d6623701c81b9ff6908500c48f4))

### Dependencies

- **frontend:** upgrade minor dependencies and nextjs ([c1bb22d](https://github.com/uzh-bf/klicker-uzh/commit/c1bb22d2cb2cec4c2b760a02ee74c3b44effd7e9))

### Enhancements

- **frontend:** add qr logo to popup on session cockpit ([eba406d](https://github.com/uzh-bf/klicker-uzh/commit/eba406d88201bb84f32e378e53129ba3c30bda43))
- **frontend:** apply next/image to the preview images on the student view ([ad64548](https://github.com/uzh-bf/klicker-uzh/commit/ad6454823d61fa3dc8245f5531f3aca4d3d888dd))
- **frontend:** replace qrcode.react with react-qrcode-logo ([752c409](https://github.com/uzh-bf/klicker-uzh/commit/752c409e58b3b1814be450e439230b2535043a36))
- **frontend:** rework the support modal with more information and links to the feedbear page ([33ad401](https://github.com/uzh-bf/klicker-uzh/commit/33ad401181f3d58e8ee5afc09aa8f96b3494eba1))
- **frontend:** update the logo in the sidebar ([53feae0](https://github.com/uzh-bf/klicker-uzh/commit/53feae02c9122d57e103d55c59c3d0e41eea9f06))

### Other

- add volta pin for node 14.18 ([058d936](https://github.com/uzh-bf/klicker-uzh/commit/058d936b5fb3346ac76834f89515f96cd6bb1a4f))
- **deploy:** ensure that appVersion is prefixed with a v ([d6bd4b6](https://github.com/uzh-bf/klicker-uzh/commit/d6bd4b602abca136ec85ffde1eb5e6e273c17997))
- **deploy:** logrocket toggle ([d27721b](https://github.com/uzh-bf/klicker-uzh/commit/d27721b21aeb1e1f1362f4f941662cdb7d280c79))
- **docs:** pin node version with volta ([b01758d](https://github.com/uzh-bf/klicker-uzh/commit/b01758d937214f18bb09c7912f037399d46e9e2c))
- **docs:** remove the release notes and add a link to the feedbear release notes page ([722c491](https://github.com/uzh-bf/klicker-uzh/commit/722c491c292a5176d22bfdbf5131bde544954fff))
- **frontend:** restructure frontend so server is located in src ([4d03957](https://github.com/uzh-bf/klicker-uzh/commit/4d03957f4b61e080a7e4e6220bca37d94cf81def))
- pin node to 14.18 across services ([c2f9389](https://github.com/uzh-bf/klicker-uzh/commit/c2f938995ea1b668e792654ff611f3bf942f96ac))
- pin the npm version with volta ([497248e](https://github.com/uzh-bf/klicker-uzh/commit/497248e6ff66760d46b8bf2eb037a2b2af9f2561))
- **README:** add klicker logo to readme and extend text for auxiliary components ([7dc9e58](https://github.com/uzh-bf/klicker-uzh/commit/7dc9e581a0afadf5d4ca4ef9009ba62cf5bda0fb))
- **README:** fix link to landing subfolder ([65edcef](https://github.com/uzh-bf/klicker-uzh/commit/65edcef089a4a62678ab9dc54717032f11c6c663))
- **README:** fix links to docs, landing, and deployment subfolders ([dc3efc6](https://github.com/uzh-bf/klicker-uzh/commit/dc3efc62ac0bc904b07c3e3ab5044bc61a8a52e0))
- **README:** remove the markdown header ([b559893](https://github.com/uzh-bf/klicker-uzh/commit/b5598937778865af7c097100a8941d29231070cd))
- remove cruft README files in subfolders ([fbabfd0](https://github.com/uzh-bf/klicker-uzh/commit/fbabfd08f2b58361995a1772a39e3afbe57eac28))
- update .htaccess files for landing and docs ([a9c7241](https://github.com/uzh-bf/klicker-uzh/commit/a9c7241e599014b967a4eab399ed927e9785a818))

### [1.6.3-alpha.0](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.2...v1.6.3-alpha.0) (2021-10-25)

### Bug Fixes

- **docs:** ensure that logo links to getting started ([b0c75f5](https://github.com/uzh-bf/klicker-uzh/commit/b0c75f5592605ed253f79e9cf96826b469c78f33))
- **docs:** update slug of getting started ([a2bd289](https://github.com/uzh-bf/klicker-uzh/commit/a2bd289b68c03c4dfe2078462d26b503cbc6cb66))
- **docs:** use getting started when linking to docs ([d89d8ff](https://github.com/uzh-bf/klicker-uzh/commit/d89d8ff42bc0863b3d0987090f17ceaa3fd9dca4))
- **landing:** don't use next/image as we export the page ([03694a8](https://github.com/uzh-bf/klicker-uzh/commit/03694a88bb7aa0f2c1a4c5826809ed7bad0dee12))

### Dependencies

- **docs:** upgrade docusaurus ([9e15df8](https://github.com/uzh-bf/klicker-uzh/commit/9e15df8c3eebe1786f30e54db0a01c8760a2249c))

### Enhancements

- **docs:** ensure that primary color matches uzh red ([00cd39b](https://github.com/uzh-bf/klicker-uzh/commit/00cd39bf90fa28f7d2dad4eb92333a755fe044a3))
- **docs:** update ordering in top menu ([0ffa3ff](https://github.com/uzh-bf/klicker-uzh/commit/0ffa3ff3b81e643ce39f62a1570bc8dfd4b73155))
- **docs:** use logo with transparent background ([cd9a7c8](https://github.com/uzh-bf/klicker-uzh/commit/cd9a7c8a865bb0c54f7422935d7843568e940b67))
- **landing:** use klicker logo across landing page and update docs links ([54b2f6d](https://github.com/uzh-bf/klicker-uzh/commit/54b2f6d75bc75fd9cb1443c5bcd3415e1e14ae0b))

### Other

- **deploy:** bump appVersion ([1664390](https://github.com/uzh-bf/klicker-uzh/commit/1664390d6271e27aed7fd4a1f676009cb4755ebd))
- **deploy:** bump appVersion to 1.6.3-alpha.0 ([5f75f2f](https://github.com/uzh-bf/klicker-uzh/commit/5f75f2f8d5c9897e1dc6e24a301bd54dd7fbf148))
- **docs:** add bottom border in uzh orange ([0d7ef9f](https://github.com/uzh-bf/klicker-uzh/commit/0d7ef9fb6dda1b332eae540fda8f2c70a7cfaf54))
- **docs:** add initial project update to blog ([2005c9e](https://github.com/uzh-bf/klicker-uzh/commit/2005c9e4406db0eea4a223e9dea9b89c8a560163))
- **landing:** add orange bottom border on landing page ([54feecb](https://github.com/uzh-bf/klicker-uzh/commit/54feecb9e1acf2dc618d48fbb5914c11869a5afa))
- update docs links across entire app and READMEs ([0bcba26](https://github.com/uzh-bf/klicker-uzh/commit/0bcba26257dae41e638e4a53829a903a1898909b))

### [1.6.2](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.2-rc.3...v1.6.2) (2021-10-21)

### [1.6.2-rc.3](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.2-rc.2...v1.6.2-rc.3) (2021-10-20)

### Features

- **frontend:** introduce diffing for question editing state ([#2585](https://github.com/uzh-bf/klicker-uzh/issues/2585)) ([b634be4](https://github.com/uzh-bf/klicker-uzh/commit/b634be494bc3925168bbaa8acb976987ebc94f22))

### Refactors

- **frontend:** replace react-d3-cloud with react-tagcloud ([0fe0168](https://github.com/uzh-bf/klicker-uzh/commit/0fe0168e5b5148bfca5cb6562fe9be0d9ff0f22c))

### Enhancements

- **docs:** Rework documentation for Docusaurus 2 ([#2572](https://github.com/uzh-bf/klicker-uzh/issues/2572)) ([2f4b3dc](https://github.com/uzh-bf/klicker-uzh/commit/2f4b3dcc4eec504ba65340d61e07a847be495870))
- **frontend:** rework tooltips to use only semantic-ui popups ([#2577](https://github.com/uzh-bf/klicker-uzh/issues/2577)) ([0e61559](https://github.com/uzh-bf/klicker-uzh/commit/0e61559cf2ca2f0861270273d35117519e4e6d45))

### Other

- **ci:** add codeql to repository ([8118268](https://github.com/uzh-bf/klicker-uzh/commit/8118268f36f84de76a0858f0b3a566d0c0d7dfe4))
- create a dependabot config file ([65c5a03](https://github.com/uzh-bf/klicker-uzh/commit/65c5a0398036f922dca2b88a40ab8b51990208e1))
- **deploy:** bump appVersion ([5ec24ec](https://github.com/uzh-bf/klicker-uzh/commit/5ec24ece89d54e0e7ebbb506e3c02b842e9c44b6))
- **deploy:** bump appVersion ([39cfda9](https://github.com/uzh-bf/klicker-uzh/commit/39cfda9cfadb963ac4997469f3bd981c22907fc1))
- **docs:** remove cruft websiteV1 ([ae7e3c5](https://github.com/uzh-bf/klicker-uzh/commit/ae7e3c5e0497ab9c4527b7a847ded4b5c2a6e2f7))

### [1.6.2-rc.2](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.2-rc.1...v1.6.2-rc.2) (2021-10-08)

### Bug Fixes

- **docs:** update link to roadmap ([6711114](https://github.com/uzh-bf/klicker-uzh/commit/67111146ed04aafdfeaf820afa7dc616894ca810))
- **frontend:** versioning of questions ([0ffd292](https://github.com/uzh-bf/klicker-uzh/commit/0ffd292571ab33582aad2ccc5776dc097899726e))

### Other

- **backend:** update email credentials for local instance ([e1af305](https://github.com/uzh-bf/klicker-uzh/commit/e1af3054d46dd4b7f0169d11c5d881fc2d2430ca))

### Enhancements

- add subscriptions for unpublishing feedback and deletion of feedback responses ([#2553](https://github.com/uzh-bf/klicker-uzh/issues/2553)) ([61391f7](https://github.com/uzh-bf/klicker-uzh/commit/61391f771e614dc7402dd4c4027987731a6e44fd))
- **deploy:** use minio initialization service across compose files ([026e16c](https://github.com/uzh-bf/klicker-uzh/commit/026e16cb7e2c478e4eba4543ce134149ba7c372c))
- **deploy:** use unless-stopped to prevent restarting services unnecessarily ([72cff46](https://github.com/uzh-bf/klicker-uzh/commit/72cff46be75b51c6dfde42e7a5bdb43f87a0d654))

### [1.6.2-rc.1](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.2-rc.0...v1.6.2-rc.1) (2021-10-07)

### Other

- improve consistency of package meta files ([76de246](https://github.com/uzh-bf/klicker-uzh/commit/76de246d907e7bc8449bdf35976e184d37fe8a58))

### [1.6.2-rc.0](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.2-beta.3...v1.6.2-rc.0) (2021-10-07)

### Bug Fixes

- **landing:** ensure that links to roadmap and repository are valid ([#2551](https://github.com/uzh-bf/klicker-uzh/issues/2551)) ([4192fa2](https://github.com/uzh-bf/klicker-uzh/commit/4192fa2dbd6b63dde92f21301cbfa7c49919cf3d))

### Other

- **deploy:** update appVersion ([486fcf5](https://github.com/uzh-bf/klicker-uzh/commit/486fcf59697a18062a08e3ee4c0730557e14b250))
- **frontend:** ensure that sentry config is in JS files ([07c1191](https://github.com/uzh-bf/klicker-uzh/commit/07c11918ae50ced2e50bab6834dfac1ee3da9dc3))
- **frontend:** update default CSP rules ([aab46d8](https://github.com/uzh-bf/klicker-uzh/commit/aab46d8f1e3d81dee8d021bf0e384a333f42a32a))

### [1.6.2-beta.3](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.2-beta.2...v1.6.2-beta.3) (2021-10-07)

### Bug Fixes

- **deploy:** ensure that the shibboleth service is packaged in the shib image ([456c8e8](https://github.com/uzh-bf/klicker-uzh/commit/456c8e8f0c8fe7795d57d5d4b22a34e58ee8b16c))

### Other

- **deploy:** bump appVersion ([0509f53](https://github.com/uzh-bf/klicker-uzh/commit/0509f53343d29a3d89b1724c8c81e9abf0b3ead6))

### [1.6.2-beta.2](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.2-beta.1...v1.6.2-beta.2) (2021-10-07)

### Features

- **deploy:** add helm entities for shibboleth service ([68c291f](https://github.com/uzh-bf/klicker-uzh/commit/68c291fde671e26b74022602eb61c3afd6263408))

### Bug Fixes

- Add image name ([e2ed6f2](https://github.com/uzh-bf/klicker-uzh/commit/e2ed6f25d193cf61af341412cf7b8cd4d3458410))
- add the USER role if people login using AAI ([54231bf](https://github.com/uzh-bf/klicker-uzh/commit/54231bfec5bb02a7f1cc481027f1899b2604a6f1))
- Allow internal cluster comms between mod_shib and apache ([d528d9d](https://github.com/uzh-bf/klicker-uzh/commit/d528d9db4e5a27c3a61f7db603a286adf327856d))
- Build all tags (github blocks overwriting latest..) ([15e476c](https://github.com/uzh-bf/klicker-uzh/commit/15e476c3f73b4479a8a53f41b9c08fd9085e6fa1))
- Domain without preceding dot ([f989083](https://github.com/uzh-bf/klicker-uzh/commit/f98908336c3940ef6fee8d34e96eefce3f8f8350))
- Location header with : ([c060d34](https://github.com/uzh-bf/klicker-uzh/commit/c060d34451ecac70499f34326244ef3651019d8a))
- missing semicolon ([f54aa16](https://github.com/uzh-bf/klicker-uzh/commit/f54aa16a48141acd8ab698e11c189bd53189729d))
- Ordering of setcookie ([8af2400](https://github.com/uzh-bf/klicker-uzh/commit/8af2400b5ba6b7769976170971ef93492a3c1781))
- Path in header() ([70648e6](https://github.com/uzh-bf/klicker-uzh/commit/70648e660f09633f820e979e2b9230d64b5415bf))
- Path to docker-shibboleth ([a68c672](https://github.com/uzh-bf/klicker-uzh/commit/a68c672ccf2e0c8e602124a10062ac298cca63e8))
- Set handlerSSL to false ([9f0a873](https://github.com/uzh-bf/klicker-uzh/commit/9f0a873c78418b0a0bb0751e94247b22526ca5aa))
- Set target ([ab3339e](https://github.com/uzh-bf/klicker-uzh/commit/ab3339e4e2aebca12f8a5555c45c473081943426))
- Try with handlerSSL ([58a84a4](https://github.com/uzh-bf/klicker-uzh/commit/58a84a492ed86c7800486ba6ed6d6aa885818cf5))
- Update absolute path in htaccess ([c545c65](https://github.com/uzh-bf/klicker-uzh/commit/c545c65d17b09f2848bec0c9aa6aca6f702f6961))
- Update command override for http container ([1bd96d3](https://github.com/uzh-bf/klicker-uzh/commit/1bd96d3f2a3539ad07b835423cef5aff7aeda57f))
- Use ServerName directive for https ([593dc71](https://github.com/uzh-bf/klicker-uzh/commit/593dc71eec74a6679af51244b4e6e6e7b210c8a0))
- Use slim response header for redirect ([284321c](https://github.com/uzh-bf/klicker-uzh/commit/284321c67fdcced17b806aee0ecebc8836afc444))
- Writing to stdout ([aa60908](https://github.com/uzh-bf/klicker-uzh/commit/aa60908d8efa0ce14dc6f8a1e7bf30854f3f3c8b))

### Enhancements

- **deploy:** add the chart appVersion as SENTRY_RELEASE ([af6601c](https://github.com/uzh-bf/klicker-uzh/commit/af6601c542c67afb66bfa9301a4f2004d23d17c6))
- **deploy:** add the frontend trace sample rate to the config map ([579493a](https://github.com/uzh-bf/klicker-uzh/commit/579493a09e5c011116c02f8165b109cdc3102618))

### Documentation

- **deploy:** add docker-compose sample with isolated network and traefik reverse proxy ([#2550](https://github.com/uzh-bf/klicker-uzh/issues/2550)) ([3dc6812](https://github.com/uzh-bf/klicker-uzh/commit/3dc68128b2ebfa9884ce52451894d607d59a8ae0))
- **deploy:** add redis persistance command to docker compose example ([1b5775b](https://github.com/uzh-bf/klicker-uzh/commit/1b5775b7bc71382df0620135860280a3ba89c610))
- **deploy:** add redis persistence command to traefik example ([02d06aa](https://github.com/uzh-bf/klicker-uzh/commit/02d06aa397ec2578ed95e2dacd254d24cec2704d))

### Other

- adapt README for new shibboleth service and wording for deployments ([4ce9a43](https://github.com/uzh-bf/klicker-uzh/commit/4ce9a43363034c2cabc47fe464c3dddd25fba6d0))
- **ci:** add workflow for shibboleth image ([2e7c453](https://github.com/uzh-bf/klicker-uzh/commit/2e7c453734f2012760c7f4d26f70ee099fad29de))
- **deploy:** remove cruft swp file ([695c165](https://github.com/uzh-bf/klicker-uzh/commit/695c165f69bcda7bbde22731a8435c7ebafaae73))
- **landing:** add next/lint ([6c26adf](https://github.com/uzh-bf/klicker-uzh/commit/6c26adfde272f2062a7104c769541e34bebf6516))
- **README:** adjust linking to shibboleth subdirectory ([ff9ee4f](https://github.com/uzh-bf/klicker-uzh/commit/ff9ee4fb3586b7fe0b8160e2073ef891290cbc59))
- **shibboleth:** merge klicker-aai repo into klicker-uzh ([f9ae729](https://github.com/uzh-bf/klicker-uzh/commit/f9ae7294287087f5b9a192b8ac8cc708b906879d))

### [1.6.2-beta.1](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.2-beta.0...v1.6.2-beta.1) (2021-10-02)

### Other

- adjust autoscale sensitivity and appVersion ([885a382](https://github.com/uzh-bf/klicker-uzh/commit/885a382bf674bfbe7906893a32a5f836bc959122))

### [1.6.2-beta.0](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.2-alpha.0...v1.6.2-beta.0) (2021-10-02)

### Other

- **frontend:** add more default CSP rules based on sentry issues ([20f6e8e](https://github.com/uzh-bf/klicker-uzh/commit/20f6e8e15045b800e413f2079fce07b0f4f4f017))

### [1.6.2-alpha.0](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.1...v1.6.2-alpha.0) (2021-10-01)

### Bug Fixes

- feedback channel - removed response timestamp from question block in student view ([0c08c2d](https://github.com/uzh-bf/klicker-uzh/commit/0c08c2d08ef6469e7fa90e3167b6e37d396ea9b9))

### Other

- adapted readmes to new monorepo structure ([f4aba82](https://github.com/uzh-bf/klicker-uzh/commit/f4aba8252b6eb4790633f6563a6e16c7f28fb085))
- added new feedback channel features to landing page ([118853d](https://github.com/uzh-bf/klicker-uzh/commit/118853d4cf950105c3ff1ca1e4b95219a5526dae))
- **deploy:** add an example docker-compose ([75291b2](https://github.com/uzh-bf/klicker-uzh/commit/75291b2eec832e15e777d5851cc190cafd1ae568))

### Enhancements

- add APP_HOST configuration with all interfaces as a default ([0b42321](https://github.com/uzh-bf/klicker-uzh/commit/0b423216fa7f052aea10f0ca74e0ced14e1a5c1f))
- listen on localhost when in development ([85d9980](https://github.com/uzh-bf/klicker-uzh/commit/85d998079d4648a664348ec74e0c709b8dec0fc1))

### [1.5.5](https://github.com/uzh-bf/klicker-uzh/compare/v1.5.4...v1.5.5) (2021-03-14)

### [1.5.3](https://github.com/uzh-bf/klicker-uzh/compare/v1.5.2...v1.5.3) (2020-09-23)

### [1.5.2](https://github.com/uzh-bf/klicker-uzh/compare/v1.5.1...v1.5.2) (2020-09-22)

### [1.5.1](https://github.com/uzh-bf/klicker-uzh/compare/v1.5.0...v1.5.1) (2020-09-08)

## [1.5.0](https://github.com/uzh-bf/klicker-uzh/compare/v1.5.0-rc.4...v1.5.0) (2020-05-24)

### [1.6.1](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.0-rc.8...v1.6.1) (2021-09-24)

### Other

- **deploy:** bump appVersion to 1.6.1 ([f2ea1b1](https://github.com/uzh-bf/klicker-uzh/commit/f2ea1b11ae5d08bc16d657800712896e0d74bf3b))

## [1.6.0-rc.8](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.0-rc.7...v1.6.0-rc.8) (2021-09-24)

### Features

- allow for filtering on the feedback page of a closed session using a refactored filter hook ([849239a](https://github.com/uzh-bf/klicker-uzh/commit/849239a117f77e7e949fbb6d148fa6f1e0c1786d))

### Bug Fixes

- add DE translation of the descriptive text for the feedback channel ([fa88c13](https://github.com/uzh-bf/klicker-uzh/commit/fa88c138735c4bbb03817f6f06c2452334b0d526))
- ensure that the print view of the feedbacks on a closed session evaluation does not hide overflow (allow for multiple pages) ([7378062](https://github.com/uzh-bf/klicker-uzh/commit/7378062b2165d5f609cb33f5e262980be3a91723))
- **landing:** adjust address in privacy policy ([4b79e90](https://github.com/uzh-bf/klicker-uzh/commit/4b79e90e823b15eff28ddcde8d9f4b5b1814f7f5))
- **landing:** adjust data storage description ([28decd7](https://github.com/uzh-bf/klicker-uzh/commit/28decd72cb9001e53d7219450f15faa43e0f2236))

### Enhancements

- remove the icons from public feedbacks ([a1a798e](https://github.com/uzh-bf/klicker-uzh/commit/a1a798e7646e53e2efbcb76da38ef5e0f22465e3))
- reverse the ordering of feedbacks on the student view to show recent feedbacks on top ([dbede4d](https://github.com/uzh-bf/klicker-uzh/commit/dbede4d0593f45a5be00fa4f858272a1526a5466))

### Other

- **deploy:** adjust autoscaling settings ([59dd925](https://github.com/uzh-bf/klicker-uzh/commit/59dd9255e92a5de6a9691986d108db8858d6e84a))
- **deploy:** bump the version of the app to deploy ([958237d](https://github.com/uzh-bf/klicker-uzh/commit/958237d3b6eb4c87e32fa5b1eea1e4eb5a46ce0c))

## [1.6.0-rc.7](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.0-rc.6...v1.6.0-rc.7) (2021-09-20)

### Bug Fixes

- ensure that feedbacks are not published in the session update subscription ([2d32f92](https://github.com/uzh-bf/klicker-uzh/commit/2d32f922df5296f52c5a2400d781014a1d2d85c6))

### Other

- **deploy:** adjust resources and add quota for redis ([055ace9](https://github.com/uzh-bf/klicker-uzh/commit/055ace9c0f4ecbfcaca7918ac0ee7cfde6836a1a))
- **deploy:** update appVersion to v1.6.0-rc.7 ([7eb10c8](https://github.com/uzh-bf/klicker-uzh/commit/7eb10c85da1f72b8226f86be5c9b39407490c373))

## [1.6.0-rc.6](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.0-rc.5...v1.6.0-rc.6) (2021-09-19)

### Refactors

- move q&a to a separate query with polling ([8fbce62](https://github.com/uzh-bf/klicker-uzh/commit/8fbce62c3cca683ddc3861a70ca6e5b567d96e83))
- reduce boilerplate in subscription resolvers ([271021d](https://github.com/uzh-bf/klicker-uzh/commit/271021ddcfc9161288ffd7de6f07225459d291a5))

### Enhancements

- add a subscription for added feedback responses ([d2fb373](https://github.com/uzh-bf/klicker-uzh/commit/d2fb373f4e4565165c842957c50811fb6a0cc76a))
- add a subscription for feedback deletion ([c48feb6](https://github.com/uzh-bf/klicker-uzh/commit/c48feb62a73d7a6be99ff9554d553c583ec47e60))
- add a subscription for newly added or published feedbacks ([5401261](https://github.com/uzh-bf/klicker-uzh/commit/54012610ceb9a0ab6719404356cefc147ad0d4be))
- add a subscription for resolving of feedbacks ([03c0bb4](https://github.com/uzh-bf/klicker-uzh/commit/03c0bb4e903add4f73c5d52c8a382c7f6f94ebab))
- use separate subscriptions for running session and join session screens and new feedbacks ([40b1517](https://github.com/uzh-bf/klicker-uzh/commit/40b151767fa5c5e6c9aad2f17c0aa31dbc55e7c2))

### Other

- **deploy:** bump the appVersion to v1.6.0-rc.6 ([4447e4e](https://github.com/uzh-bf/klicker-uzh/commit/4447e4e4bf02d505dfacb5d35c2036bed2617807))
- **deploy:** update min replicas when autoscaling to three per service ([7834fa4](https://github.com/uzh-bf/klicker-uzh/commit/7834fa4574b1a8c4cc4bf91b04525f4d4b99ef1b))
- **frontend:** move types to a new specific dir ([9fda4af](https://github.com/uzh-bf/klicker-uzh/commit/9fda4af9b9b1da095e54b54f8a442eb2bb1f3f90))
- **frontend:** setup rimraf for .next/cache on nodemon restart ([8184336](https://github.com/uzh-bf/klicker-uzh/commit/818433674b19aeb720e502314b714d704b18561d))

## [1.6.0-rc.5](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.0-rc.4...v1.6.0-rc.5) (2021-09-19)

### Bug Fixes

- **backend:** use response cache for resolving poll results ([f9f8d68](https://github.com/uzh-bf/klicker-uzh/commit/f9f8d6852ffe743e57649d2f02134f77a1da5b5b))
- **test:** update snapshots to correspond to new Q&A public by default ([b5259e1](https://github.com/uzh-bf/klicker-uzh/commit/b5259e15dc43c65187f30956bfd0ec3a5300b388))

### Other

- **backend:** add mongo test url to .env.template ([aba3813](https://github.com/uzh-bf/klicker-uzh/commit/aba38136b95d7fc44edc980f1a630cdd4d053ed1))
- **deploy:** update appVersion to v1.6.0-rc.5 ([693a151](https://github.com/uzh-bf/klicker-uzh/commit/693a15134a73c21aa5d78aae79ad5671b32feb74))

## [1.6.0-rc.4](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.0-rc.3...v1.6.0-rc.4) (2021-09-17)

### Bug Fixes

- **deploy:** ensure that the redis password for exec instance is added to the secret ([c6fe6ea](https://github.com/uzh-bf/klicker-uzh/commit/c6fe6ea079bea480634924af00a6f53193be5918))
- **frontend:** ensure that locale stays on page switches and does not revert to browser locale ([58cfa3e](https://github.com/uzh-bf/klicker-uzh/commit/58cfa3e731973ff0a7b34adf082c32105ff73aff))

### Deployment

- use appVersion v1.6.0-rc.3 ([b0887fb](https://github.com/uzh-bf/klicker-uzh/commit/b0887fbecb0d437aaa63d59c93f4ddcca900935a))

### Enhancements

- **deploy:** add minio to the local dev environment for improved default DX ([9ed8ac7](https://github.com/uzh-bf/klicker-uzh/commit/9ed8ac7d9af7214dadf18cc294a42626893c1ac3))

## [1.6.0-rc.3](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.0-rc.1...v1.6.0-rc.3) (2021-09-17)

### Features

- add initial survey confirmation ([368dca8](https://github.com/uzh-bf/klicker-uzh/commit/368dca89af92ef13ebcbaf02fdad871d3812e84a))
- add second in-cluster redis instance for page caching ([56066a9](https://github.com/uzh-bf/klicker-uzh/commit/56066a9fdc734bb01b6047757c6ed4999c677b43))

### Bug Fixes

- reverse the order of toast and intl provider as toast depends on intl ([f427484](https://github.com/uzh-bf/klicker-uzh/commit/f427484d37e52edb0deef78a70d359ab0c10040e))

### Deployment

- adjust parameters for autoscale ([487ccb1](https://github.com/uzh-bf/klicker-uzh/commit/487ccb13b31651c42009c088c716a00d163e4322))
- enable autoscaling for prod ([ff15bb5](https://github.com/uzh-bf/klicker-uzh/commit/ff15bb53e062ebaa5cb196bd171c7df3d8e3b7ed))
- reapply additional production settings ([bcb163d](https://github.com/uzh-bf/klicker-uzh/commit/bcb163d27c6f51cb7a386e67e63c37a8f37d27e7))
- update resource reservations and limits and autoscaling ([711e9ad](https://github.com/uzh-bf/klicker-uzh/commit/711e9ad024c85c4e2160592039edf63378ae47e1))
- use letsencrypt-based tls ([8e241f9](https://github.com/uzh-bf/klicker-uzh/commit/8e241f9fa19f3e5026a9fd65d7be2275c955d829))

### Other

- **release:** 1.6.0-rc.2 ([be06213](https://github.com/uzh-bf/klicker-uzh/commit/be06213b2190e6ed471bb96b34c38fe78c4de668))
- remove pass of in-cluster redis ([d69fa3e](https://github.com/uzh-bf/klicker-uzh/commit/d69fa3ec7523861e9c3f121619892cbbbfb0afb4))
- reorganize docker-compose with one file at the root ([92687a4](https://github.com/uzh-bf/klicker-uzh/commit/92687a4fd106b143bb03ee3fa56a99d4a6917a59))

## [1.6.0-rc.2](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.0-rc.1...v1.6.0-rc.2) (2021-09-13)

### Bug Fixes

- reverse the order of toast and intl provider as toast depends on intl ([f427484](https://github.com/uzh-bf/klicker-uzh/commit/f427484d37e52edb0deef78a70d359ab0c10040e))

### Deployment

- enable autoscaling for prod ([ff15bb5](https://github.com/uzh-bf/klicker-uzh/commit/ff15bb53e062ebaa5cb196bd171c7df3d8e3b7ed))
- reapply additional production settings ([bcb163d](https://github.com/uzh-bf/klicker-uzh/commit/bcb163d27c6f51cb7a386e67e63c37a8f37d27e7))
- update resource reservations and limits and autoscaling ([711e9ad](https://github.com/uzh-bf/klicker-uzh/commit/711e9ad024c85c4e2160592039edf63378ae47e1))
- use letsencrypt-based tls ([8e241f9](https://github.com/uzh-bf/klicker-uzh/commit/8e241f9fa19f3e5026a9fd65d7be2275c955d829))

### Other

- reorganize docker-compose with one file at the root ([92687a4](https://github.com/uzh-bf/klicker-uzh/commit/92687a4fd106b143bb03ee3fa56a99d4a6917a59))

## [1.6.0-rc.1](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.0-rc.0...v1.6.0-rc.1) (2021-09-12)

### Other

- bump chart appVersion ([6d0f508](https://github.com/uzh-bf/klicker-uzh/commit/6d0f508920440d8773307eddbb690f2da267a27a))

### Enhancements

- add APP_WITH_AAI configuration parameter to enable aai login on prod ([90b27e8](https://github.com/uzh-bf/klicker-uzh/commit/90b27e88faf349750e316c8801f04c0dea19b861))

## [1.6.0-rc.0](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.0-beta.2...v1.6.0-rc.0) (2021-09-12)

### Bug Fixes

- createdAt for feedbacks ([83617b1](https://github.com/uzh-bf/klicker-uzh/commit/83617b14eaa0dcd607956f1b9b2aced969ed28ef))
- feedback categorization based on resolved attribute ([593cef5](https://github.com/uzh-bf/klicker-uzh/commit/593cef50c783191d91b47488c8bb72dc9510699c))
- update naming of fingerprint library ([d095592](https://github.com/uzh-bf/klicker-uzh/commit/d0955927276f0217f337bdecd251e2c0bfdc6acf))

### Documentation

- add entry for the fall release 2021 ([da030e2](https://github.com/uzh-bf/klicker-uzh/commit/da030e2fdae07e48a2a9328bb2be780d23bb266e))

### Other

- added optional simplified view for feedback channel on evaluation page as comment ([8195aac](https://github.com/uzh-bf/klicker-uzh/commit/8195aac126baeaa9c3baf492826c77e2a3dffc4f))
- dependency maintenance ([101c169](https://github.com/uzh-bf/klicker-uzh/commit/101c169925374fec542d3569c7ee2331a1f2964f))
- disable caching of the landing page to reduce redis requests ([5a57fe2](https://github.com/uzh-bf/klicker-uzh/commit/5a57fe22468c8189a5a0653485fb44ff74d38bb4))
- lockfile maintenance ([170f8a2](https://github.com/uzh-bf/klicker-uzh/commit/170f8a2eb69ab6f9d981c96e0d62eca33782791b))
- optimization of feedback channel tab on evaluation page after session end ([0f56c05](https://github.com/uzh-bf/klicker-uzh/commit/0f56c05db27f531efde45fb638b82c46ff48397e))
- **release:** 1.6.0-beta.3 ([28f8c72](https://github.com/uzh-bf/klicker-uzh/commit/28f8c7227f49947c94caf92acd4e9a58ba2ac221))
- **release:** 1.6.0-beta.4 ([a4eceef](https://github.com/uzh-bf/klicker-uzh/commit/a4eceefc92db3c39f9786552eec824fa9db49121))
- **release:** 1.6.0-beta.5 ([6b32cf9](https://github.com/uzh-bf/klicker-uzh/commit/6b32cf9431aeede2896b2f3f23fb48b48d898a14))
- remove cruft azure scripting ([4683abf](https://github.com/uzh-bf/klicker-uzh/commit/4683abfb5b1e6857b1a939fb28d8b4a9bc1becf9))

### Enhancements

- improve sentry integration ([2705776](https://github.com/uzh-bf/klicker-uzh/commit/2705776e9253e49409ea96b6a717dc49cc6b7eab))
- improved feedback / question view on evaluation page and print layout ([b59ab02](https://github.com/uzh-bf/klicker-uzh/commit/b59ab02810c489f6915ba520c23182a4b8355c50))
- modified support section with modal containing documentation, feedback and contact links ([66b44d3](https://github.com/uzh-bf/klicker-uzh/commit/66b44d36f55388fca41d9da62052ffbb5606b40a))
- update support screen to incorporate clickup feedback form and additional outgoing links ([766ee87](https://github.com/uzh-bf/klicker-uzh/commit/766ee8736496b40df0641518bc10b22f9fab7284))
- use simplified feedback display and move print button to info bar ([e931d72](https://github.com/uzh-bf/klicker-uzh/commit/e931d72d8bbbd5bcea35bc5014eb3d2636dc1f21))

### Deployment

- add dryrun sync script and use subfolder ([b71ab67](https://github.com/uzh-bf/klicker-uzh/commit/b71ab674f575b013cc3f60c2a71396fc3cb185a4))
- add redis restore and exo commands ([f72e3e7](https://github.com/uzh-bf/klicker-uzh/commit/f72e3e73e20ef0430bebe216d65297b8fd129393))
- add remaining labels to service selector ([7dd0feb](https://github.com/uzh-bf/klicker-uzh/commit/7dd0febea0f697e91d1371b39505cbd7e8cf9fb6))
- ensure that the sentry auth token for frontend is read correctly ([d095b05](https://github.com/uzh-bf/klicker-uzh/commit/d095b057e95a42e96f36618a8c145ff4901d95f8))
- fixed redis migration commands ([e9ba8d2](https://github.com/uzh-bf/klicker-uzh/commit/e9ba8d2c0902a96a72fdfe18439744156040e829))
- more work on script ([338a6eb](https://github.com/uzh-bf/klicker-uzh/commit/338a6eb2f5b8ae8e3986c3a2512d315536d0a716))
- preparations for prod migration ([f23e5c8](https://github.com/uzh-bf/klicker-uzh/commit/f23e5c8951072b1c448804694c31718308948253))
- split values of stage and qa env ([248614e](https://github.com/uzh-bf/klicker-uzh/commit/248614eec6e9731798fc72bc860f9e9fa5a3f6d0))
- update migration scripts ([493e7ab](https://github.com/uzh-bf/klicker-uzh/commit/493e7ab5fa206690ea4f1d1a64d52978143bfa2f))
- update resources and autoscale settings for services ([c0f8994](https://github.com/uzh-bf/klicker-uzh/commit/c0f89946a56cc2ad03464b6e9376bcae87e60c28))
- update service and deployment labels ([4c94b90](https://github.com/uzh-bf/klicker-uzh/commit/4c94b90b4f6fb694bd34ab330e64bb8b4d7d207b))

## [1.6.0-beta.5](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.0-beta.2...v1.6.0-beta.5) (2021-09-10)

### Bug Fixes

- update naming of fingerprint library ([d095592](https://github.com/uzh-bf/klicker-uzh/commit/d0955927276f0217f337bdecd251e2c0bfdc6acf))

### Documentation

- add entry for the fall release 2021 ([da030e2](https://github.com/uzh-bf/klicker-uzh/commit/da030e2fdae07e48a2a9328bb2be780d23bb266e))

### Enhancements

- improve sentry integration ([2705776](https://github.com/uzh-bf/klicker-uzh/commit/2705776e9253e49409ea96b6a717dc49cc6b7eab))

### Deployment

- add dryrun sync script and use subfolder ([b71ab67](https://github.com/uzh-bf/klicker-uzh/commit/b71ab674f575b013cc3f60c2a71396fc3cb185a4))
- add redis restore and exo commands ([f72e3e7](https://github.com/uzh-bf/klicker-uzh/commit/f72e3e73e20ef0430bebe216d65297b8fd129393))
- add remaining labels to service selector ([7dd0feb](https://github.com/uzh-bf/klicker-uzh/commit/7dd0febea0f697e91d1371b39505cbd7e8cf9fb6))
- ensure that the sentry auth token for frontend is read correctly ([d095b05](https://github.com/uzh-bf/klicker-uzh/commit/d095b057e95a42e96f36618a8c145ff4901d95f8))
- fixed redis migration commands ([e9ba8d2](https://github.com/uzh-bf/klicker-uzh/commit/e9ba8d2c0902a96a72fdfe18439744156040e829))
- more work on script ([338a6eb](https://github.com/uzh-bf/klicker-uzh/commit/338a6eb2f5b8ae8e3986c3a2512d315536d0a716))
- split values of stage and qa env ([248614e](https://github.com/uzh-bf/klicker-uzh/commit/248614eec6e9731798fc72bc860f9e9fa5a3f6d0))
- update migration scripts ([493e7ab](https://github.com/uzh-bf/klicker-uzh/commit/493e7ab5fa206690ea4f1d1a64d52978143bfa2f))
- update resources and autoscale settings for services ([c0f8994](https://github.com/uzh-bf/klicker-uzh/commit/c0f89946a56cc2ad03464b6e9376bcae87e60c28))
- update service and deployment labels ([4c94b90](https://github.com/uzh-bf/klicker-uzh/commit/4c94b90b4f6fb694bd34ab330e64bb8b4d7d207b))

### Other

- dependency maintenance ([101c169](https://github.com/uzh-bf/klicker-uzh/commit/101c169925374fec542d3569c7ee2331a1f2964f))
- disable caching of the landing page to reduce redis requests ([5a57fe2](https://github.com/uzh-bf/klicker-uzh/commit/5a57fe22468c8189a5a0653485fb44ff74d38bb4))
- lockfile maintenance ([170f8a2](https://github.com/uzh-bf/klicker-uzh/commit/170f8a2eb69ab6f9d981c96e0d62eca33782791b))
- **release:** 1.6.0-beta.3 ([28f8c72](https://github.com/uzh-bf/klicker-uzh/commit/28f8c7227f49947c94caf92acd4e9a58ba2ac221))
- **release:** 1.6.0-beta.4 ([a4eceef](https://github.com/uzh-bf/klicker-uzh/commit/a4eceefc92db3c39f9786552eec824fa9db49121))
- remove cruft azure scripting ([4683abf](https://github.com/uzh-bf/klicker-uzh/commit/4683abfb5b1e6857b1a939fb28d8b4a9bc1becf9))

## [1.6.0-beta.4](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.0-beta.2...v1.6.0-beta.4) (2021-09-09)

### Enhancements

- improve sentry integration ([2705776](https://github.com/uzh-bf/klicker-uzh/commit/2705776e9253e49409ea96b6a717dc49cc6b7eab))

### Other

- disable caching of the landing page to reduce redis requests ([5a57fe2](https://github.com/uzh-bf/klicker-uzh/commit/5a57fe22468c8189a5a0653485fb44ff74d38bb4))
- **release:** 1.6.0-beta.3 ([28f8c72](https://github.com/uzh-bf/klicker-uzh/commit/28f8c7227f49947c94caf92acd4e9a58ba2ac221))
- remove cruft azure scripting ([4683abf](https://github.com/uzh-bf/klicker-uzh/commit/4683abfb5b1e6857b1a939fb28d8b4a9bc1becf9))

### Deployment

- add remaining labels to service selector ([7dd0feb](https://github.com/uzh-bf/klicker-uzh/commit/7dd0febea0f697e91d1371b39505cbd7e8cf9fb6))
- ensure that the sentry auth token for frontend is read correctly ([d095b05](https://github.com/uzh-bf/klicker-uzh/commit/d095b057e95a42e96f36618a8c145ff4901d95f8))
- split values of stage and qa env ([248614e](https://github.com/uzh-bf/klicker-uzh/commit/248614eec6e9731798fc72bc860f9e9fa5a3f6d0))
- update resources and autoscale settings for services ([c0f8994](https://github.com/uzh-bf/klicker-uzh/commit/c0f89946a56cc2ad03464b6e9376bcae87e60c28))

## [1.6.0-beta.3](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.0-beta.2...v1.6.0-beta.3) (2021-09-08)

### Enhancements

- improve sentry integration ([2705776](https://github.com/uzh-bf/klicker-uzh/commit/2705776e9253e49409ea96b6a717dc49cc6b7eab))

## [1.6.0-beta.2](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.0-alpha.8...v1.6.0-beta.2) (2021-09-08)

### Features

- added button to reach 'pinned feedback' page from running session view ([13a9faa](https://github.com/uzh-bf/klicker-uzh/commit/13a9faa4513caddc4f7ace7f5d63c8716fb196f7))
- added possiblity to print feedback from evaluation for past sessions ([e26bc89](https://github.com/uzh-bf/klicker-uzh/commit/e26bc89205fb73083c2ab47c3c4da9a01b4cb9e7))
- **landing:** rework the roadmap page to incorporate our public clickup roadmap ([7d93b2a](https://github.com/uzh-bf/klicker-uzh/commit/7d93b2a9d3a8b5b0a5ad91f1b539914e3a558b8d))
- response ratings and question responses are now visible for past sessions as well ([8eba2da](https://github.com/uzh-bf/klicker-uzh/commit/8eba2da65e5c068dc0a93a2998cc0d670f43e683))
- rework react-intl integration and migrate to ts-node ([#2533](https://github.com/uzh-bf/klicker-uzh/issues/2533)) ([f9fc0ae](https://github.com/uzh-bf/klicker-uzh/commit/f9fc0ae30b88515f37cf483fe9c36b590a59b955))

### Bug Fixes

- ensure that feedbacks and reactions are initialized correctly ([04d2d39](https://github.com/uzh-bf/klicker-uzh/commit/04d2d39f16272b829abcd570eb825e8ba1bd2257))
- **frontend:** ensure that NEXT_PUBLIC_DISPLAY_AAI is parsed correctly ([58d791f](https://github.com/uzh-bf/klicker-uzh/commit/58d791f6b7842446ca462a23e00cc598168b7dd0))
- **landing:** ensure that the nav on landing can stack on mobile ([53e2014](https://github.com/uzh-bf/klicker-uzh/commit/53e2014ce882b5a3afcf5fcef7334f8c7a10c826))

### Deployment

- update node command in dockerfile ([d505c0f](https://github.com/uzh-bf/klicker-uzh/commit/d505c0f896e2472681e5418b5cb0987051030e03))

### Documentation

- ensure that there is a type for EasyForms ([91fce9a](https://github.com/uzh-bf/klicker-uzh/commit/91fce9aa83841e0d1f60601987bc1ca1a77bc420))
- mini update of audience interaction ([92f451d](https://github.com/uzh-bf/klicker-uzh/commit/92f451d042912848e0fdb5599e47374113041446))
- replace spectrum chat with gh discussions, add mention of ms teams ([094f7ba](https://github.com/uzh-bf/klicker-uzh/commit/094f7ba5f0cf733acef223700f2892dcc6fc28c4))
- update audience interaction documentation ([b156240](https://github.com/uzh-bf/klicker-uzh/commit/b156240da9a908783f2cd968d9064b4401d0e659))
- update evaluation documentation ([3e4d179](https://github.com/uzh-bf/klicker-uzh/commit/3e4d17995922f4970051c37ff443123cffaae2d7))
- update evaluation documentation ([1c6162e](https://github.com/uzh-bf/klicker-uzh/commit/1c6162e16f88af1f880fa9499cc3a8e8ac6670d3))
- update of audience interaction docs ([d2692c4](https://github.com/uzh-bf/klicker-uzh/commit/d2692c435f016058484a6e03b4b4b00557e4dda2))
- update of running session docs ([929c658](https://github.com/uzh-bf/klicker-uzh/commit/929c658b488327ce4b35b8e3ced5bbc430880da8))
- updated audience view doc page ([0914601](https://github.com/uzh-bf/klicker-uzh/commit/09146014fb37b77e69f532ef1099211bd4b06e4b))
- updated screenshot and content for question pool documentation ([4880ba0](https://github.com/uzh-bf/klicker-uzh/commit/4880ba0e6c4760a1fd285306f754501b59ef49ae))
- upgrade dependencies for documentation ([87d5844](https://github.com/uzh-bf/klicker-uzh/commit/87d5844f4eed9e583167105323cb95f5c2b083a5))

### Other

- added scrolling in case of overflow on feedback site for past sessions ([9fe8199](https://github.com/uzh-bf/klicker-uzh/commit/9fe8199f5883224e807e2f8bc987d0b170032b99))
- enable polling on the running session screen ([b7c732c](https://github.com/uzh-bf/klicker-uzh/commit/b7c732c98c7c3a27af364b36f8eebece7fdf62ef))
- **frontend:** add engines spec for node 14+ ([79ec7e4](https://github.com/uzh-bf/klicker-uzh/commit/79ec7e45a1a38ce03d57818ccd4ca0cc41d35dec))
- improved landing site with a call for involvement and some styling ([d9139e8](https://github.com/uzh-bf/klicker-uzh/commit/d9139e8e916a8cabbca5491c866ff18fc26ff64a))
- improved styling of feedback channel for display of past sessions ([41b92b5](https://github.com/uzh-bf/klicker-uzh/commit/41b92b5ae884b6c1e12be209002ed1cdce9af5e3))
- internationalization for running session audience interaction panel ([55f3bd5](https://github.com/uzh-bf/klicker-uzh/commit/55f3bd5147e14c3c03eca29f24b9da4211faec08))
- lockfile maintenance ([454fe8b](https://github.com/uzh-bf/klicker-uzh/commit/454fe8b891ecedd756f62fa52cb755eb991a562b))
- make husky scripts executable ([d9ba16b](https://github.com/uzh-bf/klicker-uzh/commit/d9ba16b05811b783f236113d7fec6d171ca76d70))
- reformat with prettier ([efc0e7b](https://github.com/uzh-bf/klicker-uzh/commit/efc0e7b1147a3f18f32c1ce0011ffd9589189da9))
- **release:** 1.6.0-alpha.10 ([6bbe387](https://github.com/uzh-bf/klicker-uzh/commit/6bbe3876f19bf93f7e40bd5133fb9ce163b78cef))
- **release:** 1.6.0-alpha.9 ([69ff0d7](https://github.com/uzh-bf/klicker-uzh/commit/69ff0d73e35347ace76fb42b2ebc1a71b28750f0))
- **release:** 1.6.0-beta.0 ([1ccd4d9](https://github.com/uzh-bf/klicker-uzh/commit/1ccd4d9aacdff39f93bc83624634853a2f5d567a))
- **release:** 1.6.0-beta.1 ([6badcde](https://github.com/uzh-bf/klicker-uzh/commit/6badcde2183635ccd85dd7133c28491bcd003f9a))
- small upgrades and improvements ([ad764cb](https://github.com/uzh-bf/klicker-uzh/commit/ad764cb6f235e81f59483ddb7d9f25b1500fbfe5))
- updated open source description on landing page ([0ff6cb3](https://github.com/uzh-bf/klicker-uzh/commit/0ff6cb3e75183d641ed54d74b39fac0fceda9d62))

### Dependencies

- perform minor and non-critical deps upgrades ([4ec66e7](https://github.com/uzh-bf/klicker-uzh/commit/4ec66e7c114a563773b87f2f049d3348378b77c3))
- upgrade apollo-server-express to 3.3.0 ([cd0c5c2](https://github.com/uzh-bf/klicker-uzh/commit/cd0c5c23c644d0dabc19fac07c65723b2aad29a5))
- upgrade husky ([1399f20](https://github.com/uzh-bf/klicker-uzh/commit/1399f20c5995d7e79e425f20c19611bd6bf3b292))
- upgrade minor and non-critical dependencies ([d96f846](https://github.com/uzh-bf/klicker-uzh/commit/d96f8467b64d09e868bb3df088e2eb98e0d98f90))
- upgrade node-schedule ([d27b436](https://github.com/uzh-bf/klicker-uzh/commit/d27b436be328abaac3922dbec485925d291242b9))

### Enhancements

- add sentry environment ([40b3657](https://github.com/uzh-bf/klicker-uzh/commit/40b3657d9bc6b3d7d034392d94fbc6356307cfd8))
- **frontend:** allow parametrized display of the AAI login button based on NEXT_PUBLIC_DISPLAY_AAI ([8ba7a83](https://github.com/uzh-bf/klicker-uzh/commit/8ba7a83c8bb7dca746a352e368efe98cb4781a5d))
- **landing:** add compression and caching rules to .htaccess ([8d7f4cd](https://github.com/uzh-bf/klicker-uzh/commit/8d7f4cdc4f60deeed54376bca553671fc9b4d39c))
- prepare apollo response caching plugin and automated persisted queries ([25ddb3c](https://github.com/uzh-bf/klicker-uzh/commit/25ddb3cce8aa9a030df82c5409269b0c0265e015))

## [1.6.0-beta.1](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.0-alpha.8...v1.6.0-beta.1) (2021-09-06)

### Features

- added button to reach 'pinned feedback' page from running session view ([13a9faa](https://github.com/uzh-bf/klicker-uzh/commit/13a9faa4513caddc4f7ace7f5d63c8716fb196f7))
- added possiblity to print feedback from evaluation for past sessions ([e26bc89](https://github.com/uzh-bf/klicker-uzh/commit/e26bc89205fb73083c2ab47c3c4da9a01b4cb9e7))
- **landing:** rework the roadmap page to incorporate our public clickup roadmap ([7d93b2a](https://github.com/uzh-bf/klicker-uzh/commit/7d93b2a9d3a8b5b0a5ad91f1b539914e3a558b8d))
- response ratings and question responses are now visible for past sessions as well ([8eba2da](https://github.com/uzh-bf/klicker-uzh/commit/8eba2da65e5c068dc0a93a2998cc0d670f43e683))
- rework react-intl integration and migrate to ts-node ([#2533](https://github.com/uzh-bf/klicker-uzh/issues/2533)) ([f9fc0ae](https://github.com/uzh-bf/klicker-uzh/commit/f9fc0ae30b88515f37cf483fe9c36b590a59b955))

### Bug Fixes

- ensure that feedbacks and reactions are initialized correctly ([04d2d39](https://github.com/uzh-bf/klicker-uzh/commit/04d2d39f16272b829abcd570eb825e8ba1bd2257))
- **frontend:** ensure that NEXT_PUBLIC_DISPLAY_AAI is parsed correctly ([58d791f](https://github.com/uzh-bf/klicker-uzh/commit/58d791f6b7842446ca462a23e00cc598168b7dd0))
- **landing:** ensure that the nav on landing can stack on mobile ([53e2014](https://github.com/uzh-bf/klicker-uzh/commit/53e2014ce882b5a3afcf5fcef7334f8c7a10c826))

### Dependencies

- perform minor and non-critical deps upgrades ([4ec66e7](https://github.com/uzh-bf/klicker-uzh/commit/4ec66e7c114a563773b87f2f049d3348378b77c3))
- upgrade husky ([1399f20](https://github.com/uzh-bf/klicker-uzh/commit/1399f20c5995d7e79e425f20c19611bd6bf3b292))

### Deployment

- update node command in dockerfile ([d505c0f](https://github.com/uzh-bf/klicker-uzh/commit/d505c0f896e2472681e5418b5cb0987051030e03))

### Documentation

- ensure that there is a type for EasyForms ([91fce9a](https://github.com/uzh-bf/klicker-uzh/commit/91fce9aa83841e0d1f60601987bc1ca1a77bc420))
- mini update of audience interaction ([92f451d](https://github.com/uzh-bf/klicker-uzh/commit/92f451d042912848e0fdb5599e47374113041446))
- replace spectrum chat with gh discussions, add mention of ms teams ([094f7ba](https://github.com/uzh-bf/klicker-uzh/commit/094f7ba5f0cf733acef223700f2892dcc6fc28c4))
- update audience interaction documentation ([b156240](https://github.com/uzh-bf/klicker-uzh/commit/b156240da9a908783f2cd968d9064b4401d0e659))
- update evaluation documentation ([3e4d179](https://github.com/uzh-bf/klicker-uzh/commit/3e4d17995922f4970051c37ff443123cffaae2d7))
- update evaluation documentation ([1c6162e](https://github.com/uzh-bf/klicker-uzh/commit/1c6162e16f88af1f880fa9499cc3a8e8ac6670d3))
- update of audience interaction docs ([d2692c4](https://github.com/uzh-bf/klicker-uzh/commit/d2692c435f016058484a6e03b4b4b00557e4dda2))
- update of running session docs ([929c658](https://github.com/uzh-bf/klicker-uzh/commit/929c658b488327ce4b35b8e3ced5bbc430880da8))
- updated audience view doc page ([0914601](https://github.com/uzh-bf/klicker-uzh/commit/09146014fb37b77e69f532ef1099211bd4b06e4b))
- updated screenshot and content for question pool documentation ([4880ba0](https://github.com/uzh-bf/klicker-uzh/commit/4880ba0e6c4760a1fd285306f754501b59ef49ae))
- upgrade dependencies for documentation ([87d5844](https://github.com/uzh-bf/klicker-uzh/commit/87d5844f4eed9e583167105323cb95f5c2b083a5))

### Enhancements

- **frontend:** allow parametrized display of the AAI login button based on NEXT_PUBLIC_DISPLAY_AAI ([8ba7a83](https://github.com/uzh-bf/klicker-uzh/commit/8ba7a83c8bb7dca746a352e368efe98cb4781a5d))
- **landing:** add compression and caching rules to .htaccess ([8d7f4cd](https://github.com/uzh-bf/klicker-uzh/commit/8d7f4cdc4f60deeed54376bca553671fc9b4d39c))

### Other

- added scrolling in case of overflow on feedback site for past sessions ([9fe8199](https://github.com/uzh-bf/klicker-uzh/commit/9fe8199f5883224e807e2f8bc987d0b170032b99))
- enable polling on the running session screen ([b7c732c](https://github.com/uzh-bf/klicker-uzh/commit/b7c732c98c7c3a27af364b36f8eebece7fdf62ef))
- improved landing site with a call for involvement and some styling ([d9139e8](https://github.com/uzh-bf/klicker-uzh/commit/d9139e8e916a8cabbca5491c866ff18fc26ff64a))
- improved styling of feedback channel for display of past sessions ([41b92b5](https://github.com/uzh-bf/klicker-uzh/commit/41b92b5ae884b6c1e12be209002ed1cdce9af5e3))
- internationalization for running session audience interaction panel ([55f3bd5](https://github.com/uzh-bf/klicker-uzh/commit/55f3bd5147e14c3c03eca29f24b9da4211faec08))
- lockfile maintenance ([454fe8b](https://github.com/uzh-bf/klicker-uzh/commit/454fe8b891ecedd756f62fa52cb755eb991a562b))
- make husky scripts executable ([d9ba16b](https://github.com/uzh-bf/klicker-uzh/commit/d9ba16b05811b783f236113d7fec6d171ca76d70))
- **release:** 1.6.0-alpha.10 ([6bbe387](https://github.com/uzh-bf/klicker-uzh/commit/6bbe3876f19bf93f7e40bd5133fb9ce163b78cef))
- **release:** 1.6.0-alpha.9 ([69ff0d7](https://github.com/uzh-bf/klicker-uzh/commit/69ff0d73e35347ace76fb42b2ebc1a71b28750f0))
- **release:** 1.6.0-beta.0 ([1ccd4d9](https://github.com/uzh-bf/klicker-uzh/commit/1ccd4d9aacdff39f93bc83624634853a2f5d567a))
- small upgrades and improvements ([ad764cb](https://github.com/uzh-bf/klicker-uzh/commit/ad764cb6f235e81f59483ddb7d9f25b1500fbfe5))

## [1.6.0-beta.0](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.0-alpha.8...v1.6.0-beta.0) (2021-09-05)

### Features

- added button to reach 'pinned feedback' page from running session view ([13a9faa](https://github.com/uzh-bf/klicker-uzh/commit/13a9faa4513caddc4f7ace7f5d63c8716fb196f7))
- added possiblity to print feedback from evaluation for past sessions ([e26bc89](https://github.com/uzh-bf/klicker-uzh/commit/e26bc89205fb73083c2ab47c3c4da9a01b4cb9e7))
- **landing:** rework the roadmap page to incorporate our public clickup roadmap ([7d93b2a](https://github.com/uzh-bf/klicker-uzh/commit/7d93b2a9d3a8b5b0a5ad91f1b539914e3a558b8d))
- response ratings and question responses are now visible for past sessions as well ([8eba2da](https://github.com/uzh-bf/klicker-uzh/commit/8eba2da65e5c068dc0a93a2998cc0d670f43e683))
- rework react-intl integration and migrate to ts-node ([#2533](https://github.com/uzh-bf/klicker-uzh/issues/2533)) ([f9fc0ae](https://github.com/uzh-bf/klicker-uzh/commit/f9fc0ae30b88515f37cf483fe9c36b590a59b955))

### Bug Fixes

- **frontend:** ensure that NEXT_PUBLIC_DISPLAY_AAI is parsed correctly ([58d791f](https://github.com/uzh-bf/klicker-uzh/commit/58d791f6b7842446ca462a23e00cc598168b7dd0))
- **landing:** ensure that the nav on landing can stack on mobile ([53e2014](https://github.com/uzh-bf/klicker-uzh/commit/53e2014ce882b5a3afcf5fcef7334f8c7a10c826))

### Dependencies

- perform minor and non-critical deps upgrades ([4ec66e7](https://github.com/uzh-bf/klicker-uzh/commit/4ec66e7c114a563773b87f2f049d3348378b77c3))
- upgrade husky ([1399f20](https://github.com/uzh-bf/klicker-uzh/commit/1399f20c5995d7e79e425f20c19611bd6bf3b292))

### Deployment

- update node command in dockerfile ([d505c0f](https://github.com/uzh-bf/klicker-uzh/commit/d505c0f896e2472681e5418b5cb0987051030e03))

### Documentation

- ensure that there is a type for EasyForms ([91fce9a](https://github.com/uzh-bf/klicker-uzh/commit/91fce9aa83841e0d1f60601987bc1ca1a77bc420))
- mini update of audience interaction ([92f451d](https://github.com/uzh-bf/klicker-uzh/commit/92f451d042912848e0fdb5599e47374113041446))
- replace spectrum chat with gh discussions, add mention of ms teams ([094f7ba](https://github.com/uzh-bf/klicker-uzh/commit/094f7ba5f0cf733acef223700f2892dcc6fc28c4))
- update audience interaction documentation ([b156240](https://github.com/uzh-bf/klicker-uzh/commit/b156240da9a908783f2cd968d9064b4401d0e659))
- update evaluation documentation ([3e4d179](https://github.com/uzh-bf/klicker-uzh/commit/3e4d17995922f4970051c37ff443123cffaae2d7))
- update evaluation documentation ([1c6162e](https://github.com/uzh-bf/klicker-uzh/commit/1c6162e16f88af1f880fa9499cc3a8e8ac6670d3))
- update of audience interaction docs ([d2692c4](https://github.com/uzh-bf/klicker-uzh/commit/d2692c435f016058484a6e03b4b4b00557e4dda2))
- update of running session docs ([929c658](https://github.com/uzh-bf/klicker-uzh/commit/929c658b488327ce4b35b8e3ced5bbc430880da8))
- updated audience view doc page ([0914601](https://github.com/uzh-bf/klicker-uzh/commit/09146014fb37b77e69f532ef1099211bd4b06e4b))
- updated screenshot and content for question pool documentation ([4880ba0](https://github.com/uzh-bf/klicker-uzh/commit/4880ba0e6c4760a1fd285306f754501b59ef49ae))
- upgrade dependencies for documentation ([87d5844](https://github.com/uzh-bf/klicker-uzh/commit/87d5844f4eed9e583167105323cb95f5c2b083a5))

### Enhancements

- **frontend:** allow parametrized display of the AAI login button based on NEXT_PUBLIC_DISPLAY_AAI ([8ba7a83](https://github.com/uzh-bf/klicker-uzh/commit/8ba7a83c8bb7dca746a352e368efe98cb4781a5d))
- **landing:** add compression and caching rules to .htaccess ([8d7f4cd](https://github.com/uzh-bf/klicker-uzh/commit/8d7f4cdc4f60deeed54376bca553671fc9b4d39c))

### Other

- added scrolling in case of overflow on feedback site for past sessions ([9fe8199](https://github.com/uzh-bf/klicker-uzh/commit/9fe8199f5883224e807e2f8bc987d0b170032b99))
- enable polling on the running session screen ([b7c732c](https://github.com/uzh-bf/klicker-uzh/commit/b7c732c98c7c3a27af364b36f8eebece7fdf62ef))
- improved landing site with a call for involvement and some styling ([d9139e8](https://github.com/uzh-bf/klicker-uzh/commit/d9139e8e916a8cabbca5491c866ff18fc26ff64a))
- improved styling of feedback channel for display of past sessions ([41b92b5](https://github.com/uzh-bf/klicker-uzh/commit/41b92b5ae884b6c1e12be209002ed1cdce9af5e3))
- internationalization for running session audience interaction panel ([55f3bd5](https://github.com/uzh-bf/klicker-uzh/commit/55f3bd5147e14c3c03eca29f24b9da4211faec08))
- lockfile maintenance ([454fe8b](https://github.com/uzh-bf/klicker-uzh/commit/454fe8b891ecedd756f62fa52cb755eb991a562b))
- make husky scripts executable ([d9ba16b](https://github.com/uzh-bf/klicker-uzh/commit/d9ba16b05811b783f236113d7fec6d171ca76d70))
- **release:** 1.6.0-alpha.10 ([6bbe387](https://github.com/uzh-bf/klicker-uzh/commit/6bbe3876f19bf93f7e40bd5133fb9ce163b78cef))
- **release:** 1.6.0-alpha.9 ([69ff0d7](https://github.com/uzh-bf/klicker-uzh/commit/69ff0d73e35347ace76fb42b2ebc1a71b28750f0))
- small upgrades and improvements ([ad764cb](https://github.com/uzh-bf/klicker-uzh/commit/ad764cb6f235e81f59483ddb7d9f25b1500fbfe5))

## [1.6.0-alpha.10](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.0-alpha.8...v1.6.0-alpha.10) (2021-09-03)

### Features

- added button to reach 'pinned feedback' page from running session view ([13a9faa](https://github.com/uzh-bf/klicker-uzh/commit/13a9faa4513caddc4f7ace7f5d63c8716fb196f7))
- rework react-intl integration and migrate to ts-node ([#2533](https://github.com/uzh-bf/klicker-uzh/issues/2533)) ([f9fc0ae](https://github.com/uzh-bf/klicker-uzh/commit/f9fc0ae30b88515f37cf483fe9c36b590a59b955))

### Dependencies

- perform minor and non-critical deps upgrades ([4ec66e7](https://github.com/uzh-bf/klicker-uzh/commit/4ec66e7c114a563773b87f2f049d3348378b77c3))
- upgrade husky ([1399f20](https://github.com/uzh-bf/klicker-uzh/commit/1399f20c5995d7e79e425f20c19611bd6bf3b292))

### Other

- improved landing site with a call for involvement and some styling ([d9139e8](https://github.com/uzh-bf/klicker-uzh/commit/d9139e8e916a8cabbca5491c866ff18fc26ff64a))
- lockfile maintenance ([454fe8b](https://github.com/uzh-bf/klicker-uzh/commit/454fe8b891ecedd756f62fa52cb755eb991a562b))
- make husky scripts executable ([d9ba16b](https://github.com/uzh-bf/klicker-uzh/commit/d9ba16b05811b783f236113d7fec6d171ca76d70))
- **release:** 1.6.0-alpha.9 ([69ff0d7](https://github.com/uzh-bf/klicker-uzh/commit/69ff0d73e35347ace76fb42b2ebc1a71b28750f0))

### Documentation

- ensure that there is a type for EasyForms ([91fce9a](https://github.com/uzh-bf/klicker-uzh/commit/91fce9aa83841e0d1f60601987bc1ca1a77bc420))
- update audience interaction documentation ([b156240](https://github.com/uzh-bf/klicker-uzh/commit/b156240da9a908783f2cd968d9064b4401d0e659))
- update evaluation documentation ([1c6162e](https://github.com/uzh-bf/klicker-uzh/commit/1c6162e16f88af1f880fa9499cc3a8e8ac6670d3))
- update of audience interaction docs ([d2692c4](https://github.com/uzh-bf/klicker-uzh/commit/d2692c435f016058484a6e03b4b4b00557e4dda2))
- update of running session docs ([929c658](https://github.com/uzh-bf/klicker-uzh/commit/929c658b488327ce4b35b8e3ced5bbc430880da8))
- updated audience view doc page ([0914601](https://github.com/uzh-bf/klicker-uzh/commit/09146014fb37b77e69f532ef1099211bd4b06e4b))
- upgrade dependencies for documentation ([87d5844](https://github.com/uzh-bf/klicker-uzh/commit/87d5844f4eed9e583167105323cb95f5c2b083a5))

### Deployment

- update node command in dockerfile ([d505c0f](https://github.com/uzh-bf/klicker-uzh/commit/d505c0f896e2472681e5418b5cb0987051030e03))

## [1.6.0-alpha.9](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.0-alpha.8...v1.6.0-alpha.9) (2021-09-03)

### Features

- added button to reach 'pinned feedback' page from running session view ([13a9faa](https://github.com/uzh-bf/klicker-uzh/commit/13a9faa4513caddc4f7ace7f5d63c8716fb196f7))
- rework react-intl integration and migrate to ts-node ([#2533](https://github.com/uzh-bf/klicker-uzh/issues/2533)) ([f9fc0ae](https://github.com/uzh-bf/klicker-uzh/commit/f9fc0ae30b88515f37cf483fe9c36b590a59b955))

### Dependencies

- perform minor and non-critical deps upgrades ([4ec66e7](https://github.com/uzh-bf/klicker-uzh/commit/4ec66e7c114a563773b87f2f049d3348378b77c3))
- upgrade husky ([1399f20](https://github.com/uzh-bf/klicker-uzh/commit/1399f20c5995d7e79e425f20c19611bd6bf3b292))

### Documentation

- update audience interaction documentation ([b156240](https://github.com/uzh-bf/klicker-uzh/commit/b156240da9a908783f2cd968d9064b4401d0e659))
- update evaluation documentation ([1c6162e](https://github.com/uzh-bf/klicker-uzh/commit/1c6162e16f88af1f880fa9499cc3a8e8ac6670d3))
- update of audience interaction docs ([d2692c4](https://github.com/uzh-bf/klicker-uzh/commit/d2692c435f016058484a6e03b4b4b00557e4dda2))
- update of running session docs ([929c658](https://github.com/uzh-bf/klicker-uzh/commit/929c658b488327ce4b35b8e3ced5bbc430880da8))
- updated audience view doc page ([0914601](https://github.com/uzh-bf/klicker-uzh/commit/09146014fb37b77e69f532ef1099211bd4b06e4b))

### Other

- improved landing site with a call for involvement and some styling ([d9139e8](https://github.com/uzh-bf/klicker-uzh/commit/d9139e8e916a8cabbca5491c866ff18fc26ff64a))
- lockfile maintenance ([454fe8b](https://github.com/uzh-bf/klicker-uzh/commit/454fe8b891ecedd756f62fa52cb755eb991a562b))
- make husky scripts executable ([d9ba16b](https://github.com/uzh-bf/klicker-uzh/commit/d9ba16b05811b783f236113d7fec6d171ca76d70))

## [1.6.0-alpha.8](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.0-alpha.7...v1.6.0-alpha.8) (2021-09-02)

### Features

- display the feedback channel by default if a session is feedback only ([6e9b214](https://github.com/uzh-bf/klicker-uzh/commit/6e9b214fd4ab6305a10ee4acbe8b2a4f83c4714f))
- implement basic print layout for the running session screen ([0ecd5c7](https://github.com/uzh-bf/klicker-uzh/commit/0ecd5c797cbee0241667f2dd3416d8c9d1e17f2e))

### Deployment

- ensure that autoscalers could be created ([aca6a88](https://github.com/uzh-bf/klicker-uzh/commit/aca6a8874e2fdaccb1d039794cf326c10ac34655))

### Other

- fixed typos in documentation and missing number on docs image ([b4e7ae9](https://github.com/uzh-bf/klicker-uzh/commit/b4e7ae977714fbff8a1d8b4a3102e24001fdff43))

### Enhancements

- add a filter for unpublished feedbacks ([671f2a1](https://github.com/uzh-bf/klicker-uzh/commit/671f2a1a17831addcdb9d409d142be8311bef4ab))
- ensure that session timeline folds if no blocks are added ([118ddb1](https://github.com/uzh-bf/klicker-uzh/commit/118ddb1a740b1a7f521e9922116fd492a16c8c66))
- hide the feedback channel title on mobile ([3880bb2](https://github.com/uzh-bf/klicker-uzh/commit/3880bb28db2c9864b55dac1985c1db5efc29bfbd))
- make refetching unnecessary for simple lecturer interactions in Q&A ([8d3e4d2](https://github.com/uzh-bf/klicker-uzh/commit/8d3e4d28637454c6e7743b294d5d00bd3dc3c70a))

## [1.6.0-alpha.7](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.0-alpha.6...v1.6.0-alpha.7) (2021-08-30)

### Other

- chart version bump ([96c4057](https://github.com/uzh-bf/klicker-uzh/commit/96c40578eafb20ca51c0e80460333d34edf354a3))

## [1.6.0-alpha.6](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.0-alpha.5...v1.6.0-alpha.6) (2021-08-30)

### Features

- add upvoting and reactions on feedback responses ([96e5362](https://github.com/uzh-bf/klicker-uzh/commit/96e5362ff927ec5508d76cb522dddcec44622927))

### Bug Fixes

- ensure sorting works for both recency and votes ([5f064d1](https://github.com/uzh-bf/klicker-uzh/commit/5f064d1a49130104d4b2a97528d6bfccae53cc94))
- issue where upvotedFeedbacks might not exist ([fac8b99](https://github.com/uzh-bf/klicker-uzh/commit/fac8b99be9681dd825399b1e7ccfc8d04e21fd11))
- pull upvote and reaction state to the page level ([ed9a4f4](https://github.com/uzh-bf/klicker-uzh/commit/ed9a4f478d6b7cb9354535feb177b821209716a7))
- sorting and refetch on join page ([1d80ad4](https://github.com/uzh-bf/klicker-uzh/commit/1d80ad403a1fa3ee6836d9666dbfa609b6d20d58))
- undo upvoting ([17babd1](https://github.com/uzh-bf/klicker-uzh/commit/17babd18a523f2dacf3f574d57af6d2d9b01c652))

### Other

- consistently poll running session every 5 seconds ([fc85937](https://github.com/uzh-bf/klicker-uzh/commit/fc85937fa7cef39f86644cb568be7fba23e6a195))
- reduce default join page caching to 10 seconds ([3314eec](https://github.com/uzh-bf/klicker-uzh/commit/3314eec788a81abfd8fc8e96a6ca12d18264de9b))
- subscription updates for q&a ([f466505](https://github.com/uzh-bf/klicker-uzh/commit/f4665051e9b014b7cc0be24e9718ca64afa546eb))

### Enhancements

- add hover and onclick on the entire feedback in q&a ([f21723a](https://github.com/uzh-bf/klicker-uzh/commit/f21723ab39fe257b6be527d0947ce98d05a9d894))
- hide vote count on student view ([df84d55](https://github.com/uzh-bf/klicker-uzh/commit/df84d55be001c6cb3a1d876bf08595f7400965f2))
- make feedbacks public by default ([bade382](https://github.com/uzh-bf/klicker-uzh/commit/bade3828f10b1312f912cf89718b7a525d4b547e))
- reset the session so feedback channel is public by default ([bc85e25](https://github.com/uzh-bf/klicker-uzh/commit/bc85e252282b1eb8cad1057210aac9e2ac5515ad))
- show resolved by default ([caa5ce9](https://github.com/uzh-bf/klicker-uzh/commit/caa5ce9c5257f8f722957b634a31218d92bd9551))

## [1.6.0-alpha.5](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.0-alpha.4...v1.6.0-alpha.5) (2021-08-29)

### Dependencies

- ensure that tailwind and other dependencies are in production deps ([df4c23b](https://github.com/uzh-bf/klicker-uzh/commit/df4c23bfffc693bed197394033f59e229e0b839c))

## [1.6.0-alpha.4](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.0-alpha.3...v1.6.0-alpha.4) (2021-08-29)

### Build and CI

- add missing config files to docker image ([2023958](https://github.com/uzh-bf/klicker-uzh/commit/20239585718d83c03750bbafe76c77917c26d013))

### Other

- bump chart version ([b5124a7](https://github.com/uzh-bf/klicker-uzh/commit/b5124a7f9dab8edd4ab0b9216885d4baaf256dc8))

## [1.6.0-alpha.3](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.0-alpha.2...v1.6.0-alpha.3) (2021-08-29)

### Bug Fixes

- include semantic-ui library in purgecss config ([16e125a](https://github.com/uzh-bf/klicker-uzh/commit/16e125a1b690d0abd54e5c345ddbf3ffb5521e53))

## [1.6.0-alpha.2](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.0-alpha.1...v1.6.0-alpha.2) (2021-08-29)

### Bug Fixes

- import semantic in globals.css to prevent it being purged incorrectly ([ca3b7a9](https://github.com/uzh-bf/klicker-uzh/commit/ca3b7a9144891aa525860e0ad82a1df49a61bc3f))

### Enhancements

- remove the protocol from startup logging as it is not relevant ([91b6728](https://github.com/uzh-bf/klicker-uzh/commit/91b6728831ba0f08742d447cd5163cd6180f6018))
- update the helm chart for a working staging deployment ([450b7ad](https://github.com/uzh-bf/klicker-uzh/commit/450b7adffb9e705d95dfc4cb77f49ac5a83c663a))

### Other

- add cors and rate limit to config map for backend ([e1bb328](https://github.com/uzh-bf/klicker-uzh/commit/e1bb3287eab91f3bab5170fa6056a58a20cfddf4))
- bump the version of klicker-uzh to use in the helm chart ([dbc3220](https://github.com/uzh-bf/klicker-uzh/commit/dbc322066cdbaf27d5167d58b9f9d6f3be95e3d2))
- ensure that git hooks are skipped on releasing ([dce54f3](https://github.com/uzh-bf/klicker-uzh/commit/dce54f3a9f57acfa3cb3845df668e87127a6c550))
- remove legacy helm chart and update app version ([bf82391](https://github.com/uzh-bf/klicker-uzh/commit/bf82391064540129e23e396cf2e8a71a2f222355))

## [1.6.0-alpha.1](https://github.com/uzh-bf/klicker-uzh/compare/v1.6.0-alpha.0...v1.6.0-alpha.1) (2021-08-29)

### Features

- add a page that displays pinned feedbacks ([d47003d](https://github.com/uzh-bf/klicker-uzh/commit/d47003da35e50beab980beca91490c38e9277f63))
- add a query that returns pinned feedbacks ([df43f99](https://github.com/uzh-bf/klicker-uzh/commit/df43f99a31e91812bf4af5ce17ea5b785271b324))
- add local interactions for upvotes and response reactions ([15afb63](https://github.com/uzh-bf/klicker-uzh/commit/15afb631f46fb6483701855d8d7a10aef088831d))
- add tls option for redis connections ([f2b4876](https://github.com/uzh-bf/klicker-uzh/commit/f2b4876383020715439faa34dea9cd1525675424))
- allow moderating feedbacks to publish and unpublish ([e95b610](https://github.com/uzh-bf/klicker-uzh/commit/e95b61025f36c95c0f2fd7452fd3fb44a7d53283))
- implement api for feedback response deletion ([d944d10](https://github.com/uzh-bf/klicker-uzh/commit/d944d1097559b86b3b4213b6c9ec3dfbf235ae65))
- implement basic q&a area in the running session cockpit ([9cba464](https://github.com/uzh-bf/klicker-uzh/commit/9cba4640b2cff9678789002fa7dc54e9daafbd2c))
- implement search and filtering for feedbacks with useEffect ([eb2b719](https://github.com/uzh-bf/klicker-uzh/commit/eb2b71957960b7b88b19e13f1633094aeb8e07e9))
- implement service for resolving, pinning, and responding to feedbacks ([0c3441c](https://github.com/uzh-bf/klicker-uzh/commit/0c3441cb28122fde528cd2e34d2e5819b7dc255b))
- implement the student view for Q&A ([5520a18](https://github.com/uzh-bf/klicker-uzh/commit/5520a18b2df2dff34025bdf57155dd236b595362))
- implement ui for feedback response deletion ([ccae70d](https://github.com/uzh-bf/klicker-uzh/commit/ccae70d20e35fffc9d38f503f8f77ad8e469f6f0))

### Bug Fixes

- add missing fields to the session update subscription ([6c638f9](https://github.com/uzh-bf/klicker-uzh/commit/6c638f93ac62d5cad910e3a88d5ec6fb8f23a1f6))
- ensure that \_document uses next Html ([3ff5a5b](https://github.com/uzh-bf/klicker-uzh/commit/3ff5a5b40195def1dc56f9493ab20b0d7f59fd04))
- move viewport back to \_app ([ca3a43a](https://github.com/uzh-bf/klicker-uzh/commit/ca3a43a829a36bb42cf7bdb57e8bc53444fb613a))
- remove npm run lint from lint-staged ([083f670](https://github.com/uzh-bf/klicker-uzh/commit/083f6705281aea79b57b532e998d6dd38a30127e))
- resolve and unpin a feedback if a response is given ([914e5a4](https://github.com/uzh-bf/klicker-uzh/commit/914e5a4bfe38c5ee18fd9c6bc5be5c5848f77613))
- specify max bar size as number to satisfy types ([6dc2dd8](https://github.com/uzh-bf/klicker-uzh/commit/6dc2dd8c0c1b0f50e69cd431286aebc1bd65bbd2))
- type issue with resolvedAt ([c065c20](https://github.com/uzh-bf/klicker-uzh/commit/c065c207ecfcd211a33c5178145e8f55d5f3b78c))
- type issues and evaluation page with confusion charts ([5b4d44d](https://github.com/uzh-bf/klicker-uzh/commit/5b4d44d1523a7ea800aec605551ca548b4269ea2))

### Refactors

- extract our own type declarations into a separate file ([479012a](https://github.com/uzh-bf/klicker-uzh/commit/479012a358499d7e99c50d48733825f2166311ac))
- migrate to official sentry/nextjs integration ([3c833f7](https://github.com/uzh-bf/klicker-uzh/commit/3c833f76c3a84ae3b9c5d14f013c044ab8e1fab4))
- move feedback components to interaction directory and partially refactor to tailwind ([5611f31](https://github.com/uzh-bf/klicker-uzh/commit/5611f31398cfb236e99ee83b2e80512a9a762d7d))
- move from classnames to clsx and fix miscellaneous lint errors ([8a51ded](https://github.com/uzh-bf/klicker-uzh/commit/8a51ded2c0cf9b2a62161825a438ed1d7446c8b4))
- move global css to \_app ([44bd8d0](https://github.com/uzh-bf/klicker-uzh/commit/44bd8d01cd2e10fc44cf6e7b4799cce58950031b))
- switch to graphql-ws and ws for subscriptions ([f7daddb](https://github.com/uzh-bf/klicker-uzh/commit/f7daddb96d8127c3679b45f909532fcfdafe4377))
- use redis db0 for everything ([c729754](https://github.com/uzh-bf/klicker-uzh/commit/c7297545b9bb05f294335fde6647a5bdb47504b8))

### Enhancements

- allow for deletion of responses and feedbacks ([53012d2](https://github.com/uzh-bf/klicker-uzh/commit/53012d2fb34b09da9dc6f0632ebdc5c3bc9e46fe))
- automatically publish and set resolvedAt when responding to a feedback ([563b991](https://github.com/uzh-bf/klicker-uzh/commit/563b991440346714d1f186d4ba39b4fe146510f8))
- disable response input if a feedback is resolved ([603df5e](https://github.com/uzh-bf/klicker-uzh/commit/603df5e944eecce4c1ab9d1a928e063fb583c7c6))
- display info messages if no feedbacks are available or all filtered out ([ed1e6ff](https://github.com/uzh-bf/klicker-uzh/commit/ed1e6ff5119bb2f274ebc58e2a07fb9dbfa133a7))
- display the number of responses given on a feedback and close editing if responded ([6eae752](https://github.com/uzh-bf/klicker-uzh/commit/6eae752b173c3ff36fb50a1aa638f48fa6312a84))
- exchange icons for postive and negative response reactions ([b8c95ca](https://github.com/uzh-bf/klicker-uzh/commit/b8c95cad959f7b78174b5d842d81ad5b1917da80))
- hide resolved feedbacks by default filter ([c3f056c](https://github.com/uzh-bf/klicker-uzh/commit/c3f056c2bd49b2367329b37ed9735521a4e77bbd))
- integrate the resolved status on the join page ([9a96a5e](https://github.com/uzh-bf/klicker-uzh/commit/9a96a5ed3c2babb50d2902e00a6934e8946060fd))

### Dependencies

- add graphql-ws and ws ([c538fc6](https://github.com/uzh-bf/klicker-uzh/commit/c538fc6f6e028117d53ae98c18c74da347b053e7))
- set up tailwind typography plugin ([48a194e](https://github.com/uzh-bf/klicker-uzh/commit/48a194e23d0cea7d6f288a32d8e5d5a388b450b8))
- upgrade mongodb and mongoose ([d01413e](https://github.com/uzh-bf/klicker-uzh/commit/d01413e95e2514331bb80e96259535d1b12c03bb))
- upgrade next and react ([0dcbe62](https://github.com/uzh-bf/klicker-uzh/commit/0dcbe623a1ee8a2dfff14a55899006f215bf687e))
- upgrade to node 14 ([4c57413](https://github.com/uzh-bf/klicker-uzh/commit/4c574137e3601914f5e135a027253b42ca36fad5))

### Deployment

- add python migrations for redis databases ([f178254](https://github.com/uzh-bf/klicker-uzh/commit/f178254c260f2af2e852e69596ae74766e7554c1))
- adjust the protocol based on https.enabled ([f932c3c](https://github.com/uzh-bf/klicker-uzh/commit/f932c3c6e8b3d6052fe062467bd1975b37192201))
- update chart for staging values and latest app adjustment ([f18b9c4](https://github.com/uzh-bf/klicker-uzh/commit/f18b9c4158b55a608df7eb9673db8c38a9c410e3))
- use https.enabled for APP_HTTPS and APP_SECURE ([b35a6a5](https://github.com/uzh-bf/klicker-uzh/commit/b35a6a5ef2fd1e16d4b4e2db6154ae5ecacdc4a9))

### Other

- add nvmrc files for node 12 ([e33b7db](https://github.com/uzh-bf/klicker-uzh/commit/e33b7db71c1325f882bb5d724c5b9af0932e66e8))
- add prerelease and dry-run release commands ([c28d7cb](https://github.com/uzh-bf/klicker-uzh/commit/c28d7cbb6e802f05150164fa1e6fc0af8019f04e))
- don't use redis for backend rate limiting to reduce requests ([01c35ce](https://github.com/uzh-bf/klicker-uzh/commit/01c35cee3e42799025c6630420fcea0e9ca885db))
- fix structure of top-level package.json ([ac21d48](https://github.com/uzh-bf/klicker-uzh/commit/ac21d484c5029aaa73c729962454919ad2fe6680))
- ignore stories in docker build ([01de86c](https://github.com/uzh-bf/klicker-uzh/commit/01de86cb99ba41b1879918338f4a77537e0ade72))
- improve feedback and response layout with visual elements and add stubs for response reactions ([b02b8a1](https://github.com/uzh-bf/klicker-uzh/commit/b02b8a1c155946ec47121cbc056caa0bb72cd731))
- initial approaches to sorting and filtering in q&a ([bf7a61d](https://github.com/uzh-bf/klicker-uzh/commit/bf7a61d06d501450393ac913a90800f0d041e699))
- install and prepare tailwindcss ([5006cdc](https://github.com/uzh-bf/klicker-uzh/commit/5006cdc741829a8612b8f283e85f714bea38b816))
- move @next/bundle-analyzer to production deps ([e0007a9](https://github.com/uzh-bf/klicker-uzh/commit/e0007a922a4476bef0b1b9a4f61fab39cb4a9f14))
- move postcss to production dep ([7a686a7](https://github.com/uzh-bf/klicker-uzh/commit/7a686a7743e38928b79a6fa4395165d7137545f0))
- move to next/lint as much as possible ([94970c8](https://github.com/uzh-bf/klicker-uzh/commit/94970c854572972fe9132264c267932b62004fef))
- rebuild semantic ([0d54108](https://github.com/uzh-bf/klicker-uzh/commit/0d54108567b50453b42818a74de362f8e3f49391))
- remove initial changelog contents (bloat) ([6e0ee55](https://github.com/uzh-bf/klicker-uzh/commit/6e0ee5570fce82245121830ccf360358b4e7d3a1))
- remove slaask integration ([d08b8a8](https://github.com/uzh-bf/klicker-uzh/commit/d08b8a82ee86572ce23836445b36764611909c9f))
- remove usage of Head.rewind ([5f3ce7e](https://github.com/uzh-bf/klicker-uzh/commit/5f3ce7e64c05e322bd7fc34a1a1355f73b0adf00))
- rename github actions ([a6e2b9f](https://github.com/uzh-bf/klicker-uzh/commit/a6e2b9fdc25b7cfad362ce7c030fc63a838ac285))
- simplify next and babel configs ([916b3b3](https://github.com/uzh-bf/klicker-uzh/commit/916b3b3f6c897d8fe1674f6f5507886631b38ace))
- update lint command to run next lint ([c9d62c9](https://github.com/uzh-bf/klicker-uzh/commit/c9d62c94f8abdf6e3cc35518dfc4ef598b05e24a))
- update lockfile in landing ([7a25a85](https://github.com/uzh-bf/klicker-uzh/commit/7a25a85bb9479c4de79c7589f993814d881e1723))
- update types of version settings ([505f52a](https://github.com/uzh-bf/klicker-uzh/commit/505f52a214cc745a27f0660538b07f99dc280d40))
- upgrade dependencies and improve lighthouse scores ([5170109](https://github.com/uzh-bf/klicker-uzh/commit/5170109b738c21aad5bea96041159272d0ff609f))

## [1.6.0-alpha.0](https://github.com/uzh-bf/klicker-uzh/compare/v1.5.4...v1.6.0-alpha.0) (2021-08-09)

Initial release with standard-version
