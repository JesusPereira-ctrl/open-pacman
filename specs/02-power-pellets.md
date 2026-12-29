# SPEC 02 — Power pellets y modo asustado

> **Status:** Aprobado
> **Depends on:** SPEC 01
> **Date:** 2026-12-28
> **Objective:** Añadir cuatro power pellets en las esquinas que activan un modo asustado de 6 segundos en el que los fantasmas huyen más lentos y Pac-Man puede comerlos por puntos en cadena.

## Scope

**In:**

- Tile `4` (carácter `'o'` en `MAZE_STR`) para el power pellet, en las cuatro esquinas: `(1,3)`, `(26,3)`, `(1,23)` y `(26,23)`.
- Power pellet dibujado como círculo grande (radio 5 px) con el color de los dots.
- Al comerlo: tile pasa a `0`, suma 50 puntos, inicia `game.fright.frames = 360` (6 s a 60 fps) y reinicia `game.fright.chain = 0`.
- Los power pellets **no** cuentan en `dotsRemaining` ni en la condición de victoria; ganar sigue dependiendo solo de los dots normales.
- Modo asustado global con contador `game.fright = { frames, chain }`.
- Mientras `fright.frames > 0`, todo fantasma en estado `free` o `exiting` está asustado:
  - Huye: elige en cada cruce la dirección que más aumenta la distancia Manhattan a Pac-Man.
  - Se mueve a `GHOST_FRIGHT_SPEED = 0.05` (mitad de `GHOST_SPEED`).
  - Los fantasmas en `pen` no se asustan mientras esperan; si salen durante el contador, pasan a estar asustados.
- Empates al huir: gana la primera dirección en el orden de `ghostChoices` (igual que `bestToward`).
- Al tocar Pac-Man a un fantasma asustado:
  - No pierde vida.
  - Suma puntos en cadena: 200, 400, 800, 1600 y 1600 en adelante mientras dure el mismo modo.
  - El fantasma vuelve a su `GHOST_STARTS`, sale de la pen inmediatamente (`state: 'exiting'`) y, si el contador sigue activo, sigue asustado y puede volver a comerse.
- Comer otro power pellet durante el modo activo: +50 puntos, `fright.frames` vuelve a 360 y `chain` vuelve a 0.
- Aspecto visual: fantasmas asustados en azul `#2121ff`; en los últimos 120 frames (2 s) del contador parpadean entre azul y blanco `#ffffff` cada 15 frames.
- Al morir Pac-Man: `fright.frames = 0`, `chain = 0`, los 4 fantasmas vuelven a la pen en estado normal; los power pellets ya comidos no reaparecen.
- Al agotarse el contador: todos los fantasmas recuperan su color, velocidad y comportamiento normales, y `chain` vuelve a 0.

**Out of scope (for future specs):**

- Oleadas scatter/chase.
- Velocidad diferenciada por fantasma o por nivel.
- Ojos que vuelven a la pen como estado intermedio.
- Frutas, niveles y vidas extra.
- Sonido.
- Pausa o congelación del juego al comer un fantasma.
- Cambios en el laberinto más allá de marcar los 4 power pellets.

## Data model

```js
// maze.js — MAZE_STR: filas 3 y 23, columnas 1 y 26 pasan de '.' a 'o'
// fila 3:  '#o####.#####.##.#####.####o#'
// fila 23: '#o..##................##..o#'

function parseTile(ch) {
	if (ch === '#') return 1;
	if (ch === '.') return 2;
	if (ch === '-') return 3;
	if (ch === 'o') return 4; // power pellet
	return 0;
}
```

```js
// game.js — constantes nuevas
const POWER_PELLET_SCORE = 50;
const FRIGHT_FRAMES = 360; // 6 s a 60 fps
const GHOST_FRIGHT_SPEED = 0.05; // mitad de GHOST_SPEED
const GHOST_CHAIN_SCORES = [200, 400, 800, 1600];
```

```js
// game.js — createGame() y resetPositions()
fright: { frames: 0, chain: 0 } // frames restantes + índice de la cadena (0..3)
```

```js
// game.js — el estado asustado se deriva; no se añade ningún campo a los fantasmas
function isFrightened(game, g) {
	return game.fright.frames > 0 && g.state !== 'pen';
}
```

```js
// render.js — constantes visuales
const FRIGHT_COLOR = '#2121ff';
const FRIGHT_FLASH_COLOR = '#ffffff';
const FRIGHT_FLASH_FRAMES = 120; // últimos 2 s del modo
const FRIGHT_FLASH_INTERVAL = 15; // frames por cambio azul/blanco
const POWER_PELLET_RADIUS = 5; // px (dot normal: 2.5)
```

Convenciones:

- `game.fright.frames` es la única fuente de verdad del modo asustado.
- `game.fright.chain` es el índice del próximo fantasma a comer; se limita a 3 (tope 1600).
- El tile `4` es transitable para Pac-Man y fantasmas (solo `1` bloquea y `3` bloquea a Pac-Man).

## Implementation plan

