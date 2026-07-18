# RoadReady — OpenAI Build Week Devpost submission checklist

> Verified on 18 July 2026 against the official OpenAI Build Week pages on Devpost. The [Official Rules](https://openai.devpost.com/rules) govern if other pages conflict.

## Immediate RoadReady blockers

| Priority | Official requirement | RoadReady status | Required action |
| --- | --- | --- | --- |
| **Ready** | Demo must be a public YouTube video with clear audio explaining the product, Codex use, and GPT-5.6 use | The 87.4-second narrated product demo is public on YouTube and linked in the submission | Keep the video public through judging |
| **Ready** | The project must meaningfully use both Codex and GPT-5.6, with evidence in the submission and repository | The README, submission copy and narration now document the concrete development-time contribution of Codex and GPT-5.6 | Keep the claim accurate: GPT-5.6 was used during development and is not called while a learner drives |
| **Ready** | Submit the `/feedback` Session ID from the Codex thread where most core functionality was built | The primary build-thread Session ID has been identified for the Devpost field | Verify the value in the final form before submission; it does not need to be published in the repository |
| **Ready** | A public repository needs relevant licensing | A root MIT `LICENSE` covers RoadReady source code; the embedded third-party video is not included in the repository or covered by MIT | Keep the code and video licensing boundaries explicit |
| **Review** | Demo footage may not contain third-party copyrighted material without permission | The website uses the requested front-facing YouTube sequence through an embed, while the submitted walkthrough records it inside the working product | Retain source attribution and replace it with owned or explicitly licensed route footage before production use |
| **Testing blocker** | Judges need free, unrestricted access to a working website, demo, or test build through the judging period | The current `trycloudflare.com` address is an ephemeral tunnel | Deploy a stable HTTPS build and keep it available through at least 9 August 2026 at 17:00 PDT, the later date shown on Devpost's schedule; include concise test instructions |
| **Ready** | Each project may enter only one track | **Education** is selected for the submission | Verify that only Education remains selected in the final form |

The video length itself is compliant: the [Rules](https://openai.devpost.com/rules) say it should be **less than three minutes**, while the [FAQ](https://openai.devpost.com/details/faqs) says three minutes or under. Keeping it below `2:59` avoids the wording difference.

## Deadline and build window

- Registration closes **21 July 2026 at 17:00 Pacific Time**.
- Submission closes **21 July 2026 at 17:00 Pacific Time (PDT)** — **22 July 2026 at 01:00 BST** in London.
- Eligible work must be:
  - newly created during the submission period, which began **13 July 2026 at 09:00 PDT**; or
  - a pre-existing project meaningfully extended with Codex and/or GPT-5.6 after that time.
- For a pre-existing project, clearly distinguish old work from new work and provide dated evidence such as Codex session logs and commit history. Only work added during the submission period is evaluated.
- RoadReady's current repository has a dated first commit on 18 July 2026, which is useful evidence, but it does not replace the required `/feedback` Session ID or explicit GPT-5.6 evidence.
- The [Official Rules](https://openai.devpost.com/rules) list judging as 22 July–5 August, while the official [Schedule](https://openai.devpost.com/details/dates) currently shows judging through **9 August at 17:00 PDT**. Keep the test deployment online through the later date.
- Winners are scheduled to be announced around **12 August 2026 at 14:00 PDT**.

## Eligibility and team rules

- Entrants must have reached the legal age of majority where they live and reside in an eligible OpenAI API-supported country or territory; the United Kingdom is included.
- A parent or guardian may enter for a student who is under 18 or under the local age of majority.
- Individuals, teams, and eligible organizations may enter.
- There is **no general team-size limit**, although the first-place event-pass benefit covers at most two team members.
- Every team member must independently meet the eligibility conditions. International teams are permitted when all members are eligible.
- A team or organization must appoint one eligible representative to submit on its behalf.
- A person may join multiple teams and may make multiple submissions, but every submission must be unique and substantially different.

Sources: [Official Rules — Eligibility, Entry and Multiple Submissions](https://openai.devpost.com/rules), [FAQ — General](https://openai.devpost.com/details/faqs).

## Mandatory submission contents

The official pages explicitly require the following. These are the rule-confirmed submission contents; complete any additional starred identity/profile fields shown by the live Devpost form as well.

- [ ] Join the hackathon with a Devpost account before the deadline.
- [ ] Submit a working project built meaningfully with **Codex and GPT-5.6**.
- [ ] Select exactly one track:
  - Apps for Your Life
  - Work and Productivity
  - Developer Tools
  - Education
- [ ] Provide an English text description explaining the project's features, functionality, and how it works.
- [ ] Provide the public YouTube URL for the compliant demo video.
- [ ] Provide the code repository URL.
- [ ] Provide the primary build thread's `/feedback` Codex Session ID.
- [ ] Provide a free, unrestricted testing path: working website, functioning demo, or test build.
- [ ] Include test credentials in the testing instructions if any part of the product is private.
- [ ] Identify the team representative and team members accurately.
- [ ] Ensure all submission materials are in English, or include a complete English translation.

Sources: [Overview — Requirements](https://openai.devpost.com/), [Official Rules — Submission Requirements](https://openai.devpost.com/rules), [FAQ — Submissions](https://openai.devpost.com/details/faqs), [official submissions-open update](https://openai.devpost.com/updates/45282-openai-build-week-submissions-are-open-plugin-launch).

## Demo video requirements

- [ ] Keep the final video safely below three minutes.
- [ ] Upload it to YouTube and set visibility to **Public**, not Unlisted or Private.
- [ ] Show the real, working product clearly.
- [ ] Include audible English narration or provide an English translation.
- [ ] Explain what RoadReady does.
- [ ] Explain specifically how Codex was used to build it, including workflow, key iterations, and decisions—not merely “we used Codex.”
- [ ] Explain specifically where GPT-5.6 was used and what it contributed.
- [ ] Optionally show the Codex interface briefly; it is not mandatory, but the FAQ calls it a strong judging signal.
- [ ] Remove all third-party music, footage, logos, and trademarks unless permission covers this submission.

AI-assisted narration is allowed. Judges are not required to watch past three minutes.

Sources: [Official Rules — Submission Requirements and IP](https://openai.devpost.com/rules), [FAQ — Demo Video](https://openai.devpost.com/details/faqs), [Resources — Pointers & Tips](https://openai.devpost.com/resources).

## Repository, README, licence, and testing

### Repository access

- A **public** repository must have relevant licensing.
- A **private** repository must be shared with both `testing@devpost.com` and `build-week-event@openai.com`.
- The project must install and run consistently as depicted in the video and description.
- Third-party SDKs, data, models, libraries, and media may be used only when authorized and in compliance with their terms and licences.
- The submission must be original work owned by the entrant and must not violate anyone else's intellectual-property, privacy, or publicity rights.

### README minimum

- [ ] Setup and installation instructions.
- [ ] Runtime requirements and supported platform/browser details.
- [ ] Sample data or fixtures if needed.
- [ ] Exact run and testing steps.
- [ ] Stable demo URL and any credentials/instructions required by judges.
- [ ] A specific account of how Codex accelerated the work.
- [ ] The important product, engineering, and design decisions made by Jennie.
- [ ] A truthful account of how GPT-5.6 and Codex contributed to the result.
- [ ] If applicable, a clear separation of pre-hackathon work and work added after 13 July at 09:00 PDT, supported by dated evidence.
- [ ] Third-party software, model, footage, and asset notices/licences.

Judges are allowed to evaluate from the text, images, and video without building the project, so the video and README must stand on their own. If they do test it, access must remain free and unrestricted until judging ends.

Sources: [Official Rules — Project, Submission, Testing and Intellectual Property Requirements](https://openai.devpost.com/rules), [FAQ — Submissions](https://openai.devpost.com/details/faqs).

## Codex and GPT-5.6 proof

Codex and GPT-5.6 are both mandatory and their use must be meaningful rather than incidental or decorative.

- [ ] In the main Devpost description, state what parts were built with Codex and GPT-5.6.
- [ ] In the video narration, explain the concrete workflow and contributions of both.
- [ ] In the README, identify where Codex accelerated work, where human decisions were made, and how GPT-5.6 contributed.
- [ ] Submit the `/feedback` Session ID from the thread containing the majority of core development. If work spans several threads, choose the most representative primary thread.
- [ ] Preserve dated commit history and, for an existing project, timestamped session evidence.
- [ ] Do not claim that RoadReady calls GPT-5.6 while the learner drives unless the implementation actually does so; development-time use is acceptable when accurately and specifically evidenced.

Sources: [FAQ — Tools and proof of usage](https://openai.devpost.com/details/faqs), [Official Rules — Submission Requirements](https://openai.devpost.com/rules).

## Judging

Stage one is pass/fail: the entry must fit the challenge and reasonably use the required tools. Passing entries are then scored on four **equally weighted** criteria:

1. **Technological Implementation** — depth and skill of Codex use; genuine effort and a working, non-trivial implementation.
2. **Design** — a coherent, complete, runnable product experience rather than only a technical proof of concept.
3. **Potential Impact** — a credible, specific real problem and audience, with a demonstrated solution that addresses it.
4. **Quality of the Idea** — creativity, novelty, and differentiation from existing concepts.

Source: [Overview — Judging Criteria](https://openai.devpost.com/), [Official Rules — Judges & Criteria](https://openai.devpost.com/rules).

## Tracks and prizes

Only one track may be selected per project. Each track has one first-place and one second-place winner:

| Track | First place | Second place |
| --- | --- | --- |
| Apps for Your Life | $15,000 | $10,000 |
| Work and Productivity | $15,000 | $10,000 |
| Developer Tools | $15,000 | $10,000 |
| Education | $15,000 | $10,000 |

Each first-place package also lists up to two DevDay/Exchange passes per team, OpenAI Developers promotion, a meeting with the Codex team, and one year of Pro. Each second-place package also lists OpenAI Developers promotion and one year of Pro. Each project can receive only one prize.

Source: [Overview — Prizes](https://openai.devpost.com/), [Official Rules — Prizes](https://openai.devpost.com/rules).

## Editing after submission

- A submitted entry can be edited **before** the submission deadline.
- No ordinary changes are allowed after 21 July 2026 at 17:00 PDT.
- After the deadline, Sponsor/Devpost may authorize only narrowly scoped, non-substantive changes to remove or replace potentially infringing material, personally identifiable information, or other inappropriate content.
- Updating the separate Devpost portfolio copy after the deadline does not update the locked hackathon submission.

Sources: [Official Rules — Submission Modifications](https://openai.devpost.com/rules), [FAQ — General and submission editing](https://openai.devpost.com/details/faqs).

## Recommended submission sequence for RoadReady

1. Confirm that the primary RoadReady development thread used GPT-5.6 meaningfully and obtain its `/feedback` Session ID.
2. Resolve the road-footage copyright issue before publishing a demo.
3. Add a truthful GPT-5.6/Codex build account and third-party notices to the README; add a suitable root licence.
4. Deploy a stable HTTPS version and verify desktop camera plus phone-controller testing from clean devices.
5. Add concise English narration to the 87.4-second video and upload the compliant result publicly to YouTube.
6. Select **Education**, complete every starred Devpost field, and submit the description, YouTube URL, repository URL, stable test URL/instructions, and `/feedback` Session ID.
7. Open the public submission from a logged-out browser and test every link.
8. Make any corrections before the deadline; after it passes, the entry is locked.

## Official sources

- [OpenAI Build Week overview, requirements, tracks, prizes, and judging](https://openai.devpost.com/)
- [Official Rules](https://openai.devpost.com/rules)
- [FAQ](https://openai.devpost.com/details/faqs)
- [Resources](https://openai.devpost.com/resources)
- [Official schedule](https://openai.devpost.com/details/dates)
- [Official submissions-open update](https://openai.devpost.com/updates/45282-openai-build-week-submissions-are-open-plugin-launch)
