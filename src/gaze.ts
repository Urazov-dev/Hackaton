import {FaceLandmarker,FilesetResolver} from '@mediapipe/tasks-vision';
import {CalibrationFlow,GazePipeline,cameraPreflight,type Observation} from './gaze-core';
export {CalibrationFlow,GazePipeline,GazeFilter,cameraPreflight,normalizedHorizontalGaze,nearestZone,validateCenters} from './gaze-core';
export type {Observation,CalibrationResult,Quality} from './gaze-core';
export type CameraState='off'|'requesting'|'loading'|'ready'|'error';
export class GazeTracker {
  state:CameraState='off'; error=''; readonly pipeline=new GazePipeline();
  private stream:MediaStream|null=null; private video:HTMLVideoElement|null=null; private landmarker:FaceLandmarker|null=null;
  static preflight():string|null {return cameraPreflight(globalThis.isSecureContext===true,!!navigator.mediaDevices?.getUserMedia);}
  async start():Promise<void> {
    const issue=GazeTracker.preflight();if(issue){this.state='error';this.error=issue;throw new Error(issue);}
    this.state='requesting';this.error='';
    try {
      this.stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:640,height:480},audio:false});
      this.video=document.createElement('video');this.video.muted=true;this.video.playsInline=true;this.video.srcObject=this.stream;await this.video.play();
      this.state='loading';
      const vision=await FilesetResolver.forVisionTasks('/wasm');
      this.landmarker=await FaceLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:'/models/face_landmarker.task',delegate:'CPU'},runningMode:'VIDEO',numFaces:1});
      this.state='ready';
    } catch(error) {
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
    this.stream?.getTracks().forEach(track=>track.stop());this.landmarker?.close();
    if(this.video){this.video.pause();this.video.srcObject=null;this.video.remove();}
    this.stream=null;this.video=null;this.landmarker=null;this.lastVideoTime=-1;
    this.pipeline.resetSignal();this.state='off';
  }
}
