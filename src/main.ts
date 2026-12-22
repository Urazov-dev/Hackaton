import Phaser from 'phaser';
import {GameEngine,colors,parseItem,type Shape,type Color} from './core/engine';
import {targetFeedback} from './core/feedback';
import {instructionSvg} from './core/instruction';
import {TREE_ANCHORS,choiceRects,journeyPosition,sceneTransform,sourcePoint,targetRectAt,treePoint,type Point} from './core/layout';
import {DwellInput,SwitchInput} from './core/input';
import {defaults,loadSettings,normalizeSettings,saveSettings,type Profile,type Settings,type Source} from './core/settings';
import {strings} from './core/strings';
import {CalibrationFlow,GazeTracker,type Observation} from './gaze';
import './style.css';

const root=document.querySelector<HTMLDivElement>('#app')!;
root.innerHTML='<div id="game"></div><div id="ui"></div>';
const ui=document.querySelector<HTMLDivElement>('#ui')!;
const now=()=>performance.now();
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let initialProfile:Profile='learning';
try {if(JSON.parse(localStorage.getItem('svetlyachok-settings')||'{}').profile==='movement')initialProfile='movement';}catch{/* ignore invalid settings */}
let settings:Settings=loadSettings(initialProfile,reduced);
let engine:GameEngine|null=null;
let input:DwellInput|SwitchInput=new DwellInput('pointer',settings.dwellMs);
let gaze:GazeTracker|null=null;
let calibration:CalibrationFlow|null=null;
let calibrationTrial:DwellInput|null=null,trialSelected=false,cameraRequest=0;
let lastObservation:Observation|null=null;
let mode:'setup'|'camera-prep'|'camera-loading'|'calibration'|'camera-error'|'playing'|'paused'='setup';
let panelOpen=false,hoverChoice:string|null=null,lostFace=false,cornerDown=0,lastTaskId='',lastHint=0,lastCalKey='',lastCalUi=0;
const zoneName=(zone:number|null)=>zone===null?'None':['Left','Center','Right'][zone];
const itemText=()=>engine?strings.instruction(engine.task.request.color,engine.task.request.shape):'';
function speak(text:string):void {
  if(!('speechSynthesis'in window)||settings.volume===0)return;
  const voice=speechSynthesis.getVoices().find(v=>v.localService&&v.lang.toLowerCase().startsWith('en'));
  if(!voice)return;
  speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance(text);
  utterance.voice=voice;utterance.lang=voice.lang;utterance.volume=settings.volume;utterance.rate=0.85;speechSynthesis.speak(utterance);
}
function useInput():void {input=settings.source==='switch'?new SwitchInput(2200/settings.speed):new DwellInput(settings.source,settings.dwellMs);input.reset(now());hoverChoice=null;}
function renderSetup():void {
  cameraRequest++;gaze?.stop();gaze=null;calibration=null;calibrationTrial=null;lastObservation=null;engine=null;mode='setup';panelOpen=false;lostFace=false;lastTaskId='';
  ui.innerHTML=`<section class="overlay setup"><h1>✨ ${strings.title}</h1><p>Help Bear learn shapes and colors with Lumi. There is no score or losing.</p><h2>Adult setup</h2><label>Profile <select id="profile"><option value="learning">Learning: touch or mouse</option><option value="movement">Movement: experimental gaze</option></select></label><p class="small">Learning starts with two targets and earlier help. Movement starts with three targets and offers one-button fallback.</p><button id="start">Start learning</button><p class="small">Gaze needs separate camera permission. Press Esc during play to pause and open adult settings.</p></section>`;
  const profile=ui.querySelector<HTMLSelectElement>('#profile')!;profile.value=settings.profile;
  profile.onchange=()=>{settings=loadSettings(profile.value as Profile,reduced);};
  ui.querySelector<HTMLButtonElement>('#start')!.onclick=()=>{saveSettings(settings);if(settings.source==='gaze')showGazePrep();else enterPlay();};
}
function createHud():void {
  ui.innerHTML=`<button id="adult-corner" aria-label="Open adult settings" title="Hold for 3 seconds">⚙</button><div id="caption" aria-live="polite"></div><div id="gaze-diagnostics" hidden></div><div id="face-warning" hidden><span id="face-message"></span><div><button id="use-pointer">Use touch</button><button id="use-switch">Use one button</button></div></div><button id="switch-button" hidden aria-label="Choose highlighted target">Choose</button>`;
  const corner=ui.querySelector<HTMLButtonElement>('#adult-corner')!;
  corner.onpointerdown=()=>{cornerDown=now();};corner.onpointerup=()=>{if(now()-cornerDown>=3000)openPanel();cornerDown=0;};
  ui.querySelector<HTMLButtonElement>('#switch-button')!.onclick=selectSwitch;
  ui.querySelector<HTMLButtonElement>('#use-pointer')!.onclick=()=>switchSource('pointer');
  ui.querySelector<HTMLButtonElement>('#use-switch')!.onclick=()=>switchSource('switch');
}
function enterPlay():void {
  document.querySelector('.gaze-overlay')?.remove();
  if(!engine){engine=new GameEngine(settings,now(),Date.now());createHud();lastTaskId='';}
  else engine.resume(now());
  mode='playing';useInput();syncHud();
}
function switchSource(source:Source):void {
  if(source!=='gaze'){cameraRequest++;gaze?.stop();gaze=null;calibration=null;calibrationTrial=null;lastObservation=null;lostFace=false;}
  settings.source=source;saveSettings(settings);enterPlay();
}
function syncHud():void {
  document.body.classList.toggle('calm-mode',settings.calm);
  const button=ui.querySelector<HTMLButtonElement>('#switch-button');if(button)button.hidden=settings.source!=='switch';
  const warning=ui.querySelector<HTMLElement>('#face-warning');if(warning)warning.hidden=!lostFace;
  const message=ui.querySelector<HTMLElement>('#face-message');if(message)message.textContent=lastObservation?.quality==='error'?lastObservation.message:strings.noFace;
  const diagnostics=ui.querySelector<HTMLElement>('#gaze-diagnostics');
  if(diagnostics){diagnostics.hidden=settings.source!=='gaze';if(settings.source==='gaze')diagnostics.textContent=`Camera: ${gaze?.state??'off'} · Face: ${lastObservation?.face?'visible':'not visible'} · Measurement: ${lastObservation?.quality??'waiting'} · Zone: ${zoneName(lastObservation?.zone??null)}`;}
  const caption=ui.querySelector<HTMLElement>('#caption');
  if(caption&&engine&&caption.dataset.taskId!==engine.task.id){caption.innerHTML=`${instructionSvg(engine.task)}<span class="instruction-text">${itemText()}</span>`;caption.dataset.taskId=engine.task.id;}
}
function remindInstruction():void {
  const caption=ui.querySelector<HTMLElement>('#caption');if(!caption)return;
  caption.classList.remove('instruction-remind');void caption.offsetWidth;caption.classList.add('instruction-remind');
  window.setTimeout(()=>caption.classList.remove('instruction-remind'),850);
}
function selectChoice(choice:string,t:number):void {
  if(!engine||mode!=='playing')return;
  engine.select(choice,t);if(engine.phase==='transition')input.reset(t);
}
function selectSwitch():void {
  if(!engine||mode!=='playing'||!(input instanceof SwitchInput))return;
  const choices=engine.visibleChoices,choice=choices[input.index%choices.length],t=now();
  if(input.activate(choice,t))selectChoice(choice,t);
}
function statsHtml():string {
  const s=engine?.stats;if(!s)return '';
  return `<p class="small">Rounds: ${s.rounds} · Independent: ${s.independent} · Helped: ${s.helped} · Automatic: ${s.automatic}<br>Wrong choices: ${s.wrong} · Hints: ${s.hints} · Choices: ${s.selections}</p>`;
}
function openPanel():void {
  if(!engine||panelOpen||mode!=='playing')return;
  panelOpen=true;engine.pause(now());mode='paused';input.reset(now());
  const panel=document.createElement('section');panel.id='panel';panel.className='overlay panel';
  panel.innerHTML=`<h2>Adult pause and settings</h2><p>Learning is paused. Session counts stay in memory only.</p>${statsHtml()}<label>Input <select id="source"><option value="pointer">Touch / mouse</option><option value="switch">One button</option><option value="gaze">Gaze (experimental)</option></select></label><label>Dwell <output id="dwell-value"></output><input id="dwell" type="range" min="3000" max="8000" step="250"></label><label>Targets <select id="count"><option value="2">2</option><option value="3">3</option></select></label><label>Speed <input id="speed" type="range" min="0.5" max="1.5" step="0.1"></label><label>Volume <input id="volume" type="range" min="0" max="1" step="0.1"></label><label><input id="calm" type="checkbox"> Calm mode</label><div class="actions"><button id="resume">Resume</button><button id="recalibrate">Restart calibration</button><button id="exit">Exit to setup</button></div>`;
  ui.append(panel);const q=<T extends HTMLElement>(s:string)=>panel.querySelector<T>(s)!;
  q<HTMLSelectElement>('#source').value=settings.source;q<HTMLInputElement>('#dwell').value=String(settings.dwellMs);q<HTMLOutputElement>('#dwell-value').value=`${settings.dwellMs} ms`;
  q<HTMLSelectElement>('#count').value=String(settings.targetCount);q<HTMLInputElement>('#speed').value=String(settings.speed);q<HTMLInputElement>('#volume').value=String(settings.volume);q<HTMLInputElement>('#calm').checked=settings.calm;
  q<HTMLInputElement>('#dwell').oninput=()=>{q<HTMLOutputElement>('#dwell-value').value=`${q<HTMLInputElement>('#dwell').value} ms`;};
  q<HTMLButtonElement>('#resume').onclick=()=>{
    const oldSource=settings.source;
    settings=normalizeSettings({source:q<HTMLSelectElement>('#source').value as Source,dwellMs:Number(q<HTMLInputElement>('#dwell').value),targetCount:Number(q<HTMLSelectElement>('#count').value) as 2|3,speed:Number(q<HTMLInputElement>('#speed').value),volume:Number(q<HTMLInputElement>('#volume').value),calm:q<HTMLInputElement>('#calm').checked},settings.profile,reduced);
    saveSettings(settings);engine?.updateSettings(settings);panel.remove();panelOpen=false;
    if(oldSource==='gaze'&&settings.source!=='gaze'){gaze?.stop();gaze=null;}
    if(settings.source==='gaze'&&(!gaze||gaze.state!=='ready'))showGazePrep();else enterPlay();
  };
  q<HTMLButtonElement>('#exit').onclick=()=>{engine?.exit(now());panel.remove();renderSetup();};
  q<HTMLButtonElement>('#recalibrate').onclick=()=>{panel.remove();panelOpen=false;restartCalibration();};
}
function fallbackButtons():string {return `<div class="actions"><button data-fallback="pointer">Use touch / mouse</button><button data-fallback="switch">Use one button</button><button id="skip-gaze">Skip for now</button></div>`;}
function bindFallback(panel:HTMLElement):void {
  panel.querySelectorAll<HTMLButtonElement>('[data-fallback]').forEach(b=>b.onclick=()=>switchSource(b.dataset.fallback as Source));
  panel.querySelector<HTMLButtonElement>('#skip-gaze')?.addEventListener('click',()=>{calibration?.skip();switchSource('switch');});
}
function prepPicture():string {return `<svg viewBox="0 0 360 125" role="img" aria-label="Face in camera frame, eyes toward a large target" class="prep-picture"><rect x="18" y="10" width="155" height="105" rx="15" fill="none" stroke="#c8dcb9" stroke-width="5"/><circle cx="95" cy="60" r="31" fill="#b5835d"/><circle cx="84" cy="57" r="4" fill="#203b37"/><circle cx="106" cy="57" r="4" fill="#203b37"/><path d="M190 62 H245 M245 62 L231 50 M245 62 L231 74" fill="none" stroke="#ffe59c" stroke-width="6" stroke-linecap="round"/><circle cx="302" cy="62" r="32" fill="#ffe59c"/></svg>`;}
function showGazePrep():void {
  ui.querySelector('#gaze-overlay')?.remove();mode='camera-prep';calibration=null;calibrationTrial=null;trialSelected=false;input.reset(now());
  const panel=document.createElement('section');panel.className='overlay gaze-overlay';panel.id='gaze-overlay';
  const issue=GazeTracker.preflight();
  panel.innerHTML=`<h2>Get ready for gaze</h2>${prepPicture()}<p>Place the camera at eye level. Keep your face in the frame. Use soft light. Look with your eyes at the large target; keep your head still.</p><p class="small">${strings.privacy} No video preview is shown or saved. Calibration takes about 25–40 seconds and then checks all three zones.</p><div class="gaze-status">Camera: ${issue?'unavailable':'off'} · Face: unknown · Measurement: waiting · Zone: unvalidated</div>${issue?`<p class="notice">${issue} Check camera access, then restart calibration.</p>`:'<button id="start-camera">Continue to camera</button>'}<button id="restart-calibration">Restart calibration</button>${fallbackButtons()}`;
  ui.append(panel);bindFallback(panel);
  panel.querySelector<HTMLButtonElement>('#restart-calibration')!.onclick=restartCalibration;
  panel.querySelector<HTMLButtonElement>('#start-camera')?.addEventListener('click',()=>void requestCamera(panel));
}
function restartCalibration():void {
  cameraRequest++;gaze?.stop();gaze=null;calibration=null;calibrationTrial=null;lastObservation=null;lostFace=false;input.reset(now());
  if(engine)engine.pause(now());
  showGazePrep();
}
async function requestCamera(panel:HTMLElement):Promise<void> {
  const request=++cameraRequest;
  mode='camera-loading';panel.innerHTML=`<h2>Camera setup</h2><p id="camera-progress">Requesting camera permission…</p><div id="camera-diagnostics" class="gaze-status">Camera: requesting · Face: unknown · Measurement: waiting · Zone: unvalidated</div><button id="restart-calibration">Restart calibration</button>${fallbackButtons()}`;bindFallback(panel);
  panel.querySelector<HTMLButtonElement>('#restart-calibration')!.onclick=restartCalibration;
  gaze?.stop();const tracker=new GazeTracker();gaze=tracker;
  const statusTimer=window.setInterval(()=>{
    if(!panel.isConnected||mode!=='camera-loading'||request!==cameraRequest){clearInterval(statusTimer);return;}
    const status=tracker.state;
    panel.querySelector<HTMLElement>('#camera-progress')!.textContent=status==='loading'?'Loading bundled model and WASM…':'Waiting for camera permission…';
    panel.querySelector<HTMLElement>('#camera-diagnostics')!.textContent=`Camera: ${status} · Face: unknown · Measurement: waiting · Zone: unvalidated`;
  },100);
  try {
    await tracker.start();
    clearInterval(statusTimer);
    if(request!==cameraRequest||!panel.isConnected||mode!=='camera-loading'){tracker.stop();return;}
    calibration=new CalibrationFlow(now());calibrationTrial=null;trialSelected=false;lastCalKey='';mode='calibration';updateCalibrationUi(now(),true);
  } catch(error) {
    clearInterval(statusTimer);
    if(request!==cameraRequest||!panel.isConnected)return;
    const detail=error instanceof Error?error.message:String(error);
    showCameraError(detail);
  }
}
function showCameraError(message:string):void {
  lastObservation=gaze?.pipeline.failure(now(),message)??null;
  let panel=ui.querySelector<HTMLElement>('#gaze-overlay');
  if(!panel){panel=document.createElement('section');panel.className='overlay gaze-overlay';panel.id='gaze-overlay';ui.append(panel);}
  engine?.pause(now());input.reset(now());mode='camera-error';
  const observed=/Local model or WASM/.test(message)?'The local gaze model or WASM is unavailable. Check the installed files and restart calibration.':/Camera|camera/.test(message)?'Camera is unavailable. Check permission and camera access, then restart calibration.':'Face detection stopped. Restart calibration or use another input.';
  panel.innerHTML=`<h2>Gaze is unavailable</h2><p class="notice">${escapeHtml(observed)}</p><p class="small">${escapeHtml(message)}</p><div class="gaze-status">Camera: error · Face: unknown · Measurement: error · Zone: unvalidated · Step: stopped</div><button id="restart-calibration">Restart calibration</button>${fallbackButtons()}`;
  bindFallback(panel);panel.querySelector<HTMLButtonElement>('#restart-calibration')!.onclick=restartCalibration;
}
function escapeHtml(value:string):string {return value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));}
function updateCalibrationUi(t:number,force=false):void {
  if(!calibration||!gaze)return;
  if(!force&&t-lastCalUi<100)return;lastCalUi=t;
  const panel=ui.querySelector<HTMLElement>('#gaze-overlay');if(!panel)return;
  const flow=calibration,key=`${flow.phase}-${flow.step}-${flow.retries}`;
  if(force||key!==lastCalKey){
    lastCalKey=key;
    const headline=flow.phase==='collect'?'Collect gaze measurements':flow.phase==='validate'?'Check each gaze zone':flow.phase==='complete'?'Gaze check complete':'Measurement needs attention';
    const targets=flow.phase==='collect'||flow.phase==='validate'||flow.phase==='complete'?`<div class="calibration-targets">${['LEFT','CENTER','RIGHT'].map((name,i)=>`<div class="calibration-target ${i===(flow.phase==='complete'?1:flow.step)?'active':''}" data-zone="${i}"><span class="target-orb">✦</span><span>${name}</span></div>`).join('')}</div>`:'';
    panel.innerHTML=`<h2>${headline}</h2><p id="cal-message"></p>${targets}<div class="progress-track"><div id="cal-progress"></div></div><p id="cal-count" class="small"></p><div id="cal-diagnostics" class="gaze-status"></div><div class="actions">${flow.phase==='complete'?'<button id="use-gaze">Start learning with gaze</button>':''}${flow.canRetry?'<button id="retry-step">Repeat this point</button>':''}<button id="restart-calibration">Restart calibration</button></div>${fallbackButtons()}<p class="small">Skip for now uses another input. It never counts as a successful calibration.</p>`;
    bindFallback(panel);
    panel.querySelector<HTMLButtonElement>('#restart-calibration')!.onclick=restartCalibration;
    panel.querySelector<HTMLButtonElement>('#retry-step')?.addEventListener('click',()=>{flow.retry(now());gaze?.resetSignal();updateCalibrationUi(now(),true);});
    panel.querySelector<HTMLButtonElement>('#use-gaze')?.addEventListener('click',()=>{try{gaze?.commitCalibration(flow);switchSource('gaze');}catch(error){showCameraError(String(error));}});
    if(flow.phase==='complete'){gaze.commitCalibration(flow);calibrationTrial=new DwellInput('gaze',settings.dwellMs);calibrationTrial.reset(t);trialSelected=false;}
  }
  panel.querySelector<HTMLElement>('#cal-message')!.textContent=flow.phase==='complete'
    ?`All three gaze zones passed collection and validation. Trial: look at CENTER until the selection progress fills. ${trialSelected?'Center selected in the trial.':'You may also start learning now.'}`
    :flow.phase==='failed'&& !flow.canRetry?`${flow.message} Point repeats are used up. Restart calibration from the beginning or use another input.`
    :flow.message;
  const progress=panel.querySelector<HTMLElement>('#cal-progress')!;progress.style.width=`${Math.round((flow.phase==='complete'?(trialSelected?1:calibrationTrial?.progress()??0):flow.progress)*100)}%`;
  panel.querySelector<HTMLElement>('#cal-count')!.textContent=flow.phase==='complete'?`Trial selection: ${trialSelected?'complete':`${Math.round((calibrationTrial?.progress()??0)*100)}% dwell`}`
    :flow.phase==='collect'||flow.phase==='validate'?`${flow.targetName}: ${flow.settlingAt(t)?'Settle your eyes on the highlighted target, then measurement begins.':`${Math.round(flow.progress*100)}% stable valid time · ${flow.sampleCount} unique frames`} · ${flow.retries}/2 repeats used`:'';
  const obs=lastObservation,zone=flow.provisionalZone(obs?.raw??null);
  panel.querySelector<HTMLElement>('#cal-diagnostics')!.textContent=`Camera: ${gaze.state} · Face: ${obs?.face?'visible':'not visible'} · Measurement: ${obs?.quality??'waiting'} · Zone: ${zone===null?'unvalidated':`${zoneName(zone)} (provisional)`} · Step: ${flow.phase} ${flow.targetName}`;
}
class ForestScene extends Phaser.Scene {
  private art!:Phaser.GameObjects.Graphics;private bg!:Phaser.GameObjects.Image;private labels:Phaser.GameObjects.Text[]=[];private pointerX=-1;private pointerY=-1;private lastWidth=0;private lastHeight=0;
  private heroSource:Point={x:90,y:620};private journey:{taskId:string;from:Point;to:Point;tree:number;start:number}|null=null;
  constructor(){super('forest');}
  preload():void {this.load.image('forest','/assets/background.jpeg');}
  create():void {
    this.bg=this.add.image(0,0,'forest').setDepth(-1);this.art=this.add.graphics();
    for(let i=0;i<3;i++)this.labels.push(this.add.text(0,0,'',{fontFamily:'Arial, sans-serif',fontSize:'24px',color:'#fff9df',align:'center'}).setOrigin(0.5));
    this.input.on('pointermove',(p:Phaser.Input.Pointer)=>{this.pointerX=p.x;this.pointerY=p.y;});
    this.input.on('pointerdown',(p:Phaser.Input.Pointer)=>{if(mode!=='playing'||settings.source!=='pointer'||!p.wasTouch||!(input instanceof DwellInput))return;const choice=this.choiceAt(p.x,p.y),t=now();if(choice&&input.activate(choice,t))selectChoice(choice,t);});
    this.input.on('gameout',()=>{this.pointerX=-1;this.pointerY=-1;input.reset(now());});
  }
  private layout(count:number){return choiceRects(this.scale.width,this.scale.height,count,engine?.index??0);}
  private choiceAt(x:number,y:number):string|null {
    if(!engine||engine.phase!=='playing')return null;
    const choices=engine.visibleChoices,l=this.layout(choices.length).map((r,i)=>({...r,x:r.x+targetFeedback(engine!,choices[i],now()).shakeX}));
    const index=targetRectAt(x,y,l);return index===null?null:choices[index];
  }
  update():void {
    const t=now();
    if(mode==='calibration'&&gaze&&calibration){
      lastObservation=gaze.read(t);
      if(lastObservation.quality==='error'){showCameraError(lastObservation.message);}
      else{
        calibration.feed(lastObservation,t);
        if(calibration.phase==='complete'&&calibrationTrial&&!trialSelected){
          const choice=lastObservation.quality==='good'&&lastObservation.zone===1?'center':null;
          if(choice&&calibrationTrial.hover(choice,t))trialSelected=true;
          else if(!choice)calibrationTrial.reset(t);
        }
        updateCalibrationUi(t);
      }
    }
    if(mode==='playing'&&engine){
      engine.tick(t);
      if(engine.phase==='transition'&&this.journey?.taskId!==engine.task.id){
        const slot=engine.visibleChoices.indexOf(engine.task.answer),rect=this.layout(engine.visibleChoices.length)[slot];
        if(rect)this.journey={taskId:engine.task.id,from:{...this.heroSource},to:{x:TREE_ANCHORS[rect.tree].x,y:TREE_ANCHORS[rect.tree].pathY},tree:rect.tree,start:t};
      }
      if(engine.task.id!==lastTaskId){lastTaskId=engine.task.id;lastHint=0;input.reset(t);hoverChoice=null;syncHud();speak(itemText());}
      if(engine.phase==='playing'&&engine.hintStage!==lastHint){if(engine.hintStage===1){speak(itemText());remindInstruction();}lastHint=engine.hintStage;}
      if(engine.phase==='playing'){
        if(settings.source==='pointer'&&input instanceof DwellInput){hoverChoice=this.choiceAt(this.pointerX,this.pointerY);const selected=input.hover(hoverChoice,t);if(selected)selectChoice(selected,t);}
        else if(settings.source==='switch'&&input instanceof SwitchInput)input.hover(null,t);
        else if(settings.source==='gaze'&&gaze&&input instanceof DwellInput){
          lastObservation=gaze.read(t);
          if(lastObservation.quality==='error'){input.reset(t);lostFace=true;syncHud();showCameraError(lastObservation.message);}
          else {
            const oldLost=lostFace;lostFace=gaze.faceLostFor(t)>2000;
            const zone=lastObservation.zone,choice=lastObservation.quality==='good'&&zone!==null?(engine.visibleChoices.length===1?(zone===1?engine.visibleChoices[0]:null):engine.visibleChoices.length===2?(zone===0?engine.visibleChoices[0]:zone===2?engine.visibleChoices[1]:null):engine.visibleChoices[zone]??null):null;
            hoverChoice=choice;
            if(choice){const selected=input.hover(choice,t);if(selected)selectChoice(selected,t);}else input.reset(t);
            if(oldLost!==lostFace||lastObservation.fresh)syncHud();
          }
        }
      }
    }
    this.draw(t);
  }
  private draw(t:number):void {
    const g=this.art,w=this.scale.width,h=this.scale.height;g.clear();
    if(w!==this.lastWidth||h!==this.lastHeight){this.lastWidth=w;this.lastHeight=h;this.bg.setPosition(w/2,h/2).setScale(sceneTransform(w,h).scale);}
    for(const label of this.labels)label.setVisible(false);
    if(engine&&engine.phase==='playing'&&mode==='playing'){
      const choices=engine.visibleChoices,rects=this.layout(choices.length);
      choices.forEach((choice,i)=>{
        const rect=rects[i],feedback=targetFeedback(engine!,choice,t),x=rect.x+feedback.shakeX,y=rect.y;
        const selected=(settings.source==='switch'&&input instanceof SwitchInput&&i===input.index%choices.length)||hoverChoice===choice;
        // Each card sits over its own tree canopy, with an outline separating it from baked-in fruit.
        g.fillStyle(feedback.highlight?0x685e34:selected?0x295a50:0x173b39,0.95).fillRoundedRect(x,y,rect.width,rect.height,18);
        g.lineStyle(feedback.highlight?6:4,feedback.highlight?0xffe49d:0xe5efda).strokeRoundedRect(x,y,rect.width,rect.height,18);
        const item=parseItem(choice),cx=x+rect.width/2,cy=y+rect.height*0.44,r=Math.min(rect.width,rect.height)*0.24;
        g.lineStyle(2,0xffe9a6,0.7).strokeCircle(cx,cy,r*1.43);
        this.drawShape(g,item.shape,item.color,cx,cy,r);
        this.labels[i].setText(`${item.color} ${item.shape}`).setFontSize(Math.max(12,Math.min(25,w*0.024))).setWordWrapWidth(rect.width-8).setPosition(cx,y+rect.height*0.84).setVisible(true);
        if(selected&&input instanceof DwellInput){
          if(input.ready())g.fillStyle(0xffe69e).fillCircle(cx,y+rect.height*0.1,Math.max(4,w*0.005));
          if(input.progress()>0)g.lineStyle(7,0xffe69e).beginPath().arc(cx,cy,r*1.57,-Math.PI/2,-Math.PI/2+Math.PI*2*input.progress()).strokePath();
        }
      });
    }
    if(this.journey){
      const duration=reduced||settings.calm?350:550,elapsed=t-this.journey.start;
      if(elapsed>=duration){this.heroSource={...this.journey.to};if(engine?.phase!=='transition')this.journey=null;}
      else this.heroSource=journeyPosition(this.journey.from,this.journey.to,elapsed,duration);
      if(engine?.phase==='transition'&&this.journey){
        const item=engine.task.request,target=treePoint(w,h,this.journey.tree,'canopy');
        const glow=elapsed>=duration;
        g.fillStyle(0x173b39,0.95).fillCircle(target.x,target.y,Math.max(24,sceneTransform(w,h).scale*45));
        g.lineStyle(glow?6:3,0xffe49d).strokeCircle(target.x,target.y,Math.max(24,sceneTransform(w,h).scale*45));
        this.drawShape(g,item.shape,item.color,target.x,target.y,Math.max(13,sceneTransform(w,h).scale*23));
        if(glow){g.fillStyle(0xffe49d,0.3).fillCircle(target.x,target.y,Math.max(30,sceneTransform(w,h).scale*55));}
      }
    }
    this.drawHeroes(g,w,h,t);
  }
  private drawHeroes(g:Phaser.GameObjects.Graphics,w:number,h:number,t:number):void {
    const p=sourcePoint(w,h,this.heroSource.x,this.heroSource.y),scale=sceneTransform(w,h).scale;
    const r=Math.max(12,scale*25),still=settings.calm||reduced||lostFace;
    // Bear's body and feet stay on the path; the whole figure follows the selected tree.
    g.fillStyle(0x523c2d,0.45).fillEllipse(p.x,p.y+5,r*2.6,r*.45);
    g.fillStyle(0x9a6846).fillEllipse(p.x,p.y-r*.45,r*1.75,r*1.8);
    g.fillStyle(0xb5835d).fillCircle(p.x,p.y-r*1.5,r*.9).fillCircle(p.x-r*.65,p.y-r*2.12,r*.34).fillCircle(p.x+r*.65,p.y-r*2.12,r*.34);
    g.fillStyle(0x203b37).fillCircle(p.x-r*.3,p.y-r*1.55,r*.1).fillCircle(p.x+r*.3,p.y-r*1.55,r*.1);
    g.fillStyle(0xeed0a7).fillEllipse(p.x,p.y-r*1.12,r*.54,r*.35);
    g.fillStyle(0x9a6846).fillEllipse(p.x-r*.55,p.y+r*.05,r*.55,r*.35).fillEllipse(p.x+r*.55,p.y+r*.05,r*.55,r*.35);
    let lx=p.x+r*1.75,ly=p.y-r*2.9+(still?0:Math.sin(t/850)*Math.max(1,scale*3));
    if(this.journey&&engine?.phase==='transition'){
      const destination=treePoint(w,h,this.journey.tree,'canopy');
      const flight=journeyPosition({x:sourcePoint(w,h,this.journey.from.x,this.journey.from.y).x+r*1.75,y:sourcePoint(w,h,this.journey.from.x,this.journey.from.y).y-r*2.9},destination,t-this.journey.start,Math.max(300,(reduced||settings.calm?350:550)*.82));
      lx=flight.x;ly=flight.y;
    }
    g.fillStyle(0xffe99b,0.35).fillCircle(lx,ly,r*.9);g.fillStyle(0xffe076).fillCircle(lx,ly,r*.34);
  }
  private drawShape(g:Phaser.GameObjects.Graphics,shape:Shape,color:Color,x:number,y:number,r:number):void {
    g.fillStyle(Phaser.Display.Color.HexStringToColor(colors[color]).color);g.lineStyle(3,0xfff7df);
    if(shape==='circle'){g.fillCircle(x,y,r);g.strokeCircle(x,y,r);}
    else if(shape==='square'){g.fillRoundedRect(x-r,y-r,r*2,r*2,4);g.strokeRoundedRect(x-r,y-r,r*2,r*2,4);}
    else if(shape==='oval'){g.fillEllipse(x,y,r*2.4,r*1.45);g.strokeEllipse(x,y,r*2.4,r*1.45);}
    else if(shape==='apple'){
      g.fillCircle(x-r*.42,y-r*.08,r*.68).fillCircle(x+r*.42,y-r*.08,r*.68).fillEllipse(x,y+r*.31,r*1.75,r*1.35);
      g.lineStyle(3,0xfff7df).strokeEllipse(x,y+r*.13,r*2.02,r*1.92);
      g.lineStyle(4,0x725037).lineBetween(x,y-r*.75,x+r*.1,y-r*1.28);
      g.fillStyle(0x77bc78).fillEllipse(x+r*.47,y-r*1.04,r*.7,r*.34);
    }
    else if(shape==='pear'){
      g.fillEllipse(x,y+r*.35,r*1.7,r*1.5).fillEllipse(x,y-r*.38,r*1.03,r*1.36);
      g.lineStyle(3,0xfff7df).strokeEllipse(x,y+r*.25,r*1.85,r*1.7);
      g.lineStyle(4,0x725037).lineBetween(x,y-r*.91,x+r*.1,y-r*1.35);
      g.fillStyle(0x77bc78).fillEllipse(x+r*.45,y-r*1.1,r*.65,r*.3);
    }
    else if(shape==='mushroom'){
      g.fillStyle(0xf4dfc2).fillRoundedRect(x-r*.34,y-r*.03,r*.68,r*1.13,5);
      g.fillStyle(Phaser.Display.Color.HexStringToColor(colors[color]).color).fillEllipse(x,y-r*.24,r*2.1,r*1.35);
      g.lineStyle(3,0xfff7df).strokeEllipse(x,y-r*.24,r*2.1,r*1.35);
      g.fillStyle(0xfff7df).fillCircle(x-r*.33,y-r*.52,r*.12).fillCircle(x+r*.4,y-r*.37,r*.15);
    }
    else if(shape==='flower'){
      g.lineStyle(4,0x77bc78).lineBetween(x,y+r*.1,x,y+r*1.25);
      for(let i=0;i<5;i++){const a=i*Math.PI*2/5-Math.PI/2;g.fillStyle(Phaser.Display.Color.HexStringToColor(colors[color]).color).fillCircle(x+Math.cos(a)*r*.55,y+Math.sin(a)*r*.55,r*.43);g.lineStyle(2,0xfff7df).strokeCircle(x+Math.cos(a)*r*.55,y+Math.sin(a)*r*.55,r*.43);}
      g.fillStyle(0xffe49a).fillCircle(x,y,r*.33);
    }
    else {const n=shape==='triangle'?3:shape==='diamond'?4:10,points:Phaser.Types.Math.Vector2Like[]=[];
      for(let i=0;i<n;i++){const angle=-Math.PI/2+i*Math.PI*2/n,rad=shape==='star'&&i%2?r*0.48:r;points.push({x:x+Math.cos(angle)*rad,y:y+Math.sin(angle)*rad});}
      g.fillPoints(points,true);g.strokePoints(points,true);
    }
  }
}
window.addEventListener('keydown',event=>{
  if(event.key==='Escape'){event.preventDefault();if(panelOpen)ui.querySelector<HTMLButtonElement>('#resume')?.click();else openPanel();}
  if((event.key===' '||event.key==='Enter')&&settings.source==='switch'&&mode==='playing'){event.preventDefault();selectSwitch();}
});
new Phaser.Game({type:Phaser.AUTO,parent:'game',backgroundColor:'#18313c',scale:{mode:Phaser.Scale.RESIZE,width:innerWidth,height:innerHeight},scene:[ForestScene],render:{antialias:true},input:{activePointers:3}});
renderSetup();
