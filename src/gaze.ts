import {FaceLandmarker, FilesetResolver} from '@mediapipe/tasks-vision';
export type GazeState = {zone: number | null; faceVisible: boolean};
type Landmark = {x: number};
export function normalizedHorizontalGaze(p: Landmark[]): number | null {
  if (!p[468] || !p[473] || !p[33] || !p[133] || !p[362] || !p[263]) return null;
  const leftWidth = p[133].x - p[33].x;
  const rightWidth = p[263].x - p[362].x;
  if (Math.abs(leftWidth) < 1e-6 || Math.abs(rightWidth) < 1e-6) return null;
  const left = (p[468].x - p[33].x) / leftWidth;
  const right = (p[473].x - p[362].x) / rightWidth;
  return (left + right) / 2;
}
export function gazeZone(value: number, centers: readonly number[] = [0.35, 0.5, 0.65]): number {
  let zone = 0;
  for (let i = 1; i < centers.length; i++) if (Math.abs(value - centers[i]) < Math.abs(value - centers[zone])) zone = i;
  return zone;
}
export class GazeTracker {
  private stream: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;
  private landmarker: FaceLandmarker | null = null;
  private lastFrame = -1;
  private raw: number | null = null;
  private samples: number[][] = [[], [], []];
  private centers: number[] = [];
  private smoothed: number | null = null;
  private lastSeen = 0;
  state: GazeState = {zone: null, faceVisible: false};
  async start(): Promise<void> {
    this.stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'user', width: 640, height: 480}, audio: false});
    this.video = document.createElement('video'); this.video.muted = true; this.video.playsInline = true; this.video.srcObject = this.stream; await this.video.play();
    const vision = await FilesetResolver.forVisionTasks('/wasm');
    this.landmarker = await FaceLandmarker.createFromOptions(vision, {baseOptions: {modelAssetPath: '/models/face_landmarker.task', delegate: 'CPU'}, runningMode: 'VIDEO', numFaces: 1});
  }
  sample(zone: number): void { if (this.raw !== null && zone >= 0 && zone < 3) this.samples[zone].push(this.raw); }
  resetCalibration(): void { this.samples = [[], [], []]; this.centers = []; }
  finishCalibration(): boolean {
    if (this.samples.some(s => s.length < 3)) return false;
    this.centers = this.samples.map(s => s.reduce((a,b) => a+b, 0) / s.length);
    return Math.max(...this.centers) - Math.min(...this.centers) > 0.015;
  }
  update(now: number): GazeState {
    if (!this.video || !this.landmarker || this.video.readyState < 2) return this.state;
    if (this.video.currentTime !== this.lastFrame) {
      this.lastFrame = this.video.currentTime;
      const result = this.landmarker.detectForVideo(this.video, now);
      const p = result.faceLandmarks[0];
      if (p) {
        // Horizontal iris position relative to eye corners, averaged for both eyes.
        const raw = normalizedHorizontalGaze(p);
        this.lastSeen = now;
        if (raw === null) { this.state = {zone: null, faceVisible: true}; return this.state; }
        this.raw = raw; this.smoothed = this.smoothed === null ? raw : this.smoothed * 0.7 + raw * 0.3;
        const zone = gazeZone(this.smoothed, this.centers.length === 3 ? this.centers : undefined);
        this.state = {zone, faceVisible: true};
      }
    }
    if (now - this.lastSeen > 2000) this.state = {zone: null, faceVisible: false};
    return this.state;
  }
  stop(): void { this.stream?.getTracks().forEach(t => t.stop()); this.landmarker?.close(); this.video?.remove(); this.stream = null; this.video = null; this.landmarker = null; }
}
