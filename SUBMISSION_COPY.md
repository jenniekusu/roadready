# RoadReady — Submission Copy

## Submission fields

**Suggested team name:** RoadReady Labs

**Project name:** RoadReady

**Category:** AI / Consumer / Education

**Project description (1–2 lines):**  
RoadReady turns a phone into a motion steering wheel and a laptop camera into an observation checker for realistic UK driving-test practice. It scores steering, signalling, braking and mirror checks against a real road sequence, while webcam analysis stays local in the browser.

## 90-second screen-recorded demo

Record one genuine run first, then remove only waiting time. Use live product footage throughout—no slides, mock screens or fabricated results.

| Time | Live product shot | Voice-over |
| --- | --- | --- |
| 0:00–0:07 | Open RoadReady on the desktop. Show the real road view, camera panel and QR code. | “Learning driving-test routines is hard without a car or an instructor. RoadReady makes them practiceable anywhere.” |
| 0:07–0:16 | Click **Enable camera** and show the live vision status. | “The laptop camera checks observation movements locally—nothing is recorded or uploaded.” |
| 0:16–0:27 | Scan the QR code and show the real phone controller connecting. A side-by-side phone capture is fine. | “A paired phone becomes an automatic-car controller, with no app installation.” |
| 0:27–0:39 | Enable motion steering, hold the phone landscape and turn it left and right. Keep the desktop steering response visible. | “Turn the phone like a wheel and the desktop responds in real time.” |
| 0:39–0:50 | Swipe down for the left indicator, swipe up for the right indicator, then hold both brake grips. Show each desktop state changing. | “Thumb gestures control the indicators, and holding both grips applies the brake.” |
| 0:50–1:07 | Start the real road sequence. Perform a genuine head check, signal, steer and brake while the corresponding road moment is visible. | “RoadReady evaluates observation, signalling and control against what happens during the route—not against a list of answers on screen.” |
| 1:07–1:20 | Use a labelled jump cut to a later point from the same recorded run. Show the live event history or accumulated assessment. | “Each action is captured as evidence, so learners can see which driving routines they performed and which they missed.” |
| 1:20–1:28 | Hold on the working desktop and connected phone. | “RoadReady: realistic driving-test practice, from the devices you already own.” |

**Recording notes:**

- Aim for 88 seconds to leave upload headroom.
- Keep the phone and desktop responses visible at the same time where possible.
- Record a full real run before editing; only cut dead time and clearly mark a time jump.
- Do not use **Demo assist** in the primary recording. It is only a venue fallback.
- Blur QR/session details only if the published deployment remains active after the event.

## Two-minute live demo script

**Before going on stage:** Open RoadReady over HTTPS, enable the camera, pair the phone, hold it landscape and keep a completed real run available in a second tab as a fallback.

**0:00–0:15 — Problem and promise**  
“Learner drivers can memorise the rules, but they rarely get safe, repeatable practice coordinating observation, signalling and car control. RoadReady turns a laptop and phone into a personal mock driving-test station.”

**0:15–0:35 — Start the working product**  
Show the desktop, live camera status and connected phone. Start the route.  
“The learner follows a real UK road sequence. There is no instruction overlay giving away the answer—the product watches what they actually do.”

**0:35–1:05 — Demonstrate the phone controller**  
Turn the phone left and right, swipe an indicator gesture, then hold both brake grips.  
“The phone behaves like an automatic-car gamepad. Motion controls steering; the left thumb operates the indicator stalk; both grips apply the brake. The response is relayed to the examiner screen in real time.”

**1:05–1:30 — Demonstrate observation checking**  
Perform a clear left and right head check while the camera panel is visible.  
“Browser-based vision recognises observation movements locally. Webcam frames are never recorded or sent to a server.”

**1:30–1:50 — Show assessment evidence**  
Show the live event history, then briefly switch to the completed genuine run if the current route has not finished.  
“RoadReady combines observation, signalling, steering and braking into evidence for each road event, helping learners identify routines they miss under pressure.”

**1:50–2:00 — Close**  
“This prototype proves that realistic driving-test rehearsal can start before the learner gets into a car. RoadReady makes practice safer, cheaper and repeatable.”

## One-minute Q&A

