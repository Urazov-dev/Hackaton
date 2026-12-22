# Current PR #2 repair specification — Lumi's Forest

This repair updates the existing open draft PR #2 on `game/01a29e50-bbdb-76dd-8364-95a64468c207-v2`. Its published repair base is `34af77df0e3b46a68c8c9879a9c50be01441cc2e`. The earlier instruction to create a new branch or PR is superseded. Implementation commits locally on top of this base; independent verification and publishing happen later. No merge, deployment or submission is authorized.

- Calibration recovery must be possible without reloading after a failed point, exhausted repeats, camera/model error, skip/fallback, and from the adult panel during play. Full restart clears collection and validation samples, candidate and committed centers, smoothing, stale signal and dwell; it reacquires the local camera/model cleanly. Point repeat remains a separate action with at most two repeats per point. No failed result becomes successful.
- Show the observed failure in plain English and a specific action: face not detected → adjust framing and soft light; insufficient stable measurements → hold eyes on the highlighted target; overlapping or unordered zones → look at each highlighted target and repeat or restart; validation mismatch → repeat the check or restart; camera/model unavailable → check access or local files and restart. Never infer a hardware diagnosis. Mouse, touch and keyboard accessible Restart calibration, Repeat this point where applicable, Skip for now, Use touch / mouse and Use one button are available independently of gaze. A highlighted target and settling instruction precede valid-sample progress. Passing all three collection and validation points shows confirmation and a center-zone trial selection.
- The supplied background remains exact. Five tree coordinates in the 1344×756 source image anchor the scene, hit regions and hero destination through one aspect-preserving transform. Large target cards sit over or near these trees. Bear follows Lumi along the path to the selected tree; a receiving light and calm reaction appear before the next round. Travel is at least 300 ms, with reduced-motion behavior.
- The curriculum includes original recognizable apples, pears, mushrooms and flowers alongside geometric shapes. Objects have large outlined target regions separate from fruit baked into the background. Correct color-and-shape selection, continuous English learning, pictograms, local-only speech, no loss, 3000–8000 ms dwell, 2/3 targets, privacy and memory-only counts remain mandatory.
- Verify restart through failure and exhaustion, skip → play → recalibrate, anchor geometry and travel, repeated object rounds, before/during/after selection screenshots, failed calibration screenshots, local-only browser traffic, unit tests, build and clean exact head. Physical-camera accuracy, 30 human attempts, camera-on FPS and real-device behavior remain unverified until hardware testing.

# Previous v2 specification — Lumi's Forest

This section supersedes conflicting details in the historical v1 plan below. PR #1 is merged; v2 starts from main `97bbfb4dea309eabc523314696d84e09b3f450a8` on `game/01a29e50-bbdb-76dd-8364-95a64468c207-v2`. The product remains TypeScript, Vite and Phaser 3. Do not push from the implementation stage, merge, or deploy. A later publisher may open one new draft PR. The historical v1 spend of $7.49 is separate from the new $8 / 90 minute window; no spending is inferred here.

## Current learning loop

- Every child-facing word, task, instruction and setting is English. Give Bear the requested **color and shape**. The curriculum includes circle, square, triangle, star, oval and diamond with red, blue, yellow, green and purple. Shape, color and answer position must vary without an immediate repeat. Two-target rounds alternate whether the distractor differs by shape or color; three-target rounds include both. No free-tap arbitrary shape mode.
- Rounds continue until an adult exits. There is no final, failure, score or penalty screen. A first wrong choice gently shakes and highlights the answer; a second leaves only the answer. Help repeats the pictogram, then highlights, then advances without action. Automatic actions are counted separately and never labelled independent success.
- Adult controls can pause, resume, change source and settings, or exit to setup. Counts for rounds, independent, helped, automatic, wrong, hints and selections live in memory only. Settings alone are in `localStorage`.
- Pointer hover and gaze dwell default to 3000 ms and can be set to 3000–8000 ms. Readiness appears after 1000 ms; selection cooldown is at least 1200 ms. New target, task, lost signal and mode switch clear dwell progress. Touch may choose immediately, subject to cooldown. One button scans targets.
- The game uses only a `localService` English speechSynthesis voice if available. Otherwise every task remains understandable through a large original shape-and-color pictogram. No network voice.

## Camera and calibration

