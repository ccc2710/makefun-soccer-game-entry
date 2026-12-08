// Striker Cup renderer: stands and crowd, the striped pitch, goals, players,
// the ball (with height shadow and trail), the scoreboard and clock, and the
// title, goal and full-time overlays. Everything is drawn on one canvas.
(function (global) {
  'use strict';

  var CFG = global.StrikerConfig;

  // Crowd dots are fixed once, from a seeded random, so every render and
  // every screenshot shows the same crowd in the same seats.
  var crowdDots = null;
  function buildCrowd() {
    if (crowdDots) return crowdDots;
    var rand = global.StrikerWorld.mulberry32(20261207);
    var dots = [];
    var p = CFG.pitch;
    function strip(y0, y1, skipX0, skipX1) {
      for (var y = y0 + 8; y < y1 - 4; y += 11) {
        for (var x = 8; x < CFG.viewW - 8; x += 11) {
          if (x > skipX0 && x < skipX1 && y < 84) continue; // keep the scoreboard clear
          dots.push({
            x: x + (rand() - 0.5) * 5,
            y: y + (rand() - 0.5) * 4,
            r: 2.6 + rand() * 1.8,
            color: CFG.crowdPalette[(rand() * CFG.crowdPalette.length) | 0],
            phase: rand() * Math.PI * 2,
          });
        }
      }
    }
    strip(6, p.y - 6, 430, 850);
    strip(p.y + p.h + 6, CFG.viewH - 6, -1, -1);
    crowdDots = dots;
    return dots;
  }

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawStands(ctx, w, cheering, now) {
    var p = CFG.pitch;
    ctx.fillStyle = '#14301c';
    ctx.fillRect(0, 0, CFG.viewW, CFG.viewH);
    // Side advertising boards.
    ctx.fillStyle = '#0f2a18';
    ctx.fillRect(0, p.y, 52, p.h);
    ctx.fillRect(CFG.viewW - 52, p.y, 52, p.h);
    ctx.save();
    ctx.translate(26, p.y + p.h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = '#7dd3a8';
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('S T R I K E R   C U P', 0, 5);
    ctx.restore();
    ctx.save();
    ctx.translate(CFG.viewW - 26, p.y + p.h / 2);
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#7dd3a8';
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('5 - A - S I D E   S O C C E R', 0, 5);
    ctx.restore();

    // Crowd dots; on a goal they jump in their seats.
    var dots = buildCrowd();
    for (var i = 0; i < dots.length; i++) {
      var d = dots[i];
      var jump = 0;
      if (cheering) jump = -Math.abs(Math.sin(now * 9 + d.phase)) * 7;
      else jump = Math.sin(now * 1.4 + d.phase) * 0.8;
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.arc(d.x, d.y + jump, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPitch(ctx) {
    var p = CFG.pitch;
    // Mowing stripes.
    for (var i = 0; i < 10; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#35a05a' : '#2f9452';
      ctx.fillRect(p.x + (i * p.w) / 10, p.y, p.w / 10 + 1, p.h);
    }
    // Line markings.
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 3;
    ctx.strokeRect(p.x, p.y, p.w, p.h);
    ctx.beginPath();
    ctx.moveTo(p.x + p.w / 2, p.y);
    ctx.lineTo(p.x + p.w / 2, p.y + p.h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(p.x + p.w / 2, p.y + p.h / 2, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.arc(p.x + p.w / 2, p.y + p.h / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, goal areas, spots and corner arcs, both ends.
    var boxes = [
      { x: p.x, dir: 1 },
      { x: p.x + p.w, dir: -1 },
    ];
    for (var b = 0; b < 2; b++) {
      var dir = boxes[b].dir;
      var bx = boxes[b].x;
      ctx.strokeRect(
        dir === 1 ? bx : bx - 150, p.y + p.h / 2 - 132, 150, 264
      );
      ctx.strokeRect(
        dir === 1 ? bx : bx - 68, p.y + p.h / 2 - 82, 68, 164
      );
      ctx.beginPath();
      ctx.arc(bx + dir * 108, p.y + p.h / 2, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    var corners = [
      [p.x, p.y, 0],
      [p.x + p.w, p.y, Math.PI / 2],
      [p.x + p.w, p.y + p.h, Math.PI],
      [p.x, p.y + p.h, -Math.PI / 2],
    ];
    for (var c = 0; c < 4; c++) {
      ctx.beginPath();
      ctx.arc(corners[c][0], corners[c][1], 14, corners[c][2], corners[c][2] + Math.PI / 2);
      ctx.stroke();
    }
  }

  function drawGoals(ctx) {
    var p = CFG.pitch;
    var mouthTop = p.y + (p.h - CFG.goalMouth) / 2;
    var mouthBottom = mouthTop + CFG.goalMouth;
    var goals = [
      { x0: p.x - CFG.goalDepth, x1: p.x },
      { x0: p.x + p.w, x1: p.x + p.w + CFG.goalDepth },
    ];
    for (var g = 0; g < 2; g++) {
      var x0 = goals[g].x0;
      var x1 = goals[g].x1;
      // Net.
      ctx.fillStyle = 'rgba(226,232,240,0.28)';
      ctx.fillRect(Math.min(x0, x1), mouthTop, CFG.goalDepth, CFG.goalMouth);
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1;
      for (var ny = mouthTop + 10; ny < mouthBottom; ny += 10) {
        ctx.beginPath();
        ctx.moveTo(Math.min(x0, x1), ny);
        ctx.lineTo(Math.max(x0, x1), ny);
        ctx.stroke();
      }
      for (var nx = Math.min(x0, x1) + 8; nx < Math.max(x0, x1); nx += 8) {
        ctx.beginPath();
        ctx.moveTo(nx, mouthTop);
        ctx.lineTo(nx, mouthBottom);
        ctx.stroke();
      }
      // Posts and crossbar.
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(x1 - 3, mouthTop - 3, 6, 6);
      ctx.fillRect(x1 - 3, mouthBottom - 3, 6, 6);
      ctx.fillRect(x1 - 3, mouthTop - 3, 6, CFG.goalMouth + 6);
    }
  }

  function drawPlayers(ctx, w) {
    var players = w.players;
    for (var i = 0; i < players.length; i++) {
      var p = players[i];
      var team = CFG.teams[p.team];
      // Shadow.
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + CFG.playerRadius - 2, CFG.playerRadius, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Controlled player ring.
      if (w.controlled === p) {
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, CFG.playerRadius + 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - CFG.playerRadius - 16);
        ctx.lineTo(p.x - 6, p.y - CFG.playerRadius - 26);
        ctx.lineTo(p.x + 6, p.y - CFG.playerRadius - 26);
        ctx.closePath();
        ctx.fill();
      }
      // Body.
      ctx.fillStyle = team.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, CFG.playerRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = team.dark;
      ctx.lineWidth = 2;
      ctx.stroke();
      // Facing tick.
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + p.faceX * (CFG.playerRadius + 4), p.y + p.faceY * (CFG.playerRadius + 4));
      ctx.stroke();
      // Number.
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(p.num), p.x, p.y + 0.5);
    }
    ctx.textBaseline = 'alphabetic';
  }

  function drawBall(ctx, w) {
    var b = w.ball;
    // Trail: the pass that travels.
    for (var i = 0; i < b.trail.length; i++) {
      var t = b.trail[i];
      var a = (i / b.trail.length) * 0.28;
      ctx.fillStyle = 'rgba(255,255,255,' + a.toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(t.x, t.y, CFG.ballRadius * (0.4 + 0.6 * (i / b.trail.length)), 0, Math.PI * 2);
      ctx.fill();
    }
    // Ground shadow shrinks as the shot rises.
    var shScale = 1 - Math.min(b.z / 260, 0.55);
    ctx.fillStyle = 'rgba(0,0,0,' + (0.32 * shScale).toFixed(2) + ')';
    ctx.beginPath();
    ctx.ellipse(b.x, b.y + 5, CFG.ballRadius * shScale + 3, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Ball itself, lifted by its height.
    var by = b.y - b.z;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(b.x, by, CFG.ballRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(b.x - 2, by - 1, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawConfetti(ctx, w) {
    for (var i = 0; i < w.confetti.length; i++) {
      var c = w.confetti[i];
      ctx.fillStyle = c.color;
      ctx.fillRect(c.x - c.size / 2, c.y - c.size / 2, c.size, c.size * 0.7);
    }
  }

  function formatClock(seconds) {
    var s = Math.max(0, Math.ceil(seconds));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return (m < 10 ? '0' + m : '' + m) + ':' + (r < 10 ? '0' + r : '' + r);
  }

  function drawScoreboard(ctx, w) {
    var cx = CFG.viewW / 2;
    var panelW = 460;
    var panelH = 58;
    var x = cx - panelW / 2;
    var y = 10;
    ctx.fillStyle = 'rgba(2,20,12,0.88)';
    rr(ctx, x, y, panelW, panelH, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Team names and score.
    ctx.font = 'bold 22px Arial, sans-serif';
    ctx.fillStyle = '#93c5fd';
    ctx.fillText('AZURE', x + 92, y + 22);
    ctx.fillStyle = '#fca5a5';
    ctx.fillText('CRIMSON', x + panelW - 92, y + 22);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px Arial, sans-serif';
    ctx.fillText(w.score[0] + '  -  ' + w.score[1], cx, y + 24);
    // Clock.
    ctx.font = 'bold 17px Arial, sans-serif';
    ctx.fillStyle = w.clock <= 10 && w.phase === 'play' ? '#f87171' : '#fde68a';
    ctx.fillText(formatClock(w.clock), cx, y + 48);
    ctx.font = '12px Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillText('AZU', x + 92, y + 46);
    ctx.fillText('CRI', x + panelW - 92, y + 46);
    ctx.textBaseline = 'alphabetic';
    // Latest event line, on a dark pill in the bottom stands so it never
    // collides with the pitch markings.
    if (w.events.length > 0) {
      ctx.font = '14px Arial, sans-serif';
      var label = w.events[0];
      var tw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(2,20,12,0.85)';
      rr(ctx, cx - tw / 2 - 12, CFG.viewH - 34, tw + 24, 24, 12);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillText(label, cx, CFG.viewH - 17);
    }
  }

  function drawBanner(ctx, w) {
    if (!w.banner) return;
    var cx = CFG.viewW / 2;
    var cy = CFG.viewH / 2 - 30;
    var pop = Math.min(w.phaseT / 0.25, 1);
    var size = (w.phase === 'goal' ? 84 : 64) * (0.7 + 0.3 * pop);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 ' + Math.round(size) + 'px Arial, sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = w.phase === 'goal' ? '#fbbf24' : '#ffffff';
    ctx.fillText(w.banner, cx, cy);
    ctx.restore();
    if (w.bannerSub) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = 'bold 22px Arial, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = 8;
      ctx.fillText(w.bannerSub, cx, cy + size * 0.75);
      ctx.restore();
    }
  }

  function drawTitle(ctx, w, now) {
    ctx.fillStyle = 'rgba(2,24,14,0.72)';
    ctx.fillRect(0, 0, CFG.viewW, CFG.viewH);
    var cx = CFG.viewW / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fbbf24';
    ctx.font = '900 92px Arial, sans-serif';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 24;
    ctx.fillText('STRIKER CUP', cx, 250);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px Arial, sans-serif';
    ctx.fillText('5-a-side arcade soccer  •  Azure FC vs Crimson FC', cx, 306);
    ctx.font = '19px Arial, sans-serif';
    ctx.fillStyle = '#d1fae5';
    var lines = [
      'Move:  WASD or Arrow Keys      Shoot:  SPACE  (or click the pitch)',
      'Pass:  X        Pause:  P        Mute:  M',
      'First to lead when the 2:00 clock runs out takes the cup.',
    ];
    for (var i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], cx, 368 + i * 32);
    }
    if (Math.floor(now * 1.6) % 2 === 0) {
      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 26px Arial, sans-serif';
      ctx.fillText('—  CLICK OR PRESS ENTER TO KICK OFF  —', cx, 512);
    }
    ctx.font = '15px Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillText('An original game built for the make.fun best soccer game bounty.', cx, 668);
  }

  function drawFullTime(ctx, w) {
    ctx.fillStyle = 'rgba(2,24,14,0.66)';
    ctx.fillRect(0, 0, CFG.viewW, CFG.viewH);
    var cx = CFG.viewW / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 72px Arial, sans-serif';
    ctx.fillText('FULL TIME', cx, 300);
    ctx.font = 'bold 34px Arial, sans-serif';
    ctx.fillStyle = '#fde68a';
    ctx.fillText(w.bannerSub || '', cx, 372);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px Arial, sans-serif';
    ctx.fillText('AZURE  ' + w.score[0] + '  -  ' + w.score[1] + '  CRIMSON', cx, 448);
    ctx.font = '20px Arial, sans-serif';
    ctx.fillStyle = '#d1fae5';
    ctx.fillText('Press R or click to play again', cx, 516);
  }

  function render(ctx, w, now) {
    var cheering = w.time < w.cheerUntil;
    drawStands(ctx, w, cheering, now);
    drawPitch(ctx);
    drawGoals(ctx);
    drawPlayers(ctx, w);
    drawBall(ctx, w);
    drawConfetti(ctx, w);
    drawScoreboard(ctx, w);
    if (w.phase !== 'fulltime') drawBanner(ctx, w);
    if (w.phase === 'title') drawTitle(ctx, w, now);
    if (w.phase === 'fulltime') drawFullTime(ctx, w);
    if (w.paused && w.phase === 'play') {
      ctx.fillStyle = 'rgba(2,24,14,0.55)';
      ctx.fillRect(0, 0, CFG.viewW, CFG.viewH);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 64px Arial, sans-serif';
      ctx.fillText('PAUSED', CFG.viewW / 2, CFG.viewH / 2);
    }
  }

  global.StrikerRender = { render: render, formatClock: formatClock };
})(typeof window !== 'undefined' ? window : globalThis);
