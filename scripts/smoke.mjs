import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright';

const port = 4179;
const base = `http://127.0.0.1:${port}`;
const server = spawn('npm', ['run','preview','--','--host','127.0.0.1','--port',String(port),'--strictPort'], {stdio:'ignore'});
let browser;
try {
  let ready = false;
  for (let i=0;i<60;i++) {
    try { const response = await fetch(base); if (response.ok) { ready=true; break; } } catch { /* server starting */ }
    await delay(250);
  }
  if (!ready) throw new Error('Preview server did not start');
  browser = await chromium.launch({headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  const page = await browser.newPage({viewport:{width:1280,height:720},hasTouch:true});
  const errors = [];
  const external = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => { if (new URL(request.url()).origin !== base) external.push(request.url()); });
  await page.goto(base);
  await page.getByRole('heading',{name:/Светлячок/}).waitFor();
  if (await page.locator('canvas').count() !== 1) throw new Error('Phaser canvas missing');
  await page.getByRole('button',{name:'Начать путешествие'}).click();
  await page.locator('#caption').getByText('Помоги Луми зажечь фонарь').waitFor();
  const pixel = async () => {
    const bytes = [...await page.screenshot()];
    return page.evaluate(async ({bytes}) => {
      const image = await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:'image/png'}));
      const canvas = document.createElement('canvas'); canvas.width=image.width; canvas.height=image.height;
      const context = canvas.getContext('2d'); context.drawImage(image,0,0);
      return [...context.getImageData(250,420,1,1).data];
    }, {bytes});
  };
  const before = await pixel();
  await page.evaluate(() => {
    const source = document.querySelector('#game canvas');
    const copy = document.createElement('canvas'); copy.width=source.width; copy.height=source.height;
    const context = copy.getContext('2d',{willReadFrequently:true});
    window.__shakeSamples = [];
    window.__shakeDone = false;
    let started = 0;
    function observe() {
      context.drawImage(source,0,0);
      const row = context.getImageData(700,490,40,1).data;
      for (let x=0;x<40;x++) if (row[x*4]>150 && row[x*4+1]>180 && row[x*4+2]>140) { window.__shakeSamples.push(700+x); break; }
      if (performance.now()-started < 1050) requestAnimationFrame(observe);
      else window.__shakeDone = true;
    }
    source.addEventListener('touchstart',() => { started = performance.now(); requestAnimationFrame(observe); },{once:true});
  });
  await page.touchscreen.tap(909,500);
  await page.waitForFunction(() => window.__shakeDone === true);
  const shakePositions = await page.evaluate(() => window.__shakeSamples);
  if (shakePositions.length < 2 || Math.max(...shakePositions)-Math.min(...shakePositions) < 4) throw new Error(`Wrong target did not visibly shake: ${shakePositions}`);
  const after = await pixel();
  if (after[0] - before[0] < 40) throw new Error(`Correct target did not visibly highlight after wrong touch: ${before} -> ${after}`);
  await page.keyboard.press('Escape');
  await page.getByRole('heading',{name:'Панель взрослого'}).waitFor();
  await page.locator('#source').selectOption('gaze');
  await page.getByRole('button',{name:'Продолжить'}).click();
  await page.getByRole('heading',{name:/Взгляд/}).waitFor();
  await page.getByRole('button',{name:'Без камеры'}).click();
  await page.locator('#switch-button:visible').waitFor();
  await page.locator('#switch-button').click();
  await delay(300);
  const silentContext = await browser.newContext({viewport:{width:1280,height:720},hasTouch:true});
  await silentContext.addInitScript(() => {
    window.__speechCalls = 0;
    Object.defineProperty(window.speechSynthesis,'getVoices',{configurable:true,value:() => []});
    Object.defineProperty(window.speechSynthesis,'speak',{configurable:true,value:() => { window.__speechCalls++; }});
  });
  const silentPage = await silentContext.newPage();
  silentPage.on('pageerror', error => errors.push(error.message));
  silentPage.on('request', request => { if (new URL(request.url()).origin !== base) external.push(request.url()); });
  await silentPage.goto(base);
  await silentPage.getByRole('button',{name:'Начать путешествие'}).click();
  const sequence = [
    ['lamp1','lamp','lamp',370], ['lamp2','lamp','lamp',910], ['lamp3','lamp','lamp',910],
    ['lamp4','lamp','lamp',370], ['lamp5','lamp','lamp',910],
    ['red1','red','apple',370], ['blue1','blue','circle',910], ['yellow1','yellow','star',370],
    ['red2','red','apple',910], ['blue2','blue','circle',910],
  ];
  const itemFill = {lamp:'#f6d770',red:'#ed8177',blue:'#83b9dc',yellow:'#ffdc70'};
  for (const [taskId,item,shape,x] of sequence) {
    const picture = silentPage.locator(`#caption svg[data-task-id="${taskId}"][data-item="${item}"][data-shape="${shape}"]`);
    await picture.waitFor({timeout:4000});
    const bounds = await picture.boundingBox();
    if (!bounds || bounds.width < 100 || bounds.height < 60) throw new Error(`Instruction picture too small or hidden for ${taskId}`);
    if (await picture.locator('g[data-role="requested-item"] > *').count() === 0) throw new Error(`Requested item shape missing for ${taskId}`);
    const fill = await picture.locator('g[data-role="requested-item"] > [fill]').first().getAttribute('fill');
    if (fill !== itemFill[item]) throw new Error(`Instruction color mismatch for ${taskId}: ${fill}`);
    await silentPage.touchscreen.tap(x,500);
  }
  await silentPage.getByRole('heading',{name:/Лес снова светится/}).waitFor({timeout:4000});
  if (await silentPage.evaluate(() => window.__speechCalls) !== 0) throw new Error('Speech was used without a local Russian voice');
  await silentContext.close();
  const cameraContext = await browser.newContext({permissions:['camera'],viewport:{width:1280,height:720}});
  const cameraPage = await cameraContext.newPage();
  cameraPage.on('pageerror', error => errors.push(error.message));
  cameraPage.on('request', request => { if (new URL(request.url()).origin !== base) external.push(request.url()); });
  await cameraPage.goto(base);
  await cameraPage.locator('#profile').selectOption('movement');
  await cameraPage.getByRole('button',{name:'Начать путешествие'}).click();
  await cameraPage.getByRole('button',{name:'Включить камеру'}).click();
  await cameraPage.getByRole('heading',{name:'Калибровка взгляда'}).waitFor({timeout:20000});
  await cameraPage.getByRole('button',{name:'Пропустить'}).click();
  await cameraContext.close();
  if (external.length) throw new Error(`External requests: ${external.join(', ')}`);
  if (errors.length) throw new Error(`Browser errors: ${errors.join('; ')}`);
  console.log('Browser smoke passed: wrong-choice shake and highlight, ten visual instructions without local voice, gaze fallback, switch, fake-camera model load, local requests.');
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