- Show English preparation before permission: eye-level camera, face in frame, soft light, look with eyes at a large target and keep the head still. Explain local-only processing. No camera preview is needed; any future preview must remain in memory after consent.
- Check secure context and getUserMedia before requesting camera. Load the bundled Face Landmarker model and WASM locally. Detect errors are visible with fallback. Show local camera, face, measurement quality, zone and calibration-step states. Never record, upload, or retain frames.
- Collect unique fresh good frames at large left, center and right targets. Each point uses 1.5 seconds to move gaze and about 3 seconds of valid measurements, with a separate three-point validation pass. Ignore missing face, stale/duplicate frames, invalid geometry, unstable values and strong head movement. Show valid-sample progress.
- Preliminary fixture-based checks require at least 30 collection frames, within-point standard deviation no more than 0.055 in normalized eye-width units, and adjacent center separation at least 0.12. Centers must be monotonic in either one normal or one mirrored direction. Validation requires at least 20 fresh frames per point, standard deviation no more than 0.055, mean within 0.07 of the candidate center, and at least 85% correctly classified. Install centers atomically only after all three checks pass. These thresholds are **not physically validated**.
- Calibration collection and validation are planned for about 25–40 seconds after preparation, deliberately replacing the v1 20-second cap. Each step has a wall-time limit and at most two repeats. Skip and fallback are always available; skipping is never shown as success. Signal loss clears raw state, smoothing and dwell. Hysteresis reduces zone chatter; no old signal may carry across loss.
- Physical camera accuracy, 30 human attempts, camera-enabled 30 FPS and real device behavior are unverified until a person tests them. Synthetic landmarks and headless fake-camera tests are integration checks only.

## Scene, privacy and delivery

- Use the exact user-supplied `public/assets/background.jpeg` obtained through Knowledge slug `chat-f1d18c7c-ab0e-405c-8094-b751bf75f471` (factory `kms`). It is a 1344×756, 698145-byte night forest. Keep aspect ratio with cover or letterbox; never stretch or crop interactive targets. Characters and interactive items sit above it. Embedded stars/fireflies stay static. Maintain calm backing/outlines and a visible dwell ring, with target widths at least 20% and gaps at least 5% on desktop, tablet and narrow viewports. Reduced-motion and calm settings remain.
- Bundle the image, model and WASM locally in `dist/`; no CDN, external runtime request, analytics, account or advertising. Keep video and session statistics out of storage. Record exact provenance and hashes in `ASSETS.md`.
- Required checks: `npm ci`, `npm run build`, `npm test`, browser checks for camera failure and fallback, English silent play, multiple rounds, responsive screenshots, console errors, local-only network, and independent verification of exact head and clean checkout. Preserve original source files and commits as repository history.

## Historical v1 plan (superseded where it conflicts)

# Светлячок — спецификация демо

## Статус и границы

Это план нового демо для `Urazov-dev/Hackaton`, а не игра catch-the-square. Текущий checkout содержит только README; существующего игрового стека нет. Для реализации обязателен TypeScript + Vite + Phaser 3. Статическая production-сборка `dist/` передаётся вместе с исходниками в draft PR. Сайт не публиковать, PR не сливать. Лимит текущей линии — $8 и 90 минут; не повышать и не оплачивать внешние услуги. Настоящий запрос на план запрещает запись в GitHub, поэтому PR относится к последующей реализации.

Цель: играбельное 3–5-минутное веб-демо для детей с задержкой развития, чтобы наблюдать, понимает ли ребёнок управление взглядом и справляется ли без взрослого после настройки. Не называть терапией или лечением и не обещать медицинский результат. Вне рамок: дополнительные уровни, аккаунты, сервер, мобильные приложения, магазин, редактор уровней, мультиплеер.

## Сюжет, управление и игровой цикл

В лесу погас свет. Светлячок Луми летит к выбранной ребёнком цели; медвежонок следует за ним и автоматически перепрыгивает препятствия. Точные прыжки от ребёнка не требуются. Один и тот же контент доступен в двух профилях, выбираемых взрослым на стартовом экране:

- **Движение:** основной ввод — взгляд, запасной — одна кнопка с автоматическим перебором целей. После первоначальной настройки прохождение возможно без рук.
- **Обучение:** основной ввод — касание или мышь; взгляд опционален. Начальные настройки: две цели, медленный темп и более ранние подсказки. Каждую настройку можно изменить отдельно.

