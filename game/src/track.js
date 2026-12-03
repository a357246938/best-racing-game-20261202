// Ember Ridge Grand Prix — track geometry.
// Builds the circuit centreline from control points (closed Catmull-Rom spline),
// pre-computes arc length, heading and curvature per sample, and answers the
// questions the cars and the renderer ask every frame: where am I on the track,
// how far along, and how sharp is the road ahead.

import { TRACK_CONTROL_POINTS, RACE } from './config.js';

const SAMPLES_PER_SEGMENT = 48;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildCentreline() {
  const pts = TRACK_CONTROL_POINTS;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k++) {
      samples.push(catmullRom(p0, p1, p2, p3, k / SAMPLES_PER_SEGMENT));
    }
  }
  // Cumulative arc length, heading and signed curvature per sample.
  const count = samples.length;
  const dist = new Float64Array(count + 1);
  for (let i = 0; i < count; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % count];
    dist[i + 1] = dist[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const totalLength = dist[count];
  const heading = new Float64Array(count);
  const curvature = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const a = samples[(i - 1 + count) % count];
    const b = samples[(i + 1) % count];
    heading[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
  }
  // Second pass: curvature needs the finished heading table (heading[i+1]
  // is still zero while the first pass runs).
  for (let i = 0; i < count; i++) {
    let dh = heading[(i + 1) % count] - heading[i];
    while (dh > Math.PI) dh -= 2 * Math.PI;
    while (dh < -Math.PI) dh += 2 * Math.PI;
    const seg = Math.max(1, dist[i + 1] - dist[i]);
    curvature[i] = dh / seg;
  }
  return { samples, count, dist, totalLength, heading, curvature };
}

const track = buildCentreline();

export function trackLength() {
  return track.totalLength;
}

export function sampleCount() {
  return track.count;
}

export function pointAtDistance(s) {
  const total = track.totalLength;
  let d = ((s % total) + total) % total;
  // Binary search the cumulative table.
  let lo = 0;
  let hi = track.count;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (track.dist[mid + 1] < d) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.min(lo, track.count - 1);
  const segLen = Math.max(1e-6, track.dist[i + 1] - track.dist[i]);
  const f = Math.min(1, Math.max(0, (d - track.dist[i]) / segLen));
  const a = track.samples[i];
  const b = track.samples[(i + 1) % track.count];
  return {
    x: a[0] + (b[0] - a[0]) * f,
    y: a[1] + (b[1] - a[1]) * f,
    heading: track.heading[i],
    index: i,
    distance: d,
  };
}

// World position of a point `lateral` px off the centreline at distance `s`.
export function placeOnTrack(s, lateral) {
  const p = pointAtDistance(s);
  const nx = -Math.sin(p.heading);
  const ny = Math.cos(p.heading);
  return { x: p.x + nx * lateral, y: p.y + ny * lateral, heading: p.heading, index: p.index };
}

// Nearest centreline sample to (x, y), searching a window around `hintIndex`
// (cars move a little per frame, so the window never loses them). Returns the
// sample index, the distance along the track, and the lateral offset in px.
export function nearestOnTrack(x, y, hintIndex) {
  const count = track.count;
  const window = 60;
  let best = hintIndex;
  let bestD2 = Infinity;
  for (let k = -window; k <= window; k++) {
    const i = (((hintIndex + k) % count) + count) % count;
    const p = track.samples[i];
    const dx = p[0] - x;
    const dy = p[1] - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  // Refine the distance by projecting onto the segment best -> best+1.
  const a = track.samples[best];
  const b = track.samples[(best + 1) % count];
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const len2 = abx * abx + aby * aby;
  let t = len2 > 0 ? ((x - a[0]) * abx + (y - a[1]) * aby) / len2 : 0;
  t = Math.min(1, Math.max(0, t));
  const px = a[0] + abx * t;
  const py = a[1] + aby * t;
  const lateral = (x - px) * -Math.sin(track.heading[best]) + (y - py) * Math.cos(track.heading[best]);
  return {
    index: best,
    distance: track.dist[best] + t * Math.sqrt(len2),
    lateral,
    offTrack: Math.abs(lateral) > RACE.roadHalfWidth,
  };
}

// Sharpest |curvature| in the road `ahead` px in front of distance `s`.
// Steps advance one centreline sample at a time (~10-14 px apart).
export function maxCurvatureAhead(s, ahead) {
  const start = pointAtDistance(s).index;
  const spacing = track.totalLength / track.count;
  const steps = Math.ceil(ahead / spacing);
  let worst = 0;
  for (let k = 0; k < steps; k++) {
    const c = Math.abs(track.curvature[(start + k) % track.count]);
    if (c > worst) worst = c;
  }
  return worst;
}

// Speed (px/s) a car can carry through a corner of this curvature.
// The constant is the lateral grip budget: v^2 * curvature <= grip * 260,
// so the hairpin (radius ~150 px) asks for about 130 km/h and the fast
// sweeper stays flat out. The same budget is the drift limit in physics.js.
export function cornerSpeed(curvature, grip) {
  if (curvature < 1e-5) return Infinity;
  return Math.sqrt((grip * 260) / curvature);
}

export function centrelineSamples() {
  return track.samples;
}

export function sampleHeading(i) {
  return track.heading[(((i % track.count) + track.count) % track.count)];
}

export function sampleCurvature(i) {
  return track.curvature[(((i % track.count) + track.count) % track.count)];
}

export function startPose() {
  return pointAtDistance(0);
}
