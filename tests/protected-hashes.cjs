'use strict';
/* Pruebas negativas de las protecciones de tests/iroh-brand.cjs (runtime actual, manifiestos archivados, manifiesto vigente y los 43 archivos
   públicos). Cada caso altera una COPIA temporal del árbol y exige que la guarda falle, y que falle por el motivo esperado. El árbol real no se toca. */
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),HIST='docs/releases/sim-nofirvi-1.pages-manifest.json';
const source=fs.readFileSync(path.join(__dirname,'iroh-brand.cjs'),'utf8');
const PROTECTED=[...source.slice(source.indexOf('const PROTECTED={'),source.indexOf('const AUTHORIZED=')).matchAll(/^ '([^']+)':'[0-9a-f]{64}',/gm)].map(m=>m[1]);
const AUTH=['iroh-runtime.js','simulator.js'];

const copy=fs.mkdtempSync(path.join(os.tmpdir(),'iroh-guard-'));
fs.cpSync(root,copy,{recursive:true,filter:f=>!['.git','dist','node_modules'].includes(path.basename(f))});
test.after(()=>fs.rmSync(copy,{recursive:true,force:true}));
const at=f=>path.join(copy,f);
const guard=()=>spawnSync(process.execPath,[at('tests/iroh-brand.cjs')],{encoding:'utf8'});
const touch=f=>fs.appendFileSync(at(f),'\n');
function rejects(files,change,why){
 const saved=files.map(f=>[f,fs.existsSync(at(f))?fs.readFileSync(at(f)):null]);
 try{change();const r=guard();assert.notEqual(r.status,0,'la guarda debía fallar: '+files);assert.match(r.stderr,why,String(files));}
 finally{for(const [f,b] of saved)if(b===null)fs.rmSync(at(f),{force:true});else fs.writeFileSync(at(f),b);}
}
test('control positivo: la copia sin cambios pasa',()=>{const r=guard();assert.equal(r.status,0,r.stderr);});
test('los 16 archivos sin autorización detectan cualquier cambio',()=>{
 const others=PROTECTED.filter(f=>!AUTH.includes(f));assert.equal(others.length,16);
 for(const f of others)rejects([f],()=>touch(f),new RegExp(f.replace(/[.]/g,'\\.')+' cambió sin autorización'));
});
test('los 2 archivos autorizados solo admiten exactamente el contenido aprobado',()=>{
 for(const f of AUTH)rejects([f],()=>touch(f),new RegExp(f.replace('.','\\.')+' cambió sin autorización'));
});
test('manifiesto histórico: se detecta un hash alterado, un cambio solo de la nota y su ausencia',()=>{
 const edit=fn=>()=>{const m=JSON.parse(fs.readFileSync(at(HIST),'utf8'));fn(m);fs.writeFileSync(at(HIST),JSON.stringify(m,null,1)+'\n');};
 rejects([HIST],edit(m=>{Object.values(m.files).find(e=>e.source==='tracks.js').sha256='0'.repeat(64);}),/manifiesto histórico fue modificado/);
 rejects([HIST],edit(m=>{m.note+=' x';}),/manifiesto histórico fue modificado/);
 rejects([HIST],()=>fs.rmSync(at(HIST)),/falta el manifiesto histórico/);
});
test('un manifiesto vigente a medida no legitima un runtime alterado',()=>{
 const live='scripts/pages-manifest.json';
 for(const f of ['tracks.js','simulator.js'])rejects([f,live],()=>{
  touch(f);const m=JSON.parse(fs.readFileSync(at(HIST),'utf8'));
  Object.values(m.files).find(e=>e.source===f).sha256=crypto.createHash('sha256').update(fs.readFileSync(at(f))).digest('hex');
  fs.writeFileSync(at(live),JSON.stringify(m));
 },/cambió sin autorización/);
});
test('manifiesto archivado de SIM-IROH-WELCOME-2: se detecta un cambio y su ausencia',()=>{
 const base='docs/releases/sim-iroh-welcome-2.pages-manifest.json';
 rejects([base],()=>touch(base),/archivado de SIM-IROH-WELCOME-2 fue modificado/);
 rejects([base],()=>fs.rmSync(at(base)),/falta el manifiesto archivado de SIM-IROH-WELCOME-2/);
});
test('manifiesto vigente: se detecta un hash no autorizado, una ruta pública reasignada y su ausencia',()=>{
 const live='scripts/pages-manifest.json';
 const edit=fn=>()=>{const m=JSON.parse(fs.readFileSync(at(live),'utf8'));fn(m.files);fs.writeFileSync(at(live),JSON.stringify(m,null,1)+'\n');};
 for(const f of ['iroh-runtime.js','simulator.js','tracks.js'])rejects([live],edit(x=>{x[f].sha256='0'.repeat(64);}),/hash no autorizado/);
 rejects([live],edit(x=>{x['simulator.js'].source='tracks.js';}),/falta simulator\.js con origen/);
 rejects([live],()=>fs.rmSync(at(live)),/pages-manifest\.json/);
});

