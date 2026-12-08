// Staged screenshot scenes for Striker Cup. A ?shot= name in the page URL
// poses the match at a fixed, deterministic moment so the screenshots are
// real renders of the game's own code: kickoff, open play with a pass
// travelling, a goal celebration with the crowd cheering, and full time.
(function (global) {
  'use strict';

  var CFG = global.StrikerConfig;

  function parseQuery() {
    var out = {};
    var q = window.location.search.replace(/^\?/, '');
    if (!q) return out;
    var parts = q.split('&');
    for (var i = 0; i < parts.length; i++) {
      var kv = parts[i].split('=');
      if (kv[0]) out[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1] || '');
    }
    return out;
  }

  function placeAtHome(w) {
    for (var i = 0; i < w.players.length; i++) {
      var p = w.players[i];
      p.x = p.homeX;
      p.y = p.homeY;
      p.vx = 0;
      p.vy = 0;
      p.faceX = CFG.teams[p.team].attackDir;
      p.faceY = 0;
    }
  }

  function stageShot(worldApi, name, seed) {
    var w = worldApi.state;
    var rand = global.StrikerWorld.mulberry32(seed || 7);
    var p = CFG.pitch;
    var cy = p.y + p.h / 2;

    placeAtHome(w);
    w.confetti = [];
    w.events = [];
    w.time = 0;
    w.cheerUntil = 0;

    if (name === 'kickoff') {
      w.score = [0, 0];
      w.clock = CFG.matchSeconds;
      w.ball.x = p.x + p.w / 2;
      w.ball.y = cy;
      w.ball.z = 0;
      w.ball.vx = 0;
      w.ball.vy = 0;
      w.ball.vz = 0;
      w.ball.trail = [];
      w.carrier = w.players[4];
      w.players[4].x = w.ball.x - 26;
      w.players[4].y = cy;
      w.controlled = w.players[4];
      worldApi.setPhase('kickoff', 'KICK OFF', 'Azure FC to start');
      return true;
    }

    if (name === 'play') {
      w.score = [1, 0];
      w.clock = 72;
      // Azure midfielder has just released a pass: the ball travels upfield
      // with a visible trail, a Crimson defender closing in.
      var passer = w.players[3];
      passer.x = p.x + p.w * 0.42;
      passer.y = p.y + p.h * 0.62;
      var receiver = w.players[4];
      receiver.x = p.x + p.w * 0.68;
      receiver.y = p.y + p.h * 0.30;
      var chaser = w.players[8];
      chaser.x = p.x + p.w * 0.55;
      chaser.y = p.y + p.h * 0.55;
      var keeper = w.players[5];
      keeper.x = p.x + p.w - 30;
      keeper.y = cy - 20;
      w.ball.x = p.x + p.w * 0.55;
      w.ball.y = p.y + p.h * 0.46;
      w.ball.z = 0;
      w.ball.vx = 420;
      w.ball.vy = -160;
      w.ball.vz = 0;
      w.ball.trail = [];
      for (var i = 0; i < 12; i++) {
        w.ball.trail.push({
          x: w.ball.x - (420 * i) / 60,
          y: w.ball.y + (160 * i) / 60,
        });
      }
      w.carrier = null;
      w.controlled = receiver;
      w.events = ['GOAL! AZURE FC 1-0  (23\')'];
      worldApi.setPhase('play', '', '');
      return true;
    }

    if (name === 'goal') {
      w.score = [2, 1];
      w.clock = 47;
      // The shot has risen into the top corner, just inside the goal line.
      w.ball.x = p.x + p.w - 4;
      w.ball.y = cy - 42;
      w.ball.z = 26;
      w.ball.vx = 0;
      w.ball.vy = 0;
      w.ball.vz = 0;
      w.ball.trail = [];
      var scorer = w.players[4];
      scorer.x = p.x + p.w - 130;
      scorer.y = cy - 70;
      var gk = w.players[5];
      gk.x = p.x + p.w - 60;
      gk.y = cy + 40;
      w.carrier = null;
      w.controlled = scorer;
      w.cheerUntil = 10;
      w.events = ['GOAL! AZURE FC 2-1  (67\')'];
      // Confetti frozen mid-burst over the goal.
      for (var j = 0; j < 70; j++) {
        var a = rand() * Math.PI * 2;
        var sp = 40 + rand() * 200;
        w.confetti.push({
          x: p.x + p.w - 40 + Math.cos(a) * sp * 0.5,
          y: cy - 40 + Math.sin(a) * sp * 0.4,
          vx: 0,
          vy: 0,
          color: CFG.crowdPalette[(rand() * CFG.crowdPalette.length) | 0],
          life: 2,
          size: 3 + rand() * 4,
        });
      }
      worldApi.setPhase('goal', 'GOAL!', 'Azure FC scores  •  2 - 1');
      w.phaseT = 0.9;
      return true;
    }

    if (name === 'end') {
      w.score = [3, 2];
      w.clock = 0;
      w.ball.x = p.x + p.w / 2;
      w.ball.y = cy;
      w.ball.z = 0;
      w.ball.vx = 0;
      w.ball.vy = 0;
      w.ball.vz = 0;
      w.ball.trail = [];
      w.carrier = null;
      w.controlled = w.players[4];
      w.events = ['GOAL! AZURE FC 3-2  (89\')'];
      worldApi.setPhase('fulltime', 'FULL TIME', 'Azure FC wins 3 - 2');
      return true;
    }

    return false;
  }

  global.StrikerShots = { parseQuery: parseQuery, stageShot: stageShot };
})(typeof window !== 'undefined' ? window : globalThis);
