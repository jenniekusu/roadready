# RoadReady Junction Lab

The local experiment uses a 24-second excerpt of one Sidcup junction. The original
two-minute drive at /?variant=A remains separate.

The launcher opens [Studio](http://127.0.0.1:3107/junction?studio=1).
It selects Astra by default but sends no frames until Start drive. Uncheck it to
rehearse locally. Only the classic lab offers phone pairing. Studio uses local
head and hand detection, keyboard controls and labelled replay buttons instead.
Use F to freeze the car or R to play, pause and resume at half speed. The Skydive
button is a guide; voice control is separate and depends on desktop access.

## Run locally

Use Node.js 22.18+ and run `npm ci` in the repository root. The media endpoint
only serves loopback hosts in development. Create `.local/` and supply the
following files **only if you have permission to use the matching footage**:

- `.local/sidcup.mp4` is the 800×450 road crop without learner camera or audio.
- `.local/sidcup.jpg` is its poster frame.

The detector and the reference timings are specific to this 24-second shot
(white car crossing right to left at 12.5–14.0s). An arbitrary clip will not
give a meaningful score. Without the clip, try the [original route](../README.md#run-locally)
or run the offline tests below. The video, poster and secrets stay out of Git.

For fingertip and fist tracking, download the [MediaPipe Hand Landmarker v1 model](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task)
to `public/models/hand_landmarker.task`. The file used for the demo has SHA-256
`fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`.
Without it the camera uses the less precise wrist fallback.

Start the local server:

```sh
npm run dev -- --hostname 127.0.0.1 --port 3107
```

Open [Studio](http://127.0.0.1:3107/junction?studio=1) for the camera demo
or [classic Junction Lab](http://127.0.0.1:3107/junction) for phone pairing.
On macOS, `./"Open RoadReady.command"` is an alternative after the initial
install. It uses an offline npm cache and a temporary runtime directory.

The camera controls work on localhost without a phone or keyboard.
Space (brake), Q/E (indicators) and left/right arrows (steering) are optional backups.
The webcam processes motion on-device. It cannot establish where the driver looked.
The recorded car follows the same path regardless of input.

**Camera.** Select Enable camera. Centre your face, shoulders and wrists. Look
forward for a second. Confirm that the mirrored preview labels your own left
and right correctly. The preview marks detected actions without scoring them.

- Look: turn your head twice each way at the junction.
- Steer: hold two fists apart at chest level. The wheel stays fixed in the preview;
  L and R follow the detected hands, not the rim. You need not line them up.
  Lower the left hand and raise the right to turn left, or reverse to turn right.
  Level both hands to centre. The angle follows the line between your fists.
- Signal: extend your index finger and hold its dot on the same-side arrow for
  about 0.1 seconds. Retract, then touch again to cancel or touch the other
  side to switch. An open palm beside one shoulder
  also works. A latched indicator can stay on while steering or braking.
  Starting the drive clears preview signals.
- Brake: bring both closed fists together, side by side at chest level. Keep
  them level and visible (no overlap). Hold until **Brake held** lights up;
  spread them apart to release. This works in READY and during playback.
  In wrist-only mode keep the two wrist markers close. An existing indicator
  stays on, and you can keep checking both ways while holding the brake.

Play the entire drive without answering any questions.
The camera stops automatically when the clip ends, before the local review.
All of these are practice gestures, not a measurement of actual driving.
The local [MediaPipe Hand Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker?tab=Web)
uses the [float16 v1 model](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task).
If unavailable the camera continues in wrist-only mode; use the wrist markers
instead of pointing or showing a palm.

**Optional Astra.** For local practice, uncheck **Analyse with GPT-6.3 Astra**
in Studio. To use it, you need ffmpeg on the PATH and a billed project with
model access. Set `OPENAI_API_KEY` in the ignored `.env.local` at the project
root before starting the server. Never place the key in client code.
The local server samples 3 frames on approach and 6 when the crossing clears,
from the previous 1.9 seconds of this clip. It requests a road observation
using GPT-6.3 Astra. These are event-based requests, not continuous
video streaming. Only road frames and timestamps are sent. No webcam frames,
biometrics or motion logs are sent. Each run can incur API costs. On error it
stops making requests for that run. Crossing observations are displayed only
when consistent with this clip. Motion feedback always runs locally.

**Optional Skydive.** Operate the named buttons from the Mac desktop app if
available. This is external voice control, not an embedded SDK. Skydive can
see the screen including a visible preview. No RoadReady microphone is needed.

## What the demonstration measures

The player samples visible frames at roughly 8 Hz. A bright object must pass
through three regions in order and clear the near lane. Regions and timing windows
are specific to this shot. The detector produces a time interval based on the
video clock. The local detector does not depend on an API or a fixed trigger time.
In Studio only, if sampling drops the event, the 24s clip can use its annotated
12.5–14.0s reference after 14.65s. This is labelled Clip reference, never live
detection. The approach observation expires before the crossing; each model
result shows its sampled interval, number of frames and actual response time.

The end-of-drive score is out of 100. Completing the junction requires both:

- **50 points:** signal left during the drive before the white car appears.
  Camera, keyboard, on-screen and phone indicators all count.
- **50 points:** at least two recorded head turns to each side, in any order,
  from four seconds before the car appears until two seconds after it passes.
  Each turn must start within that window and last at least 150 ms inside it
  after stabilisation. A repeated check on the same side requires a detected
  return to centre or a sustained check the other way. Pauses or lost tracking
  alone do not count as another check. No camera means no head-check points.

The review keeps first-turn timings, brake overlap, the crossing timeline and
the Studio gesture summary. Braking and steering do not affect the 100 points.
The separate camera left-turn check looks for at least 6° left for 150 ms at
17.5–22.5s. A pause, missing grip or sample gap over 250 ms breaks the hold.
Without a qualifying turn, incomplete observation remains unassessed.
These are practice rules for one clip, not an official driving test.

## Regression checks

Run all suites without media, API keys, a camera or a network connection:

```sh
node --experimental-strip-types --test tests/*.mjs
```

For additional checks with ffmpeg and the authorised clip:

```sh
node --experimental-strip-types tests/cross-traffic.mjs .local/sidcup.mp4
node --experimental-strip-types tests/junction-interactions.mjs --clip
```

The interaction tests use simulated responses, not billable requests.
For a browser
check, try one run with Space held across the event and another with no input.
Both should reach the review without a pause or prompt and replay the same
crossing with different brake overlaps. Check a left turn on approach and a
right turn after the car passes, then try a single side and interrupted tracking.
