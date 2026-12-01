'use strict';
/* ENGINE-UX-1 · El bucle de animación redibuja la escena solo cuando cambia una de las entradas del renderer. */
const test=require('node:test'),assert=require('node:assert/strict');
const {load}=require('./sim1/harness.cjs');
function world(){
 const h=load();let draws=0,t=0;
 h.ctx.renderScene3D=()=>{draws++;};
 h.el('showTrail').checked=true;
 const canvas=h.el('scene');const size={width:700,height:480};canvas.getBoundingClientRect=()=>({...size});
 const frame=(n=1)=>{const before=draws;for(let i=0;i<n;i++){t+=1000/60;h.ctx.__now=t;h.js('frame(__now)');}return draws-before;};
 h.js('invalidateScene()');assert.equal(frame(),1,'el primer cuadro dibuja');
 return {h,frame,size,canvas};
}
// Cada cambio debe producir exactamente un redibujo y volver al reposo.
function redrawsOnce(w,name,change){assert.equal(w.frame(10),0,'reposo antes de '+name);change();assert.equal(w.frame(),1,'redibuja: '+name);assert.equal(w.frame(10),0,'reposo tras '+name);}
test('en reposo no se redibuja, pero la telemetría y el bucle siguen',()=>{
 const w=world();const before=w.h.js('frameCounter');assert.equal(w.frame(180),0);assert.equal(w.h.js('frameCounter')-before,180);
});
test('cada entrada visual provoca un redibujo',()=>{
 const w=world(),js=c=>()=>w.h.js(c);
 w.h.js("changeTrack('s01')");w.frame(2);
 for(const [name,code] of [
  ['pose x','R.x+=1;previousPose.x=R.x'],['pose y','R.y-=1;previousPose.y=R.y'],['rumbo','R.th+=.1;previousPose.th=R.th'],
  ['azimut','camera.azimuth+=.1'],['elevación','camera.elevation+=.1'],['zoom','camera.distance*=.9'],['seguimiento','camera.follow=true'],
  ['calidad',"BITIRO_RENDER_QUALITY='high'"],['densidad de píxeles','devicePixelRatio=2'],
  ['garra','striker.angle=striker.target=30;previousPose.angle=30'],['cabeza','HEAD_SONAR.state.angle=HEAD_SONAR.state.target=40'],
  ['caja movida','activeObstacles[0].x+=1'],['altura de caja','activeObstacles[0].visualHeightCm+=1'],['caja retirada','activeObstacles=[]'],
  ['caja prisma',"activeObstacles=[{id:'p',x:1,y:1,width:5,height:5,visualHeightCm:10,poly:[[1,1],[6,1],[3,6]]}]"],['vértices del prisma','activeObstacles[0].poly=[[1,1],[6,1],[3,5]]'],
  ['rastro','trail=[{x:1,y:1}]'],['rastro más largo','trail.push({x:2,y:2})'],['rastro desplazado','trail.shift();trail.push({x:3,y:3})'],['último punto del rastro','trail[trail.length-1]={x:9,y:9}'],
  ['invalidación explícita','invalidateScene()']])redrawsOnce(w,name,js(code));
 // Cada componente por separado: una sola propiedad omitida de la clave debe hacer fallar esta prueba.
 w.h.js("activeObstacles=[{id:'b',x:20,y:20,width:8,height:8,visualHeightCm:10}];trail=[{x:1,y:1},{x:2,y:2},{x:3,y:3}]");w.frame(2);
 for(const [name,code] of [
  ['caja: solo y','activeObstacles[0].y+=1'],['caja: solo ancho','activeObstacles[0].width+=1'],['caja: solo fondo','activeObstacles[0].height+=1'],
  ['caja añadida',"activeObstacles.push({id:'c',x:40,y:40,width:8,height:8,visualHeightCm:10})"],['caja eliminada','activeObstacles.pop()'],
  ['rastro: solo x del primero','trail[0].x+=1'],['rastro: solo y del primero','trail[0].y+=1'],
  ['rastro: solo la longitud (mismos extremos)','trail.splice(1,1)'],
  ['pista: solo el objeto (mismo contenido)','sceneTrack={...sceneTrack}'],
  ['eje de la cabeza','HEAD_SONAR.params.axisForward.value+=1.5'],
  ['rastro: solo x del último','trail[trail.length-1].x+=1'],['rastro: solo y del último','trail[trail.length-1].y+=1']])redrawsOnce(w,name,js(code));
 // Indicadores de línea: la misma pose con otra calibración enciende o apaga los LED dibujados.
 const profile=(t,white,black)=>'LINE_SENSOR.save(Object.assign(LINE_SENSOR.defaults(),{threshold:'+t+',white:['+[white,white,white]+'],black:['+[black,black,black]+']}))';
 w.h.js(profile(100,0,160));w.frame(2);                       // todo se lee como negro
 redrawsOnce(w,'indicadores de línea',js(profile(900,900,1023)));   // nada se lee como negro
 redrawsOnce(w,'ancho del canvas',()=>{w.size.width=390;});redrawsOnce(w,'alto del canvas',()=>{w.size.height=300;});
 redrawsOnce(w,'tamaño interno del canvas',()=>{w.canvas.width=999;});
 redrawsOnce(w,'alto interno del canvas',()=>{w.canvas.height=777;});
 // El evento es sintético: el arnés no tiene un contexto gráfico real.
 redrawsOnce(w,'evento contextrestored',()=>{w.canvas.events.contextrestored();});
 redrawsOnce(w,'ocultar rastro',()=>{w.h.el('showTrail').checked=false;});
 redrawsOnce(w,'mostrar rastro',()=>{w.h.el('showTrail').checked=true;});
});
test('cambio de pista y escenario aplicado',()=>{
 const w=world();
 for(const id of ['s08','oval','s01']){w.h.js("changeTrack('"+id+"')");w.frame();assert.equal(w.frame(10),0,id);}
 w.h.js("BITIRO_WORLD.apply([{id:'b',x:20,y:20,width:8,height:8,movable:true}])");assert.equal(w.frame(10),0,'apply() ya dibuja con draw()');
});
test('canvas oculto: no se da por dibujado y se redibuja al reaparecer',()=>{
 const w=world();w.size.width=0;w.frame(5);w.size.width=700;assert.equal(w.frame(),1);assert.equal(w.frame(10),0);
});
test('ejecutando: redibuja mientras se mueve; detenido otra vez en reposo; la simulación no depende del dibujo',()=>{
 const w=world();w.h.program('void setup(){ inicializarMovimiento(); avanzar(40); pausa(1000); finPrograma(); } void loop(){}');
 assert.ok(w.frame(30)>20);w.frame(120);assert.equal(w.h.js('mode'),'idle');assert.equal(w.frame(30),0);
 const w2=world();w2.h.program('void setup(){ pausa(2000); finPrograma(); } void loop(){}');
 assert.ok(w2.frame(60)<=1,'parado dentro de pausa(): sin redibujos');assert.ok(w2.h.js('simTime')>.9,'el reloj avanza igual');
});
test('draw() y render() directos dibujan siempre',()=>{
 const w=world();let n=0;w.h.ctx.renderScene3D=()=>{n++;};w.h.js('draw();draw();render()');assert.equal(n,3);
});
test('interpolación de pose: cambiar solo la fracción del paso redibuja',()=>{
 const w=world();
 w.h.js("mode='code';paused=false;previousPose={x:R.x-1,y:R.y,th:R.th,angle:striker.angle};acc=0");
 let n=0;w.h.ctx.renderScene3D=()=>{n++;};
 const at=f=>{const before=n;w.h.js('acc=FIXED_DT*'+f+';render(true)');return n-before;};
 assert.equal(at(.25),1);assert.equal(at(.25),0);assert.equal(at(.75),1);assert.equal(at(.75),0);
});
/* Integridad del motor: la misma sesión con y sin omisión de dibujos debe terminar en el mismo estado, byte a byte.
   «forzado» invalida antes de cada cuadro, de modo que dibuja siempre, como antes de la optimización. */
