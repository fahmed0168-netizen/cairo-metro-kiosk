// Procedural sound for the kiosk. Everything is synthesised at runtime, so the
// game stays offline and carries no audio files. Effects only: hall tone, queue,
// printer, tearing, coins, paper, announcement chime.
(function () {
  var ctx = null, master = null, ambGain = null, ambOn = false, started = false;
  var noiseBuf = null;

  function makeNoise(seconds, brown) {
    var len = Math.floor(ctx.sampleRate * seconds);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    var last = 0;
    for (var i = 0; i < len; i++) {
      var w = Math.random() * 2 - 1;
      if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
      else d[i] = w;
    }
    return buf;
  }

  function init() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.9;
      master.connect(ctx.destination);
      noiseBuf = makeNoise(2.0, false);
      if (ctx.state === "suspended") ctx.resume();
    } catch (e) { ctx = null; }
    return ctx;
  }

  function noise(dur, opts) {
    if (!init()) return;
    opts = opts || {};
    var src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    var f = ctx.createBiquadFilter();
    f.type = opts.type || "bandpass";
    f.frequency.value = opts.freq || 1200;
    f.Q.value = opts.q == null ? 1.0 : opts.q;
    var g = ctx.createGain();
    var t = ctx.currentTime;
    var peak = opts.gain == null ? 0.16 : opts.gain;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + (opts.attack || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (opts.sweep) f.frequency.linearRampToValueAtTime(opts.sweep, t + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t); src.stop(t + dur + 0.05);
  }

  function tone(freq, dur, opts) {
    if (!init()) return;
    opts = opts || {};
    var o = ctx.createOscillator();
    o.type = opts.type || "sine";
    o.frequency.value = freq;
    var g = ctx.createGain();
    var t = ctx.currentTime + (opts.delay || 0);
    var peak = opts.gain == null ? 0.12 : opts.gain;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + (opts.attack || 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (opts.slideTo) o.frequency.exponentialRampToValueAtTime(opts.slideTo, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  // hall tone: brown noise, heavily low-passed, breathing slowly. Not music,
  // just the sound of a big tiled room with people in it.
  function ambience(on) {
    if (!init()) return;
    if (on && !ambOn) {
      ambOn = true;
      var brown = makeNoise(3.0, true);
      var src = ctx.createBufferSource();
      src.buffer = brown; src.loop = true;
      var lp = ctx.createBiquadFilter();
      lp.type = "lowpass"; lp.frequency.value = 380; lp.Q.value = 0.4;
      ambGain = ctx.createGain();
      ambGain.gain.value = 0.0;
      src.connect(lp); lp.connect(ambGain); ambGain.connect(master);
      src.start();
      ambGain.gain.linearRampToValueAtTime(0.075, ctx.currentTime + 2.5);
      // slow swell so it does not sit perfectly flat
      var lfo = ctx.createOscillator();
      var lfoGain = ctx.createGain();
      lfo.frequency.value = 0.06; lfoGain.gain.value = 0.02;
      lfo.connect(lfoGain); lfoGain.connect(ambGain.gain);
      lfo.start();
      var self = this;
      (function murmur() {
        if (!ambOn) return;
        setTimeout(function () {
          if (!ambOn) return;
          noise(0.55 + Math.random() * 0.5, {
            type: "bandpass", freq: 380 + Math.random() * 500, q: 1.4, gain: 0.022, attack: 0.25
          });
          murmur();
        }, 1800 + Math.random() * 3200);
      })();
    } else if (!on && ambOn) {
      ambOn = false;
      if (ambGain) {
        ambGain.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 1.2);
      }
    }
  }

  var SFX = {
    init: function () { init(); },
    ambience: ambience,
    resume: function () { if (ctx && ctx.state === "suspended") ctx.resume(); },

    // footsteps on a hard floor
    step: function (soft) {
      noise(0.09, { type: "bandpass", freq: 220 + Math.random() * 60, q: 1.6,
        gain: soft ? 0.035 : 0.06, attack: 0.004, sweep: 120 });
    },

    // the thermal printer pulling paper: motor hum plus a feed tick
    print: function () {
      if (!init()) return;
      var t = ctx.currentTime;
      var o = ctx.createOscillator();
      o.type = "sawtooth"; o.frequency.value = 118;
      var lp = ctx.createBiquadFilter();
      lp.type = "lowpass"; lp.frequency.value = 900;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.055, t + 0.05);
      g.gain.setValueAtTime(0.055, t + 0.55);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
      o.connect(lp); lp.connect(g); g.connect(master);
      o.start(t); o.stop(t + 0.9);
      for (var i = 0; i < 14; i++) {
        (function (k) {
          setTimeout(function () {
            noise(0.045, { type: "highpass", freq: 2400, gain: 0.035, attack: 0.002 });
          }, 40 + k * 55);
        })(i);
      }
    },

    // tearing the ticket off the roll
    tear: function () {
      noise(0.28, { type: "bandpass", freq: 2600, q: 0.8, gain: 0.13, attack: 0.01, sweep: 1500 });
      noise(0.12, { type: "highpass", freq: 3800, gain: 0.07, attack: 0.004 });
    },

    // paper being handed over / counted
    paper: function () {
      noise(0.22, { type: "highpass", freq: 2200, gain: 0.075, attack: 0.02, sweep: 4200 });
    },

    // coins into the tray
    coin: function () {
      tone(1980, 0.12, { type: "triangle", gain: 0.075 });
      tone(2640, 0.16, { type: "triangle", gain: 0.055, delay: 0.055 });
      tone(1320, 0.09, { type: "sine", gain: 0.04, delay: 0.11 });
    },

    // the cash drawer sliding out and stopping
    drawer: function () {
      noise(0.18, { type: "bandpass", freq: 700, gain: 0.06, attack: 0.01, sweep: 340 });
      tone(96, 0.14, { type: "sine", gain: 0.05, delay: 0.09, slideTo: 70 });
    },

    // unhappy passenger
    complain: function () {
      tone(210, 0.30, { type: "sawtooth", gain: 0.045, slideTo: 150 });
      tone(160, 0.34, { type: "square", gain: 0.028, delay: 0.05, slideTo: 120 });
    },

    // the two-note announcement bell over the platform
    chime: function () {
      var notes = [659.25, 523.25];
      for (var i = 0; i < notes.length; i++) {
        tone(notes[i], 1.5, { type: "sine", gain: 0.075, delay: i * 0.42 });
        tone(notes[i] * 2, 1.0, { type: "sine", gain: 0.02, delay: i * 0.42 });
      }
    },

    // a good sale: chime plus coin
    sale: function () {
      SFX.coin();
      setTimeout(function () { tone(1046, 0.5, { type: "sine", gain: 0.05 }); }, 90);
    }
  };

  window.SFX = SFX;

  function unlock() {
    if (started) return;
    started = true;
    if (init()) {
      SFX.resume();
      ambience(true);
      SFX.chime();
    }
  }
  ["pointerdown", "touchstart", "keydown", "click"].forEach(function (ev) {
    window.addEventListener(ev, unlock, { once: false, passive: true });
  });
  document.addEventListener("visibilitychange", function () {
    if (!ctx) return;
    if (document.hidden) { if (ctx.state === "running") ctx.suspend(); }
    else if (ctx.state === "suspended") ctx.resume();
  });
})();
