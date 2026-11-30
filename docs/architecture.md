# Arquitectura actual de BITIRO Simulador

> **Aviso (SIM-NOFIRVI-1):** las referencias a wheelbase de 10 cm, sonar a 7,40 cm y modelo IROH 3D describen el experimento `experiment/measured-geometry-iroh3d`, no el runtime oficial (ruedas 12 cm, sonar 9,83 cm).

## Vista general

BITIRO Simulador es una aplicación web estática. No hay backend, base de datos ni servidor de ejecución: el programa del estudiante, la física y el renderer corren en el navegador.

```text
UI / editor
    ↓
iroh-runtime.js
    ↓
simulator.js ───────── scenario-props.js
    ↓                        ↓
strike-physics.js        active world
    ↓
renderer3d.js
```

Las pistas (`tracks.js`, `extra-tracks.js`) describen suelo/geometría. El escenario (`scenario-props.js`) describe objetos físicos configurables. El currículo no forma parte del motor.

## Runtime

`iroh-runtime.js` implementa:

- lexer/parser del subconjunto Arduino/C++;
- validación previa;
- scopes y tipos;
- funciones del robot;
- funciones propias del estudiante;
- scheduler cooperativo.

### Scheduler

La ejecución es determinista y cooperativa. Las expresiones y sentencias que pueden entrar a funciones propias se ejecutan mediante generadores. `pausa()` y `botonInicio()` propagan `yield` a través de llamadas anidadas hasta el ciclo de simulación.

No se usan Promises, `setTimeout` o `setInterval` para el tiempo pedagógico.

`finPrograma()` corta el programa completo; `return` solo termina la función actual.

Profundidad máxima: 64 llamadas anidadas.

## Ciclo de simulación

`simulator.js` usa `FIXED_DT = 1/120 s`. El renderer puede dibujar a otra frecuencia, pero el estado físico avanza en pasos fijos. Esto permite pruebas reproducibles y goldens deterministas.

Componentes principales del estado:

- pose y consignas del robot;
- ruedas actuales;
- entradas IR/Pulsador;
- LCD;
- garra;
- obstáculos activos;
- tiempo simulado;
- modo (idle/code/demo);
- pausa/espera de Pulsador.

## Movimiento

La cinemática es diferencial. Las órdenes se convierten a velocidades lineales de rueda y se integran con subpasos para reducir tunneling.

El wheelbase de física es 10,0 cm (PHYSICALLY_MEASURED, PHYSICAL-GEOMETRY-2). El renderer legacy aún dibuja centros de ruedas a 18,2 cm: es un desajuste VISUAL pendiente de la integración IROH 3D (ver [`physical-geometry.md`](physical-geometry.md)).

## Física de garra y cajas

`strike-physics.js` es la fuente compartida de geometría y contacto.

Dos casos separados:

1. **servo gira** (`advance`): resuelve el arco de la barra y desplaza cajas por contacto;
2. **robot se traslada con barra fija** (`advanceRobotPose`): una caja movible puede avanzar con la barra mientras exista una solución sin penetración.

Se validan límites del arena, cuerpo, barra y colisión caja-caja. No hay fuerzas a distancia.

## Sensores

### Línea

`calibration.js` define geometría, valores brutos, normalización y perfil persistido.

### Sonar

El sonar se calcula en `simulator.js` mediante ray casting contra AABB de cajas. Actualmente está fijo al frente; HEAD-SERVO deberá acoplar su orientación a yaw.

### IR y Pulsador

Son entradas manuales de UI, no sensores físicos automáticos de las cajas.

## Pistas y escenarios

`TRACK` y `SCENARIO PROP` están separados.

- `tracks.js` y `extra-tracks.js`: geometría de suelo;
- `scenario-props.js`: cajas predeterminadas, validación y persistencia;
- `scenario-editor.js`: edición accesible top-down;
- `activeObstacles`: copia mutable usada por la física durante una ejecución.

Reiniciar reconstruye `activeObstacles` desde la configuración guardada; mover una caja físicamente no modifica la configuración persistente.

## Renderer

`renderer3d.js` es un renderer procedural sobre Canvas con proyección perspectiva. No usa Three.js ni un modelo CAD. Comparte geometría crítica de la garra con `strike-physics.js` para evitar divergencia visual/física.

### Redibujo por invalidación (ENGINE-UX-1)

El bucle de animación llama a `render(true)`, que omite el dibujo si ninguna entrada visual cambió. `draw()` y las llamadas directas a `render()` dibujan siempre.

