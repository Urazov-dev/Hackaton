import {describe,expect,it,vi} from 'vitest';
import {GameEngine,RoundGenerator,parseItem} from '../src/core/engine';
import {DwellInput,SwitchInput} from '../src/core/input';
import {defaults,loadSettings,normalizeSettings} from '../src/core/settings';
import {targetFeedback} from '../src/core/feedback';

describe('continuous educational rounds',()=>{
  it('varies shape, color, answer position and distractors through 100 rounds without a finale',()=>{
    const game=new GameEngine(defaults('movement'),0,42);
    let priorShape='',priorColor='',priorSlot=-1;
    for(let round=0;round<100;round++){
      const task=game.task,slot=game.visibleChoices.indexOf(task.answer);
      expect(task.kind).toBe('education');expect(game.visibleChoices).toHaveLength(3);
      expect(new Set(game.visibleChoices).size).toBe(3);
      expect(task.request.shape).not.toBe(priorShape);expect(task.request.color).not.toBe(priorColor);
      if(priorSlot>=0)expect(slot).not.toBe(priorSlot);
      const options=game.visibleChoices.map(parseItem);
      expect(options.filter(o=>o.shape===task.request.shape&&o.color===task.request.color)).toHaveLength(1);
      expect(options.some(o=>o.shape===task.request.shape&&o.color!==task.request.color)).toBe(true);
      expect(options.some(o=>o.color===task.request.color&&o.shape!==task.request.shape)).toBe(true);
      priorShape=task.request.shape;priorColor=task.request.color;priorSlot=slot;
      game.select(task.answer,round*2000);game.tick(round*2000+1000);
      expect(game.phase).toBe('playing');
    }
    expect(game.stats).toMatchObject({rounds:100,independent:100,helped:0,automatic:0});
    expect(game.phase).toBe('playing');
  });
  it('keeps two targets and separates independent, helped, wrong and automatic counts',()=>{
    const game=new GameEngine(defaults('learning'),0,21);
    expect(game.visibleChoices).toHaveLength(2);
    const wrong=game.visibleChoices.find(c=>c!==game.task.answer)!;
    game.select(wrong,1000);expect(game.hintStage).toBe(1);
    expect(targetFeedback(game,game.task.answer,1100).highlight).toBe(true);
    game.select(game.task.answer,2000);expect(game.stats).toMatchObject({independent:0,helped:1,wrong:1,automatic:0});
    game.tick(3500);expect(game.visibleChoices).toHaveLength(2);
    game.tick(game.taskStarted+50000);expect(game.phase).toBe('transition');
    expect(game.stats).toMatchObject({rounds:2,helped:1,automatic:1,independent:0});
    game.tick(game.transitionUntil);expect(game.phase).toBe('playing');
  });
  it('keeps the auto deadline after wrong answers, pauses timers and exits only by adult action',()=>{
    const game=new GameEngine(defaults('learning'),0,4);
    const wrong=game.visibleChoices.find(c=>c!==game.task.answer)!;
    game.select(wrong,1000);game.select(wrong,2000);expect(game.visibleChoices).toEqual([game.task.answer]);
    game.pause(10000);game.tick(100000);expect(game.stats.automatic).toBe(0);
    game.resume(110000);game.tick(149999);expect(game.stats.automatic).toBe(0);
    game.tick(150000);expect(game.stats.automatic).toBe(1);
    game.exit(151000);expect(game.phase).toBe('exited');expect(game.stats.endedAt).toBe(151000);
    game.tick(999999);expect(game.stats.rounds).toBe(1);
  });
  it('generates two-target answer slots without immediate repetition',()=>{
    const generator=new RoundGenerator(12);let prior=-1;
    for(let i=0;i<30;i++){const task=generator.next(2),slot=task.choices.indexOf(task.answer);if(prior>=0)expect(slot).not.toBe(prior);prior=slot;}
  });
  it('includes recognizable objects alongside geometry during continuous learning',()=>{
    const game=new GameEngine(defaults('movement'),0,31),seen=new Set<string>();
    for(let i=0;i<40;i++){
      seen.add(game.task.request.shape);
      expect(game.visibleChoices).toContain(game.task.answer);
      game.select(game.task.answer,i*2000);game.tick(i*2000+1200);
      expect(game.phase).toBe('playing');
    }
    for(const item of ['apple','pear','mushroom','flower','circle','square'])expect(seen.has(item)).toBe(true);
    expect(game.stats.rounds).toBe(40);
  });
});
describe('slow input and migration',()=>{
  it.each([3000,8000])('requires readiness and %i ms dwell with a 1200 ms cooldown',duration=>{
    const input=new DwellInput('gaze',duration);
    expect(input.hover('a',0)).toBeNull();
    for(let t=100;t<1000;t+=100)input.hover('a',t);
    expect(input.ready()).toBe(false);expect(input.progress()).toBe(0);
    input.hover('a',1000);expect(input.ready()).toBe(true);
    for(let t=1100;t<duration;t+=100)expect(input.hover('a',t)).toBeNull();
    expect(input.hover('a',duration)).toBe('a');
    expect(input.hover('a',duration+100)).toBeNull();
    expect(input.activate('a',duration+1199)).toBeNull();
    expect(input.activate('a',duration+1200)).toBe('a');
  });
  it('drops progress on a new target, signal loss, new round and mode reset',()=>{
    const input=new DwellInput('pointer',3000);
    input.hover('a',0);for(let t=100;t<=2000;t+=100)input.hover('a',t);
    expect(input.progress()).toBeGreaterThan(0);
    input.hover('b',2100);expect(input.progress()).toBe(0);expect(input.ready()).toBe(false);
    input.hover(null,2200);expect(input.progress()).toBe(0);
    input.hover('a',2300);input.hover('a',3300);input.reset(3400);
    expect(input.progress()).toBe(0);expect(input.hover('a',3400)).toBeNull();
    expect(input.hover('a',3500)).toBeNull();
  });
  it('limits one-button selection and resets its highlight for a new task',()=>{
    const input=new SwitchInput(1000);input.reset(0);input.hover(null,1000);expect(input.index).toBe(1);
    expect(input.activate('a',1000)).toBe('a');expect(input.activate('a',2199)).toBeNull();
    input.reset(2200);expect(input.index).toBe(0);expect(input.activate('b',2200)).toBe('b');
  });
  it('migrates old dwell values and keeps settings in localStorage only',()=>{
    const storage=new Map<string,string>([['svetlyachok-settings',JSON.stringify({profile:'learning',source:'pointer',dwellMs:500,targetCount:3})]]);
    vi.stubGlobal('localStorage',{getItem:(key:string)=>storage.get(key)??null,setItem:(key:string,value:string)=>storage.set(key,value)});
    expect(loadSettings('learning',false).dwellMs).toBe(3000);
    expect(normalizeSettings({dwellMs:9000},'learning').dwellMs).toBe(8000);
    expect(defaults('movement').dwellMs).toBe(3000);
    vi.unstubAllGlobals();
  });
});
