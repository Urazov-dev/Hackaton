import {describe,expect,it,vi} from 'vitest';
import {GazePipeline,GazeFilter,CalibrationFlow,cameraPreflight,normalizedHorizontalGaze,validateCenters,type Point,type Observation} from '../src/gaze-core';
import {GameEngine} from '../src/core/engine';
import {defaults} from '../src/core/settings';
import {DwellInput} from '../src/core/input';
import {GazeTracker} from '../src/gaze';
const points=(ratio:number,noseX=0.5):Point[]=>{
  const p=Array.from({length:478},()=>({x:0.5,y:0.5}));
  p[33]={x:0.1,y:0.45};p[133]={x:0.3,y:0.45};p[468]={x:0.1+ratio*0.2,y:0.45};
  p[362]={x:0.7,y:0.45};p[263]={x:0.9,y:0.45};p[473]={x:0.7+ratio*0.2,y:0.45};p[1]={x:noseX,y:0.5};return p;
};
const observation=(frameId:number,at:number,raw:number,quality:Observation['quality']='good'):Observation=>({frameId,at,fresh:true,face:true,raw,zone:null,quality,message:''});
function feedStep(flow:CalibrationFlow,clock:{at:number;frame:number},ratio:number):void {
  const phase=flow.phase,step=flow.step;
  for(let i=0;i<90&&flow.phase===phase&&flow.step===step;i++){clock.at+=100;clock.frame++;flow.feed(observation(clock.frame,clock.at,ratio+(i%3-1)*0.003),clock.at);}
}
function collect(flow:CalibrationFlow,clock:{at:number;frame:number},ratios:number[]):void {for(const ratio of ratios)feedStep(flow,clock,ratio);}

