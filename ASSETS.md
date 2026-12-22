# Ассеты

| Ассет | Источник и версия | Лицензия | SHA-256 |
|---|---|---|---|
| Векторные рисунки леса, Луми, мишки, предметов и зверей; пиктограммы заданий | Созданы в исходном коде `src/main.ts` и `src/core/instruction.ts` для этой игры | Собственные простые формы, передаются с кодом | — |
| Face Landmarker model `face_landmarker.task` | Google MediaPipe, float16 release 1, `https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task` | Apache 2.0, MediaPipe model distribution | `64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff` |
| `vision_wasm_internal.js` | `@mediapipe/tasks-vision` 1.5.0 npm package | Apache 2.0; license copied to `public/wasm/LICENSE.txt` | `67b4ad679449712b3711f2979a580e05e6ccec74c89149094387ed8b4` |
| `vision_wasm_internal.wasm` | `@mediapipe/tasks-vision` 1.5.0 npm package | Apache 2.0; license copied to `public/wasm/LICENSE.txt` | `19a52123f13011bc106556d5c40f5deda922e01220ebb9acca9b2c7292bd0122` |
| Шрифт | Системный Arial / sans-serif, без загружаемых файлов | Лицензия устройства пользователя | — |
| Речь | Локальный голос браузера, только если `localService` | Лицензия устройства пользователя | — |

Все исполняемые ресурсы и модель находятся в репозитории и production сборке; CDN не используется. Модель и WASM были скачаны при разработке и во время игры не запрашиваются извне.
