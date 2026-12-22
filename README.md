# Lumi's Forest (Svetlyachok v2)

An English, continuous color-and-item learning prototype built with TypeScript, Vite and Phaser 3. Give Bear the requested apple, pear, mushroom, flower or geometric shape in the correct color. Each round has one correct color **and** item, plus distractors. There is no score, failure state or automatic finale. The adult chooses when to pause or exit. This repair is based on the published head of existing draft PR #2; it does not create another PR.

## Run

Node.js 20.19+ and npm are required.

```sh
npm ci
npm run build
npm test
npm run preview
```

Open the local URL printed by Vite (usually `http://localhost:4173`). Development server: `npm run dev`. The committed `dist/` is a static build with the exact user-supplied background, local model and WASM. For the browser check, first run `npx playwright install chromium`, then `npm run test:browser`.

## Play and adult controls

The Learning profile starts with touch/mouse, two targets and earlier help. Movement starts with experimental gaze and three targets; one-button control is available. Press Esc or hold ⚙ for three seconds to pause and open adult settings. There you can resume, exit, change input, choose 2/3 targets, set speed/volume/calm mode and set dwell from 3000 to 8000 ms. Settings alone are saved in `localStorage`; old shorter dwell settings are clamped to 3000 ms.

Touch selects immediately, subject to a 1200 ms cooldown. Mouse hover and gaze show readiness after 1000 ms, then a ring fills until the chosen dwell duration. Moving to another target, losing gaze, changing mode or starting a new round clears dwell progress. One-button control cycles targets; press Choose, Space or Enter. The first wrong choice gently shakes and highlights the answer; the second leaves only the answer. There is no error sound or penalty. Help repeats the visual instruction, highlights the answer, then advances after prolonged inactivity. Automatic steps are counted separately and never shown as independent success.

The adult pause panel shows memory-only session counts for rounds, independent choices, helped choices, automatic steps, wrong choices, hints and total selections. It also offers **Restart calibration** from any playing input. Exiting discards the session counts.

## Experimental gaze and privacy

Before camera permission, the preparation screen explains eye-level placement, face framing, soft light and eye movement without turning the head. It explains that video is processed on device, never recorded, saved or sent. No video preview is displayed. Camera access requires HTTPS or localhost. Permission denial, camera absence, local model/WASM failure and detector error show a local explanation and touch/one-button fallback.

Collection uses large left, center and right targets. Each point first highlights the target and allows 1.5 seconds to settle, then counts about 3 seconds of valid fresh measurements; a separate three-point check follows. The planned collection/check duration is about 25–40 seconds after preparation. Each step has a wall-time limit and at most two repeats. After any failure, including exhausted repeats, **Restart calibration** begins the whole process again without reloading; **Repeat this point** is available while repeats remain. **Skip for now**, **Use touch / mouse** and **Use one button** are available at every step, and the adult can restart calibration later from the pause panel. Recovery text reports only the observed problem and a concrete next step; it does not claim a hardware cause. Skip/fallback is never shown as success. Successful collection and validation show confirmation and an optional center-zone trial selection before play. Camera, face, measurement quality, zone and step are displayed locally. Face loss or stale/invalid data clears gaze selection and dwell; help timers continue during play, and the adult can switch input.

The preliminary calibration thresholds are at least 30 collection frames, standard deviation at most 0.055 normalized eye-width units, adjacent-center separation at least 0.12, and one monotonic zone order (normal or mirrored). The separate check requires at least 20 frames per point, standard deviation at most 0.055, mean within 0.07 of the candidate center and at least 85% zone agreement. These values come from deterministic fixtures; they are **not** physically validated accuracy guarantees. A successful check installs centers only after all three points pass.

The preliminary live filter rejects invalid eye geometry, inter-eye disagreement above 0.35, head displacement above 0.045 of image width/height per frame, and raw gaze jumps above 0.28 eye widths per frame. These are conservative fixture-based quality gates, not a medical or physical validation. In two-target rounds, the center gaze zone selects nothing; left and right map to their corresponding targets.

Prepared audio files are unavailable. The game uses `speechSynthesis` only for a browser-reported local English voice (`localService`). A large color-and-shape pictogram remains visible for every round when no safe local voice is available. No network speech, analytics, account, advertising, external model URL or external runtime request is used. MediaPipe tasks-vision 0.10.35 was selected because its browser check made no external requests; the earlier 1.5.0 bundle attempted logging and was removed. Only settings persist in `localStorage`; video and session counts do not.

## Scene and verification

The exact user-provided `background.jpeg` is drawn by Phaser behind Bear, Lumi and large outlined target cards. A shared aspect-preserving letterbox transform keeps all five foreground trees visible on desktop, tablet and narrow screens; the cards, input regions and Bear's destination use those same tree anchors. Cards are at least 22% of viewport width with three options or 27% with two, with at least 5% gaps. Original object drawings and pale selection rings distinguish playable apples and other items from fruit painted into the supplied image. After a correct or automatic selection, Lumi flies to the tree and Bear travels along the path for at least 350 ms, then a calm receiving light appears before the next round. Reduced-motion removes bobbing and keeps travel brief and steady. Stars and fireflies already present in the image do not animate.

`npm ci`, `npm run build` and `npm test` check the deterministic engine, item variety, input timing, anchor/travel geometry, calibration restart and gaze fixtures. `npm run test:browser` checks English silent play, several rounds, touch hit targets on desktop/tablet/narrow viewports, failed calibration → point repeat → full restart, skip → play → recalibrate, camera denied/unavailable/insecure and model failure paths, console errors and local-only requests. Before/during/after selection and failed-calibration screenshots captured from headless Chromium are in `docs/screenshots/`. They are browser evidence, not physical-camera accuracy evidence.

**Unverified with a real person/device:** gaze accuracy, 30 human attempts, camera-enabled FPS, actual laptop Chrome/Edge and tablet Chrome. The fake-camera/headless checks verify loading and UI behavior only. A later human check should record camera, browser, lighting, distance, calibration result, correct selections out of 30, and camera-on FPS; these numbers must not be inferred from synthetic tests.
