import catalog from './tasks.json';
import type {Settings} from './settings';
export type Shape = 'circle'|'square'|'triangle'|'star'|'oval'|'diamond'|'apple'|'pear'|'mushroom'|'flower';
export type Color = 'red'|'blue'|'yellow'|'green'|'purple';
export type Phase = 'playing'|'transition'|'paused'|'exited';
export interface Task { id: string; kind: 'education'; request: {shape: Shape; color: Color}; answer: string; choices: string[] }
export interface Stats { startedAt: number; endedAt: number | null; rounds: number; independent: number; helped: number; automatic: number; wrong: number; hints: number; selections: number }
export const colors: Record<Color,string> = {red:'#ed8177',blue:'#83b9dc',yellow:'#ffdc70',green:'#93c985',purple:'#bd9cdb'};
export const itemId = (shape: Shape, color: Color) => `${color}-${shape}`;
export function parseItem(id: string): {shape: Shape; color: Color} { const [color,shape]=id.split('-'); return {shape:shape as Shape,color:color as Color}; }
export class RoundGenerator {
  private state: number; private previous: Task | null = null; private previousPosition = -1; private count = 0; private shapeOrder:Shape[];
  constructor(seed = 123456789) {
    this.state = seed >>> 0 || 1;
    this.shapeOrder=[...(catalog.shapes as Shape[])];
    for(let i=this.shapeOrder.length-1;i>0;i--){const j=Math.floor(this.random()*(i+1));[this.shapeOrder[i],this.shapeOrder[j]]=[this.shapeOrder[j],this.shapeOrder[i]];}
  }
  private random(): number { this.state = (Math.imul(1664525,this.state) + 1013904223) >>> 0; return this.state / 4294967296; }
  private pick<T>(items: T[]): T { return items[Math.floor(this.random()*items.length)]; }
  next(targetCount: 2|3): Task {
    const shapes = catalog.shapes as Shape[], palette = catalog.colors as Color[];
    const shape = this.shapeOrder[this.count%this.shapeOrder.length];
    const color = this.pick(palette.filter(c => c !== this.previous?.request.color));
    const answer = itemId(shape,color);
    const otherShape = this.pick(shapes.filter(s => s !== shape));
    const otherColor = this.pick(palette.filter(c => c !== color));
    const distractors = this.count % 2 === 0 ? [itemId(otherShape,color),itemId(shape,otherColor)] : [itemId(shape,otherColor),itemId(otherShape,color)];
    const options = distractors.slice(0,targetCount-1);
    const position = this.previousPosition < 0 ? Math.floor(this.random()*targetCount) : (this.previousPosition + 1 + Math.floor(this.random()*(targetCount-1))) % targetCount;
    this.previousPosition = position;
    options.splice(position,0,answer);
    const task: Task = {id:`round-${++this.count}`,kind:'education',request:{shape,color},answer,choices:options};
    this.previous = task;
    return task;
  }
}
export class GameEngine {
  readonly stats: Stats; readonly generator: RoundGenerator;
  task: Task; index = 0; phase: Phase = 'playing'; taskStarted: number; transitionUntil = 0; pausedAt = 0; private pausedFrom:'playing'|'transition'='playing';
  wrongThisTask = 0; hintStage = 0; visibleChoices: string[]; lastSelection: 'correct'|'wrong'|'auto'|null = null;
  lastWrongChoice: string|null = null; lastWrongAt = -Infinity;
  constructor(public settings: Settings, now: number, seed = 123456789) {
    this.generator = new RoundGenerator(seed); this.task = this.generator.next(settings.targetCount); this.visibleChoices = [...this.task.choices]; this.taskStarted = now;
    this.stats = {startedAt:now,endedAt:null,rounds:0,independent:0,helped:0,automatic:0,wrong:0,hints:0,selections:0};
  }
  thresholds(): [number,number,number] { return this.settings.profile === 'learning' ? [8000,16000,50000] : [12000,24000,60000]; }
  updateSettings(settings: Settings): void {
    this.settings = settings;
    if (this.phase === 'playing' && this.wrongThisTask < 2 && this.visibleChoices.length !== settings.targetCount) {
      const choices = [...this.visibleChoices];
      if (settings.targetCount === 2) this.visibleChoices = [this.task.answer, choices.find(c => c !== this.task.answer)!];
      else {
        const {shape,color} = this.task.request;
        const extra = itemId((catalog.shapes as Shape[]).find(s => s !== shape && !choices.includes(itemId(s,color)))!,color);
        this.visibleChoices = [...choices,extra];
      }
      this.task.choices = [...this.visibleChoices];
    }
  }
  private raiseHint(stage: number): void { if (stage > this.hintStage) { this.stats.hints += stage-this.hintStage; this.hintStage = stage; } }
  select(choice: string, now: number, automatic = false): void {
    if (this.phase !== 'playing' || !this.visibleChoices.includes(choice)) return;
    if (!automatic) this.stats.selections++;
    if (automatic || choice === this.task.answer) {
      this.lastSelection = automatic ? 'auto' : 'correct';
      if (automatic) this.stats.automatic++;
      else if (this.hintStage === 0 && this.wrongThisTask === 0) this.stats.independent++;
      else this.stats.helped++;
      this.stats.rounds++;
      this.phase = 'transition'; this.transitionUntil = now + Math.max(950,950/this.settings.speed);
      return;
    }
    this.lastSelection = 'wrong'; this.lastWrongChoice = choice; this.lastWrongAt = now; this.stats.wrong++; this.wrongThisTask++;
    if (this.wrongThisTask === 1) this.raiseHint(1);
    if (this.wrongThisTask >= 2) { this.raiseHint(2); this.visibleChoices = [this.task.answer]; }
  }
  tick(now: number): void {
    if (this.phase === 'transition' && now >= this.transitionUntil) {
      this.index++; this.task = this.generator.next(this.settings.targetCount); this.visibleChoices = [...this.task.choices]; this.phase = 'playing'; this.taskStarted = now;
      this.wrongThisTask = 0; this.hintStage = 0; this.lastSelection = null; this.lastWrongChoice = null; this.lastWrongAt = -Infinity;
    }
    if (this.phase !== 'playing') return;
    const [repeat,highlight,auto] = this.thresholds(), elapsed = now-this.taskStarted;
    if (elapsed >= auto) { this.raiseHint(2); this.select(this.task.answer,now,true); }
    else if (elapsed >= highlight) this.raiseHint(2);
    else if (elapsed >= repeat) this.raiseHint(1);
  }
  pause(now: number): void { if (this.phase === 'playing' || this.phase === 'transition') { this.pausedFrom=this.phase; this.pausedAt = now; this.phase = 'paused'; } }
  resume(now: number): void { if (this.phase === 'paused') { const delta=now-this.pausedAt; this.taskStarted+=delta; this.transitionUntil+=delta; this.phase=this.pausedFrom; } }
  exit(now: number): void { if (this.phase !== 'exited') { this.stats.endedAt=now; this.phase='exited'; } }
}
