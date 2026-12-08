// Striker Cup match world: teams, ball physics, dribbling, tackling,
// shooting, passing, simple AI, goals, the match clock and celebrations.
// No drawing happens here; render.js reads this state.
(function (global) {
  'use strict';

  var CFG = global.StrikerConfig;

  // Deterministic random so staged screenshots never change between runs.
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function dist(ax, ay, bx, by) {
    var dx = ax - bx;
    var dy = ay - by;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function makeWorld(seed) {
    var rand = mulberry32(seed || 1);
    var pitch = CFG.pitch;
    var mouthTop = pitch.y + (pitch.h - CFG.goalMouth) / 2;
    var mouthBottom = mouthTop + CFG.goalMouth;

    var world = {
      rand: rand,
      time: 0,
      clock: CFG.matchSeconds,
      score: [0, 0],
      phase: 'title', // title | kickoff | play | goal | fulltime
      phaseT: 0,
      paused: false,
      players: [],
      ball: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, trail: [] },
      carrier: null,      // player currently dribbling, or null for a loose ball
      carrierSince: 0,    // when the current carrier gained the ball
      _prevCarrier: null,
      clearUntil: 0,      // after a keeper clearance the ball cannot be blocked
      lastTouch: null,    // player who last shot or passed (brief block immunity)
      lastTouchT: -10,
      kickoffTeam: 0,     // team that takes the next kick-off
      controlled: null,   // human player currently steered by the user
      tackleTimer: 0,
      cheerUntil: 0,      // crowd cheers while time < cheerUntil
      confetti: [],
      banner: '',         // big centre text (KICK OFF / GOAL! / FULL TIME)
      bannerSub: '',
      events: [],         // recent match events, newest first
      goalScorer: -1,
      muted: false,
    };

    function addPlayer(teamIdx, slot) {
      var team = CFG.teams[teamIdx];
      var f = CFG.formation[slot];
      var fx = team.attackDir === 1 ? f.x : 1 - f.x;
      var p = {
        team: teamIdx,
        idx: slot,
        num: slot + 1,
        x: pitch.x + fx * pitch.w,
        y: pitch.y + f.y * pitch.h,
        vx: 0,
        vy: 0,
        faceX: team.attackDir,
        faceY: 0,
        homeX: pitch.x + fx * pitch.w,
        homeY: pitch.y + f.y * pitch.h,
        isKeeper: slot === 0,
        speed: slot === 0 ? CFG.keeperSpeed : CFG.playerSpeed,
      };
      world.players.push(p);
      return p;
    }

    function buildTeams() {
      world.players = [];
      for (var t = 0; t < 2; t++) {
        for (var s = 0; s < 5; s++) addPlayer(t, s);
      }
    }

    function resetPositions(kickoffTeam) {
      buildTeams();
      var b = world.ball;
      b.x = pitch.x + pitch.w / 2;
      b.y = pitch.y + pitch.h / 2;
      b.z = 0;
      b.vx = 0;
      b.vy = 0;
      b.vz = 0;
      b.trail = [];
      world.carrier = null;
      world.tackleTimer = 0;
      // The kick-off team's forward takes the ball at the centre spot.
      var fw = world.players[kickoffTeam * 5 + 4];
      fw.x = b.x - CFG.teams[kickoffTeam].attackDir * 26;
      fw.y = b.y;
      world.carrier = fw;
      world.controlled = kickoffTeam === 0 ? world.players[4] : null;
      world.kickoffTeam = kickoffTeam;
      // Brief tackle immunity so the kick-off team gets a first touch.
      world.tackleTimer = 1.2;
    }

    function resetMatch() {
      world.score = [0, 0];
      world.clock = CFG.matchSeconds;
      world.events = [];
      world.confetti = [];
      world.cheerUntil = 0;
      resetPositions(0);
      setPhase('kickoff', 'KICK OFF', 'Azure FC to start');
    }

    function setPhase(phase, banner, sub) {
      world.phase = phase;
      world.phaseT = 0;
      world.banner = banner || '';
      world.bannerSub = sub || '';
    }

    function logEvent(text) {
      world.events.unshift(text);
      if (world.events.length > 4) world.events.pop();
    }

    function goalMouth(teamIdx) {
      // The goal a team attacks: team 0 attacks right, team 1 attacks left.
      return {
        x: CFG.teams[teamIdx].attackDir === 1 ? pitch.x + pitch.w : pitch.x,
        y: pitch.y + pitch.h / 2,
      };
    }

    // Where a keeper should stand: on the line from the ball to the middle
    // of the goal they defend, at their line (26px off the goal line).
    // teamIdx 0 defends the left goal, 1 defends the right goal.
    function keeperSpot(teamIdx, bx, by) {
      var cy = pitch.y + pitch.h / 2;
      var goalX = teamIdx === 0 ? pitch.x : pitch.x + pitch.w;
      var lineX = teamIdx === 0 ? pitch.x + 26 : pitch.x + pitch.w - 26;
      var dx = goalX - bx;
      if (Math.abs(dx) < 1) return clamp(by, mouthTop + 12, mouthBottom - 12);
      var t = (lineX - bx) / dx;
      var y = by + (cy - by) * t;
      return clamp(y, mouthTop + 12, mouthBottom - 12);
    }

    function shootBall(player, tx, ty, power, lift) {
      var b = world.ball;
      var dx = tx - b.x;
      var dy = ty - b.y;
      var d = Math.sqrt(dx * dx + dy * dy) || 1;
      b.vx = (dx / d) * power;
      b.vy = (dy / d) * power;
      b.vz = lift || 0;
      world.carrier = null;
      world.lastTouch = player;
      world.lastTouchT = world.time;
      world.tackleTimer = 0.35;
      return true;
    }

    function bestPassTarget(carrier) {
      var best = null;
      var bestScore = -1;
      for (var i = 0; i < world.players.length; i++) {
        var p = world.players[i];
        if (p.team !== carrier.team || p === carrier) continue;
        var dx = p.x - carrier.x;
        var dy = p.y - carrier.y;
        var d = Math.sqrt(dx * dx + dy * dy) || 1;
        // Prefer teammates ahead of the carrier, in the facing direction.
        var align = (dx * carrier.faceX + dy * carrier.faceY) / d;
        var score = align * 2 + (d < 420 ? 0.6 : 0) + (p.idx >= 3 ? 0.3 : 0);
        if (score > bestScore) {
          bestScore = score;
          best = p;
        }
      }
      return best;
    }

    function passBall(carrier) {
      var target = bestPassTarget(carrier);
      if (!target) return false;
      // Lead the receiver slightly so the pass travels to meet them.
      shootBall(carrier, target.x + target.vx * 0.25, target.y + target.vy * 0.25, CFG.passPower, 0);
      return true;
    }

    function spawnConfetti(x, y, dir) {
      for (var i = 0; i < 90; i++) {
        var a = rand() * Math.PI * 2;
        var sp = 60 + rand() * 260;
        world.confetti.push({
          x: x,
          y: y,
          vx: Math.cos(a) * sp * (dir || 1),
          vy: Math.sin(a) * sp - 120,
          color: CFG.crowdPalette[(rand() * CFG.crowdPalette.length) | 0],
          life: 1.2 + rand() * 0.9,
          size: 3 + rand() * 4,
        });
      }
    }

    function onGoal(scoringTeam) {
      // A goal only counts while the match is live. Without this guard the
      // ball sitting in the net would score again on every frame.
      if (world.phase !== 'play') return;
      world.score[scoringTeam]++;
      world.goalScorer = scoringTeam;
      var name = CFG.teams[scoringTeam].name;
      var mins = Math.max(1, Math.round((CFG.matchSeconds - world.clock) / 60));
      logEvent('GOAL! ' + name + ' ' + world.score[0] + '-' + world.score[1] + "  (" + mins + "')");
      var g = goalMouth(scoringTeam);
      spawnConfetti(g.x, g.y, -CFG.teams[scoringTeam].attackDir);
      world.cheerUntil = world.time + 3.2;
      setPhase('goal', 'GOAL!', name + ' scores  •  ' + world.score[0] + ' - ' + world.score[1]);
      world.kickoffTeam = 1 - scoringTeam;
    }

    function ballSpeed() {
      var b = world.ball;
      return Math.sqrt(b.vx * b.vx + b.vy * b.vy);
    }

    function blockCheck() {
      // A fast ball is blocked by any player it runs into — above all the
      // goalkeeper, who would otherwise watch every shot fly past. The
      // shooter gets a short immunity so the ball leaves their feet cleanly,
      // and a keeper's clearance cannot be blocked at all until it is away.
      var b = world.ball;
      if (world.carrier) return;
      if (world.time < world.clearUntil) return;
      var speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
      if (speed < 200 || b.z > 30) return;
      for (var i = 0; i < world.players.length; i++) {
        var p = world.players[i];
        if (p === world.lastTouch && world.time - world.lastTouchT < 0.25) continue;
        var dx = b.x - p.x;
        var dy = b.y - p.y;
        var d = Math.sqrt(dx * dx + dy * dy);
        // A diving keeper covers more ground than an outfield player.
        var reach = CFG.playerRadius + CFG.ballRadius + 3 + (p.isKeeper ? 10 : 0);
        if (d < reach && d > 0.01) {
          var nx = dx / d;
          var ny = dy / d;
          var dot = b.vx * nx + b.vy * ny;
          b.vx = (b.vx - 2 * dot * nx) * 0.45 + (Math.random() - 0.5) * 90;
          b.vy = (b.vy - 2 * dot * ny) * 0.45 + (Math.random() - 0.5) * 90;
          b.vz = 40;
          world.tackleTimer = 0.2;
          return;
        }
      }
    }

    function updateBall(dt) {
      var b = world.ball;
      var p = CFG.pitch;

      if (world.carrier) {
        var c = world.carrier;
        // The ball rides ahead of the carrier but never crosses the line
        // while carried: a dribble cannot score by walking into the net.
        b.x = clamp(c.x + c.faceX * CFG.dribbleGap, p.x + CFG.ballRadius, p.x + p.w - CFG.ballRadius);
        b.y = clamp(c.y + c.faceY * CFG.dribbleGap, p.y + CFG.ballRadius, p.y + p.h - CFG.ballRadius);
        b.z = 0;
        b.vx = 0;
        b.vy = 0;
        b.vz = 0;
        b.trail.push({ x: b.x, y: b.y });
      } else {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        var fr = Math.pow(CFG.ballFriction, dt);
        b.vx *= fr;
        b.vy *= fr;
        if (Math.abs(b.vx) < CFG.ballStop) b.vx = 0;
        if (Math.abs(b.vy) < CFG.ballStop) b.vy = 0;
        // Height: a shot rises, gravity brings it back down.
        if (b.z > 0 || b.vz !== 0) {
          b.z += b.vz * dt;
          b.vz -= 1400 * dt;
          if (b.z <= 0) {
            b.z = 0;
            b.vz = 0;
          }
        }
        b.trail.push({ x: b.x, y: b.y });

        // Walls: bounce everywhere except through the goal mouths.
        var inMouth = b.y > mouthTop && b.y < mouthBottom;
        if (b.y < p.y + CFG.ballRadius) {
          b.y = p.y + CFG.ballRadius;
          b.vy = Math.abs(b.vy) * 0.55;
        }
        if (b.y > p.y + p.h - CFG.ballRadius) {
          b.y = p.y + p.h - CFG.ballRadius;
          b.vy = -Math.abs(b.vy) * 0.55;
        }
        if (b.x < p.x + CFG.ballRadius) {
          if (inMouth && world.phase === 'play') {
            onGoal(1); // team 1 attacks the left goal
            b.x = p.x - CFG.goalDepth + 6;
            b.vx = 0;
            b.vy = 0;
          } else if (inMouth) {
            // Ball resting in the net outside live play: hold it there.
            b.x = Math.max(b.x, p.x - CFG.goalDepth + 6);
            b.vx = 0;
            b.vy = 0;
          } else {
            b.x = p.x + CFG.ballRadius;
            b.vx = Math.abs(b.vx) * 0.55;
          }
        }
        if (b.x > p.x + p.w - CFG.ballRadius) {
          if (inMouth && world.phase === 'play') {
            onGoal(0); // team 0 attacks the right goal
            b.x = p.x + p.w + CFG.goalDepth - 6;
            b.vx = 0;
            b.vy = 0;
          } else if (inMouth) {
            b.x = Math.min(b.x, p.x + p.w + CFG.goalDepth - 6);
            b.vx = 0;
            b.vy = 0;
          } else {
            b.x = p.x + p.w - CFG.ballRadius;
            b.vx = -Math.abs(b.vx) * 0.55;
          }
        }
      }
      if (b.trail.length > 14) b.trail.shift();
    }

    function stealCheck() {
      if (!world.carrier || world.tackleTimer > 0) return;
      var c = world.carrier;
      for (var i = 0; i < world.players.length; i++) {
        var p = world.players[i];
        if (p.team === c.team) continue;
        if (dist(p.x, p.y, world.ball.x, world.ball.y) < CFG.playerRadius + CFG.ballRadius + 4) {
          world.carrier = p;
          world.tackleTimer = CFG.tackleCooldown;
          if (p.team === 0) world.controlled = p;
          return;
        }
      }
    }

    function looseBallPickup() {
      if (world.carrier) return;
      var b = world.ball;
      if (b.z > 4) return; // a rising shot cannot be trapped
      if (Math.abs(b.vx) > 240 || Math.abs(b.vy) > 240) return;
      var best = null;
      var bestD = 26;
      for (var i = 0; i < world.players.length; i++) {
        var p = world.players[i];
        var d = dist(p.x, p.y, b.x, b.y);
        if (d < bestD) {
          bestD = d;
          best = p;
        }
      }
      if (best) {
        world.carrier = best;
        if (best.team === 0) world.controlled = best;
      }
    }

    function movePlayer(p, tx, ty, dt, speedMul) {
      var dx = tx - p.x;
      var dy = ty - p.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      var sp = p.speed * (speedMul || 1);
      if (d > 4) {
        p.vx = (dx / d) * sp;
        p.vy = (dy / d) * sp;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.faceX = dx / d;
        p.faceY = dy / d;
      } else {
        p.vx = 0;
        p.vy = 0;
      }
      p.x = clamp(p.x, CFG.pitch.x + 8, CFG.pitch.x + CFG.pitch.w - 8);
      p.y = clamp(p.y, CFG.pitch.y + 8, CFG.pitch.y + CFG.pitch.h - 8);
    }

    function aiThink(dt) {
      var b = world.ball;
      var bx = b.x;
      var by = b.y;
      for (var i = 0; i < world.players.length; i++) {
        var p = world.players[i];
        if (p.team === 0) continue; // human team handled by input + support runs
        if (p === world.carrier) {
          // Dribble up the pitch, shoot when close enough to beat the
          // keeper — but only after holding the ball a beat, so a steal
          // right on the line cannot turn into an instant point-blank goal.
          var g = goalMouth(1);
          var gd = dist(p.x, p.y, g.x, g.y);
          if (gd < 220 && world.time - world.carrierSince > 0.35) {
            shootBall(p, g.x, g.y + (rand() - 0.5) * 140, CFG.shootPower, 170);
          } else {
            movePlayer(p, g.x, by * 0.3 + g.y * 0.7, dt, 0.78);
          }
          continue;
        }
        if (p.isKeeper) {
          // Cut the angle: stand on the line from the ball to the middle of
          // the goal, so a shot down the middle runs into the keeper and
          // only a finish into the far corner beats them. Once a shot is in
          // flight the keeper dives at the ball's line instead. Team 1
          // defends the right-hand goal.
          var shot = !world.carrier && ballSpeed() > 300;
          var gy = shot ? clamp(by, mouthTop + 12, mouthBottom - 12) : keeperSpot(1, bx, by);
          movePlayer(p, CFG.pitch.x + CFG.pitch.w - 26, gy, dt, shot ? 1.25 : 1);
          continue;
        }
        // Nearest outfielder presses the ball; the rest hold a shifted shape.
        var isChaser = true;
        for (var j = 0; j < world.players.length; j++) {
          var q = world.players[j];
          if (q.team !== 1 || q.isKeeper || q === p) continue;
          if (dist(q.x, q.y, bx, by) < dist(p.x, p.y, bx, by)) {
            isChaser = false;
            break;
          }
        }
        if (isChaser) {
          movePlayer(p, bx, by, dt, 0.97);
        } else {
          var shift = (bx - (CFG.pitch.x + CFG.pitch.w / 2)) * 0.25;
          movePlayer(p, p.homeX + shift, p.homeY + (by - p.homeY) * 0.12, dt, 0.8);
        }
      }
      // Human goalkeeper tracks the ball too. Team 0 defends the left goal.
      var hk = world.players[0];
      if (hk !== world.carrier) {
        var hShot = !world.carrier && ballSpeed() > 300;
        var hGy = hShot ? clamp(by, mouthTop + 12, mouthBottom - 12) : keeperSpot(0, bx, by);
        movePlayer(hk, CFG.pitch.x + 26, hGy, dt, hShot ? 1.25 : 1);
      }
    }

    function supportRuns(dt) {
      // Human outfielders drift to useful spots; the user steers one of them.
      var b = world.ball;
      for (var i = 0; i < world.players.length; i++) {
        var p = world.players[i];
        if (p.team !== 0 || p.isKeeper || p === world.controlled || p === world.carrier) continue;
        var shift = (b.x - (CFG.pitch.x + CFG.pitch.w / 2)) * 0.3;
        movePlayer(p, p.homeX + shift, p.homeY + (b.y - p.homeY) * 0.15, dt, 0.75);
      }
    }

    function nearestHumanToBall() {
      var best = null;
      var bestD = Infinity;
      for (var i = 0; i < world.players.length; i++) {
        var p = world.players[i];
        if (p.team !== 0 || p.isKeeper) continue;
        var d = dist(p.x, p.y, world.ball.x, world.ball.y);
        if (d < bestD) {
          bestD = d;
          best = p;
        }
      }
      return best;
    }

    function humanShoot(target) {
      var c = world.carrier;
      if (!c || c.team !== 0) return;
      var g = goalMouth(0);
      var tx;
      var ty;
      if (target) {
        tx = target.x;
        ty = target.y;
      } else {
        // Aim at the far post from where the keeper stands: a shot straight
        // at the keeper gets blocked, a corner finish beats them.
        var keeper = world.players[5];
        tx = g.x;
        ty = keeper.y > g.y ? mouthTop + 14 : mouthBottom - 14;
      }
      var d = dist(c.x, c.y, tx, ty);
      var lift = d > 320 ? 200 : 120;
      shootBall(c, tx, ty, CFG.shootPower, lift);
    }

    function update(dt, input) {
      world.time += dt;
      if (world.tackleTimer > 0) world.tackleTimer -= dt;

      // Confetti always falls, even between phases.
      for (var i = world.confetti.length - 1; i >= 0; i--) {
        var cf = world.confetti[i];
        cf.life -= dt;
        cf.x += cf.vx * dt;
        cf.y += cf.vy * dt;
        cf.vy += 320 * dt;
        if (cf.life <= 0) world.confetti.splice(i, 1);
      }

      if (world.paused) return;
      world.phaseT += dt;

      if (world.phase === 'title' || world.phase === 'fulltime') return;

      if (world.phase === 'kickoff') {
        updateBall(dt);
        if (world.phaseT >= CFG.kickoffPause) {
          setPhase('play', '', '');
        }
        return;
      }

      if (world.phase === 'goal') {
        updateBall(dt);
        if (world.phaseT >= CFG.goalPause) {
          if (world.clock <= 0) {
            setPhase('fulltime', 'FULL TIME', finalLine());
          } else {
            resetPositions(world.kickoffTeam);
            setPhase('kickoff', 'KICK OFF', CFG.teams[world.kickoffTeam].name + ' to restart');
          }
        }
        return;
      }

      // Phase 'play': the match clock runs, players move, the ball lives.
      world.clock -= dt;
      if (world.clock <= 0) {
        world.clock = 0;
        if (!world.carrier) {
          setPhase('fulltime', 'FULL TIME', finalLine());
          return;
        }
        // Let a shot already in flight finish before the whistle.
        if (world.ball.z <= 0 && Math.abs(world.ball.vx) < 40 && Math.abs(world.ball.vy) < 40) {
          setPhase('fulltime', 'FULL TIME', finalLine());
          return;
        }
      }

      // Remember when the current carrier gained the ball (the AI must hold
      // it a beat before shooting). This runs before aiThink so a fresh
      // steal cannot shoot on the very next frame.
      if (world.carrier !== world._prevCarrier) {
        world.carrierSince = world.time;
        world._prevCarrier = world.carrier;
      }

      // Human control.
      if (world.controlled && world.controlled.team === 0) {
        var mv = input.move();
        var cp = world.controlled;
        var carrying = world.carrier === cp;
        var sp = carrying ? 0.88 : 1;
        if (mv.x !== 0 || mv.y !== 0) {
          cp.vx = mv.x * cp.speed * sp;
          cp.vy = mv.y * cp.speed * sp;
          cp.x += cp.vx * dt;
          cp.y += cp.vy * dt;
          cp.faceX = mv.x;
          cp.faceY = mv.y;
          cp.x = clamp(cp.x, CFG.pitch.x + 8, CFG.pitch.x + CFG.pitch.w - 8);
          cp.y = clamp(cp.y, CFG.pitch.y + 8, CFG.pitch.y + CFG.pitch.h - 8);
        } else {
          cp.vx = 0;
          cp.vy = 0;
        }
        if (input.wasPressed('space')) humanShoot(null);
        if (input.wasPressed('x') && carrying) passBall(cp);
        var click = input.takeClick();
        if (click && carrying) humanShoot(click);
      }

      aiThink(dt);
      supportRuns(dt);


      // A keeper who ends up with the ball clears it upfield at once instead
      // of standing on the line waiting to be tackled.
      if (world.carrier && world.carrier.isKeeper) {
        var keeper = world.carrier;
        var dir = CFG.teams[keeper.team].attackDir;
        shootBall(
          keeper,
          keeper.x + dir * 520,
          CFG.pitch.y + CFG.pitch.h / 2 + (world.rand() - 0.5) * 240,
          620,
          90
        );
        world.clearUntil = world.time + 0.3;
      }

      // Switch the highlighted human to whoever is closest to the ball.
      if (!world.carrier || world.carrier.team !== 0) {
        var near = nearestHumanToBall();
        if (near) world.controlled = near;
      }

      updateBall(dt);
      blockCheck();
      stealCheck();
      looseBallPickup();
    }

    function finalLine() {
      var s = world.score;
      if (s[0] > s[1]) return 'Azure FC wins ' + s[0] + ' - ' + s[1];
      if (s[1] > s[0]) return 'Crimson FC wins ' + s[1] + ' - ' + s[0];
      return 'All square at ' + s[0] + ' - ' + s[1];
    }

    buildTeams();
    resetPositions(0);
    world.phase = 'title';

    return {
      state: world,
      resetMatch: resetMatch,
      setPhase: setPhase,
      logEvent: logEvent,
      goalMouth: goalMouth,
      mouthTop: mouthTop,
      mouthBottom: mouthBottom,
      update: update,
      finalLine: finalLine,
    };
  }

  global.StrikerWorld = { makeWorld: makeWorld, mulberry32: mulberry32 };
})(typeof window !== 'undefined' ? window : globalThis);