1. **`src/js/maze.js`**: añadir `if ( ch === 'o' ) return 4;` en `parseTile`, cambiar las 4 celdas de `MAZE_STR` a `'o'` y actualizar el comentario de cabecera. Manual: recargar; el juego sigue funcionando, las 4 esquinas quedan vacías y la partida se puede ganar comiendo el resto de dots.
2. **`src/js/render.js`**: en `drawDots`, dibujar el tile `4` como círculo de radio `POWER_PELLET_RADIUS` con `DOT_COLOR`. Manual: ver 4 círculos grandes en las esquinas; al pasar por encima aún no desaparecen ni dan puntos.
3. **`src/js/game.js`**: añadir las constantes nuevas, `fright: { frames: 0, chain: 0 }` en `createGame` y el helper `isFrightened`. Manual: en consola, `createGame().fright` devuelve `{ frames: 0, chain: 0 }`.
4. **`src/js/game.js`**: en `movePacman`, comer tile `4`: ponerlo a `0`, sumar `POWER_PELLET_SCORE`, poner `fright.frames = FRIGHT_FRAMES` y `fright.chain = 0`, sin tocar `dotsRemaining`. Manual: comer un power pellet desaparece y suma 50; en consola `game.fright` pasa a `{ frames: 360, chain: 0 }`.
5. **`src/js/game.js`**: al inicio de `update` (antes de `movePacman`), decrementar `fright.frames` si es > 0; al llegar a 0, poner `fright.chain = 0`. En `resetPositions`, reiniciar `game.fright = { frames: 0, chain: 0 }`. Manual: tras comer un power pellet, `frames` baja de 360 a 0 en ~6 s; morir con el modo activo lo deja a 0.
6. **`src/js/game.js`**: añadir `bestAway(grid, g, tx, ty)` (maximiza distancia Manhattan, empate gana la primera dirección de `ghostChoices`) y velocidad efectiva `isFrightened ? GHOST_FRIGHT_SPEED : g.speed` en `moveGhost` y `moveExitingGhost`. En `moveGhost` con `state === 'free'`: si está asustado usar `bestAway` hacia Pac-Man; si no, `decideGhost`. `moveExitingGhost` sigue yendo a `EXIT_TARGET`. Manual: comer un power pellet; los fantasmas fuera de la pen se alejan de Pac-Man y van más lentos; los de la pen rebotan igual y al salir huyen; a los 6 s vuelven a la normalidad (aún matan al tocarlos).
7. **`src/js/render.js`**: en `draw`, calcular el color de cada fantasma: si `isFrightened(game, g)`, alternar `FRIGHT_FLASH_COLOR` y `FRIGHT_COLOR` cada `FRIGHT_FLASH_INTERVAL` frames cuando `fright.frames <= FRIGHT_FLASH_FRAMES`; si no, `GHOST_COLORS[i]`. Manual: fantasmas azules durante el modo; en los últimos 2 s parpadean azul/blanco cada 15 frames; al terminar recuperan su color; los de la pen conservan su color y, si salen durante el modo, se ven azules.
8. **`src/js/game.js`**: reescribir el bucle de colisiones de `update` en dos pasadas: primero fantasmas no asustados (muerte de Pac-Man: `lives--`, `'lost'` o `resetPositions`); si Pac-Man sigue vivo, fantasmas asustados (sumar `GHOST_CHAIN_SCORES[chain]`, avanzar `chain` con tope en 3 y devolver el fantasma a `GHOST_STARTS[i]` con `dir: 'up'`, `state: 'exiting'`, `waitDir: 'right'`). Manual: comer un power pellet y tocar un fantasma azul: no se pierde vida, suma 200 y el fantasma reaparece saliendo de la pen todavía azul; los siguientes valen 400, 800, 1600 y 1600; al expirar el contador vuelven a quitar vidas; otro power pellet reinicia contador y cadena.

## Acceptance criteria

- [ ] El juego carga sin errores en la consola.
- [ ] Hay 4 power pellets dibujados como círculos grandes (radio 5 px) en `(1,3)`, `(26,3)`, `(1,23)` y `(26,23)`.
- [ ] Comer un power pellet lo hace desaparecer del `grid`, suma 50 puntos y deja `game.fright` en `{ frames: 360, chain: 0 }`.
- [ ] Comer un power pellet no reduce `dotsRemaining`; la victoria sigue dependiendo solo de los dots normales.
- [ ] Durante 360 frames (6 s a 60 fps) los fantasmas en estado `free` o `exiting` se ven azules (`#2121ff`) y se mueven a 0.05 celda/frame.
- [ ] Cada fantasma asustado elige en cada cruce una dirección que maximiza la distancia Manhattan a Pac-Man; si hay empate, la primera en el orden de `ghostChoices`.
- [ ] Los fantasmas en `pen` conservan color, velocidad y rebote; si salen mientras `fright.frames > 0`, se asustan al salir.
- [ ] En los últimos 120 frames del modo los fantasmas asustados parpadean entre `#2121ff` y `#ffffff` cada 15 frames.
- [ ] Al llegar `fright.frames` a 0, todos los fantasmas recuperan su color, velocidad y comportamiento normales, y `chain` vuelve a 0.
- [ ] Tocar un fantasma asustado no quita vidas y suma 200, 400, 800, 1600 y 1600 en adelante dentro del mismo modo.
- [ ] Un fantasma comido reaparece en su `GHOST_STARTS` saliendo de la pen (`exiting`) y, si el contador sigue activo, se ve azul, huye y puede volver a comerse.
- [ ] Comer otro power pellet durante el modo activo suma 50 puntos y reinicia `frames` a 360 y `chain` a 0.
- [ ] Al morir Pac-Man, `game.fright` vuelve a `{ frames: 0, chain: 0 }`, los 4 fantasmas vuelven a la pen en estado normal y los power pellets ya comidos siguen comidos.
- [ ] Los fantasmas asustados no atraviesan paredes ni salen del laberinto (salvo el túnel, igual que los normales).

