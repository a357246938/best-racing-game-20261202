// Ember Ridge Grand Prix — game loop and race control.
// Owns the race state machine (title -> countdown -> racing -> finished),
// keyboard and mouse input, car-vs-car bumps, skid marks, dust and the
// positions table. Rendering lives in render.js, physics in physics.js.

import { CAR_SPECS, GRID_SLOTS, RACE } from './config.js';
import { makeCar, stepCar, advanceProgress, kmh } from './physics.js';
import { placeOnTrack, trackLength } from './track.js';
import { driveAI, assignRacingLine, rubberBandFactor } from './ai.js';
import { drawGame, computeCamera } from './render.js';
import { EngineSound } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const game = {
  canvasW: 1280,
  canvasH: 800,
  phase: 'title', // title | countdown | racing | finished | paused
  cars: [],
  player: null,
  positions: [],
  raceMs: 0,
  startedAt: 0,
  countdownLit: 0,
  countdownMs: 0,
  skidMarks: [],
  particles: [],
  cam: null,
  startButton: null,
  againButton: null,
  sound: new EngineSound(),
  pausedFrom: null,
};

const keys = Object.create(null);

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = w;
  canvas.height = h;
  game.canvasW = w;
  game.canvasH = h;
}
window.addEventListener('resize', resize);
resize();

function resetRace() {
  const total = trackLength();
  game.cars = CAR_SPECS.map((spec, i) => {
    const slot = GRID_SLOTS[i];
    const pose = placeOnTrack(slot.s, slot.lateral);
    const car = makeCar(spec, pose.x, pose.y, pose.heading);
    car.s = slot.s;
    car.rawS = ((slot.s % total) + total) % total;
    car.trackIndex = pose.index;
    car.lateral = slot.lateral;
    return car;
  });
  game.player = game.cars[0];
  game.positions = [...game.cars];
  game.raceMs = 0;
  game.countdownLit = 0;
  game.countdownMs = 0;
  game.skidMarks = [];
  game.particles = [];
  game.startButton = null;
  game.againButton = null;
  game.cars.forEach((car, i) => {
    if (i > 0) assignRacingLine(car, i - 1);
  });
}

function startCountdown() {
  resetRace();
  game.phase = 'countdown';
  game.countdownLit = 0;
  game.countdownMs = 0;
}

function startRace() {
  game.phase = 'racing';
  game.startedAt = performance.now();
  game.raceMs = 0;
  const now = 0;
  for (const car of game.cars) {
    car.lapStartMs = now;
    car.totalMs = 0;
  }
}

function playerInput() {
  const up = keys['ArrowUp'] || keys['KeyW'];
  const down = keys['ArrowDown'] || keys['KeyS'];
  const left = keys['ArrowLeft'] || keys['KeyA'];
  const right = keys['ArrowRight'] || keys['KeyD'];
  const brake = keys['Space'];
  return {
    throttle: up ? 1 : 0,
    brake: brake || down ? 1 : 0,
    steer: (left ? -1 : 0) + (right ? 1 : 0),
  };
}

// Autopilot: drives the player car for the screenshots' race shot and for
// the self-test, so the game can be exercised with no keys pressed.
function autopilotInput(car) {
  return driveAI(car, 1 / 60, game.cars);
}

function collideCars() {
  for (let i = 0; i < game.cars.length; i++) {
    for (let j = i + 1; j < game.cars.length; j++) {
      const a = game.cars[i];
      const b = game.cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 44;
      if (d > 0 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        // A bump scrubs a little speed, but the cars keep their own pace:
        // equalising their speeds here would glue the whole field together.
        a.speed *= 0.995;
        b.speed *= 0.995;
      }
    }
  }
}

function rearWheelPositions(car) {
  const back = -18;
  const side = 13;
  const cos = Math.cos(car.heading);
  const sin = Math.sin(car.heading);
  return [
    { x: car.x + cos * back - sin * -side, y: car.y + sin * back + cos * -side },
    { x: car.x + cos * back - sin * side, y: car.y + sin * back + cos * side },
  ];
}