### Why is this useful?

“Driving-test success depends on coordinated habits, not just knowing the Highway Code. RoadReady gives learners repeatable practice between lessons using devices they already own. It is not a replacement for an instructor; it makes paid in-car time more productive.”

### How did you use Codex?

“Codex was our engineering partner from concept to working prototype. We used it to turn the product brief into the Next.js architecture, build the desktop and phone flows, implement local vision and real-time controller syncing, debug mobile motion-sensor direction, refine the route scoring, and run regression, lint and production-build checks.”

### What is the AI component?

“The current AI component is local browser vision for estimating learner observation movements from the webcam. The road-event scoring then combines those signals with steering, indicator and brake inputs. We deliberately do not claim that this version visually understands every road situation.”

### What about privacy?

“Webcam frames are processed locally in the browser and are not recorded or uploaded. Phone control state is held only in an in-memory session and is not persisted.”

### What are the current limitations?

“This is a hackathon training prototype, not an official driving assessment. Version one is calibrated to one time-coded road sequence; it does not yet infer arbitrary hazards directly from video. Motion steering also needs HTTPS, browser sensor permission and a compatible phone.”

### Where does the road footage come from?

"The submitted version uses two UK front-facing stock clips from Pexels. Their licence allows commercial use and modification; we combined, muted and re-encoded them into one assessment route and credit both creators. A production version would use original route footage captured specifically for validated training scenarios."

**Prototype footage sources:** [London car POV by George Morina](https://www.pexels.com/video/point-of-view-of-car-driving-in-city-9882210/) and [Northern Ireland windshield POV by K](https://www.pexels.com/video/a-view-of-the-busy-road-from-the-windshield-of-a-car-3998668/), used under the [Pexels licence](https://www.pexels.com/license/).

## Devpost project story

### Inspiration

Learner drivers often know the rules but still struggle to coordinate observation, signalling and vehicle control at the right moment. Simulator hardware is expensive and ordinary driving videos are passive. We wanted to make realistic rehearsal possible with devices a learner already owns.

### What it does

RoadReady turns a laptop and phone into a lightweight mock driving-test station. The learner follows a real front-facing UK road sequence, holds the phone like a steering wheel, swipes for indicators, grips to brake and performs natural head checks. The product assesses those actions silently against hidden route events, then returns a score and fault summary without giving away the expected answer during the drive.

### How we built it

The product uses Next.js, React and TypeScript. A same-origin controller API relays phone orientation and gesture state to the desktop. MediaPipe Face Landmarker and Pose Landmarker analyse observation movements locally in the browser, so webcam frames are not recorded or uploaded. A route-aware state machine combines observation, steering, indicator and brake evidence into the final report.

RoadReady was built inside OpenAI Codex with GPT-5.6 as the primary coding model. GPT-5.6 helped reason across the desktop, mobile-controller, camera and scoring paths; Codex inspected and edited the repository, exercised the live UI in a browser, diagnosed device-orientation bugs and ran regression, lint and production-build checks. Key human-directed decisions included narrowing the MVP to one continuous route, removing answer-like prompts and designing physical phone gestures for an automatic-car experience.

### Challenges we ran into

Mobile motion permissions require HTTPS and differ across browsers. Phone orientation also crosses the 0°/360° boundary, which initially reversed left and right steering. Camera startup needed clear failure handling and a GPU-to-CPU fallback. Finally, the assessment had to stay aligned to a fixed road timeline without showing instructions that would teach the answer.

### Accomplishments that we're proud of

We produced a coherent end-to-end loop using only a laptop and phone: local observation detection, motion steering, gesture indicators, braking, hidden assessment windows and an automatic final report. The phone-direction regression is covered by a focused test, and the project passes lint and a production build.

### What we learned

For a training product, restraint matters. One well-understood route with honest limitations is more useful than many loosely matched scenarios. Silent assessment also creates a more authentic exercise than on-screen commands, while local vision offers a practical privacy boundary for webcam-based feedback.

### What's next for RoadReady

The next version would use original or explicitly licensed road footage, durable multi-user sessions and stable hosting. Longer term, we would replace authored timing windows with validated road-event understanding, add instructor-authored route packs and test the feedback model with learner drivers and approved instructors.
