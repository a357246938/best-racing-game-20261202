// Ember Ridge Grand Prix — rendering.
// Everything the player sees: the desert, the circuit, the cars, the skid marks
// and the HUD. The camera chases the player and pulls back as speed rises, so
// the frame itself shows how fast the car is going.

import { WORLD, RACE, CAR_SPECS, CONTROLS_HINT } from './config.js';
import { centrelineSamples, sampleCurvature, sampleHeading, pointAtDistance, trackLength } from './track.js';
import { kmh, formatTime } from './physics.js';

function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(20261202);

// ---- static scenery, painted once onto an offscreen canvas -----------------
let scenery = null;

function distanceToTrack(x, y) {
  const samples = centrelineSamples();
  let best = Infinity;
  for (let i = 0; i < samples.length; i += 4) {
    const dx = samples[i][0] - x;
    const dy = samples[i][1] - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < best) best = d2;
  }
  return Math.sqrt(best);
}

function paintScenery() {
  const c = document.createElement('canvas');
  c.width = WORLD.width;
  c.height = WORLD.height;
  const g = c.getContext('2d');
  // Sun-baked desert floor.
  g.fillStyle = '#d9a05b';
  g.fillRect(0, 0, WORLD.width, WORLD.height);
  for (let i = 0; i < 9000; i++) {
    const x = rand() * WORLD.width;
    const y = rand() * WORLD.height;
    g.fillStyle = rand() > 0.5 ? 'rgba(120,70,20,0.10)' : 'rgba(255,230,170,0.10)';
    g.fillRect(x, y, 2 + rand() * 5, 2 + rand() * 3);
  }
  // Pale salt flats and scrub patches, far from the asphalt.
  for (let i = 0; i < 26; i++) {
    const x = rand() * WORLD.width;
    const y = rand() * WORLD.height;
    if (distanceToTrack(x, y) < 260) continue;
    g.fillStyle = rand() > 0.5 ? 'rgba(232,205,150,0.5)' : 'rgba(150,110,55,0.35)';
    g.beginPath();
    g.ellipse(x, y, 90 + rand() * 160, 50 + rand() * 90, rand() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  // Cacti, rocks and shade tents, all clear of the road.
  for (let i = 0; i < 130; i++) {
    const x = 60 + rand() * (WORLD.width - 120);
    const y = 60 + rand() * (WORLD.height - 120);
    if (distanceToTrack(x, y) < 190) continue;
    const kind = rand();
    if (kind < 0.45) drawCactus(g, x, y, 0.8 + rand() * 0.7);
    else if (kind < 0.75) drawRock(g, x, y, 8 + rand() * 16);
    else drawTent(g, x, y, 0.8 + rand() * 0.5);
  }
  // Grandstand on the start straight, outside the top edge of the road.
  drawGrandstand(g, 1200, 300);
  drawGrandstand(g, 1650, 300);
  return c;
}

function drawCactus(g, x, y, s) {
  g.fillStyle = '#2f7d4f';
  g.strokeStyle = '#2f7d4f';
  g.lineWidth = 9 * s;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x, y - 46 * s);
  g.moveTo(x, y - 18 * s);
  g.lineTo(x - 14 * s, y - 18 * s);
  g.lineTo(x - 14 * s, y - 32 * s);
  g.moveTo(x, y - 28 * s);
  g.lineTo(x + 14 * s, y - 28 * s);
  g.lineTo(x + 14 * s, y - 40 * s);
  g.stroke();
}

function drawRock(g, x, y, r) {
  g.fillStyle = '#8d7a63';
  g.beginPath();
  g.moveTo(x - r, y + r * 0.4);
  g.lineTo(x - r * 0.4, y - r * 0.7);
  g.lineTo(x + r * 0.6, y - r * 0.5);
  g.lineTo(x + r, y + r * 0.3);
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.18)';
  g.beginPath();
  g.moveTo(x - r * 0.4, y - r * 0.7);
  g.lineTo(x + r * 0.6, y - r * 0.5);
  g.lineTo(x + r * 0.2, y - r * 0.1);
  g.closePath();
  g.fill();
}

