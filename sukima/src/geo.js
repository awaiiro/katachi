// Plants as meshes. Units are cm, y is up, the grate's top is y = 0. One vertex: pos3 nrm3 uv2 (mat, seed, sway, flutter) (joint, nod)
const V3 = { add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len: a => Math.hypot(a[0], a[1], a[2]), norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] };
const rng = s => { s = (s * 2654435761) >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const sstep = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const M = { petal: 0, floret: 1, stem: 2, clover: 3, bind: 4, sorrel: 5, grass: 6, dry: 7, daisyLeaf: 8, anther: 9, bindLeaf: 10, twig: 11, bract: 12, weed: 13 };
const STRIDE = 14;

function Geo(seed) {
  const vb = [], ib = [], R = rng(seed), G = { R, sway: 0, j: 0, nod: 0, seed: 0, joints: [], marks: [], sheets: [] }; G.mark = name => G.marks.push({ name, at: ib.length, j: G.joints.length }); // marks and sheets: what was built when, for the film of the layers
  const rr = (a, b) => a + (b - a) * R(), gauss = () => (R() + R() + R() + R() - 2) * 1.0;
  // a joint: the spring of a stem (amp: cm the tip gives way in a full gust) and of the head at its end (nod: radians)
  G.joint = o => { G.joints.push({ stem: G.joints.length, piv: [0, 0, 0], pw: 1, amp: 0, f: 2, z: .09, nod: 0, nf: 3, nz: .12, ...o }); G.j = G.joints.length - 1; G.nod = 0; return G.joints[G.j]; }; G.joint({}); G.j = 0;
  G.rr = rr; G.gauss = gauss; G.count = () => ib.length / 3; G.data = () => ({ v: new Float32Array(vb), i: new Uint32Array(ib) });

  // a sheet of nu x nv points; f(u, v) -> [x, y, z]; normals from neighbouring points; o.wrap closes it across v
  G.sheet = (nu, nv, f, o) => {
    const P = [], base = vb.length / STRIDE, at = (i, j) => P[Math.max(0, Math.min(nu, i)) * (nv + 1) + (o.wrap ? (j + nv) % nv : Math.max(0, Math.min(nv, j)))];
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) P.push(f(i / nu, j / nv));
    const sw = o.sway ?? G.sway, sd = o.seed ?? G.seed;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      let n = V3.cross(V3.sub(at(i + 1, j), at(i - 1, j)), V3.sub(at(i, j + 1), at(i, j - 1)));
      if (V3.len(n) < 1e-9) { const k = i < nu / 2 ? i + 1 : i - 1; n = V3.cross(V3.sub(at(k + 1, j), at(k - 1, j)), V3.sub(at(k, j + 1), at(k, j - 1))); }
      n = V3.norm(n); const p = P[i * (nv + 1) + j], u = i / nu, v = j / nv;
      vb.push(p[0], p[1], p[2], n[0], n[1], n[2], u, v, o.mat, sd, typeof sw === 'function' ? sw(u, v) : sw, o.flut ? o.flut(u, v) : 0, G.j, G.nod);
    }
    G.sheets.push({ at: ib.length, base, nu, nv, mat: o.mat, wrap: !!o.wrap });
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = base + i * (nv + 1) + j, b = a + nv + 1; ib.push(a, b, a + 1, a + 1, b, b + 1); }
  };

  // local frame: Y is the axis a flower looks along
  G.frame = (o, axis, roll = 0) => {
    const Y = V3.norm(axis); let X = Math.abs(Y[1]) > .95 ? [1, 0, 0] : [0, 1, 0]; X = V3.norm(V3.cross(X, Y)); let Z = V3.cross(X, Y);
    const c = Math.cos(roll), s = Math.sin(roll), X2 = V3.add(V3.mul(X, c), V3.mul(Z, s)); Z = V3.cross(X2, Y);
    const f = p => [o[0] + X2[0] * p[0] + Y[0] * p[1] + Z[0] * p[2], o[1] + X2[1] * p[0] + Y[1] * p[1] + Z[1] * p[2], o[2] + X2[2] * p[0] + Y[2] * p[1] + Z[2] * p[2]];
    f.dir = p => V3.sub(f(p), o); f.o = o; return f;
  };

  // tube along points (Catmull-Rom); returns its end
  G.stem = (pts, r0, r1, o = {}) => {
    const n = o.n || 40, m = o.m || 9, k = pts.length - 1, cr = t => { const x = Math.min(k - 1e-6, t * k), i = Math.floor(x), f = x - i, a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(k, i + 2)]; return [0, 1, 2].map(q => .5 * (2 * b[q] + (c[q] - a[q]) * f + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * f * f + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * f * f * f)); };
    const C = [], T = []; for (let i = 0; i <= n; i++) C.push(cr(i / n)); for (let i = 0; i <= n; i++) T.push(V3.norm(V3.sub(C[Math.min(n, i + 1)], C[Math.max(0, i - 1)])));
    let X = V3.norm(V3.cross(T[0], Math.abs(T[0][0]) > .8 ? [0, 0, 1] : [1, 0, 0])); const F = T.map(t => { X = V3.norm(V3.sub(X, V3.mul(t, V3.dot(X, t)))); return [X, V3.cross(t, X)]; });
    const s0 = o.sway0 || 0, s1 = o.sway1 ?? 1, wob = rr(0, 9);
    G.sheet(n, m, (u, v) => { const i = Math.round(u * n), a = -v * 2 * Math.PI, r = (r0 + (r1 - r0) * u) * (1 + (o.bump || .05) * Math.sin(u * 23 + wob) * Math.sin(u * 61 + a)) * (o.swell ? o.swell(u) : 1); return V3.add(C[i], V3.add(V3.mul(F[i][0], Math.cos(a) * r), V3.mul(F[i][1], Math.sin(a) * r))); }, { mat: o.mat ?? M.stem, wrap: true, sway: u => s0 + (s1 - s0) * Math.pow(u, 1.6), seed: o.seed });
    return { p: C[n], d: T[n], sway: s1, at: t => { const i = Math.round(t * n); return { p: C[i], d: T[i], sway: s0 + (s1 - s0) * Math.pow(t, 1.6) }; } };
  };

  const blob = (f, p, r, h, mat, o = {}) => G.sheet(o.nu || 4, o.nv || 7, (u, v) => { const a = -v * 2 * Math.PI, t = u * Math.PI * .55; return f([p[0] + Math.sin(t) * r * Math.cos(a) * (o.lobe ? 1 + o.lobe * Math.cos(5 * a) : 1), p[1] + h * (Math.cos(t) - (o.dent ? o.dent * (1 - u) : 0)), p[2] + Math.sin(t) * r * Math.sin(a) * (o.lobe ? 1 + o.lobe * Math.cos(5 * a) : 1)]); }, { mat, wrap: true, seed: o.seed });

  // daisy: f = head frame; D: diameter; open: 0 closed .. 1 flat .. 1.3 reflexed
  G.daisy = (f, D, open = 1, o = {}) => {
    const n = o.petals || 24, rd = D * .135, L0 = D * .5 - rd * .8;
    for (let k = 0; k < n; k++) {
      if (o.lost && o.lost.includes(k)) continue;
      const layer = k % 2, phi = (k + gauss() * .30) / n * 2 * Math.PI, L = L0 * (1 + gauss() * .10 - layer * .02), W = D * .050 * (1 + gauss() * .20), tw = gauss() * .75, sb = gauss() * .20;
      const lift = (1 - open) * 1.25, a0 = .34 + lift * .75 + gauss() * .16, a1 = -.42 + lift * 1.25 + gauss() * .42, cup = .16 + gauss() * .10, ph = rr(0, 7), notch = rr(.25, 1), torn = o.torn && o.torn.includes(k), old = o.old && o.old.includes(k), seed = torn ? .925 + R() * .07 : old ? .88 + R() * .03 : R() * .85, tipUp = gauss() * .20, curl = old ? rr(1.6, 2.6) : 0, thin = old ? .78 : 1;
      G.sheet(28, 12, (uu, v) => {
        const s = 1 - Math.pow(1 - uu, 1.45), x = v * 2 - 1, wv = W * (.36 + .64 * sstep(0, .55, s)) * Math.sqrt(Math.max(0, 1 - Math.pow(s, 7.5))) * (1 + .05 * Math.sin(s * 9 + ph));
        const nt = Math.pow(s, 14) * .055 * notch * (Math.cos(x * Math.PI * 1.0 + .3 * Math.sin(ph)) * .5 + .5 * Math.cos(x * Math.PI * 2.6 + ph)), ang = a0 * s + (a1 - a0) * s * s * .5, sl = L * (s - nt * .9);
        const cr = curl * Math.max(0, s - .35), cs = cr > 0 ? (1 - Math.cos(cr)) / curl : 0; let rad = rd * .74 + (cr > 0 ? L * (.35 + Math.sin(cr) / curl) : sl) * (1 - ang * ang * .28), h = -.03 * D * .1 - layer * .035 + L * ang * (old ? .6 : 1) - L * cs + tipUp * L * Math.pow(s, 4) * .4, lat = x * wv * (1 - (1 - thin) * s), tt = tw * s;
        h += cup * wv * x * x * 1.5 * (1 - .4 * s) + .014 * D * .2 * Math.cos(x * Math.PI * 3) * sstep(.05, .4, s) * (1 - sstep(.9, 1, s)) + .010 * Math.sin(s * 11 + ph) * D * .2 + lat * Math.sin(tt); lat *= Math.cos(tt);
        const q = phi + sb * s * s, cx = Math.cos(q), sx = Math.sin(q); return f([cx * rad - sx * lat, h, sx * rad + cx * lat]);
      }, { mat: M.petal, seed, flut: u => u * u * .05 });
    }
    // disc: florets on the golden angle; open ones outside, buds inside
    const N = o.florets || 250, H = rd * (.42 + .2 * (1 - open));
    G.sheet(8, 22, (u, v) => { const a = -v * 2 * Math.PI, r = rd * .97 * u; return f([r * Math.cos(a), H * (1 - .8 * u * u) - .05 - (u > .9 ? .1 : 0), r * Math.sin(a)]); }, { mat: M.floret, wrap: true, seed: .02 });
    for (let k = 0; k < N; k++) {
      const u = Math.sqrt((k + .5) / N), a = k * 2.399963 + gauss() * .05, r = rd * u * .985, y = H * (1 - .8 * u * u), out = sstep(.45, .8, u + gauss() * .06), s = rd / Math.sqrt(N) * (1.02 + .2 * out) * (1 + gauss() * .14);
      const nx = [Math.cos(a) * u * .9, 1, Math.sin(a) * u * .9], g = G.frame(f([Math.cos(a) * r, y - .045 * D * .2, Math.sin(a) * r]), f.dir(nx), rr(0, 6)); blob(g, [0, 0, 0], s, s * (1.3 + .8 * out) * (1 + gauss() * .25), M.floret, { nu: 3, nv: out > .5 ? 10 : 6, lobe: out > .5 ? .22 : 0, dent: out > .5 ? .55 : .1, seed: .1 + .85 * out * (0.8 + .2 * R()) });
    }
    // green cup behind
    G.sheet(7, 20, (u, v) => { const a = -v * 2 * Math.PI, r = rd * (.10 + 1.02 * Math.pow(u, .55)) * (1 + .03 * Math.cos(a * 16)); return f([r * Math.cos(a), -rd * .62 * (1 - Math.pow(u, 1.8)) - .01, r * Math.sin(a)]); }, { mat: M.bract, wrap: true });
    return rd * .60;
  };

  G.daisyBud = (f, r) => { G.sheet(9, 16, (u, v) => { const a = -v * 2 * Math.PI, t = u * Math.PI * .62; const q = r * Math.sin(t + .12) * (1 + .03 * Math.cos(a * 11)); return f([q * Math.cos(a), r * .9 * (1 - Math.cos(t)) - r * .1, q * Math.sin(a)]); }, { mat: M.bract, wrap: true }); for (let k = 0; k < 17; k++) { const a = k * 2.399963 + gauss() * .15, w = .30 + .06 * gauss(), end = .90 + .16 * R(), tw = .55 + .2 * gauss(), up = k / 17; G.sheet(10, 6, (u, v) => { const x = v * 2 - 1, t = u * end * 1.571, q = r * (.93 - .05 * up) * Math.cos(t) + r * .05 * x * x * u, b = a + tw * u * u + x * w * (1 + 1.6 * u * u) * Math.sqrt(1 - .75 * u ** 4); return f([q * Math.cos(b), r * (.92 + (.78 + .10 * up) * Math.sin(t)) + (1 - x * x) * r * .05, q * Math.sin(b)]); }, { mat: M.petal, seed: R() * .8 }); } }; // petals still folded over each other, tips tucked in

  // wood sorrel flower: a small funnel of five petals; yaw: how far they fold back
  G.sorrel = (f, size, open = 1, o = {}) => {
    const seed0 = R();
    for (let k = 0; k < 5; k++) {
      const phi = (k + gauss() * .07) / 5 * 2 * Math.PI, L = size * (1 + gauss() * .07), W = size * .37 * (1 + gauss() * .09), e0 = 1.30, e1 = (1 - open) * 1.1 + .10 + gauss() * .22, tw = .16 + gauss() * .22, ph = rr(0, 7), dn = rr(0, .05);
      const cx = [], n = 14; let r = size * .07, h = 0; for (let i = 0; i <= n; i++) { cx.push([r, h]); const s = i / n, e = e1 + (e0 - e1) * Math.pow(1 - s, 2.6); r += Math.cos(e) * L / n; h += Math.sin(e) * L / n; }
      G.sheet(n, 10, (u, v) => {
        const s = u, x = v * 2 - 1, wv = W * (.16 + .84 * Math.pow(Math.sin(Math.min(1, s / .74) * Math.PI / 2), 1.5)) * Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (s - .52) / .48), 2.6)));
        const c = cx[Math.round(u * n)], back = size * Math.pow(s, 12) * (dn * Math.cos(x * 1.5) + .055 * Math.exp(-x * x * 9) + .015 * Math.sin(x * 9 + ph)); let lat = x * wv, hh = c[1] + (x * x) * wv * .20 * (1 - .8 * s) + .022 * size * Math.sin(x * 5 + ph) * s * s + lat * tw + .03 * size * Math.sin(s * 5 + ph) * s; const rr2 = c[0] - back;
        return f([Math.cos(phi) * rr2 - Math.sin(phi) * lat, hh, Math.sin(phi) * rr2 + Math.cos(phi) * lat]);
      }, { mat: M.sorrel, seed: seed0 * .38 + R() * .1 + (o.white ? .5 : 0), flut: u => u * u * .035 });
    }
    for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283, l = size * (k % 2 ? .34 : .46), rd = size * .075, p1 = f([Math.cos(a) * rd * 1.3, l, Math.sin(a) * rd * 1.3]); G.stem([f([Math.cos(a) * rd * .7, 0, Math.sin(a) * rd * .7]), f([Math.cos(a) * rd * .9, l * .6, Math.sin(a) * rd * .9]), p1], .009, .007, { n: 4, m: 4, sway0: G.sway, sway1: G.sway, seed: .8 }); blob(G.frame(p1, f.dir([0, 1, 0])), [0, -.01, 0], .026, .03, M.anther, { nu: 3, nv: 5 }); }
    for (let k = 0; k < 5; k++) { const a = (k + .5) / 5 * 6.283; G.sheet(5, 4, (u, v) => { const x = v * 2 - 1, w = size * .075 * Math.sqrt(Math.sin(Math.PI * (.15 + .85 * u))), r = size * (.05 + .07 * u); return f([Math.cos(a) * r - Math.sin(a) * x * w, size * .34 * u - .02, Math.sin(a) * r + Math.cos(a) * x * w]); }, { mat: M.bract }); }
  };

  // three heart-shaped leaflets on a thin stalk; fold: how far each is creased along its midrib
  G.clover = (f, size, o = {}) => {
    const roll = rr(0, 6.28), droop = o.droop ?? rr(-.1, .5);
    for (let k = 0; k < 3; k++) {
      const phi = roll + (k + gauss() * .06) / 3 * 2 * Math.PI, S = size * (1 + gauss() * .10), fold = .42 + gauss() * .26, pm = 1.02, d = droop + gauss() * .16, tw = gauss() * .16, ph = rr(0, 7);
      G.sheet(8, 26, (u, v) => {
        const x0 = v * 2 - 1, x = .45 * x0 + .55 * Math.sin(x0 * Math.PI / 2), q = x * pm, t = Math.abs(x), rO = S * (.80 + .26 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.02 + .02)), .75)) * Math.pow(Math.max(0, 1 - Math.pow(t, 5)), .42) * (1 - .10 * t) * (t > .999 ? .3 : 1), r = Math.max(.02 * S, rO) * u;
        let X = r * Math.cos(q), Z = r * Math.sin(q), Y = Math.abs(Z) * fold - X * X / S * d * .75 - X * d * .3 + .02 * S * Math.sin(X * 5 / S + ph) * u + .025 * S * Math.sin(Z * 7 / S + ph) * u; Y += Z * tw; X += .03 * S;
        return f([Math.cos(phi) * X - Math.sin(phi) * Z, Y, Math.sin(phi) * X + Math.cos(phi) * Z]);
      }, { mat: M.clover, seed: R(), flut: u => u * .05 });
    }
  };

  // hirugao: a funnel drawn from one sheet, five folds, the rim soft and uneven
  G.bindweed = (f, S, o = {}) => {
    const ph = rr(0, 6), op = o.open ?? 1;
    G.sheet(44, 120, (u, v) => {
      const a = -v * 2 * Math.PI, s = u, five = Math.cos(5 * a), lob = .5 + .5 * five, r0 = o.slim ? S * (.040 + .045 * s + .19 * Math.pow(s, 1.7) + op * .125 * Math.pow(s, 7)) * o.slim : S * (.050 + .060 * s + .13 * Math.pow(s, 2.0) + op * .235 * Math.pow(s, 5.0)), un = Math.sin(a * 2 + ph) * .5 + Math.sin(a * 3 + ph * 2.1) * .5;
      const r = r0 * (1 + .085 * (lob - .5) * Math.pow(s, 4) + .045 * un * Math.pow(s, 4)), y = S * (1.0 * s - .10 * op * Math.pow(s, 9) + .018 * five * Math.pow(s, 4) + .040 * un * Math.pow(s, 5) + .010 * Math.sin(a * 13 + ph) * Math.pow(s, 16) + .010 * Math.sin(a * 8 + 2 * ph) * Math.pow(s, 9));
      return f([r * Math.cos(a), y, r * Math.sin(a)]);
    }, { mat: M.bind, wrap: true, seed: R(), flut: u => Math.pow(u, 4) * .05 });
    for (let k = 0; k < 5; k++) { const a = k / 5 * 6.283 + .4, l = S * .47, rd = S * .022, p1 = f([Math.cos(a) * rd, l, Math.sin(a) * rd]); G.stem([f([Math.cos(a) * rd * 1.5, S * .05, Math.sin(a) * rd * 1.5]), f([Math.cos(a) * rd * 1.2, l * .6, Math.sin(a) * rd * 1.2]), p1], .025, .018, { n: 6, m: 5, seed: .95, sway0: G.sway, sway1: G.sway }); blob(G.frame(p1, f.dir([Math.cos(a) * .3, 1, Math.sin(a) * .3])), [0, -.05, 0], .05, .17, M.anther, { nu: 5, nv: 6, seed: .1 }); }
    G.stem([f([0, .1, 0]), f([0, S * .3, 0]), f([.02, S * .55, 0])], .028, .024, { n: 6, m: 5, seed: .97, sway0: G.sway, sway1: G.sway }); blob(f, [.07, S * .55, 0], .07, .08, M.anther, { seed: .9 }); blob(f, [-.05, S * .55, .03], .07, .08, M.anther, { seed: .9 });
    for (let k = 0; k < 2; k++) { const a = k * Math.PI + .5; G.sheet(9, 9, (u, v) => { const x = v * 2 - 1, w = S * .115 * Math.pow(Math.sin(Math.PI * Math.min(1, .10 + .90 * u)), .6), b = a + x * 1.1, r = S * (.045 + .055 * Math.sin(Math.PI * Math.min(1, u * 1.05)) + .010) * (1 + .05 * Math.abs(x)); return f([Math.cos(a) * r * Math.cos(x * .9) * 1.05 - Math.sin(a) * x * w * .75, S * .30 * u - .06, Math.sin(a) * r * Math.cos(x * .9) * 1.05 + Math.cos(a) * x * w * .75]); }, { mat: M.bract }); }
  };
  // rolled bud of the same plant
  G.bindBud = (f, S) => { G.sheet(22, 20, (u, v) => { const a = -v * 2 * Math.PI, r = S * (.055 + .055 * Math.sin(Math.PI * Math.pow(u, .75))) * (1 - Math.pow(u, 5) * .95), tw = u * 3.2; return f([r * Math.cos(a + tw) * (1 + .13 * Math.cos(5 * a)), S * .95 * u, r * Math.sin(a + tw) * (1 + .13 * Math.cos(5 * a))]); }, { mat: M.bind, wrap: true, seed: .3 }); for (let k = 0; k < 2; k++) { const a = k * Math.PI; G.sheet(7, 7, (u, v) => { const x = v * 2 - 1, w = S * .11 * Math.sqrt(Math.sin(Math.PI * (.1 + .9 * u))), r = S * (.05 + .05 * Math.sin(Math.PI * u)); return f([Math.cos(a) * r * Math.cos(x) - Math.sin(a) * x * w, S * .34 * u - .04, Math.sin(a) * r * Math.cos(x) + Math.cos(a) * x * w]); }, { mat: M.bract }); } };

  // a leaf on a surface: outline(u) gives half width; along +x, face +y
  const leaf = (f, L, W, prof, o) => { const bend = o.bend ?? .3, fold = o.fold ?? .3, ph = rr(0, 7), wav = o.wave ?? .04, side = gauss() * .2, tw = o.twist ?? gauss() * .4; G.sheet(o.nu || 22, o.nv || 12, (u, v) => { const x = v * 2 - 1, w = W * prof(u, x), lat = x * w, a = u * bend; let X = L * (Math.abs(bend) < .01 ? u : Math.sin(a) / bend), Y = -L * (Math.abs(bend) < .01 ? 0 : (1 - Math.cos(a)) / bend) + Math.abs(lat) * fold + wav * L * .5 * Math.sin(u * 9 + ph + x) * Math.abs(x) + lat * tw * u; return f([X, Y, lat + side * L * u * u * .4]); }, { mat: o.mat, seed: o.seed ?? R(), flut: u => u * .06 }); };
  G.leaf = leaf;
  G.daisyLeaf = (f, L) => leaf(f, L, L * .20, (u, x) => (.13 + .87 * sstep(.35, .8, u)) * Math.pow(Math.max(0, 1 - Math.pow(u, 6)), .5) * (1 - .30 * sstep(.4, .6, u) * (.5 + .5 * Math.cos(u * 34))), { mat: M.daisyLeaf, bend: rr(.4, 1.3), fold: .35, nu: 34 });
  // arrow-shaped leaf with two rounded lobes at its base, drawn as a fan around the stalk's end
  const HAST = [1, .80, .62, .49, .40, .345, .315, .305, .315, .345, .385, .41, .40, .34, .22, .06], hast = t => { const x = Math.min(14.999, Math.max(0, t * 15)), i = Math.floor(x), f = x - i, g = f * f * (3 - 2 * f); return HAST[i] + (HAST[i + 1] - HAST[i]) * (i ? g : f); };
  G.bindLeaf = (f, L, o = {}) => { const ph = rr(0, 7), dr = o.bend ?? rr(.3, .9), fold = rr(.16, .42), sk = gauss() * .12, tw = gauss() * .25, wv = rr(.03, .07); G.sheet(24, 72, (u, v) => { const q = v * 2 - 1, t = Math.abs(q), a = q * 3.0 + sk * (1 - t), r = L * hast(t) * u * (1 + .025 * Math.sin(q * 31 + ph) * u); let X = r * Math.cos(a), Z = r * Math.sin(a) * 1.12; const Y = Math.abs(Z) * fold * (1 - .35 * u) - X * Math.abs(X) / L * dr * .55 + wv * L * Math.sin(X * 6 / L + ph + Z * 3 / L) * u * u + wv * .7 * L * Math.sin(Z * 14 / L + ph) * u * u + Z * tw - .020 * L * Math.pow(.5 + .5 * Math.cos((X - Math.abs(Z) * 1.3) / L * 26 + (Z > 0 ? 2.4 : 0) + ph), 2) * sstep(.03, .16, Math.abs(Z) / L) * (1 - u * .5); X += .32 * L; return f([X - .32 * L, Y, Z]); }, { mat: M.bindLeaf, seed: o.seed ?? R(), flut: u => u * .06 }); };
  G.weedLeaf = (f, L, W) => { const n = rr(5, 7.5), ph = R(); leaf(f, L, W || L * .15, u => { const k = (u * n + ph) % 1; return (.16 + .84 * Math.pow(u, .9)) * Math.pow(Math.max(0, 1 - Math.pow(u, 5)), .6) * (1 - .58 * Math.pow(k, 1.6) * sstep(.04, .3, u) * (1 - sstep(.80, .97, u))) + .012; }, { mat: M.weed, bend: rr(.25, 1.0), fold: .34, wave: .09, nu: 60, nv: 12 }); };

  G.grass = (p, az, L, W, lean, droop, o = {}) => { const d = [Math.cos(az), 0, Math.sin(az)], sd = [-d[2], 0, d[0]], tw = gauss() * 1.4, k = gauss() * .25; G.sheet(o.n || 14, 4, (u, v) => { const x = v * 2 - 1, w = W * Math.pow(1 - Math.pow(u, 1.8), .8) * (.65 + .35 * sstep(0, .3, u)), a = lean + droop * u * .62, h = Math.cos(a) * L * u, r = Math.sin(a) * L * u, c = Math.cos(tw * u), s = Math.sin(tw * u); return [p[0] + d[0] * r + sd[0] * (x * w * c + k * L * u * u), p[1] + h + x * w * s + Math.abs(x) * w * .5, p[2] + d[2] * r + sd[2] * (x * w * c + k * L * u * u)]; }, { mat: M.grass, seed: o.seed ?? R(), sway: u => u * u }); };

  // a fallen leaf: curled across and along, lifted off the ground at its edges
  G.dryLeaf = (f, L, W, o = {}) => { const cu = o.curl ?? rr(.5, 1.6), be = o.bend ?? rr(-.7, .5), ph = rr(0, 7), skew = gauss() * .3; G.sheet(36, 22, (u, v) => { const x = v * 2 - 1, w = W * Math.pow(Math.sin(Math.PI * Math.min(1, .02 + .97 * Math.pow(u, .85))), .85) * (1 - .10 * u) + .015, a = x * cu, lat = Math.sin(a) / cu * w, up = (1 - Math.cos(a)) / cu * w * 1.2, X = L * (u - .5); return f([X, up - be * L * .25 * (1 - 4 * (u - .5) * (u - .5)) * .5 + be * .1 * L + .035 * L * Math.sin(u * 7 + ph + x * 2) * Math.abs(x) + .02 * L * Math.sin(u * 17 + ph) * x * x + lat * skew * (u - .3), lat + .05 * L * Math.sin(u * 3 + ph)]); }, { mat: M.dry, seed: o.seed ?? R(), sway: 0 }); const a = f([-L * .5, be * .1 * L - 0, .05 * L * Math.sin(ph)]), b = f([-L * .72, be * .1 * L + .05, .05 * L * Math.sin(ph) + rr(-.3, .3)]); G.stem([a, V3.mix(a, b, .5), b], .05, .04, { mat: M.twig, n: 6, m: 6, sway1: 0, seed: .5 }); };
  return G;
}
