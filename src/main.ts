import Phaser from 'phaser';
import {GameEngine,colors,parseItem,type Shape,type Color} from './core/engine';
import {targetFeedback} from './core/feedback';
import {instructionSvg} from './core/instruction';
import {coverScale,targetIndexAt,targetLayout} from './core/layout';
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
let lastObservation:Observation|null=null;
let mode:'setup'|'camera-prep'|'camera-loading'|'calibration'|'camera-error'|'playing'|'paused'='setup';
let panelOpen=false,hoverChoice:string|null=null,lostFace=false,cornerDown=0,lastTaskId='',lastHint=0,lastCalKey='',lastCalUi=0,failedAt=0;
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
  gaze?.stop();gaze=null;calibration=null;lastObservation=null;engine=null;mode='setup';panelOpen=false;lostFace=false;lastTaskId='';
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
  if(source!=='gaze'){gaze?.stop();gaze=null;calibration=null;lastObservation=null;lostFace=false;}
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
  panel.innerHTML=`<h2>Adult pause and settings</h2><p>Learning is paused. Session counts stay in memory only.</p>${statsHtml()}<label>Input <select id="source"><option value="pointer">Touch / mouse</option><option value="switch">One button</option><option value="gaze">Gaze (experimental)</option></select></label><label>Dwell <output id="dwell-value"></output><input id="dwell" type="range" min="3000" max="8000" step="250"></label><label>Targets <select id="count"><option value="2">2</option><option value="3">3</option></select></label><label>Speed <input id="speed" type="range" min="0.5" max="1.5" step="0.1"></label><label>Volume <input id="volume" type="range" min="0" max="1" step="0.1"></label><label><input id="calm" type="checkbox"> Calm mode</label><div class="actions"><button id="resume">Resume</button><button id="exit">Exit to setup</button></div>`;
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
}
function fallbackButtons():string {return `<div class="actions"><button data-fallback="pointer">Use touch / mouse</button><button data-fallback="switch">Use one button</button><button id="skip-gaze">Skip gaze setup</button></div>`;}
function bindFallback(panel:HTMLElement):void {
  panel.querySelectorAll<HTMLButtonElement>('[data-fallback]').forEach(b=>b.onclick=()=>switchSource(b.dataset.fallback as Source));
  panel.querySelector<HTMLButtonElement>('#skip-gaze')?.addEventListener('click',()=>{calibration?.skip();switchSource('switch');});
}
function prepPicture():string {return `<svg viewBox="0 0 360 125" role="img" aria-label="Face in camera frame, eyes toward a large target" class="prep-picture"><rect x="18" y="10" width="155" height="105" rx="15" fill="none" stroke="#c8dcb9" stroke-width="5"/><circle cx="95" cy="60" r="31" fill="#b5835d"/><circle cx="84" cy="57" r="4" fill="#203b37"/><circle cx="106" cy="57" r="4" fill="#203b37"/><path d="M190 62 H245 M245 62 L231 50 M245 62 L231 74" fill="none" stroke="#ffe59c" stroke-width="6" stroke-linecap="round"/><circle cx="302" cy="62" r="32" fill="#ffe59c"/></svg>`;}
function showGazePrep():void {
  mode='camera-prep';calibration=null;input.reset(now());
  const panel=document.createElement('section');panel.className='overlay gaze-overlay';panel.id='gaze-overlay';
  const issue=GazeTracker.preflight();
  panel.innerHTML=`<h2>Get ready for gaze</h2>${prepPicture()}<p>Place the camera at eye level. Keep your face in the frame. Use soft light. Look with your eyes at the large target; keep your head still.</p><p class="small">${strings.privacy} No video preview is shown or saved. Calibration takes about 25–40 seconds and then checks all three zones.</p><div class="gaze-status">Camera: ${issue?'unavailable':'off'} · Face: unknown · Measurement: waiting · Zone: unvalidated</div>${issue?`<p class="notice">${issue}</p>`:'<button id="start-camera">Continue to camera</button>'}${fallbackButtons()}`;
  ui.append(panel);bindFallback(panel);
  panel.querySelector<HTMLButtonElement>('#start-camera')?.addEventListener('click',()=>void requestCamera(panel));
}
async function requestCamera(panel:HTMLElement):Promise<void> {
  mode='camera-loading';panel.innerHTML=`<h2>Camera setup</h2><p id="camera-progress">Requesting camera permission…</p><div id="camera-diagnostics" class="gaze-status">Camera: requesting · Face: unknown · Measurement: waiting · Zone: unvalidated</div>${fallbackButtons()}`;bindFallback(panel);
  gaze?.stop();gaze=new GazeTracker();
  const statusTimer=window.setInterval(()=>{
    if(!panel.isConnected||mode!=='camera-loading'){clearInterval(statusTimer);return;}
    const status=gaze?.state??'off';
    panel.querySelector<HTMLElement>('#camera-progress')!.textContent=status==='loading'?'Loading bundled model and WASM…':'Waiting for camera permission…';
    panel.querySelector<HTMLElement>('#camera-diagnostics')!.textContent=`Camera: ${status} · Face: unknown · Measurement: waiting · Zone: unvalidated`;
  },100);
  try {
    const promise=gaze.start();
    await promise;
    clearInterval(statusTimer);
    if(!panel.isConnected||mode!=='camera-loading'){gaze.stop();return;}
    calibration=new CalibrationFlow(now());lastCalKey='';mode='calibration';updateCalibrationUi(now(),true);
  } catch(error) {
    clearInterval(statusTimer);
    if(!panel.isConnected)return;
    const detail=error instanceof Error?error.message:String(error);
    showCameraError(detail);
  }
}
function showCameraError(message:string):void {
  lastObservation=gaze?.pipeline.failure(now(),message)??null;
  const panel=ui.querySelector<HTMLElement>('#gaze-overlay');if(!panel)return;
  mode='camera-error';
  panel.innerHTML=`<h2>Gaze is unavailable</h2><p class="notice">${escapeHtml(message)}</p><p>Learning can continue with touch or one button.</p><button id="try-camera">Try camera again</button>${fallbackButtons()}`;
  bindFallback(panel);panel.querySelector<HTMLButtonElement>('#try-camera')!.onclick=()=>showGazePrepAfterError(panel);
  window.setTimeout(()=>{if(mode==='camera-error'&&panel.isConnected)switchSource('switch');},12000);
}
function showGazePrepAfterError(old:HTMLElement):void {old.remove();gaze?.stop();gaze=null;showGazePrep();}
function escapeHtml(value:string):string {return value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));}
function updateCalibrationUi(t:number,force=false):void {
  if(!calibration||!gaze)return;
  if(!force&&t-lastCalUi<100)return;lastCalUi=t;
  const panel=ui.querySelector<HTMLElement>('#gaze-overlay');if(!panel)return;
  const flow=calibration,key=`${flow.phase}-${flow.step}-${flow.retries}`;
  if(force||key!==lastCalKey){
    lastCalKey=key;
    if(flow.phase==='failed')failedAt=t;
    const headline=flow.phase==='collect'?'Collect gaze measurements':flow.phase==='validate'?'Check each gaze zone':flow.phase==='complete'?'Gaze check complete':'Measurement needs attention';
    const targets=flow.phase==='collect'||flow.phase==='validate'?`<div class="calibration-targets">${['LEFT','CENTER','RIGHT'].map((name,i)=>`<div class="calibration-target ${i===flow.step?'active':''}" data-zone="${i}"><span class="target-orb">✦</span><span>${name}</span></div>`).join('')}</div>`:'';
    panel.innerHTML=`<h2>${headline}</h2><p id="cal-message"></p>${targets}<div class="progress-track"><div id="cal-progress"></div></div><p id="cal-count" class="small"></p><div id="cal-diagnostics" class="gaze-status"></div><div class="actions">${flow.phase==='complete'?'<button id="use-gaze">Start learning with gaze</button><button id="repeat-all">Repeat calibration</button>':''}${flow.canRetry?'<button id="retry-step">Repeat this point</button>':''}</div>${fallbackButtons()}<p class="small">Skip is a fallback, not a successful calibration. You can leave this step at any time.</p>`;
    bindFallback(panel);
    panel.querySelector<HTMLButtonElement>('#retry-step')?.addEventListener('click',()=>{flow.retry(now());gaze?.resetSignal();updateCalibrationUi(now(),true);});
    panel.querySelector<HTMLButtonElement>('#repeat-all')?.addEventListener('click',()=>{calibration=new CalibrationFlow(now());gaze?.resetSignal();updateCalibrationUi(now(),true);});
    panel.querySelector<HTMLButtonElement>('#use-gaze')?.addEventListener('click',()=>{try{gaze?.commitCalibration(flow);switchSource('gaze');}catch(error){showCameraError(String(error));}});
  }
  panel.querySelector<HTMLElement>('#cal-message')!.textContent=flow.message;
  const progress=panel.querySelector<HTMLElement>('#cal-progress')!;progress.style.width=`${Math.round(flow.progress*100)}%`;
  panel.querySelector<HTMLElement>('#cal-count')!.textContent=flow.phase==='collect'||flow.phase==='validate'?`${flow.targetName}: ${Math.round(flow.progress*100)}% valid measurement time · ${flow.sampleCount} unique frames · ${flow.retries}/2 repeats used`:'';
  const obs=lastObservation,zone=flow.provisionalZone(obs?.raw??null);
  panel.querySelector<HTMLElement>('#cal-diagnostics')!.textContent=`Camera: ${gaze.state} · Face: ${obs?.face?'visible':'not visible'} · Measurement: ${obs?.quality??'waiting'} · Zone: ${zone===null?'unvalidated':`${zoneName(zone)} (provisional)`} · Step: ${flow.phase} ${flow.targetName}`;
  if(flow.phase==='failed'&&t-failedAt>12000)switchSource('switch');
}
class ForestScene extends Phaser.Scene {
  private art!:Phaser.GameObjects.Graphics;private bg!:Phaser.GameObjects.Image;private labels:Phaser.GameObjects.Text[]=[];private pointerX=-1;private pointerY=-1;private lastWidth=0;private lastHeight=0;
  constructor(){super('forest');}
  preload():void {this.load.image('forest','/assets/background.jpeg');}
  create():void {
    this.bg=this.add.image(0,0,'forest').setDepth(-1);this.art=this.add.graphics();
    for(let i=0;i<3;i++)this.labels.push(this.add.text(0,0,'',{fontFamily:'Arial, sans-serif',fontSize:'24px',color:'#fff9df',align:'center'}).setOrigin(0.5));
    this.input.on('pointermove',(p:Phaser.Input.Pointer)=>{this.pointerX=p.x;this.pointerY=p.y;});
    this.input.on('pointerdown',(p:Phaser.Input.Pointer)=>{if(mode!=='playing'||settings.source!=='pointer'||!p.wasTouch||!(input instanceof DwellInput))return;const choice=this.choiceAt(p.x,p.y),t=now();if(choice&&input.activate(choice,t))selectChoice(choice,t);});
    this.input.on('gameout',()=>{this.pointerX=-1;this.pointerY=-1;input.reset(now());});
  }
  private layout(count:number):{left:number;width:number;gap:number;y:number;height:number} {
    return targetLayout(this.scale.width,this.scale.height,count);
  }
  private choiceAt(x:number,y:number):string|null {
    if(!engine||engine.phase!=='playing')return null;
    const choices=engine.visibleChoices,l=this.layout(choices.length);
    const index=targetIndexAt(x,y,l,choices.length);return index===null?null:choices[index];
  }
  update():void {
    const t=now();
    if(mode==='calibration'&&gaze&&calibration){
      lastObservation=gaze.read(t);
      if(lastObservation.quality==='error'){showCameraError(lastObservation.message);}
      else{calibration.feed(lastObservation,t);updateCalibrationUi(t);}
    }
    if(mode==='playing'&&engine){
      engine.tick(t);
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
            const zone=lastObservation.zone,choice=lastObservation.quality==='good'&&zone!==null?(engine.visibleChoices.length===2?(zone===0?engine.visibleChoices[0]:zone===2?engine.visibleChoices[1]:null):engine.visibleChoices[zone]??null):null;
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
    if(w!==this.lastWidth||h!==this.lastHeight){this.lastWidth=w;this.lastHeight=h;const scale=coverScale(w,h,this.bg.width,this.bg.height);this.bg.setPosition(w/2,h/2).setScale(scale);}
    // Original foreground details remain static; the supplied night forest is the actual scene background.
    g.lineStyle(3,0x315f48,0.8).lineBetween(w*0.05,h*0.88,w*0.07,h*0.83).lineBetween(w*0.07,h*0.83,w*0.09,h*0.88);
    g.lineBetween(w*0.92,h*0.88,w*0.94,h*0.82).lineBetween(w*0.94,h*0.82,w*0.96,h*0.88);
    const still=settings.calm||lostFace;
    const bx=w*0.14,by=h*0.48;
    g.fillStyle(0x9a6846).fillCircle(bx,by,w*0.035).fillCircle(bx-w*0.022,by-w*0.025,w*0.012).fillCircle(bx+w*0.022,by-w*0.025,w*0.012);
    g.fillStyle(0x1d3b37).fillCircle(bx-w*0.011,by,w*0.003).fillCircle(bx+w*0.011,by,w*0.003);
    const lx=w*0.24,ly=h*(0.42+(still?0:Math.sin(t/850)*0.008));
    g.fillStyle(0xffe99b,0.3).fillCircle(lx,ly,w*0.033);g.fillStyle(0xffe076).fillCircle(lx,ly,w*0.012);
    for(const label of this.labels)label.setVisible(false);
    if(!engine||mode==='setup'||mode==='camera-prep'||mode==='camera-loading'||mode==='camera-error')return;
    if(engine.phase==='transition'||engine.phase==='exited')return;
    const choices=engine.visibleChoices,l=this.layout(choices.length);
    choices.forEach((choice,i)=>{
      const feedback=targetFeedback(engine!,choice,t),x=l.left+i*(l.width+l.gap)+feedback.shakeX,y=l.y;
      const selected=(settings.source==='switch'&&input instanceof SwitchInput&&i===input.index%choices.length)||hoverChoice===choice;
      g.fillStyle(feedback.highlight?0x685e34:selected?0x295a50:0x173b39,0.94).fillRoundedRect(x,y,l.width,l.height,20);
      g.lineStyle(feedback.highlight?6:4,feedback.highlight?0xffe49d:0xe5efda).strokeRoundedRect(x,y,l.width,l.height,20);
      const item=parseItem(choice),cx=x+l.width/2,cy=y+l.height*0.43,r=Math.min(l.width,l.height)*0.24;
      this.drawShape(g,item.shape,item.color,cx,cy,r);
      this.labels[i].setText(`${item.color} ${item.shape}`).setFontSize(Math.max(13,Math.min(27,w*0.024))).setWordWrapWidth(l.width-10).setPosition(cx,y+l.height*0.83).setVisible(true);
      if(selected&&input instanceof DwellInput){
        if(input.ready())g.fillStyle(0xffe69e).fillCircle(cx,y+l.height*0.11,Math.max(4,w*0.005));
        if(input.progress()>0)g.lineStyle(7,0xffe69e).beginPath().arc(cx,cy,r*1.5,-Math.PI/2,-Math.PI/2+Math.PI*2*input.progress()).strokePath();
      }
    });
  }
  private drawShape(g:Phaser.GameObjects.Graphics,shape:Shape,color:Color,x:number,y:number,r:number):void {
    g.fillStyle(Phaser.Display.Color.HexStringToColor(colors[color]).color);g.lineStyle(3,0xfff7df);
    if(shape==='circle'){g.fillCircle(x,y,r);g.strokeCircle(x,y,r);}
    else if(shape==='square'){g.fillRoundedRect(x-r,y-r,r*2,r*2,4);g.strokeRoundedRect(x-r,y-r,r*2,r*2,4);}
    else if(shape==='oval'){g.fillEllipse(x,y,r*2.4,r*1.45);g.strokeEllipse(x,y,r*2.4,r*1.45);}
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
