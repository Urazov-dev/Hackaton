import {FaceLandmarker,FilesetResolver} from '@mediapipe/tasks-vision';
import {CalibrationFlow,GazePipeline,cameraPreflight,type Observation} from './gaze-core';
export {CalibrationFlow,GazePipeline,GazeFilter,cameraPreflight,normalizedHorizontalGaze,nearestZone,validateCenters} from './gaze-core';
export type {Observation,CalibrationResult,Quality} from './gaze-core';
export type CameraState='off'|'requesting'|'loading'|'ready'|'error';
export class GazeTracker {
  state:CameraState='off'; error=''; readonly pipeline=new GazePipeline();
  private stream:MediaStream|null=null; private video:HTMLVideoElement|null=null; private landmarker:FaceLandmarker|null=null;
  private generation=0;private cancelStart:(()=>void)|null=null;
  static preflight():string|null {return cameraPreflight(globalThis.isSecureContext===true,!!navigator.mediaDevices?.getUserMedia);}
  async start():Promise<void> {
    const issue=GazeTracker.preflight();if(issue){this.state='error';this.error=issue;throw new Error(issue);}
    const generation=++this.generation;
    const active=()=>generation===this.generation;
    let cancel!:()=>void;
    const cancelled=new Promise<null>(resolve=>{cancel=()=>resolve(null);});this.cancelStart=cancel;
    this.state='requesting';this.error='';
    try {
      const requested=navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:640,height:480},audio:false});
      void requested.then(stream=>{if(!active())stream.getTracks().forEach(track=>track.stop());}).catch(()=>{});
      const stream=await Promise.race([requested,cancelled]);
      if(!stream||!active())return;
      this.stream=stream;
      this.video=document.createElement('video');this.video.muted=true;this.video.playsInline=true;this.video.srcObject=this.stream;
      await Promise.race([this.video.play(),cancelled]);
      if(!active())return;
      this.state='loading';
      const vision=await Promise.race([FilesetResolver.forVisionTasks('/wasm'),cancelled]);
      if(!vision||!active())return;
      const creating=FaceLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:'/models/face_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numFaces:1});
      void creating.then(instance=>{if(!active())instance.close();}).catch(()=>{});
      const landmarker=await Promise.race([creating,cancelled]);
      if(!landmarker||!active())return;
      this.landmarker=landmarker;
      this.cancelStart=null;
      this.state='ready';
    } catch(error) {
      if(!active())return;
      const detail=error instanceof Error?error.name:'UnknownError';
      const stage=this.state;
      this.stop();this.state='error';
      this.error=stage==='loading'?`Local model or WASM could not load: ${detail}`:`Camera could not start: ${detail}`;
      throw new Error(this.error);
    }
  }
  read(now:number):Observation {
    if(this.state==='error')return this.pipeline.failure(now,this.error);
    if(this.state!=='ready'||!this.video||!this.landmarker||this.video.readyState<2)return this.pipeline.tick(now);
    try {
      if(this.video.currentTime===this.lastVideoTime)return this.pipeline.tick(now);
      this.lastVideoTime=this.video.currentTime;
      const result=this.landmarker.detectForVideo(this.video,now);
      return this.pipeline.ingest(this.video.currentTime,result.faceLandmarks[0]??null,now);
    } catch(error) {
      const detail=error instanceof Error?error.name:'UnknownError';
      this.stop();this.state='error';this.error=`Face detection stopped: ${detail}`;
      return this.pipeline.failure(now,this.error);
    }
  }
  private lastVideoTime=-1;
  commitCalibration(flow:CalibrationFlow):void {
    if(flow.phase!=='complete'||!flow.result)throw new Error('Calibration has not passed collection and validation');
    this.pipeline.setCalibration(flow.result);
  }
  resetSignal():void {this.pipeline.resetSignal();}
  faceLostFor(now:number):number {return this.pipeline.faceLostFor(now);}
  stop():void {
    this.cancelStart?.();this.cancelStart=null;
    this.stream?.getTracks().forEach(track=>track.stop());this.landmarker?.close();
    if(this.video){this.video.pause();this.video.srcObject=null;this.video.remove();}
    this.stream=null;this.video=null;this.landmarker=null;this.lastVideoTime=-1;
    this.generation++;this.pipeline.resetAll();this.state='off';
  }
}
