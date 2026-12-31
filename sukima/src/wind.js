// Wind near the ground: one long uneven signal, weak most of the time, strong now and then. It crosses the picture, so every plant has it at its own
// moment. Each stem is a damped spring, each head a second one that lags and nods. What stands low in its slot is in shelter.
function Wind(g, joints, o = {}) {
  const n = joints.length, W = 2048, D = new Float32Array(W * 4 * 4), st = new Float32Array(n * 8), T = o.loop || 600, HZ = 40, N = Math.round(T * HZ), SPEED = 70, dir = V3.norm([-.93, 0, .36]), RW = rng(o.seed || 23);
  // smooth noise that closes after T, spread 1; per: seconds between its turns
  const noise = per => { const m = Math.max(2, Math.round(T / per)), s = Array.from({ length: m }, () => [RW() * 2 - 1, RW() * .7]), a = new Float32Array(N); for (let i = 0; i < N; i++) { const x = i / N * m, k = Math.floor(x), f = x - k, u = f * f * f * (f * (f * 6 - 15) + 10); a[i] = s[k][0] * f * (1 - u) + s[(k + 1) % m][0] * (f - 1) * u + (s[k][1] - .35) * (1 - u) * .8 + (s[(k + 1) % m][1] - .35) * u * .8; } let v = 0, e = 0; for (const x of a) e += x / N; for (const x of a) v += (x - e) ** 2 / N; v = Math.sqrt(v) || 1; return a.map(x => (x - e) / v); };
  const mix = l => { const a = new Float32Array(N); let q = 0; for (const [p, w] of l) { const s = noise(p); q += w * w; for (let i = 0; i < N; i++) a[i] += s[i] * w; } q = Math.sqrt(q); return a.map(x => x / q); };
  // strength: the exponent of a noise, so weak breaths are many and strong gusts few; it swells slowly and dies away slower
  const slow = mix([[19, .75], [9, .9], [4.3, .75], [2.1, .45]]), E = new Float32Array(N); let e = 0; for (let i = 0; i < 2 * N; i++) { const k = i % N, x = .19 * Math.exp(1.12 * slow[k]); e += (x - e) * (1 - Math.exp(-1 / HZ / (x > e ? .55 : 1.5))); E[k] = 1.7 * Math.tanh(e / 1.7); }
  const F1 = mix([[1.7, 1], [.85, .75], [.42, .5]]), F2 = mix([[2.6, 1], [1.2, .7], [.55, .45]]), DR = mix([[23, 1], [11, .5]]), TU = mix([[3.1, 1], [1.3, .6]]);
  const at = (a, t) => { const x = ((t * HZ) % N + N) % N, k = Math.floor(x), f = x - k; return a[k] * (1 - f) + a[(k + 1) % N] * f; };
  // strength at a place and time, and how far it is turned from the main direction
  const gust = (x, z, t) => { const l = t - (x * dir[0] + z * dir[2]) / SPEED, s = at(E, l), q = .6 * at(F1, l + z / 26) + .5 * at(F2, l + (x * .4 - z) / 17); return [Math.max(0, s * (1 + .42 * q) + .012 * q), .42 * at(DR, l) + .16 * at(TU, l + z / 30)]; };
  const br = [[.40, .30, 1.9], [.57, .26, 1.4], [.33, .34, 2.3]].map(a => ({ w: 2 * Math.PI * a[0], z: a[1], amp: a[2], x: 0, y: 0, vx: 0, vy: 0 }));
  const om = w => 2 * Math.PI * Math.max(1, Math.round(w * T / (2 * Math.PI))) / T, S = { t: 0, on: 1, tex: null, br, gust, speed: 0, E, HZ };
  // begin in quiet air a moment before a gust, so the first look is a photograph and the second is not
  if (!o.loop) { for (let i = 60 * HZ; i < N - 9 * HZ; i++) if (E[i] < .13 && E[i + 2 * HZ] > .3 && Math.max(...E.subarray(i, i + 5 * HZ)) > .75) { S.t = i / HZ; break; } } else S.t = o.t0 || 0;
  const tex = S.tex = g.createTexture(); g.bindTexture(g.TEXTURE_2D, tex); g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA32F, W, 4); for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, g.NEAREST);
  joints.forEach(j => { j.w = 2 * Math.PI * j.f; j.nw = 2 * Math.PI * j.nf; const out = Math.abs(j.piv[0]) > GRATE.HX || j.piv[2] > GRATE.HZ; j.sh = Math.max(out ? .5 : 0, .12 + .88 * Math.pow(sstep(-2, 8.5, j.piv[1]), 1.15)); j.fx = j.fz = 0; });
  const pack = row => { for (let i = 0; i < n; i++) { const j = joints[i], a = (row * W + i) * 4, b = a + W * 4, s = j.stem * 8, m = i * 8; D[a] = st[s]; D[a + 1] = st[s + 1]; D[a + 2] = st[m + 4]; D[a + 3] = st[m + 5]; D[b] = j.piv[0]; D[b + 1] = j.piv[1]; D[b + 2] = j.piv[2]; D[b + 3] = j.g || 0; } };
  const sub = h => {
    S.t += h; let sp = 0;
    for (let i = 1; i < n; i++) {
      const j = joints[i], m = i * 8, [e0, r] = gust(j.piv[0], j.piv[2], S.t), e = e0 * j.sh * S.on, c = Math.cos(r), s = Math.sin(r); j.g = e;
      // a stem does not take the push at once: the longer it is the later it leans and the later it comes back
      const k = 1 - Math.exp(-h * j.f * 2.4); j.fx += (e * (dir[0] * c - dir[2] * s) - j.fx) * k; j.fz += (e * (dir[2] * c + dir[0] * s) - j.fz) * k; let ax = 0, az = 0;
      if (j.stem === i) { ax = j.w * j.w * (j.amp * j.fx - st[m]) - 2 * j.z * j.w * st[m + 2]; az = j.w * j.w * (j.amp * j.fz - st[m + 1]) - 2 * j.z * j.w * st[m + 3]; if (j.push) { ax += j.push[0]; az += j.push[1]; } /* the film: what it stands on is moving */ st[m + 2] += ax * h; st[m + 3] += az * h; st[m] += st[m + 2] * h; st[m + 1] += st[m + 3] * h; j.ax = ax; j.az = az; sp = Math.max(sp, Math.abs(st[m + 2]) + Math.abs(st[m + 3])); } else { const p = joints[j.stem]; ax = p.ax || 0; az = p.az || 0; }
      if (j.nod) { const q = .040 * j.pw, nx = j.nw * j.nw * (j.nod * j.fx - st[m + 4]) - 2 * j.nz * j.nw * st[m + 6] - q * ax, nz = j.nw * j.nw * (j.nod * j.fz - st[m + 5]) - 2 * j.nz * j.nw * st[m + 7] - q * az; st[m + 6] += nx * h; st[m + 7] += nz * h; st[m + 4] += st[m + 6] * h; st[m + 5] += st[m + 7] * h; }
    }
    br.forEach((b, k) => { const [e, r] = gust(40 - 25 * k, -30, S.t), f = e * S.on, ax = b.w * b.w * (-b.amp * f * Math.cos(r) - b.x) - 2 * b.z * b.w * b.vx, ay = b.w * b.w * (b.amp * .5 * f * Math.cos(r * 2) - b.y) - 2 * b.z * b.w * b.vy; b.vx += ax * h; b.vy += ay * h; b.x += b.vx * h; b.y += b.vy * h; b.g = f; sp = Math.max(sp, Math.abs(b.vx) + Math.abs(b.vy)); }); S.speed = sp;
  };
  S.step = dt => { D.copyWithin(W * 4 * 2, 0, W * 4 * 2); S.f0 = S.f1 || [0, 0]; const m = Math.max(1, Math.round(dt * 120)); for (let i = 0; i < m; i++) sub(dt / m); pack(0); S.f1 = [(om(8.3) * S.t) % (2 * Math.PI), (om(13.1) * S.t) % (2 * Math.PI)]; S.up(); };
  S.state = i => [st[joints[i].stem * 8], st[joints[i].stem * 8 + 1], st[i * 8 + 4], joints[i].g || 0];
  S.up = () => { g.bindTexture(g.TEXTURE_2D, tex); g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, W, 4, g.RGBA, g.FLOAT, D); };
  S.hold = () => { D.copyWithin(W * 4 * 2, 0, W * 4 * 2); S.f0 = S.f1; S.speed = 0; S.up(); };
  if (!o.still) for (let i = 0; i < 240; i++) sub(1 / 120); // the air was moving before one looked
  S.t -= o.still ? 0 : 2; S.f0 = S.f1 = [0, 0]; pack(0); pack(2); S.up(); return S;
}