Весь ввод проходит через `InputSource` (`gaze`, `pointer`, `switch`); логика задания получает намерение выбрать цель и не знает активный источник. В дальнейшем можно добавить аппаратный айтрекер без изменения логики уровней. Pointer включает мышь и касание. Удержание взгляда или курсора заполняет кольцо за 1000 мс по умолчанию, регулируется 500–3000 мс. При уходе прогресс плавно убывает. После срабатывания действует cooldown 800 мс. Касание активирует цель сразу. Одна кнопка последовательно подсвечивает цели, нажатие выбирает текущую; скорость перебора регулируется настройкой скорости.

Цикл: краткая картинка и озвучка задания → ребёнок выбирает одну из крупных целей → Луми летит, медвежонок следует → спокойная анимация результата → следующее задание. Нет счёта и оценки. Падение медвежонка заканчивается тем, что облако мягко возвращает его на дорожку. Финал — освещённый лес и машущие звери; это спокойное завершение, а не проигрыш. Из финала взрослый может перезапустить с начальной настройки; данные сессии при этом обнуляются.

## Контент и помощь

1. **Причина и следствие:** пять фонарей появляются по одному. Выбор зажигает фонарь и будит зверя.
2. **Цвета:** пять заданий вида «дай мишке красное яблоко». Используются красный, синий и жёлтый цвета; каждому цвету соответствует собственная форма предмета, чтобы выбор не опирался только на цвет. Сначала два варианта, с третьего задания — три, если настройка числа целей разрешает три. При настройке «две цели» остаются две во всех заданиях, включая профиль «Обучение».

Задания хранятся в JSON, русский текст — в локализации. Каждое задание представлено голосом и картинкой; читать ребёнку не требуется. Если доступных подготовленных аудиофайлов нет, допустим `speechSynthesis` только при уверенности, что русский голос обслуживается локально (`localService`). Если безопасный локальный голос недоступен, вместо речи используется понятная пиктограмма. Сетевую озвучку не использовать. Отсутствие голоса, выбранный путь и приватностное ограничение описать в README.

Первый неверный выбор: предмет мягко качается, правильный подсвечивается. Второй неверный: остаётся только правильный предмет. Ошибки не наказываются и не сопровождаются звуком ошибки. При бездействии: через 10 с повторить голосом задание, если есть локальная озвучка; в любом случае повторить визуальную инструкцию. Через 20 с подсветить правильный вариант. Через 40 с Луми выполняет шаг, и игра продолжается. В профиле «Обучение» подсказки наступают раньше; конкретные меньшие интервалы задаются конфигурацией и покрываются тестами. Время подсказок считается от начала текущего задания/последнего осмысленного выбора, чтобы бесконечные неверные выборы не блокировали автопроход: после второго неверного остаётся верный, а крайний срок автоматического шага сохраняется.

**Неизменяемый принцип:** проиграть нельзя. Нет жизней, игрового таймера на экране, врагов, экрана поражения или звука ошибки. После стартовой настройки из любого состояния прохождения игра без действий доходит до финала. Потеря лица не останавливает таймеры помощи и автопрохода.

## Камера и взгляд

Реальный поток: разрешение камеры → локальный `MediaPipe Face Landmarker` → landmarks → сглаженный выбор одной из трёх зон (левая, центральная, правая) → `InputSource`. Не обещать пиксельную точность. Модель и WASM лежат в сборке; во время игры нет CDN или запросов к чужим доменам. Скачать при разработке из законного источника и записать точный URL, версию, лицензию и хеш в ASSETS.md. Мышь может быть отдельным симулятором для автоматических тестов, но не заменой camera/landmark pipeline.

До начала камеры взрослому показывается короткое объяснение: видео обрабатывается на устройстве, не записывается и не передаётся; затем запрашивается разрешение. Калибровка занимает не больше 20 секунд: Луми последовательно появляется слева, в центре и справа, ребёнок смотрит на него. Доступны повтор и пропуск. При отказе, отсутствии камеры или неудачной калибровке игра полностью проходится касанием/мышью либо одной кнопкой без тупика.

Если лицо не видно более 2 секунд, взгляд перестаёт выбирать цели, появляется мягкая пауза в действии персонажей и предложение взрослому сменить ввод. Пауза не блокирует подсказки и автоматическое продвижение. Если лицо возвращается, выбор взглядом продолжается; взрослый может выбрать другой источник. Это разрешает конфликт между мягкой паузой и обязательным автопроходом. Взгляд пометить «экспериментально», если он нестабилен; остальные части демо сдавать независимо от физической камеры.

## Доступность, настройки, приватность