/* ───── Referencia independiente de los 43 archivos públicos ───── */
const LIVE='scripts/pages-manifest.json',CI='.github/workflows/ci.yml';
const ARCH=name=>'docs/releases/'+name+'.pages-manifest.json';
const BASE=JSON.parse(fs.readFileSync(path.join(root,ARCH('sim-iroh-welcome-2')),'utf8')).files;
const UNPINNED=Object.entries(BASE).filter(([,e])=>!PROTECTED.includes(e.source));   // sin hash histórico en PROTECTED
const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(at(f))).digest('hex');
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const readLive=()=>JSON.parse(fs.readFileSync(at(LIVE),'utf8'));
const writeLive=m=>fs.writeFileSync(at(LIVE),JSON.stringify(m,null,1)+'\n');
const editLive=fn=>()=>{const m=readLive();fn(m.files,m);writeLive(m);};
const record=source=>({source,sha256:hash(source),bytes:fs.statSync(at(source)).size});
function repin(){
 const before=fs.readFileSync(at(CI),'utf8'),after=before.replace(/(MANIFEST_SHA256: )[0-9a-f]{64}/,'$1'+hash(LIVE));
 assert.notEqual(after,before,'el pin de ci.yml debía cambiar');fs.writeFileSync(at(CI),after);
}
test('25 archivos sin hash histórico: se detecta el cambio de la fuente sola',()=>{
 assert.equal(UNPINNED.length,25);assert.ok(UNPINNED.some(([d])=>d==='index.html'));
 for(const [,e] of UNPINNED)rejects([e.source],()=>touch(e.source),new RegExp(esc(e.source)+' difiere de la referencia independiente'));
});
test('25 archivos sin hash histórico: se detecta el cambio junto con su registro del manifiesto y el pin de CI',()=>{
 for(const [dest,e] of UNPINNED)rejects([e.source,LIVE,CI],()=>{
  touch(e.source);editLive(files=>{files[dest]=record(e.source);})();repin();
 },new RegExp('SHA-256 distinto de la referencia para '+esc(dest)));
});
test('conjunto de rutas: se detecta una ruta pública sustituida o renombrada, aun con el pin actualizado',()=>{
 for(const change of [
  files=>{delete files['starters.js'];files['README.md']=record('README.md');},
  files=>{files['inicio.html']=files['index.html'];delete files['index.html'];},
 ])rejects([LIVE,CI],()=>{editLive(change)();repin();},/conjunto de rutas públicas distinto de la referencia/);
});
test('correspondencia destino-origen: se detecta un origen cambiado o dos registros intercambiados',()=>{
 rejects([LIVE,CI],()=>{editLive(files=>{files['index.html']=record('pages/404.html');})();repin();},/origen no autorizado para index\.html/);
 rejects([LIVE,CI],()=>{editLive(files=>{const a='assets/plotters/s01.png',b='assets/plotters/s02.png';[files[a],files[b]]=[files[b],files[a]];})();repin();},
  /origen no autorizado para assets\/plotters\/s0[12]\.png/);
});
test('registros del manifiesto vigente: se detecta un tamaño alterado y un campo añadido',()=>{
 for(const f of ['index.html','iroh-runtime.js','simulator.js','tracks.js'])
  rejects([LIVE,CI],()=>{editLive(files=>{files[f].bytes+=1;})();repin();},new RegExp('tamaño distinto de la referencia para '+esc(f)));
 rejects([LIVE,CI],()=>{editLive(files=>{files['index.html'].extra=1;})();repin();},/campos no autorizados en el registro de index\.html/);
});
test('identidad del candidato: se detecta cada campo alterado, añadido o eliminado, aun con el pin actualizado',()=>{
 const IDENTITY=['schema','candidate','approvedCommit','approvedTree','baseRelease','baseCommit','baseApprovedCommit','baseApprovedTree','baseManifestSha256'];
 const change=fn=>()=>{editLive((_,m)=>fn(m))();repin();};
 for(const k of IDENTITY)rejects([LIVE,CI],change(m=>{m[k]=k==='schema'?2:m[k]+'x';}),new RegExp('campo no autorizado '+k));
 rejects([LIVE,CI],change(m=>{m.extra='x';}),/cambió el conjunto de campos/);
 rejects([LIVE,CI],change(m=>{delete m.approvedTree;}),/cambió el conjunto de campos/);
});
test('manifiestos archivados: se detecta la modificación y la eliminación de cada uno de los cuatro',()=>{
 for(const [file,name,changed,missing] of [
  [HIST,'SIM-NOFIRVI-1',/manifiesto histórico fue modificado/,/falta el manifiesto histórico/],
  ...['sim-iroh-ui-1','sim-iroh-welcome-1','sim-iroh-welcome-2'].map(n=>[ARCH(n),n.toUpperCase()])
 ]){
  rejects([file],()=>touch(file),changed||new RegExp('archivado de '+name+' fue modificado'));
  rejects([file],()=>fs.rmSync(at(file)),missing||new RegExp('falta el manifiesto archivado de '+name));
 }
});
test('base de la referencia: cambiar a la vez fuente, manifiesto archivado, manifiesto vigente y pin se detecta',()=>{
 const base=ARCH('sim-iroh-welcome-2');
 rejects(['index.html',base,LIVE,CI],()=>{
  touch('index.html');const m=JSON.parse(fs.readFileSync(at(base),'utf8'));m.files['index.html']=record('index.html');
  fs.writeFileSync(at(base),JSON.stringify(m,null,1)+'\n');editLive(files=>{files['index.html']=record('index.html');})();repin();
 },/archivado de SIM-IROH-WELCOME-2 fue modificado/);
});
test('control final: la copia restaurada vuelve a pasar',()=>{const r=guard();assert.equal(r.status,0,r.stderr);});
