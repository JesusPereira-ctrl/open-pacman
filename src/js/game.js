// game.js
// Estado y reglas. Depende de globals de maze.js: MAZE, TUNNEL_ROW,
// PACMAN_START, GHOST_STARTS.

const DIRS = {
	left: { x: -1, y: 0 },
	right: { x: 1, y: 0 },
	up: { x: 0, y: -1 },
	down: { x: 0, y: 1 },
};
const OPPOSITE = { left: 'right', right: 'left', up: 'down', down: 'up' };

const PACMAN_SPEED = 0.125; // 1/8 celda/frame -> alinea cada 8 frames
const GHOST_SPEED = 0.1; // 1/10 celda/frame

// Constantes de power pellets y modo asustado (SPEC 02)
const POWER_PELLET_SCORE = 50;
const FRIGHT_FRAMES = 360; // 6 s a 60 fps
const GHOST_FRIGHT_SPEED = 0.05; // mitad de GHOST_SPEED
const GHOST_CHAIN_SCORES = [200, 400, 800, 1600];

// Constantes de comportamiento de los fantasmas (SPEC 01)
const RELEASE_FRAMES = 90; // 1.5 s a 60 fps
const AMBUSH_LEAD = 4; // celdas por delante para ambusher
const PATROL_CHASE_RANGE = 8; // rango de persecución de patrol
const PATROL_CORNER = { x: 26, y: 1 }; // esquina de patrol
const EXIT_TARGET = { x: 13, y: 11 }; // celda sobre la puerta de la pen

// Crea una partida nueva. Copia MAZE (pristino) a game.grid para poder comer
// dots sin destruir el original, y reiniciar.
function createGame() {
	const grid = MAZE.map((row) => row.slice());
	// La celda de inicio de Pacman arranca sin dot.
	grid[PACMAN_START.y][PACMAN_START.x] = 0;

	let dots = 0;
	for (const row of grid) for (const v of row) if (v === 2) dots++;

	return {
		state: 'start',
		score: 0,
		lives: 3,
		dotsRemaining: dots,
		grid,
		pacman: {
			x: PACMAN_START.x,
			y: PACMAN_START.y,
			dir: 'left',
			nextDir: null,
			speed: PACMAN_SPEED,
		},
		ghosts: GHOST_STARTS.map((g) => ({
			x: g.x,
			y: g.y,
			dir: 'up',
			speed: GHOST_SPEED,
			kind: g.kind,
			state: 'pen', // 'pen' | 'exiting' | 'free'
			waitDir: 'right', // rebote horizontal mientras espera en la pen
		})),
		// Liberación desde la pen: índice del siguiente kind en salir + contador
		release: { next: 0, frames: 0 },
		// Modo asustado: frames restantes + índice de la cadena (0..3)
		fright: { frames: 0, chain: 0 },
	};
}

// El estado asustado se deriva del contador global y del estado del fantasma.
function isFrightened(game, g) {
	return game.fright.frames > 0 && g.state !== 'pen';
}

function aligned(v) {
	return Math.abs(v - Math.round(v)) < 1e-3;
}

// Una celda es muro para el actor dado?
//   pacman: bloqueado por pared (1) y puerta (3)
//   ghost:  bloqueado solo por pared (1)
function isWall(grid, x, y, actor) {
	if (y < 0 || y >= grid.length) return true;
	if (x < 0 || x >= grid[0].length) return true;
	const v = grid[y][x];
	if (v === 1) return true;
	if (v === 3 && actor === 'pacman') return true;
	return false;
}

// Puede el actor avanzar desde (x,y) en la direccion dir?
function canMove(grid, x, y, dir, actor) {
	const d = DIRS[dir];
	if (!d) return false;
	const tx = x + d.x;
	const ty = y + d.y;
	// Tunel: salir por un borde en la fila del tunel siempre es valido.
	if (ty === TUNNEL_ROW && (tx < 0 || tx >= grid[0].length)) return true;
	return !isWall(grid, tx, ty, actor);
}

function wrapTunnel(a, width) {
	if (Math.round(a.y) === TUNNEL_ROW) {
		if (a.x < 0) a.x += width;
		else if (a.x >= width) a.x -= width;
	}
}