describe('camera measurements and signal handling',()=>{
  it('explains insecure origin and missing camera without requesting media',()=>{
    expect(cameraPreflight(false,true)).toMatch(/HTTPS/);expect(cameraPreflight(true,false)).toMatch(/no camera/);expect(cameraPreflight(true,true)).toBeNull();
  });
  it('normalizes both irises and rejects NaN and collapsed eye geometry',()=>{
    expect(normalizedHorizontalGaze(points(0.3))).toBeCloseTo(0.3);
    const nan=points(0.5);nan[468].x=NaN;expect(normalizedHorizontalGaze(nan)).toBeNull();
    const flat=points(0.5);flat[133].x=flat[33].x;expect(normalizedHorizontalGaze(flat)).toBeNull();
    const mismatch=points(0.5);mismatch[473].x=0.9;expect(normalizedHorizontalGaze(mismatch)).toBeNull();
  });
  it('counts only fresh frames and drops invalid, moving, stale and lost-face signals',()=>{
    const pipeline=new GazePipeline();
    expect(pipeline.ingest(0.1,points(0.5),100).quality).toBe('good');
    expect(pipeline.ingest(0.1,points(0.7),110).fresh).toBe(false);
    expect(pipeline.ingest(0.2,points(0.5,0.7),200).quality).toBe('motion');
    expect(pipeline.ingest(0.25,points(0.95,0.7),250).quality).toBe('motion');
    const bad=points(0.5);bad[468].x=NaN;expect(pipeline.ingest(0.3,bad,300).quality).toBe('invalid');
    expect(pipeline.ingest(0.4,null,400).quality).toBe('no-face');
    expect(pipeline.ingest(0.5,points(0.7),500).quality).toBe('good');
    expect(pipeline.tick(800).quality).toBe('stale');expect(pipeline.state.zone).toBeNull();
  });
  it('smooths and uses hysteresis, then forgets the prior zone after loss',()=>{
    const filter=new GazeFilter([0.25,0.5,0.75]);
    expect(filter.push(0.25)).toBe(0);expect(filter.push(0.38)).toBe(0);expect(filter.push(0.39)).toBe(0);
    for(let i=0;i<12;i++)filter.push(0.75);
    expect(filter.push(0.75)).toBe(2);
    filter.reset();expect(filter.push(0.25)).toBe(0);
    const pipeline=new GazePipeline();pipeline.setCalibration({centers:[0.25,0.5,0.75],mirrored:false});
    expect(pipeline.ingest(0.1,points(0.25),100).zone).toBe(0);
    expect(pipeline.ingest(0.2,null,200).zone).toBeNull();
    expect(pipeline.ingest(0.3,points(0.75),300).zone).toBe(2);
  });
  it('turns detector exceptions into an explicit local error and rejects unvalidated centers',()=>{
    const tracker=new GazeTracker();
    expect(()=>tracker.commitCalibration(new CalibrationFlow(0))).toThrow(/not passed/);
    Object.assign(tracker,{state:'ready',video:{currentTime:1,readyState:2,pause(){},srcObject:null,remove(){}},landmarker:{detectForVideo(){throw new Error('fixture detector failure');},close(){}}});
    const result=tracker.read(100);
    expect(result.quality).toBe('error');expect(result.message).toMatch(/Face detection stopped/);expect(tracker.state).toBe('error');
  });
  it('stops a late camera stream after calibration is cancelled',async()=>{
    let resolveStream!:(stream:MediaStream)=>void;
    const stop=vi.fn();
    const pending=new Promise<MediaStream>(resolve=>{resolveStream=resolve;});
    vi.stubGlobal('isSecureContext',true);
    vi.stubGlobal('navigator',{mediaDevices:{getUserMedia:()=>pending}});
    const tracker=new GazeTracker(),started=tracker.start();
    tracker.stop();await started;
    resolveStream({getTracks:()=>[{stop}]} as unknown as MediaStream);
    await Promise.resolve();expect(stop).toHaveBeenCalledTimes(1);expect(tracker.state).toBe('off');
    vi.unstubAllGlobals();
  });
});
describe('calibration and separate three-zone check',()=>{
  it('rejects too few, equal, swapped, inseparable and variable groups before installing centers',()=>{
    const good=(v:number)=>Array.from({length:40},(_,i)=>v+(i%3-1)*0.003);
    expect(validateCenters([good(0.3).slice(0,10),good(0.5),good(0.7)]).ok).toBe(false);
    expect(validateCenters([good(0.5),good(0.5),good(0.5)]).ok).toBe(false);
    expect(validateCenters([good(0.3),good(0.7),good(0.5)]).ok).toBe(false);
    expect(validateCenters([good(0.4),good(0.5),good(0.6)]).ok).toBe(false);
    expect(validateCenters([Array.from({length:40},(_,i)=>i%2?0.1:0.5),good(0.5),good(0.7)]).ok).toBe(false);
  });
  it('collects unique valid samples, validates separately and commits atomically with mirroring',()=>{
    for(const ratios of [[0.25,0.5,0.75],[0.75,0.5,0.25]]){
      const clock={at:0,frame:0},flow=new CalibrationFlow(0);
      collect(flow,clock,ratios);expect(flow.phase).toBe('validate');expect(flow.result).toBeNull();
      collect(flow,clock,ratios);expect(flow.phase).toBe('complete');expect(flow.result?.mirrored).toBe(ratios[0]>ratios[2]);
      expect(flow.result?.centers[1]).toBeCloseTo(0.5,2);
    }
  });
  it('does not reuse repeated or no-face frames and allows bounded retry of a failed point',()=>{
    const flow=new CalibrationFlow(0);
    for(let t=100;t<=7100;t+=100)flow.feed({...observation(1,t,0.3),quality:t%2?'no-face':'good'},t);
    expect(flow.phase).toBe('failed');expect(flow.result).toBeNull();expect(flow.sampleCount).toBeLessThan(30);
    expect(flow.retry(7200)).toBe(true);expect(flow.phase).toBe('collect');
    const clock={at:7200,frame:1};collect(flow,clock,[0.25,0.5,0.75]);expect(flow.phase).toBe('validate');
    feedStep(flow,clock,0.75);expect(flow.phase).toBe('failed');expect(flow.result).toBeNull();
    expect(flow.retry(clock.at+100)).toBe(true);
    clock.at+=100;feedStep(flow,clock,0.25);feedStep(flow,clock,0.5);feedStep(flow,clock,0.75);
    expect(flow.phase).toBe('complete');expect(flow.result).not.toBeNull();
  });
  it('skip never claims calibration success',()=>{const flow=new CalibrationFlow(0);flow.skip();expect(flow.phase).toBe('skipped');expect(flow.result).toBeNull();});
  it('explains observed face and stability failures, exhausts point repeats, then fully restarts',()=>{
    const flow=new CalibrationFlow(0);
    flow.feed({...observation(1,7100,.3,'no-face'),face:false,raw:null},7100);
    expect(flow.phase).toBe('failed');expect(flow.failureKind).toBe('face');expect(flow.message).toMatch(/Move into the camera frame/);
    expect(flow.retry(7200)).toBe(true);
    flow.feed(observation(2,14300,.3),14300);expect(flow.failureKind).toBe('unstable');
    expect(flow.retry(14400)).toBe(true);
    flow.feed(observation(3,21500,.3),21500);expect(flow.canRetry).toBe(false);expect(flow.retry(21600)).toBe(false);
    flow.restart(22000);
    expect(flow.phase).toBe('collect');expect(flow.step).toBe(0);expect(flow.retries).toBe(0);expect(flow.result).toBeNull();expect(flow.sampleCount).toBe(0);
    const clock={at:22000,frame:3};collect(flow,clock,[.25,.5,.75]);expect(flow.phase).toBe('validate');
    flow.skip();expect(flow.phase).toBe('skipped');flow.restart(clock.at+100);
    expect(flow.phase).toBe('collect');expect(flow.sampleCount).toBe(0);expect(flow.result).toBeNull();
  });
  it('clears committed centers, stale frames and hysteresis on full pipeline reset',()=>{
    const pipeline=new GazePipeline();pipeline.setCalibration({centers:[.25,.5,.75],mirrored:false});
    expect(pipeline.ingest(.1,points(.25),100).zone).toBe(0);
    pipeline.resetAll();expect(pipeline.state.zone).toBeNull();expect(pipeline.state.raw).toBeNull();
    expect(pipeline.ingest(.1,points(.75),200).zone).toBeNull();
  });
  it('classifies observed overlap, out-of-order zones and validation mismatch without success',()=>{
    const equal=new CalibrationFlow(0),a={at:0,frame:0};collect(equal,a,[.5,.5,.5]);
    expect(equal.phase).toBe('failed');expect(equal.failureKind).toBe('overlap');expect(equal.result).toBeNull();
    const swapped=new CalibrationFlow(0),b={at:0,frame:0};collect(swapped,b,[.25,.75,.5]);
    expect(swapped.phase).toBe('failed');expect(swapped.failureKind).toBe('order');
    const mismatch=new CalibrationFlow(0),c={at:0,frame:0};collect(mismatch,c,[.25,.5,.75]);
    expect(mismatch.phase).toBe('validate');feedStep(mismatch,c,.75);
    expect(mismatch.phase).toBe('failed');expect(mismatch.failureKind).toBe('validation');expect(mismatch.result).toBeNull();
  });
});
describe('zone to input to answer',()=>{
  it('selects only after a fresh calibrated zone holds through readiness and dwell',()=>{
    const pipeline=new GazePipeline();pipeline.setCalibration({centers:[0.25,0.5,0.75],mirrored:false});
    const game=new GameEngine(defaults('movement'),0,8),slot=game.visibleChoices.indexOf(game.task.answer);
    const input=new DwellInput('gaze',3000);let selected:null|string=null;
    for(let t=0;t<=3200;t+=100){const result=pipeline.ingest((t+100)/1000,points([0.25,0.5,0.75][slot]),t);selected=input.hover(result.zone===null?null:game.visibleChoices[result.zone],t)??selected;}
    expect(selected).toBe(game.task.answer);game.select(selected!,3200);expect(game.stats.independent).toBe(1);
    input.reset(3300);expect(input.progress()).toBe(0);
  });
});
