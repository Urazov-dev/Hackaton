import taskData from './tasks.json';
import type {Settings} from './settings';
export type Task = {id: string; kind: 'lamp' | 'color'; answer: string; choices: string[]};
export type Phase = 'playing' | 'transition' | 'finished';
export interface Stats { startedAt: number; endedAt: number | null; independentCorrect: number; wrong: number; hints: number; automatic: number; selections: number }
export class GameEngine {
  readonly tasks = taskData as Task[];
  readonly stats: Stats;
  index = 0; phase: Phase = 'playing'; taskStarted: number; transitionUntil = 0;
  wrongThisTask = 0; hintStage = 0; visibleChoices: string[] = []; lastSelection: 'correct' | 'wrong' | 'auto' | null = null;
  lastWrongChoice: string | null = null; lastWrongAt = -Infinity;
  constructor(public settings: Settings, now: number) { this.stats = {startedAt: now, endedAt: null, independentCorrect: 0, wrong: 0, hints: 0, automatic: 0, selections: 0}; this.taskStarted = now; this.setChoices(); }
  get task(): Task { return this.tasks[this.index]; }
  private setChoices(): void {
    const task = this.task;
    // Keep the correct target and one distractor in two-target mode.
    this.visibleChoices = this.settings.targetCount === 2 ? task.choices.filter(c => c === task.answer || c === task.choices.find(x => x !== task.answer)) : [...task.choices];
  }
  thresholds(): [number, number, number] { return this.settings.profile === 'learning' ? [6000, 12000, 25000] : [10000, 20000, 40000]; }
  select(choice: string, now: number, automatic = false): void {
    if (this.phase !== 'playing' || !this.visibleChoices.includes(choice)) return;
    if (!automatic) this.stats.selections++;
    if (automatic || choice === this.task.answer) {
      this.lastSelection = automatic ? 'auto' : 'correct';
      if (automatic) this.stats.automatic++; else if (this.hintStage === 0 && this.wrongThisTask === 0) this.stats.independentCorrect++;
      this.phase = 'transition'; this.transitionUntil = now + 900 / this.settings.speed;
      return;
    }
    this.lastSelection = 'wrong'; this.lastWrongChoice = choice; this.lastWrongAt = now; this.stats.wrong++; this.wrongThisTask++;
    if (this.wrongThisTask === 1) this.raiseHint(1);
    if (this.wrongThisTask >= 2) { this.raiseHint(2); this.visibleChoices = [this.task.answer]; }
  }
  private raiseHint(stage: number): void { if (stage > this.hintStage) { this.stats.hints += stage - this.hintStage; this.hintStage = stage; } }
  tick(now: number): void {
    if (this.phase === 'transition' && now >= this.transitionUntil) {
      this.index++;
      if (this.index === this.tasks.length) { this.phase = 'finished'; this.stats.endedAt = now; return; }
      this.phase = 'playing'; this.taskStarted = now; this.wrongThisTask = 0; this.hintStage = 0; this.lastSelection = null; this.lastWrongChoice = null; this.lastWrongAt = -Infinity; this.setChoices();
    }
    if (this.phase !== 'playing') return;
    const [repeat, highlight, auto] = this.thresholds();
    const elapsed = now - this.taskStarted;
    if (elapsed >= auto) { this.raiseHint(2); this.select(this.task.answer, now, true); }
    else if (elapsed >= highlight) this.raiseHint(2);
    else if (elapsed >= repeat) this.raiseHint(1);
  }
}
