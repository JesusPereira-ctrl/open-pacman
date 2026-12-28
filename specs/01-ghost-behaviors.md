# SPEC 01 — Cuatro fantasmas con comportamientos propios y liberación desde la pen

> **Status:** Approved
> **Depends on:** Ninguna
> **Date:** 2026-12-28
> **Objective:** Cada uno de los cuatro fantasmas actúa de forma distinta —con uno persiguiendo agresivamente a Pac-Man— y todos salen de la pen un cada 1,5 segundos.

## Scope

**In:**

- Cuatro fantasmas con `kind` propio: `hunter` (rojo), `ambusher` (rosa), `patrol` (cian), `random` (naranja).
- Comportamientos:
  - `hunter`: persigue directo a Pac-Man (ya existente, se reutiliza). Es el agresivo.
  - `ambusher`: persigue a un punto 4 celdas por delante de Pac-Man en su dirección actual.
  - `patrol`: persigue si la distancia Manhattan a Pac-Man es < 8; si no, va hacia la celda (26,1).
  - `random`: elige dirección al azar entre las posibles, sin mirar a Pac-Man.
- Los 4 viven dentro de la pen y se mueven de lado a lado mientras esperan.
- Liberación: cada 90 frames (1,5 s a 60 fps) sale un fantasma, en orden `hunter` → `ambusher` → `patrol` → `random`.
- Un fantasma liberado sale primero de la pen por la puerta y luego aplica su comportamiento.
- Al morir Pac-Man, los 4 vuelven a la pen y el contador de liberación se reinicia.
- Los 4 con la misma velocidad (`GHOST_SPEED`).

**Out of scope (for future specs):**

- Power pellets y modo asustado (comer fantasmas).
- Oleadas scatter/chase.
- Velocidad mayor para el `hunter`.
- Estilo Inky (coordinación entre fantasmas).
- Cualquier cambio en el laberinto más allá de las 4 posiciones de la pen.

## Data model

```js
// maze.js — 4 posiciones dentro de la pen (filas 13 y 15, libres de puerta)
const GHOST_STARTS = [
	{ x: 12, y: 13, kind: 'hunter' },
	{ x: 15, y: 13, kind: 'ambusher' },
	{ x: 12, y: 15, kind: 'patrol' },
	{ x: 15, y: 15, kind: 'random' },
];
```

```js
// game.js — cada game.ghosts[i] añade dos campos
{
  x, y, dir, speed,          // ya existen
  kind,                      // 'hunter' | 'ambusher' | 'patrol' | 'random'
  state,                     // 'pen' | 'exiting' | 'free'
  waitDir,                   // 'left' | 'right' — rebote mientras espera
}

// game.release — nuevo, en el estado de partida
{ next: 0, frames: 0 }       // índice del siguiente kind en salir + contador
```

```js
// game.js — constantes nuevas
const RELEASE_FRAMES = 90; // 1.5 s a 60 fps
const AMBUSH_LEAD = 4; // celdas por delante para ambusher
const PATROL_CHASE_RANGE = 8; // rango de persecución de patrol
const PATROL_CORNER = { x: 26, y: 1 }; // esquina de patrol
const EXIT_TARGET = { x: 13, y: 11 }; // celda sobre la puerta de la pen
```

```js
// render.js — GHOST_COLORS reordenado para coincidir con GHOST_STARTS
const GHOST_COLORS = ['#ff0000', '#ffb8ff', '#00ffff', '#ffb852'];
// rojo hunter · rosa ambusher · cian patrol · naranja random
```

## Implementation plan

1. **`maze.js`**: ampliar `GHOST_STARTS` a las 4 entradas de arriba. Manual: recargar, ver 4 fantasmas en la pen (los 2 nuevos aún se moverán aleatoriamente, el juego sigue funcionando).
2. **`render.js`**: reordenar `GHOST_COLORS` a `[rojo, rosa, cian, naranja]`. Manual: ver los 4 colores correctos por posición.
3. **`game.js`**: añadir `state: 'pen'`, `waitDir` y `game.release = { next: 0, frames: 0 }` en `createGame`. Manual: partida nueva, todos en `'pen'`.
4. **`game.js`**: en `update`, contar frames y cada 90 pasar a `'exiting'` el siguiente fantasma en orden. Manual: sale uno cada ~1,5 s.
5. **`game.js`**: si `state === 'pen'`, mover horizontalmente rebotando entre las columnas 11 y 16 sin llamar a `decideGhost`. Manual: los que esperan van de lado a lado.
6. **`game.js`**: si `state === 'exiting'`, dirigirse a `EXIT_TARGET` por distancia Manhattan y al llegar (y <= 11) cambiar a `'free'`. Manual: los liberados salen por la puerta.
7. **`game.js`**: en `decideGhost`, un caso por `kind` para fantasmas en `'free'` (el de `hunter` ya existe; añadir `ambusher`, `patrol`, `random`). Manual: cada uno se mueve de forma visible y distinta.
8. **`game.js`**: en `resetPositions`, devolver los 4 a sus `GHOST_STARTS` con `state: 'pen'` y reiniciar `game.release`; actualizar los comentarios en español. Manual: morir y ver la cola reiniciarse.