const SNAPSHOT='JSON.stringify({simTime,x:R.x,y:R.y,th:R.th,L:R.L,R:R.R,wheel,mode,running,halt,wait,waitingButton,paused,acc,btn,ir,lcd,striker:{...striker,hitIds:[...striker.hitIds]},head:HEAD_SONAR.state,activeObstacles,trail,traceSamples,physicsEvents,interactionEvents,sensorReadMask,movedCount,collisionCount,runDistance,lineSeconds,observedSeconds,frameCounter,vars:scopes})';
function session(always,{code,setup='',actions={},frames=420}){
 const w=world();let n=0;w.h.ctx.renderScene3D=()=>{n++;};
 if(setup)w.h.js(setup);w.h.program(code);
 const states=[];
 for(let i=0;i<frames;i++){if(actions[i])w.h.js(actions[i]);if(always)w.h.js('invalidateScene()');w.frame();if(i%30===29)states.push(w.h.js(SNAPSHOT));}
 const dom=['msg','statusBadge','lineValue','sonarValue','simTime','feedback'].map(id=>[id,w.h.el(id).textContent,w.h.el(id).innerHTML]);
 return {draws:n,states,dom,last:JSON.parse(w.h.js(SNAPSHOT))};
}
function equivalent(spec){
 const skipping=session(false,spec),forced=session(true,spec);
 assert.equal(forced.draws,spec.frames??420,'el modo forzado dibuja cada cuadro');
 assert.deepEqual(skipping.states,forced.states);assert.deepEqual(skipping.dom,forced.dom);
 assert.deepEqual(session(false,spec).states,skipping.states,'resultado determinista');
 return {skipping,forced};
}
test('omitir el dibujo no cambia ejecución, temporización, telemetría ni trazas',()=>{
 // Programa que sigue ejecutándose con el robot quieto (lee sensores y escribe la LCD), con pulsador, IR, cámara y pausa del usuario.
 const code='int d=0;int n=0; void setup(){ inicializarMovimiento(); inicializarSensores(); inicializarPantalla(); botonInicio(); avanzar(30); pausa(800); detenerse(); } void loop(){ d=leerDistanciaSonar(); n++; escribirPantalla(0,0,n); pausa(300); }';
 const {skipping}=equivalent({code,actions:{30:'setButton(1)',150:'setIR(0,1)',170:'camera.azimuth+=.4',200:'paused=true',260:'paused=false;acc=0',300:'camera.distance*=.8'}});
 assert.ok(skipping.draws<210,'la sesión normal omite dibujos: '+skipping.draws);
 assert.ok(skipping.last.simTime>4,'el reloj simulado avanzó');assert.ok(skipping.last.vars,'hay estado del intérprete');
 assert.notEqual(skipping.states.at(-1),skipping.states.at(-4),'el programa sigue ejecutándose con el robot quieto');
});
test('omitir el dibujo no cambia colisiones, empujes, motores ni trayectorias',()=>{
 const code='void setup(){ inicializarMovimiento(); inicializarGolpe(); moverServoGolpe(-1); pausa(600); avanzar(40); pausa(1500); moverServoGolpe(1); pausa(600); detenerse(); pausa(600); girarDerecha(30); pausa(700); avanzar(60); pausa(4000); finPrograma(); } void loop(){}';
 const setup="activeObstacles=[{id:'m',x:R.x+Math.cos(R.th-Math.PI/2)*18-4,y:R.y+Math.sin(R.th-Math.PI/2)*18-4,width:8,height:8,movable:true,visualHeightCm:15},{id:'f',x:R.x+Math.cos(R.th-Math.PI/2)*34-5,y:R.y+Math.sin(R.th-Math.PI/2)*34-5,width:10,height:10,movable:false,visualHeightCm:15}]";
 const {skipping}=equivalent({code,setup,frames:720});
 const end=skipping.last;
 assert.ok(end.trail.length>5,'hay trayectoria');assert.ok(end.physicsEvents.length>0,'hay contactos registrados: la comparación no es vacía');
 assert.ok(skipping.draws<720,'la sesión normal omite dibujos: '+skipping.draws);
});
/* Regla de mantenimiento: todo lo que renderer3d.js lee y puede cambiar tiene que estar en sceneKey(). Si esta prueba falla, el renderer
   ganó (o perdió) una entrada: revisar sceneKey() en simulator.js y solo después actualizar estas listas. */
