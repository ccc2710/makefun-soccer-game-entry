// Keyboard and mouse input for Striker Cup. The game is played with both:
// WASD / arrows steer the highlighted player, SPACE shoots, X passes,
// and a mouse click shoots the ball towards the clicked spot.
(function (global) {
  'use strict';

  function makeInput(canvas) {
    var keys = {};
    var pressed = {};   // keys pressed since the last consume
    var mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };

    function keyName(e) {
      var k = e.key;
      if (k === ' ') return 'space';
      return (k || '').toLowerCase();
    }

    function onKeyDown(e) {
      var k = keyName(e);
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].indexOf(e.key) !== -1) {
        e.preventDefault();
      }
      if (!keys[k]) pressed[k] = true;
      keys[k] = true;
    }

    function onKeyUp(e) {
      keys[e.key === ' ' ? 'space' : (e.key || '').toLowerCase()] = false;
    }

    function canvasPoint(clientX, clientY) {
      var r = canvas.getBoundingClientRect();
      var cfg = global.StrikerConfig;
      return {
        x: (clientX - r.left) * (cfg.viewW / r.width),
        y: (clientY - r.top) * (cfg.viewH / r.height),
      };
    }

    function onMouseMove(e) {
      var p = canvasPoint(e.clientX, e.clientY);
      mouse.x = p.x;
      mouse.y = p.y;
    }

    function onMouseDown(e) {
      var p = canvasPoint(e.clientX, e.clientY);
      mouse.x = p.x;
      mouse.y = p.y;
      mouse.clicked = true;
      mouse.clickX = p.x;
      mouse.clickY = p.y;
    }

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('mousedown', onMouseDown);

    return {
      // Movement vector from WASD or arrow keys, normalised.
      move: function () {
        var x = 0;
        var y = 0;
        if (keys['a'] || keys['arrowleft']) x -= 1;
        if (keys['d'] || keys['arrowright']) x += 1;
        if (keys['w'] || keys['arrowup']) y -= 1;
        if (keys['s'] || keys['arrowdown']) y += 1;
        if (x !== 0 && y !== 0) {
          var inv = 1 / Math.sqrt(2);
          x *= inv;
          y *= inv;
        }
        return { x: x, y: y };
      },

      // True once per physical press; the game loop consumes it.
      wasPressed: function (name) {
        if (pressed[name]) {
          pressed[name] = false;
          return true;
        }
        return false;
      },

      isDown: function (name) {
        return !!keys[name];
      },

      // True once per click; gives the clicked point in game coordinates.
      takeClick: function () {
        if (!mouse.clicked) return null;
        mouse.clicked = false;
        return { x: mouse.clickX, y: mouse.clickY };
      },

      mouse: mouse,
    };
  }

  global.StrikerInput = { makeInput: makeInput };
})(typeof window !== 'undefined' ? window : globalThis);
