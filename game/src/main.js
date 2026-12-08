// Striker Cup entry point: the animation loop, the title / pause / restart
// controls, sound triggers, canvas scaling, and staged screenshot mode.
(function (global) {
  'use strict';

  var CFG = global.StrikerConfig;

  function fitCanvas(canvas) {
    var scale = Math.min(window.innerWidth / CFG.viewW, window.innerHeight / CFG.viewH);
    canvas.style.width = Math.floor(CFG.viewW * scale) + 'px';
    canvas.style.height = Math.floor(CFG.viewH * scale) + 'px';
  }

  function start() {
    var canvas = document.getElementById('game');
    canvas.width = CFG.viewW;
    canvas.height = CFG.viewH;
    fitCanvas(canvas);
    window.addEventListener('resize', function () {
      fitCanvas(canvas);
    });

    var ctx = canvas.getContext('2d');
    var input = global.StrikerInput.makeInput(canvas);
    var audio = global.StrikerAudio.makeAudio();
    var worldApi = global.StrikerWorld.makeWorld(20261208);
    var w = worldApi.state;

    // First gesture unlocks sound (browsers block audio before interaction).
    function unlock() {
      audio.unlock();
    }
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);

    // Staged screenshot mode: ?shot=kickoff|play|goal|end poses one frozen
    // moment of the match and the loop renders it without advancing play.
    var query = global.StrikerShots.parseQuery();
    var staged = false;
    if (query.shot) {
      staged = global.StrikerShots.stageShot(worldApi, query.shot, parseInt(query.seed || '7', 10));
      if (staged) {
        if (w.phase !== 'goal') w.phaseT = 0.3;
      }
    }

    var lastPhase = w.phase;
    var wasCarried = !!w.carrier;
    var lastTime = performance.now();

    function playPhaseSound(phase) {
      if (phase === 'kickoff') audio.whistle(false);
      if (phase === 'goal') audio.cheer();
      if (phase === 'fulltime') audio.whistle(true);
    }

    function frame(nowMs) {
      var dt = Math.min((nowMs - lastTime) / 1000, 1 / 30);
      lastTime = nowMs;
      var now = nowMs / 1000;

      if (!staged) {
        // Title screen: click or Enter kicks off.
        if (w.phase === 'title') {
          if (input.wasPressed('enter') || input.takeClick()) {
            audio.click();
            worldApi.resetMatch();
            playPhaseSound('kickoff');
          }
        } else if (w.phase === 'fulltime') {
          if (input.wasPressed('r') || input.takeClick()) {
            audio.click();
            worldApi.resetMatch();
            playPhaseSound('kickoff');
          }
        } else {
          if (input.wasPressed('p')) w.paused = !w.paused;
          if (input.wasPressed('m')) {
            w.muted = audio.toggleMute();
          }
        }

        var beforeCarried = !!w.carrier;
        worldApi.update(dt, input);
        // A kick is the moment the ball leaves a carrier's feet at speed.
        if (beforeCarried && !w.carrier) {
          var sp = Math.sqrt(w.ball.vx * w.ball.vx + w.ball.vy * w.ball.vy);
          if (sp > 300) audio.kick();
        }
        if (w.phase !== lastPhase) {
          playPhaseSound(w.phase);
          lastPhase = w.phase;
        }
        wasCarried = !!w.carrier;
      } else {
        // Frozen scene: keep the crowd mid-cheer and the banner popped.
        now = 1.35;
      }

      global.StrikerRender.render(ctx, w, now);
      requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})(typeof window !== 'undefined' ? window : globalThis);
