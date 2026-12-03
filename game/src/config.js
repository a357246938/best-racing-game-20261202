// Ember Ridge Grand Prix — configuration: world size, track shape, car roster, race rules.
// All original content: track "Ember Ridge", a desert-canyon circuit drawn for this game.

export const WORLD = { width: 3400, height: 2400 };

export const RACE = {
  laps: 3,
  roadHalfWidth: 78,
  countdownStepMs: 800,
  maxSpeedKmh: 235,
};

// The circuit, as control points for a closed Catmull-Rom loop. Point 0 sits on the long
// start/finish straight along the top of the ridge; the loop then dives through the
// hairpin at Cactus Bend, the S-curves of Switchback Gulch and the fast sweeper at
// Sunset Bowl before climbing back to the straight.
export const TRACK_CONTROL_POINTS = [
  [560, 470], [1150, 430], [1750, 420], [2250, 470], // start/finish straight
  [2680, 620], [2920, 950], [2890, 1330], // plunge down the east side
  [2580, 1560], [2350, 1790], [2420, 2050], // Cactus Bend hairpin (south-east)
  [1950, 2130], [1450, 2050], [1180, 1830], // Switchback Gulch S-curves
  [900, 1950], [560, 1790], [380, 1450], // Sunset Bowl sweeper (west)
  [330, 1010], [380, 690], // climb back north
];

// One entry per car on the grid. Handling numbers are the car's character: the
// nimble one brakes late, the heavy one is fast on the straight, the steady one
// never makes a mistake. The player car is the orange #7 Ember.
export const CAR_SPECS = [
  { id: 'player', name: 'Ember', number: 7, color: '#ff7a1a', dark: '#c24e00', accent: '#ffd23e',
    topSpeed: 238, accel: 96, brake: 210, grip: 2.9, cornering: 1.0, silhouette: 'wing' },
  { id: 'ai-vex', name: 'Vex', number: 12, color: '#19b8a6', dark: '#0d7a6e', accent: '#e8fffb',
    topSpeed: 241, accel: 92, brake: 195, grip: 2.7, cornering: 0.97, silhouette: 'longnose' },
  { id: 'ai-nova', name: 'Nova', number: 23, color: '#8a5cf6', dark: '#5b34b8', accent: '#ffd23e',
    topSpeed: 232, accel: 100, brake: 220, grip: 3.1, cornering: 1.03, silhouette: 'fin' },
  { id: 'ai-pip', name: 'Pip', number: 34, color: '#f2c200', dark: '#a88700', accent: '#222831',
    topSpeed: 228, accel: 104, brake: 205, grip: 3.0, cornering: 0.99, silhouette: 'compact' },
];

// Grid slots: two rows of two, a few metres behind the start line. Rows are
// 64 px apart so the cars sit nose-to-tail without touching.
export const GRID_SLOTS = [
  { s: -46, lateral: -38 },
  { s: -46, lateral: 38 },
  { s: -110, lateral: -38 },
  { s: -110, lateral: 38 },
];

export const CONTROLS_HINT = 'W A S D / Arrows — drive · Space — brake · P — pause · M — mute · R — restart';
