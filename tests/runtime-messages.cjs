'use strict';
/* ENGINE-UX-1 · Mensajes del intérprete: línea de los errores de ejecución, finPrograma() y sintaxis no disponible. */
const test=require('node:test'),assert=require('node:assert/strict');
const {load}=require('./sim1/harness.cjs');
const plain=h=>h.el('msg').innerHTML.replace(/<[^>]+>/g,'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
function run(code,ticks=600){const h=load();h.program(code);h.tick(ticks);return h;}
const L=(...l)=>l.join('\n');
function errorAt(code,line,re){
 const h=run(code),m=plain(h);
 assert.match(m,new RegExp('Error \\(línea '+line+'\\): '),m);assert.match(m,re,m);
 assert.deepEqual(h.js('[R.L,R.R,running,mode]').join(),'0,0,0,idle','el error detiene motores y programa');
}
const END='void loop(){}';
/* El golden de runtime solo puede diferir de la base 55f900c en los seis «msg» autorizados en ENGINE-UX-1. El hash es el del archivo de
   la base con esos seis valores enmascarados: cualquier otro cambio (pose, motores, variables, LCD, estado, otro mensaje, orden o formato)
   lo altera. Si en el futuro el golden cambia con autorización, esta comprobación se retira o se actualiza en ese mismo cambio. */
test('golden de runtime: idéntico a la base salvo los seis «msg» autorizados',()=>{
 const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
 const AUTH=['lectura de línea (S01 inicio)','sonar con caja de práctica','LCD escribirPantalla(col,fila,valor)','while con acumulador','error: argumento fuera de rango','aviso estricto: sensor sin inicializar'];
 let masked=0;
 const text=fs.readFileSync(path.join(__dirname,'golden','runtime.json'),'utf8').split('\n').map(line=>{
  if(!AUTH.some(label=>line.startsWith('{"label":'+JSON.stringify(label)+',')))return line;
  masked++;return line.replace(/"msg":"(?:[^"\\]|\\.)*"/,'"msg":"·"');
 }).join('\n');
 assert.equal(masked,AUTH.length,'cada caso autorizado aparece exactamente una vez');
 assert.equal(crypto.createHash('sha256').update(text).digest('hex'),'7df994a4822667ba53462754c105a531528c511f70c6c0416bba49bd8f55c4a8');
});
test('línea: división y resto por cero',()=>{
 errorAt(L('void setup(){',' int z=0;',' int x=10/z;','}',END),3,/dividir por cero/);
 errorAt(L('void setup(){',' int z=0;',' int x=10%z;','}',END),3,/resto con divisor cero/);
});
test('línea: argumentos inválidos de funciones del robot',()=>{
 errorAt(L('void setup(){',' inicializarSensores();',' int x=leerLineaNormalizada(7);','}',END),3,/El sensor debe ser/);
 errorAt(L('void setup(){',' pausa(-1);','}',END),2,/pausa\(\) necesita/);
});
test('línea: la instrucción dentro de una función propia, no la llamada',()=>{
 errorAt(L('int mitad(int d){',' return 10/d;','}','void setup(){',' int a=mitad(0);','}',END),2,/dividir por cero/);
});
test('línea: llamadas anidadas',()=>{
 errorAt(L('int c(int d){',' return 1/d;','}','int b(int d){',' return c(d);','}','void setup(){',' int a=b(0);','}',END),2,/dividir por cero/);
});
/* 1e15 es finito; su producto 21 veces desborda a Infinity dentro de la expresión, antes de llegar a coerce(). */
const INF=Array(21).fill('g').join('*'),HUGE='float g=1000000000000000.0;';
test('línea: argumento no finito a una función propia → la llamada, no la declaración del parámetro',()=>{
 errorAt(L('float igual(',' float v){',' return v;','}','void setup(){',' '+HUGE,' float r=igual('+INF+');','}',END),7,/valor finito/);
});
test('línea: retorno no finito de una función propia → la línea del return, no la llamada',()=>{
 errorAt(L(HUGE,'float enorme(){',' return '+INF+';','}','void setup(){',' float r=enorme();','}',END),3,/valor finito/);
});
test('error con el robot ya en movimiento: parada completa y nada posterior se ejecuta',()=>{
 const h=load();h.program(L('void setup(){',' inicializarMovimiento();',' avanzar(40,60);',' pausa(500);',' int z=0;',' int x=1/z;',
  ' avanzar(90);',' escribirPantalla(0,0,1);','}','void loop(){ avanzar(70); }'));
 const state=()=>h.js('[running,mode,R.L,R.R,wheel.left,wheel.right].join()'),pose=()=>h.js('[R.x,R.y,R.th].join()');
 const start=pose();h.tick(30);   // 0,25 s: todavía dentro de pausa(500)
 assert.equal(h.js('[running,mode,R.L,R.R].join()'),'1,code,40,60');
 assert.ok(h.js('wheel.left>0&&wheel.right>0'),'las ruedas ya giran');assert.notEqual(pose(),start,'el robot ya se desplazó');
 h.tick(120);
 assert.match(plain(h),/Error \(línea 6\): No se puede dividir por cero/);assert.equal(state(),'0,idle,0,0,0,0');
 const stopped=pose(),message=plain(h);h.tick(240);
 assert.equal(state(),'0,idle,0,0,0,0');assert.equal(pose(),stopped,'el robot no vuelve a moverse');
 assert.equal(plain(h),message,'no hay mensajes posteriores');assert.equal(h.js('lcd.join("").trim()'),'','escribirPantalla() posterior no se ejecutó');
});
test('línea: dentro de ciclos while y loop',()=>{
 errorAt(L('void setup(){',' int i=3;',' while(i>=0){','  i--;','  int x=6/i;',' }','}',END),5,/dividir por cero/);
 errorAt(L('int n=3;','void setup(){}','void loop(){',' n--;',' int x=6/n;','}'),5,/dividir por cero/);
});
test('línea: después de una pausa y de botonInicio()',()=>{
 errorAt(L('void setup(){',' pausa(500);',' int z=0;',' int x=1/z;','}',END),4,/dividir por cero/);
 const h=load();h.program(L('void setup(){',' botonInicio();',' int z=0;',' int x=1/z;','}',END));h.tick(30);h.js('setButton(1)');h.tick(30);
 assert.match(plain(h),/Error \(línea 4\)/);
});
test('línea: operación en una condición y expresión de varias líneas (línea del operador)',()=>{
 errorAt(L('void setup(){',' int z=0;',' if(1/z){}','}',END),3,/dividir por cero/);
 errorAt(L('void setup(){',' int z=0;',' int x=5+','  8','  /z;','}',END),5,/dividir por cero/);
});