test('las entradas que lee renderer3d.js son las que sceneKey() contempla',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const src=fs.readFileSync(path.join(__dirname,'..','renderer3d.js'),'utf8').replace(/\/\*[\s\S]*?\*\//g,'').replace(/\/\/.*$/gm,'');
 const reads=re=>[...new Set([...src.matchAll(re)].map(m=>m[1]))].sort().join(' ');
 assert.equal(reads(/\brobot\??\.(\w+)/g),'headYaw heading lineActive strikerAngle trail x y');
 assert.equal(reads(/\bcamera\??\.(\w+)/g),'azimuth distance elevation follow');
 assert.equal(reads(/\bob\??\.(\w+)/g),'height poly visualHeightCm width x y');
 assert.equal(reads(/\bcanvas\??\.(\w+)/g),'getBoundingClientRect getContext height width');
 // HARDWARE es IROH_MECHANICS.spec. Globales: los de BITIRO_RENDER_QUALITY, devicePixelRatio y HEAD_SONAR.params.axisForward van en la clave; el resto son constantes.
 assert.equal(reads(/\bwindow\.(\w+)/g),'BITIRO_RENDER_QUALITY BITIRO_SCENE_VIEW HEAD_SONAR IROH_MECHANICS');
 assert.equal(reads(/\b([A-Z][A-Z0-9_]{3,}\.[\w.]+)/g),'BITIRO_LINE_GEOMETRY.polygons HARDWARE.bottomHeight HARDWARE.halfWidth HARDWARE.length HARDWARE.pivotForward HARDWARE.pivotRight HARDWARE.sonarHeight HARDWARE.topHeight HEAD_SONAR.params.axisForward.value IROH_MECHANICS.spec IROH_MECHANICS.sweepAngle LINE_SENSOR.geometry.front LINE_SENSOR.geometry.spread');
 const h=load();assert.equal(h.js('Object.isFrozen(LINE_SENSOR.geometry)&&Object.isFrozen(IROH_MECHANICS.spec)'),true,'constantes de geometría congeladas');
});