Tres responsabilidades separadas dentro de cada cuadro:

| Parte | Qué hace | ¿Depende de la invalidación? |
|---|---|---|
| Simulación | `update()` avanza reloj, intérprete, motores, física y trazas con paso fijo | No |
| Telemetría | `updateTelemetry()` actualiza el DOM cada 4 cuadros | No |
| Renderizado | `render(true)` calcula la pose interpolada y la clave, y dibuja la escena si cambió | Sí, solo esta |

- `sceneKey(robot)` devuelve una cadena con el valor actual de las entradas del renderer. Si es igual a la del último dibujo, los píxeles serían los mismos. La pose interpolada y la clave se calculan en todos los cuadros: lo que se ahorra es `renderScene3D()`, no ese cálculo.
- `invalidateScene()` descarta la clave guardada para que el siguiente cuadro dibuje. Se usa cuando los píxeles pueden perderse sin que cambie ninguna entrada: `visibilitychange`, `pageshow` y `contextrestored`.

Regla de mantenimiento para `sceneKey()` (en `simulator.js`):

1. Todo lo que `renderer3d.js` lea y pueda cambiar durante la sesión debe estar en la clave: propiedades del robot, de la cámara o de un obstáculo, dimensiones del canvas, variables globales y parámetros de calibración.
2. Una constante solo puede quedar fuera si está congelada o no cambia nunca.
3. La pista se identifica por objeto: para cambiar su geometría hay que crear un objeto nuevo, no mutarlo.
4. Si los píxeles pueden perderse sin que cambie ninguna entrada (pestaña o contexto gráfico restaurados), se llama a `invalidateScene()`.
5. `tests/render-invalidation.cjs` enumera lo que lee el renderer. Si esa prueba falla, primero se revisa `sceneKey()`, después se actualiza la lista y se añade el caso nuevo allí y en `tests/render-ui.mjs` (comparación píxel a píxel con un redibujo forzado).

El rastro se identifica por su longitud y sus dos extremos. Es válido porque solo crece por el final y recorta por el principio, o se vacía; si algún cambio llega a modificar puntos intermedios, la clave debe ampliarse.

Límite de la guarda: es textual y no detecta una entrada leída por desestructuración, por alias o desde otro módulo. Tampoco detecta una mutación en sitio de un objeto identificado por referencia (la pista) ni una entrada que `sceneKey()` lea mal. Esos casos requieren revisión manual.

Procedimiento para comprobar imágenes obsoletas:

1. `CHROME_BIN=<chrome> node tests/render-ui.mjs` (o `node scripts/run-suites.mjs --browser`).
2. Para una entrada nueva, cambiarla sin llamar a `draw()`, esperar a que el bucle la vea y comparar, en una misma tarea, `canvas.toDataURL()` antes y después de `draw()`. Deben ser idénticos.
3. Comprobar además que el cambio produjo al menos un redibujo y que después hay cero.
4. Como control negativo, quitar la entrada de `sceneKey()` en una copia desechable: las pruebas deben fallar.

Alcance de lo probado: `pageshow` se comprueba con una restauración real desde bfcache y con un evento sintético; `contextrestored`, **solo con un evento sintético** (no se provocó una pérdida real del contexto gráfico). Las pruebas usan Chrome headless; no sustituyen una comprobación en los equipos del aula.

## Storage

Claves principales:

```text
bitiro:line-calibration:v1
bitiro:standalone:code:<trackId>
bitiro:standalone:scenario:v1:<trackId>
```

El código y los escenarios se guardan por pista. El almacenamiento bloqueado debe degradar sin romper la simulación.

## Separación demo / código

La demostración guiada usa un controlador propio y nunca se considera evidencia de que un programa del estudiante resolvió una actividad.

`Ejecutar código` aplica únicamente el algoritmo escrito por el usuario.

## Tests

Las suites se dividen por contrato:

- geometría de pistas;
- smoke/regresión;
- goldens y determinismo;
- UI;
- sintaxis;
- escenario;
- `botonInicio()`;
- garra;
- funciones propias.

Los goldens caracterizan comportamiento deliberadamente congelado. Cambiarlos exige una decisión explícita, no una regeneración automática.

## Dirección futura

La arquitectura aprobada a futuro separa `core/sim`, `core/spec`, `core/tracks`, runtime y escena/UI. Esa migración no debe cambiar por sí sola la autoridad física ni introducir lógica curricular en el motor.
