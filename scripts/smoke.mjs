import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const port=4179,base=`http://127.0.0.1:${port}`;
const server=spawn('npm',['run','preview','--','--host','127.0.0.1','--port',String(port),'--strictPort'],{stdio:'ignore'});
let browser;
const errors=[],external=[],assetRequests=[];
function watch(page,expectedNetworkFailure=false){
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error'&&!expectedNetworkFailure&&!message.text().startsWith('INFO: Created TensorFlow Lite XNNPACK delegate'))errors.push(`Console: ${message.text()}`);});
  page.on('request',request=>{const url=new URL(request.url());if(url.origin!==base)external.push(request.url());if(url.pathname==='/assets/background.jpeg')assetRequests.push(request.url());});
}
async function begin(page,profile='learning'){
  await page.goto(base);await page.getByRole('heading',{name:/Lumi's Forest/}).waitFor();
  if(profile==='movement')await page.locator('#profile').selectOption('movement');
  await page.getByRole('button',{name:'Start learning'}).click();
}
async function nextRound(page,capturePrefix=''){
  const old=await page.locator('#caption svg').getAttribute('data-task-id');
  const size=page.viewportSize(),y=Math.round(size.height*.5);
  const before=capturePrefix==='desktop'?await page.screenshot():null;
  for(const fraction of [.34,.70,.34]){
    await page.touchscreen.tap(Math.round(size.width*fraction),y);
    await delay(420);const during=capturePrefix==='desktop'||process.env.CAPTURE_SCREENSHOTS==='1'?await page.screenshot():null;
    await delay(850);
    if(await page.locator('#caption svg').getAttribute('data-task-id')!==old){
      if(capturePrefix&&process.env.CAPTURE_SCREENSHOTS==='1'){await writeFile(`docs/screenshots/${capturePrefix}-during-selection.png`,during);await page.screenshot({path:`docs/screenshots/${capturePrefix}-after-selection.png`});}
      if(before&&during){
        const changed=await page.evaluate(async([a,b])=>{
          const decode=async(base64)=>{const image=new Image();image.src=`data:image/png;base64,${base64}`;await image.decode();const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);return ctx.getImageData(0,0,image.width,image.height).data;};
          const first=await decode(a),second=await decode(b),w=innerWidth,h=innerHeight,scale=Math.min(w/1344,h/756),pathY=(h-756*scale)/2+620*scale;
          let pixels=0;for(let yy=Math.max(0,Math.floor(pathY-65*scale));yy<Math.min(h,Math.ceil(pathY+55*scale));yy++)for(let xx=0;xx<w;xx++){const i=(yy*w+xx)*4;if(Math.abs(first[i]-second[i])+Math.abs(first[i+1]-second[i+1])+Math.abs(first[i+2]-second[i+2])>90)pixels++;}
          return pixels;
        },[before.toString('base64'),during.toString('base64')]);
        if(changed<250)throw new Error(`Bear path did not visibly change during selection (${changed} pixels)`);
        console.log(`Desktop path movement: ${changed} changed pixels in the path band.`);
      }
      return;
    }
  }
  throw new Error(`Touch targets did not advance ${old} at ${size.width}x${size.height}`);
}
async function english(page){if(await page.evaluate(()=>/[А-Яа-яЁё]/.test(document.body.innerText)))throw new Error('Cyrillic text remains in game UI');}
try{
  let ready=false;for(let i=0;i<60;i++){try{if((await fetch(base)).ok){ready=true;break;}}catch{}await delay(250);}if(!ready)throw new Error('Preview server did not start');
  browser=await chromium.launch({headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  const context=await browser.newContext({viewport:{width:1280,height:720},hasTouch:true});
  await context.addInitScript(()=>{
    window.__speechCalls=0;
    Object.defineProperty(window.speechSynthesis,'getVoices',{configurable:true,value:()=>[]});
    Object.defineProperty(window.speechSynthesis,'speak',{configurable:true,value:()=>{window.__speechCalls++;}});
  });
  const page=await context.newPage();watch(page);await begin(page);
  await page.locator('#caption svg[data-shape][data-color]').waitFor();await english(page);
  const image=await page.evaluate(async()=>{const img=new Image();img.src='/assets/background.jpeg';await img.decode();return [img.naturalWidth,img.naturalHeight];});
  if(String(image)!=='1344,756')throw new Error(`Wrong background media: ${image}`);
  if(await page.locator('canvas').count()!==1)throw new Error('Phaser canvas missing');
  const views=[['desktop',1280,720],['tablet',820,1180],['narrow',390,844]];
  if(process.env.CAPTURE_SCREENSHOTS==='1')await mkdir('docs/screenshots',{recursive:true});
  for(const [name,width,height] of views){
    await page.setViewportSize({width,height});await delay(200);
    if(process.env.CAPTURE_SCREENSHOTS==='1')await page.screenshot({path:`docs/screenshots/${name}-before-selection.png`});
    await nextRound(page,name);await english(page);
  }
  await nextRound(page);
  if(await page.evaluate(()=>window.__speechCalls)!==0)throw new Error('Speech used with no local English voice');
  const stored=await page.evaluate(()=>Object.keys(localStorage));
  if(String(stored)!=='svetlyachok-settings')throw new Error(`Session data was stored: ${stored}`);
  if(await page.locator('.final').count()!==0)throw new Error('Finite finale remains');
  await page.keyboard.press('Escape');await page.getByRole('heading',{name:'Adult pause and settings'}).waitFor();
  if(!await page.getByRole('button',{name:'Restart calibration'}).isVisible())throw new Error('Adult panel has no recalibration action');
  const before=await page.locator('#caption svg').getAttribute('data-task-id');await delay(500);
  if(await page.locator('#caption svg').getAttribute('data-task-id')!==before)throw new Error('Round changed during adult pause');
  await page.locator('#dwell').fill('8000');await page.locator('#source').selectOption('switch');await page.getByRole('button',{name:'Resume'}).click();
  await page.locator('#switch-button:visible').waitFor();await english(page);
  await page.keyboard.press('Escape');await page.getByRole('button',{name:'Exit to setup'}).click();await page.getByRole('heading',{name:/Lumi's Forest/}).waitFor();
  await context.close();
  // Insecure origin is explained before asking for camera access.
  const insecure=await browser.newPage();watch(insecure);
  await insecure.addInitScript(()=>{Object.defineProperty(window,'isSecureContext',{configurable:true,value:false});});
  await begin(insecure,'movement');await insecure.getByText(/Camera needs HTTPS or localhost/).waitFor();await insecure.getByRole('button',{name:'Skip for now'}).click();await insecure.locator('#switch-button:visible').waitFor();await english(insecure);await insecure.close();
  // A denied camera and an unavailable camera show explicit fallback paths.
  const denied=await browser.newPage();watch(denied);
  await denied.addInitScript(()=>{navigator.mediaDevices.getUserMedia=()=>Promise.reject(new DOMException('Permission denied','NotAllowedError'));});
  await begin(denied,'movement');await denied.getByRole('button',{name:'Continue to camera'}).click();
  await denied.getByRole('heading',{name:'Gaze is unavailable'}).waitFor();await denied.getByText(/Camera could not start/).waitFor();await denied.getByRole('button',{name:'Use touch \/ mouse'}).click();await denied.locator('#caption svg').waitFor();await denied.close();
  const unavailable=await browser.newPage();watch(unavailable);
  await unavailable.addInitScript(()=>{Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:undefined});});
  await begin(unavailable,'movement');await unavailable.getByText(/no camera access/).waitFor();await unavailable.getByRole('button',{name:'Use one button'}).click();await unavailable.locator('#switch-button:visible').waitFor();await unavailable.close();
  // Fake camera checks the real local loader, then an aborted model checks the visible error state.
  const camera=await browser.newContext({permissions:['camera'],viewport:{width:1280,height:720}});
  const cameraPage=await camera.newPage();watch(cameraPage);await begin(cameraPage,'movement');
  await cameraPage.getByRole('button',{name:'Continue to camera'}).click();
  await cameraPage.getByRole('heading',{name:'Collect gaze measurements'}).waitFor({timeout:20000});
  await cameraPage.getByText(/Camera: ready/).waitFor();await cameraPage.getByText(/Step: collect LEFT/).waitFor();
  await cameraPage.getByRole('heading',{name:'Measurement needs attention'}).waitFor({timeout:10000});
  await cameraPage.getByText(/Not enough stable measurements|Face not detected/).waitFor();
  if(process.env.CAPTURE_SCREENSHOTS==='1')await cameraPage.screenshot({path:'docs/screenshots/calibration-failed.png'});
  await cameraPage.getByRole('button',{name:'Repeat this point'}).click();
  await cameraPage.getByRole('heading',{name:'Collect gaze measurements'}).waitFor();
  await cameraPage.getByRole('heading',{name:'Measurement needs attention'}).waitFor({timeout:10000});
  await cameraPage.getByRole('button',{name:'Repeat this point'}).click();
  await cameraPage.getByRole('heading',{name:'Collect gaze measurements'}).waitFor();
  await cameraPage.getByRole('heading',{name:'Measurement needs attention'}).waitFor({timeout:10000});
  await cameraPage.getByText(/Point repeats are used up/).waitFor();
  if(await cameraPage.getByRole('button',{name:'Repeat this point'}).count())throw new Error('Repeat button remains after retry limit');
  await cameraPage.getByRole('button',{name:'Restart calibration'}).focus();await cameraPage.keyboard.press('Enter');
  await cameraPage.getByRole('heading',{name:'Get ready for gaze'}).waitFor();
  await cameraPage.getByRole('button',{name:'Continue to camera'}).click();
  await cameraPage.getByRole('heading',{name:'Collect gaze measurements'}).waitFor({timeout:20000});
  await cameraPage.getByRole('button',{name:'Skip for now'}).click();await cameraPage.locator('#switch-button:visible').waitFor();
  await cameraPage.keyboard.press('Escape');await cameraPage.getByRole('button',{name:'Restart calibration'}).click();
  await cameraPage.getByRole('heading',{name:'Get ready for gaze'}).waitFor();
  await cameraPage.getByRole('button',{name:'Use touch / mouse'}).click();await cameraPage.locator('#caption svg').waitFor();await camera.close();
  const broken=await browser.newContext({permissions:['camera']});const brokenPage=await broken.newPage();watch(brokenPage,true);
  await brokenPage.route('**/models/face_landmarker.task',route=>route.abort());await begin(brokenPage,'movement');
  await brokenPage.getByRole('button',{name:'Continue to camera'}).click();
  await brokenPage.getByRole('heading',{name:'Gaze is unavailable'}).waitFor({timeout:20000});
  await brokenPage.getByText(/Local model or WASM could not load/).waitFor();
  await brokenPage.getByRole('button',{name:'Restart calibration'}).click();await brokenPage.getByRole('heading',{name:'Get ready for gaze'}).waitFor();await broken.close();
  const brokenWasm=await browser.newContext({permissions:['camera']});const wasmPage=await brokenWasm.newPage();watch(wasmPage,true);
  await wasmPage.route('**/wasm/vision_wasm_internal.wasm',route=>route.abort());await begin(wasmPage,'movement');
  await wasmPage.getByRole('button',{name:'Continue to camera'}).click();
  await wasmPage.getByRole('heading',{name:'Gaze is unavailable'}).waitFor({timeout:20000});
  await wasmPage.getByText(/Local model or WASM could not load/).waitFor();await brokenWasm.close();
  if(!assetRequests.length)throw new Error('Supplied local background was not requested');
  if(external.length)throw new Error(`External requests: ${external.join(', ')}`);
  if(errors.length)throw new Error(`Browser errors: ${errors.join('; ')}`);
  console.log('Browser checks passed: English continuous rounds, silent pictograms, responsive hit targets, local background, pause/exit, camera failures and fallback, local-only requests.');
}finally{await browser?.close();server.kill('SIGTERM');}
