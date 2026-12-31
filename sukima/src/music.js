// A slow piece for the page: the tune of the film at less than half its pace, an electric piano and a soft pad, no drums. Made here by Web Audio, nothing is loaded.
// Eight bars, 34 seconds, that go round without end. They are worked out once, at the first tap; what still rings at the end is laid over the beginning, so there is no seam, and playing costs next to nothing.
// phone: its small speaker gives nothing low, so the keys get more overtones there, the bass less, and all of it is twice as loud
const Tune = async (rate, phone) => {
  const S16 = 60 / 56 / 4, BAR = 16 * S16, LOOP = Math.round(8 * BAR * rate), TAIL = 7, c = new OfflineAudioContext(2, LOOP + TAIL * rate, rate), r = rng(5), hz = m => 440 * Math.pow(2, (m - 69) / 12);
  // root, pad, what the left hand adds, and the tune: sixteenth, note, ... The last two notes lead back into the first
  const SCORE = [[38, [57, 61, 66], [8, 61], [0, 76, 3, 73, 6, 71, 10, 69, 12, 71, 14, 73]], [40, [56, 59, 64], [8, 59], [0, 71, 3, 68, 6, 64, 12, 66, 14, 68]], [37, [56, 59, 64], [6, 59], [8, 68, 12, 71]], [42, [57, 61, 64], [8, 61], [0, 76, 3, 78, 6, 76, 8, 73, 12, 71]],
    [35, [57, 62, 66], [6, 62], [0, 74, 6, 73, 10, 69]], [40, [56, 59, 64], [8, 59], [4, 71, 10, 68]], [45, [57, 61, 64, 71], [6, 64], [0, 73]], [45, [57, 61, 64], [], [12, 71, 14, 73]]];
  const G = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; }, LP = (f, to) => { const b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = f; b.Q.value = .3; b.connect(to); return b; }, out = G(phone ? 1 : .47, c.destination);
  const len = Math.floor(2.6 * rate), ir = c.createBuffer(2, len, rate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let y = 0; for (let i = 0; i < len; i++) { const t = i / rate; y += ((r() * 2 - 1) - y) * (.10 + .32 * Math.exp(-t * 3)); d[i] = y * Math.exp(-t * 2.3) * Math.min(1, t / .015); } }
  const room = c.createConvolver(); room.buffer = ir; room.connect(G(.9, out)); const bus = (dry, wet) => { const i = c.createGain(); i.connect(G(dry, out)); i.connect(G(wet, room)); return i; }, keys = LP(phone ? 6500 : 2700, bus(.80, .42)), soft = LP(phone ? 1100 : 520, bus(.62, .40));
  const osc = (type, f, t, end, det = 0) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.start(t); o.stop(end); return o; };
  // one bar set ringing: a sine whose phase is pushed by itself (body) and by a high tine that dies at once
  const key = (t, m, v, d, pan) => { const f = hz(m), hi = Math.max(.12, Math.min(1, 1.25 - f / 1100)), end = t + d + 1.9, a = c.createGain(); let to = keys; if (c.createStereoPanner) { to = c.createStereoPanner(); to.pan.value = pan; to.connect(keys); } a.connect(to);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v, t + .008); a.gain.setTargetAtTime(v * .16, t + .008, 1.0); a.gain.setTargetAtTime(0, t + d, .32);
    const mod = (ratio, i0, i1, tau, p) => { const o = osc('sine', f * ratio, t, i1 ? end : t + .5), g = c.createGain(); g.gain.setValueAtTime(i0 * f * ratio, t); g.gain.setTargetAtTime(i1 * f * ratio, t, tau); o.connect(g); g.connect(p); };
    for (const det of [-2, 2]) { const o = osc('sine', f, t, end, det); mod(1, (.35 + 1.6 * v) * hi * (phone ? 1.7 : 1), phone ? .55 : .14, .32, o.frequency); if (phone && f < 900) mod(3, .30 * hi, .10, .5, o.frequency); if (f * 14 < rate * .45) mod(14, .22 * v * hi, 0, .06, o.frequency); o.connect(G(.5, a)); } };
  const pad = (t, m, v) => { const a = c.createGain(), end = t + BAR + 4.5; a.connect(soft); a.gain.setValueAtTime(0, t); a.gain.setTargetAtTime(v, t, 1.1); a.gain.setTargetAtTime(0, t + BAR, .9); for (const det of [-5, 4]) osc('triangle', hz(m), t, end, det).connect(a); };
  SCORE.forEach(([root, tones, left, says], i) => { const t = i * BAR + .02, late = () => .02 + (r() - .5) * .03; pad(t, root + (root < 38 ? 12 : 0), .11); tones.forEach(m => pad(t, m, .05)); key(t, root + 12, .22, 3.2, -.25); for (let k = 0; k < left.length; k += 2) key(t + left[k] * S16 + late(), left[k + 1], .14, 2.4, -.1);
    for (let k = 0; k < says.length; k += 2) { const e = t + says[k] * S16 + late(), v = (k ? .26 : .33) * (.92 + .16 * r()); key(e, says[k + 1], v, 1.9, .12); if (!k && !(i & 1)) key(e + .012, says[k + 1] - 12, v * .5, 1.9, .05); } });
  const long = await c.startRendering(), b = c.createBuffer(2, LOOP, rate); for (let k = 0; k < 2; k++) { const s = long.getChannelData(k), d = b.getChannelData(k); d.set(s.subarray(0, LOOP)); for (let i = LOOP; i < s.length; i++) d[i - LOOP] += s[i]; } return b;
};

(() => {
  const b = document.getElementById('snd'); if (!window.F) return; F.tune = Tune; // for listening and measuring without a tap
  if (!b || new URLSearchParams(location.search).has('still')) return; b.hidden = false;
  let ctx = null, master, on = false, sleep = 0;
  const fade = (to, s) => { const g = master.gain, n = ctx.currentTime; g.cancelScheduledValues(n); g.setValueAtTime(g.value, n); g.linearRampToValueAtTime(to, n + s); };
  const play = s => { clearTimeout(sleep); ctx.resume(); fade(1, s); }, rest = s => { fade(0, s); clearTimeout(sleep); sleep = setTimeout(() => ctx.suspend(), s * 1000 + 80); };
  // the context is made and woken inside the tap: a phone allows it nowhere else
  b.addEventListener('click', () => {
    on = !on; b.setAttribute('aria-pressed', on); if (navigator.audioSession) navigator.audioSession.type = on ? 'playback' : 'auto'; /* a phone with its ring switch off keeps quiet otherwise, and the note was tapped */ if (ctx) return on ? play(1) : rest(1);
    ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination); ctx.resume();
    Tune(24000, F.phone).catch(() => Tune(ctx.sampleRate, F.phone)).then( // there is nothing above 10 kHz in it: half the rate, half the wait
      buf => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(master); s.start(); if (on && !document.hidden) play(1); else ctx.suspend(); });
  });
  document.addEventListener('visibilitychange', () => { if (on) document.hidden ? rest(.25) : play(1.6); });
  addEventListener('pointerup', () => { if (on && ctx.state !== 'running' && !document.hidden) play(1.6); }); // a phone call took the sound away: the next touch brings it back, only if it was on
})();
