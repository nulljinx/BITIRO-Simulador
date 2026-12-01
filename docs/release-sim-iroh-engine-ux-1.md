# SIM-IROH-ENGINE-UX-1

> **Estado: candidato local, todavía no integrado ni publicado.** Preparado en la rama `fix/iroh-engine-ux`, que no se ha subido a `origin`. No tiene Pull Request, no se ha ejecutado el CI remoto, no está en `main` y no está desplegado. Los registros anteriores no se editan; los datos de integración, despliegue y rollback se añadirán en un registro nuevo cuando ocurran.

## Identidad

| Campo | Valor |
|---|---|
| Release | `SIM-IROH-ENGINE-UX-1` — mensajes del intérprete y redibujo por invalidación |
| Base | `SIM-IROH-WELCOME-2`, `main` en `55f900c0b0dc41612826399dbc5031ef39fd90b5` (merge del PR #10) |
| Rama de trabajo | `fix/iroh-engine-ux` (solo local) |
| Commit funcional (`approvedCommit`) | `d258ad64a6746ffacd13be92c3ec1d25e518eff8` (C4, contiene las versiones finales de las dos fuentes públicas) |
| `approvedTree` | `79bf3a37a62e08a14f5da2972dd2c75f1ed9578d` |
| Manifiesto de la base | `docs/releases/sim-iroh-welcome-2.pages-manifest.json` (copia byte a byte) · 43 archivos · `approvedCommit` `403e243c8374e5effce0636adfae752644c3a007` · `approvedTree` `7a9b7033660e227e6b44879fbb31ad2a24c2dcd4` · SHA-256 `c8ed94a54a2b926672dee7afde025258f4e335ec999e242d924086aa9e56dda3` |
| Manifiesto de esta release | `scripts/pages-manifest.json` · 43 archivos · SHA-256 `1059f066364c9e81ee354152cd844ed7993e82f1427c219fdc9dfca87b730167` (es el valor de `MANIFEST_SHA256` en `.github/workflows/ci.yml`) |

El manifiesto no referencia el commit que lo contiene ni su propio hash: apunta a C4, el pin vive en `ci.yml` y `baseManifestSha256` apunta al archivo histórico. No hay referencias circulares.

### Commits

| Etapa | Commit | Árbol | Mensaje |
|---|---|---|---|
| C1 | `9ddf0cde33225e0f01ce608edc87a3986a3330ac` | `a9998b2b50d00b5474cb2343f8fec5779e7b4d5b` | `fix(runtime): report line numbers for execution errors` |
| C2 | `6a396a1984917caf0fc9e69ccb374f16fff3ca63` | `7a6df130fb80ffd397f81c615605f2dc10b14269` | `fix(runtime): stop finPrograma warning about movement setup` |
| C3 | `2b2f95ff6fb9094a6e170b49430cf53874584ee0` | `8f46a56f4a9a753b90e071581b956e467fc1965d` | `fix(runtime): explain unsupported Arduino syntax` |
| C4 | `d258ad64a6746ffacd13be92c3ec1d25e518eff8` | `79bf3a37a62e08a14f5da2972dd2c75f1ed9578d` | `perf(render): skip redraw when render inputs are unchanged` |

En C1–C4 `tests/iroh-brand.cjs` y `build-pages.mjs` fallan por diseño (fuentes cambiadas sin manifiesto ni referencia autorizada). Ninguno de ellos es publicable por sí solo; el candidato es el commit posterior a C4 que actualiza manifiesto, pin y guarda.

## Qué cambia

1. **Número de línea en errores de ejecución** (C1): división y resto por cero, argumentos y valores de retorno de funciones propias y errores lanzados por las funciones del robot indican la línea.
2. **`finPrograma()` sin aviso indebido** (C2): pone las órdenes de motor en 0 sin avisar de que falta `inicializarMovimiento()`.
3. **Mensajes para sintaxis de Arduino no disponible** (C3): `delay()`, `millis()`, `const`, `double`, `unsigned`, `char`, `String`, `break`, `continue`, `do`, `switch`, `Serial`, acceso a pines, `#define`, arreglos, operador `?:`, `*=`, `/=`, `%=` y llamadas con punto. Solo cambia el texto de errores que ya ocurrían: ningún programa pasa de válido a inválido ni al revés (prueba diferencial entre C2 y C3, semilla 20261130, 60 000 variantes: sin diferencias de veredicto, línea, AST ni de las 1 526 ejecuciones comparadas).
4. **Redibujo por invalidación** (C4): la escena se dibuja solo cuando cambia alguna entrada del renderer. La simulación, el intérprete y la telemetría no dependen de ello. Regla de mantenimiento en [`architecture.md`](architecture.md), «Redibujo por invalidación».

No cambian física, sensores, calibración, renderer, pistas, estilos, assets, `index.html` ni las claves de almacenamiento: no hay migración de datos del navegador.

## Archivos del artefacto público que cambian (2 de 43)

| Archivo | SHA-256 | Bytes | Antes (WELCOME-2) |
|---|---|---:|---:|
| `iroh-runtime.js` | `36c508c392357d12eb8defb700001d15760401e0f5dcc7bb8b49bb018e8e6723` | 29647 | 24504 |
| `simulator.js` | `19a165518c2349227ab4d9c4d16c227d5cf212d3945f4aae37c2b6bf4ac35a4e` | 45831 | 43655 |

Los otros 41 registros del manifiesto son idénticos a SIM-IROH-WELCOME-2; no se añade ni se retira ninguna ruta pública.

## Protección de integridad (B2)

La guarda de `tests/iroh-brand.cjs` exigía que los 18 archivos protegidos conservaran el hash de SIM-NOFIRVI-1, por lo que cualquier cambio aprobado del runtime la hacía fallar. Se resuelve así:

- **Referencia histórica:** los 18 hashes de SIM-NOFIRVI-1 no cambian. El manifiesto archivado es ahora **obligatorio** (antes, si faltaba, la comparación se omitía) y está fijado por SHA-256 `cd995db8d9c4ec5fb44941fe10ecab03e9d08a9ae9f0e41db34450c7a27cbe24`.
- **Referencia autorizada:** literal en la prueba, solo `iroh-runtime.js` y `simulator.js`. Los otros 16 siguen con su hash histórico. Ningún manifiesto aporta valores esperados.
- **Manifiesto vigente:** debe publicar los 18 archivos protegidos, desde su origen y con el hash esperado.
- **Manifiesto archivado de WELCOME-2:** obligatorio y fijado por SHA-256.
- `tests/protected-hashes.cjs` comprueba sobre copias temporales que cada protección falla por su motivo.

## Integridad de los 43 archivos públicos

Además de la guarda de los 18, `tests/iroh-brand.cjs` construye una referencia que no sale del manifiesto vigente: el manifiesto archivado de SIM-IROH-WELCOME-2, **verificado antes por su SHA-256 literal** `c8ed94a54a2b926672dee7afde025258f4e335ec999e242d924086aa9e56dda3`, con sus 43 rutas y orígenes, sus 41 registros heredados íntegros y los dos registros autorizados (SHA-256 y bytes escritos en la prueba; los tamaños 29647 y 45831 se verificaron contra los blobs de C4). Contra ella se comprueban:

- el conjunto exacto de rutas y el origen, SHA-256 y bytes de cada registro del manifiesto vigente, sin campos de más;
- el SHA-256 y el tamaño de los 43 archivos fuente;
- los campos de identidad: `schema`, `candidate`, `approvedCommit`, `approvedTree`, `baseRelease`, `baseCommit`, `baseApprovedCommit`, `baseApprovedTree` y `baseManifestSha256`.

Los cuatro manifiestos archivados deben existir con su SHA-256 literal: SIM-NOFIRVI-1 `cd995db8d9c4ec5fb44941fe10ecab03e9d08a9ae9f0e41db34450c7a27cbe24`, SIM-IROH-UI-1 `25a4d96e4950feb2695f92b488393326be4e0203bc94bda59540035599326f82`, SIM-IROH-WELCOME-1 `81ea7df53abbdfa54cdbb6ea464bb82e0662b6bcc2db07258f996a8c0c2e8ebd` y SIM-IROH-WELCOME-2 (el citado arriba). No se modificó ninguno y no se añaden dependencias.

**Límites.**

- No reemplaza la revisión humana del Pull Request.
- No protege contra modificar a la vez todas las referencias de confianza y sus guardas (fuentes, manifiesto archivado de WELCOME-2, su SHA-256 literal en la prueba, manifiesto vigente y pin). Se comprobó: ese caso pasa.
- La guarda no usa Git: compara con hashes literales, no demuestra por sí sola que `approvedCommit` contenga las fuentes. Eso se verificó en la validación local.
- El campo `note` del manifiesto solo lo protege el pin.
- Un cambio autorizado futuro de cualquier archivo público exige actualizar la referencia en el mismo commit.

## Goldens

De los diez archivos de `tests/golden/`, solo cambia `runtime.json` respecto de `55f900c`, y solo en seis campos `msg`, editados a mano y autorizados (sin regeneración):

- cinco casos que mostraban el aviso de movimiento tras `finPrograma()` (lectura de línea, sonar, LCD, `while` con acumulador y sensor sin inicializar);
- el error de argumento fuera de rango, que ahora indica la línea.

`tests/runtime-messages.cjs` comprueba que el resto del golden es el de la base. Un cambio futuro autorizado debe actualizar o retirar esa comprobación en el mismo commit.

## Verificación

Resultados locales (WSL2, Node 24.22.1, Chrome for Testing 156.0.8078.4 *headless*) sobre una copia exacta del índice. **El CI remoto no se ha ejecutado.**

| Comprobación | Resultado |
|---|---|
| `node scripts/run-suites.mjs` | 25/25 suites, sin omisiones |
| `node scripts/run-suites.mjs --browser` | 7/7 suites, sin SKIP |
| `tests/runtime-messages.cjs` | 32/32 |
| `tests/render-invalidation.cjs` | 10/10 |
| `tests/render-ui.mjs` | 65 comprobaciones correctas, 0 fallos |
| `tests/sim1.cjs` | 22 comprobaciones SIM-1 |
| `tests/iroh-brand.cjs` | 26 comprobaciones estáticas |
| `tests/protected-hashes.cjs` | 16/16 |
| `build-pages.mjs` desde un `dist/` inexistente, dos veces | 43 archivos; resultado idéntico |
| `verify-dist.mjs` con el pin leído de `ci.yml` | 43 rutas y SHA-256 exactos |
| 43 entradas frente a la referencia independiente, C4 y `dist/` | 41 idénticas, 2 modificadas, ninguna ruta nueva o eliminada |
| Cuatro manifiestos archivados | SHA-256 literales |
| Diez goldens | sin cambios respecto de C4 |
| `git diff --cached --check` | sin avisos |

El proyecto no tiene lint ni comprobación de tipos.

**Controles negativos** (copias desechables). La guarda detecta:

- la modificación de cada uno de los 18 archivos protegidos;
- la modificación de cada uno de los otros 25 (entre ellos `index.html`), sola o junto con su registro del manifiesto **y** el pin de CI;
- una ruta pública sustituida o renombrada, un origen cambiado, dos registros intercambiados, un tamaño alterado y un campo añadido;
- cada campo de identidad alterado, añadido o eliminado;
- la modificación y la eliminación de cada uno de los cuatro manifiestos archivados.

En los casos que reescriben el manifiesto y el pin, `build-pages.mjs` y `verify-dist.mjs` pasan: la barrera automática es la guarda (job `node-tests`). `verify-dist.mjs` detecta el manifiesto vigente cambiado sin actualizar el pin, archivos de `dist/` modificados, añadidos o eliminados y la falta de `MANIFEST_SHA256`.

**Margen en CI (indicio, no medición del runner):** `render-ui` tardó 82 s en local y 83 s restringido a 2 CPU lógicas con la máquina cargada (límite por suite: 300 s). `iroh-brand-ui` tardó 294,4 s en la primera pasada y 300,4 s en la pasada final de la validación de C5 (límite propio de esa suite: 600 s); en la primera pasada tras ampliar la integridad tardó 306,0 s, con otra tarea pesada en la máquina. La suma de las siete suites de navegador fue de unos 8 minutos (límite del job: 30). No se ampliaron los timeouts de CI ni los del ejecutor.

## Rendimiento (C4)

No se repitió tras ampliar la integridad: las fuentes públicas no cambiaron.

Medido con Chrome 156 *headless* en WSL2, con GPU por software, comparando la base con C4; `simulator.js` no ha cambiado desde la medición. «4×» es la ralentización de CPU emulada por Chrome. Medianas de las repeticiones 1–4:

| Escenario | Ocupación del hilo principal, base → candidato | Observación |
|---|---|---|
| Reposo, 1× | 26,9 % → 4,3 % | 0 escenas redibujadas |
| Reposo, 4× | 93,0 % → 17,1 % | 0 escenas redibujadas |
| Robot quieto ejecutando, 1× | 26,7 % → 5,0 % | mismo tiempo simulado por tiempo real |
| Robot quieto ejecutando, 4× | 92,1 % → 16,6 % | mismo tiempo simulado por tiempo real |
| Movimiento, 1× | 27,3 % → 26,2 % | **sin diferencia demostrada** |
| Movimiento, 4× | 98,9 % → 98,6 % | **sin conclusión**: muy disperso |

**Incremento de latencia aceptado:** en reposo y 1×, la respuesta a cámara y zoom es unos 2 ms más lenta (medianas: cámara +1,9 ms, zoom +2,5 ms; con el robot quieto ejecutando, +2,3 y +2,7 ms), en 4 de 4 repeticiones.

**Limitaciones de método:**

- Cuatro repeticiones. Las repeticiones 5–7 se excluyeron por carga ajena en la máquina y la primera corrida se descartó entera; **el criterio de exclusión se fijó después de obtener los datos**, sin umbral previo.
- *Headless* y GPU por software: no representan un computador escolar.
- No se declara mejora en movimiento ni equivalencia: con CPU ralentizada la dispersión (cuadros por segundo del candidato entre 38 y 58) no permite descartar una regresión.
- No se midieron `LayoutCount` ni `LayoutDuration`.

## Limitaciones conocidas y restricciones

- **La pista se identifica por objeto:** cambiar su geometría exige crear un objeto nuevo. Una mutación en sitio no se redibuja.
- **El rastro se identifica por longitud y extremos:** un cambio de puntos intermedios no se detectaría. Hoy ningún código lo hace.
- La guarda de entradas del renderer es textual: no ve desestructuración, alias ni lecturas desde otro módulo.
- `window.BITIRO_INVALIDATE_SCENE` se exporta y no se usa.
- **Sin validación en equipos escolares.**
- **Sin prueba de pérdida real del contexto Canvas:** `contextrestored` solo se comprobó con un evento sintético.
- Solo se validó Chromium; Safari, Firefox y dispositivos reales están pendientes.
- Intérprete (preexistente, no corregido): lee como máximo 20 caracteres por número y 60 por identificador; `toString()` y `constructor()` como llamada dan «error interno»; `(float)x` e `int const x` conservan el mensaje genérico.
- Las pruebas de navegador son informativas en GitHub (`continue-on-error`). Para aprobar esta release hay que **comprobar que se ejecutaron y pasaron, sin SKIP**.

## Publicación, verificación y rollback (previsto, nada ejecutado)

Cada paso requiere su autorización. **Fusionar en `main` publica el sitio.** El procedimiento operativo está en [`deployment-and-rollback.md`](deployment-and-rollback.md), «Despliegue de SIM-IROH-ENGINE-UX-1».

1. Subir la rama y abrir un Pull Request contra `main`.
2. Exigir `pages-build` y `node-tests` en verde y revisar en el registro que `browser-tests` ejecutó las 7 suites correctamente, con su duración.
3. Inmediatamente antes del merge, anotar en Cloudflare Pages el deployment de producción activo (ID, commit, fecha y estado) y confirmar que puede restaurarse. Ese es el destino del rollback; este documento no registra ni asume ningún ID.
4. Comprobar por HTTPS qué sirve producción contra el manifiesto que corresponda a ese commit (si es `55f900c`: el archivado de SIM-IROH-WELCOME-2). Si no coincide, no fusionar.
5. Fusionar y esperar el deployment.
6. Verificar por HTTPS los **43 archivos** contra `scripts/pages-manifest.json` con el procedimiento de [`deployment-and-rollback.md`](deployment-and-rollback.md), «Comprobación por HTTPS»: 41 por SHA-256, y `404.html` y `_headers` por comportamiento.
7. Comprobar en el navegador: entrar desde la bienvenida; ejecutar un programa con movimiento y otro que termine con `finPrograma()`; provocar un error con `delay()` y una división por cero; cámara, zoom y cambio de pista con el robot detenido; volver desde otra pestaña; código guardado intacto; consola y CSP sin errores. Probar, cuando sea posible, en un computador escolar.

**Criterios de rollback:** un hash distinto; `404.html` o `_headers` alterados; una escena que no se actualiza o queda en blanco; un programa antes válido que deja de ejecutarse; errores de consola o de CSP; código guardado que no se conserva.

**Rollback:** `Rollback to this deployment` sobre el anotado en el paso 3; verificar por HTTPS contra el manifiesto de ese deployment; después, revertir el merge mediante Pull Request o pausar los despliegues automáticos (cambio de Cloudflare que requiere autorización), porque el rollback no cambia la rama de producción.

## Pendiente, fuera de esta release

ENGINE-TIME-1, ENGINE-CONTACT-1, optimización 5B, validación en hardware escolar, mejoras del lenguaje, división de semestres, panel administrativo y analítica.