function drawTent(g, x, y, s) {
  g.fillStyle = '#e8e2d4';
  g.beginPath();
  g.moveTo(x - 26 * s, y);
  g.lineTo(x, y - 30 * s);
  g.lineTo(x + 26 * s, y);
  g.closePath();
  g.fill();
  g.fillStyle = '#c94f3d';
  g.beginPath();
  g.moveTo(x - 26 * s, y);
  g.lineTo(x, y - 30 * s);
  g.lineTo(x, y);
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(0,0,0,0.15)';
  g.fillRect(x - 26 * s, y, 52 * s, 5);
}

function drawGrandstand(g, x, y) {
  g.fillStyle = '#5b6b7a';
  g.fillRect(x - 130, y - 40, 260, 70);
  g.fillStyle = '#31404e';
  for (let r = 0; r < 3; r++) g.fillRect(x - 130, y - 34 + r * 22, 260, 8);
  g.fillStyle = '#ffd23e';
  g.fillRect(x - 130, y - 52, 260, 12);
  g.fillStyle = '#fff';
  g.font = 'bold 22px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('EMBER RIDGE', x, y - 58);
  // Crowd dots.
  const crowd = ['#e74c3c', '#3498db', '#f1c40f', '#ecf0f1', '#9b59b6'];
  for (let i = 0; i < 60; i++) {
    g.fillStyle = crowd[i % crowd.length];
    g.fillRect(x - 122 + (i % 20) * 12, y - 30 + Math.floor(i / 20) * 20, 7, 7);
  }
}

// Curb blocks: red/white on the outside of the sharp corners, computed once.
function buildCurbs() {
  const samples = centrelineSamples();
  const curbs = [];
  for (let i = 0; i < samples.length; i++) {
    const curv = sampleCurvature(i);
    if (Math.abs(curv) < 0.0016) continue;
    if (i % 3 !== 0) continue;
    const side = curv > 0 ? 1 : -1; // outside of the turn
    const h = sampleHeading(i);
    const nx = -Math.sin(h);
    const ny = Math.cos(h);
    const edge = RACE.roadHalfWidth - 8;
    curbs.push({
      x: samples[i][0] + nx * edge * side,
      y: samples[i][1] + ny * edge * side,
      heading: h,
      red: ((i / 3) | 0) % 2 === 0,
    });
  }
  return curbs;
}
const curbs = buildCurbs();

// ---- camera ----------------------------------------------------------------
export function computeCamera(player, canvasW, canvasH) {
  const speed = Math.abs(kmh(player.speed));
  const zoom = 0.78 - Math.min(0.16, speed / 1400);
  const look = Math.min(140, speed * 0.55);
  return {
    x: player.x + Math.cos(player.heading) * look,
    y: player.y + Math.sin(player.heading) * look,
    zoom,
    w: canvasW,
    h: canvasH,
  };
}

function worldTransform(ctx, cam) {
  ctx.setTransform(cam.zoom, 0, 0, cam.zoom, cam.w / 2 - cam.x * cam.zoom, cam.h / 2 - cam.y * cam.zoom);
}

// ---- main draw ---------------------------------------------------------------
export function drawGame(ctx, game) {
  const { canvasW: w, canvasH: h, cam, cars, player } = game;
  if (!scenery) scenery = paintScenery();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#c98f4e';
  ctx.fillRect(0, 0, w, h);

  worldTransform(ctx, cam);
  ctx.drawImage(scenery, 0, 0);
  drawTrack(ctx);
  drawSkids(ctx, game.skidMarks);
  drawParticles(ctx, game.particles);
  // Cars furthest back first, so the leader overlaps cleanly.
  const sorted = [...cars].sort((a, b) => b.y - a.y);
  for (const car of sorted) drawCar(ctx, car, car === player);
  drawSpeedLines(ctx, game);
  drawStartLightsWorld(ctx, game);

  // HUD in screen space.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  drawHUD(ctx, game);
  if (game.phase === 'title') drawTitle(ctx, game);
  if (game.phase === 'finished') drawResults(ctx, game);
  if (game.phase === 'paused') drawPaused(ctx, game);
}

