# Решения для демо «Светлячок»

## PR #2 repair decisions (current; supersede conflicting text below)

1. Repair base is published PR #2 head `34af77df0e3b46a68c8c9879a9c50be01441cc2e`. The existing v2 branch and draft PR are retained. The old local v2 commit is preserved on a backup branch; the published tree matched it. Implementation commits locally for later fast-forward publication, with no push, merge or deploy in this stage.
2. Full calibration restart always returns to preparation, stops the prior stream/detector, clears every candidate/committed center, sample, validation check, filter, old frame and dwell, and reacquires camera/model after a fresh user action. Per-point repeat stays bounded at two; exhausted repeats still show full restart and fallback. The camera promise is guarded by a generation token, so a late permission/model result cannot revive an abandoned session.
3. Recovery text describes only the observed state (face missing, insufficient stable samples, overlapping/out-of-order zones, validation mismatch or camera/model unavailable) and tells the adult a concrete next step. No threshold is loosened. Collection and validation completion precede a visible center-zone trial. All recovery buttons work by pointer, touch and keyboard without gaze.
4. The five source-image trees at x=175, 460, 710, 940 and 1170 anchor target cards and hero destinations through the same letterbox transform. Two choices use trees 2 and 4; three choices use trees 1, 3 and 5. This keeps left/center/right gaze mapping ordered, widths at least 22% and gaps at least 5%. Bear travels on the path after a correct/automatic choice while Lumi flies to the tree item; receiving light follows before the next round. Calm/reduced-motion uses a shorter 350 ms travel with no pulse.
5. Ten-item shuffled curriculum includes apple, pear, mushroom and flower drawings as well as circle, square, triangle, star, oval and diamond. The deck visits every item in ten rounds and avoids an immediate shape repeat; colors and answer slots vary. Outlined cards distinguish playable objects from baked-in background fruit. The exact supplied JPEG, local model/WASM, no network speech, privacy, no loss and 3–8 s dwell remain unchanged.
6. Historical timeline spend $7.49 and the manager's repair window starting at $0.60/$8 are separate accounting facts; actual new spend is not inferred from code or tests.

1. Профиль «Обучение» задаёт две цели по умолчанию на всём уровне цветов. Обычное увеличение до трёх целей с третьего задания действует только при настройке «три цели». Явный выбор взрослого и настройка профиля имеют приоритет.
2. При потере лица более 2 секунд выбор взглядом и анимация персонажей мягко приостанавливаются; подсказки и автоматическое продвижение продолжаются. Взрослый видит предложение сменить ввод, а игра всё равно доходит до финала без действий.
3. Финал — спокойное завершение без оценки. Перезапуск через действие взрослого возвращает к настройке и создаёт новую статистику только в памяти.

## Current v2 decisions (supersede conflicting v1 decisions above)

1. PR #1 is merged. This update uses `game/01a29e50-bbdb-76dd-8364-95a64468c207-v2` from main `97bbfb4dea309eabc523314696d84e09b3f450a8`. No push, merge or deploy in implementation.
2. English educational shape-and-color rounds continue until adult exit. There is no tenth-round finale. The generator avoids immediate shape, color and answer-slot repeats; distractors test both attributes across rounds.
3. Dwell is 3000–8000 ms with a 1000 ms readiness cue and at least 1200 ms cooldown. Old settings are clamped to the new range. Round, target, mode and signal changes clear progress.
4. Gaze requires explicit preparation, secure camera access, unique fresh measurements, collection-quality checks and a separate three-zone check. Either monotonic direction is accepted as one mirroring convention; candidate centers are committed only after all validation passes. Skip means fallback, never successful gaze calibration. Thresholds are preliminary fixture choices, not human accuracy evidence.
5. The exact user-provided Knowledge attachment `chat-f1d18c7c-ab0e-405c-8094-b751bf75f471` is the Phaser scene background. It is covered without distortion; target geometry remains tied to the viewport. Asset origin and hash are in `ASSETS.md`; no invented license is assigned.
6. MediaPipe tasks-vision 1.5.0 attempted an outbound logging request during a browser check. Version 0.10.35 plus matching bundled local WASM passed the local-only browser request check. Privacy remains mandatory.
7. Automatic help counts as automatic, never independent or helped. Adult pause stops task timers; adult exit discards memory-only counts. No score or failure state is displayed.
8. The previous $7.49 timeline spend is historical. The new manager window is $8 / 90 minutes; no guard was reset by implementation code.