function update(dt) {
  if (game.shotFreeze) return; // staged screenshot: hold the moment
  const total = trackLength();
  if (game.phase === 'countdown') {
    game.countdownMs += dt * 1000;
    game.countdownLit = Math.min(3, Math.floor(game.countdownMs / RACE.countdownStepMs) + 1);
    if (game.countdownMs >= RACE.countdownStepMs * 3) startRace();
    return;
  }
  if (game.phase !== 'racing') return;

  game.raceMs = performance.now() - game.startedAt;
  const player = game.player;

  // Rubber band: rivals chase when behind, lift when far ahead.
  for (const car of game.cars) {
    if (car === player) continue;
    car.rubberBand = rubberBandFactor(car.s - player.s);
  }

  const autopilot = game.autopilot === true;
  for (const car of game.cars) {
    const input = car === player
      ? (autopilot ? autopilotInput(car) : playerInput())
      : driveAI(car, dt, game.cars);
    const prevWheels = rearWheelPositions(car);
    const near = stepCar(car, input, dt);
    advanceProgress(car, near, total, game.raceMs);
    if (car.skidding) {
      const wheels = rearWheelPositions(car);
      for (let k = 0; k < 2; k++) {
        game.skidMarks.push({
          x1: prevWheels[k].x, y1: prevWheels[k].y,
          x2: wheels[k].x, y2: wheels[k].y, alpha: 0.5,
        });
      }
      if (game.skidMarks.length > 600) game.skidMarks.splice(0, game.skidMarks.length - 600);
    }
    if (car.offTrack && Math.abs(car.speed) > 60 && Math.random() < 0.5) {
      game.particles.push({
        x: car.x + (Math.random() - 0.5) * 30,
        y: car.y + (Math.random() - 0.5) * 30,
        size: 5 + Math.random() * 7, life: 1, color: 'rgba(214,178,120,0.8)',
      });
    }
  }
  collideCars();

  // Positions, by distance along the track.
  game.positions = [...game.cars].sort((a, b) => b.s - a.s);

  // Skid marks fade; dust drifts and dies.
  for (const m of game.skidMarks) m.alpha = Math.max(0.12, m.alpha - dt * 0.004);
  for (const p of game.particles) {
    p.life -= dt * 1.4;
    p.x += (Math.random() - 0.5) * 20 * dt;
    p.y -= 12 * dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);

  // The player finishes the race; rivals get a projected finish from the
  // road they still have to cover at the speed they are carrying.
  if (player.lap > RACE.laps && !player.finished) {
    player.finished = true;
    player.finishMs = game.raceMs;
    player.totalMs = game.raceMs;
    for (const car of game.cars) {
      if (car.finished) continue;
      const remaining = Math.max(0, RACE.laps * total - car.s);
      const v = Math.max(60, Math.abs(car.speed));
      car.finishMs = game.raceMs + (remaining / v) * 1000;
      car.finished = true;
    }
    game.positions = [...game.cars].sort((a, b) => a.finishMs - b.finishMs);
    game.phase = 'finished';
  }

  game.sound.update(player.speed, player.skidding, true);
}

function frame(now) {
  const dt = Math.min(0.05, (now - (frame.last ?? now)) / 1000 || 0.016);
  frame.last = now;
  update(dt);
  if (game.player) game.cam = computeCamera(game.player, game.canvasW, game.canvasH);
  drawGame(ctx, game);
  requestAnimationFrame(frame);
}

// ---- input -------------------------------------------------------------------
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  game.sound.ensure();
  if (e.code === 'Enter') {
    if (game.phase === 'title') startCountdown();
    else if (game.phase === 'finished') startCountdown();
  }
  if (e.code === 'KeyR' && (game.phase === 'racing' || game.phase === 'finished' || game.phase === 'paused')) startCountdown();
  if (e.code === 'KeyP') {
    if (game.phase === 'racing') {
      game.phase = 'paused';
      game.pausedFrom = performance.now();
    } else if (game.phase === 'paused') {
      game.phase = 'racing';
      game.startedAt += performance.now() - game.pausedFrom;
    }
  }
  if (e.code === 'KeyM') game.sound.toggleMute();
});
window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});
canvas.addEventListener('mousedown', (e) => {
  game.sound.ensure();
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  const inBox = (b) => b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  if (game.phase === 'title' && inBox(game.startButton)) startCountdown();
  else if (game.phase === 'finished' && inBox(game.againButton)) startCountdown();
  else if (game.phase === 'title') startCountdown();
});

// ---- boot ----------------------------------------------------------------------
resetRace();

// ?shot=start|race|finish stages a moment for screenshots. ?selftest=1 runs
// 600 physics steps with the autopilot and reports the result in the DOM.
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  applyShot(game, shot);
} else if (params.get('selftest') === '1') {
  game.phase = 'racing';
  game.autopilot = true;
  game.startedAt = performance.now();
  const trace = [];
  for (let i = 0; i < 600; i++) {
    update(1 / 60);
    if (i % 120 === 0) trace.push([i, Math.round(game.player.s), Math.round(kmh(game.player.speed)), Math.round(game.player.lateral), game.player.offTrack]);
  }
  const el = document.createElement('div');
  el.id = 'selftest-result';
  const p = game.player;
  el.textContent = JSON.stringify({
    ok: true,
    playerLap: p.lap,
    playerS: Math.round(p.s),
    playerSpeedKmh: Math.round(kmh(p.speed)),
    positions: game.positions.map((c) => c.spec.number),
    skidMarks: game.skidMarks.length,
    laps: RACE.laps,
    trace,
  });
  document.body.appendChild(el);
}

requestAnimationFrame(frame);
