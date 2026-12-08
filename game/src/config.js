// Striker Cup — 5-a-side arcade soccer. All tuning lives here so the
// pitch, the teams and the match rules can be read in one place.
(function (global) {
  'use strict';

  var CFG = {
    // Canvas the game draws into (the page scales it to the window).
    viewW: 1280,
    viewH: 720,

    // Pitch rectangle inside the stands. Goals sit on the left/right edges.
    pitch: { x: 60, y: 84, w: 1160, h: 552 },
    goalMouth: 150,      // height of the goal opening, centred on the pitch
    goalDepth: 26,       // how deep the net box reads on screen

    matchSeconds: 120,   // a full match lasts two minutes
    kickoffPause: 1.4,   // seconds the KICK OFF banner holds
    goalPause: 2.6,      // seconds the GOAL celebration holds

    playerRadius: 14,
    playerSpeed: 265,    // outfield top speed, pixels per second
    keeperSpeed: 235,
    ballRadius: 8,
    ballFriction: 0.62,  // ball velocity kept per second (exponential)
    ballStop: 6,         // below this speed the ball is treated as still
    dribbleGap: 20,      // ball sits this far ahead of its carrier
    shootPower: 760,     // shot speed; shots also rise (see ballZ)
    passPower: 520,
    tackleCooldown: 0.9, // seconds a tackled carrier cannot lose the ball again

    teams: [
      {
        key: 'azure',
        name: 'AZURE FC',
        short: 'AZU',
        color: '#2563eb',
        dark: '#1e40af',
        light: '#93c5fd',
        attackDir: 1,     // attacks the right-hand goal
        human: true,
      },
      {
        key: 'crimson',
        name: 'CRIMSON FC',
        short: 'CRI',
        color: '#dc2626',
        dark: '#991b1b',
        light: '#fca5a5',
        attackDir: -1,    // attacks the left-hand goal
        human: false,
      },
    ],

    // Starting spots, in pitch fractions (0..1 across, 0..1 down), from each
    // team's own left-to-right view. Index 0 is the goalkeeper.
    formation: [
      { x: 0.06, y: 0.50 },   // GK
      { x: 0.30, y: 0.20 },   // DF
      { x: 0.30, y: 0.80 },   // DF
      { x: 0.55, y: 0.35 },   // MF
      { x: 0.55, y: 0.65 },   // FW
    ],

    // Crowd dots: rows along the top and bottom stands, colours sampled
    // from this palette with a seeded random so screenshots are stable.
    crowdPalette: ['#f87171', '#fbbf24', '#34d399', '#60a5fa', '#f472b6', '#e2e8f0', '#a78bfa', '#fb923c'],
  };

  global.StrikerConfig = CFG;
})(typeof window !== 'undefined' ? window : globalThis);