## Acceptance criteria

- [ ] El juego carga sin errores en la consola.
- [ ] Se renderizan 4 fantasmas con los colores rojo, rosa, cian y naranja.
- [ ] Al empezar la partida los 4 están dentro de la pen moviéndose de lado a lado.
- [ ] El primer fantasma sale ~1,5 s (90 frames) después de empezar, y luego sale otro cada ~1,5 s en orden rojo → rosa → cian → naranja.
- [ ] Cada fantasma liberado sale de la pen por la puerta antes de aplicar su comportamiento.
- [ ] El rojo elige en cada cruce la dirección que más reduce la distancia a Pac-Man.
- [ ] El rosa apunta a un punto 4 celdas por delante de Pac-Man en su dirección.
- [ ] El cian persigue si la distancia Manhattan a Pac-Man es < 8; si no, va hacia (26,1).
- [ ] El naranja elige dirección al azar entre las posibles, sin mirar a Pac-Man.
- [ ] Al morir Pac-Man, los 4 vuelven a la pen, reanudan el movimiento de lado a lado y `game.release` vuelve a `{ next: 0, frames: 0 }`.
- [ ] Los 4 fantasmas se mueven a la misma velocidad (`GHOST_SPEED`).
- [ ] Ningún fantasma atraviesa paredes ni sale del laberinto durante la espera en la pen.

## Decisions

- **Sí:** mapeo `hunter`/`ambusher`/`patrol`/`random` = rojo/rosa/cian/naranja. Pedido del usuario; los nombres ya existían en el código.
- **Sí:** reutilizar la persecución actual del `hunter`. Ya funciona y es el agresivo pedido.
- **Sí:** `patrol` opción B (perseguir si <8, si no su esquina). Más simple que el estilo Inky y encaja con el nombre.
- **No:** estilo Inky (vector desde `hunter`). Acoplaría los fantasmas entre sí.
- **No:** `random` estilo Clyde (huir si está cerca). El usuario lo quiere 100% aleatorio.
- **Sí:** liberación por frames (`RELEASE_FRAMES = 90`). Coherente con el modelo frame-based del juego (`PACMAN_SPEED`, `GHOST_SPEED`).
- **No:** timestamps con `performance.now`. Rompería la coherencia con el resto del juego.
- **Sí:** todos esperan en la pen moviéndose de lado a lado. El jugador debe ver que están activos.
- **No:** velocidad mayor para el `hunter`. El balance de velocidad queda para otro spec.

## Risks

| Riesgo                                                                                                         | Mitigación                                                                                            |
| -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Pen pequeña (6×3) con 4 fantasmas rebotando se solapan.                                                        | No existe colisión fantasma-fantasma; cada uno tiene fila propia (13 y 15).                           |
| `decideGhost` con 4 ramas puede crecer demasiado.                                                              | Un `switch` por `kind`; si supera ~50 líneas, extraer a `targetFor( game, g )`.                       |
| Monitores >60 Hz: 90 frames serán menos de 1,5 s reales.                                                       | Igual que la velocidad actual, que ya asume 60 fps. Aceptado; un spec futuro puede pasar todo a `dt`. |
| Un fantasma liberado persiguiendo a Pac-Man desde dentro de la pen se quedaría atascado (Pac-Man nunca entra). | Estado intermedio `'exiting'` con objetivo fijo `(13,11)` hasta pasar la puerta.                      |

## What is **not** in this spec

- Power pellets y modo asustado — van en otro spec.
- Oleadas scatter/chase — otro spec.
- Velocidad diferenciada por fantasma — balance posterior.
- Cambios en el laberinto más allá de las posiciones de la pen.