function drawTrack(ctx) {
  const samples = centrelineSamples();
  const n = samples.length;
  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(samples[0][0], samples[0][1]);
    for (let i = 1; i < n; i++) ctx.lineTo(samples[i][0], samples[i][1]);
    ctx.closePath();
  };
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Shoulder, then asphalt.
  ctx.strokeStyle = '#e8e2d4';
  ctx.lineWidth = RACE.roadHalfWidth * 2 + 22;
  trace();
  ctx.stroke();
  ctx.strokeStyle = '#3a3f4a';
  ctx.lineWidth = RACE.roadHalfWidth * 2;
  trace();
  ctx.stroke();
  // Edge lines.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 4;
  ctx.setLineDash([]);
  trace();
  ctx.stroke();
  // Centre dashes.
  ctx.strokeStyle = 'rgba(255,210,62,0.9)';
  ctx.lineWidth = 5;
  ctx.setLineDash([34, 44]);
  trace();
  ctx.stroke();
  ctx.setLineDash([]);
  // Curbs on the corners.
  for (const c of curbs) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.heading);
    ctx.fillStyle = c.red ? '#d23b2e' : '#f5f2ea';
    ctx.fillRect(-14, -9, 28, 18);
    ctx.restore();
  }
  // Start/finish: a checkered band across the road at s = 0.
  const start = pointAtDistance(0);
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(start.heading);
  const half = RACE.roadHalfWidth;
  const cols = 10;
  const rows = 2;
  const cw = (half * 2) / cols;
  const rh = 26 / rows;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      ctx.fillStyle = (r + col) % 2 === 0 ? '#111' : '#fff';
      ctx.fillRect(-half + col * cw, -13 + r * rh, cw, rh);
    }
  }
  ctx.restore();
}

