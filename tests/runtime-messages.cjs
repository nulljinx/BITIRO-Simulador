'use strict';
/* ENGINE-UX-1 · Mensajes del intérprete: línea de los errores de ejecución. */
const test=require('node:test'),assert=require('node:assert/strict');
const {load}=require('./sim1/harness.cjs');
const plain=h=>h.el('msg').innerHTML.replace(/<[^>]+>/g,'');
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
