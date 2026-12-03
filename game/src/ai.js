// Ember Ridge Grand Prix — AI drivers.
// Each rival steers at a point up the road, brakes for the corner it can see
// coming, and carries a slightly different racing line so the three cars do not
// drive in single file. A gentle rubber band keeps the field close for the
// whole race: a car far behind the player finds a little extra pace, a car far
// ahead lifts a touch — never enough to decide the race, just enough to keep
// it a race.

import { pointAtDistance, maxCurvatureAhead, cornerSpeed } from './track.js';

const PX_S_PER_KMH = 1 / 0.42;

// The AI's view of the road: where to aim, how fast the next corner allows.
function planDrive(car, dt, others) {
  const speed = Math.abs(car.speed);
  const lookahead = 90 + speed * 0.55;
  const aim = pointAtDistance(car.s + lookahead);
  // Each driver holds their own line: a fixed offset from the centreline that
  // they ease back toward on the straights.
  let lineOffset = car.aiLine ?? 0;
  // Avoid the car directly ahead: aim for its open side instead of driving
  // into its gearbox. Without this the field bunches up and nobody can pass.
  for (const o of others ?? []) {
    if (o === car) continue;
    const ds = o.s - car.s;
    if (ds > 10 && ds < 160 && Math.abs(o.lateral - car.lateral) < 48) {
      lineOffset += o.lateral >= car.lateral ? -58 : 58;
    }
  }
  lineOffset = Math.max(-58, Math.min(58, lineOffset));
  const tx = aim.x - Math.sin(aim.heading) * lineOffset;
  const ty = aim.y + Math.cos(aim.heading) * lineOffset;

  const dx = tx - car.x;
  const dy = ty - car.y;
  const targetAngle = Math.atan2(dy, dx);
  let diff = targetAngle - car.heading;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Corner speed: look at the sharpest bend in the next stretch of road and
  // brake early enough to arrive at it at a speed the tyres can hold.
  const ahead = 160 + speed * 0.9;
  const worst = maxCurvatureAhead(car.s, ahead);
  const allowed = cornerSpeed(worst, car.spec.grip) * 0.92;
  const topSpeed = car.spec.topSpeed * PX_S_PER_KMH * (car.rubberBand ?? 1);
  const want = Math.min(topSpeed, allowed);

  let throttle = 0;
  let brake = 0;
  if (car.speed < want) throttle = 1;
  else if (car.speed > want * 1.04) brake = 0.85;
  // Never sit still: if the car somehow stops facing the wrong way, reverse out.
  if (car.speed < 8 && Math.abs(diff) > 2.2) {
    throttle = 0;
    brake = 0.6;
  }
  return { throttle, brake, steer };
}

// Mild rubber band, recomputed by the race each frame: 1.0 on pace, up to
// 1.06 chasing from behind, down to 0.97 when comfortably ahead.
export function rubberBandFactor(gapToPlayer) {
  if (gapToPlayer > 260) return 1.06;
  if (gapToPlayer > 120) return 1.03;
  if (gapToPlayer < -260) return 0.97;
  if (gapToPlayer < -120) return 0.985;
  return 1;
}

// Per-driver line offsets, handed out at the green light so the field spreads.
export function assignRacingLine(car, index) {
  car.aiLine = [-26, 22, -8][index % 3];
}

export function driveAI(car, dt, others) {
  return planDrive(car, dt, others);
}