function movePacman(game) {
	const p = game.pacman;
	const grid = game.grid;
	const width = grid[0].length;

	if (aligned(p.x) && aligned(p.y)) {
		p.x = Math.round(p.x);
		p.y = Math.round(p.y);

		// Aplicar giro pendiente si es posible.
		if (p.nextDir && canMove(grid, p.x, p.y, p.nextDir, 'pacman')) {
			p.dir = p.nextDir;
			p.nextDir = null;
		}
		// Comer dot.
		if (grid[p.y][p.x] === 2) {
			grid[p.y][p.x] = 0;
			game.score += 10;
			game.dotsRemaining--;
		}
		// Comer power pellet: inicia el modo asustado sin tocar dotsRemaining.
		if (grid[p.y][p.x] === 4) {
			grid[p.y][p.x] = 0;
			game.score += POWER_PELLET_SCORE;
			game.fright.frames = FRIGHT_FRAMES;
			game.fright.chain = 0;
		}
		// Si no puede seguir, se detiene en la celda.
		if (!canMove(grid, p.x, p.y, p.dir, 'pacman')) return;
	}

	const d = DIRS[p.dir];
	p.x += d.x * p.speed;
	p.y += d.y * p.speed;
	wrapTunnel(p, width);
}

// Direcciones posibles desde la celda del fantasma (sin giro de 180;
// en callejon sin salida se permite el contrario).
function ghostChoices(grid, g) {
	const options = Object.keys(DIRS).filter(
		(dir) => dir !== OPPOSITE[g.dir] && canMove(grid, g.x, g.y, dir, 'ghost'),
	);
	return options.length ? options : ['' + OPPOSITE[g.dir]];
}

// Elige entre las direcciones posibles (sin giro de 180, salvo callejon)
// la que mas reduce la distancia Manhattan hasta (tx,ty).
function bestToward(grid, g, tx, ty) {
	const choices = ghostChoices(grid, g);

	let best = choices[0];
	let bestDist = Infinity;
	for (const dir of choices) {
		const d = DIRS[dir];
		const dist = Math.abs(g.x + d.x - tx) + Math.abs(g.y + d.y - ty);
		if (dist < bestDist) {
			bestDist = dist;
			best = dir;
		}
	}
	return best;
}

// Elige entre las direcciones posibles la que mas aumenta la distancia
// Manhattan hasta (tx,ty); en empate gana la primera de ghostChoices.
function bestAway(grid, g, tx, ty) {
	const choices = ghostChoices(grid, g);

	let best = choices[0];
	let bestDist = -1;
	for (const dir of choices) {
		const d = DIRS[dir];
		const dist = Math.abs(g.x + d.x - tx) + Math.abs(g.y + d.y - ty);
		if (dist > bestDist) {
			bestDist = dist;
			best = dir;
		}
	}
	return best;
}

function decideGhost(game, g) {
	const grid = game.grid;
	const p = game.pacman;
	const px = Math.round(p.x);
	const py = Math.round(p.y);

	// 'random': direccion al azar entre las posibles, sin mirar a Pac-Man.
	if (g.kind === 'random') {
		const choices = ghostChoices(grid, g);
		g.dir = choices[Math.floor(Math.random() * choices.length)];
		return;
	}

	// Objetivo por kind:
	//   hunter   -> Pac-Man (el agresivo)
	//   ambusher -> punto AMBUSH_LEAD celdas por delante de Pac-Man
	//   patrol   -> Pac-Man si esta cerca; si no, PATROL_CORNER
	let tx = px;
	let ty = py;
	switch (g.kind) {
		case 'ambusher': {
			const d = DIRS[p.dir];
			tx = px + d.x * AMBUSH_LEAD;
			ty = py + d.y * AMBUSH_LEAD;
			break;
		}
		case 'patrol': {
			const dist = Math.abs(px - g.x) + Math.abs(py - g.y);
			if (dist >= PATROL_CHASE_RANGE) {
				tx = PATROL_CORNER.x;
				ty = PATROL_CORNER.y;
			}
			break;
		}
		default:
			break; // 'hunter' y 'patrol' persiguen a Pac-Man
	}
	g.dir = bestToward(grid, g, tx, ty);
}

// Espera en la pen: rebotar horizontalmente entre las columnas 11 y 16
// sin llamar a decideGhost (el fantasma no decide nada mientras espera).
function movePenGhost(game, g) {
	const grid = game.grid;

	if (aligned(g.x) && aligned(g.y)) {
		g.x = Math.round(g.x);
		g.y = Math.round(g.y);
		// Rebotar contra las paredes laterales de la pen.
		if (!canMove(grid, g.x, g.y, g.waitDir, 'ghost')) {
			g.waitDir = OPPOSITE[g.waitDir];
		}
		g.dir = g.waitDir;
	}

	const d = DIRS[g.dir];
	g.x += d.x * g.speed;
	g.y += d.y * g.speed;
}