/* finPrograma() */
const warnRe=/sin llamar antes a inicializarMovimiento/;
function finished(h){
 assert.equal(h.js('[halt,running,mode,R.L,R.R,wheel.left,wheel.right].join()'),'1,0,idle,0,0,0,0');
 assert.equal(h.el('statusBadge').textContent,'FINALIZADO');
}
test('finPrograma() sin inicializar movimiento: sin aviso falso',()=>{
 const h=run(L('void setup(){ finPrograma(); }',END));assert.doesNotMatch(plain(h),warnRe);finished(h);
});
test('finPrograma() con el robot en movimiento: detiene órdenes y ruedas',()=>{
 const h=load();h.program(L('void setup(){ inicializarMovimiento(); avanzar(60); pausa(500); finPrograma(); avanzar(90); }',END));
 h.tick(30);assert.ok(h.js('wheel.left')>0);h.tick(120);finished(h);
});
test('finPrograma() desde función propia y dentro de ciclos: nada posterior se ejecuta',()=>{
 for(const code of [
  L('void fin(){ finPrograma(); }','void setup(){ inicializarSensores(); fin(); escribirPantalla(0,0,1); }',END),
  L('void setup(){ int i=0; while(1){ i++; if(i==3){ finPrograma(); } } escribirPantalla(0,0,1); }',END),
  L('void setup(){}','void loop(){ finPrograma(); escribirPantalla(0,0,1); }')]){
  const h=run(code);finished(h);assert.doesNotMatch(plain(h),warnRe);assert.equal(h.js('lcd[0].trim()'),'');
 }
});
test('reinicio y nueva ejecución después de finPrograma()',()=>{
 const h=run(L('void setup(){ finPrograma(); }',END));finished(h);
 h.js('resetRobot()');assert.equal(h.js('[halt,running,mode,simTime].join()'),'0,0,idle,0');
 h.program(L('void setup(){ inicializarMovimiento(); avanzar(30); }',END));h.tick(60);
 assert.equal(h.js('[halt,mode,R.L,R.R].join()'),'0,code,30,30');
});
const OK='✔ Sintaxis validada. Intérprete didáctico en ejecución…';
test('finPrograma() tras usar solo sensores o solo la pantalla: ningún aviso y nada posterior',()=>{
 const sensors=run(L('void setup(){ inicializarSensores(); int d=leerDistanciaSonar(); int a=leerLineaNormalizada(1); finPrograma(); }',END));
 finished(sensors);assert.equal(plain(sensors),OK);
 const screen=run(L('void setup(){ inicializarPantalla(); escribirPantalla(0,0,7); finPrograma(); escribirPantalla(0,1,9); }',END));
 finished(screen);assert.equal(plain(screen),OK);assert.equal(screen.js('lcd.map(x=>x.trim()).join("|")'),'7|');
});
test('finPrograma() tras desplazarse: el robot queda quieto y nada posterior se ejecuta',()=>{
 const h=load();h.program(L('void setup(){ inicializarMovimiento(); avanzar(40,60); pausa(500); finPrograma(); avanzar(90); escribirPantalla(0,0,1); }',
  'void loop(){ avanzar(70); }'));
 const pose=()=>h.js('[R.x,R.y,R.th].join()'),start=pose();h.tick(30);
 assert.equal(h.js('[running,mode,R.L,R.R].join()'),'1,code,40,60');
 assert.ok(h.js('wheel.left>0&&wheel.right>0'),'las ruedas ya giran');assert.notEqual(pose(),start,'el robot ya se desplazó');
 h.tick(120);finished(h);const stopped=pose();h.tick(240);
 finished(h);assert.equal(pose(),stopped,'el robot no vuelve a moverse');assert.equal(plain(h),OK);assert.equal(h.js('lcd.join("").trim()'),'');
});
test('finPrograma() desde funciones propias anidadas y después de una pausa',()=>{
 const nested=run(L('void c(){ finPrograma(); escribirPantalla(0,0,1); }','void b(){ c(); escribirPantalla(0,0,2); }',
  'void a(){ b(); avanzar(90); }','void setup(){ a(); escribirPantalla(0,0,3); }','void loop(){ avanzar(70); }'));
 finished(nested);assert.equal(plain(nested),OK);assert.equal(nested.js('lcd.join("").trim()'),'');
 const paused=load();paused.program(L('void setup(){ pausa(500); finPrograma(); avanzar(90); }',END));
 paused.tick(30);assert.equal(paused.js('[halt,running,mode].join()'),'0,1,code','todavía en la pausa');
 paused.tick(120);finished(paused);assert.equal(plain(paused),OK);
});
test('finPrograma() no borra los avisos legítimos anteriores ni agrega otros',()=>{
 const h=run(L('void setup(){ int a=lineaCentral(); avanzar(30); moverServoGolpe(1); finPrograma(); }',END));finished(h);
 assert.deepEqual(plain(h).split('\n'),[OK,
  '⚠ Leíste un sensor sin llamar antes a inicializarSensores(): el robot real no entregaría lecturas válidas.',
  '⚠ Usaste un comando de movimiento sin llamar antes a inicializarMovimiento(): el robot real no se movería.',
  '⚠ Inicializa el golpe con inicializarGolpe() antes de moverlo.']);
 const fast=run(L('void setup(){ inicializarMovimiento(); avanzar(150); finPrograma(); }',END));finished(fast);
 assert.deepEqual(plain(fast).split('\n'),[OK,'⚠ Las velocidades van de 0 a 100: el valor se limitó.']);
});
test('tras finPrograma(), un programa nuevo no hereda inicialización ni parada',()=>{
 const h=run(L('void setup(){ inicializarMovimiento(); finPrograma(); }',END));finished(h);
 h.program(L('void setup(){ avanzar(30); }',END));h.tick(60);
 assert.match(plain(h),warnRe);assert.equal(h.js('[halt,running,mode].join()'),'0,1,code');
});
test('retroceder() y los giros sin inicializar SIGUEN avisando',()=>{
 for(const c of ['retroceder(30);','girarDerecha(30);','girarIzquierda(30);'])assert.match(plain(run(L('void setup(){ '+c+' }',END))),warnRe,c);
});
test('avanzar() y detenerse() sin inicializar SIGUEN avisando',()=>{
 for(const c of ['avanzar(30);','detenerse();'])assert.match(plain(run(L('void setup(){ '+c+' }',END))),warnRe,c);
});

