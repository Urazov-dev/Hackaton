export type Point = {x:number;y:number};
export type Quality = 'good'|'no-face'|'stale'|'invalid'|'motion'|'error';
export interface Observation { frameId:number; at:number; fresh:boolean; face:boolean; raw:number|null; zone:number|null; quality:Quality; message:string }
export interface CalibrationResult {centers:[number,number,number]; mirrored:boolean}
export function cameraPreflight(secure: boolean, hasMedia: boolean): string|null {
  if (!secure) return 'Camera needs HTTPS or localhost. Use touch or one button here.';
  if (!hasMedia) return 'This browser has no camera access. Use touch or one button.';
  return null;
}
export function normalizedHorizontalGaze(p: Point[]): number|null {
  const indices=[33,133,362,263,468,473,1];
  if (indices.some(i=>!p[i] || !Number.isFinite(p[i].x) || !Number.isFinite(p[i].y))) return null;
  const lw=p[133].x-p[33].x, rw=p[263].x-p[362].x;
  if (Math.abs(lw)<0.025 || Math.abs(rw)<0.025) return null;
  const left=(p[468].x-p[33].x)/lw, right=(p[473].x-p[362].x)/rw;
  if(!Number.isFinite(left)||!Number.isFinite(right)||Math.abs(left-right)>0.35)return null;
  const raw=(left+right)/2;
  return Number.isFinite(raw) && raw>=-0.15 && raw<=1.15 ? raw : null;
}
export function nearestZone(value:number, centers:readonly number[]):number {
  let best=0; for(let i=1;i<3;i++) if(Math.abs(value-centers[i])<Math.abs(value-centers[best])) best=i; return best;
}
export class GazeFilter {
  private smooth: number|null=null; private zone: number|null=null; private candidate:number|null=null; private candidateFrames=0;
  constructor(private centers:[number,number,number]) {}
  reset():void { this.smooth=null; this.zone=null; this.candidate=null; this.candidateFrames=0; }
  push(raw:number):number {
    this.smooth=this.smooth===null?raw:this.smooth*0.65+raw*0.35;
    const nearest=nearestZone(this.smooth,this.centers);
    if(this.zone===null) { this.zone=nearest; return nearest; }
    if(nearest===this.zone || Math.abs(this.smooth-this.centers[nearest])+0.025>=Math.abs(this.smooth-this.centers[this.zone])) {
      this.candidate=null;this.candidateFrames=0;return this.zone;
    }
    if(this.candidate!==nearest) { this.candidate=nearest; this.candidateFrames=1; }
    else this.candidateFrames++;
    if(this.candidateFrames>=2) {this.zone=nearest;this.candidate=null;this.candidateFrames=0;}
    return this.zone;
  }
}
export class GazePipeline {
  private lastVideoTime=-1; private lastFreshAt=-Infinity; private lastFaceAt=-Infinity; private lastRaw:number|null=null; private lastNose:Point|null=null;
  private frameId=0; private filter:GazeFilter|null=null;
  state:Observation={frameId:0,at:0,fresh:false,face:false,raw:null,zone:null,quality:'stale',message:'Waiting for camera frames'};
  setCalibration(result:CalibrationResult):void { this.filter=new GazeFilter(result.centers); this.resetSignal(); }
  resetAll():void {this.filter=null;this.lastVideoTime=-1;this.lastFreshAt=-Infinity;this.lastFaceAt=-Infinity;this.frameId=0;this.resetSignal();this.state={frameId:0,at:0,fresh:false,face:false,raw:null,zone:null,quality:'stale',message:'Waiting for camera frames'};}
  resetSignal():void { this.lastRaw=null;this.lastNose=null;this.filter?.reset();this.state={...this.state,raw:null,zone:null}; }
  ingest(videoTime:number,landmarks:Point[]|null,now:number):Observation {
    if(!Number.isFinite(videoTime) || videoTime<=this.lastVideoTime) return this.tick(now);
    this.lastVideoTime=videoTime;this.lastFreshAt=now;this.frameId++;
    if(!landmarks) {this.resetSignal();return this.set(now,false,null,null,'no-face','Face not visible');}
    this.lastFaceAt=now;
    const raw=normalizedHorizontalGaze(landmarks);
    if(raw===null) {this.resetSignal();return this.set(now,true,null,null,'invalid','Eye landmarks are not usable');}
    const nose=landmarks[1];
    if(this.lastNose && (Math.hypot(nose.x-this.lastNose.x,nose.y-this.lastNose.y)>0.045 || (this.lastRaw!==null && Math.abs(raw-this.lastRaw)>0.28))) {
      this.resetSignal();this.lastNose={...nose};this.lastRaw=raw;
      return this.set(now,true,null,null,'motion','Hold your head still and move only your eyes');
    }
    this.lastNose={...nose};this.lastRaw=raw;
    return this.set(now,true,raw,this.filter?.push(raw)??null,'good','Measurement ready');
  }
  tick(now:number):Observation {
    if(now-this.lastFreshAt>250) {this.resetSignal();return this.set(now,false,null,null,'stale','Waiting for a fresh camera frame',false);}
    return {...this.state,at:now,fresh:false};
  }
  failure(now:number,message:string):Observation {this.resetSignal();return this.set(now,false,null,null,'error',message,false);}
  faceLostFor(now:number):number {return now-this.lastFaceAt;}
  private set(at:number,face:boolean,raw:number|null,zone:number|null,quality:Quality,message:string,fresh=true):Observation {
    this.state={frameId:this.frameId,at,fresh,face,raw,zone,quality,message};return this.state;
  }
}
export type CalibrationPhase='collect'|'validate'|'failed'|'complete'|'skipped';
export type CalibrationFailure='face'|'unstable'|'overlap'|'order'|'validation';
export class CalibrationFlow {
  phase:CalibrationPhase='collect'; step=0; retries=0; message='Look at the large LEFT target'; result:CalibrationResult|null=null;
  failureKind:CalibrationFailure|null=null;
  private samples:number[][]=[[],[],[]]; private checks:number[][]=[[],[],[]]; private candidate:CalibrationResult|null=null;
  private started:number; private lastFrameId=0; private lastValidAt:number|null=null; private validMs=0; private failedFrom:'collect'|'validate'='collect';
  constructor(now:number) {this.started=now;}
  get progress():number {return Math.min(1,this.validMs/(this.phase==='validate'?2500:3000));}
  get sampleCount():number {return (this.phase==='validate'?this.checks:this.samples)[this.step]?.length??0;}
  get canRetry():boolean {return this.phase==='failed' && this.retries<2;}
  get targetName():string {return ['LEFT','CENTER','RIGHT'][this.step];}
  provisionalZone(raw:number|null):number|null {return raw===null||!this.candidate?null:nearestZone(raw,this.candidate.centers);}
  feed(obs:Observation,now:number):void {
    if(this.phase!=='collect' && this.phase!=='validate') return;
    const collecting=this.phase==='collect', maxWall=collecting?7000:6000, settle=collecting?1500:1000, required=collecting?3000:2500, minCount=collecting?30:20;
    if(now-this.started>maxWall) {this.fail(this.phase,obs.quality==='no-face'?'face':'unstable');return;}
    if(now-this.started<settle) return;
    if(obs.quality!=='good' || obs.raw===null) {this.lastValidAt=null;return;}
    if(!obs.fresh || obs.frameId<=this.lastFrameId) return;
    this.lastFrameId=obs.frameId;
    const list=(collecting?this.samples:this.checks)[this.step];list.push(obs.raw);
    if(this.lastValidAt!==null && now-this.lastValidAt<=200) this.validMs+=Math.min(100,now-this.lastValidAt);
    this.lastValidAt=now;
    if(this.validMs<required || list.length<minCount) return;
    if(collecting) this.finishCollection(now); else this.finishValidation(now);
  }
  private finishCollection(now:number):void {
    const check=qualityOf(this.samples[this.step]);
    if(check.sd>0.055) {this.fail('collect','unstable');return;}
    if(this.step<2) {this.step++;this.resetStep(now);return;}
    const candidate=validateCenters(this.samples);
    if(!candidate.ok) {this.step=candidate.step;this.fail('collect',candidate.reason.includes('order')?'order':candidate.reason.includes('variable')||candidate.reason.includes('Too few')?'unstable':'overlap');return;}
    this.candidate=candidate.result;this.phase='validate';this.step=0;this.resetStep(now);
  }
  private finishValidation(now:number):void {
    const values=this.checks[this.step], candidate=this.candidate!;
    const {mean,sd}=qualityOf(values);
    const classified=values.filter(v=>nearestZone(v,candidate.centers)===this.step).length/values.length;
    if(sd>0.055 || Math.abs(mean-candidate.centers[this.step])>0.07 || classified<0.85) {this.fail('validate','validation');return;}
    if(this.step<2) {this.step++;this.resetStep(now);return;}
    this.result={centers:[...candidate.centers],mirrored:candidate.mirrored};this.phase='complete';this.message='All three gaze zones checked. Ready to play.';
  }
  private fail(from:'collect'|'validate',kind:CalibrationFailure):void {
    this.failedFrom=from;this.phase='failed';this.failureKind=kind;this.result=null;
    this.message=kind==='face'?'Face not detected. Move into the camera frame and use soft light, then repeat this point or restart calibration.'
      :kind==='unstable'?'Not enough stable measurements. Hold your eyes on the highlighted target without turning your head, then repeat this point or restart calibration.'
      :kind==='overlap'?'Gaze zones overlap. Look at each highlighted target with your eyes, then repeat this point or restart calibration.'
      :kind==='order'?'Gaze zones are out of order. Keep the camera still and repeat this point or restart calibration.'
      :'Validation did not match this target. Hold your eyes on the highlighted target, then repeat this point or restart calibration.';
  }
  retry(now:number):boolean {
    if(!this.canRetry)return false;
    this.retries++;this.phase=this.failedFrom;this.failureKind=null;
    if(this.phase==='collect'){
      for(let i=this.step;i<3;i++)this.samples[i]=[];
      this.checks=[[],[],[]];this.candidate=null;
    } else this.checks[this.step]=[];
    this.resetStep(now,true);return true;
  }
  skip():void {this.phase='skipped';this.result=null;this.message='Calibration skipped. Choose touch or one button.';}
  restart(now:number):void {this.phase='collect';this.step=0;this.retries=0;this.result=null;this.candidate=null;this.samples=[[],[],[]];this.checks=[[],[],[]];this.failureKind=null;this.resetStep(now);}
  settlingAt(now:number):boolean {return (this.phase==='collect'||this.phase==='validate') && now-this.started < (this.phase==='collect'?1500:1000);}
  private resetStep(now:number,preserveRetries=false):void {this.started=now;this.lastFrameId=0;this.lastValidAt=null;this.validMs=0;if(!preserveRetries)this.retries=0;this.message=`Look at the large ${this.targetName} target. Keep your head still while the target is highlighted.`;}
}
function qualityOf(values:number[]):{mean:number;sd:number} {
  const mean=values.reduce((a,b)=>a+b,0)/values.length;
  const sd=Math.sqrt(values.reduce((a,b)=>a+(b-mean)**2,0)/values.length);
  return {mean,sd};
}
export function validateCenters(groups:number[][]):{ok:true;result:CalibrationResult}|{ok:false;step:number;reason:string} {
  for(let i=0;i<3;i++) {
    if(groups[i].length<30)return {ok:false,step:i,reason:'Too few unique samples for this point.'};
    const q=qualityOf(groups[i]);if(!Number.isFinite(q.mean)||q.sd>0.055)return {ok:false,step:i,reason:'Measurements for this point are too variable.'};
  }
  const centers=groups.map(g=>qualityOf(g).mean) as [number,number,number];
  const a=centers[1]-centers[0],b=centers[2]-centers[1];
  if(Math.abs(a)<0.12)return {ok:false,step:1,reason:'Left and center are not separate enough.'};
  if(Math.abs(b)<0.12)return {ok:false,step:2,reason:'Center and right are not separate enough.'};
  if(Math.sign(a)!==Math.sign(b))return {ok:false,step:1,reason:'The three zones are out of order. Keep your head steady and repeat.'};
  return {ok:true,result:{centers,mirrored:a<0}};
}
