/* node tests/iroh-brand.cjs — IROH Simulator (SIM-IROH-UI-1 y su corrección): pruebas ESTÁTICAS de la identidad IROH Simulator (bienvenida, cabecera, «Acerca de»).
   Corren en `node-tests` (bloqueante en CI); las de navegador (tests/iroh-brand-ui.mjs) son informativas, por eso lo que debe impedir
   un merge malo vive aquí: contrato de HTML, CSP-compatibilidad, claves de almacenamiento, movimiento y runtime intacto. Sin git, sin dependencias. */
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const rd=f=>fs.readFileSync(path.join(root,f),'utf8');
const sha=f=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex');
let checks=0;const test=(n,f)=>{f();checks++;console.log('OK · '+n);};

const html=rd('index.html'),css=rd('iroh-brand.css'),js=rd('iroh-brand.js'),starters=rd('starters.js'),notFound=rd('pages/404.html');
const noComments=s=>s.replace(/<!--[\s\S]*?-->/g,'');

/* ───────── 1. HTML: contrato, CSP y recursos locales ───────── */
test('index.html: título exacto, cabecera con translate en <strong> (no en .brand) y rótulo de escena «IROH / …»',()=>{
 assert.match(html,/<title>IROH Simulator · Simulador libre<\/title>/);
 assert.match(html,/<div class="brand">\s*<img src="assets\/iroh-isotipo-68\.webp" alt="" width="34" height="34">/);
 assert.match(html,/<strong translate="no">IROH <span>Simulator<\/span><\/strong><small>Simulador libre<\/small>/);
 assert.ok(!/<div class="brand"[^>]*translate/.test(html),'translate="no" va en <strong>, no en .brand (brand-logo-ui exige class como único atributo)');
 assert.match(html,/IROH \/ <span id="stageLabel">/);
});
test('index.html: sin atributos style ni <style> (CSP style-src «self»)',()=>{
 assert.ok(!/\sstyle\s*=/.test(html),'atributo style en línea');
 assert.ok(!/<style\b/i.test(html),'<style> en línea');
 assert.ok(!/\son[a-z]+\s*=/i.test(noComments(html)),'manejadores de eventos en línea (script-src «self»)');
 assert.ok(!/<script\b(?![^>]*\bsrc=)[^>]*>/i.test(html),'<script> en línea');
});
test('index.html y 404.html: la única URL absoluta es https://nulljinx.com, con apertura segura',()=>{
 for(const [name,src] of [['index.html',html],['pages/404.html',notFound]]){
  const abs=[...noComments(src).matchAll(/https?:\/\/[^"'\s)<]+/g)].map(m=>m[0]);
  assert.ok(abs.every(u=>u==='https://nulljinx.com'),name+': URL absoluta no permitida: '+abs.join(' '));
 }
 const links=[...html.matchAll(/<a\b[^>]*href="https:\/\/nulljinx\.com"[^>]*>/g)].map(m=>m[0]);
 assert.equal(links.length,2,'enlace nulljinx.com en «Acerca de» y en la bienvenida');
 for(const a of links){assert.match(a,/target="_blank"/);assert.match(a,/rel="noopener noreferrer"/);}
 assert.equal((html.match(/abre nulljinx\.com en una pestaña nueva/g)||[]).length,2,'aviso de pestaña nueva para lectores de pantalla en ambos enlaces');
});
test('index.html y 404.html: todo src/href local existe en disco',()=>{
 for(const [name,src,dir] of [['index.html',html,''],['pages/404.html',notFound,'pages']]){
  for(const m of noComments(src).matchAll(/<(?:script|img|link|source)\b[^>]*\b(?:src|href)="([^"#?]+)"/g)){
   const ref=m[1];if(/^(?:[a-z]+:)?\/\//.test(ref)||ref.startsWith('/'))continue;
   assert.ok(fs.existsSync(path.join(root,dir,ref)),name+' referencia un archivo inexistente: '+ref);
  }
  // srcset
  for(const m of noComments(src).matchAll(/\bsrcset="([^"]+)"/g))for(const c of m[1].split(',')){
   const ref=c.trim().split(/\s+/)[0];assert.ok(fs.existsSync(path.join(root,dir,ref)),name+' srcset inexistente: '+ref);
  }
 }
});
test('index.html: orden de carga (iroh-brand.css tras styles.css; iroh-brand.js al final, tras scenario-editor.js) y sin el símbolo antiguo',()=>{
 assert.match(html,/<link rel="stylesheet" href="iroh-brand\.css">/);
 assert.ok(html.indexOf('href="tokens.css"')<html.indexOf('href="styles.css"'));
 assert.ok(html.indexOf('href="styles.css"')<html.indexOf('href="iroh-brand.css"'));
 const scripts=[...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m=>m[1]);
 assert.equal(scripts.at(-1),'iroh-brand.js','iroh-brand.js es el último script');
 assert.ok(scripts.indexOf('iroh-brand.js')>scripts.indexOf('scenario-editor.js')&&scripts.indexOf('scenario-editor.js')>scripts.indexOf('calibration.js'),'BITIRO_STORAGE (calibration.js) ya existe cuando corre iroh-brand.js');
 assert.ok(!/bitiro-symbol/.test(html),'index.html ya no usa assets/bitiro-symbol.png');
 assert.match(html,/rel="icon"[^>]*iroh-favicon-32\.png|iroh-favicon-32\.png[^>]*rel="icon"/);
});
test('index.html: los <dialog> de bienvenida y «Acerca de» están cerrados por defecto y fuera de <main>',()=>{
 const main=html.match(/<main id="workspace"[\s\S]*?<\/main>/)[0];
 for(const id of ['welcome','aboutDialog']){
  const tag=html.match(new RegExp('<dialog\\b[^>]*\\bid="'+id+'"[^>]*>'));assert.ok(tag,id+' existe');
  assert.ok(!/\bopen\b/.test(tag[0]),id+' no debe llevar open (sin JavaScript el simulador no queda tapado)');
  assert.ok(!main.includes('id="'+id+'"'),id+' va fuera de <main>');
  assert.match(tag[0],/aria-labelledby="/);assert.match(tag[0],/aria-describedby="/);
 }
 for(const id of ['welcomeEnter','welcomeImg','aboutOpen','aboutClose','aboutDone','aboutWelcome','aboutTitle','welcome-title'])assert.ok(html.includes('id="'+id+'"'),'falta #'+id);
 assert.ok(!html.includes('welcomeReopen'),'el botón #welcomeReopen se eliminó del HTML (no basta con ocultarlo)');
 assert.ok(!/topbar-btn--welcome/.test(html),'sin clases del botón retirado');
 assert.match(html,/<h2 id="welcome-title"[^>]*>¡Bienvenido a (?:<span[^>]*>)?IROH Simulator!/);
 assert.match(html,/<h2 id="aboutTitle"[^>]*>Acerca de IROH Simulator<\/h2>/);
 assert.ok(html.indexOf('id="welcome"')>html.indexOf('</main>')&&html.indexOf('id="aboutDialog"')>html.indexOf('</main>'));
 assert.ok(Math.max(html.indexOf('id="welcome"'),html.indexOf('id="aboutDialog"'))<html.indexOf('<script src='),'los diálogos van antes de los scripts');
});
test('index.html: la bienvenida solo se cierra con «Entrar al simulador» (sin X, sin pista inferior y closedby="none")',()=>{
 assert.ok(!/welcomeClose|welcome__close|welcome__hint|welcome__esc/.test(html),'la X y la pista se eliminan del HTML (no basta con ocultarlas)');
 assert.ok(!/Tu código se guarda en este navegador|Esc para cerrar|Cerrar bienvenida/.test(html),'texto retirado');
 const d=html.match(/<dialog id="welcome"[\s\S]*?<\/dialog>/)[0];
 assert.match(d,/^<dialog\b[^>]*\bclosedby="none"/);
 assert.deepEqual([...d.matchAll(/<button\b[^>]*id="([^"]+)"/g)].map(m=>m[1]),['welcomeEnter'],'un único botón en la bienvenida');
 assert.ok(!/<form\b|method="dialog"/.test(d),'sin cierre nativo por formulario');
});
test('Mascota de la bienvenida: img con dimensiones, alt descriptivo, srcset 420/640/960 y carga diferida (los usuarios recurrentes no la descargan)',()=>{
 const img=html.match(/<img\b[^>]*id="welcomeImg"[^>]*>/)[0];
 assert.match(img,/width="960"/);assert.match(img,/height="960"/);assert.match(img,/loading="lazy"/);assert.match(img,/decoding="async"/);
 assert.match(img,/src="assets\/iroh-mascot-640\.webp"/);
 assert.match(img,/srcset="assets\/iroh-mascot-420\.webp 420w, assets\/iroh-mascot-640\.webp 640w, assets\/iroh-mascot-960\.webp 960w"/);
 assert.ok((img.match(/alt="([^"]*)"/)||[])[1].length>30,'alt descriptivo');
 // sin precarga que descargue la mascota a quien ya entró
 assert.ok(!/rel="preload"[^>]*mascot/.test(html));
 assert.match(html,/Desarrollado por <a href="https:\/\/nulljinx\.com"/);
});
test('404.html: título con «IROH Simulator» y sin «BITIRO» visible',()=>{
 assert.match(notFound,/<title>[^<]*IROH Simulator<\/title>/);
 assert.ok(!/bitiro/i.test(noComments(notFound)));
});

/* ───────── 2. JavaScript de la bienvenida: claves y contrato ───────── */
const jsCode=js.replace(/\/\*[\s\S]*?\*\//g,'').replace(/\/\/.*$/gm,'');   // sin comentarios: lo que cuenta es el código ejecutable
test('iroh-brand.js: la bienvenida se recuerda SOLO en sessionStorage con la clave bitiro:standalone:welcome:session:v1',()=>{
 const keys=[...jsCode.matchAll(/['"`]bitiro:[^'"`]*['"`]/g)].map(m=>m[0].slice(1,-1));
 assert.ok(keys.length>=1);
 for(const k of keys)assert.equal(k,'bitiro:standalone:welcome:session:v1','clave no autorizada: '+k);
 assert.ok(/sessionStorage/.test(jsCode),'usa sessionStorage (vida = la pestaña)');
 assert.ok(!/localStorage/.test(jsCode),'iroh-brand.js no usa localStorage: el código, el escenario y la calibración viven ahí y no se tocan');
 assert.ok(!/BITIRO_STORAGE/.test(jsCode),'BITIRO_STORAGE envuelve localStorage; no se usa para la bienvenida');
 assert.ok(!/welcome:v1['"`]/.test(jsCode),'el indicador antiguo (localStorage, welcome:v1) no se lee, no se escribe y no se borra');
 assert.ok(!/bitiro:standalone:(code|scenario)|bitiro:line-calibration/.test(jsCode),'no se tocan las claves de código, escenario ni calibración');
 assert.ok(!/\.clear\s*\(|removeItem\(\s*['"`]bitiro:standalone:(code|scenario|welcome:v1)|removeItem\(\s*KEY\s*\)/.test(jsCode),'no borra nada que no sea su propia sonda');
 assert.ok(!/URLSearchParams|location\.search/.test(jsCode),'sin parámetros de URL de revisión (?reset, ?storage=off)');
});
test('iroh-brand.js: ya no hay botón «Bienvenida» en la cabecera ni listeners asociados; «Ver la bienvenida» sigue conectada',()=>{
 assert.ok(!/welcomeReopen/.test(js),'sin referencias a #welcomeReopen');
 assert.match(js,/aboutWelcome/);assert.match(js,/iroh:welcome-open/);
});
test('iroh-brand.js: contrato (evento, Escape, retorno de foco, sin autoapertura si el almacenamiento falla)',()=>{
 assert.match(js,/iroh:welcome-open/);
 assert.match(js,/['"]cancel['"]/,'Escape (evento cancel del <dialog>)');
 assert.match(js,/showModal/);
 assert.match(js,/prefers-reduced-motion/);
 assert.ok(!/\beval\s*\(|new Function|document\.write|innerHTML\s*=/.test(js),'sin APIs inseguras');
 assert.ok(!/fetch\(|XMLHttpRequest|navigator\.sendBeacon/.test(js),'no hace peticiones de red');
});

test('iroh-brand.js: solo «Entrar al simulador» llama a dismiss(); cancel y Escape se anulan sin cerrar',()=>{
 assert.ok(!/welcomeClose|closeBtn/.test(js),'sin referencias a la X retirada');
 assert.deepEqual(jsCode.match(/\bdismiss\b/g),['dismiss','dismiss'],'dismiss: su definición y un único listener');
 assert.match(jsCode,/enter\?\.addEventListener\('click',dismiss\)/);
 assert.match(jsCode,/welcome\.addEventListener\('cancel',e=>\{e\.preventDefault\(\);\}\);/,'cancel solo llama a preventDefault');
 assert.match(jsCode,/e\.key==='Escape'&&welcome\.open\)e\.preventDefault\(\)/,'respaldo de teclado limitado a la bienvenida abierta');
});

/* ───────── 3. CSS: movimiento accesible ───────── */
test('iroh-brand.css: @keyframes solo con transform/opacity y sin animaciones infinitas',()=>{
 const frames=[...css.matchAll(/@keyframes\s+([\w-]+)\s*\{([\s\S]*?\}\s*)\}/g)];
 assert.ok(frames.length>=2,'hay animaciones de entrada');
 for(const [,name,body] of frames){
  const props=new Set([...body.matchAll(/([a-z-]+)\s*:/g)].map(m=>m[1]));
  for(const p of props)assert.ok(['transform','opacity'].includes(p),`@keyframes ${name} anima «${p}» (solo transform/opacity)`);
 }
 assert.ok(!/infinite/i.test(css),'sin animation-iteration-count infinite (WCAG 2.2.2: nada automático de más de 5 s)');
 assert.ok(!/transition\s*:\s*all\b/.test(css),'sin transition: all');
});
test('iroh-brand.css: prefers-reduced-motion desactiva toda animación de la bienvenida; sin estilos que dependan de hover únicamente',()=>{
 const m=css.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([\s\S]*?\})\s*\}/);
 assert.ok(m,'falta @media (prefers-reduced-motion: reduce)');
 assert.match(m[1],/animation\s*:\s*none/);assert.match(m[1],/transition\s*:\s*none/);
 assert.match(css,/forced-colors/,'colores forzados contemplados');
 assert.ok(!/outline\s*:\s*(?:none|0)\b/.test(css),'no se elimina el contorno de foco');
 assert.match(css,/:focus-visible/);
 assert.match(css,/overscroll-behavior\s*:\s*contain/);
});
test('iroh-brand.css: sin estilos del botón retirado; tipografía y mascota escalan también con la ALTURA (dvh) y el diseño pasa a una columna',()=>{
 assert.ok(!/topbar-btn--welcome|welcomeReopen/.test(css),'estilos exclusivos del botón «Bienvenida» eliminados');
 assert.match(css,/\.welcome__title\{[^}]*font-size:clamp\([^}]*dvh/,'el título depende también de la altura útil');
 const roll=css.match(/\.welcome__roll,\.welcome__float\{[^}]*\}/)[0];
 assert.match(roll,/58dvh/,'la mascota nunca pasa de ~58 % del alto en dos columnas');
 assert.ok(!/78dvh/.test(css),'sin el tope antiguo del 78 % del alto');
 assert.match(css,/@media\(max-width:719px\),\(max-aspect-ratio:11\/10\)/,'una columna si es estrecho o casi cuadrado/vertical');
 assert.match(css,/\.welcome\{[^}]*overflow:auto/,'si no cabe, la bienvenida se desplaza en lugar de recortar');
});
test('iroh-brand.css: sin reglas de la X ni de la pista retiradas',()=>{
 assert.ok(!/welcome__close|welcome__hint|welcome__esc/.test(css));
});
test('iroh-brand.css: no usa recursos externos ni @import',()=>{
 assert.ok(!/https?:\/\//.test(css),'URL externa');
 assert.ok(!/@import/.test(css));
 for(const m of css.matchAll(/url\(([^)]+)\)/g)){const u=m[1].replace(/['"]/g,'');if(/^data:/.test(u))continue;assert.ok(!/^(?:[a-z]+:)?\/\//.test(u),'recurso externo: '+u);}
});

/* ───────── 4. Integridad: runtime protegido, manifiestos archivados y los 43 archivos públicos ───────── */
// Hashes de SIM-NOFIRVI-1 (manifiesto de la base 5ffcc15, SHA-256 cd995db8…cbe24). Si cambian es porque alguien tocó el runtime.
const PROTECTED={
 'simulator.js':'f0a68a59b47e8a3836445aced66754183df420dbd8202b4b390153638a1d28af',
 'ui-shell.js':'0e434c0643a558336f4805161b822e565c6540ba4ecad420d691b73b30ea5900',
 'iroh-runtime.js':'03a61341cc6f75e0b520d40b96b5b8e3390cc128a81137a76dc5082879719da3',
 'renderer3d.js':'2c7934a209311cf8b4b45d32635eb93976da0513eaca98a0e447ec6675007f76',
 'calibration.js':'6662fbdfca6549f364cecd6867cb25a6d5b26fad55bf008bea7eb4249b0c496c',
 'calibration-mode.js':'b4516b2fe3d20aea2d13f69e9437f87b5d250642f5ce2d83aa132e2a2a76b4fc',
 'scenario-props.js':'6803df0f42fafe1ce15186f040c0e607e3f675a3b080bc9fe00b434f84aee231',
 'scenario-editor.js':'28e3c91671ea389d78f1acad6db1cd7d6bd65b1fb6c301d22a1bbffc1c44c210',
 'tracks.js':'fbdae9bda13e4081f2f244aa82999c1078c8fc00f3ea4d30b7caea082e03de6b',
 'extra-tracks.js':'3e530b770c223feadc69ce5a9b4cd1ae92c34811c9cbea2c525971916c6d83e7',
 'line-geometry.js':'dec09c63fea36d176523f1670457eed68fc4e8b450070ba7e8d8e49e45d6ff79',
 'strike-physics.js':'f17522c353ed1fa37f57a5fd7a03800e91b596ecc7f11920d314dcbf34df9687',
 'head-sonar.js':'ae4577d63a082eaaaf7888cd0707d9cb6d3ccdc911c4ec6baf9d773c9df0c1b5',
 'head-config.js':'37053579590ce8f9d61573a4c0f8296f4c8bfed8e8149f75583a405c8e30f702',
 'syntax-highlight.js':'111c82af42f4a4683cb9bf3986713f1fad55292f77ecc8f40ac940489e5ec825',
 'styles.css':'d80ddd1f64019c07c60d55572433647a499cd932e1df4a84e1c08556ad1784e6',
 'tokens.css':'da6a5a10c0e9d0966f3e7b8a60c54a7b1608549a72983ccadea9b67771303eea',
 'pages/_headers':'1d1b1ecc474264b7b9388134c7dedee9029a533af8a72475749a36c9c03f03b5',
};
/* SIM-IROH-ENGINE-UX-1 · Referencia independiente del runtime autorizado. PROTECTED (histórico) no se modifica. Estos hashes están escritos
   aquí, a la vista de la revisión: no se leen del manifiesto vigente. Solo pueden sustituir a los dos archivos aprobados. */
const AUTHORIZED=Object.freeze({
 'iroh-runtime.js':Object.freeze({sha256:'36c508c392357d12eb8defb700001d15760401e0f5dcc7bb8b49bb018e8e6723',bytes:29647}),
 'simulator.js':Object.freeze({sha256:'19a165518c2349227ab4d9c4d16c227d5cf212d3945f4aae37c2b6bf4ac35a4e',bytes:45831}),
});
// SHA-256 del manifiesto archivado de SIM-NOFIRVI-1 (el mismo que citan el comentario de ci.yml y el bloque anterior).
const HIST_FILE='docs/releases/sim-nofirvi-1.pages-manifest.json';
const HIST_SHA='cd995db8d9c4ec5fb44941fe10ecab03e9d08a9ae9f0e41db34450c7a27cbe24';
test('Runtime y estilos base: 16 archivos con el hash de SIM-NOFIRVI-1 y 2 con el autorizado en ENGINE-UX-1',()=>{
 assert.equal(Object.keys(PROTECTED).length,18);
 assert.deepEqual(Object.keys(AUTHORIZED).sort(),['iroh-runtime.js','simulator.js']);
 for(const [f,h] of Object.entries(PROTECTED))assert.equal(sha(f),Object.hasOwn(AUTHORIZED,f)?AUTHORIZED[f].sha256:h,f+' cambió sin autorización');
});
test('Los hashes históricos coinciden con el manifiesto archivado de SIM-NOFIRVI-1, que permanece intacto',()=>{
 assert.ok(fs.existsSync(path.join(root,HIST_FILE)),'falta el manifiesto histórico');
 assert.equal(sha(HIST_FILE),HIST_SHA,'el manifiesto histórico fue modificado');
 const m=JSON.parse(rd(HIST_FILE));assert.equal(m.candidate,'SIM-NOFIRVI-1');
 const byDest={};for(const [,e] of Object.entries(m.files))byDest[e.source]=e.sha256;
 for(const [f,h] of Object.entries(PROTECTED))assert.equal(byDest[f],h,f+' difiere del manifiesto histórico');
});
// Los demás manifiestos archivados (el de SIM-NOFIRVI-1 se comprueba arriba). WELCOME-2 es la base de ENGINE-UX-1.
const BASE_FILE='docs/releases/sim-iroh-welcome-2.pages-manifest.json';
const BASE_SHA='c8ed94a54a2b926672dee7afde025258f4e335ec999e242d924086aa9e56dda3';
const ARCHIVED=Object.freeze([
 ['SIM-IROH-UI-1','docs/releases/sim-iroh-ui-1.pages-manifest.json','25a4d96e4950feb2695f92b488393326be4e0203bc94bda59540035599326f82'],
 ['SIM-IROH-WELCOME-1','docs/releases/sim-iroh-welcome-1.pages-manifest.json','81ea7df53abbdfa54cdbb6ea464bb82e0662b6bcc2db07258f996a8c0c2e8ebd'],
 ['SIM-IROH-WELCOME-2',BASE_FILE,BASE_SHA],
]);
function archived(name,file,hash){
 assert.ok(fs.existsSync(path.join(root,file)),'falta el manifiesto archivado de '+name);
 assert.equal(sha(file),hash,'el manifiesto archivado de '+name+' fue modificado');
}
test('Los manifiestos archivados de SIM-IROH-UI-1, WELCOME-1 y WELCOME-2 existen y permanecen intactos',()=>{
 for(const a of ARCHIVED)archived(...a);
});
// El manifiesto vigente se VALIDA contra las referencias de arriba; nunca aporta un valor esperado.
test('El manifiesto vigente publica los 18 archivos protegidos con los hashes esperados (16 históricos y 2 autorizados)',()=>{
 const {files}=JSON.parse(rd('scripts/pages-manifest.json'));
 for(const [f,h] of Object.entries(PROTECTED)){
  const dest=f.replace(/^pages\//,''),e=files[dest];
  assert.ok(e&&e.source===f,'manifiesto vigente: falta '+dest+' con origen '+f);
  assert.equal(e.sha256,Object.hasOwn(AUTHORIZED,f)?AUTHORIZED[f].sha256:h,'manifiesto vigente: hash no autorizado para '+f);
 }
});
/* Referencia independiente de los 43 archivos públicos: el manifiesto archivado de SIM-IROH-WELCOME-2 (verificado antes por su SHA-256
   literal) con los dos registros de AUTHORIZED sustituidos. Los otros 41 se heredan íntegros. No sustituye la revisión humana del Pull
   Request ni protege contra cambiar a la vez esta guarda, el manifiesto archivado, el vigente y las fuentes. */
function reference(){
 archived('SIM-IROH-WELCOME-2',BASE_FILE,BASE_SHA);
 const base=JSON.parse(rd(BASE_FILE)),files={},replaced=[];
 for(const [dest,e] of Object.entries(base.files)){
  const override=Object.hasOwn(AUTHORIZED,e.source);
  if(override)replaced.push(dest);
  files[dest]=override?{source:e.source,...AUTHORIZED[e.source]}:e;
 }
 assert.equal(Object.keys(files).length,43,'la referencia debe tener 43 rutas');
 assert.deepEqual(replaced.sort(),['iroh-runtime.js','simulator.js'],'la referencia debe sustituir exactamente dos registros');
 return {base,files};
}
test('Identidad del candidato: campos exactos del manifiesto vigente (candidato, commit y árbol aprobados, release base)',()=>{
 const {base}=reference(),live=JSON.parse(rd('scripts/pages-manifest.json'));
 const identity={
  schema:1,
  candidate:'SIM-IROH-ENGINE-UX-1',
  approvedCommit:'d258ad64a6746ffacd13be92c3ec1d25e518eff8',
  approvedTree:'79bf3a37a62e08a14f5da2972dd2c75f1ed9578d',
  baseRelease:'SIM-IROH-WELCOME-2',
  baseCommit:'55f900c0b0dc41612826399dbc5031ef39fd90b5',
  baseApprovedCommit:base.approvedCommit,
  baseApprovedTree:base.approvedTree,
  baseManifestSha256:BASE_SHA,
 };
 assert.equal(base.candidate,identity.baseRelease);
 assert.deepEqual(Object.keys(live).sort(),[...Object.keys(identity),'note','files'].sort(),'identidad del candidato: cambió el conjunto de campos del manifiesto vigente');
 for(const [k,v] of Object.entries(identity))assert.equal(live[k],v,'identidad del candidato: campo no autorizado '+k);
});
test('Manifiesto vigente: las mismas 43 rutas, orígenes, SHA-256 y bytes que la referencia independiente',()=>{
 const {files}=reference(),live=JSON.parse(rd('scripts/pages-manifest.json')).files;
 assert.deepEqual(Object.keys(live).sort(),Object.keys(files).sort(),'manifiesto vigente: conjunto de rutas públicas distinto de la referencia');
 for(const [dest,want] of Object.entries(files)){
  const got=live[dest];
  assert.deepEqual(Object.keys(got).sort(),['bytes','sha256','source'],'manifiesto vigente: campos no autorizados en el registro de '+dest);
  assert.equal(got.source,want.source,'manifiesto vigente: origen no autorizado para '+dest);
  assert.equal(got.sha256,want.sha256,'manifiesto vigente: SHA-256 distinto de la referencia para '+dest);
  assert.equal(got.bytes,want.bytes,'manifiesto vigente: tamaño distinto de la referencia para '+dest);
 }
});
test('Fuentes: los 43 archivos tienen el SHA-256 y el tamaño de la referencia independiente',()=>{
 for(const {source,sha256,bytes} of Object.values(reference().files)){
  assert.ok(fs.existsSync(path.join(root,source)),'falta el archivo fuente '+source);
  assert.equal(sha(source),sha256,source+' difiere de la referencia independiente (SHA-256)');
  assert.equal(fs.statSync(path.join(root,source)).size,bytes,source+' difiere de la referencia independiente (tamaño)');
 }
});
test('starters.js: API anterior intacta + API de compatibilidad nueva; resolve no reescribe código guardado',()=>{
 const S=require('../starters.js');
 for(const k of ['freeTracks','isFree','hasStarter','starter','legacyExamples','isLegacyExample','resolve','isModified'])assert.ok(k in S,'API anterior: '+k);
 for(const k of ['legacyStarter','isLegacyStarter'])assert.equal(typeof S[k],'function',k);
 assert.deepEqual([...S.freeTracks],['oval','ocho']);
 assert.equal(S.legacyExamples.length,5);
 assert.match(starters,/IROH Simulator · /);assert.match(starters,/BITIRO Simulador · /,'el encabezado antiguo sigue existiendo (solo para reconocerlo como sin modificar)');
 assert.ok(!/localStorage|BITIRO_STORAGE\.(set|remove)/.test(starters),'starters.js sigue siendo un módulo puro, sin almacenamiento');
});

console.log(`\n${checks} comprobaciones estáticas de SIM-IROH-UI-1 superadas.`);
