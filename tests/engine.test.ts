import {describe, expect, it} from 'vitest';
import {GameEngine} from '../src/core/engine';
import {defaults, normalizeSettings} from '../src/core/settings';
import {DwellInput, SwitchInput} from '../src/core/input';

function runIdle(profile: 'learning'|'movement'): GameEngine {
  const game = new GameEngine(defaults(profile), 0);
  for (let t=0;t<500000 && game.phase!=='finished';t+=500) game.tick(t);
  return game;
}
describe('task progress and help', () => {
  it('completes both levels without input and records automatic progress', () => {
    for (const profile of ['learning','movement'] as const) {
      const game=runIdle(profile);
      expect(game.phase).toBe('finished'); expect(game.stats.automatic).toBe(10);
      expect(game.stats.independentCorrect).toBe(0); expect(game.stats.endedAt).not.toBeNull();
    }
  });
  it('keeps the automatic deadline after wrong choices and removes distractors', () => {
    const game=new GameEngine(defaults('learning'),0);
    const wrong=game.visibleChoices.find(c=>c!==game.task.answer)!;
    game.select(wrong,1000); expect(game.hintStage).toBe(1);
    game.select(wrong,2000); expect(game.visibleChoices).toEqual([game.task.answer]);
    game.tick(24999); expect(game.phase).toBe('playing');
    game.tick(25000); expect(game.phase).toBe('transition'); expect(game.stats.automatic).toBe(1);
    for(let t=26000;t<400000 && game.phase!=='finished';t+=1000) game.tick(t);
    expect(game.phase).toBe('finished');
  });
  it('uses earlier help in learning mode and does not count a helped choice as independent', () => {
    const game=new GameEngine(defaults('learning'),0);
    game.tick(6000); expect(game.hintStage).toBe(1);
    game.tick(12000); expect(game.hintStage).toBe(2);
    game.select(game.task.answer,12500);
    expect(game.stats.independentCorrect).toBe(0);
    expect(game.stats.hints).toBe(2);
  });
  it('uses all ten tasks and both target count settings', () => {
    const game=new GameEngine(defaults('learning'),0);
    for(let i=0;i<10;i++) {
      expect(game.visibleChoices).toHaveLength(2);
      game.select(game.task.answer,i*2000);
      game.tick(i*2000+1500);
    }
    expect(game.phase).toBe('finished'); expect(game.stats.independentCorrect).toBe(10);
    const three=new GameEngine(defaults('movement'),0); expect(three.visibleChoices).toHaveLength(3);
  });
});
describe('input and settings', () => {
  it.each(['pointer','gaze','switch'] as const)('reaches the finale through %s input', kind => {
    const game=new GameEngine(defaults('movement'),0);
    const dwell=new DwellInput(kind === 'switch' ? 'pointer' : kind,500);
    const oneButton=new SwitchInput(1000);
    let t=0;
    while(game.phase!=='finished' && t<100000) {
      game.tick(t);
      if(game.phase==='playing') {
        const choice=game.task.answer;
        if(kind==='switch') { oneButton.hover(null,t); game.select(oneButton.activate(choice,t),t); }
        else if(kind==='pointer') { const selected=dwell.activate(choice,t); if(selected) game.select(selected,t); }
        else { const selected=dwell.hover(choice,t); if(selected) game.select(selected,t); }
      }
      t+=100;
    }
    expect(game.phase).toBe('finished');
    expect(game.stats.automatic).toBe(0);
  });
  it.each([500,1000,3000])('selects after %i ms dwell and observes cooldown', duration => {
    const input=new DwellInput('gaze',duration);
    for(let t=0;t<duration;t+=100) expect(input.hover('a',t)).toBeNull();
    expect(input.hover('a',duration)).toBe('a');
    for(let t=duration+100;t<duration+800;t+=100) expect(input.hover('a',t)).toBeNull();
    expect(input.activate('a',duration+799)).toBeNull();
    expect(input.activate('a',duration+800)).toBe('a');
  });
  it('decays progress when the pointer leaves', () => {
    const input=new DwellInput('pointer',1000);
    for(let t=0;t<=500;t+=100) input.hover('a',t);
    const before=input.progress(); input.hover(null,600);
    expect(input.progress()).toBeLessThan(before);
    expect(input.progress()).toBeGreaterThan(0);
  });
  it('cycles a single switch highlight', () => {
    const input=new SwitchInput(1000);
    input.hover(null,999); expect(input.index).toBe(0);
    input.hover(null,1000); expect(input.index).toBe(1);
    expect(input.activate('blue',1000)).toBe('blue');
  });
  it('preserves explicit overrides and clamps settings', () => {
    const base=defaults('learning',true); expect(base.targetCount).toBe(2); expect(base.calm).toBe(true);
    const changed=normalizeSettings({dwellMs:9999,targetCount:3,source:'switch',volume:0},'learning',true);
    expect(changed).toMatchObject({dwellMs:3000,targetCount:3,source:'switch',volume:0,calm:true});
  });
});