Цели имеют ширину не менее 20% экрана, зазор между соседними целями — не менее 5% ширины. Нет вспышек и мигания; переходы для ребёнка длятся не менее 300 мс. Спокойный режим отключает параллакс и частицы, приглушает цвета и звук. Он включается автоматически при `prefers-reduced-motion`, затем взрослый может явно менять настройку. Графика — собственные простые векторные 2D формы либо CC0; никаких чужих персонажей.

Панель взрослого открывается удержанием угла 3 секунды либо Esc. Настройки: dwell 500–3000 мс, число целей 2/3, скорость, громкость, источник ввода и спокойный режим. Каждая реально влияет на прохождение, а не только на интерфейс. Выбор профиля задаёт начальные значения, индивидуальные изменения имеют приоритет.

Видео не записывается, не сохраняется и не покидает устройство. Нет аналитики, аккаунтов, рекламы и запросов к чужим доменам во время игры. Настройки хранятся в `localStorage`. Статистика сессии (время, подсказки, выборы) живёт только в памяти и показывается взрослому в конце. Отдельно считать самостоятельные верные выборы, неверные выборы, подсказки и автоматические шаги; автоматический финал нельзя выдавать за самостоятельный успех.

## Архитектура и артефакты

Логика уровней, неверных выборов, подсказок, dwell, cooldown, настроек и статистики отделена от рендера Phaser. Время инъецируется для детерминированных тестов. Сцены отвечают за мягкую анимацию и визуальное представление; JSON хранит задания; локализация — строки. `InputSource` выдаёт нормализованные события выбора/состояния. Статическая сборка не требует бэкенда.

Передача реализации: исходники, `dist/` в ветке draft PR, `README.md` (запуск, настройки, ограничения, известные проблемы, проверенное и непроверенное), `ASSETS.md` (источник и лицензия всех ассетов, модели, WASM и шрифтов), `DECISIONS.md` и этот `docs/BRIEF.md`. Команды сборки: `npm ci`, `npm run build`, `npm test`; локальный просмотр production-сборки — `npm run preview`. Не публиковать сайт и не сливать PR.

## Этапы реализации

После **каждого** этапа: выполнить тесты, сборку и локальный коммит.

1. Каркас Vite/TypeScript/Phaser, `InputSource`, мышь/касание/одна кнопка.
2. Полный уровень 1, подсказки и автопрохождение.
3. Уровень 2, профили и работающая панель взрослого.
4. Камера/взгляд, калибровка, зоны и fallback.
5. Звук, графика, спокойный режим и финал.
6. Проверки, исправления, README и остальные документы, production-сборка, draft PR.

## Критерии приёмки и честность проверки

- `npm ci && npm run build && npm test` проходят без ошибок. Unit-тесты проверяют логику заданий, подсказок, неверных ответов, dwell 500/1000/3000 мс, плавный спад, cooldown 800 мс, приоритет настроек и паузу/автопроход. Тесты проверяют наблюдаемое поведение, а не копируют реализацию.
- Автотест проходит до спокойного финала с каждым вводом: pointer, switch и имитация gaze. Автотест без действий и тест с постоянно неверными ответами тоже доходят до финала. Отказ камеры и потеря лица не мешают полному прохождению.
- Browser network при локальной игре не показывает запросов к чужим доменам. Проверить также отсутствие хранения видео и статистики сессии.
- Проверить фактически доступные актуальные Chrome/Edge на ноутбуке и Chrome на планшете; перечислить в README и PR реальные браузеры, эмуляцию и непроверенные устройства раздельно.
- Цель производительности: не менее 30 FPS на обычном ноутбуке с включённой камерой. Если реального устройства/камеры нет, пометить как **непроверено**; fake-camera и headless не считать измерением.
- Ручная проверка взгляда: зафиксировать условия и число верных из 30 попыток. Если нет человека/камеры, написать «не проводилась» и приложить инструкцию, без выдуманного результата.
- В README и PR отдельно дать автоматическую функциональную проверку и обязательную последующую проверку реальным человеком. Физическая камера не является блокером сдачи работающего демо; взгляд разрешён как экспериментальный с описанием ограничений.

## Простые решения, передаваемые реализации

- Профиль «Обучение» по умолчанию сохраняет две цели на всём уровне цветов; взрослый может включить три. Это зафиксировать в `DECISIONS.md`.
- При потере лица персонажи мягко замирают и взрослый видит предложение сменить ввод, но таймеры подсказок и автопрохода продолжаются, поэтому финал достижим без действий. Это зафиксировать в `DECISIONS.md`.
- Перезапуск доступен взрослому из спокойного финала; статистика нового прохождения начинается заново и не сохраняется.
