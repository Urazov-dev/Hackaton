import {describe, expect, it} from 'vitest';
import {GameEngine} from '../src/core/engine';
import {targetFeedback} from '../src/core/feedback';
import {defaults} from '../src/core/settings';
import {GazeTracker, gazeZone, normalizedHorizontalGaze} from '../src/gaze';

describe('wrong-choice feedback', () => {
  it('shakes the wrong target briefly and highlights the correct one after the first mistake', () => {
    const game = new GameEngine(defaults('learning'), 0);
    const correct = game.task.answer;
    const wrong = game.visibleChoices.find(choice => choice !== correct)!;
    expect(targetFeedback(game, correct, 1000).highlight).toBe(false);
    game.select(wrong, 1000);
    expect(targetFeedback(game, correct, 1100).highlight).toBe(true);
    expect(Math.abs(targetFeedback(game, wrong, 1100).shakeX)).toBeGreaterThan(1);
    expect(targetFeedback(game, wrong, 1900).shakeX).toBe(0);
  });
  it('keeps the timed first hint visual only until the later highlight threshold', () => {
    const game = new GameEngine(defaults('learning'), 0);
    game.tick(6000);
    expect(targetFeedback(game, game.task.answer, 6000).highlight).toBe(false);
    game.tick(12000);
    expect(targetFeedback(game, game.task.answer, 12000).highlight).toBe(true);
  });
});

describe('gaze without calibration', () => {
  const points = (ratio: number) => {
    const p = Array.from({length: 478}, () => ({x: 0}));
    p[33] = {x: 0.10}; p[133] = {x: 0.30}; p[468] = {x: 0.10 + ratio * 0.20};
    p[362] = {x: 0.70}; p[263] = {x: 0.90}; p[473] = {x: 0.70 + ratio * 0.20};
    return p;
  };
  it.each([[0.30, 0], [0.50, 1], [0.70, 2]])('maps iris ratio %s to zone %s using skipped-calibration defaults', (ratio, zone) => {
    const value = normalizedHorizontalGaze(points(ratio));
    expect(value).toBeCloseTo(ratio, 5);
    expect(gazeZone(value!)).toBe(zone);
    const tracker = new GazeTracker();
    Object.assign(tracker, {
      video: {readyState: 2, currentTime: 1},
      landmarker: {detectForVideo: () => ({faceLandmarks: [points(ratio)]})},
    });
    expect(tracker.update(100)).toEqual({zone, faceVisible: true});
  });
  it('does not select a zone for incomplete landmarks', () => {
    expect(normalizedHorizontalGaze(points(0.5).slice(0, 468))).toBeNull();
  });
});
