import Phaser from 'phaser';
import {GameEngine} from './core/engine';
import {targetFeedback} from './core/feedback';
import {instructionSvg} from './core/instruction';
import {DwellInput, SwitchInput} from './core/input';
import {defaults, loadSettings, normalizeSettings, saveSettings, type Profile, type Settings} from './core/settings';
import {strings} from './core/strings';
import {GazeTracker} from './gaze';
import './style.css';

const root = document.querySelector<HTMLDivElement>('#app')!;
root.innerHTML = `<div id="game"></div><div id="ui"></div>`;
const ui = document.querySelector<HTMLDivElement>('#ui')!;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let initialProfile: Profile = 'learning';
try { if (JSON.parse(localStorage.getItem('svetlyachok-settings') || '{}').profile === 'movement') initialProfile = 'movement'; } catch { /* ignore corrupt settings */ }
let settings: Settings = loadSettings(initialProfile, reducedMotion);
let engine: GameEngine | null = null;
let gaze: GazeTracker | null = null;
let input: DwellInput | SwitchInput = new DwellInput('pointer', 1000);
let hoverChoice: string | null = null;
let lostFace = false;
let panelOpen = false;
let cornerStart = 0;
let spokenIndex = -1;
let lastRepeatStage = 0;
let activeScene: ForestScene | null = null;
const now = () => performance.now();
const profileLabel = (p: Profile) => p === 'movement' ? 'Движение' : 'Обучение';
function useInput(): void { input = settings.source === 'switch' ? new SwitchInput(1800 / settings.speed) : new DwellInput(settings.source, settings.dwellMs); hoverChoice = null; }
function speak(text: string): void {
  if (!('speechSynthesis' in window) || settings.volume === 0) return;
  const voice = speechSynthesis.getVoices().find(v => v.lang.toLowerCase().startsWith('ru') && v.localService);
  if (!voice) return;
  speechSynthesis.cancel(); const utterance = new SpeechSynthesisUtterance(text); utterance.voice = voice; utterance.lang = 'ru-RU'; utterance.volume = settings.volume; utterance.rate = 0.85; speechSynthesis.speak(utterance);
}
function taskText(): string { return !engine ? '' : engine.task.kind === 'lamp' ? strings.lamp : strings[engine.task.answer as 'red'|'blue'|'yellow']; }
function renderSetup(): void {
  panelOpen = false; engine = null; gaze?.stop(); gaze = null; spokenIndex = -1;
  ui.innerHTML = `<section class="overlay setup"><h1>✨ ${strings.title}</h1><p>Помоги Луми вернуть свет в лес. Выбирай большие картинки — мишка пойдёт за ним сам.</p><h2>Настройка взрослого</h2><label>Профиль <select id="profile"><option value="learning">Обучение</option><option value="movement">Движение</option></select></label><p class="small">Обучение: касание, две цели, ранние подсказки. Движение: взгляд, три цели, одна кнопка как запасной ввод.</p><button id="start">${strings.start}</button><p class="small">Взгляд экспериментален. Камера включается только после отдельного согласия. Esc открывает панель взрослого.</p></section>`;
  const profile = ui.querySelector<HTMLSelectElement>('#profile')!;
  profile.value = settings.profile;
  profile.onchange = () => { settings = loadSettings(profile.value as Profile, matchMedia('(prefers-reduced-motion: reduce)').matches); };
  ui.querySelector<HTMLButtonElement>('#start')!.onclick = () => startGame();
}
async function startGame(): Promise<void> {
  engine = new GameEngine(settings, now()); saveSettings(settings); useInput(); spokenIndex = -1; lastRepeatStage = 0;
  ui.innerHTML = `<div id="adult-corner" title="Удерживайте 3 секунды, чтобы открыть панель взрослого">⚙</div><div id="caption" aria-live="polite"></div><div id="face-warning" hidden>${strings.noFace} <button id="fallback">Одна кнопка</button></div><button id="switch-button" hidden aria-label="Выбрать подсвеченную цель">Выбрать</button>`;
  const corner = ui.querySelector<HTMLElement>('#adult-corner')!;
  corner.onpointerdown = () => { cornerStart = now(); }; corner.onpointerup = () => { if (now() - cornerStart >= 3000) openPanel(); cornerStart = 0; };
  ui.querySelector<HTMLButtonElement>('#switch-button')!.onclick = selectSwitch;
  ui.querySelector<HTMLButtonElement>('#fallback')!.onclick = () => { settings.source = 'switch'; saveSettings(settings); gaze?.stop(); gaze = null; lostFace = false; useInput(); syncHud(); };
  if (settings.source === 'gaze') await beginGaze();
  syncHud();
}
function syncHud(): void {
  document.body.classList.toggle('calm-mode', settings.calm);
  const switchButton = ui.querySelector<HTMLButtonElement>('#switch-button'); if (switchButton) switchButton.hidden = settings.source !== 'switch';
  const faceWarning = ui.querySelector<HTMLElement>('#face-warning'); if (faceWarning) faceWarning.hidden = !lostFace;
  const caption = ui.querySelector<HTMLElement>('#caption');
  if (caption && engine) {
    if (engine.phase === 'finished') { caption.textContent = strings.finish; delete caption.dataset.taskId; }
    else if (caption.dataset.taskId !== engine.task.id) {
      caption.innerHTML = `${instructionSvg(engine.task)}<span class="instruction-text">${taskText()}</span>`;
      caption.dataset.taskId = engine.task.id;
    }
  }
}
function remindInstruction(): void {
  const caption = ui.querySelector<HTMLElement>('#caption');
  if (!caption) return;
  caption.classList.remove('instruction-remind');
  void caption.offsetWidth;
  caption.classList.add('instruction-remind');
  window.setTimeout(() => caption.classList.remove('instruction-remind'), 850);
}
function selectSwitch(): void { if (!engine || engine.phase !== 'playing' || !(input instanceof SwitchInput)) return; const choices = engine.visibleChoices; engine.select(choices[input.index % choices.length], now()); }
function openPanel(): void {
  if (!engine || panelOpen) return; panelOpen = true;
  const panel = document.createElement('section'); panel.id = 'panel'; panel.className = 'overlay panel';
  panel.innerHTML = `<h2>Панель взрослого</h2><label>Ввод <select id="source"><option value="pointer">Касание / мышь</option><option value="switch">Одна кнопка</option><option value="gaze">Взгляд (экспериментально)</option></select></label><label>Удержание: <output id="dwell-value"></output><input id="dwell" type="range" min="500" max="3000" step="100"></label><label>Число целей <select id="count"><option value="2">2</option><option value="3">3</option></select></label><label>Скорость <input id="speed" type="range" min="0.5" max="1.5" step="0.1"></label><label>Громкость <input id="volume" type="range" min="0" max="1" step="0.1"></label><label><input id="calm" type="checkbox"> Спокойный режим</label><div class="actions"><button id="close">Продолжить</button><button id="restart">Новая игра</button></div><p class="small">Панель можно открыть клавишей Esc или удержанием ⚙ 3 секунды.</p>`;
  ui.append(panel);
  const q = <T extends HTMLElement>(s: string) => panel.querySelector<T>(s)!;
  q<HTMLSelectElement>('#source').value = settings.source; q<HTMLInputElement>('#dwell').value = String(settings.dwellMs); q<HTMLOutputElement>('#dwell-value').value = `${settings.dwellMs} мс`;
  q<HTMLSelectElement>('#count').value = String(settings.targetCount); q<HTMLInputElement>('#speed').value = String(settings.speed); q<HTMLInputElement>('#volume').value = String(settings.volume); q<HTMLInputElement>('#calm').checked = settings.calm;
  q<HTMLInputElement>('#dwell').oninput = () => { q<HTMLOutputElement>('#dwell-value').value = `${q<HTMLInputElement>('#dwell').value} мс`; };
  q<HTMLButtonElement>('#close').onclick = async () => {
    const previous = settings.source;
    settings = normalizeSettings({source: q<HTMLSelectElement>('#source').value as Settings['source'], dwellMs: Number(q<HTMLInputElement>('#dwell').value), targetCount: Number(q<HTMLSelectElement>('#count').value) as 2|3, speed: Number(q<HTMLInputElement>('#speed').value), volume: Number(q<HTMLInputElement>('#volume').value), calm: q<HTMLInputElement>('#calm').checked}, settings.profile);
    saveSettings(settings); if (engine) { engine.settings = settings; if (engine.phase === 'playing') engine.visibleChoices = engine.wrongThisTask >= 2 ? [engine.task.answer] : settings.targetCount === 2 ? engine.task.choices.filter(c => c === engine!.task.answer || c === engine!.task.choices.find(x => x !== engine!.task.answer)) : [...engine.task.choices]; }
    panel.remove(); panelOpen = false; if (previous === 'gaze' && settings.source !== 'gaze') { gaze?.stop(); gaze = null; lostFace = false; }
    useInput(); if (settings.source === 'gaze' && !gaze) await beginGaze(); syncHud();
  };
  q<HTMLButtonElement>('#restart').onclick = () => renderSetup();
}
async function beginGaze(): Promise<void> {
  const consent = document.createElement('section'); consent.className = 'overlay consent';
  consent.innerHTML = `<h2>Взгляд — экспериментально</h2><p>${strings.gazePrivacy}</p><button id="allow">Включить камеру</button><button id="skip">Без камеры</button>`; ui.append(consent);
  const fallback = () => { settings.source = 'switch'; saveSettings(settings); useInput(); consent.remove(); resumeFromOnboarding(); syncHud(); };
  consent.querySelector<HTMLButtonElement>('#skip')!.onclick = fallback;
  consent.querySelector<HTMLButtonElement>('#allow')!.onclick = async () => {
    consent.innerHTML = '<p>Подключаем камеру…</p>';
    try { gaze = new GazeTracker(); await gaze.start(); consent.remove(); await calibrate(); }
    catch { gaze?.stop(); gaze = null; fallback(); }
  };
}
function resumeFromOnboarding(): void { if (engine) { engine.taskStarted = now(); engine.stats.startedAt = engine.taskStarted; } }
async function calibrate(): Promise<void> {
  if (!gaze) return;
  const box = document.createElement('section'); box.className = 'overlay calibration'; ui.append(box);
  let stage = 0; let started = now(); const names = ['слева', 'в центре', 'справа'];
  const draw = () => { box.innerHTML = `<h2>Калибровка взгляда</h2><p>Посмотрите на Луми ${names[stage]}.</p><div class="cal-target" style="left:${[15,45,75][stage]}%">✨</div><button id="retry">Повторить</button><button id="skip">Пропустить</button>`; box.querySelector<HTMLButtonElement>('#skip')!.onclick = () => { box.remove(); resumeFromOnboarding(); }; box.querySelector<HTMLButtonElement>('#retry')!.onclick = () => { stage = 0; started = now(); gaze?.resetCalibration(); draw(); }; };
  const timer = window.setInterval(() => {
    if (!box.isConnected) { clearInterval(timer); return; }
    gaze?.update(now()); gaze?.sample(stage);
    if (now() - started >= 20000) { box.remove(); resumeFromOnboarding(); clearInterval(timer); return; }
    if (now() - started >= (stage + 1) * 5000) {
      if (stage < 2) { stage++; draw(); }
      else { const success = gaze?.finishCalibration(); box.remove(); resumeFromOnboarding(); clearInterval(timer); if (!success) { gaze?.stop(); gaze = null; settings.source = 'switch'; useInput(); syncHud(); } }
    }
  }, 100);
}
class ForestScene extends Phaser.Scene {
  private art!: Phaser.GameObjects.Graphics; private labels: Phaser.GameObjects.Text[] = []; private pointerX = -1; private pointerY = -1; private lastTask = -1; private lastHint = -1;
  constructor() { super('forest'); }
  create(): void {
    activeScene = this; this.art = this.add.graphics();
    for (let i = 0; i < 5; i++) this.labels.push(this.add.text(0,0,'',{fontFamily:'Arial, sans-serif',fontSize:'30px',color:'#f9f8e9',align:'center'}).setOrigin(0.5));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => { this.pointerX = p.x; this.pointerY = p.y; });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => { if (!engine || settings.source !== 'pointer' || panelOpen || !p.wasTouch || !(input instanceof DwellInput)) return; const choice = this.choiceAt(p.x,p.y); if (choice && input.activate(choice,now())) engine.select(choice, now()); });
    this.input.on('gameout', () => { this.pointerX = -1; this.pointerY = -1; });
  }
  private choiceAt(x: number, y: number): string | null {
    if (!engine || engine.phase !== 'playing') return null; const w = this.scale.width, h = this.scale.height, choices = engine.visibleChoices; const boxW = w * (choices.length === 2 ? 0.30 : 0.24), gap = w * (choices.length === 2 ? 0.12 : 0.07), total = choices.length * boxW + (choices.length - 1) * gap, left = (w-total)/2;
    if (y < h*0.51 || y > h*0.85) return null;
    for (let i=0;i<choices.length;i++) if (x >= left + i*(boxW+gap) && x <= left+i*(boxW+gap)+boxW) return choices[i];
    return null;
  }
  update(): void {
    const t = now(); if (engine && !document.querySelector('.consent,.calibration')) {
      engine.tick(t);
      if (engine.phase === 'playing' && engine.index !== this.lastTask) { this.lastTask = engine.index; this.lastHint = 0; spokenIndex = engine.index; speak(taskText()); syncHud(); }
      if (engine.phase === 'playing' && engine.hintStage !== this.lastHint) { if (engine.hintStage === 1) { if (spokenIndex === engine.index) speak(taskText()); remindInstruction(); } this.lastHint = engine.hintStage; }
      if (engine.phase === 'finished' && this.lastTask !== -2) { this.lastTask = -2; syncHud(); showFinal(); }
      if (engine.phase === 'playing' && !panelOpen) {
        if (settings.source === 'pointer' && input instanceof DwellInput) { hoverChoice = this.choiceAt(this.pointerX,this.pointerY); const selected = input.hover(hoverChoice,t); if (selected) engine.select(selected,t); }
        if (settings.source === 'switch' && input instanceof SwitchInput) input.hover(null,t);
        if (settings.source === 'gaze' && gaze && input instanceof DwellInput) {
          const state = gaze.update(t); const wasLost = lostFace; lostFace = !state.faceVisible; const choice = state.zone === null ? null : engine.visibleChoices[Math.min(state.zone,engine.visibleChoices.length-1)];
          hoverChoice = choice; const selected = input.hover(choice,t); if (selected) engine.select(selected,t); if (wasLost !== lostFace) syncHud();
        }
      }
    }
    this.draw(t);
  }
  private draw(t: number): void {
    const g = this.art, w = this.scale.width, h = this.scale.height; g.clear();
    const calm = settings.calm; g.fillGradientStyle(calm ? 0x1d3433:0x173c46, calm ? 0x1d3433:0x173c46,0x31504a,0x31504a).fillRect(0,0,w,h);
    g.fillStyle(calm ? 0x385a4d:0x256044).fillEllipse(w/2,h*0.92,w*1.3,h*0.42);
    for (let i=0;i<7;i++) { const x=w*(i+0.3)/7; g.fillStyle(0x1b4038).fillRect(x,h*0.16,w*0.025,h*0.6); g.fillStyle(calm?0x31594c:0x26714b).fillCircle(x,h*0.21,w*0.065); }
    const lit = engine ? Math.min(engine.index,5) : 0;
    for (let i=0;i<5;i++) {
      const x=w*(i+1)/6; g.lineStyle(3,0x73594a).lineBetween(x,h*0.36,x,h*0.47); g.fillStyle(i<lit ? 0xffdc6b:0x8b8d72).fillCircle(x,h*0.48,w*0.017);
      if (i<lit) { const ay=h*0.30; g.fillStyle(i%2?0x9b8b73:0xb38662).fillCircle(x,ay,w*0.024).fillCircle(x-w*0.017,ay-w*0.017,w*0.01).fillCircle(x+w*0.017,ay-w*0.017,w*0.01); g.fillStyle(0x203b35).fillCircle(x-w*0.008,ay,w*0.0025).fillCircle(x+w*0.008,ay,w*0.0025); if (engine?.phase==='finished') { const wave=calm?0:Math.sin(t/600)*h*0.015; g.lineStyle(3,0xb38662).lineBetween(x+w*0.018,ay+h*0.02,x+w*0.038,ay-h*0.008+wave); } }
    }
    const lumiX=w*(0.18+Math.min(engine?.index??0,9)*0.065), lumiY=h*(0.40+(calm||lostFace?0:Math.sin(t/800)*0.012));
    g.fillStyle(0xffe99b,0.22).fillCircle(lumiX,lumiY,w*0.045); g.fillStyle(0xffde69).fillCircle(lumiX,lumiY,w*0.018);
    g.fillStyle(0x986642).fillEllipse(lumiX-w*0.08,h*0.73,w*0.11,h*0.14).fillCircle(lumiX-w*0.08,h*0.64,w*0.052); g.fillCircle(lumiX-w*0.115,h*0.6,w*0.018).fillCircle(lumiX-w*0.045,h*0.6,w*0.018);
    for (const label of this.labels) label.setVisible(false);
    if (!engine) return;
    if (engine.phase === 'finished') { this.labels[0].setText('✨ Лес снова светится! ✨').setPosition(w/2,h*0.45).setVisible(true); return; }
    if (engine.phase !== 'playing') return;
    const choices = engine.visibleChoices, boxW=w*(choices.length===2?0.30:0.24), gap=w*(choices.length===2?0.12:0.07), total=choices.length*boxW+(choices.length-1)*gap, left=(w-total)/2, y=h*0.55, boxH=h*0.26;
    choices.forEach((choice,i) => {
      const feedback=targetFeedback(engine!,choice,t), x=left+i*(boxW+gap)+feedback.shakeX, highlighted=feedback.highlight, selected=(settings.source==='switch' && input instanceof SwitchInput && i===input.index%choices.length)||hoverChoice===choice;
      g.fillStyle(highlighted?0x726c35:selected?0x416966:0x294e4b).fillRoundedRect(x,y,boxW,boxH,24);
      g.lineStyle(highlighted?6:3,highlighted?0xffe58c:0xb5cfb4).strokeRoundedRect(x,y,boxW,boxH,24);
      const cx=x+boxW/2, cy=y+boxH*0.46, r=Math.min(boxW,boxH)*0.22;
      if (choice==='lamp') { g.fillStyle(0xffd671).fillCircle(cx,cy,r); g.fillStyle(0x8c6347).fillRect(cx-r*0.55,cy+r*0.5,r*1.1,r*0.3); }
      else if (choice==='leaf') { g.fillStyle(0x8aba78).fillEllipse(cx,cy,r*1.6,r*0.9); }
      else if (choice==='star'||choice==='yellow') { g.fillStyle(0xffd967).fillPoints(this.star(cx,cy,r),true); }
      else if (choice==='red') { g.fillStyle(0xea8177).fillCircle(cx,cy,r); g.fillStyle(0x8bbb78).fillEllipse(cx+r*0.3,cy-r*0.9,r*0.6,r*0.28); }
      else { g.fillStyle(0x83b9dc).fillCircle(cx,cy,r); }
      const names: Record<string,string>={lamp:'Фонарь',leaf:'Лист',star:'Звезда',red:'Яблоко',blue:'Круг',yellow:'Звезда'};
      this.labels[i].setText(names[choice]).setFontSize(Math.max(16,Math.min(30,w*0.027))).setPosition(cx,y+boxH*0.83).setVisible(true);
      if (selected && input instanceof DwellInput && input.progress()>0) g.lineStyle(7,0xffe69e).beginPath().arc(cx,cy,r*1.45,-Math.PI/2,-Math.PI/2+Math.PI*2*input.progress()).strokePath();
    });
  }
  private star(x:number,y:number,r:number): Phaser.Types.Math.Vector2Like[] { const points=[]; for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,rad=i%2?r*0.48:r;points.push({x:x+Math.cos(a)*rad,y:y+Math.sin(a)*rad});} return points; }
}
function showFinal(): void {
  if (!engine) return; const s=engine.stats;
  const section=document.createElement('section'); section.className='overlay final';
  section.innerHTML=`<h1>✨ ${strings.finish}</h1><p>Игра завершилась спокойно.</p><h2>Для взрослого</h2><p>Самостоятельные верные выборы: ${s.independentCorrect}<br>Неверные выборы: ${s.wrong}<br>Подсказки: ${s.hints}<br>Автоматические шаги: ${s.automatic}<br>Всего выборов: ${s.selections}<br>Время: ${Math.round(((s.endedAt??now())-s.startedAt)/1000)} с</p><button id="again">Начать заново</button>`;
  ui.append(section); section.querySelector<HTMLButtonElement>('#again')!.onclick=()=>{section.remove(); renderSetup();};
}
window.addEventListener('keydown', e => { if (e.key==='Escape') { e.preventDefault(); if (panelOpen) document.querySelector<HTMLButtonElement>('#close')?.click(); else openPanel(); } if ((e.key===' ' || e.key==='Enter') && settings.source==='switch' && !panelOpen) { e.preventDefault(); selectSwitch(); } });
new Phaser.Game({type: Phaser.AUTO, parent:'game', backgroundColor:'#173c46', scale:{mode:Phaser.Scale.RESIZE,width:innerWidth,height:innerHeight}, scene:[ForestScene], render:{antialias:true}, input:{activePointers:3}});
void activeScene;
renderSetup();
