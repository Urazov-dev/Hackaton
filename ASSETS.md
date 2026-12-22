# Assets and provenance

| Asset | Actual source / version | License or status | SHA-256 |
|---|---|---|---|
| `public/assets/background.jpeg` | User-provided Knowledge attachment `chat-f1d18c7c-ab0e-405c-8094-b751bf75f471`, factory `kms`; fetched in this checkout with `islo knowledge get ... --content`; JPEG, 698145 bytes, 1344×756 | User-provided. No author or reusable license asserted. | `ac08de21470ff4ade308528a3820955e9c78a50e30f9803cdd65fd52495a1c8e` |
| Bear, Lumi, foreground grass, targets and instruction pictograms | Original simple code-drawn shapes in `src/main.ts` and `src/core/instruction.ts` | Created for this prototype | — |
| Face Landmarker `face_landmarker.task` | Google MediaPipe float16 release 1, `https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task` | MediaPipe model distribution, Apache-2.0 | `64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff` |
| `vision_wasm_internal.js` | `@mediapipe/tasks-vision` 0.10.35 npm package | Apache-2.0 license text in `public/wasm/LICENSE.txt` | `e7fd9858e8e8f221d9b96eddc11f8e077f263e0b7bbd79d3cbe882b134274f8c` |
| `vision_wasm_internal.wasm` | `@mediapipe/tasks-vision` 0.10.35 npm package | Apache-2.0 license text in `public/wasm/LICENSE.txt` | `6a5c64584c2ab61c763b6e204afbdbc7ce1caf7f5216187322bca8df94f646bc` |
| Font | System Arial / sans-serif; no font download | Device-provided | — |
| Speech | Browser-local English `speechSynthesis` voice only when `localService` is true | Device-provided | — |

The background is in the actual Phaser scene and copied into `dist/assets/`. The model and WASM are also copied into `dist/`. Browser checks showed no external runtime requests with tasks-vision 0.10.35. The older 1.5.0 bundle attempted an outbound logging request and is no longer used.