// Saliendo de la pen: dirigirse a EXIT_TARGET (13,11) por distancia
// Manhattan y, al llegar (y <= 11, ya fuera de la puerta), pasar a 'free'.
function moveExitingGhost(game, g) {
	const grid = game.grid;

	if (aligned(g.x) && aligned(g.y)) {
		g.x = Math.round(g.x);
		g.y = Math.round(g.y);
		if (g.y <= 11) {
			g.state = 'free'; // salio por la puerta; ya aplica su comportamiento
			return;
		}
		g.dir = bestToward(grid, g, EXIT_TARGET.x, EXIT_TARGET.y);
		if (!canMove(grid, g.x, g.y, g.dir, 'ghost')) return;
	}

	const speed = isFrightened(game, g) ? GHOST_FRIGHT_SPEED : g.speed;
	const d = DIRS[g.dir];
	g.x += d.x * speed;
	g.y += d.y * speed;
}

function moveGhost(game, g) {
	if (g.state === 'pen') {
		movePenGhost(game, g);
		return;
	}
	if (g.state === 'exiting') {
		moveExitingGhost(game, g);
		return;
	}

	const grid = game.grid;
	const width = grid[0].length;

	if (aligned(g.x) && aligned(g.y)) {
		g.x = Math.round(g.x);
		g.y = Math.round(g.y);
		if (isFrightened(game, g)) {
			const p = game.pacman;
			g.dir = bestAway(grid, g, Math.round(p.x), Math.round(p.y));
		} else {
			decideGhost(game, g);
		}
		if (!canMove(grid, g.x, g.y, g.dir, 'ghost')) return;
	}

	const speed = isFrightened(game, g) ? GHOST_FRIGHT_SPEED : g.speed;
	const d = DIRS[g.dir];
	g.x += d.x * speed;
	g.y += d.y * speed;
	wrapTunnel(g, width);
}

// Tras morir: los 4 fantasmas vuelven a la pen (state 'pen', rebotando de
// lado a lado) y la cola de liberacion vuelve a empezar.
function resetPositions(game) {
	const p = game.pacman;
	p.x = PACMAN_START.x;
	p.y = PACMAN_START.y;
	p.dir = 'left';
	p.nextDir = null;
	game.ghosts.forEach((g, i) => {
		g.x = GHOST_STARTS[i].x;
		g.y = GHOST_STARTS[i].y;
		g.dir = 'up';
		g.state = 'pen';
		g.waitDir = 'right';
	});
	game.release = { next: 0, frames: 0 };
	game.fright = { frames: 0, chain: 0 };
}

function collides(a, b) {
	return Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5;
}

// Cada RELEASE_FRAMES libera el siguiente fantasma en orden
// hunter -> ambusher -> patrol -> random (orden de game.ghosts).
function updateRelease(game) {
	const r = game.release;
	if (r.next >= game.ghosts.length) return;
	r.frames++;
	if (r.frames >= RELEASE_FRAMES) {
		r.frames = 0;
		game.ghosts[r.next].state = 'exiting';
		r.next++;
	}
}

function update(game) {
	// Cuenta atras del modo asustado; al agotarse se reinicia la cadena.
	if (game.fright.frames > 0) {
		game.fright.frames--;
		if (game.fright.frames === 0) game.fright.chain = 0;
	}
	updateRelease(game);
	movePacman(game);
	game.ghosts.forEach((g) => moveGhost(game, g));

	// Primera pasada: fantasmas no asustados (quitan vidas).
	for (const g of game.ghosts) {
		if (isFrightened(game, g)) continue;
		if (collides(game.pacman, g)) {
			game.lives--;
			if (game.lives <= 0) {
				game.state = 'lost';
				return;
			}
			resetPositions(game);
			break;
		}
	}

	// Segunda pasada: fantasmas asustados (se comen por cadena).
	for (let i = 0; i < game.ghosts.length; i++) {
		const g = game.ghosts[i];
		if (!isFrightened(game, g)) continue;
		if (!collides(game.pacman, g)) continue;
		game.score += GHOST_CHAIN_SCORES[game.fright.chain];
		if (game.fright.chain < GHOST_CHAIN_SCORES.length - 1) {
			game.fright.chain++;
		}
		g.x = GHOST_STARTS[i].x;
		g.y = GHOST_STARTS[i].y;
		g.dir = 'up';
		g.state = 'exiting';
		g.waitDir = 'right';
	}

	if (game.dotsRemaining <= 0) game.state = 'won';
}

window.createGame = createGame;
window.update = update;
window.DIRS = DIRS;