## Decisions

- **Sí:** tile `4` (carácter `'o'`) en las 4 esquinas clásicas. Reutiliza `grid`, `parseTile` y el render existentes; no hace falta una estructura de datos aparte.
- **Sí:** 360 frames (6 s a 60 fps). Valor clásico y coherente con el modelo frame-based del juego.
- **Sí:** los power pellets no cuentan para `dotsRemaining` ni para ganar. Decisión del usuario.
- **Sí:** estado asustado derivado con `isFrightened(game, g)` = `fright.frames > 0 && g.state !== 'pen'`. Una sola fuente de verdad y garantiza que todo fantasma fuera de la pen —incluidos los que reaparecen tras ser comidos— siga asustado mientras dure el modo.
- **Sí:** los fantasmas asustados huyen maximizando distancia Manhattan, con desempate por orden fijo de `ghostChoices`. Simétrico a `bestToward`, determinista y verificable.
- **Sí:** velocidad reducida a `GHOST_FRIGHT_SPEED = 0.05`. Da margen al jugador y se nota en el movimiento.
- **Sí:** un fantasma comido reaparece al instante en su `GHOST_STARTS` saliendo de la pen (`exiting`), sin pasar por la cola de liberación.
- **Sí:** un fantasma comido puede volver a comerse en el mismo modo y la cadena continúa con tope en 1600. El usuario quiere que siga asustado aunque reaparezca.
- **Sí:** cadena 200/400/800/1600 y 50 puntos por power pellet. Clásico y elegido por el usuario.
- **Sí:** comer otro power pellet reinicia contador y cadena. Decisión del usuario.
- **Sí:** morir cancela el modo asustado y reinicia la cadena; los power pellets comidos no reaparecen (igual que los dots, `resetPositions` no toca `grid`).
- **Sí:** parpadeo en los últimos 120 frames cada 15 frames y power pellet grande (radio 5 px). Avisa del final del modo.
- **Sí:** el bucle de colisiones comprueba primero fantasmas no asustados y después asustados. Por construcción no hay colisión mixta posible, pero el orden deja el comportamiento indefinido resuelto.
- **No:** ojos que vuelven a la pen como estado intermedio. Más complejo e innecesario con la reaparición directa en la pen.
- **No:** velocidad distinta por `kind` durante el modo asustado. Todos huyen igual.
- **No:** resetear el laberinto al morir. Se mantiene el comportamiento actual: dots y power pellets comidos no reaparecen.
- **No:** congelar o invertir la dirección de los fantasmas al comer el power pellet. No pedido; la huida ya cambia su comportamiento.

## Risks

| Riesgo                                                                                     | Mitigación                                                                                                                        |
| ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| El estado asustado se desincroniza si se guarda por fantasma                               | Se deriva con `isFrightened(game, g)` del contador global y del `state`.                                                          |
| Un fantasma comido mientras el contador expira podría quedarse atascado saliendo de la pen | `moveExitingGhost` no depende de estar asustado; al expirar el contador solo cambia la velocidad y completa la salida.            |
| La velocidad 0.05 alinea cada 20 frames en vez de cada 10 y cambia cuándo gira             | Aceptado: `aligned()` usa tolerancia `1e-3` y es la misma mecánica frame-based del juego.                                         |
| Comer repetidamente al mismo fantasma durante un power pellet permite farmear puntos       | Decisión explícita del usuario: la cadena se topa en 1600 y el modo dura 6 s; no se añade inmunidad.                              |
| El parpadeo depende del frame global y puede empezar en un punto distinto                  | Se usa `fright.frames` para que el parpadeo empiece siempre al entrar en los últimos 120 frames.                                  |
| El tile `4` podría colarse en la lógica de paredes o de victoria                           | `isWall` solo bloquea con `1` (y `3` a Pac-Man), `drawWalls`/`drawDoor` ignoran otros tiles y `createGame` solo cuenta `v === 2`. |

## What is **not** in this spec

- Oleadas scatter/chase — otro spec.
- Velocidad diferenciada por fantasma o por nivel — otro spec.
- Ojos que vuelven a la pen — descartado.
- Frutas, niveles y vidas extra — otro spec.
- Sonido.
- Pausa o congelación al comer un fantasma.
- Cambios en el laberinto más allá de marcar los 4 power pellets.
