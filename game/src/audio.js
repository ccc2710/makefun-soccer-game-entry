// Striker Cup sound: every effect is synthesised with WebAudio, so the game
// ships no audio files and makes no network request.
(function (global) {
  'use strict';

  function makeAudio() {
    var actx = null;
    var muted = false;

    function ensure() {
      if (!actx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        actx = new AC();
      }
      if (actx.state === 'suspended') actx.resume();
      return actx;
    }

    function tone(freq, dur, type, vol, slideTo) {
      if (muted) return;
      var ac = ensure();
      if (!ac) return;
      var o = ac.createOscillator();
      var g = ac.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, ac.currentTime);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
      g.gain.setValueAtTime(vol || 0.2, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
      o.connect(g);
      g.connect(ac.destination);
      o.start();
      o.stop(ac.currentTime + dur + 0.02);
    }

    function noise(dur, vol, filterFreq) {
      if (muted) return;
      var ac = ensure();
      if (!ac) return;
      var len = Math.floor(ac.sampleRate * dur);
      var buf = ac.createBuffer(1, len, ac.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      var src = ac.createBufferSource();
      src.buffer = buf;
      var f = ac.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = filterFreq || 1200;
      f.Q.value = 0.6;
      var g = ac.createGain();
      g.gain.setValueAtTime(vol || 0.2, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
      src.connect(f);
      f.connect(g);
      g.connect(ac.destination);
      src.start();
    }

    return {
      unlock: function () {
        ensure();
      },
      toggleMute: function () {
        muted = !muted;
        return muted;
      },
      kick: function () {
        tone(160, 0.12, 'sine', 0.35, 55);
        noise(0.06, 0.12, 900);
      },
      whistle: function (long) {
        var d = long ? 0.55 : 0.28;
        tone(2350, d, 'square', 0.08);
        tone(2480, d, 'square', 0.05);
      },
      cheer: function () {
        noise(1.6, 0.28, 1100);
        tone(660, 0.5, 'triangle', 0.06, 880);
      },
      click: function () {
        tone(880, 0.07, 'triangle', 0.12);
      },
    };
  }

  global.StrikerAudio = { makeAudio: makeAudio };
})(typeof window !== 'undefined' ? window : globalThis);
