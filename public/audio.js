// Procedural sound: storm ambience, radio blips, alarm and arrival chime. No audio files needed.
window.SFX = (function () {
  let ctx = null, master = null, wind = null, rainG = null, rumble = null, on = false, level = 0;
  function noise(type) {
    const len = ctx.sampleRate * 3, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; if (type === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w; }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; return src;
  }
  function init() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    // wind: brown noise through a slowly swept band-pass
    const w = noise('brown'); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 400; bp.Q.value = .8;
    wind = ctx.createGain(); w.connect(bp); bp.connect(wind); wind.connect(master); w.start();
    const lfo = ctx.createOscillator(); lfo.frequency.value = .09; const lg = ctx.createGain(); lg.gain.value = 260; lfo.connect(lg); lg.connect(bp.frequency); lfo.start();
    // rain: white noise high-passed
    const r = noise('white'); const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3000;
    rainG = ctx.createGain(); r.connect(hp); hp.connect(rainG); rainG.connect(master); r.start();
    // sea rumble
    const s = noise('brown'); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 120;
    rumble = ctx.createGain(); s.connect(lp); lp.connect(rumble); rumble.connect(master); s.start();
    setLevel(level);
  }
  function setLevel(l) {
    level = l; if (!ctx) return;
    const I = { 0: .45, 1: .3, 2: 1, 3: .25, 4: .65, 5: .75, 6: .12 }[l] ?? .4;
    const t = ctx.currentTime + 1.5;
    wind.gain.linearRampToValueAtTime(.5 * I, t); rainG.gain.linearRampToValueAtTime(.05 * I, t); rumble.gain.linearRampToValueAtTime(.9 * (.4 + I), t);
  }
  function tone(freq, dur, type = 'sine', vol = .15, when = 0) {
    if (!ctx || !on) return;
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = freq;
    const t = ctx.currentTime + when; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + dur + .05);
  }
  return {
    get on() { return on; },
    toggle() { init(); on = !on; if (ctx.state === 'suspended') ctx.resume(); master.gain.linearRampToValueAtTime(on ? .5 : 0, ctx.currentTime + .6); return on; },
    level: setLevel,
    blip() { tone(1240, .07, 'square', .05); tone(1660, .07, 'square', .05, .09); },
    alarm() { for (let i = 0; i < 3; i++) { tone(880, .18, 'sawtooth', .06, i * .42); tone(660, .18, 'sawtooth', .06, i * .42 + .2); } },
    chime() { [523, 659, 784, 1046].forEach((f, i) => tone(f, .6, 'triangle', .09, i * .14)); },
    transmit() { for (let i = 0; i < 6; i++) tone(900 + Math.random() * 600, .05, 'square', .03, i * .06); },
  };
})();
