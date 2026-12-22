import type {Source} from './settings';
export interface InputSource { kind: Source; hover(choice: string | null, now: number): string | null; activate(choice: string, now: number): string | null; progress(): number; reset(): void }
export class DwellInput implements InputSource {
  private target: string | null = null; private held = 0; private last = 0; private blockedUntil = 0;
  constructor(public kind: Source, public duration: number, public cooldown = 800) {}
  hover(choice: string | null, now: number): string | null {
    const dt = Math.max(0, Math.min(100, now - this.last)); this.last = now;
    if (choice !== this.target) { this.held = Math.max(0, this.held - dt * 1.5); if (this.held === 0) this.target = choice; }
    else if (choice && now >= this.blockedUntil) this.held += dt;
    if (this.target && this.held >= this.duration && now >= this.blockedUntil) { const selected = this.target; this.held = 0; this.blockedUntil = now + this.cooldown; return selected; }
    return null;
  }
  activate(choice: string, now: number): string | null { if (now < this.blockedUntil) return null; this.blockedUntil = now + this.cooldown; this.held = 0; return choice; }
  progress(): number { return Math.min(1, this.held / this.duration); }
  reset(): void { this.target = null; this.held = 0; this.last = 0; this.blockedUntil = 0; }
}
export class SwitchInput implements InputSource {
  kind: Source = 'switch'; index = 0; private lastCycle = 0;
  constructor(public interval: number) {}
  hover(choices: string | null, now: number): string | null { void choices; if (now - this.lastCycle >= this.interval) { this.index++; this.lastCycle = now; } return null; }
  activate(choice: string, _now: number): string { return choice; }
  progress(): number { return 0; }
  reset(): void { this.index = 0; this.lastCycle = 0; }
}