function drawSkids(ctx, marks) {
  ctx.lineCap = 'round';
  for (const m of marks) {
    ctx.strokeStyle = `rgba(20,16,12,${m.alpha})`;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(m.x1, m.y1);
    ctx.lineTo(m.x2, m.y2);
    ctx.stroke();
  }
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.fillStyle = p.color;
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (1.6 - p.life), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawSpeedLines(ctx, game) {
  const speed = Math.abs(kmh(game.player.speed));
  if (game.phase !== 'racing' || speed < 150) return;
  const a = Math.min(0.5, (speed - 150) / 220);
  ctx.strokeStyle = `rgba(255,255,255,${a})`;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  const w = game.canvasW;
  const h = game.canvasH;
  for (let i = 0; i < 8; i++) {
    const y = ((i * 97 + Math.floor(performance.now() / 40) * 13) % (h + 80)) - 40;
    const len = 40 + ((i * 53) % 70);
    ctx.beginPath();
    ctx.moveTo(18, y);
    ctx.lineTo(18 + len, y);
    ctx.moveTo(w - 18, y + 40);
    ctx.lineTo(w - 18 - len, y + 40);
    ctx.stroke();
  }
}

function drawStartLightsWorld(ctx, game) {
  if (game.phase !== 'countdown' && game.phase !== 'racing') return;
  if (game.phase === 'racing' && game.raceMs > 2500) return;
  // A gantry over the start straight, drawn in the world above the road.
  const start = pointAtDistance(30);
  ctx.save();
  ctx.translate(start.x, start.y - 190);
  ctx.rotate(0);
  ctx.fillStyle = '#222831';
  ctx.fillRect(-92, -46, 184, 64);
  ctx.fillStyle = '#3a3f4a';
  ctx.fillRect(-92, 18, 8, 60);
  ctx.fillRect(84, 18, 8, 60);
  const lit = game.countdownLit;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(-52 + i * 52, -14, 20, 0, Math.PI * 2);
    ctx.fillStyle = i < lit ? '#ff2e2e' : '#4a1010';
    ctx.fill();
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  if (game.phase === 'racing' && game.raceMs <= 2500) {
    ctx.fillStyle = '#39d353';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GO!', 0, 96);
  }
  ctx.restore();
}

// ---- cars --------------------------------------------------------------------
function drawCar(ctx, car, isPlayer) {
  const spec = car.spec;
  ctx.save();
  ctx.translate(car.x, car.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(2, 4, 30, 17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(car.heading);
  // Wheels.
  ctx.fillStyle = '#16181d';
  const wheel = (wx, wy) => ctx.fillRect(wx - 8, wy - 5, 16, 10);
  wheel(16, -15);
  wheel(16, 5);
  wheel(-16, -15);
  wheel(-16, 5);
  // Body silhouette: each car reads differently at a glance.
  const L = spec.silhouette === 'longnose' ? 58 : spec.silhouette === 'compact' ? 46 : 52;
  const W = spec.silhouette === 'compact' ? 24 : 26;
  ctx.fillStyle = spec.color;
  ctx.strokeStyle = spec.dark;
  ctx.lineWidth = 2;
  roundRect(ctx, -L / 2, -W / 2, L, W, 8);
  ctx.fill();
  ctx.stroke();
  if (spec.silhouette === 'wing') {
    ctx.fillStyle = spec.dark;
    ctx.fillRect(-L / 2 - 4, -W / 2 - 3, 7, W + 6); // rear wing
    ctx.fillStyle = spec.accent;
    ctx.fillRect(-6, -W / 2, 12, W); // centre stripe
  } else if (spec.silhouette === 'longnose') {
    ctx.fillStyle = spec.dark;
    ctx.beginPath();
    ctx.moveTo(L / 2, 0);
    ctx.lineTo(L / 2 - 12, -W / 2 + 3);
    ctx.lineTo(L / 2 - 12, W / 2 - 3);
    ctx.closePath();
    ctx.fill();
  } else if (spec.silhouette === 'fin') {
    ctx.fillStyle = spec.dark;
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(-16, -W / 2 - 6);
    ctx.lineTo(-16, W / 2 + 6);
    ctx.closePath();
    ctx.fill();
  }
  // Windshield + roof + number.
  ctx.fillStyle = '#10151d';
  roundRect(ctx, 2, -W / 2 + 4, 14, W - 8, 4);
  ctx.fill();
  ctx.fillStyle = spec.accent;
  ctx.beginPath();
  ctx.arc(-8, 0, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#111';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(spec.number), -8, 0.5);
  // Brake lights.
  if (car.braking) {
    ctx.fillStyle = '#ff2222';
    ctx.shadowColor = '#ff2222';
    ctx.shadowBlur = 12;
    ctx.fillRect(-L / 2 - 2, -W / 2 + 2, 4, 6);
    ctx.fillRect(-L / 2 - 2, W / 2 - 8, 4, 6);
    ctx.shadowBlur = 0;
  }
  // Player marker: a small chevron above the car so the eye finds it.
  if (isPlayer) {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(0, -W / 2 - 22);
    ctx.lineTo(-8, -W / 2 - 12);
    ctx.lineTo(8, -W / 2 - 12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ff7a1a';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---- HUD ---------------------------------------------------------------------
function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(16,20,28,0.78)';
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

export function drawHUD(ctx, game) {
  const { canvasW: w, player, cars, phase } = game;
  const position = game.positions.indexOf(player) + 1;
  const totalLaps = RACE.laps;
  const lapShown = Math.min(player.lap, totalLaps);
  const speed = Math.max(0, Math.round(kmh(player.speed)));

  // Top bar.
  panel(ctx, 12, 12, w - 24, 66);
  ctx.textBaseline = 'alphabetic';
  // Lap + times, left.
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`LAP ${lapShown}/${totalLaps}`, 30, 42);
  ctx.fillStyle = '#fff';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText(`TIME ${formatTime(game.raceMs)}`, 30, 66);
  ctx.fillStyle = '#9fb2c8';
  ctx.fillText(`BEST ${formatTime(player.bestLapMs)}`, 210, 66);
  ctx.fillStyle = '#9fb2c8';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('LAST ' + formatTime(player.lastLapMs), 330, 66);
  // Position, centre.
  ctx.textAlign = 'center';
  ctx.fillStyle = position === 1 ? '#ffd23e' : '#fff';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(`P${position}`, w / 2 - 30, 48);
  ctx.fillStyle = '#9fb2c8';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(`/ ${cars.length}`, w / 2 + 22, 46);
  ctx.fillText('POSITION', w / 2, 68);
  // Speed, right.
  ctx.textAlign = 'right';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(String(speed), w - 96, 48);
  ctx.fillStyle = '#9fb2c8';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('km/h', w - 34, 46);
  // Speed bar under the number.
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.fillRect(w - 260, 58, 170, 8);
  ctx.fillStyle = speed > 200 ? '#ff5a3c' : '#39d353';
  ctx.fillRect(w - 260, 58, 170 * Math.min(1, speed / RACE.maxSpeedKmh), 8);

  // Warnings, centre of the screen.
  if (phase === 'racing') {
    ctx.textAlign = 'center';
    if (player.wrongWayMs > 500) {
      ctx.fillStyle = '#ff3b30';
      ctx.font = 'bold 34px system-ui, sans-serif';
      ctx.fillText('WRONG WAY — TURN AROUND', w / 2, 150);
    } else if (player.lap === totalLaps && player.s % trackLength() > trackLength() * 0.7) {
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 34px system-ui, sans-serif';
      ctx.fillText('FINAL LAP!', w / 2, 150);
    } else if (player.offTrack && Math.abs(player.speed) > 40) {
      ctx.fillStyle = '#ffb020';
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.fillText('OFF TRACK — SLOWING DOWN', w / 2, 150);
    }
  }

  // Countdown lights, screen space, big and unmissable.
  if (phase === 'countdown') {
    const cx = w / 2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(cx - 70 + i * 70, 130, 30, 0, Math.PI * 2);
      ctx.fillStyle = i < game.countdownLit ? '#ff2e2e' : 'rgba(255,46,46,0.25)';
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }

  // Minimap, bottom right.
  drawMinimap(ctx, game);
  // Controls hint, bottom left.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(CONTROLS_HINT, 18, game.canvasH - 14);
}

function drawMinimap(ctx, game) {
  const w = 216;
  const h = 150;
  const x = game.canvasW - w - 14;
  const y = game.canvasH - h - 14;
  panel(ctx, x, y, w, h);
  const sx = (w - 24) / WORLD.width;
  const sy = (h - 24) / WORLD.height;
  const s = Math.min(sx, sy);
  const ox = x + 12 + ((w - 24) - WORLD.width * s) / 2;
  const oy = y + 12 + ((h - 24) - WORLD.height * s) / 2;
  const samples = centrelineSamples();
  ctx.strokeStyle = '#e8e2d4';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(ox + samples[0][0] * s, oy + samples[0][1] * s);
  for (let i = 1; i < samples.length; i++) ctx.lineTo(ox + samples[i][0] * s, oy + samples[i][1] * s);
  ctx.closePath();
  ctx.stroke();
  // Start line tick.
  const start = pointAtDistance(0);
  ctx.fillStyle = '#fff';
  ctx.fillRect(ox + start.x * s - 3, oy + start.y * s - 3, 6, 6);
  for (const car of game.cars) {
    ctx.fillStyle = car === game.player ? '#fff' : car.spec.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * s, oy + car.y * s, car === game.player ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.fillStyle = '#9fb2c8';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('EMBER RIDGE', x + 10, y + 14);
}

// ---- overlays ------------------------------------------------------------------
function dim(ctx, game) {
  ctx.fillStyle = 'rgba(10,14,20,0.62)';
  ctx.fillRect(0, 0, game.canvasW, game.canvasH);
}

function drawTitle(ctx, game) {
  const w = game.canvasW;
  const h = game.canvasH;
  dim(ctx, game);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('EMBER RIDGE', w / 2, h / 2 - 128);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('GRAND PRIX', w / 2, h / 2 - 62);
  ctx.fillStyle = '#ffb020';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('3 LAPS · 4 CARS · ONE HAIRPIN THAT PUNISHES LATE BRAKERS', w / 2, h / 2 - 22);
  // The field.
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillStyle = '#fff';
  const line = CAR_SPECS.map((c) => `#${c.number} ${c.name}`).join('    ·    ');
  ctx.fillText(line, w / 2, h / 2 + 18);
  // Start button.
  const bw = 300;
  const bh = 64;
  const bx = w / 2 - bw / 2;
  const by = h / 2 + 46;
  ctx.fillStyle = '#ff7a1a';
  roundRect(ctx, bx, by, bw, bh, 14);
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.fillText('START RACE', w / 2, by + 42);
  game.startButton = { x: bx, y: by, w: bw, h: bh };
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('Click START or press Enter — ' + CONTROLS_HINT, w / 2, by + 96);
}

function drawResults(ctx, game) {
  const w = game.canvasW;
  const h = game.canvasH;
  dim(ctx, game);
  ctx.textAlign = 'center';
  const playerPos = game.positions.indexOf(game.player) + 1;
  ctx.fillStyle = playerPos === 1 ? '#ffd23e' : '#fff';
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillText(playerPos === 1 ? 'YOU WIN!' : 'FINISH!', w / 2, 150);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(`You finished P${playerPos} of ${game.cars.length} — ${formatTime(game.player.finishMs)}`, w / 2, 196);
  // Standings table.
  const tableW = 560;
  const tx = w / 2 - tableW / 2;
  let ty = 240;
  panel(ctx, tx, ty, tableW, 44 + game.positions.length * 44);
  ctx.textAlign = 'left';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillStyle = '#9fb2c8';
  ctx.fillText('POS', tx + 24, ty + 30);
  ctx.fillText('DRIVER', tx + 100, ty + 30);
  ctx.fillText('BEST LAP', tx + 330, ty + 30);
  ctx.fillText('TOTAL', tx + 450, ty + 30);
  game.positions.forEach((car, i) => {
    const rowY = ty + 44 + i * 44;
    ctx.fillStyle = car === game.player ? 'rgba(255,122,26,0.25)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(tx + 6, rowY + 4, tableW - 12, 38);
    ctx.fillStyle = car === game.player ? '#ffd23e' : '#fff';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText(`P${i + 1}`, tx + 24, rowY + 30);
    ctx.fillStyle = car.spec.color;
    ctx.beginPath();
    ctx.arc(tx + 82, rowY + 23, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(`#${car.spec.number} ${car.spec.name}${car === game.player ? '  (YOU)' : ''}`, tx + 100, rowY + 30);
    ctx.fillText(formatTime(car.bestLapMs), tx + 330, rowY + 30);
    ctx.fillText(formatTime(car.finishMs), tx + 450, rowY + 30);
  });
  // Again button.
  const bw = 300;
  const bh = 60;
  const bx = w / 2 - bw / 2;
  const by = ty + 44 + game.positions.length * 44 + 28;
  ctx.fillStyle = '#ff7a1a';
  roundRect(ctx, bx, by, bw, bh, 14);
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RACE AGAIN', w / 2, by + 40);
  game.againButton = { x: bx, y: by, w: bw, h: bh };
}

function drawPaused(ctx, game) {
  dim(ctx, game);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.fillText('PAUSED', game.canvasW / 2, game.canvasH / 2 - 10);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('Press P to resume · R to restart', game.canvasW / 2, game.canvasH / 2 + 34);
}
