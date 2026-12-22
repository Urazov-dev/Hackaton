import type {Source} from './settings';
export interface InputSource { kind: Source; hover(choice: string | null, now: number): string | null; activate(choice: string, now: number): string | null; progress(): number; ready(): boolean; reset(now: number): void }
export class DwellInput implements InputSource {
  private target: string | null = null; private held = 0; private last = 0; private blockedUntil = 0; private awaitingRelease = false;
  readonly readinessMs = 1000;
  constructor(public kind: Source, public duration: number, public cooldown = 1200) {}
  hover(choice: string | null, now: number): string | null {
    const dt = Math.max(0, Math.min(100, now - this.last)); this.last = now;
    if (choice !== this.target) { this.target = choice; this.held = 0; this.awaitingRelease = false; return null; }
    if (!choice) { this.held = 0; this.awaitingRelease = false; return null; }
    if (now < this.blockedUntil || this.awaitingRelease) return null;
    this.held += dt;
    if (this.held >= this.duration) { this.held = 0; this.blockedUntil = now + Math.max(1200,this.cooldown); this.awaitingRelease = true; return choice; }
    return null;
  }
  activate(choice: string, now: number): string | null { if (now < this.blockedUntil) return null; this.blockedUntil = now + Math.max(1200,this.cooldown); this.held = 0; this.awaitingRelease = true; return choice; }
  progress(): number { return Math.min(1, Math.max(0,(this.held - this.readinessMs) / (this.duration - this.readinessMs))); }
  ready(): boolean { return this.held >= this.readinessMs; }
  reset(now: number): void { this.target = null; this.held = 0; this.last = now; this.awaitingRelease = false; }
}
export class SwitchInput implements InputSource {
  kind: Source = 'switch'; index = 0; private lastCycle = 0; private blockedUntil = 0;
  constructor(public interval: number) {}
  hover(_choice: string | null, now: number): string | null { if (now - this.lastCycle >= this.interval) { this.index++; this.lastCycle = now; } return null; }
  activate(choice: string, now: number): string | null { if (now < this.blockedUntil) return null; this.blockedUntil = now + 1200; return choice; }
  progress(): number { return 0; }
  ready(): boolean { return true; }
  reset(now: number): void { this.index = 0; this.lastCycle = now; }
}
