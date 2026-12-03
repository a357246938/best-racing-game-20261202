// Ember Ridge Grand Prix — screenshot staging.
// `?shot=start|race|finish` puts the game into a chosen moment for the
// screenshots: the grid with the lights, a flat-out mid-race duel, or the
// finish. The same code paths run as in play — the hook only sets the state
// the race would have reached on its own.

import { RACE } from './config.js';
import { placeOnTrack, trackLength } from './track.js';
import { kmh } from './physics.js';

const PX_S_PER_KMH = 1 / 0.42;

function putCarOnTrack(car, s, lateral, speedKmh) {
  const pose = placeOnTrack(s, lateral);
  car.x = pose.x;
  car.y = pose.y;
  car.heading = pose.heading;
  car.s = s;
  car.rawS = ((s % trackLength()) + trackLength()) % trackLength();
  car.speed = speedKmh * PX_S_PER_KMH;
  car.trackIndex = pose.index;
  car.lateral = lateral;
  car.offTrack = Math.abs(lateral) > RACE.roadHalfWidth;
}

export function applyShot(game, shot) {
  const total = trackLength();
  // Freeze the simulation: the screenshot shows exactly the staged moment,
  // not three seconds of driverless coasting after it.
  game.shotFreeze = true;
  if (shot === 'start') {
    game.phase = 'countdown';
    game.countdownLit = 2;
    game.countdownMs = RACE.countdownStepMs * 2;
    game.raceMs = 0;
  } else if (shot === 'race') {
    game.phase = 'racing';
    game.raceMs = 83200;
    game.startedAt = performance.now() - game.raceMs;
    // Lap 2, diving into Cactus Bend: the player brakes late, Nova right on
    // the gearbox, Vex ahead on the racing line, Pip closing on the inside.
    putCarOnTrack(game.player, total * 1.31, -18, 168);
    game.player.lap = 2;
    game.player.lapStartMs = game.raceMs - 39000;
    game.player.bestLapMs = 41200;
    game.player.lastLapMs = 42800;
    game.player.braking = true;
    game.player.skidding = true;
    game.player.drift = 0.6;
    const [vex, nova, pip] = game.cars.slice(1);
    putCarOnTrack(vex, total * 1.31 + 130, 12, 172);
    vex.lap = 2;
    vex.bestLapMs = 40900;
    putCarOnTrack(nova, total * 1.31 - 100, -40, 171);
    nova.lap = 2;
    nova.bestLapMs = 41500;
    putCarOnTrack(pip, total * 1.26, 30, 158);
    pip.lap = 2;
    pip.bestLapMs = 42100;
    seedSkids(game, game.player);
    game.positions = [...game.cars].sort((a, b) => b.s - a.s);
  } else if (shot === 'finish') {
    game.phase = 'finished';
    game.raceMs = 128400;
    game.player.lap = 3;
    game.player.finishMs = 128400;
    game.player.bestLapMs = 40800;
    game.player.lastLapMs = 41100;
    putCarOnTrack(game.player, total * 3 + 6, -10, 96);
    const [vex, nova, pip] = game.cars.slice(1);
    vex.finishMs = 129900;
    vex.bestLapMs = 40900;
    nova.finishMs = 130800;
    nova.bestLapMs = 41500;
    pip.finishMs = 133100;
    pip.bestLapMs = 42100;
    putCarOnTrack(vex, total * 3 - 40, 20, 88);
    putCarOnTrack(nova, total * 3 - 90, -30, 84);
    putCarOnTrack(pip, total * 2 + total * 0.97, 10, 90);
    game.positions = [...game.cars].sort((a, b) => (a.finishMs ?? Infinity) - (b.finishMs ?? Infinity));
  }
  game.cam = null; // recompute from the staged positions on the next frame
}

// A fan of old tyre marks through the hairpin, so the race shot reads as a
// race already in progress rather than a posed still.
function seedSkids(game, car) {
  const marks = [];
  const behind = (d, lat) => {
    const p = placeOnTrack(car.s - d, lat);
    return p;
  };
  for (let d = 20; d < 260; d += 14) {
    const wobble = Math.sin(d / 40) * 6;
    const a = behind(d, -14 + wobble);
    const b = behind(d + 14, -14 + wobble);
    marks.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, alpha: 0.32 });
    const a2 = behind(d, 14 - wobble);
    const b2 = behind(d + 14, 14 - wobble);
    marks.push({ x1: a2.x, y1: a2.y, x2: b2.x, y2: b2.y, alpha: 0.32 });
  }
  game.skidMarks = marks;
}

export function kmhOf(car) {
  return kmh(car.speed);
}
