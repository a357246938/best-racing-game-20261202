// Ember Ridge Grand Prix — car physics.
// One arcade model drives the player and the AI alike: throttle and brake act on
// speed along the heading, steering turns harder the slower you go, and the
// road only holds so much lateral grip — brake early for the hairpin or slide
// wide onto the sand, where the car bogs down and throws dust.

import { nearestOnTrack } from './track.js';

const KMH_PER_PX_S = 0.42; // px/s -> km/h shown on the speedo
const PX_S_PER_KMH = 1 / KMH_PER_PX_S;

export function kmh(speedPxS) {
  return speedPxS * KMH_PER_PX_S;
}

export function makeCar(spec, x, y, heading) {
  return {
    spec,
    x, y, heading,
    speed: 0, // px/s along heading (negative = reversing)
    steer: 0, // smoothed steering angle, -1..1
    s: 0, // continuous distance along the track (grows past the lap)
    rawS: 0, // last raw sample distance, for unwrapping the start line
    trackIndex: 0,
    lateral: 0,
    offTrack: false,
    lap: 1,
    lapStartMs: 0,
    lastLapMs: null,
    bestLapMs: null,
    totalMs: 0,
    finished: false,
    finishMs: null,
    skidding: false,
    braking: false,
    drift: 0, // 0..1 how hard the car is sliding
    distanceDriven: 0,
    wrongWayMs: 0,
  };
}

// Advance one car by dt seconds. `input` is { throttle 0..1, brake 0..1, steer -1..1 }.
// Returns the nearest-track reading for advanceProgress to consume.
export function stepCar(car, input, dt) {
  const spec = car.spec;
  const topSpeed = spec.topSpeed * PX_S_PER_KMH;

  // Longitudinal: throttle pulls toward top speed, brake sheds it fast, drag
  // and rolling resistance always nibble at it. Reverse is capped and slow.
  if (input.throttle > 0 && car.speed >= 0) {
    const pull = spec.accel * PX_S_PER_KMH * input.throttle * Math.max(0.25, 1 - car.speed / topSpeed);
    car.speed += pull * dt;
  } else if (input.throttle > 0 && car.speed < 0) {
    car.speed += spec.accel * 0.4 * PX_S_PER_KMH * dt;
  }
  if (input.brake > 0) {
    if (car.speed > 4) car.speed -= spec.brake * PX_S_PER_KMH * input.brake * dt;
    else car.speed -= spec.accel * 0.55 * PX_S_PER_KMH * input.brake * dt; // reverse
  }
  car.speed -= car.speed * 0.12 * dt; // drag
  if (car.speed > topSpeed) car.speed = topSpeed;
  if (car.speed < -28 * PX_S_PER_KMH) car.speed = -28 * PX_S_PER_KMH;
  if (!input.throttle && !input.brake && Math.abs(car.speed) < 3) car.speed = 0;

  // Off the asphalt the sand eats speed.
  if (car.offTrack && car.speed > 0) car.speed -= car.speed * 0.85 * dt;

  // Steering: smooth toward the target, then turn rate scales with speed and
  // grip. At high speed with a hard lock the rear steps out: drift.
  const steerTarget = Math.max(-1, Math.min(1, input.steer));
  car.steer += (steerTarget - car.steer) * Math.min(1, dt * 9);
  const speedFactor = Math.min(1, Math.abs(car.speed) / 220);
  const maxTurn = 3.6 * (1 - speedFactor * 0.5) * spec.cornering;
  const turn = car.steer * maxTurn * Math.min(1, Math.abs(car.speed) / 60) * (car.speed >= 0 ? 1 : -1);
  car.heading += turn * dt;

  // Grip check: the lateral demand of turning at this speed. Over it, the car
  // slides: speed bleeds and the tyres leave marks.
  const lateralDemand = Math.abs(turn) * Math.abs(car.speed);
  const gripLimit = car.spec.grip * 260;
  car.drift = Math.max(0, Math.min(1, (lateralDemand - gripLimit * 0.82) / (gripLimit * 0.5)));
  car.skidding = car.drift > 0.25 && Math.abs(car.speed) > 120;
  if (car.skidding) car.speed -= car.speed * 0.35 * car.drift * dt;

  car.x += Math.cos(car.heading) * car.speed * dt;
  car.y += Math.sin(car.heading) * car.speed * dt;
  car.distanceDriven += Math.abs(car.speed) * dt;
  car.braking = input.brake > 0 && car.speed > 20;

  const near = nearestOnTrack(car.x, car.y, car.trackIndex);
  car.trackIndex = near.index;
  car.lateral = near.lateral;
  car.offTrack = near.offTrack;
  return near;
}

// Continuous track progress and lap counting. Call once per frame per car with
// the reading stepCar returned, the track's total length and the race clock.
// The start-line wrap is unwrapped here, so `car.s` grows lap after lap.
export function advanceProgress(car, near, totalLength, nowMs) {
  let delta = near.distance - car.rawS;
  if (delta > totalLength / 2) delta -= totalLength;
  else if (delta < -totalLength / 2) delta += totalLength;
  if (Math.abs(delta) > totalLength / 4) delta = 0; // wild jump: ignore it
  car.rawS = near.distance;
  car.s += delta;
  if (car.s < 0) car.s = 0;

  // Wrong-way watch: sustained backward progress at speed.
  if (delta < -0.5 && Math.abs(car.speed) > 60) car.wrongWayMs += 16;
  else car.wrongWayMs = Math.max(0, car.wrongWayMs - 32);

  const lapNow = Math.floor(car.s / totalLength) + 1;
  if (lapNow > car.lap && !car.finished) {
    const lapMs = nowMs - car.lapStartMs;
    car.lastLapMs = lapMs;
    if (car.bestLapMs === null || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
    car.lap = lapNow;
    car.lapStartMs = nowMs;
  }
}

export function formatTime(ms) {
  if (ms === null || ms === undefined) return '--:--.--';
  const total = Math.max(0, Math.floor(ms));
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const cs = Math.floor((total % 1000) / 10);
  return `${m}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}
