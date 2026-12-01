// ENGINE-UX-1 · Chrome real: en reposo no se redibuja y, tras cada interacción, la imagen mostrada es idéntica (píxel a píxel) a un
// redibujo forzado, es decir, nunca queda una imagen obsoleta. node tests/render-ui.mjs  (CHROME_BIN opcional)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { launch, newPage, findChrome } = await import('./perf/cdp.mjs');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
try { findChrome(); } catch { console.log('SKIP · sin Chrome'); process.exit(0); }
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/') p = '/index.html'; const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await launch({ port: 9397 });
const errors = []; let failed = 0;
const check = (id, ok, detail) => { if (!ok) failed++; console.log(ok ? 'OK  ' : 'FALLA', id, detail === undefined ? '' : '· ' + JSON.stringify(detail)); };
try {
  const page = await newPage(browser); await page.send('Page.enable'); await page.send('Runtime.enable');
  page.on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text));
  const viewport = (width, height, deviceScaleFactor = 1) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: false });
  await viewport(1366, 768);
  await page.send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/index.html` }); await sleep(1800);
  const js = (e) => page.evaluate(e);
  await js(`(()=>{window.__draws=0;const real=renderScene3D;renderScene3D=(...a)=>{__draws++;return real(...a)};return 0})()`);
  const draws = async (ms) => { const a = await js('__draws'); await sleep(ms); return (await js('__draws')) - a; };
  // Imagen que ve el usuario frente a la que daría un dibujo forzado, en la misma tarea (sin cuadros entre medio).
  const stale = () => js(`(()=>{const c=document.getElementById('scene');const shown=c.toDataURL();draw();return shown!==c.toDataURL()})()`);
  const click = (sel) => js(`(()=>{document.querySelector(${JSON.stringify(sel)}).click();return 0})()`);
  const point = (sel) => js(`(()=>{const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  const mouse = (type, x, y, extra = {}) => page.send('Input.dispatchMouseEvent', { type, x, y, ...extra });
  async function interaction(name, action) {
    const before = await js('__draws'); await action(); await sleep(500);
    const redrawn = (await js('__draws')) - before, isStale = await stale(), idle = await draws(600);
    check(name, redrawn > 0 && !isStale && idle === 0, { redibujos: redrawn, obsoleta: isStale, enReposo: idle });
  }
  await sleep(800);
  check('carga inicial: imagen idéntica a un redibujo forzado', !(await stale()));
  const f0 = await js('frameCounter'), idle = await draws(3000), frames = (await js('frameCounter')) - f0;
  check('reposo: 0 redibujos en 3 s con el bucle activo', idle === 0 && frames > 30, { redibujos: idle, cuadros: frames });
  for (const view of ['top', 'follow', 'robot', 'perspective']) await interaction('cámara ' + view, () => click(`.cam[data-view="${view}"]`));
  await interaction('zoom +', () => click('#zoomIn'));
  await interaction('zoom −', () => click('#zoomOut'));
  const c = await point('#scene');
  await interaction('arrastre de cámara', async () => { await mouse('mousePressed', c.x, c.y, { button: 'left', buttons: 1 }); await mouse('mouseMoved', c.x + 90, c.y + 40, { button: 'left', buttons: 1 }); await mouse('mouseReleased', c.x + 90, c.y + 40, { button: 'left' }); });
  await interaction('rueda del ratón', () => mouse('mouseWheel', c.x, c.y, { deltaX: 0, deltaY: 240 }));
  await interaction('cambio de ancho de ventana', () => viewport(1024, 768));
  await interaction('cambio de alto de ventana', () => viewport(1024, 640));
  await interaction('densidad de píxeles 2', () => viewport(1024, 640, 2));
  await viewport(1366, 768); await sleep(500);
  for (const id of ['s08', 'oval', 's01']) await interaction('pista ' + id, () => js(`(()=>{const t=document.getElementById('track');t.value='${id}';t.dispatchEvent(new Event('change'));return 0})()`));
  await interaction('caja añadida (sin draw)', () => js(`(()=>{activeObstacles=activeObstacles.concat({id:'extra',x:20,y:40,width:8,height:8,visualHeightCm:12});return 0})()`));
  await interaction('caja eliminada (sin draw)', () => js(`(()=>{activeObstacles=activeObstacles.filter(o=>o.id!=='extra');return 0})()`));
  await interaction('escenario aplicado', () => js(`(()=>{BITIRO_WORLD.apply([{id:'b1',x:20,y:40,width:8,height:8,movable:true}]);return 0})()`));
  await interaction('garra izquierda', () => js('(setStrikerPosition(-1),0)'));
  await interaction('garra centro', () => js('(setStrikerPosition(0),0)'));
  await interaction('cabeza (programa)', () => js(`(()=>{document.getElementById('src').value='void setup(){ inicializarCabeza(); moverServoYaw(150); } void loop(){}';document.getElementById('run').click();return 0})()`));
  await interaction('garra (programa)', () => js(`(()=>{document.getElementById('reset').click();document.getElementById('src').value='void setup(){ inicializarGolpe(); moverServoGolpe(1); } void loop(){}';document.getElementById('run').click();return 0})()`));
  await interaction('reiniciar', () => click('#reset'));
  await interaction('entrar en calibración', () => click('#calibrationMode'));
  await interaction('mover el robot en calibración', () => js(`(()=>{document.getElementById('calibrationGrab').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',shiftKey:true,bubbles:true}));return 0})()`));
  await interaction('girar el robot en calibración', () => js(`(()=>{document.getElementById('calibrationRotate').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));return 0})()`));
  await interaction('salir de calibración', () => click('#calibrationMode'));
  await interaction('pestaña restaurada tras perder los píxeles', () => js(`(()=>{const c=document.getElementById('scene'),x=c.getContext('2d');x.save();x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,c.width,c.height);x.restore();document.dispatchEvent(new Event('visibilitychange'));return 0})()`));
  // Ejecución: la escena sigue al robot (incluida la interpolación) y la pausa y el paso se reflejan.
  await js(`(()=>{document.getElementById('reset').click();document.getElementById('src').value='void setup(){ inicializarMovimiento(); girarDerecha(30); } void loop(){}';document.getElementById('run').click();return 0})()`);
  await sleep(300); const moving = await draws(1000); check('ejecutando: se redibuja de forma continua', moving > 30, { redibujos: moving });
  await click('#pause'); await sleep(500); const paused = await draws(1000); check('en pausa: sin redibujos e imagen al día', paused === 0 && !(await stale()), { redibujos: paused });
  await interaction('paso +0,1 s', () => click('#step'));
  await interaction('cámara estando en pausa', () => click('.cam[data-view="top"]'));
  await click('#pause'); await sleep(200); const resumed = await draws(600); let behind = 0; for (let i = 0; i < 4; i++) { if (await stale()) behind++; await sleep(37); }
  check('continuar: vuelve a redibujar e imagen al día', resumed > 20 && behind === 0, { redibujos: resumed, obsoletas: behind });
  // ENGINE-UX-1 · resto de entradas, con el robot detenido.
  await click('#reset'); await sleep(500);
  const tracks = await js(`[...document.getElementById('track').options].map(o=>o.value)`);
  const select = (id, value) => js(`(()=>{const t=document.getElementById('${id}');t.value=${JSON.stringify(value)};t.dispatchEvent(new Event('change'));return 0})()`);
  for (const id of [...tracks.slice().reverse(), tracks[0]]) if (id !== await js(`document.getElementById('track').value`)) await interaction('todas las pistas: ' + id, () => select('track', id));
  await select('track', 's01'); await sleep(500);
  const run = (code) => js(`(()=>{(${code});return 0})()`);   // cambios de estado SIN llamar a draw(): los debe ver el bucle
  await interaction('calidad alta', () => select('quality', 'high'));
  await interaction('solo densidad de píxeles', () => viewport(1366, 768, 2));
  await viewport(1366, 768); await select('quality', 'standard'); await sleep(500);
  await run(`BITIRO_WORLD.apply([{id:'b1',x:20,y:40,width:8,height:8,movable:true}])`); await sleep(500);
  await interaction('obstáculo desplazado', () => run('activeObstacles[0].x+=6'));
  await interaction('altura del obstáculo', () => run('activeObstacles[0].visualHeightCm+=5'));
  await interaction('obstáculo prisma', () => run(`activeObstacles=[{id:'p',x:20,y:40,width:12,height:12,visualHeightCm:10,poly:[[20,40],[32,40],[24,52]]}]`));
  await interaction('obstáculos retirados', () => run('activeObstacles=[]'));
  await interaction('pista: solo la geometría (sin draw)', () => run('sceneTrack={...sceneTrack,paths:[]}'));
  await select('track', 'oval'); await select('track', 's01'); await sleep(500);
  await interaction('garra detenida (sin draw)', () => run('striker.angle=striker.target=45,previousPose.angle=45'));
  await interaction('cabeza detenida (sin draw)', () => run('HEAD_SONAR.state.angle=HEAD_SONAR.state.target=40'));
  await interaction('geometría del eje de la cabeza', () => run('HEAD_SONAR.params.axisForward.value+=1.5'));
  await run(`camera.azimuth=-1.1,camera.elevation=.45,camera.distance=.37,camera.follow=true,HEAD_SONAR.reset()`); await sleep(500);
  const profile = (t, w, b) => run(`LINE_SENSOR.save(Object.assign(LINE_SENSOR.defaults(),{threshold:${t},white:[${w},${w},${w}],black:[${b},${b},${b}]}))`);
  await profile(100, 0, 160); await sleep(500);
  await interaction('calibración de línea (indicadores)', () => profile(900, 900, 1023));
  await interaction('rastro con datos', () => run('trail=[{x:R.x,y:R.y},{x:R.x+10,y:R.y-10}],camera.follow=false,camera.distance=1.5,camera.elevation=.94'));
  await interaction('ocultar rastro', () => click('#showTrail'));
  await interaction('mostrar rastro', () => click('#showTrail'));
  await interaction('contextrestored tras perder los píxeles (evento simulado)', () => run(`(()=>{const c=document.getElementById('scene'),x=c.getContext('2d');x.save();x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,c.width,c.height);x.restore();c.dispatchEvent(new Event('contextrestored'))})()`));
  await interaction('pageshow tras perder los píxeles (evento simulado)', () => run(`(()=>{const c=document.getElementById('scene'),x=c.getContext('2d');x.save();x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,c.width,c.height);x.restore();dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))})()`));
  // Cambio real de pestaña: otra pestaña pasa al frente, se cambia la cámara oculta y se vuelve.
  const other = await browser.send('Target.createTarget', { url: 'about:blank' });
  await browser.send('Target.activateTarget', { targetId: other.targetId }); await sleep(500);
  const hidden = await js('document.hidden');
  await run('camera.azimuth+=.7');
  await page.send('Page.bringToFront'); await browser.send('Target.closeTarget', { targetId: other.targetId }); await sleep(700);
  check('volver desde otra pestaña: imagen al día', !(await js('document.hidden')) && !(await stale()), { seOcultoDeVerdad: hidden });
  // Interpolación en movimiento: la imagen mostrada coincide con la de referencia en muestras sucesivas.
  await run(`(document.getElementById('reset').click(),document.getElementById('src').value='void setup(){ inicializarMovimiento(); girarDerecha(30); } void loop(){}',document.getElementById('run').click())`);
  await sleep(400); let old = 0; for (let i = 0; i < 12; i++) { if (await stale()) old++; await sleep(37); }
  check('en movimiento: 12 muestras iguales a la referencia', old === 0, { obsoletas: old });
  await click('#reset'); await sleep(500);
  // Navegación real de ida y vuelta: la página sale a otra y se restaura desde bfcache (pageshow emitido por Chrome, no sintético).
  await js(`(()=>{window.__shows=[];addEventListener('pageshow',e=>__shows.push([e.persisted,e.isTrusted]));return 0})()`);
  const beforeLeave = await js('__draws');
  await page.send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/assets/brand/` }); await sleep(900);
  const history = await page.send('Page.getNavigationHistory');
  await page.send('Page.navigateToHistoryEntry', { entryId: history.entries[history.currentIndex - 1].id }); await sleep(1200);
  const back = await js('({shows:window.__shows||[],draws:window.__draws??null})');
  check('restauración real desde bfcache: redibuja e imagen al día', back.shows.some(([persisted, trusted]) => persisted && trusted) && back.draws > beforeLeave && !(await stale()), { pageshow: back.shows, redibujos: back.draws - beforeLeave });
  // Control negativo: con una clave que ignora las entradas, esta misma comparación DEBE detectar la imagen obsoleta.
  await run('window.__key=sceneKey,sceneKey=()=>"fija"'); await sleep(300);
  await run('camera.azimuth+=.9'); await sleep(300);
  const detected = await stale(); await run('sceneKey=window.__key');
  check('control negativo: la comparación detecta una imagen obsoleta', detected === true);
  check('sin excepciones', errors.length === 0, errors);
} finally { await browser.close(); server.close(); }
console.log(failed ? `FALLO · ${failed}` : 'render-ui · correcto');
process.exit(failed ? 1 : 0);