/* Sintaxis no disponible */
const NI=/todavía no está disponible en este simulador/,RE=/En el simulador no se usa/;
const S=body=>'void setup(){ '+body+' } void loop(){}';
const rejected=[
 ['const global','const int U=1; '+S(''),NI,/«const»/],['const local',S('const int U=1;'),NI,/«const»/],
 ['double global','double k=1.5; '+S(''),NI,/«float»/],['double local',S('double k=1.5;'),NI,/«float»/],
 ['unsigned','unsigned long t=0; '+S(''),NI,/«unsigned»/],['String',S('String s="a";'),NI,/«String»/],['char',S('char c=1;'),NI,/«char»/],
 ['break',S('while(1){ break; }'),NI,/«break»/],['continue',S('while(1){ continue; }'),NI,/«continue»/],['do',S('do { } while(1);'),NI,/«do/],
 ['switch con case',S('int x=1; switch(x){ case 1: x=2; }'),NI,/«switch»/],['switch vacío',S('int x=1; switch(x){}'),NI,/«switch»/],
 ['*=',S('int x=2; x*=3;'),NI,/x = x \* \(valor\)/],['/=',S('int x=2; x/=3;'),NI,/«\/=»/],['%=',S('int x=2; x%=3;'),NI,/«%=»/],
 ['arreglo','int v[3]; '+S(''),NI,/arreglos/],['ternario',S('int x=1?2:3;'),NI,/condición \?/],
 ['millis',S('long t=millis();'),NI,/«millis\(\)».*No hay una función para leer el tiempo/],['#define usado','#define U 500\n'+S('int x=U;'),NI,/int U = /],
 ['#define como función','#define F(a) a\n'+S('F(1);'),NI,/«F» como una función propia/],
 ['#define alias llamado','#define andar avanzar\n'+S('andar(30);'),NI,/escribe directamente/],
 ['delay',S('delay(100);'),RE,/pausa/],['Serial',S('Serial.begin(9600);'),RE,/escribirPantalla/],['digitalWrite',S('digitalWrite(1,1);'),RE,/pines/],
 ['objeto',S('servo.write(1);'),NI,/sin punto/],
];
test('sintaxis no disponible: mensaje específico, con línea exacta y sin ejecutar nada',()=>{
 for(const [name,code,kind,hint] of rejected){
  // Dos líneas en blanco por delante: el error queda en la 3, o en la 4 si hay un «#define» antes.
  const h=run('\n\n'+code,3),m=plain(h),line=code.startsWith('#define')?4:3;
  assert.match(m,new RegExp('Error \\(línea '+line+'\\):'),name+': '+m);assert.match(m,kind,name+': '+m);assert.match(m,hint,name+': '+m);assert.equal(h.js('running'),0,name);
 }
});
test('los errores de escritura conservan su mensaje',()=>{
 for(const [code,re] of [[S('int x=1'),/Falta «;»/],[S('x=1;'),/no está declarada/],[S('avanzzar(1);'),/¿Quisiste escribir «avanzar\(\)»\?/],
  [S('if(1&1){}'),/«&&»/],[S('int x=1 @ 2;'),/Símbolo no válido «@»/],[S('for(;;){}'),/«for» no está disponible/]]){
  const m=plain(run(code,3));assert.match(m,re,code);if(!/for/.test(code))assert.doesNotMatch(m,NI,code);
 }
});
test('un símbolo mal tecleado o un «#define» comentado no se anuncian como función no disponible',()=>{
 for(const [code,re] of [[S('avanzar(30):'),/Símbolo no válido «:»/],[S('int x=1; switch(x):'),/Símbolo no válido «:»/],
  [S('avanzar[30];'),/Símbolo no válido «\[»/],[S('if[1]{}'),/Símbolo no válido «\[»/],[S('detenerse();]'),/Símbolo no válido «\]»/],
  [S('detenerse.();'),/Símbolo no válido «\.»/],[S('float k=.5;'),/Símbolo no válido «\.»/],[S('"Serial".x;'),/Símbolo no válido «\.»/],
  ['/*\n#define U 5\n*/\n'+S('int x=U;'),/«U» no está declarada/],['void switch(int a){} '+S('switch(1)'),/Falta «;»/]]){
  const m=plain(run(code,3));assert.match(m,re,code+' → '+m);assert.doesNotMatch(m,NI,code);
 }
});
test('el aviso de «switch» y las expresiones multilínea conservan la línea',()=>{
 errorAt(L('void setup(){','int x=1;','switch(x','){','}','} void loop(){}'),4,/«switch»/);
 errorAt(L('void setup(){','int t=1 +','millis();','} void loop(){}'),3,/«millis\(\)»/);
 errorAt(L('void setup(){','int x=2;','x*=','3;','} void loop(){}'),3,/«\*=»/);
});
test('las alternativas que sugieren los mensajes las admite el intérprete',()=>{
 for(const code of [S('int limite=500; float k=0.5; long n=0;'),S('pausa(100);'),S('escribirPantalla(0,0,5);'),S('int x=2; x = x * (1+2); x = x / (2); x = x % (3);'),S('int x=0; x=x+1; while(x<3){ x=x+1; }'),
  S('int i=0; while(i<3){ if(i==1){ i=i+2; } else if(i==2){ i=i+1; } else { i++; } }'),'int F(int a){ return a; } '+S('int x=F(1);')]){
  const m=plain(run(code,20));assert.doesNotMatch(m,/Error/,code+' → '+m);
 }
});
test('delay(): explica que pausa() no devuelve valor, en cualquier posición y con la línea exacta',()=>{
 const re=/En el simulador no se usa «delay\(\)».*«pausa\(milisegundos\);» como una instrucción independiente\. «pausa\(\)» no devuelve ningún valor/;
 for(const [code,line] of [[L('void setup(){','delay(1000);','} void loop(){}'),2],
  [L('void setup(){','','int x = delay(1000);','} void loop(){}'),3],
  [L('void setup(){','avanzar(','delay(1000));','} void loop(){}'),3],
  [L('void esperar(){','delay(1000);','}','void setup(){ esperar(); } void loop(){}'),2]])errorAt(code,line,re);
 // La alternativa vale como instrucción y se rechaza como valor, como dice el mensaje.
 assert.doesNotMatch(plain(run('void esperar(){ pausa(1000); } '+S('esperar();'),5)),/Error/);
 assert.match(plain(run(S('int x=pausa(1000);'),3)),/void/);
});
test('precisión: los mensajes no prometen equivalencias',()=>{
 for(const [code,res] of [[S('const int U=1;'),[/no es una constante: su valor se puede cambiar/]],
  [S('double k=1.5;'),[/«float», que no garantiza la misma precisión/]],
  [S('unsigned int u=0;'),[/no se comportan necesariamente como un tipo sin signo/]],
  [S('Serial.println(1);'),[/no hay comunicación serial/,/no reemplaza a «Serial»/]],
  [S('do { } while(1);'),[/al menos una vez/,/una vez antes y otra vez dentro/]],
  [S('long t=millis();'),[/como una instrucción independiente/]]]){
  const m=plain(run(code,3));for(const re of res)assert.match(m,re,code+' → '+m);
 }
});
test('ningún mensaje afirma que no es un error de escritura; los heurísticos invitan a revisarlo',()=>{
 for(const [name,code] of rejected)assert.doesNotMatch(plain(run(code,3)),/no es un error de escritura/,name);
 for(const body of ['int v[3];','int x=1?2:3;','servo.write(1);','int x=2; x*=3;','int x=2; x * = 3;'])
  assert.match(plain(run(S(body),3)),/revisa cómo está escrita la línea/,body);
});
test('sigue siendo válido lo que ya lo era',()=>{
 for(const code of ['#include <KnightRoboticsLibs_Iroh.h>\n'+S(''),'#define SIN_USO 5\n'+S(''),'#define U 500\nint U=3; '+S('int x=U;'),
  S('int double=1; double=double+1; int switch=2; switch+=1; int break=0; break++; int do=1; do=2; int const=1; const=2;'),
  'void delay(int a){} int millis(){ return 1; } '+S('delay(1); int x=millis();'),'void switch(int a){} '+S('switch(1);')]){
  const m=plain(run(code,5));assert.doesNotMatch(m,/Error/,code+' → '+m);
 }
});
test('todos los programas incluidos en el editor siguen compilando',()=>{
 const h=load();const n=h.js('EJ.length');for(let i=0;i<n;i++){h.program(h.js('EJ['+i+']'));assert.doesNotMatch(plain(h),/Error/,'EJ['+i+']');}
});
