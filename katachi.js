(() => {
'use strict';
try {
// kit: builds the same object twice, once fine (Pixel, Cel) and once from facets and slabs (Blocks).
// An object file only calls these; it never needs to know which of the two it is building.
const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  mad: (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const basis = d => { const n = V.norm(d), a = Math.abs(n[1]) < .9 ? [0, 1, 0] : [1, 0, 0], x = V.norm(V.cross(a, n)); return [x, V.cross(n, x), n]; };

const STRIDE = 16; // pos3 nor3 uv2 mat part sweep pivot3 bloom ao

class Kit {
  constructor(blocks, sweep) { this.blocks = blocks; this.sweep = sweep; this.v = []; this.i = []; this.partId = 0; this.piv = null; this.ao = () => 1; this.spawns = []; this.solids = []; }
  part(mat) { this.partId = this.partId % 250 + 1; this.mat = mat; return this; }
  // tilt everything that follows: rows of a rotation, then a shift
  tilt(ax, az, shift = [0, 0, 0]) { const c = Math.cos(az), s = Math.sin(az), C = Math.cos(ax), S = Math.sin(ax); this.xf = { d: p => { const x = c * p[0] - s * p[1], y = s * p[0] + c * p[1]; return [x, C * y - S * p[2], S * y + C * p[2]]; }, t: shift }; return this; }
  at(p) { return this.xf ? V.add(this.xf.d(p), this.xf.t) : p; }
  // everything drawn inside f hangs from p and moves in the wind
  hang(p, f) { this.piv = { p: this.at(p), phase: -2 }; f(); this.piv = null; }
  // a part that moves by itself: object.move(t) gives slot id a shift and an angle; axis 0 x, 1 y, 2 z through pivot p
  move(id, p, axis, f) { this.piv = { p: this.at(p), phase: -100 - id - 32 * axis }; f(); this.piv = null; }
  // a part that hangs or springs freely: turn and shift of slot id come from outside (engine: SWING), through pivot p
  swing(id, p, f) { this.piv = { p: this.at(p), phase: -200 - id }; f(); this.piv = null; }
  // a rounded block standing on y: s = [w, h, d], r = corner radius, bev = bevel on top, taper = size of the top
  slab(c, s, r = .05, { bev = .02, taper = 1, seg = 5 } = {}) {
    const q = this.blocks ? 1 : seg, ring = (k, i) => { const a = s[0] / 2 * k - i, b = s[2] / 2 * k - i, e = Math.max(.001, Math.min(r * k, a, b)), o = []; for (const [x, z, t] of [[1, 1, 0], [1, -1, 1], [-1, -1, 2], [-1, 1, 3]]) for (let j = 0; j <= q; j++) { const g = (t + j / q) * Math.PI / 2; o.push([c[0] + x * (a - e) + e * Math.sin(g), c[2] + z * (b - e) + e * Math.cos(g)]); } return o; };
    const y0 = c[1] - s[1] / 2, y1 = y0 + s[1], R = [[y0, ring(1, 0)], [y1 - bev, ring(taper, 0)], [y1, ring(taper, bev)]], m = R[0][1].length;
    for (let k = 0; k < 2; k++) { let L = 0; for (let j = 0; j < m; j++) { const [ya, A] = R[k], [yb, B] = R[k + 1], n = (j + 1) % m, l = Math.hypot(A[n][0] - A[j][0], A[n][1] - A[j][1]); this.quad([A[j][0], ya, A[j][1]], [A[n][0], ya, A[n][1]], [B[n][0], yb, B[n][1]], [B[j][0], yb, B[j][1]], [[L, ya - y0], [L + l, ya - y0], [L + l, yb - y0], [L, yb - y0]]); L += l; } }
    const top = R[2][1]; for (let j = 0; j < m; j++) { const a = top[j], b = top[(j + 1) % m], u = p => [p[0] - c[0] + 9, p[1] - c[2] + 9], o = [c[0], c[2]]; this.quad([a[0], y1, a[1]], [b[0], y1, b[1]], [o[0], y1, o[1]], [o[0], y1, o[1]], [u(a), u(b), u(o), u(o)]); }
    const low = R[0][1]; for (let j = 0; j < m; j++) { const a = low[(j + 1) % m], b = low[j], u = p => [p[0] - c[0] + 9, p[1] - c[2] + 9], o = [c[0], c[2]]; this.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [o[0], y0, o[1]], [o[0], y0, o[1]], [u(a), u(b), u(o), u(o)]); } // the underside
  }
  // a round part along an axis ('y' or 'z') from c: radius r to r1, length h; hole = inner radius
  cyl(c, axis, r, h, { r1 = r, hole = 0, seg = 40, bseg = 10 } = {}) {
    const z = axis === 'z', P = (a, R, t) => z ? [c[0] - R * Math.sin(a), c[1] + R * Math.cos(a), c[2] + t] : [c[0] + R * Math.sin(a), c[1] + t, c[2] + R * Math.cos(a)], n = this.blocks ? bseg : seg, T = 2 * Math.PI;
    this.sheet((u, v) => P(u * T, r + (r1 - r) * v, h * v), n, 1, { w: T * r, h, wrap: true }); if (hole) this.sheet((u, v) => P(-u * T, hole, h * v), n, 1, { w: T * hole, h, wrap: true });
    for (let i = 0; i < n; i++) { const a = i / n * T, b = (i + 1) / n * T; const w = r1 - hole; this.quad(P(a, r1, h), P(b, r1, h), P(b, hole, h), P(a, hole, h), [[9 + a * r1, 9 + w], [9 + b * r1, 9 + w], [9 + b * r1, 9], [9 + a * r1, 9]]); }
  }
  vert(p, n, uv) {
    if (this.xf) { p = this.at(p); n = this.xf.d(n); }
    const q = this.piv, s = this.sweep(q && q.phase >= 0 ? q.p : p);
    this.v.push(...p, ...n, uv[0], uv[1], this.mat, this.partId, s, ...(q ? q.p : p), q ? q.phase : this.wind ? -3 - Math.max(0, this.wind(p)) : -1, this.ao(p));
    return this.v.length / STRIDE - 1;
  }
  quad(a, b, c, d, uvs = [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    const n0 = V.cross(V.sub(c, a), V.sub(d, b)); if (V.len(n0) < 1e-9) return;
    const n = V.norm(n0), i = this.vert(a, n, uvs[0]); this.vert(b, n, uvs[1]); this.vert(c, n, uvs[2]); this.vert(d, n, uvs[3]);
    this.i.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  // parametric sheet; f(u,v) -> point. flat = one normal per face
  sheet(f, nu, nv, { flat = this.blocks, w = 1, h = 1, wrap = false, uvf = null, nf = null } = {}) {
    if (flat) {
      for (let y = 0; y < nv; y++) for (let x = 0; x < nu; x++) {
        const u0 = x / nu, u1 = (x + 1) / nu, v0 = y / nv, v1 = (y + 1) / nv;
        this.quad(f(u0, v0), f(u1, v0), f(u1, v1), f(u0, v1), uvf ? [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(q => uvf(f(...q))) : [[u0 * w, v0 * h], [u1 * w, v0 * h], [u1 * w, v1 * h], [u0 * w, v1 * h]]);
      } return;
    }
    const e = 1e-3, base = this.v.length / STRIDE;
    for (let y = 0; y <= nv; y++) for (let x = 0; x <= nu; x++) {
      const u = x / nu, v = y / nv, ul = wrap ? u - e : Math.max(0, u - e), ur = wrap ? u + e : Math.min(1, u + e);
      let n = V.cross(V.sub(f(ur, v), f(ul, v)), V.sub(f(u, Math.min(1, v + e)), f(u, Math.max(0, v - e))));
      if (V.len(n) < 1e-10) { const vi = v < .5 ? v + 4 * e : v - 4 * e; n = V.cross(V.sub(f(ur, vi), f(ul, vi)), V.sub(f(u, vi + e), f(u, vi - e))); }
      this.vert(f(u, v), nf ? nf(f(u, v)) : V.norm(n), uvf ? uvf(f(u, v)) : [u * w, v * h]);
    }
    for (let y = 0; y < nv; y++) for (let x = 0; x < nu; x++) { const a = base + y * (nu + 1) + x, b = a + 1, c = b + nu + 1, d = a + nu + 1; this.i.push(a, b, c, a, c, d); }
  }
  // profile: [[r,y],...] bottom to top (goes over a lip and back down inside if you like). Returns surf(u,v).
  lathe(profile, { seg = 72, bseg = 10, bprofile = null, twist = 0, wob = null } = {}) {
    const pr = this.blocks ? (bprofile || profile) : profile, L = [0];
    for (let i = 1; i < pr.length; i++) L.push(L[i - 1] + Math.hypot(pr[i][0] - pr[i - 1][0], pr[i][1] - pr[i - 1][1]));
    const H = L[L.length - 1], at = v => {
      const t = Math.min(1, Math.max(0, v)) * H; let i = 0; while (i < pr.length - 2 && L[i + 1] < t) i++;
      const k = (t - L[i]) / (L[i + 1] - L[i] || 1), a = pr[i], b = pr[i + 1];
      if (this.blocks) return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
      const z = pr[Math.max(0, i - 1)], c = pr[Math.min(pr.length - 1, i + 2)], cr = j => .5 * (2 * a[j] + (b[j] - z[j]) * k + (2 * z[j] - 5 * a[j] + 4 * b[j] - c[j]) * k * k + (3 * a[j] - z[j] - 3 * b[j] + c[j]) * k * k * k);
      return [Math.max(0, cr(0)), cr(1)];
    };
    const surf = (u, v) => {
      const [r, y] = at(v);
      if (this.blocks) { const f = u * bseg, i = Math.floor(f), k = f - i, a = i / bseg * 6.28318 + twist, b = (i + 1) / bseg * 6.28318 + twist; return [r * (Math.sin(a) * (1 - k) + Math.sin(b) * k), y, r * (Math.cos(a) * (1 - k) + Math.cos(b) * k)]; }
      const a = u * 6.283185307 + twist, m = wob ? wob(a, y) : 1; return [r * m * Math.sin(a), y, r * m * Math.cos(a)];
    };
    surf.H = H; surf.bend = L.map(l => l / H); surf.W = 6.28318 * Math.max(...pr.map(p => p[0]));
    if (this.blocks) for (let j = 0; j < pr.length - 1; j++) for (let i = 0; i < bseg; i++) {
      const u0 = i / bseg, u1 = (i + 1 - 1e-7) / bseg, v0 = L[j] / H, v1 = L[j + 1] / H, W = surf.W;
      this.quad(surf(u0, v0), surf(u1, v0), surf(u1, v1), surf(u0, v1), [[u0 * W, L[j]], [u1 * W, L[j]], [u1 * W, L[j + 1]], [u0 * W, L[j + 1]]]);
    } else this.sheet(surf, seg, Math.max(24, pr.length * 5), { w: surf.W, h: H, wrap: true });
    return surf;
  }
  // smooth path through points; returns {p(t), d(t)}
  path(pts) {
    const p = t => { const f = Math.min(.99999, Math.max(0, t)) * (pts.length - 1), i = Math.floor(f), k = f - i, a = pts[i], b = pts[i + 1], z = pts[i - 1] || V.sub(V.mul(a, 2), b), c = pts[i + 2] || V.sub(V.mul(b, 2), a);
      return [0, 1, 2].map(j => .5 * (2 * a[j] + (b[j] - z[j]) * k + (2 * z[j] - 5 * a[j] + 4 * b[j] - c[j]) * k * k + (3 * a[j] - z[j] - 3 * b[j] + c[j]) * k * k * k)); };
    return { p, d: t => V.norm(V.sub(p(Math.min(1, t + .01)), p(Math.max(0, t - .01)))) };
  }
  tube(path, r, { n = 24, bn = 7, rad = 8, brad = 4, knots = 0, solid = false } = {}) {
    if (solid) for (let i = 0; i <= 24; i++) this.solids.push([...this.at(path.p(i / 24)), r(i / 24)]);
    if (this.blocks) { n = bn; rad = brad; }
    const fr = []; let up = basis(path.d(0))[0];
    for (let i = 0; i <= n; i++) { const t = i / n, d = path.d(t); up = V.norm(V.sub(up, V.mul(d, V.dot(up, d)))); fr.push([path.p(t), up, V.cross(d, up), r(t) * (knots && !this.blocks ? 1 + knots * Math.sin(t * 41) * Math.sin(t * 17 + 1) : 1)]); }
    const len = V.len(V.sub(path.p(0), path.p(1))) * 1.2;
    const f = (u, v) => { const x = v * n, i = Math.min(n - 1, Math.floor(x + 1e-6)), k = x - i, a = fr[i], b = fr[i + 1], th = -u * 6.283185307 + .785, g = q => V.add(q[0], V.add(V.mul(q[1], q[3] * Math.cos(th)), V.mul(q[2], q[3] * Math.sin(th)))); return V.mix(g(a), g(b), k); };
    this.sheet((u, v) => f(u, v), rad, n, { w: 6.28 * r(0), h: len, wrap: true });
    const e = fr[n], c = V.mad(e[0], path.d(1), e[3] * .6); // cap
    for (let k = 0; k < rad; k++) this.quad(f(k / rad, 1), f((k + 1) / rad, 1), c, c);
  }
  // one lock of hair: a flat lens along a path, out(p) = away from the head; w wide, th thick, pointed at the end
  lock(pts, out, w, { th = .3, n = 22, bn = 6, root = .55, uvf = null } = {}) {
    const p = this.path(pts), W = t => w * (t < .35 ? root + (1 - root) * Math.sin(t / .35 * 1.5708) : Math.pow(Math.max(0, 1 - Math.pow((t - .35) / .65, 1.9)), .8)) + .001;
    this.loft(t => { const c = p.p(t), d = p.d(t), o = out(c), x = V.norm(V.cross(d, o)); return [c, x, V.norm(V.cross(x, d))]; }, t => u => [W(t) * Math.sin(u * 6.283185307), W(t) * th * Math.cos(u * 6.283185307)], { n, bn, nu: 12, bu: 4, len: 1, cap: false, uvf });
    return p;
  }
  // a section carried along a line: fr(t) -> [origin, X, Z]; sec(t) -> f(u) round, or a list of corners for hard edges
  loft(fr, sec, { n = 24, bn = 6, nu = 20, bu = 8, len = 1, cap = true, uvf = null } = {}) {
    const at = (t, [a, b]) => { const [o, X, Z] = fr(t); return V.add(o, V.add(V.mul(X, a), V.mul(Z, b))); }, round = typeof sec(0) === 'function', N = this.blocks ? bn : n;
    if (round) { const g = this.blocks ? (u, v) => { const f = Math.min(bu - 1e-6, u * bu), i = Math.floor(f), s = sec(v), a = s(i / bu), b = s((i + 1) / bu); return at(v, [a[0] + (b[0] - a[0]) * (f - i), a[1] + (b[1] - a[1]) * (f - i)]); } : (u, v) => at(v, sec(v)(u));
      this.sheet(g, this.blocks ? bu : nu, N, { w: 6.28 * Math.abs(sec(.5)(.25)[0]), h: len, wrap: true, uvf }); }
    else { const c = sec(0).length; for (let j = 0; j < c; j++) { const s0 = sec(.5), w = Math.hypot(s0[j][0] - s0[(j + 1) % c][0], s0[j][1] - s0[(j + 1) % c][1]); this.sheet((u, v) => { const s = sec(v), a = s[j], b = s[(j + 1) % c]; return at(v, [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]); }, 1, N, { w, h: len }); } }
    if (cap) for (const t of [0, 1]) { const s = sec(t), m = round ? (this.blocks ? bu : nu) : s.length, P = i => at(t, round ? s((i % m) / m) : s[i % m]), o = V.mul(Array.from({ length: m }, (_, i) => P(i)).reduce(V.add), 1 / m); for (let i = 0; i < m; i++) this.quad(P(i), P(i + 1), o, o); }
  }
  solid(pts, r) { pts.forEach(p => this.solids.push([...this.at(p), r])); }
  box(c, s, B = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
    const P = (x, y, z) => V.add(c, V.add(V.mul(B[0], x * s[0] / 2), V.add(V.mul(B[1], y * s[1] / 2), V.mul(B[2], z * s[2] / 2))));
    const F = (a, b, d, e, w, h) => this.quad(a, b, d, e, [[0, 0], [w, 0], [w, h], [0, h]]);
    F(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), s[0], s[1]); F(P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1), s[0], s[1]);
    F(P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), s[2], s[1]); F(P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), s[2], s[1]);
    F(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), s[0], s[2]); F(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), s[0], s[2]);
  }
  // raised line lying on a surface: surf(u,v), pts [[u,v],...]
  seam(surf, pts, w, { n = 10, taper = .35, lift = .45 } = {}) {
    const P = [], N = [], e = .002;
    const nrm = (u, v) => V.norm(V.cross(V.sub(surf(u + e, v), surf(u - e, v)), V.sub(surf(u, v + e), surf(u, v - e))));
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < n; k++) { const t = k / n, u = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, v = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t; P.push(surf(u, v)); N.push(nrm(u, v)); }
    const l = pts[pts.length - 1]; P.push(surf(...l)); N.push(nrm(...l));
    const m = P.length - 1, at = (u, v) => {
      const i = Math.round(v * m), t = V.norm(V.sub(P[Math.min(m, i + 1)], P[Math.max(0, i - 1)])), b = V.cross(N[i], t), ww = w * (1 - (1 - taper) * v * v) * (this.blocks ? 1.15 : 1 + .28 * Math.sin(i * 1.3) * Math.sin(i * .37)), th = (u - .5) * Math.PI * 1.15;
      return V.add(P[i], V.add(V.mul(b, ww * Math.sin(th)), V.mul(N[i], ww * lift * Math.cos(th) * (this.blocks ? 1.5 : 1))));
    };
    if (this.blocks) for (let j = 0; j < m; j += 1) { const a = P[j], b = P[j + 1], t = V.norm(V.sub(b, a)), L = V.len(V.sub(b, a)); this.box(V.mix(a, b, .5), [w * 2, w * 1.1, L * 1.06], [V.cross(N[j], t), N[j], t]); }
    else { const base = this.v.length / STRIDE, nu = 5; // own indexing: normals from the frame, no numeric derivative
      for (let y = 0; y <= m; y++) { const t = V.norm(V.sub(P[Math.min(m, y + 1)], P[Math.max(0, y - 1)])), b = V.cross(N[y], t); for (let x = 0; x <= nu; x++) { const th = (x / nu - .5) * Math.PI * 1.15; this.vert(at(x / nu, y / m), V.norm(V.add(V.mul(b, Math.sin(th)), V.mul(N[y], Math.cos(th)))), [x / nu * w * 3, y * .05]); } }
      for (let y = 0; y < m; y++) for (let x = 0; x < nu; x++) { const a = base + y * (nu + 1) + x; this.i.push(a, a + 1, a + nu + 2, a, a + nu + 2, a + nu + 1); } }
  }
  // one petal: root at o, growing along B[1], face along B[2]
  petal(o, B, s, cup = .35) {
    const T = (x, y, z) => V.add(o, V.add(V.mul(B[0], x * s), V.add(V.mul(B[1], y * s), V.mul(B[2], z * s))));
    if (this.blocks) { const C = (x, y, z, a, b) => this.box(T(x, y, z), [a * s, b * s, .1 * s], B); C(0, .3, .02, .46, .5); C(0, .62, .05, .8, .34); C(-.24, .86, .09, .3, .18); C(.24, .86, .09, .3, .18); return; }
    const f = (u, v) => { const x = u * 2 - 1, w = .44 * Math.pow(Math.sin(Math.PI * Math.min(1, .06 + v * .8)), .75) * (v > .8 ? 1 - (v - .8) * 1.1 : 1), notch = .16 * Math.max(0, 1 - Math.abs(x) * 2.6) * v * v * v + .1 * x * x * v; return T(x * w, v - notch, cup * (v * v * .55 + x * x * .32 * (1 - v * .3)) - .03); };
    this.sheet(f, 6, 7, { flat: false, w: s, h: s });
  }
  blossom(p, dir, s, { open = 1, mats, phase = 0, roll = 0 }) {
    const [X, Y, Z] = basis(dir); const P = this.at(p); this.piv = { p: P, phase }; this.spawns.push({ p: P, s: this.sweep(P), size: s }); this.solids.push([...P, s * .3]);
    if (this.blocks) this.cells(p, [X, Y, Z], s, open, mats, roll); else for (let i = 0; i < 5; i++) {
      const a = i * 1.256637 + roll, r = V.add(V.mul(X, Math.cos(a)), V.mul(Y, Math.sin(a))), k = (1 - open) * 1.15 + .12 + (i % 2) * .06;
      const g = V.norm(V.add(V.mul(r, Math.cos(k)), V.mul(Z, Math.sin(k)))), side = V.norm(V.cross(g, Z)), face = V.cross(side, g);
      this.part(mats[0]); this.petal(V.mad(p, r, s * .05), [side, g, face], s * .56, .4);
    }
    if (open > .55 && !this.blocks) { this.part(mats[1]);
      this.box(V.mad(p, Z, s * .05), [s * .16, s * .16, s * .08], [X, Y, Z]);
      const n = 7; this.part(mats[2]);
      for (let i = 0; i < n; i++) { const a = i / n * 6.283 + .4, r = V.add(V.mul(X, Math.cos(a)), V.mul(Y, Math.sin(a))), e = V.add(p, V.add(V.mul(r, s * .17), V.mul(Z, s * .2))), d = V.sub(e, p); this.box(V.mad(p, d, .5), [s * .018, s * .018, V.len(d)], basis(d)); this.box(e, [s * .062, s * .062, s * .062], [X, Y, Z]); } }
    this.part(mats[3]); this.box(V.mad(p, Z, -s * .05), [s * .13, s * .13, s * .16], [X, Y, Z]);
    this.piv = null;
  }
  // the same flower set from cubes: five petals on a lattice, rising in steps towards the tips
  cells(p, [X, Y, Z], s, open, mats, roll) {
    const F = ['..#.#..', '..###..', '##.#.##', '###o###', '.##o##.', '.#####.', '##...##'], c = s * .158, t = (roll % 1.2566) - .6283, x = V.add(V.mul(X, Math.cos(t)), V.mul(Y, Math.sin(t))), y = V.cross(Z, x);
    F.forEach((row, j) => [...row].forEach((h, i) => { if (h === '.') return; const a = i - 3, b = 3 - j, r = Math.hypot(a, b), up = Math.round(r * (.28 + (1 - open) * 1.6)) * .55; this.part(mats[h === 'o' ? 1 : 0]).box(V.add(p, V.add(V.add(V.mul(x, a * c), V.mul(y, b * c)), V.mul(Z, up * c))), [c, c, c * .9], [x, y, Z]); }));
    if (open > .55) { this.part(mats[2]); for (const [a, b] of [[-1, 0], [1, 0], [0, 1]]) this.box(V.add(p, V.add(V.add(V.mul(x, a * c), V.mul(y, b * c)), V.mul(Z, c * .8))), [c * .55, c * .55, c * .9], [x, y, Z]); }
  }
  bud(p, dir, s, { mats, phase = 0 }) {
    const [X, Y, Z] = basis(dir); this.piv = { p: this.at(p), phase };
    if (this.blocks) { this.part(mats[0]).box(V.mad(p, Z, s * .5), [s * .7, s * .7, s * .9], [X, Y, Z]); }
    else this.part(mats[0]).sheet((u, v) => { const a = u * 6.28318, r = s * .42 * Math.sin(Math.PI * Math.pow(v, .8)); return V.add(p, V.add(V.mul(Z, v * s * 1.15), V.add(V.mul(X, r * Math.cos(a)), V.mul(Y, r * Math.sin(a))))); }, 8, 6, { flat: false, wrap: true });
    this.part(mats[3]).box(V.mad(p, Z, s * .06), [s * .5, s * .5, s * .26], [X, Y, Z]); this.piv = null;
  }
  leaf(p, dir, s, mat, phase = 0) {
    const [X, Y, Z] = basis(dir); this.piv = { p: this.at(p), phase }; this.part(mat);
    if (this.blocks) { this.box(V.mad(p, Z, s * .35), [s * .34, s * .07, s * .7], [X, Y, Z]); this.box(V.mad(p, Z, s * .8), [s * .17, s * .07, s * .3], [X, Y, Z]); }
    else this.sheet((u, v) => { const x = u * 2 - 1, w = s * .24 * Math.sin(Math.PI * Math.pow(v, .75)); return V.add(p, V.add(V.mul(Z, v * s), V.add(V.mul(X, x * w), V.mul(Y, (Math.abs(x) * w * .5 + v * v * s * -.18))))); }, 4, 6, { flat: false });
    this.piv = null;
  }
  // a twig with flowers: what most of the objects share
  flowers(path, list, R, mats) {
    for (const [t, ang, len, size, open, white] of list) {
      const a = path.p(t), d = path.d(t), B = basis(d), out = V.norm(V.add(V.add(V.mul(B[0], Math.cos(ang)), V.mul(B[1], Math.sin(ang))), V.mul(d, .35)));
      const e = V.mad(a, out, len), ph = R(), m = white ? mats.white : mats.pink;
      if (len > .06) { this.part(mats.stem); this.tube(this.path([a, V.add(V.mad(a, out, len * .5), [0, .02, 0]), e]), () => .014, { n: 5, bn: 1, rad: 5 }); }
      const face = V.norm(V.add(out, [(R() - .5) * .7, (R() - .5) * .5 + .12, (R() - .5) * .7]));
      if (open > 0) this.blossom(e, face, size, { open, mats: [m, mats.heart, mats.gold, mats.stem], phase: ph, roll: R() * 6 }); else this.bud(e, face, size, { mats: [m, 0, 0, mats.stem], phase: ph });
    }
  }
  done() { return { v: new Float32Array(this.v), i: new Uint32Array(this.i), n: this.i.length, spawns: this.spawns, solids: this.solids }; }
}

const OBJECTS = [];
// 茶碗: a black tea bowl under a run of snow glaze, broken once and mended with gold, holding one cherry branch.
OBJECTS.push({
  id: 'bowl', name: '茶碗', en: 'tea bowl',
  center: [.12, 1.42, 0], fit: [1.42, 1.72], radius: 2.1, yaw: -.35, pitch: .2,
  views: [
    { k: '全', en: 'whole', at: [.12, 1.42, 0], zoom: 1, yaw: -.35, pitch: .4 },
    { k: '花', en: 'blossom', at: [.42, 2.3, .05], zoom: 2.5, yaw: .25, pitch: .1 },
    { k: '継', en: 'gold seam', at: [.1, .62, .5], zoom: 2.3, yaw: -.1, pitch: .12 },
    { k: '縁', en: 'rim', at: [0, 1.0, 0], zoom: 1.28, yaw: .5, pitch: .95 },
    { k: '底', en: 'foot', at: [0, .2, 0], zoom: 2, yaw: 2.6, pitch: -.62 },
  ],
  //        dark ................................. light
  ramps: {
    ink: ['#0f1019', '#1c2033', '#2f3857', '#51618a', '#a3b8d6'], snow: ['#4b3f5c', '#83758f', '#bfb0bf', '#ebe0e2', '#fffdf8'],
    clay: ['#1c1218', '#38232b', '#5a383b', '#80564f', '#ad8471'], gold: ['#4d2212', '#92500f', '#d6921f', '#f7c94f', '#fff4b8'],
    bark: ['#1e1118', '#3b2129', '#603a36', '#8a5b47', '#ba8c69'], pink: ['#74264d', '#b94a78', '#ee86a6', '#ffb7c5', '#ffe6ea'],
    white: ['#8a4469', '#d1809f', '#ffbccb', '#ffe0e6', '#ffffff'], heart: ['#5c1638', '#8f2450', '#c23c67', '#e2607f', '#ff9aa9'],
    leaf: ['#2c2320', '#5a4a2a', '#8b8440', '#b7bd63', '#e6eaa6'], water: ['#06070c', '#0b0e18', '#131a29', '#1d2940', '#2f4263'], ring: ['#1d2940', '#2f4263', '#4d6a8c', '#7898b4', '#b5d2e2'],
  },
  gloss: { ink: 1, snow: .8, gold: 1, water: .5 },
  sweep: p => (p[1] + p[0] * .25 + .35) / 3.55,
  // m: material here, uv: along the surface in world units. May change material and add light.
  surface: `
    if(m==ink){ float a=uv.x/7.35*6.28318; vec3 q=vec3(sin(a),cos(a),0.)*1.9;
      float lip=LIP; float run=.34+.52*pow(vnoise(q*1.25+3.),1.6)+.1*vnoise(q*4.);
      float d=uv.y-(lip-run);
      if(uv.y<.62+.05*vnoise(q*2.)) m=clay;
      else if(d>0.&&uv.y<lip+.42+.25*vnoise(q*1.3+9.)) { m=snow; l+=d<.05?-.13:0.; l+=(vnoise(vec3(q.xy*2.2,uv.y*1.4))-.5)*.16; }
      else l+=(vnoise(vec3(q.xy*2.6,uv.y*2.2))-.5)*.3;
      if(m==clay) l+=(vnoise(vec3(q.xy*2.,uv.y*13.))-.5)*.26; }
    else if(m==water){ if(ripples(uv)>.3) m=ring; }
    else if(m==bark) l+=(vnoise(vec3(uv.x*16.,uv.y*9.,2.))-.5)*.42;`,
  build(k, M) {
    const outer = [[0, .1], [.4, .1], [.44, 0], [.53, 0], [.55, .15], [.7, .2], [.95, .36], [1.1, .62], [1.14, .92], [1.15, 1.16], [1.13, 1.22]];
    const inner = [[1.06, 1.2], [1.04, 1.0], [.98, .68], [.8, .4], [.45, .26], [0, .22]];
    const bouter = [[0, .1], [.36, .1], [.36, 0], [.56, 0], [.56, .18], [.86, .18], [.86, .38], [1.06, .38], [1.14, .7], [1.17, 1.2]], binner = [[1.0, 1.2], [.96, .66], [.7, .34], [0, .3]];
    k.ao = p => { const r = Math.hypot(p[0], p[2]); if (p[1] < 1.18 && r < 1.055 && p[1] > .2 && r < 1.02 + (p[1] - 1) * .2) return .42 + .5 * Math.max(0, p[1] - .4); return p[1] < .25 ? .72 : 1; };
    const s = k.part(M.ink).lathe([...outer, ...inner], { bprofile: [...bouter, ...binner], bseg: 12, twist: .26, wob: (a, y) => 1 + .012 * Math.sin(a * 2 + 1) + .008 * Math.sin(a * 5 + y * 3) });
    const lip = s.bend[k.blocks ? bouter.length - 1 : outer.length - 1]; this.lip[k.blocks ? 1 : 0] = lip * s.H;
    k.ao = p => .8; k.part(M.water).sheet((u, v) => [Math.sin(u * 6.28318) * v * 1.03, .96, Math.cos(u * 6.28318) * v * 1.03], k.blocks ? 12 : 40, 3, { flat: true, uvf: p => [p[0], p[2]] }); k.ao = () => 1;
    // the break: v is counted from the lip downwards, so both builds crack in the same place
    const c = l => l.map(([u, d]) => [u, lip - d / s.H]), w = .021; k.part(M.gold);
    k.seam(s, c([[.02, -.5], [.045, -.2], [.03, 0], [.05, .22], [.022, .42], [.045, .62], [.01, .8], [-.02, 1.02]]), w * 1.15);
    k.seam(s, c([[.022, .42], [-.03, .5], [-.07, .46], [-.115, .6], [-.15, .78], [-.2, .84]]), w);
    k.seam(s, c([[.045, .62], [.1, .66], [.135, .8], [.19, .86], [.22, 1.02]]), w * .9);
    k.seam(s, c([[-.07, .46], [-.085, .24], [-.06, .1], [-.075, 0], [-.07, -.3], [-.1, -.55]]), w);
    k.seam(s, c([[.135, .8], [.15, .62], [.2, .5], [.19, .28], [.215, 0], [.2, -.35]]), w * .85);
    k.seam(s, c([[.5, -.25], [.52, 0], [.49, .2], [.53, .44], [.51, .7], [.55, .95]]), w * .95); k.seam(s, c([[.53, .44], [.6, .5], [.64, .66], [.7, .7]]), w * .8);
    // a lost chip at the lip, filled with gold
    const chip = u => .02 + .15 * Math.sin(Math.PI * u) * (1 + .25 * Math.sin(u * 9)), e = .016;
    k.sheet((u, v) => { const uu = .19 + u * .075, d = chip(u) * (1 - v) - .13 * v * Math.sin(Math.PI * u), p = s(uu, lip - d / s.H), c0 = [0, p[1] * .4 + .35, 0], n = V.norm(V.sub(p, c0)); return V.mad(p, d > .02 ? n : V.norm([n[0] * (d < -.02 ? -1 : .2), .9, n[2] * (d < -.02 ? -1 : .2)]), e); }, 10, 8, { w: .5, h: .3 });
    // the branch
    const R = rng(11), mats = { pink: M.pink, white: M.white, heart: M.heart, gold: M.gold, stem: M.bark };
    const B = (pts, r0, r1, o) => { const p = k.path(pts); k.part(M.bark).tube(p, t => r0 + (r1 - r0) * t, { knots: .16, solid: true, ...o }); return p; };
    const main = B([[-.62, .5, .2], [-.22, .86, .12], [.2, 1.3, .02], [.34, 1.72, -.1], [.12, 2.12, -.06], [.3, 2.5, .08], [.72, 2.78, .06], [1.06, 3.08, -.04]], .078, .02, { n: 48, bn: 11 });
    const left = B([main.p(.56), [-.12, 2.16, .2], [-.5, 2.26, .3], [-.78, 2.52, .22]], .036, .014, { n: 20, bn: 5 });
    const right = B([main.p(.4), [.66, 1.72, .12], [1.0, 1.62, .26], [1.3, 1.74, .22]], .04, .014, { n: 20, bn: 5 });
    const back = B([main.p(.64), [.2, 2.42, -.34], [.02, 2.72, -.5]], .03, .013, { n: 14, bn: 4 });
    k.flowers(main, [[.5, 3.4, .13, .4, 1, 0], [.62, .6, .12, .42, .95, 0], [.72, 2.4, .13, .46, 1, 1], [.73, 5.2, .14, .4, .9, 0], [.84, 1, .12, .42, 1, 0], [.86, 4.2, .15, .38, .85, 1], [.95, 2.2, .1, .34, .8, 0], [.99, 5, .06, .16, 0, 0]], R, mats);
    k.flowers(left, [[.45, 1, .12, .4, 1, 0], [.62, 3.6, .13, .44, 1, 1], [.8, .4, .1, .36, .9, 0], [.9, 4.4, .13, .34, .8, 0], [.99, 1, .05, .17, 0, 0], [.3, 5, .1, .13, 0, 0]], R, mats);
    k.flowers(right, [[.42, 4, .11, .38, .9, 0], [.62, 1.4, .12, .45, 1, 0], [.78, 5.2, .13, .4, 1, 1], [.97, 2, .07, .32, .75, 0], [.86, 3, .16, .14, 0, 0]], R, mats);
    k.flowers(back, [[.55, 1, .1, .38, 1, 0], [.8, 4, .12, .42, .95, 1], [.98, 2, .05, .3, .7, 0]], R, mats);
    [[main, .35, 1], [main, .57, 2], [left, .7, 4], [right, .5, 6], [main, .9, 5], [back, .7, 0]].forEach(([p, t, a]) => { const d = basis(p.d(t)); k.leaf(p.p(t), V.add(V.add(V.mul(d[0], Math.cos(a)), V.mul(d[1], Math.sin(a))), V.mul(d[2], .7)), .2, M.leaf, R()); });
  },
  water: { y: .96, r: .98, stem: [-.13, .1, .1], rimR: 1.09, rimY: 1.215 },
  // the clay itself: out sideways when a petal drifts into it from outside
  body(q, pad) { const y = q[1], r = Math.hypot(q[0], q[2]); if (y < -.05 || y > 1.2) return null; const R = (y < .15 ? .56 : y < .62 ? .7 + (y - .2) * .95 : 1.1 + (y - .62) * .09) + pad; if (r >= R || (r < 1.04 && y > .9)) return null; return [q[0] / r * (R - r), 0, q[2] / r * (R - r)]; },
  lip: [0, 0], params(b) { return [this.lip[b], 0, 0, 0]; },
});

// 鳥居: a small gate on a stone, a cherry tree leaning over it; the paper strips on the rope move with the wind.
OBJECTS.push({
  id: 'torii', name: '鳥居', en: 'shrine gate', texel: .045,
  center: [.03, .22, 0], fit: [1.24, 1.30], radius: 1.8, yaw: 0, pitch: 0,
  views: [
    { k: '全', en: 'whole', at: [.03, .22, 0], zoom: 1, yaw: -.5, pitch: .2 }, { k: '門', en: 'gate', at: [-.2, .72, .1], zoom: 2, yaw: -.25, pitch: .06 },
    { k: '桜', en: 'cherry', at: [.55, .95, -.1], zoom: 1.9, yaw: -.7, pitch: .15 }, { k: '石', en: 'stone', at: [0, -.6, .3], zoom: 1.9, yaw: -.4, pitch: .5 },
  ],
  ramps: { red: ['#4f1220', '#84202c', '#bd3b3c', '#e8674f', '#ffb08c'], dark: ['#1a141d', '#2e2531', '#4a3e4c', '#6f6070', '#ab9aa8'], stone: ['#3d3a48', '#5e5a69', '#89838f', '#b8b0b6', '#e8e1e0'], moss: ['#2b3327', '#47522f', '#6d7a3d', '#98a458', '#cdd48f'], rope: ['#6d4a2c', '#9c7140', '#cda060', '#f0cd8c', '#fff0c4'], paper: ['#9a8b9a', '#c9bcc4', '#efe6e6', '#ffffff', '#ffffff'], leaf: ['#2c2320', '#5a4a2a', '#8b8440', '#b7bd63', '#e6eaa6'], heart: ['#5c1638', '#8f2450', '#c23c67', '#e2607f', '#ff9aa9'], bark: ['#1e1118', '#3b2129', '#603a36', '#8a5b47', '#ba8c69'], gold: ['#4d2212', '#92500f', '#d6921f', '#f7c94f', '#fff4b8'], pink: ['#74264d', '#b94a78', '#ee86a6', '#ffb7c5', '#ffe6ea'], white: ['#8a4469', '#d1809f', '#ffbccb', '#ffe0e6', '#ffffff'] },
  gloss: { gold: 1, red: .15 },
  sweep: p => (p[1] + 1.05) / 2.5,
  surface: `
    if(m==stone) l+=(vnoise(vec3(uv*9.,4.))-.5)*.30; else if(m==moss) l+=(vnoise(vec3(uv*22.,4.))-.5)*.4; else if(m==rope) l+=.20*sin(uv.x*4.+uv.y*70.); else if(m==bark) l+=(vnoise(vec3(uv.x*16.,uv.y*9.,2.))-.5)*.4;`,
  build(k, M) {
    const R = rng(12), mats = { pink: M.pink, white: M.white, heart: M.heart, gold: M.gold, stem: M.bark }, gy = -.62, gx = -.18;
    k.part(M.stone).slab([0, -.88, 0], [2.16, .18, 1.20], .20, { bev: .03 }); k.part(M.stone).slab([-.02, -.72, -.02], [1.88, .16, .98], .20, { bev: .03 }); k.part(M.moss).slab([.52, -.628, -.18], [.78, .035, .56], .24, { bev: .015 }); k.part(M.moss).slab([-.76, -.63, .22], [.26, .03, .30], .12, { bev: .012 });
    for (const [x, z, w, d] of [[gx, .20, .44, .24], [gx + .03, -.10, .40, .22], [gx - .02, .48, .50, .20]]) k.part(M.stone).slab([x, z > .45 ? -.755 : -.625, z], [w, z > .45 ? .11 : .05, d], .05, { bev: .012 });
    // gate: two posts leaning in, tie beam, two top beams that rise at the ends
    const G = (x, y, z) => [gx + x, y, z]; for (const s of [-1, 1]) { k.part(M.dark).cyl(G(s * .53, gy - .03, 0), 'y', .105, .13); k.part(M.red).tube(k.path([G(s * .53, gy + .08, 0), G(s * .50, .1, 0), G(s * .465, .84, 0)]), () => .066, { n: 6, bn: 2, rad: 20, brad: 6 }); k.part(M.red).box(G(s * .55, .52, 0), [.05, .13, .10]); }
    k.part(M.red).box(G(0, .52, 0), [1.36, .10, .072]); k.part(M.red).box(G(0, .69, 0), [.085, .24, .06]); k.part(M.gold).box(G(0, .69, .036), [.052, .16, .012]);
    const beam = (m, y, w, h, d, c) => { k.part(m); const n = k.blocks ? 8 : 30, P = (i, a, b) => { const x = (i / n * 2 - 1); return G(x * (w + (a > 0 ? .035 : 0)), y + c * x * x * Math.abs(x) + a * h / 2, b * d / 2); }; for (let i = 0; i < n; i++) for (const [a, b, e, f] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]]) k.quad(P(i, a, b), P(i + 1, a, b), P(i + 1, e, f), P(i, e, f)); for (const i of [0, n]) k.quad(P(i, -1, 1), P(i, -1, -1), P(i, 1, -1), P(i, 1, 1)); };
    beam(M.red, .855, .74, .09, .13, .07); beam(M.dark, .935, .84, .08, .19, .10);
    // rope with folded paper
    const rp = k.path([G(-.47, .44, .075), G(-.24, .375, .085), G(0, .35, .09), G(.24, .375, .085), G(.47, .44, .075)]); k.part(M.rope).tube(rp, t => .020 + .020 * Math.sin(Math.PI * t), { n: 24, bn: 8, rad: 8 });
    for (const t of [.18, .39, .61, .82]) { const o = V.add(rp.p(t), [0, -.02, .012]); k.hang(o, () => { k.part(M.paper); for (let i = 0; i < 3; i++) { const x = (i - 1) * .034, y = -.058 * i; k.quad(V.add(o, [x - .032, y - .085, .004 * i]), V.add(o, [x + .032, y - .070, .004 * i]), V.add(o, [x + .032, y, .004 * i]), V.add(o, [x - .032, y - .015, .004 * i])); } }); }
    // tree
    const br = (pts, r0, r1, o) => { const p = k.path(pts); k.part(M.bark).tube(p, t => r0 + (r1 - r0) * t, { knots: .16, solid: true, ...o }); return p; };
    const t0 = br([[.66, -.66, -.24], [.72, -.35, -.26], [.60, .05, -.22], [.70, .48, -.24], [.58, .86, -.18], [.36, 1.16, -.08]], .085, .026, { n: 40, bn: 11, rad: 9 });
    const b1 = br([t0.p(.52), [.88, .66, -.14], [1.02, .92, -.06]], .040, .014, { n: 18, bn: 5 }), b2 = br([t0.p(.70), [.42, .98, .04], [.14, 1.16, .14], [-.12, 1.20, .18]], .034, .012, { n: 22, bn: 6 }), b3 = br([t0.p(.78), [.76, 1.10, -.22], [.86, 1.30, -.20]], .030, .012, { n: 16, bn: 5 }), b4 = br([t0.p(.42), [.50, .42, .02], [.52, .60, .16]], .028, .012, { n: 14, bn: 4 });
    const many = (p, n, s) => k.flowers(p, Array.from({ length: n }, (_, i) => { const bud = i % 6 === 5; return [.30 + .70 * (i + .5) / n, i * 2.4 + 1, .10 + .05 * (i % 3), bud ? .10 : s * (.85 + .3 * R()), bud ? 0 : 1, i % 3 === 1 ? 1 : 0]; }), R, mats);
    many(b1, 9, .26); many(b2, 12, .26); many(b3, 9, .26); many(b4, 7, .23); many(t0, 0, .2); k.flowers(t0, [[.80, 2, .10, .26, 1, 0], [.88, 4, .10, .28, 1, 1], [.95, .6, .10, .26, 1, 0], [1, 3, .07, .28, 1, 0], [.66, 5, .11, .24, 1, 1]], R, mats);
    for (const x of [-.8, -.4, 0, .4, .8]) k.solid([[x, -.85, .2], [x, -.85, -.2]], .22);
  },
});

// 写真機: a film camera, no maker: plum leather, satin metal. It focuses, the blades close for a moment, the lever winds on.
OBJECTS.push({
  id: 'camera', name: '写真機', en: 'film camera',
  center: [0, .02, .12], fit: [1.28, .98], radius: 1.6, yaw: 0, pitch: 0, petal: .8,
  views: [
    { k: '全', en: 'whole', at: [0, .02, .12], zoom: 1, yaw: -.5, pitch: .24 }, { k: '玉', en: 'lens', at: [0, -.06, .7], zoom: 2.1, yaw: -.2, pitch: .08 },
    { k: '上', en: 'top plate', at: [-.35, .5, 0], zoom: 1.9, yaw: -.35, pitch: .85 }, { k: '窓', en: 'viewfinder', at: [0, .5, -.3], zoom: 2, yaw: 2.7, pitch: .15 }, { k: '革', en: 'leather', at: [.75, 0, .3], zoom: 2.3, yaw: -.75, pitch: .15 },
  ],
  ramps: { leather: ['#2c1422', '#4c2237', '#753a53', '#a05a74', '#d79bab'], metal: ['#4c4558', '#7d7488', '#b3a9b8', '#e0d8e0', '#ffffff'], black: ['#14111b', '#262231', '#3f394e', '#665e78', '#aaa2ba'], blade: ['#1d1624', '#332839', '#54445a', '#7e6b80', '#b8a6b8'], hole: ['#08060b', '#0c0a10', '#120e17', '#1a1520', '#2a2233'], glint: ['#8b7ba8', '#b3a2cc', '#d9cbe8', '#f4ecfb', '#ffffff'], mark: ['#9a8f9e', '#c4bac6', '#e9e2e8', '#ffffff', '#ffffff'], gold: ['#4d2212', '#92500f', '#d6921f', '#f7c94f', '#fff4b8'], pink: ['#74264d', '#b94a78', '#ee86a6', '#ffb7c5', '#ffe6ea'], white: ['#8a4469', '#d1809f', '#ffbccb', '#ffe0e6', '#ffffff'] },
  gloss: { metal: .8, gold: 1, black: .4 },
  sweep: p => (p[0] + 1.1) / 2.2,
  surface: `
    if(m==leather) l+=(vnoise(vec3(uv*34.,1.))-.5)*.30;
    else if(m==black&&uv.y<8.){ if(uv.x<3.2&&uv.y>.0&&fract(uv.x*17.)<.36) l-=.14; }`,
  move(f, set) {
    const w = (a, b, c, d) => f < a || f > d ? 0 : f < b ? ease((f - a) / (b - a)) : f < c ? 1 : 1 - ease((f - c) / (d - c)), out = w(.04, .24, .80, .97) - .35 * w(.26, .32, .34, .40), shut = w(.46, .485, .52, .56);
    set(0, 0, 0, .13 * out, 1.1 * out); set(9, 0, 0, .13 * out, 0); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; set(1 + i, Math.sin(a) * -.165 * shut, Math.cos(a) * -.165 * shut, .13 * out, 0); }
    set(7, 0, -.035 * w(.42, .455, .50, .54), 0, 0); set(8, 0, 0, 0, -1.5 * w(.60, .68, .70, .78));
  },
  build(k, M) {
    const L = [0, -.07];
    k.part(M.metal).slab([0, -.52, 0], [2.10, .10, .60], .16); k.part(M.leather).slab([0, -.10, 0], [2.08, .76, .58], .15, { bev: .001 }); k.part(M.metal).slab([0, .39, 0], [2.10, .24, .60], .16, { bev: .035 });
    k.part(M.metal).slab([0, .635, .02], [.70, .31, .54], .09, { taper: .66, bev: .04 }); k.part(M.black).slab([0, .80, -.02], [.24, .035, .22], .01, { bev: .005 });
    // the finder: a housing out of the back of the hump, a soft rubber cup round it, glass set deep inside. Seen from behind, x runs the other way
    const ey = .575, P8 = [[1, -.5], [1, .5], [.74, 1], [-.74, 1], [-1, .5], [-1, -.5], [-.74, -1], [.74, -1]], rr = (w, h) => u => { if (k.blocks) { const [x, y] = P8[Math.round(u * 8) % 8]; return [w * x, h * y]; } const a = u * 6.283185307, c = Math.cos(a), s = Math.sin(a), q = Math.pow(Math.pow(Math.abs(c), 4) + Math.pow(Math.abs(s), 4), -.25); return [w * c * q, h * s * q]; };
    const wall = (A, za, B, zb, w = 1.2, h = .1) => k.sheet((u, v) => { const a = A(u), b = B(u); return [a[0] + (b[0] - a[0]) * v, ey + a[1] + (b[1] - a[1]) * v, za + (zb - za) * v]; }, k.blocks ? 8 : 44, 1, { w, h, wrap: true, flat: true });
    k.part(M.metal); wall(rr(.27, .155), -.18, rr(.25, .14), -.35); wall(rr(.25, .14), -.35, rr(.10, .05), -.35);
    k.part(M.black); wall(rr(.205, .112), -.34, rr(.235, .138), -.45, 3.3); wall(rr(.235, .138), -.45, rr(.150, .078), -.45, 3.3, .09); wall(rr(.150, .078), -.45, rr(.135, .066), -.37, 3.3);
    k.part(M.hole); wall(rr(.136, .067), -.372, rr(.001, .001), -.372); k.part(M.glint).quad([.085, ey + .046, -.375], [.03, ey + .046, -.375], [-.005, ey - .012, -.375], [.05, ey - .012, -.375]);
    k.part(M.black).cyl([-.335, ey - .01, -.325], 'z', .042, .09, { seg: 20, bseg: 8 }); // the small wheel that sets it to the eye
    // the back: a door with its seam, a rest for the thumb
    k.part(M.black); for (const y of [.262, -.462]) k.box([0, y, -.292], [1.90, .016, .012]); for (const x of [-.95, .95]) k.box([x, -.10, -.290], [.016, .74, .012]);
    k.part(M.black).slab([-.72, .13, -.30], [.26, .15, .07], .03, { bev: .02, taper: .9 });
    k.part(M.metal).cyl([L[0], L[1], .28], 'z', .50, .09); k.part(M.black).cyl([L[0], L[1], .37], 'z', .455, .12); k.part(M.mark).cyl([L[0], L[1], .47], 'z', .46, .022); k.part(M.hole).cyl([L[0], L[1], .49], 'z', .40, .06);
    k.move(0, [L[0], L[1], 0], 2, () => {
      k.part(M.black).cyl([L[0], L[1], .44], 'z', .48, .17, { hole: .40 }); k.part(M.metal).cyl([L[0], L[1], .61], 'z', .43, .15, { hole: .36 }); k.part(M.black).cyl([L[0], L[1], .74], 'z', .44, .045, { hole: .30 });
      for (let i = 0; i < 9; i++) { const a = -1.2 + i * .3; k.part(i === 4 ? M.pink : M.mark).box([L[0] + .435 * Math.sin(a), L[1] + .435 * Math.cos(a), .69], [.018, .018, i % 2 ? .05 : .085]); }
    });
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, d = [Math.sin(a), Math.cos(a)], t = [d[1], -d[0]], z = .62 + i * .004, P = (r, s) => [L[0] + d[0] * r + t[0] * s, L[1] + d[1] * r + t[1] * s, z]; k.move(1 + i, [0, 0, 0], 2, () => k.part(M.blade).quad(P(.25, -.19), P(.45, -.11), P(.45, .11), P(.25, .19))); }
    k.move(0, [L[0], L[1], 0], 2, () => { k.part(M.hole).cyl([L[0], L[1], .54], 'z', .38, .05); });
    // light on the glass: two arcs, they stay where the light is
    const arc = (r0, r1, a0, a1, z) => { k.part(M.glint); const n = k.blocks ? 3 : 14; for (let i = 0; i < n; i++) { const p = (r, j) => { const a = a0 + (a1 - a0) * j / n; return [L[0] + r * Math.sin(a), L[1] + r * Math.cos(a), z]; }, e = j => Math.sin(Math.PI * j / n) * (r1 - r0) / 2, m = (r0 + r1) / 2; k.quad(p(m - e(i), i), p(m - e(i + 1), i + 1), p(m + e(i + 1), i + 1), p(m + e(i), i)); } };
    k.move(9, [0, 0, 0], 2, () => { arc(.17, .235, -1.35, -.25, .70); arc(.20, .235, 1.9, 2.6, .70); });
    // top plate: release, dial, lever, rewind knob
    k.part(M.metal).cyl([-.74, .51, .06], 'y', .135, .035); k.move(7, [0, 0, 0], 0, () => k.part(M.pink).cyl([-.74, .54, .06], 'y', .075, .065));
    k.move(10, [-.45, .51, 0], 1, () => { k.part(M.black).cyl([-.45, .51, .0], 'y', .125, .075); k.part(M.metal).cyl([-.45, .585, .0], 'y', .105, .012); k.part(M.pink).box([-.45, .60, .075], [.018, .012, .05]); });
    k.move(8, [-.74, .53, .06], 1, () => { k.part(M.metal).box([-.86, .565, -.13], [.075, .022, .32], [[.85, 0, .53], [0, 1, 0], [-.53, 0, .85]]); k.part(M.black).slab([-.945, .57, -.27], [.10, .05, .10], .03); });
    k.move(11, [.74, .51, 0], 1, () => { k.part(M.black).cyl([.74, .51, 0], 'y', .15, .09); k.part(M.metal).cyl([.74, .60, 0], 'y', .13, .03); k.part(M.metal).box([.78, .645, 0], [.20, .02, .045]); k.part(M.black).cyl([.86, .65, 0], 'y', .03, .05); });
    k.move(12, [-.66, .06, 0], 2, () => { k.part(M.metal).cyl([-.66, .06, .29], 'z', .075, .035); k.part(M.metal).box([-.66, -.03, .335], [.045, .20, .022]); }); k.part(M.pink).cyl([.72, .18, .29], 'z', .032, .02);
    for (const s of [-1, 1]) { k.part(M.metal).box([s * 1.06, .30, 0], [.06, .05, .05]); k.move(s < 0 ? 13 : 14, [s * 1.115, .325, 0], 0, () => k.part(M.gold).tube(k.path([0, 1, 2, 3, 4, 5, 6].map(i => [s * 1.115, .27 + .062 * Math.cos(i * 1.0472), .062 * Math.sin(i * 1.0472)])), () => .011, { n: 14, bn: 6, rad: 5 })); }
    for (const x of [-.8, -.4, .4, .8]) k.solid([[x, -.1, 0], [x, .3, 0]], .33); k.solid([[0, -.07, .5]], .5); k.solid([[0, .62, 0]], .32);
  },
});

// 甲冑: an armour seated on its chest. Every row of plates comes from one rule (lames); the cords are drawn by the
// shader, white at the shoulders and deep cherry at the hem.
OBJECTS.push({
  id: 'armour', name: '甲冑', en: 'armour',
  center: [0, 1.46, 0], fit: [1.12, 1.80], radius: 2.2, yaw: 0, pitch: 0,
  views: [
    { k: '全', en: 'whole', at: [0, 1.46, 0], zoom: 1, yaw: -.42, pitch: .1 },
    { k: '面', en: 'mask', at: [0, 2.36, .15], zoom: 3, yaw: -.3, pitch: .02 },
    { k: '兜', en: 'helmet', at: [0, 2.6, 0], zoom: 2.2, yaw: .6, pitch: .3 },
    { k: '威', en: 'lacing', at: [-.45, 1.45, .3], zoom: 2.6, yaw: .75, pitch: .1 },
    { k: '背', en: 'back', at: [0, 1.6, 0], zoom: 1.3, yaw: 2.75, pitch: .12 },
  ],
  ramps: {
    lace0: ['#7a5266', '#b98a9a', '#e6c3c6', '#fdeeea', '#ffffff'], lace1: ['#74385a', '#b56b88', '#ef9fb2', '#ffc9d2', '#fff0f0'], lace2: ['#5d1c42', '#9c3a66', '#d8628a', '#f793ac', '#ffd3da'], lace3: ['#3c1030', '#6d1d47', '#a5305c', '#d1506f', '#f79aa4'],
    lac: ['#0c0b12', '#1a1926', '#302f44', '#55546f', '#b9bcd2'], iron: ['#0d0f15', '#1f2431', '#394154', '#5f6b80', '#b4c0cd'], gold: ['#4d2212', '#92500f', '#d6921f', '#f7c94f', '#fff4b8'], mask: ['#1f0a10', '#43131c', '#74232a', '#a53c39', '#e88a72'],
    voidd: ['#15131f', '#211e2e', '#302c42', '#443f5a', '#5f5978'], cloth: ['#10131f', '#1f2740', '#36426a', '#566697', '#93a2c6'], cord: ['#4a1832', '#87304f', '#c24d70', '#ea8095', '#ffcdd2'], hair: ['#5b5560', '#928a92', '#c6bfc2', '#ebe6e4', '#ffffff'],
    wood: ['#150e12', '#2b1b1f', '#4a2e2d', '#71493f', '#a77659'], pink: ['#74264d', '#b94a78', '#ee86a6', '#ffb7c5', '#ffe6ea'], white: ['#8a4469', '#d1809f', '#ffbccb', '#ffe0e6', '#ffffff'], heart: ['#5c1638', '#8f2450', '#c23c67', '#e2607f', '#ff9aa9'],
  },
  gloss: { lac: 1, iron: .8, gold: 1, mask: .8 },
  sweep: p => (p[1] + .1) / 3.3,
  // a plate row: uv.y 0 at its lower edge, .16 at the top; lacquer teeth below, cords above
  surface: `
    if(m<=lace3){ float f=uv.y/.16;
#if STYLE==1
      const float P=.104;
#else
      const float P=.052;
#endif
      float c=fract(uv.x/P);
      if(f<.31){ m=f<.075?gold:lac; if(c<.2) l-=.14; else l+=.05; 
#if STYLE==1
        l-=.34;
#endif
      }
      else { if(f<.38) l-=.12; if(c<.2) l-=.30; else l+=.09*sign(fract(abs(c-.6)*1.3+f*4.)-.5)+.03; } }
    else if(m==cloth) { vec2 g=fract(uv/vec2(.06,.06)+vec2(floor(uv.y/.06)*.5,0.)); if(abs(g.x-.5)+abs(g.y-.5)<.22) l+=.26; }
    else if(m==mask) l+=(vnoise(vec3(uv*9.,2.))-.5)*.12;
    else if(m==iron) l+=(vnoise(vec3(uv*14.,5.))-.5)*.16;
    else if(m==wood) l+=(vnoise(vec3(uv.x*5.,uv.y*34.,2.))-.5)*.28;`,
  build(k, M) {
    const el = (a, rx, rz, y) => [rx * Math.sin(a), y, rz * Math.cos(a)], tone = t => [M.lace0, M.lace1, M.lace2, M.lace3][Math.min(3, Math.floor(t * 4))];
    // P(u, t, out): u across, t 0 top .. 1 hem, out = lift off the body. n rows, each lapping over the next
    const lames = (P, n, w, tn, nu = 16) => { for (let i = 0; i < n; i++) k.part(tn(i / Math.max(1, n - 1))).sheet((u, v) => { const t0 = i / n, t1 = (i + 1.2) / n; return P(u, t1 + (t0 - t1) * v, .034 * (1 - v) + .012 * Math.sin(Math.PI * v)); }, k.blocks ? Math.ceil(nu / 3) : nu, k.blocks ? 1 : 4, { w, h: .16 }); };
    const box = (m, c, s, B) => k.part(m).box(c, s, B), rope = (pts, r = .024, m = M.cord, n = 26) => k.part(m).tube(k.path(pts), () => r, { n, bn: Math.ceil(n / 3), rad: 7 });
    // chest and board it sits on
    box(M.wood, [0, -.04, .06], [1.5, .07, 1.15]); box(M.lac, [0, .30, -.08], [.80, .60, .54]); box(M.gold, [0, .03, -.08], [.82, .025, .56]); for (const x of [-.40, .40]) for (const z of [-.35, .19]) box(M.gold, [x, .30, z], [.03, .58, .03]);
    // shin guards
    for (const s of [-1, 1]) { const c = [s * .25, 0, .42]; k.part(M.iron).sheet((u, v) => { const a = (u - .5) * 3.7, r = .115 + .025 * Math.sin(v * 2.6); return V.add(c, el(a, r, r * 1.1, .02 + .56 * v)); }, k.blocks ? 5 : 18, k.blocks ? 2 : 8, { w: .5, h: .56 });
      for (const a of [-1.1, -.37, .37, 1.1]) k.part(M.gold).seam((u, v) => { const r = .117 + .025 * Math.sin(v * 2.6); return V.add(c, el(u, r, r * 1.1, .02 + .56 * v)); }, [[a, .04], [a, .96]], .008, { n: 6, taper: 1 });
      for (const y of [.16, .42]) rope(Array.from({ length: 9 }, (_, i) => V.add(c, el(i / 8 * 6.283, .142, .155, y))), .014, M.cord, 20); box(M.wood, V.add(c, [0, .0, .03]), [.24, .035, .34]); }
    // skirt: seven hanging panels
    for (let i = 0; i < 7; i++) { const ac = i / 7 * 6.28318, hw = .385; lames((u, t, o) => el(ac + (u - .5) * 2 * hw, .47 + .23 * t + o, .37 + .24 * t + o, 1.04 - .60 * t), 5, .52, t => tone(.3 + .7 * t), 8); }
    // body
    lames((u, t, o) => el(u * 6.28318 + 3.1416, .435 + .055 * Math.sin((1 - t) * 2.5) + o, .335 + .055 * Math.sin((1 - t) * 2.5) + o, 1.66 - .62 * t), 5, 2.6, t => tone(.25 + .45 * t), 44);
    for (const s of [0, 1]) k.part(M.lac).sheet((u, v) => { const a = (u - .5) * (1.75 - .5 * v) + s * 3.1416; return el(a, .47 - .03 * v, .375 - .05 * v, 1.62 + .24 * v - .05 * Math.cos((u - .5) * 6.28) * v); }, k.blocks ? 5 : 18, k.blocks ? 1 : 5, { w: .7, h: .24 }), k.part(M.gold).seam((u, v) => { const a = (u - .5) * (1.75 - .5 * v) + s * 3.1416; return el(a, .472 - .03 * v, .377 - .05 * v, 1.62 + .24 * v - .05 * Math.cos((u - .5) * 6.28) * v); }, [[.02, .97], [.25, .97], [.5, .97], [.75, .97], [.98, .97]], .014, { n: 5, taper: 1 });
    k.part(M.voidd).loft(t => [[0, 1.0 + t * .84, 0], [1, 0, 0], [0, 0, 1]], t => u => [(.40 - .12 * t) * Math.sin(u * 6.28318), (.30 - .08 * t) * Math.cos(u * 6.28318)], { n: 4, bn: 2, len: .8 });
    for (const s of [-1, 1]) { k.part(M.lac).tube(k.path([[s * .27, 1.80, .30], [s * .30, 1.96, .12], [s * .30, 1.97, -.12], [s * .27, 1.80, -.30]]), () => .062, { n: 14, bn: 5 }); rope([[s * .27, 1.80, .34], [s * .22, 1.72, .38], [s * .27, 1.66, .39]], .018, M.cord, 8); }
    // waist cord with a knot
    rope(Array.from({ length: 17 }, (_, i) => el(i / 16 * 6.28318, .50, .405, 1.085)), .03, M.cord, 48); for (const s of [-1, 1]) { rope([[0, 1.085, .43], [s * .10, 1.15, .47], [s * .17, 1.08, .47], [s * .08, 1.05, .46], [0, 1.085, .44]], .02, M.cord, 18); rope([[s * .015, 1.07, .45], [s * .05, .95, .50], [s * .045, .80, .56]], .018, M.cord, 10); }
    // arms: cloth sleeves, iron splints
    for (const s of [-1, 1]) { const p = k.path([[s * .42, 1.78, 0], [s * .60, 1.52, .02], [s * .66, 1.22, .14], [s * .52, 1.02, .40], [s * .36, .96, .55]]); k.part(M.cloth).tube(p, t => .115 - .035 * t, { n: 24, bn: 8, rad: 12, brad: 6 });
      for (let j = -1; j <= 1; j++) k.part(M.iron).tube(k.path([.56, .66, .76, .86].map(t => { const d = basis(p.d(t)), a = p.p(t); return V.add(a, V.add([s * .05 * Math.abs(1 - Math.abs(j)) , .085 - .03 * Math.abs(j), 0], V.mul(d[0], j * .055))); })), () => .02, { n: 8, bn: 3, rad: 6 });
      k.part(M.iron).box(V.add(p.p(.995), [0, .03, .03]), [.13, .05, .15]); rope(Array.from({ length: 7 }, (_, i) => { const a = i / 6 * 6.283, d = basis(p.d(.88)); return V.add(p.p(.88), V.add(V.mul(d[0], .098 * Math.cos(a)), V.mul(d[1], .098 * Math.sin(a)))); }), .014, M.cord, 16); }
    // shoulder shields
    for (const s of [-1, 1]) { const Q = (u, t, o) => { const b = 1 - Math.pow(2 * u - 1, 2); return [s * (.60 + .20 * t + .075 * b + o), 1.90 - .80 * t, (u - .5) * .70 * (s) ]; };
      lames((u, t, o) => Q(u, .1 + .9 * t, o), 6, .72, t => tone(t * .9), 14); k.part(M.lac).sheet((u, v) => Q(u, .13 - .15 * v, .03 - .02 * v), k.blocks ? 5 : 14, 1, { w: .7, h: .12 }); k.part(M.gold).seam((u, v) => Q(u, .13 - .15 * v, .032 - .02 * v), [[.01, .95], [.3, .95], [.7, .95], [.99, .95]], .013, { n: 6, taper: 1 });
      rope([[s * .57, 1.92, .1], [s * .44, 2.0, .06], [s * .30, 1.99, .0]], .02, M.cord, 10); rope([[s * .57, 1.92, -.1], [s * .44, 2.0, -.06], [s * .30, 1.99, -.0]], .02, M.cord, 10); }
    // throat, head, mask
    lames((u, t, o) => el((u - .5) * 2.7, .19 + .13 * t + o, .22 + .13 * t + o, 2.16 - .24 * t), 3, .6, t => tone(.1 + .5 * t), 12);
    k.part(M.voidd).loft(t => [[0, 1.85 + t * .85, -.01], [1, 0, 0], [0, 0, 1]], t => { const r = t < .3 ? .13 : .13 + .075 * Math.sin((t - .3) * 3.2); return u => [r * Math.sin(u * 6.28318), r * 1.12 * Math.cos(u * 6.28318)]; }, { n: 12, bn: 4, len: .8 });
    const F = (u, v) => { const a = (u - .5) * 2.9, c = Math.exp(-Math.pow((u - .5) * 13, 2)), ck = Math.exp(-Math.pow((Math.abs(u - .5) - .2) * 11, 2)), r = .205 - .035 * Math.pow(1 - v, 2) + .075 * c * Math.exp(-Math.pow((v - .80) * 5, 2)) + .03 * ck * Math.exp(-Math.pow((v - .72) * 5, 2)) + .035 * c * Math.exp(-Math.pow((v - .06) * 7, 2)) - .02 * Math.exp(-Math.pow((v - .40) * 9, 2) - Math.pow((u - .5) * 6, 2));
      return el(a, r * .93, r * 1.1, 2.10 + .235 * v - .05 * Math.pow(Math.abs(u - .5) * 2, 2) * (v > .8 ? -1 : 0) + .02 * c * (v > .9 ? 1 : 0)); };
    k.part(M.mask).sheet(F, k.blocks ? 9 : 40, k.blocks ? 5 : 26, { w: .6, h: .3 });
    const L = (p, o = .008) => { const q = F(...p); return V.mad(q, V.norm([q[0], 0, q[2]]), o); };
    k.part(M.voidd).seam((u, v) => L([u, v], .004), [[.39, .37], [.45, .43], [.5, .42], [.55, .43], [.61, .37]], .024, { n: 5, taper: 1, lift: .25 }); k.part(M.gold); for (const u of [.435, .47, .5, .53, .565]) k.box(L([u, .445], .018), [.018, .02, .014]);
    for (const s of [-1, 1]) { rope([L([.5 + s * .02, .56], .012), L([.5 + s * .09, .53], .035), L([.5 + s * .17, .44], .06), L([.5 + s * .21, .30], .07)], .014, M.hair, 14); rope([L([.5 + s * .015, .55], .02), L([.5 + s * .08, .50], .045), L([.5 + s * .14, .40], .06)], .011, M.hair, 10); k.part(M.mask).seam((u, v) => L([u, v], .0), [[.5 + s * .10, .60], [.5 + s * .17, .74], [.5 + s * .25, .78]], .012, { n: 5, lift: .8 });
      rope([L([.5 + s * .4, .5], .0), [s * .16, 2.12, .13], [s * .05, 2.05, .20], [0, 2.03, .24]], .016, M.cord, 14); }
    rope([[0, 2.03, .26], [.02, 1.95, .34], [-.01, 1.86, .40]], .02, M.cord, 8);
    // helmet: a ridged bowl
    const HB = (u, v, o = 0) => { const a = u * 6.28318, t = v * 1.5, r = Math.cos(t); return [(.292 + o) * r * Math.sin(a), 2.47 + (.30 + o) * Math.sin(t), (.335 + o) * r * Math.cos(a) - .01]; };
    k.part(M.iron).sheet((u, v) => HB(u, v), k.blocks ? 12 : 64, k.blocks ? 4 : 16, { w: 1.9, h: .46, wrap: true }); const ribs = k.blocks ? 12 : 24; for (let i = 0; i < ribs; i++) k.part(i % 6 ? M.iron : M.gold).seam((u, v) => HB(u, v, .001), [[i / ribs, .02], [i / ribs, .5], [i / ribs, .93]], .0085, { n: k.blocks ? 2 : 6, taper: .5, lift: .9 });
    k.part(M.gold).loft(t => [[0, 2.755 + t * .06, -.01], [1, 0, 0], [0, 0, 1]], t => u => [(.062 - .022 * t) * Math.sin(u * 6.28318), (.062 - .022 * t) * Math.cos(u * 6.28318)], { n: 3, bn: 1, len: .06 }); k.part(M.gold).loft(t => [[0, 2.455 + t * .035, -.01], [1, 0, 0], [0, 0, 1]], () => u => [.302 * Math.sin(u * 6.28318), .345 * Math.cos(u * 6.28318)], { n: 1, bn: 1, nu: 48, bu: 12, len: .04 });
    const br = (u, v, o = 0) => { const a = (u - .5) * 2.3; return el(a, .30 + .10 * v * Math.cos(a) + o, .335 + .15 * v * Math.cos(a) + o, 2.475 - .055 * v + .02 * Math.cos(a * 2) * v); }; k.part(M.lac).sheet((u, v) => br(u, v), k.blocks ? 6 : 24, k.blocks ? 1 : 4, { w: .7, h: .16 }); k.part(M.gold).seam((u, v) => br(u, v), [[0, .98], [.2, .98], [.4, .98], [.6, .98], [.8, .98], [1, .98]], .012, { n: 5, taper: 1 });
    // neck guard and the two turned-back wings
    lames((u, t, o) => { const a = 3.14159 + (u - .5) * 4.05; return el(a, .31 + .25 * t + o, .345 + .22 * t + o, 2.47 - .33 * t); }, 4, 1.7, t => tone(.05 + .6 * t), 36);
    for (const s of [-1, 1]) { const W = (u, v) => [s * (.335 + .10 * v + .06 * u), 2.45 - .15 * v + .015 * Math.sin(u * 3), .20 + .10 * u + .02 * v]; k.part(M.lac).sheet(W, k.blocks ? 2 : 8, k.blocks ? 2 : 6, { w: .16, h: .15 }); k.part(M.gold).seam(W, [[.03, .03], [.97, .03], [.97, .97], [.03, .97]], .010, { n: 5, taper: 1 });
      // horns
      const H = k.path([[s * .045, 2.50, .36], [s * .17, 2.64, .37], [s * .33, 2.86, .33], [s * .40, 3.10, .24], [s * .36, 3.24, .18]]); k.part(M.gold).loft(t => { const d = H.d(t), z = [0, .25, 1], x = V.norm(V.cross(d, z)); return [H.p(t), x, V.norm(V.cross(x, d))]; }, t => { const w = .028 + .045 * Math.sin(Math.PI * Math.min(1, t * .9 + .12)) * (1 - t * .35), q = t > .93 ? (1 - t) / .07 : 1; return [[-w * q - .001, 0], [0, .011], [w * q + .001, 0], [0, -.011]]; }, { n: 26, bn: 7, len: .9 }); }
    k.part(M.gold).box([0, 2.50, .365], [.13, .07, .03]); k.blossom([0, 2.56, .39], [0, .12, 1], .26, { open: 1, mats: [M.white, M.heart, M.gold, M.wood], phase: .5 });
    // the knot on the back
    for (const s of [-1, 1]) rope([[0, 1.62, -.43], [s * .13, 1.72, -.45], [s * .20, 1.60, -.46], [s * .10, 1.55, -.46], [0, 1.62, -.45]], .022, M.cord, 18); rope([[0, 1.84, -.40], [0, 1.62, -.44], [-.03, 1.4, -.45], [-.04, 1.22, -.48]], .02, M.cord, 12); rope([[0, 1.62, -.45], [.03, 1.42, -.46], [.05, 1.2, -.48]], .02, M.cord, 10);
    k.solid([[0, 1.4, 0], [0, 1.15, 0], [0, 1.7, 0]], .52); k.solid([[0, .7, 0], [0, .35, 0]], .6); k.solid([[0, 2.45, 0]], .42); k.solid([[.68, 1.5, 0], [-.68, 1.5, 0]], .3);
  },
});

// 家: a small modern villa at dusk on its own piece of ground: concrete below, dark timber above, light inside, a shallow pool, one cherry tree.
OBJECTS.push({
  id: 'house', name: '家', en: 'house',
  center: [0, .72, 0], fit: [1.84, 1.62], radius: 2.3, yaw: 0, pitch: 0, petal: .62, resting: 10,
  views: [
    { k: '全', en: 'whole', at: [0, .72, 0], zoom: 1, yaw: -.62, pitch: .42 },
    { k: '灯', en: 'light inside', at: [-.3, .5, .3], zoom: 2.3, yaw: -.3, pitch: .1 },
    { k: '水', en: 'pool', at: [.72, .3, .6], zoom: 2.1, yaw: -.75, pitch: .5 },
    { k: '木', en: 'tree', at: [-.95, 1.35, .55], zoom: 2, yaw: .35, pitch: .12 },
    { k: '裏', en: 'back', at: [0, .7, 0], zoom: 1.25, yaw: 2.6, pitch: .32 },
  ],
  ramps: {
    concrete: ['#1b1d2a', '#373a4c', '#5f6276', '#9291a1', '#cdc8cf'], roof: ['#14151f', '#272a38', '#434658', '#6b6c7f', '#a3a0ad'], timber: ['#150e12', '#2b1b1f', '#4a2e2d', '#71493f', '#a77659'],
    frame: ['#08080c', '#111218', '#1d1f28', '#343743', '#6b6e7c'], glow: ['#7a3d28', '#c9773e', '#f7b266', '#ffd896', '#fff3d2'], room: ['#4f2a26', '#8a4b34', '#c97f4c', '#f0b271', '#ffe2ac'], lamp: ['#ffd896', '#ffe9b8', '#fff3d2', '#fffbe8', '#ffffff'],
    deck: ['#1f1518', '#3d2928', '#66453b', '#966a52', '#d9a878'], gravel: ['#16171f', '#2b2d38', '#4a4c58', '#747581', '#aaa8ad'], moss: ['#141a17', '#26332a', '#40533a', '#66774b', '#9da868'], soil: ['#0f0c10', '#1e171b', '#33272a', '#4c3a3a', '#6f5751'],
    water: ['#080a12', '#101625', '#1c2740', '#2f4263', '#8a93b0'], ring: ['#1d2940', '#2f4263', '#4d6a8c', '#7898b4', '#b5d2e2'], bark: ['#1e1118', '#3b2129', '#603a36', '#8a5b47', '#ba8c69'],
    pink: ['#74264d', '#b94a78', '#ee86a6', '#ffb7c5', '#ffe6ea'], white: ['#8a4469', '#d1809f', '#ffbccb', '#ffe0e6', '#ffffff'], heart: ['#5c1638', '#8f2450', '#c23c67', '#e2607f', '#ff9aa9'], gold: ['#4d2212', '#92500f', '#d6921f', '#f7c94f', '#fff4b8'], leaf: ['#2c2320', '#5a4a2a', '#8b8440', '#b7bd63', '#e6eaa6'],
  },
  gloss: { frame: .6 },
  sweep: p => (p[1] + .3 + (p[0] + 1.3) * .22) / 3.1,
  // ground, deck and pool use the place itself as uv (x, z), so light from the windows can fall on them
  surface: `
    if(m==glow) l+=.52; else if(m==lamp) l+=.9; else if(m==room) l+=.34;
    else if(m==concrete){ vec2 g=abs(fract(uv/vec2(.42,.33))-.5); l+=(vnoise(vec3(uv*5.,2.))-.5)*.16; if(g.x>.488||g.y>.484) l-=.12; }
    else if(m==timber){ float b=floor(uv.x/.062); l+=(h12(vec2(b,3.))-.5)*.16+(vnoise(vec3(uv.x*30.,uv.y*3.,b))-.5)*.12; if(fract(uv.x/.062)<.13) l-=.16; }
    else if(m==deck){ float b=floor(uv.y/.075); l+=(h12(vec2(b,9.))-.5)*.12; if(fract(uv.y/.075)<.14) l-=.2; float w=smoothstep(-.98,-.8,uv.x)*(1.-smoothstep(.30,.55,uv.x)); l+=.42*w*(1.-smoothstep(.22,.78,uv.y)); }
    else if(m==gravel){ float d=length(uv-vec2(-.98,.72)); if(d<.40+.05*vnoise(vec3(uv*6.,1.))) { m=moss; l+=(vnoise(vec3(uv*14.,4.))-.5)*.4; } else { float r=d<.86?d:uv.y; l+=.07*sin(r*82.)+(vnoise(vec3(uv*30.,4.))-.5)*.12-.05; } }
    else if(m==roof) l+=(vnoise(vec3(uv*20.,4.))-.5)*.10-.16;
    else if(m==soil) l+=(vnoise(vec3(uv.x*5.,uv.y*22.,4.))-.5)*.5;
    else if(m==water){ l-=.36; if(ripples(uv)>.3) m=ring; else { float s=sin(uv.y*70.+3.*vnoise(vec3(uv*7.,1.))); if(s>.55+1.1*abs(uv.x-.78)&&uv.y<.62) { m=room; l+=.4; } } }
    else if(m==bark) l+=(vnoise(vec3(uv.x*16.,uv.y*9.,2.))-.5)*.42;`,
  water: { y: .035, box: [.5, 1.16, -.02, .98], stem: [9, 9, 0], start: [[.8, .7, 1, 9], [1.0, .3, 3.6, 16], [.66, .45, 5, 3]] },
  boxes: [[-1.02, .56, -.78, .24, .80], [-.40, 1.22, -.62, .42, 1.50]],
  // roofs and ground: petals lie there a while
  roof(q) {
    const [x, y, z] = q; if (Math.abs(x) > 1.33 || Math.abs(z) > 1.08) return null; let h = 0, stay = true;
    for (const b of this.boxes) if (x > b[0] && x < b[1] && z > b[2] && z < b[3] && y > b[4] - .14) h = Math.max(h, b[4]); if (!h && inside(this.water, q) > -.02) return null;
    return { d: y - h - .012, n: [0, 1, 0], down: [0, 0, 0], stay };
  },
  body(q, pad) { for (const b of this.boxes) { const lo = b[4] > 1 ? .8 : 0; if (q[1] > lo && q[1] < b[4] - .05) { const d = [q[0] - b[0] + pad, b[1] + pad - q[0], q[2] - b[2] + pad, b[3] + pad - q[2]], m = Math.min(...d); if (m > 0) { const i = d.indexOf(m); return [i === 0 ? -m : i === 1 ? m : 0, 0, i === 2 ? -m : i === 3 ? m : 0]; } } } return null; },
  build(k, M) {
    const B = (m, x0, x1, y0, y1, z0, z1) => k.part(m).box([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [x1 - x0, y1 - y0, z1 - z0]), flat = (m, x0, x1, z0, z1, y) => k.part(m).sheet((u, v) => [x0 + (x1 - x0) * u, y, z1 + (z0 - z1) * v], k.blocks ? 1 : 6, k.blocks ? 1 : 6, { flat: true, uvf: p => [p[0], p[2]] });
    // the ground
    B(M.soil, -1.34, 1.34, -.24, -.03, -1.09, 1.09); B(M.concrete, -1.36, 1.36, -.05, -.002, -1.11, 1.11); flat(M.gravel, -1.33, 1.33, -1.08, 1.08, 0);
    // pool: a low concrete edge, water just under it
    const [px0, px1, pz0, pz1] = this.water.box, e = .045; B(M.concrete, px0 - e, px1 + e, 0, .055, pz1, pz1 + e); B(M.concrete, px0 - e, px1 + e, 0, .055, pz0 - e, pz0); B(M.concrete, px0 - e, px0, 0, .055, pz0, pz1); B(M.concrete, px1, px1 + e, 0, .055, pz0, pz1); flat(M.water, px0, px1, pz0, pz1, .035);
    // terrace and stepping stones
    B(M.timber, -1.0, .42, .0, .05, .24, .74); flat(M.deck, -1.0, .42, .24, .74, .052); for (const [x, z, s] of [[-.32, .86, .1], [-.16, .99, .09], [.12, .9, .1]]) B(M.concrete, x - s, x + s, 0, .022, z - s * .55, z + s * .55);
    // ground floor: x -.98..52, z -.74..20
    B(M.concrete, -.98, -.90, 0, .74, -.74, .2); B(M.concrete, .44, .52, 0, .74, -.74, .2); B(M.concrete, -.9, .44, 0, .74, -.74, -.66); B(M.concrete, -.9, .44, 0, .06, -.66, .2); B(M.roof, -1.04, .58, .74, .80, -.8, .26); flat(M.roof, -1.0, .54, -.76, .22, .803);
    k.ao = () => .95; B(M.glow, -.89, .43, .06, .74, -.655, -.64); B(M.room, -.897, -.885, .06, .74, -.65, .16); B(M.room, .425, .437, .06, .74, -.65, .16); flat(M.room, -.89, .43, -.64, .19, .064); flat(M.glow, -.89, .43, -.64, .16, .735);
    // inside: a low sofa, a table with a lamp over it, shelves, a stair going up
    B(M.timber, -.78, -.36, .06, .15, -.42, -.22); B(M.timber, -.78, -.36, .15, .25, -.46, -.40); B(M.timber, -.24, .04, .17, .19, -.34, -.12); B(M.frame, -.21, -.19, .06, .17, -.24, -.22); B(M.frame, -.01, .01, .06, .17, -.24, -.22); B(M.frame, -.104, -.096, .52, .74, -.24, -.232); B(M.lamp, -.16, -.04, .46, .52, -.29, -.17);
    for (const y of [.34, .46, .58]) B(M.timber, -.74, -.4, y, y + .018, -.64, -.56); for (const [x, y, h] of [[-.7, .358, .07], [-.65, .358, .09], [-.6, .358, .06], [-.48, .478, .08], [-.54, .478, .06], [-.68, .598, .07]]) B(M.concrete, x, x + .032, y, y + h, -.63, -.58);
    for (let i = 0; i < 7; i++) B(M.timber, .1 + i * .045, .17 + i * .045, .12 + i * .088, .14 + i * .088, -.6, -.38);
    k.ao = () => 1; for (const x of [-.9, -.46, -.02, .42]) B(M.frame, x - .011, x + .013, .06, .74, .165, .19); B(M.frame, -.9, .44, .06, .08, .165, .19); B(M.frame, -.9, .44, .715, .74, .165, .19);
    // upper floor, pushed out over the pool: x -.36..1.18, z -.58..38, y .80..1.44
    const y0 = .8, y1 = 1.42; B(M.timber, -.36, 1.18, y0, y0 + .06, -.58, .38); B(M.timber, -.36, 1.18, y0, y1, -.58, -.52); B(M.timber, -.36, -.30, y0, y1, -.52, .38); B(M.timber, 1.12, 1.18, y0, y0 + .2, -.52, .38); B(M.timber, 1.12, 1.18, y0 + .5, y1, -.52, .38); B(M.timber, 1.12, 1.18, y0 + .2, y0 + .5, -.52, -.2); B(M.timber, 1.12, 1.18, y0 + .2, y0 + .5, .12, .38);
    B(M.roof, -.42, 1.24, y1, y1 + .07, -.64, .44); flat(M.roof, -.38, 1.2, -.6, .4, y1 + .073); B(M.concrete, .5, .86, y1 + .07, y1 + .1, -.36, -.06); B(M.glow, .53, .83, y1 + .095, y1 + .106, -.33, -.09);
    k.ao = () => .95; B(M.glow, -.3, 1.12, y0 + .06, y1, -.515, -.5); B(M.room, -.297, -.285, y0 + .06, y1, -.5, .34); B(M.room, 1.095, 1.115, y0 + .06, y1, -.5, .34); flat(M.room, -.29, 1.11, -.5, .34, y0 + .064); flat(M.glow, -.29, 1.11, -.5, .34, y1 - .004);
    B(M.white, -.14, .3, y0 + .06, y0 + .15, -.4, .05); B(M.timber, -.18, .34, y0 + .06, y0 + .28, -.46, -.41); B(M.pink, .06, .3, y0 + .15, y0 + .165, -.4, .05); B(M.frame, .82, .828, y0 + .06, y0 + .42, -.1, -.092); B(M.lamp, .77, .88, y0 + .42, y0 + .5, -.15, -.04);
    k.ao = () => 1; for (const x of [-.3, .1, .5]) B(M.frame, x - .01, x + .012, y0 + .06, y1, .345, .37); B(M.frame, -.3, 1.12, y0 + .06, y0 + .078, .345, .37); B(M.frame, -.3, 1.12, y1 - .02, y1, .345, .37);
    const n = 13; for (let i = 0; i < n; i++) { const x = .53 + i * .047; B(M.timber, x, x + .02, y0 + .06, y1, .35, .378); } // slats: the light comes through them
    B(M.frame, -.3, .5, y0 + .22, y0 + .232, .378, .39); for (let i = 0; i < 2; i++) B(M.frame, 1.118 + .055, 1.19, y0 + .2, y0 + .5, -.05 + i * .001, -.04);
    // back: a door with a light, two slits
    B(M.timber, .1, .32, 0, .56, -.752, -.735); B(M.lamp, .37, .4, .42, .5, -.77, -.74); B(M.glow, -.8, -.3, .46, .56, -.746, -.735); B(M.glow, -.1, -.03, y0 + .12, y1 - .08, -.588, -.575); B(M.glow, .5, 1.0, y1 - .2, y1 - .1, -.588, -.575); B(M.concrete, .04, .38, 0, .03, -.95, -.78); B(M.concrete, .0, .42, .6, .63, -.93, -.74);
    B(M.glow, -.99, -.975, .3, .56, -.5, -.3);
    // the tree
    const R = rng(8), mats = { pink: M.pink, white: M.white, heart: M.heart, gold: M.gold, stem: M.bark }, T = (pts, r0, r1, n = 16) => { const p = k.path(pts); k.part(M.bark).tube(p, t => r0 + (r1 - r0) * t, { n, bn: 5, knots: .14, solid: true }); return p; };
    const t = T([[-1.0, -.01, .74], [-.96, .3, .7], [-1.05, .62, .74], [-.98, .98, .68], [-1.06, 1.36, .62], [-.98, 1.72, .6]], .058, .014, 30), all = [[t, 12]];
    const br = (u, ...p) => { const b = T([t.p(u), ...p], .026, .008); all.push([b, 9]); return b; };
    const a = br(.5, [-1.2, .98, .84], [-1.36, 1.2, .82]), b = br(.56, [-.76, 1.06, .78], [-.56, 1.22, .9], [-.4, 1.2, 1.0]), c = br(.7, [-.84, 1.36, .44], [-.66, 1.56, .36]), d = br(.76, [-1.22, 1.46, .5], [-1.38, 1.66, .4]), f = br(.66, [-1.06, 1.3, .9], [-.96, 1.46, 1.08]); br(.84, [-.88, 1.68, .74], [-.7, 1.86, .8]);
    for (const [p, n] of all) k.flowers(p, Array.from({ length: n }, (_, i) => { const bud = R() < .12; return [p === t ? .62 + .38 * i / n : .3 + .7 * i / (n - 1), i * 2.4 + R(), .045 + R() * .05, bud ? .07 : .15 + R() * .05, bud ? 0 : .8 + R() * .2, R() < .3]; }), R, mats);
  },
});

// 洋琴: a small upright piano in cherry wood, two octaves; the keys go down softly, one after another. A blossom stands on the lid.
OBJECTS.push({
  id: 'piano', name: '洋琴', en: 'upright piano',
  center: [0, .22, .05], fit: [1.36, 1.24], radius: 1.8, yaw: 0, pitch: 0, petal: .8,
  views: [
    { k: '全', en: 'whole', at: [0, .22, .05], zoom: 1, yaw: -.55, pitch: .26 }, { k: '鍵', en: 'keys', at: [-.1, 0, .3], zoom: 2, yaw: -.3, pitch: .62 },
    { k: '譜', en: 'sheet music', at: [0, .45, .1], zoom: 2.3, yaw: -.12, pitch: .1 }, { k: '花', en: 'flower', at: [.68, 1.2, -.1], zoom: 2.4, yaw: -.3, pitch: .12 },
  ],
  ramps: { wood: ['#30141b', '#54252a', '#83403c', '#b16551', '#e3a882'], panel: ['#26101a', '#431d25', '#6b3334', '#955146', '#cf8f72'], ivory: ['#7d6f80', '#b5a7b0', '#e2d7d8', '#fdf6f0', '#ffffff'], ebony: ['#0f0c14', '#1d1822', '#342c3a', '#574b5c', '#9c8fa2'], paper: ['#8d7f88', '#c0b3b6', '#eae0dc', '#fffaf2', '#ffffff'], ink: ['#3a2a34', '#4a3743', '#5c4753', '#6f5865', '#6f5865'], felt: ['#5c1638', '#8f2450', '#c23c67', '#e2607f', '#ff9aa9'], pot: ['#46506a', '#6f7c98', '#a3b0c4', '#d8e0e8', '#ffffff'], leaf: ['#2c2320', '#5a4a2a', '#8b8440', '#b7bd63', '#e6eaa6'], heart: ['#5c1638', '#8f2450', '#c23c67', '#e2607f', '#ff9aa9'], bark: ['#1e1118', '#3b2129', '#603a36', '#8a5b47', '#ba8c69'], gold: ['#4d2212', '#92500f', '#d6921f', '#f7c94f', '#fff4b8'], pink: ['#74264d', '#b94a78', '#ee86a6', '#ffb7c5', '#ffe6ea'], white: ['#8a4469', '#d1809f', '#ffbccb', '#ffe0e6', '#ffffff'] },
  gloss: { wood: .35, ebony: .7, gold: 1, pot: .6, ivory: .2 },
  sweep: p => (p[0] + 1.2) / 2.4,
  // paper: two pages, .40 by .46 each; uv from the lower left corner
  surface: `
    if(m==wood||m==panel) l+=(vnoise(vec3(uv.x*5.,uv.y*26.,2.))-.5)*.16;
    else if(m==paper){
#if STYLE==1
      vec2 q=vec2(mod(cell.x,8.),cell.y); float t=mod(q.y,3.); // .05 cells: a note or two on every third row
      if(q.x>0.&&q.x<7.&&q.y>0.&&q.y<8.&&t>.5&&h12(vec2(cell.x,floor(q.y/3.)*2.+1.))*2.+1.>t-.2&&h12(vec2(cell.x,floor(q.y/3.)))>.45&&abs(t-1.-step(.5,h12(cell.xx+floor(q.y/3.))))<.5) m=ink;
#else
      float y=fract(uv.y/.115)*.115, x=mod(uv.x,.41); if(x>.035&&x<.375&&uv.y>.03&&uv.y<.44){ float s=y-.022; if(s>-.002&&s<.054&&abs(fract(s/.0125+.5)-.5)*.0125<.0019) m=ink;
      float c=floor(x/.034), r=h12(vec2(c,floor(uv.y/.115)+floor(uv.x/.41)*7.)); vec2 e=vec2(x-(c+.5)*.034,s-.004-.044*r); if(r>.18){ if(length(e*vec2(1.,1.3))<.0092) m=ink; if(abs(e.x-.007)<.0018&&e.y>0.&&e.y<.034) m=ink; } }
#endif
    }`,
  tune: [0, 4, 7, 9, 7, 4, 2, 5, 9, 11, 9, 5, 1, 4, 8, 6],
  move(f, set) {
    const n = this.tune.length, hit = (i, len) => { let x = f * n - i; if (x < -1) x += n; return x < 0 || x > len ? 0 : x < .16 ? ease(x / .16) : x < len - .35 ? 1 : 1 - ease((x - len + .35) / .35); }, on = {};
    this.tune.forEach((w, i) => { on[w] = Math.max(on[w] || 0, hit(i, 1.1)); if (i % 3 === 0) on[14 + (i * 5) % 10] = Math.max(on[14 + (i * 5) % 10] || 0, hit(i, 1.6)); });
    for (const w in on) set(+w, 0, 0, 0, .085 * on[w]);
  },
  build(k, M) {
    const B = (m, c, s, r = .02, o) => k.part(m).slab(c, s, r, { bev: .012, seg: 3, ...o });
    B(M.wood, [0, .12, -.20], [2.16, 1.64, .40]); B(M.wood, [0, .965, -.17], [2.28, .06, .52], .03); B(M.wood, [0, -.70, -.06], [2.24, .10, .72], .03);
    B(M.panel, [0, -.38, .012], [1.84, .44, .04]); B(M.panel, [0, .62, .012], [1.96, .54, .04]); for (const x of [-.62, .62]) B(M.wood, [x, .62, .036], [.62, .40, .02], .01);
    B(M.wood, [0, -.12, .24], [2.20, .11, .56], .03); for (const s of [-1, 1]) { B(M.wood, [s * 1.045, .01, .24], [.11, .17, .54], .04); B(M.wood, [s * 1.0, -.41, .42], [.11, .50, .11], .03); B(M.wood, [s * 1.0, -.68, .20], [.15, .10, .60], .03); }
    B(M.wood, [0, .13, .045], [1.98, .18, .07], .02); k.part(M.felt).box([0, .046, .083], [1.96, .012, .02]);
    // keys: fourteen white, ten black
    const n = 14, w = 1.96 / n, X = i => -.98 + (i + .5) * w; let b = 14;
    for (let i = 0; i < n; i++) k.move(i, [0, 0, .06], 0, () => k.part(M.ivory).box([X(i), -.012, .275], [w * .92, .075, .40]));
    for (let i = 0; i < n - 1; i++) if (![2, 6].includes(i % 7)) { k.move(b++, [0, 0, .06], 0, () => k.part(M.ebony).slab([X(i) + w / 2, .052, .205], [w * .56, .065, .25], .012, { bev: .012, taper: .86, seg: 2 })); }
    // music on its ledge
    B(M.wood, [0, .285, .10], [1.02, .025, .10], .01); const lean = .06, pg = x => { const P = (u, v) => [x + u * .40, .30 + v * .46, .142 - v * lean - .010 * Math.sin(u * 3.14)]; k.part(M.paper).sheet(P, k.blocks ? 2 : 8, 1, { uvf: p => [p[0] + .405, p[1] - .30], flat: k.blocks }); }; pg(-.405); pg(.005);
    [-.13, 0, .13].forEach((x, i) => k.move(24 + i, [x, -.63, .02], 0, () => B(M.gold, [x, -.63, .10], [.07, .022, .20], .025, { bev: .006 })));
    // a small pot with one branch
    const px = .68, pz = -.17; k.part(M.pot).cyl([px, .995, pz], 'y', .07, .10, { r1: .105 }); k.part(M.pot).cyl([px, 1.095, pz], 'y', .105, .07, { r1: .05 }); k.part(M.pot).cyl([px, 1.165, pz], 'y', .045, .04, { r1: .055, hole: .035 });
    const R = rng(8), p = k.path([[px, 1.16, pz], [px + .05, 1.30, pz + .01], [px - .04, 1.42, pz + .03], [px + .10, 1.56, pz + .02]]); k.part(M.bark).tube(p, t => .018 - .009 * t, { n: 14, bn: 5, rad: 6 });
    k.flowers(p, [[.45, 1.2, .06, .21, 1, 0], [.72, 3.6, .06, .23, 1, 1], [.98, .6, .03, .24, 1, 0], [.60, 5.2, .07, .08, 0, 0], [.86, 2.2, .07, .08, 0, 0]], R, { pink: M.pink, white: M.white, heart: M.heart, gold: M.gold, stem: M.bark });
    for (const x of [-.8, -.3, .3, .8]) k.solid([[x, .6, -.2], [x, .1, -.2], [x, -.4, -.15], [x, -.1, .25]], .27);
  },
});

// 風鈴: an iron wind bell on a cherry branch; the paper strip under it moves with the wind.
OBJECTS.push({
  id: 'bell', name: '風鈴', en: 'wind bell',
  center: [0, .05, 0], fit: [1.36, 1.78], radius: 2.2, yaw: 0, pitch: 0,
  views: [
    { k: '全', en: 'whole', at: [0, .05, 0], zoom: 1, yaw: -.3, pitch: .06 },
    { k: '花', en: 'blossom', at: [.62, 1.36, 0], zoom: 2.2, yaw: .1, pitch: .1 },
    { k: '鉄', en: 'iron', at: [0, .45, 0], zoom: 2.3, yaw: .2, pitch: .22 },
    { k: '音', en: 'inside, the clapper', at: [0, .05, 0], zoom: 2, yaw: .6, pitch: -.85 },
    { k: '紙', en: 'paper strip', at: [0, -1.0, 0], zoom: 2.1, yaw: -.15, pitch: 0 },
  ],
  ramps: {
    iron: ['#0b1719', '#173235', '#2a5653', '#4f8a7d', '#bfe8d4'], cord: ['#5a1734', '#98294d', '#cf4b68', '#f0838f', '#ffd0cc'], strip: ['#7a4660', '#b98594', '#e8c0bf', '#fdeae2', '#fffdf8'],
    ink: ['#120d14', '#241a26', '#3c2b3c', '#5c4558', '#9a8294'], gold: ['#4d2212', '#92500f', '#d6921f', '#f7c94f', '#fff4b8'], bark: ['#1e1118', '#3b2129', '#603a36', '#8a5b47', '#ba8c69'],
    pink: ['#74264d', '#b94a78', '#ee86a6', '#ffb7c5', '#ffe6ea'], white: ['#8a4469', '#d1809f', '#ffbccb', '#ffe0e6', '#ffffff'], heart: ['#5c1638', '#8f2450', '#c23c67', '#e2607f', '#ff9aa9'], leaf: ['#2c2320', '#5a4a2a', '#8b8440', '#b7bd63', '#e6eaa6'],
  },
  gloss: { iron: .7, gold: 1 },
  sweep: p => (1.95 - p[1]) / 3.75,
  // strip: uv is the paper, .44 wide and 1.02 long; a bough brushed in ink with three pink marks
  surface: `
    if(m==iron) l+=(vnoise(vec3(sin(uv.x*1.64),cos(uv.x*1.64),uv.y*1.2)*4.)-.5)*.2*smoothstep(uPar.x,uPar.x-.45,uv.y);
    else if(m==strip){ vec2 q=uv; float c=.10+.26*q.y+.035*sin(q.y*11.); float w=.021*(1.15-q.y*.8);
#if STYLE==1
      w=.026;
#endif

      if(q.y>.05&&q.y<.80&&abs(q.x-c)<w) m=ink; float c2=.30-.42*(q.y-.42); if(q.y>.30&&q.y<.52&&abs(q.x-c2+.02)<.010) m=ink;
      for(int i=0;i<3;i++){ vec2 o=i==0?vec2(.31,.80):i==1?vec2(.13,.60):vec2(.30,.40); vec2 d=q-o; float a=atan(d.y,d.x)+float(i); 
#if STYLE==1
        if(abs(d.x)+abs(d.y)<.085) m=length(d)<.03?gold:cord;
#else
        if(length(d)<.062*(.72+.28*cos(a*5.))) m=length(d)<.014?gold:cord;
#endif
      }
      if(q.y>.985||q.y<.02) m=cord; }
    else if(m==bark) l+=(vnoise(vec3(uv.x*16.,uv.y*9.,2.))-.5)*.42;`,
  body(q, pad) { const y = q[1], r = Math.hypot(q[0], q[2]); if (y < .0 || y > .95) return null; const R = (y < .2 ? .61 - y * .33 : y < .42 ? .545 : y < .64 ? .56 - (y - .42) * .32 : Math.max(.05, .48 - (y - .64) * 1.6)) + pad; return r < R ? [q[0] / r * (R - r), 0, q[2] / r * (R - r)] : null; },
  H: [1, 1], params(b) { return [this.H[b], 0, 0, 0]; },
  build(k, M) {
    const R = rng(31), mats = { pink: M.pink, white: M.white, heart: M.heart, gold: M.gold, stem: M.bark }, B = (pts, r0, r1, o) => { const p = k.path(pts); k.part(M.bark).tube(p, t => r0 + (r1 - r0) * t, { knots: .16, solid: true, ...o }); return p; };
    const m = B([[-1.25, 1.02, -.1], [-.8, 1.3, -.02], [-.3, 1.28, .04], [.02, 1.36, 0], [.5, 1.3, -.06], [.86, 1.5, .02], [1.22, 1.46, .1]], .07, .02, { n: 44, bn: 11 });
    const u = B([m.p(.36), [-.32, 1.52, -.12], [-.1, 1.76, -.18]], .03, .012, { n: 16, bn: 4 }), d = B([m.p(.7), [.68, 1.16, .16], [.92, .98, .2]], .028, .012, { n: 16, bn: 4 }), b = B([m.p(.18), [-.98, 1.42, .2], [-.86, 1.62, .36]], .03, .012, { n: 14, bn: 4 });
    k.flowers(m, [[.3, 4.2, .11, .36, 1, 0], [.46, .7, .1, .4, 1, 1], [.6, 2.4, .12, .4, 1, 0], [.8, 4.6, .11, .38, 1, 1], [.9, 1.2, .1, .36, .9, 0], [.99, 3, .05, .3, .75, 0], [.68, 5.6, .13, .13, 0, 0]], R, mats);
    k.flowers(u, [[.6, 1, .1, .38, 1, 0], [.96, 3.4, .06, .34, .85, 1], [.75, 5, .12, .13, 0, 0]], R, mats); k.flowers(d, [[.55, 2, .09, .34, 1, 0], [.96, .6, .05, .28, .8, 0], [.8, 4, .1, .12, 0, 0]], R, mats); k.flowers(b, [[.6, 4, .1, .34, .95, 1], [.96, 1, .05, .3, .8, 0]], R, mats);
    [[m, .54, 1], [u, .4, 3], [d, .4, 5], [m, .24, 2]].forEach(([p, x, a]) => { const q = basis(p.d(x)); k.leaf(p.p(x), V.add(V.add(V.mul(q[0], Math.cos(a)), V.mul(q[1], Math.sin(a))), V.mul(q[2], .7)), .19, M.leaf, R()); });
    // cord round the branch and down to the bell
    for (const x of [-.03, .015, .06]) k.part(M.cord).tube(k.path([0, 1, 2, 3, 4, 5, 6].map(i => { const a = i * 1.0472; return [x, 1.355 + .075 * Math.cos(a), .075 * Math.sin(a)]; })), () => .017, { n: 14, bn: 6, rad: 5 });
    // the bell itself: hangs still here, swings where a finger can reach it (src/play)
    const swing = this.swing ? (id, p, f) => k.swing(id, p, f) : (id, p, f) => f(); swing(0, [0, 1.3, 0], () => {
    k.part(M.cord).tube(k.path([[.015, 1.3, 0], [0, 1.1, 0], [0, .92, 0]]), () => .016, { n: 6, bn: 2, rad: 6 });
    k.part(M.iron).tube(k.path([[-.07, .84, 0], [-.065, .93, 0], [0, .975, 0], [.065, .93, 0], [.07, .84, 0]]), () => .026, { n: 14, bn: 4, rad: 7 });
    const out = [[0, .87], [.12, .865], [.3, .8], [.45, .64], [.52, .42], [.545, .2], [.6, .06], [.61, .02]].reverse(), inn = [[.56, .02], [.5, .2], [.47, .42], [.4, .6], [.26, .73], [0, .78]];
    k.ao = p => p[1] < .8 && Math.hypot(p[0], p[2]) < (p[1] < .06 ? .575 : .51 - Math.max(0, p[1] - .4) * .9) ? .5 : 1; this.H[+k.blocks] = k.part(M.iron).lathe([...inn.reverse(), ...out], { bseg: 10, seg: 64 }).H; k.ao = () => 1;
    // arare: rows of cast points, and a gold line at the shoulder
    for (const [y, r, n, o] of [[.60, .475, 20, 0], [.53, .5, 20, .5], [.46, .515, 20, 0], [.39, .525, 20, .5], [.32, .535, 20, 0]]) for (let i = 0; i < n; i += k.blocks ? 2 : 1) { const a = (i + o) / n * 6.28318, N = V.norm([Math.sin(a), .22, Math.cos(a)]), c = [r * Math.sin(a) * (k.blocks ? .965 : 1), y, r * Math.cos(a) * (k.blocks ? .965 : 1)], q = basis(N);
      if (i === 0) k.part(M.iron); if (k.blocks) k.box(c, [.07, .05, .07], q); else k.sheet((x, v) => { const t = v * 1.5708, e = x * 6.28318; return V.add(c, V.add(V.mul(N, .024 * Math.cos(t)), V.add(V.mul(q[0], .026 * Math.sin(t) * Math.cos(e)), V.mul(q[1], .026 * Math.sin(t) * Math.sin(e))))); }, 6, 3, { flat: false, wrap: true }); }
    const ring = (r, y, w) => k.part(M.gold).lathe([[r - .01, y - w], [r + w, y - w * .6], [r + w, y + w * .6], [r - .01, y + w]], { seg: 56, bseg: 10 }); ring(.548, .2, .014); ring(.432, .672, .014);
    });
    // what the wind moves: clapper, cord, strip
    const hang = this.swing ? k.swing.bind(k, 1) : k.hang.bind(k), strip = this.swing ? f => k.swing(2, [0, -.44, 0], f) : f => f();
    hang([0, .74, 0], () => {
      k.part(M.cord).tube(k.path([[0, .76, 0], [0, .2, 0], [0, -.46, 0]]), () => .011, { n: 8, bn: 3, rad: 5 });
      k.part(M.iron).lathe([[.02, .06], [.15, .07], [.16, .1], [.15, .13], [.02, .15]], { seg: 24, bseg: 8 });
      k.part(M.gold).lathe([[0, -.2], [.035, -.18], [.045, -.14], [.035, -.1], [0, -.08]], { seg: 12, bseg: 4 });
      strip(() => { const w = .44, h = 1.02, S = z => (x, v) => [(x - .5) * w, -.46 - h + v * h, z + .05 * Math.sin((1 - v) * 4.2) * (1 - v) + .02 * Math.sin(x * 3.1)];
      if (k.blocks) { const n = 4; k.part(M.strip); for (let i = 0; i < n; i++) { const v0 = i / n, v1 = (i + 1) / n, z = .02 * Math.sin((1 - v0) * 4.2), y0 = -.46 - h + v0 * h, y1 = y0 + h / n; for (const s of [1, -1]) k.quad([-w / 2, y0, z + s * .014], [w / 2, y0, z + s * .014], [w / 2, y1, z + s * .014], [-w / 2, y1, z + s * .014], [[0, v0 * h], [w, v0 * h], [w, v1 * h], [0, v1 * h]]); k.quad([-w / 2, y0, z - .014], [-w / 2, y0, z + .014], [-w / 2, y1, z + .014], [-w / 2, y1, z - .014], [[.4, .1], [.41, .1], [.41, .2], [.4, .2]]); k.quad([w / 2, y0, z - .014], [w / 2, y0, z + .014], [w / 2, y1, z + .014], [w / 2, y1, z - .014], [[.4, .1], [.41, .1], [.41, .2], [.4, .2]]); } }
      else k.part(M.strip).sheet(S(0), 5, 20, { flat: false, w, h }); });
    });
  },
});

// 行灯: a small floor lantern: dark frame, paper sides lit from inside, a bough painted on the paper.
OBJECTS.push({
  id: 'lantern', name: '行灯', en: 'floor lantern', tiny: true, texel: .06333,
  center: [0, .86, 0], fit: [.72, 1.08], radius: 1.4, yaw: 0, pitch: 0,
  views: [{ k: '全', en: 'whole', at: [0, .86, 0], zoom: 1, yaw: -.6, pitch: .24 }, { k: '紙', en: 'paper', at: [0, .85, .4], zoom: 2, yaw: 0, pitch: .05 }, { k: '火', en: 'flame', at: [0, .8, 0], zoom: 1.7, yaw: -.5, pitch: .95 }],
  ramps: { frame: ['#120c10', '#271a1d', '#432d2c', '#69483f', '#a37a62'], paper: ['#b8643c', '#e8a062', '#ffcf8e', '#ffe8bd', '#fffaea'], ink: ['#3a1f26', '#5b3036', '#84474a', '#a86463', '#d19a90'], petal: ['#a03a52', '#d3607a', '#f28f9f', '#ffb7c0', '#ffe0e2'], flame: ['#ffd896', '#ffe9b8', '#fff3d2', '#fffbe8', '#ffffff'], iron: ['#0d0f15', '#1f2431', '#394154', '#5f6b80', '#b4c0cd'], gold: ['#4d2212', '#92500f', '#d6921f', '#f7c94f', '#fff4b8'], pink: ['#74264d', '#b94a78', '#ee86a6', '#ffb7c5', '#ffe6ea'], white: ['#8a4469', '#d1809f', '#ffbccb', '#ffe0e6', '#ffffff'] },
  gloss: { iron: .6, gold: 1 },
  sweep: p => p[1] / 1.9,
  // paper: uv is one side, .76 wide and 1.02 high; brighter round the flame, a bough across two sides
  surface: `
    if(m==flame) l+=.9;
    else if(m==paper){ float d=length((uv-vec2(.38,.40))*vec2(1.25,.9)); l=.80-.78*d+(vnoise(vec3(uv*vec2(26.,7.),3.))-.5)*.10-.45*(l);
#if STYLE==1
      // twelve cells across: the same bough set by hand
      vec2 q=cell; float y=floor(1.8+q.x*.62), y2=floor(13.2-q.x*.62);
      if(q.y==y||(q.x>3.&&q.x<9.&&q.y==y2)){ m=ink; l-=.42; }
      for(int i=0;i<5;i++){ vec2 o=i==0?vec2(2,5):i==1?vec2(6,7):i==2?vec2(10,7):i==3?vec2(4,12):vec2(8,10); vec2 e=abs(q-o); if(e.x+e.y<1.5){ m=e.x+e.y<.5?gold:petal; l=.18; } }
#else
      float c=.12+.62*uv.x+.05*sin(uv.x*11.), c2=.86-.55*uv.x+.03*sin(uv.x*17.); float w=.018+.012*(1.-uv.x);
      if(abs(uv.y-c)<w||(uv.x>.34&&uv.x<.66&&abs(uv.y-c2)<.011)){ m=ink; l-=.22; }
      for(int i=0;i<5;i++){ vec2 o=i==0?vec2(.16,.31):i==1?vec2(.36,.47):i==2?vec2(.56,.38):i==3?vec2(.60,.62):vec2(.44,.70); vec2 e=uv-o; float a=atan(e.y,e.x)+float(i)*1.3; if(length(e)<(i==1?.085:.066)*(.74+.26*cos(a*5.))) { m=length(e)<.016?gold:petal; l-=.22; } }
#endif
    }
    else if(m==frame) l+=(vnoise(vec3(uv.x*20.,uv.y*4.,2.))-.5)*.2;`,
  build(k, M) {
    const B = (m, c, s) => k.part(m).box(c, s), w = .80, y0 = .24, y1 = 1.30, h = y1 - y0;
    for (const x of [-1, 1]) for (const z of [-1, 1]) B(M.frame, [x * w / 2, (y1 + .06) / 2, z * w / 2], [.055, y1 + .06, .055]);
    for (const y of [y0, y1]) for (const s of [-1, 1]) { B(M.frame, [0, y, s * w / 2], [w, .045, .045]); B(M.frame, [s * w / 2, y, 0], [.045, .045, w]); }
    B(M.frame, [0, y0 - .02, 0], [w, .025, w]); B(M.frame, [0, .07, w / 2 - .02], [w, .03, .03]); B(M.frame, [0, .07, -w / 2 + .02], [w, .03, .03]);
    const q = .38; for (let i = 0; i < 4; i++) { const c = Math.cos(i * Math.PI / 2), s = Math.sin(i * Math.PI / 2), r = (x, y, z) => [x * c + z * s, y, -x * s + z * c]; k.part(M.paper).quad(r(-q, y0 + .02, q), r(q, y0 + .02, q), r(q, y1 - .02, q), r(-q, y1 - .02, q), [[0, 0], [.76, 0], [.76, 1.02], [0, 1.02]]);
      k.part(M.frame); k.box(r(0, y0 + h * .36, q + .008), i % 2 ? [.012, .012, .76] : [.76, .012, .012]); k.box(r(0, y0 + h * .68, q + .008), i % 2 ? [.012, .012, .76] : [.76, .012, .012]); }
    k.part(M.iron).lathe([[0, .25], [.14, .25], [.17, .30], [.15, .31], [0, .28]], { seg: 24, bseg: 8 }); k.part(M.flame).lathe([[0, .30], [.05, .36], [.045, .46], [.015, .58], [0, .62]], { seg: 12, bseg: 5 });
    k.part(M.frame).tube(k.path([[-.40, 1.34, 0], [-.36, 1.62, 0], [-.18, 1.80, 0], [0, 1.84, 0], [.18, 1.80, 0], [.36, 1.62, 0], [.40, 1.34, 0]]), () => .026, { n: 28, bn: 8, rad: 8 }); k.part(M.gold).loft(t => [[-.05 + .1 * t, 1.84, 0], [0, 1, 0], [0, 0, 1]], () => u => [.036 * Math.sin(u * 6.28318), .036 * Math.cos(u * 6.28318)], { n: 2, bn: 1, len: .1 });
    k.solid([[0, .3, 0], [0, .6, 0], [0, .95, 0], [0, 1.2, 0]], .46);
  },
});

// 和傘: a paper umbrella left open, a cut cherry twig tied to its handle.
OBJECTS.push({
  id: 'umbrella', name: '和傘', en: 'paper umbrella',
  center: [0, .2, 0], fit: [1.72, 1.62], radius: 2.1, yaw: 0, pitch: 0,
  views: [
    { k: '全', en: 'whole', at: [0, .2, 0], zoom: 1, yaw: -.75, pitch: .16 },
    { k: '紙', en: 'paper', at: [-.1, .95, .1], zoom: 1.7, yaw: .3, pitch: .8 },
    { k: '骨', en: 'ribs', at: [0, .75, 0], zoom: 1.8, yaw: .5, pitch: -.75 },
    { k: '花', en: 'blossom', at: [.16, -.32, .2], zoom: 2.4, yaw: -.4, pitch: .1 },
    { k: '柄', en: 'handle', at: [.45, -.95, -.05], zoom: 2.4, yaw: .9, pitch: .05 },
  ],
  ramps: {
    paper: ['#4a1230', '#83193f', '#b52d4e', '#db5467', '#ff9d9f'], cream: ['#6b4358', '#a87a86', '#dcb9b4', '#f8e9dc', '#fffdf6'], under: ['#4d1c33', '#8f3c50', '#cf7476', '#f4b3a2', '#ffe6d2'],
    ink: ['#0f1019', '#1c2033', '#2f3857', '#51618a', '#a3b8d6'], bamboo: ['#2c1a18', '#5a3a2a', '#94683e', '#cfa262', '#f5dda0'], gold: ['#4d2212', '#92500f', '#d6921f', '#f7c94f', '#fff4b8'],
    bark: ['#1e1118', '#3b2129', '#603a36', '#8a5b47', '#ba8c69'], pink: ['#74264d', '#b94a78', '#ee86a6', '#ffb7c5', '#ffe6ea'], white: ['#8a4469', '#d1809f', '#ffbccb', '#ffe0e6', '#ffffff'],
    heart: ['#5c1638', '#8f2450', '#c23c67', '#e2607f', '#ff9aa9'], leaf: ['#2c2320', '#5a4a2a', '#8b8440', '#b7bd63', '#e6eaa6'],
  },
  gloss: { ink: 1, gold: 1, paper: .25 },
  sweep: p => (p[1] + 1.35) / 3.0,
  // canopy: uv.x is the angle (0..9.6 all round), uv.y runs from the crown (0) to the rim (1.7)
  surface: `
    if(m==paper||m==under){ float a=uv.x/9.6*24., f=abs(fract(a)-.5)*2.; float v=uv.y/1.7; vec3 q=vec3(sin(uv.x*.6545),cos(uv.x*.6545),0.);
      l+=(f>.86?-.17:0.)+(vnoise(vec3(q.xy*4.,uv.y*3.))-.5)*.14; float w=.012*sin(a*6.28318);
      if(m==paper){ l-=.17; if(v+w>.50&&v+w<.70) m=cream; if((v>.735&&v<.75)||(v>.45&&v<.462)) m=cream; if(v>.955) m=ink; }
      else { l+=.10; if(v+w>.50&&v+w<.70) l+=.22; } }
    else if(m==bamboo) l+=(vnoise(vec3(uv.x*8.,uv.y*5.,2.))-.5)*.2;
    else if(m==bark) l+=(vnoise(vec3(uv.x*16.,uv.y*9.,2.))-.5)*.42;`,
  // the open paper: d is the height over it, down is the way a petal slides
  roof(q) {
    const c = Math.cos(.4), s = Math.sin(.4), C = Math.cos(.16), D = Math.sin(.16), a = [q[0] - .02, q[1], q[2]], y1 = C * a[1] + D * a[2], z = -D * a[1] + C * a[2], x = c * a[0] + s * y1, y = -s * a[0] + c * y1; // undo the tilt
    const r = Math.hypot(x, z), v = (r - .03) / 1.42; if (v > 1 || v < .08) return null; const h = 1.42 - .62 * Math.pow(v, 1.22), k = .62 * 1.22 * Math.pow(v, .22) / 1.42;
    const back = p => { const X = c * p[0] - s * p[1], Y = s * p[0] + c * p[1]; return [X, C * Y - D * p[2], D * Y + C * p[2]]; };
    return { d: y - h, n: back(V.norm([x / r * k, 1, z / r * k])), down: back(V.norm([x / r, -k, z / r])) };
  },
  build(k, M) {
    k.tilt(.16, .4, [.02, 0, 0]);
    const N = 24, sg = k.blocks ? 12 : 96, top = 1.42, drop = v => .62 * Math.pow(v, 1.22);
    const can = d => (u, v) => { const a = u * 6.283185307, f = Math.abs(Math.sin(a * N / 2)), r = .03 + 1.42 * v * (k.blocks ? 1 : 1 - .012 * f * v); return [r * Math.sin(a), top - drop(v) - (k.blocks ? 0 : .03 * f * v) - d, r * Math.cos(a)]; };
    k.part(M.paper).sheet(can(0), sg, k.blocks ? 5 : 12, { w: 9.6, h: 1.7, wrap: true });
    k.ao = () => .86; k.part(M.under).sheet(can(.022), sg, k.blocks ? 5 : 12, { w: 9.6, h: 1.7, wrap: true });
    const n = k.blocks ? 12 : N, A = (r, y, a) => [r * Math.sin(a), y, r * Math.cos(a)], P = (a, v, d) => A(.03 + 1.42 * v, top - drop(v) - d, a), th = k.blocks ? .022 : .013;
    for (let i = 0; i < n; i++) { const a = i / n * 6.283185307;
      k.part(M.bamboo).tube(k.path([P(a, .04, .05), P(a, .5, .045), P(a, 1.005, .02)]), () => th, { n: 8, bn: 2, rad: 5 });
      k.part(M.bamboo).tube(k.path([A(.09, .5, a), P(a, .52, .06)]), () => th * .9, { n: 2, bn: 1, rad: 5 }); // struts
      const b = (i + .5) / n * 6.283185307, c = (i + 1) / n * 6.283185307; k.part([M.gold, M.pink][i % 2]); // the threads between them
      const S = (a, t) => V.mix(A(.09, .5, a), P(a, .52, .06), t); for (const [t0, t1] of [[.5, .62], [.62, .74]]) k.tube(k.path([S(a, t0), V.mad(V.mix(S(a, t1), S(c, t1), .5), [0, 1, 0], -.01), S(c, t0)]), () => k.blocks ? .012 : .007, { n: 2, bn: 2, rad: 4 }); }
    k.ao = () => 1;
    const lat = (m, pr, seg = 20) => k.part(m).lathe(pr, { seg, bseg: 6 });
    lat(M.ink, [[0, 1.56], [.05, 1.55], [.085, 1.5], [.1, 1.42], [.15, 1.37]].reverse()); lat(M.gold, [[.09, 1.445], [.105, 1.455], [.1, 1.475], [.085, 1.48]]);
    lat(M.ink, [[.03, .4], [.095, .42], [.105, .5], [.095, .56], [.03, .57]]); lat(M.gold, [[.05, .37], [.07, .38], [.07, .4], [.05, .41]]);
    k.part(M.bamboo).tube(k.path([[0, 1.4, 0], [0, 0, 0], [0, -.72, 0]]), () => .036, { n: 12, bn: 4, rad: 10 });
    lat(M.ink, [[0, -1.42], [.05, -1.41], [.058, -1.34], [.052, -.75], [.045, -.7], [.03, -.69]]); for (const y of [-.72, -1.35]) lat(M.gold, [[.05, y - .02], [.066, y - .015], [.066, y + .015], [.05, y + .02]]);
    for (let i = 0; i < 9; i++) k.part(M.paper).lathe([[.05, -1.27 + i * .035], [.07, -1.262 + i * .035], [.07, -1.243 + i * .035], [.05, -1.235 + i * .035]], { seg: 14, bseg: 6 });
    // the twig, held by two turns of white cord
    const R = rng(23), mats = { pink: M.pink, white: M.white, heart: M.heart, gold: M.gold, stem: M.bark }, B = (pts, r0, r1, o) => { const p = k.path(pts); k.part(M.bark).tube(p, t => r0 + (r1 - r0) * t, { knots: .16, solid: true, ...o }); return p; };
    const m = B([[-.1, -1.02, .1], [.03, -.62, .11], [.2, -.3, .16], [.17, .0, .3], [.36, .22, .38]], .036, .015, { n: 30, bn: 8 }), s = B([m.p(.42), [.38, -.42, .3], [.62, -.36, .34]], .022, .011, { n: 14, bn: 4 }), t = B([m.p(.3), [-.12, -.42, .26], [-.32, -.24, .34]], .02, .011, { n: 14, bn: 4 });
    for (const y of [-.6, -.555, -.51]) k.part(M.cream).tube(k.path([0, 1, 2, 3, 4, 5, 6].map(i => { const a = i * 1.0472; return [.015 + .085 * Math.sin(a), y + .012 * Math.cos(a), .055 + .115 * Math.cos(a)]; })), () => .014, { n: 16, bn: 6, rad: 5 });
    k.flowers(m, [[.55, 1, .09, .34, 1, 0], [.7, 3.6, .1, .38, 1, 1], [.84, 5.2, .09, .32, .9, 0], [.97, 2, .06, .3, .8, 0], [.62, 5, .1, .12, 0, 0]], R, mats);
    k.flowers(s, [[.55, .4, .09, .36, 1, 0], [.95, 3, .06, .3, .85, 1], [.8, 4.6, .09, .12, 0, 0]], R, mats); k.flowers(t, [[.6, 2, .09, .33, 1, 1], [.96, 5, .05, .28, .8, 0]], R, mats);
    [[m, .48, 4], [s, .4, 2]].forEach(([p, x, a]) => { const d = basis(p.d(x)); k.leaf(p.p(x), V.add(V.add(V.mul(d[0], Math.cos(a)), V.mul(d[1], Math.sin(a))), V.mul(d[2], .7)), .17, M.leaf, R()); });
    // petals that came down on the paper
    for (const [a, v, sz, w] of [[.6, .42, .17, 0], [1.3, .8, .16, 1], [2.4, .3, .15, 0], [3.5, .62, .17, 1], [4.4, .85, .16, 0], [5.4, .55, .16, 0], [5.9, .9, .15, 1]]) { const p = P(a, v, -.02), Z = V.norm([Math.sin(a) * .42, 1, Math.cos(a) * .42]), X = V.norm(V.cross([Math.sin(a * 3), 0, Math.cos(a * 3)], Z)); k.part(w ? M.white : M.pink).petal(p, [X, V.cross(Z, X), Z], sz, .25); }
  },
});

// 鍵盤: a small mechanical keyboard, cream caps with cherry accents and a coiled cable; a few keys go down as if someone were writing.
OBJECTS.push({
  id: 'keyboard', name: '鍵盤', en: 'mechanical keyboard', texel: .04,
  center: [0, 0, -.06], fit: [1.40, .86], radius: 1.7, yaw: 0, pitch: 0, petal: .8,
  views: [
    { k: '全', en: 'whole', at: [0, 0, -.06], zoom: 1, yaw: -.42, pitch: .80 }, { k: '鍵', en: 'keys', at: [-.55, .1, .05], zoom: 2.2, yaw: -.5, pitch: .62 },
    { k: '横', en: 'side', at: [.4, 0, .3], zoom: 1.7, yaw: -.35, pitch: .22 }, { k: '線', en: 'cable', at: [-.45, .05, -.72], zoom: 2.1, yaw: .5, pitch: .7 },
  ],
  ramps: { cap: ['#7c6f80', '#b3a6af', '#dfd4d5', '#faf3ec', '#ffffff'], mod: ['#4d4460', '#776c8b', '#a79cb8', '#cfc6da', '#f2edf7'], accent: ['#74264d', '#b94a78', '#e67c9c', '#ffb7c5', '#ffe6ea'], body: ['#332d45', '#544c6b', '#81789a', '#b1a8c4', '#e5dff0'], deck: ['#17131f', '#231d2e', '#352d43', '#4c425d', '#75698a'], cable: ['#5a2240', '#944062', '#c76b86', '#f0a3b4', '#ffdbe0'], legend: ['#4a3f50', '#5e5264', '#756879', '#8d7f90', '#8d7f90'], gold: ['#4d2212', '#92500f', '#d6921f', '#f7c94f', '#fff4b8'], pink: ['#74264d', '#b94a78', '#ee86a6', '#ffb7c5', '#ffe6ea'], white: ['#8a4469', '#d1809f', '#ffbccb', '#ffe0e6', '#ffffff'] },
  gloss: { body: .5, gold: 1 },
  sweep: p => (p[0] + 1.2) / 2.4,
  surface: `if(m==body) l+=(vnoise(vec3(uv*30.,3.))-.5)*.05;`,
  // which slot goes down at which beat: 24 beats, some rests, the wide key now and then
  typed: [3, 7, 1, 12, 13, 5, 9, 2, 13, -1, 6, 10, 4, 13, 0, 8, 11, 3, 13, -1, 5, 1, 9, 14],
  move(f, set) {
    const n = this.typed.length, on = {}; this.typed.forEach((s, i) => { if (s < 0) return; let x = f * n - i - .18 * ((i * 7) % 3); if (x < -1) x += n; const d = x < 0 || x > .72 ? 0 : x < .16 ? x / .16 : x < .4 ? 1 : 1 - ease((x - .4) / .32); on[s] = Math.max(on[s] || 0, d); });
    for (const s in on) set(+s, 0, -.050 * on[s], 0, 0);
  },
  build(k, M) {
    const U = .19, x0 = -6 * U, rows = [Array(12).fill(1), [1.5, ...Array(9).fill(1), 1.5], [1.75, ...Array(8).fill(1), 2.25], [2.25, ...Array(8).fill(1), 1.75], [1.25, 1.25, 1.25, 4.5, 1.25, 1.25, 1.25]];
    const live = { '1,2': 0, '1,4': 1, '1,6': 2, '1,8': 3, '2,1': 4, '2,2': 5, '2,4': 6, '2,6': 7, '2,8': 8, '3,2': 9, '3,4': 10, '3,6': 11, '3,7': 12, '4,3': 13, '2,9': 14 };
    k.tilt(.09, 0, [0, 0, 0]);
    k.part(M.body).slab([0, -.075, 0], [12 * U + .15, .17, 5 * U + .15], .07, { bev: .025 }); k.part(M.deck).slab([0, .012, 0], [12 * U + .03, .012, 5 * U + .03], .02, { bev: .002 });
    rows.forEach((r, j) => { let x = x0; r.forEach((w, i) => {
      const c = x + w * U / 2, z = (j - 2) * U, h = [.175, .160, .150, .150, .150][j], acc = j === 0 && i === 0 || j === 2 && i === 9, mod = w > 1 && !(j === 4 && i === 3), m = acc ? M.accent : mod ? M.mod : M.cap;
      const f = () => { k.part(m).slab([c, .045 + h / 2, z], [w * U - .014, h, U - .014], .028, { bev: .014, taper: w > 1.6 ? 1 - .22 / w : .80, seg: 3 }); if (!k.blocks && w < 3) k.part(M.legend).box([c - (w * U * .5 - .06) , .0465 + h, z - .032], [.030, .002, .012]); };
      const id = live[j + ',' + i]; if (id === undefined) f(); else k.move(id, [0, 0, 0], 0, f); x += w * U; }); });
    k.xf = null;
    // cable: out of the back, a coil, then away
    const zc = -.76; k.part(M.gold).box([-.80, -.02, -.575], [.11, .07, .06]); k.part(M.cable).tube(k.path([[-.80, -.02, -.60], [-.80, -.03, -.70], [-.76, -.02, zc], [-.68, -.005, zc]]), () => .024, { n: 14, bn: 5, rad: 7 });
    const N = 11, pts = []; for (let i = 0; i <= N * 8; i++) { const a = i / 8 * 2 * Math.PI; pts.push([-.68 + i / (N * 8) * .92, -.005 + .066 * Math.sin(a), zc + .066 * Math.cos(a) - .0]); } k.part(M.cable).tube(k.path(pts), () => .022, { n: N * 18, bn: N * 6, rad: 6 });
    k.part(M.cable).tube(k.path([[.24, -.01, zc + .05], [.36, -.03, zc], [.60, -.05, zc + .02], [.86, -.06, zc - .02], [1.04, -.06, zc - .10]]), () => .024, { n: 20, bn: 7, rad: 7 });
    for (let i = -5; i <= 5; i++) k.solid([[i * .22, 0, -.3], [i * .22, -.02, 0], [i * .22, -.04, .3]], .19);
  },
});

// petals: every loose petal is simulated. In the air it lives in view space (down is down on the screen);
// once it has landed it lives in the object's space and turns with it.
// An object may offer: water {y, r, stem:[x,z,r], rimR, rimY}, body(q) -> push out of the solid, roof(q) -> {d, n, down} to land on.
const quat = {
  mul: (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]],
  axis: (a, t) => { const n = V.norm(a), s = Math.sin(t / 2); return [n[0] * s, n[1] * s, n[2] * s, Math.cos(t / 2)]; },
  conj: a => [-a[0], -a[1], -a[2], a[3]],
  norm: a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); },
  near: (a, b, t) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; return quat.norm(a.map((x, i) => x + (s * b[i] - x) * t)); },
  // lay the petal's face (its z axis) along n, turned by a around it
  lay: (n, a) => { const c = V.cross([0, 0, 1], n), d = n[2]; return quat.norm(quat.mul(d < -.999 ? [1, 0, 0, 0] : quat.norm([...c, 1 + d]), quat.axis([0, 0, 1], a))); },
};
const Q = new URLSearchParams(location.search), PETALS = 80, AMBIENT = Q.has('petals') ? +Q.get('petals') : 16, MAXFLOAT = 5, MAXPERCH = 2;

// water is a round bowl (r) or a pool (box: x0, x1, z0, z1); how far inside its edge is a point
const inside = (w, q) => w.box ? Math.min(q[0] - w.box[0], w.box[1] - q[0], q[2] - w.box[2], w.box[3] - q[2]) : w.r - Math.hypot(q[0], q[2]);

class Petals {
  constructor(o, spawns, solids) {
    this.o = o; this.spawns = spawns; this.solids = solids; this.r = rng(77); this.data = new Float32Array(PETALS * 12); this.ripples = []; this.time = 0; this.next = 1.5; this.list = [];
    for (let i = 0; i < AMBIENT; i++) this.list.push(this.drift({}, true));
    const w = o.water; if (w) for (const [x, z, a, age] of w.start || [[.52, .5, 1, 9], [.66, -.12, 3.6, 16], [-.5, .56, 5, 3]]) this.list.push({ s: 'float', q: [x, w.y, z], rot: quat.lay([0, 1, 0], a), a, spin: .1, vel: [0, 0], age, life: 30 + age, size: .14 * (o.petal || 1), tone: this.r(), sink: 0, dip: 9 });
  }
  base(p) { const r = this.r; return Object.assign(p, { s: 'air', age: 0, size: (.095 + .045 * r()) * (this.o.petal || 1), tone: r(), f: [r() * 6.28, r() * 6.28, r() * 6.28], ax: [r() - .5, r() - .5, r() - .4], w: 1.1 + r() * 1.5, rot: quat.axis([r() - .5, r() - .5, r() - .5], r() * 6), kick: null, aim: null, grow: 1 }); }
  drift(p, warm) { const r = this.r, [fx, fy] = this.o.fit; this.base(p); p.v = [(r() * 2.8 - 1.7) * fx, (warm ? r() * 2.2 - 1 : .55 + r() * .9) * fy, (r() - .45) * 2.2]; p.life = 8 + r() * 7; if (warm) p.age = r() * 5; p.amb = true; return p; }
  fromBlossom(b, kick) { const r = this.r, p = this.base({}); p.v = V.add(this.toView(b.p), [(r() - .5) * .1, 0, .06]); p.life = 3 + r() * 2; if (kick) p.kick = V.mul(V.norm([r() - .5, r() - .3, r() - .4]), 1.1 + r() * .9); return p; }
  toView(q) { const R = this.R, d = V.sub(q, this.o.center); return [0, 1, 2].map(i => R[i] * d[0] + R[i + 3] * d[1] + R[i + 6] * d[2]); }
  toObj(v) { const R = this.R; return V.add(this.o.center, [0, 1, 2].map(i => R[i * 3] * v[0] + R[i * 3 + 1] * v[1] + R[i * 3 + 2] * v[2])); }
  count(...s) { return this.list.filter(p => s.includes(p.s)).length; }
  aimed() { return this.list.filter(p => p.s === 'air' && p.aim).length; }
  // give a petal somewhere to land; a quarter of them get the rim
  target(p) {
    const w = this.o.water, r = this.r; if (!w) return; const a = r() * 6.283;
    if (w.rimR && r() < .28 && this.count('perch') < MAXPERCH) p.aim = { q: [w.rimR * Math.sin(a), w.rimY, w.rimR * Math.cos(a)], rim: true };
    else { let x, z, n = 0; do { if (w.box) { x = w.box[0] + .1 + r() * (w.box[1] - w.box[0] - .2); z = w.box[2] + .1 + r() * (w.box[3] - w.box[2] - .2); } else { const d = Math.sqrt(r()) * (w.r - .2), b = r() * 6.283; x = d * Math.sin(b); z = d * Math.cos(b); } } while (n++ < 12 && (Math.hypot(x - w.stem[0], z - w.stem[1]) < w.stem[2] + .14 || this.list.some(o => o.s === 'float' && Math.hypot(o.q[0] - x, o.q[2] - z) < .24))); p.aim = { q: [x, w.y, z] }; }
    p.life = 30; p.size = (.12 + .03 * r()) * (this.o.petal || 1);
  }
  release() { if (!this.spawns.length) return; const b = this.spawns[Math.floor(this.r() * this.spawns.length)], p = this.fromBlossom(b); this.target(p); this.list.push(p); return p; }
  // the front of a style change shakes one or two petals off every blossom it passes
  shake(front, last) { this.spawns.forEach((b, i) => { if (b.s <= front && b.s > last) for (let n = 0; n < (i % 3 ? 2 : 3); n++) if (this.list.length < PETALS) { const p = this.fromBlossom(b, true); if (this.o.water && n === 0 && i % 5 === 0 && this.count('float') + this.aimed() < MAXFLOAT) this.target(p); this.list.push(p); } }); }
  land(p, s, q) { p.s = s; p.q = q; p.rot = quat.mul(quat.conj(this.Q), p.rot); p.age = 0; }
  settle(p, x, z) { const w = this.o.water; p.s = 'float'; p.q = [x, w.y, z]; p.age = 0; p.life = 20 + this.r() * 16; p.a = this.r() * 6.283; p.spin = (this.r() < .5 ? -1 : 1) * (.35 + this.r() * .3); p.vel = p.vel || [0, 0]; p.sink = 0; p.dip = 0; const fl = this.list.filter(o => o.s === 'float' && o !== p && o.age < o.life).sort((a, b) => a.age - b.age); fl.slice(MAXFLOAT - 1).forEach(o => { o.age = o.life; }); // one in, the oldest sinks
    this.ripples.push([x, z, this.time]); if (this.ripples.length > 4) this.ripples.shift(); }
  step(dt, R, Q) {
    this.R = R; this.Q = Q; if (!dt) return; this.time += dt; const o = this.o, w = o.water, up = R[4]; // how upright the object stands on the screen
    this.next -= dt; if (this.next < 0) { this.next = 2.6 + this.r() * 3.4; if (w && up > .3 && this.count('float') + this.aimed() < MAXFLOAT) this.release(); else if (!w && this.spawns.length && this.list.length < PETALS) { const p = this.fromBlossom(this.spawns[Math.floor(this.r() * this.spawns.length)]); p.life = 7; this.list.push(p); } }
    if (this.list.filter(p => p.amb && p.s === 'air').length < AMBIENT) this.list.push(this.drift({}));
    for (const p of this.list) { p.age += dt; this[p.s](p, dt, up, w, o); }
    this.list = this.list.filter(p => !p.dead);
  }
  air(p, dt, up, w, o) {
    const t = this.time, f = p.f, v = p.v; if (p.aim && up < .25) { p.aim = null; p.life = p.age + 3; }
    let d = [.10 + .13 * Math.sin(t * 1.1 + f[0]), -.27 + .07 * Math.sin(t * 2.3 + f[1]), .11 * Math.sin(t * .9 + f[2])];
    if (p.aim) { const T = this.toView(p.aim.q), fall = Math.max(.25, (v[1] - T[1]) / .31), k = Math.min(1, p.age / 1.2); d[0] = d[0] * .55 + (T[0] - v[0]) / fall * k; d[2] = d[2] * .55 + (T[2] - v[2]) / fall * k; const m = Math.hypot(d[0], d[2]); if (m > .9) { d[0] *= .9 / m; d[2] *= .9 / m; } }
    if (p.kick) { d = V.add(d, p.kick); p.kick = V.mul(p.kick, Math.exp(-dt * 2.4)); }
    const was = this.toObj(v); // a petal that is only passing by leaves the bowl alone
    if (w && !w.box && !p.aim) { const r = Math.hypot(was[0], was[2]) || 1, h = was[1] - w.y; if (r < 1.35 && h > 0 && h < 1.4) d = V.add(d, V.mul(V.sub(this.toView(V.add(was, [was[0] / r, 0, was[2] / r])), v), .55 * (1.35 - r) + .12)); } let n = V.mad(v, d, dt), q = this.toObj(n), push = [0, 0, 0], hit = false;
    for (const s of this.solids) { const x = q[0] - s[0], y = q[1] - s[1], z = q[2] - s[2], r = s[3] + p.size * .45, l2 = x * x + y * y + z * z; if (l2 < r * r && p.age > .8) { const l = Math.sqrt(l2) || 1, k = Math.min(r - l, 1.4 * dt); push[0] += x / l * k; push[1] += y / l * k * .4; push[2] += z / l * k; hit = true; } }
    if (hit) q = V.add(q, push);
    const b = o.body && o.body(q, p.size * .4); if (b) { const l = V.len(b), k = Math.min(1, 2.2 * dt / (l || 1)); q = V.mad(q, b, k); hit = true; }
    if (hit) n = this.toView(q); p.v = n;
    p.rot = quat.norm(quat.mul(quat.axis(p.ax, p.w * dt * (hit ? .4 : 1)), p.rot));
    if (w && up > .1) { const r = Math.hypot(q[0], q[2]);
      if (inside(w, q) > 0 && q[1] < w.y + .02 && q[1] > w.y - .3) { this.land(p, 'float', q); const v0 = V.sub(q, was); p.vel = [v0[0] / dt * .35, v0[2] / dt * .35]; return this.settle(p, q[0], q[2]); }
      if (p.aim && p.aim.rim && Math.abs(r - w.rimR) < .06 && q[1] < w.rimY + .03 && q[1] > w.rimY - .06) { this.land(p, 'perch', q); p.hold = 4 + this.r() * 6; p.inside = this.r() < .75; p.a = this.r() * 6.283; p.from = [...q]; return; }
      if (p.aim && q[1] < w.y - .1) { p.aim = null; p.life = p.age + 3; } }
    const f2 = o.roof && p.age > .8 && up > .2 && o.roof(q); if (f2 && f2.d < .03 && f2.d > -.12 && this.count('roof') < (o.resting || 4)) { this.land(p, 'roof', q); p.hold = (f2.stay ? 9 : 3) + this.r() * 5; p.a = this.r() * 6.283; p.speed = 0; return; }
    p.grow = Math.min(1, p.age / .35) * Math.min(1, Math.max(0, (p.life - p.age) / .8)); if (p.age > p.life || p.v[1] < -o.fit[1] * 1.35) { if (p.amb) this.drift(p); else p.dead = true; }
  }
  float(p, dt, up, w) {
    const e = Math.exp(-dt * 1.1), q = p.q; p.vel[0] *= e; p.vel[1] *= e; p.spin += ((p.spin < 0 ? -.05 : .05) - p.spin) * (1 - e); p.a += p.spin * dt; p.dip += dt;
    let fx = -q[2] * .012, fz = q[0] * .012; // the water turns very slowly
    const away = (x, z, r, k) => { const dx = q[0] - x, dz = q[2] - z, l = Math.hypot(dx, dz) || 1; if (l < r) { fx += dx / l * (r - l) * k; fz += dz / l * (r - l) * k; } };
    away(w.stem[0], w.stem[1], w.stem[2] + .1, 3); for (const o of this.list) if (o !== p && o.s === 'float') away(o.q[0], o.q[2], .2, 1.2);
    if (w.box) { fx = -(q[0] - (w.box[0] + w.box[1]) / 2) * .01; const b = w.box, m = .08; if (q[0] < b[0] + m) fx += (b[0] + m - q[0]) * 4; if (q[0] > b[1] - m) fx -= (q[0] - b[1] + m) * 4; if (q[2] < b[2] + m) fz += (b[2] + m - q[2]) * 4; if (q[2] > b[3] - m) fz -= (q[2] - b[3] + m) * 4; }
    const l = Math.hypot(q[0], q[2]), lim = w.box ? 9 : w.r - .09; if (l > lim) { fx -= q[0] / l * (l - lim) * 4; fz -= q[2] / l * (l - lim) * 4; }
    q[0] += (p.vel[0] + fx) * dt; q[2] += (p.vel[1] + fz) * dt;
    if (p.age > p.life) { p.sink += dt * .022; if (p.sink > .075) p.dead = true; }
    const lap = .06 * Math.sin(this.time * .7 + p.a); q[1] = w.y + .014 - .016 * Math.exp(-p.dip * 2.5) * Math.cos(p.dip * 7) - p.sink;
    p.rot = quat.near(p.rot, quat.lay(V.norm([lap, 1, .05 * Math.sin(this.time * .53 + 2 * p.tone)]), p.a), 1 - Math.exp(-dt * 5)); p.grow = 1;
  }
  perch(p, dt, up, w) {
    const l = Math.hypot(p.from[0], p.from[2]), nx = p.from[0] / l, nz = p.from[2] / l, t = p.age - p.hold; let r = w.rimR, y = w.rimY + .022, tilt = .12;
    if (t > 0 && !p.inside) { p.s = 'air'; p.v = this.toView(V.add(p.q, [nx * .09, .02, nz * .09])); p.rot = quat.mul(this.Q, p.rot); p.aim = null; p.age = 1; p.life = 6; p.kick = V.mul(V.sub(this.toView(V.add(p.q, [nx, .3, nz])), this.toView(p.q)), .5); return; }
    if (t > 0) { const k = Math.min(1, t / 1.9), e = k * k; r = w.rimR - .13 * Math.min(1, e * 2.2) - .05 * e; y -= (w.rimY + .02 - w.y) * e; tilt = -.12 - .9 * Math.sin(Math.PI * Math.min(1, e * 1.1)); if (k >= 1) { p.vel = [-nx * .16, -nz * .16]; return this.settle(p, nx * r, nz * r); } }
    const s = 1 - Math.exp(-dt * 6); p.q = V.mix(p.q, [nx * r, y, nz * r], s); p.rot = quat.near(p.rot, quat.lay(V.norm([nx * tilt, 1, nz * tilt]), p.a), s); p.grow = 1;
  }
  roof(p, dt, up, w, o) {
    const f = o.roof(p.q); if (!f) { p.s = 'air'; p.v = this.toView(p.q); p.rot = quat.mul(this.Q, p.rot); p.age = 1; p.life = 5; return; }
    if (f.stay && p.age > p.hold) { p.grow = 1 - (p.age - p.hold) / 1.5; if (p.grow <= 0) p.dead = true; return; }
    if (p.age > p.hold) p.speed = Math.min(.5, p.speed + dt * .22); p.q = V.add(p.q, V.add(V.mul(f.down, p.speed * dt), V.mul(f.n, (.02 - f.d) * Math.min(1, dt * 10)))); p.rot = quat.near(p.rot, quat.lay(f.n, p.a), 1 - Math.exp(-dt * 6)); p.grow = 1;
  }
  // instances: place in view space and size, tone and nothing, rotation
  // for an exported loop: each petal falls on a fixed path and is back where it began after one round (phase 0..1)
  loop(phase, secs) {
    if (!this.looped) { this.looped = this.list.filter(p => p.s === 'air').map(p => Object.assign(p, { s: 'air', off: this.r(), x: p.v[0], z: p.v[2], n: 1 + Math.floor(this.r() * 2) })); this.r0 = this.looped.map(p => p.rot); }
    this.looped.forEach((p, i) => { const t = (phase + p.off) % 1, f = p.f, h = this.o.fit[1]; p.v = [p.x + (t - .5) * .06 * secs + .12 * Math.sin(6.28318 * (p.n * t) + f[0]), h * .9 - t * Math.min(h * 1.7, .3 * secs) - (i % 3) * .2 * h, p.z]; p.rot = quat.norm(quat.mul(quat.axis(p.ax, 6.28318 * p.n * t), this.r0[i])); p.grow = Math.min(1, t * 8, (1 - t) * 8); });
  }
  // lim: how far up, down and sideways petals may be seen (labels, or the edge of a small box); they are gone before that
  write(lim, px) {
    let n = 0; for (const p of this.list) { if (n >= PETALS || (CALM && p.s === 'air')) continue; const air = p.s === 'air', v = air ? p.v : this.toView(p.q), r = air ? p.rot : quat.mul(this.Q, p.rot), g = (p.grow ?? 1) * Math.min(1, Math.max(0, Math.min(lim[0] - v[1] / (1 - v[2] / 9), lim[1] + v[1], lim[2] - Math.abs(v[0])) * px / 24)); this.data.set([v[0], v[1], v[2], p.size * g * g * (3 - 2 * g), p.tone, 0, 0, 0, r[0], r[1], r[2], r[3]], n++ * 12); } return n;
  }
  get rip() { const a = new Float32Array(16).fill(-9); this.ripples.forEach((r, i) => a.set([r[0], r[1], this.time - r[2], 1], i * 4)); return a; }
}

// engine: draws whatever is in OBJECTS three ways. Passes per frame: light depth, one G-buffer per visible style, wall shadow, composite.
const STYLES = [{ id: 'pixel', name: 'Pixel', build: 0 }, { id: 'blocks', name: 'Blocks', build: 1 }, { id: 'cel', name: 'Cel', build: 0 }];
const DEBUG = Q.has('debug');
const EMBED = Q.has('embed'), LOOP = +(Q.get('loop') || 0), LIGHT = +(Q.get('shadow') ?? 1); // embed: no page around it, transparent; loop: seconds of a seamless turn
const CLEAR = !!window.KATACHI_CLEAR; // the page may set words behind the object: they show through, and its shadow falls on them
const canvas = document.querySelector('canvas'), PAD = window.KATACHI_PAD || [66, 160]; // room for the page's own text above and below the object, css pixels
const gl = canvas.getContext('webgl2', { antialias: false, alpha: EMBED || CLEAR, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: Q.has('still') });
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const BAND = .1, GROW = .3, SWEEP = 1.5;

const NOISE = `
float h13(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float h12(vec2 p){ return h13(vec3(p,7.)); }
float vnoise(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z); }`;
const VS = petal => `#version 300 es
precision highp float;
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aUv; layout(location=3) in vec3 aM; layout(location=4) in vec4 aPiv; layout(location=5) in float aAo;
${petal ? 'layout(location=6) in vec4 iA; layout(location=7) in vec4 iB; layout(location=8) in vec4 iC;' : ''}
uniform mat3 uR; uniform vec3 uT, uC; uniform vec2 uS; uniform float uOff, uRad, uFront, uGrow, uTime; uniform mat3 uL; uniform bool uDepth; uniform vec4 uMove[32]; uniform vec3 uSwing[8];
out vec3 vN, vLp; out vec2 vUv; out float vW, vSw, vAo; flat out ivec2 vId;
mat3 rot(vec3 a,float t){ float c=cos(t),s=sin(t); a=normalize(a); vec3 k=a*(1.-c);
  return mat3(k.x*a.x+c,k.x*a.y+s*a.z,k.x*a.z-s*a.y, k.y*a.x-s*a.z,k.y*a.y+c,k.y*a.z+s*a.x, k.z*a.x+s*a.y,k.z*a.y-s*a.x,k.z*a.z+c); }
void main(){
  vec3 p=aP,n=aN; vSw=aM.z; vUv=aUv; vAo=aAo; vId=ivec2(aM.xy+.5); vec3 v;
  ${petal ? `
  // iA: place and size; iB: tone; iC: rotation
  vec3 t=aP*iA.w; p=t+2.*cross(iC.xyz,cross(iC.xyz,t)+iC.w*t); n=aN+2.*cross(iC.xyz,cross(iC.xyz,aN)+iC.w*aN); n=transpose(uR)*n;
  v=iA.xyz+p+uR*(uC-uT); vSw=0.; vId.x=iB.x>.7?PETALB:PETALA; vId.y=251+int(iB.x*3.9);` : `
  if(aPiv.w>=0.){ float g=clamp((uFront-aM.z-.03-aPiv.w*.08)/uGrow,0.,1.); float k=g<=0.?0.:1.+1.9*pow(g-1.,3.)+.9*pow(g-1.,2.);
    p=aPiv.xyz+(p-aPiv.xyz)*k; }
  else if(aPiv.w<-199.){ int k=int(-aPiv.w-199.5); vec3 a=uSwing[k*2]+vec3(1e-5,0,0); mat3 r=rot(a,length(a)); p=aPiv.xyz+r*(p-aPiv.xyz)+uSwing[k*2+1]; n=r*n; }
  else if(aPiv.w<-99.){ int k=int(-aPiv.w-99.5); vec4 m=uMove[k%32]; mat3 r=rot(k<32?vec3(1,0,0):k<64?vec3(0,1,0):vec3(0,0,1),m.w); p=aPiv.xyz+r*(p-aPiv.xyz)+m.xyz; n=r*n; }
  else if(aPiv.w<-2.5){ float g=-3.-aPiv.w; p+=g*vec3(.060*sin(uTime+p.y*2.5)+.022*sin(uTime*2.5+p.y*5.+p.x*4.)+.02,0.,.030*sin(uTime*1.5+p.y*3.+p.x*3.)); }
  else if(aPiv.w<-1.5){ float a=.10*sin(uTime)+.05*sin(uTime*2.+1.), b=.06*sin(uTime+2.), c=.55*sin(uTime*.5)+.2*sin(uTime*1.5); vec3 q=p-aPiv.xyz;
    mat3 r=rot(vec3(0,0,1),a)*rot(vec3(1,0,0),b)*rot(vec3(0,1,0),c); p=aPiv.xyz+r*q; n=r*n; }
  v=uR*(p-uT);`}
  vN=uR*n; vLp=uL*(v+uR*(uT-uC))/uRad;
  if(uDepth){ gl_Position=vec4(vLp.xy,-vLp.z,1); return; }
  float w=1.-v.z/9.; vW=w; gl_Position=vec4(v.xy*uS+vec2(0,uOff)*w,1.35294*w-.70588,w);
}`;
const FS = (style, surface, defs) => `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow;
#define STYLE ${style}
${defs}
#define LIP uPar.x
in vec3 vN, vLp; in vec2 vUv; in float vW, vSw, vAo; flat in ivec2 vId;
uniform sampler2D uRamp; uniform sampler2DShadow uShadow; uniform mat3 uL; uniform vec4 uPar; uniform float uGloss[32]; uniform vec4 uRip[4];
layout(location=0) out vec4 oC; layout(location=1) out vec4 oG;
${NOISE}
vec3 ramp(int m,float x){ return texelFetch(uRamp,ivec2(int(clamp(x,0.,4.)),m),0).rgb; }
// thin rings on water, from the last few places something touched it
float ripples(vec2 p){ float s=0.; for(int i=0;i<4;i++){ float a=uRip[i].z; if(a<0.||a>2.4) continue; float d=distance(p,uRip[i].xy), w=.026; for(int k=0;k<2;k++){ float r=.05+.19*(a-float(k)*.45); if(r>.05) s=max(s,(1.-smoothstep(w*.6,w,abs(d-r)))*(1.-a/2.4)); } } return s; }
void main(){
  int m=vId.x; float l=0.; vec2 uv=vUv;
#if STYLE==1
  const float C=TEXEL; vec2 cell=floor(uv/C+.001); uv=(cell+.5)*C;
#endif
  { ${surface} }
  vec3 N=normalize(vN), E=normalize(vec3(-gl_FragCoord.xy*0.,1.)); if(N.z<-.12) N=-N;
  vec3 key=normalize(vec3(-.52,.72,.62)); float nl=dot(N,key);
  vec3 lp=vLp*.5+.5; lp.z=.5-vLp.z*.5; float sh=texture(uShadow,vec3(lp.xy,lp.z-.007-.022*(1.-clamp(nl,0.,1.))));
#if STYLE!=1
  sh=smoothstep(.35,.65,sh);
#endif
  float d=(.5+.5*nl); d=d*d*.55+max(nl,0.)*.45; d*=mix(.5,1.,sh); float b=(.1+.86*d)*vAo+.12*max(0.,N.y)*vAo+l;
  vec3 H=normalize(key+vec3(0,0,1)); float g=uGloss[m], sp=pow(max(dot(N,H),0.),mix(18.,60.,g))*sh*g;
  // a cold thin light from behind on the right lifts dark shapes off a dark wall
  float rim=pow(1.-abs(N.z),2.5)*max(0.,N.x*.8-N.y*.1+.25);
#if STYLE==0
  float x=b*5.; x+=rim*1.5; float i=floor(x); i=min(i,3.); if(sp>.42) i=4.; else if(sp>.2) i=min(4.,i+1.); if(x>4.55) i=4.;
  oC=vec4(ramp(m,max(i,0.)),1.);
#elif STYLE==1
  // calm cells: most sit on the tone of their face, one in six is a step off; a thin light and dark edge makes each one a block
  float r=h13(vec3(cell,float(vId.y))), o=r<.09?-.55:r>.91?.5:(r-.5)*.22; vec2 q=vUv/C+.001, fq=fract(q), aw=max(fwidth(vUv)/C,1e-4);
  float x=clamp(b*4.7+rim*.9-.2+o+sp*1.3,0.,4.); float i=floor(x); vec3 c=mix(ramp(m,i),ramp(m,i+1.),floor((x-i)*4.)/4.);
  float fade=1.-smoothstep(.12,.34,max(aw.x,aw.y)); vec2 e0=1.-smoothstep(vec2(.07),vec2(.07)+aw,fq), e1=1.-smoothstep(vec2(.07),vec2(.07)+aw,1.-fq);
  c*=1.+fade*(.13*max(e0.x,e1.y)-.20*max(e1.x,e0.y)); oC=vec4(c,1.);
#else
  float x=b*4.+rim*1.3+.1, f=max(fwidth(x),1e-4); // three flat tones and a hard highlight
  vec3 c=mix(ramp(m,.0),ramp(m,1.),smoothstep(-f,f,x-.55)); c=mix(c,ramp(m,2.),smoothstep(-f,f,x-1.35)); c=mix(c,ramp(m,3.),smoothstep(-f,f,x-2.35));
  float fs=max(fwidth(sp),1e-4); c=mix(c,ramp(m,4.),smoothstep(-fs,fs,sp-.4)); oC=vec4(c,1.);
#endif
  float z=clamp((vW-.3)/1.7,0.,1.)*255.; oG=vec4(float(vId.y)/255.,floor(z)/255.,fract(z),clamp(vSw,0.,1.));
}`;
const FULL = `#version 300 es
void main(){ gl_Position=vec4(vec2(gl_VertexID==1?3:-1,gl_VertexID==2?3:-1),0,1); }`;
const SHADOW = `#version 300 es
precision highp float; uniform sampler2D uA; uniform vec4 uK; uniform vec2 uRes; uniform float uU; out vec4 o;
void main(){ float s=0.,w=0.; vec2 c=gl_FragCoord.xy/uRes+vec2(-.16,.20)*uU/uRes;
  for(int i=0;i<20;i++){ float r=sqrt((float(i)+.5)/20.),a=float(i)*2.39996; s+=texture(uA,(c+vec2(cos(a),sin(a))*r*.13*uU/uRes)*uK.xy+uK.zw).a; w+=1.; } o=vec4(s/w); }`;
const COMP = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uCa,uGa,uCb,uGb,uWall; uniform ivec2 uSt; uniform vec2 uRes,uOrg; uniform float uCell,uFront,uDpr,uTime; uniform bool uMix; uniform float uClear; out vec4 o;
${NOISE}
float dep(vec4 g){ return g.y*255.+g.z; }
const vec3 INK=vec3(.085,.04,.075);
vec4 pix(sampler2D C,sampler2D G,vec2 f){
  ivec2 p=ivec2(floor((f-uOrg)/uCell)), S=textureSize(C,0); p+=S/2; if(any(lessThan(p,ivec2(1)))||any(greaterThanEqual(p,S-1))) return vec4(0);
  vec4 c=texelFetch(C,p,0),g=texelFetch(G,p,0); ivec2 D[4]=ivec2[4](ivec2(0,1),ivec2(-1,0),ivec2(0,-1),ivec2(1,0));
  if(c.a<.5){ vec3 s=vec3(0); float n=0.; for(int i=0;i<4;i++){ vec4 q=texelFetch(C,p+D[i],0); vec4 h=texelFetch(G,p+D[i],0); if(q.a>.5&&h.x<.98){ s+=q.rgb; n++; } } return n>0.?vec4(mix(INK,s/n*vec3(.30,.20,.32),.55),1.):vec4(0); }
  float z=dep(g); bool e=false; for(int i=0;i<4;i++){ vec4 q=texelFetch(G,p+D[i],0); if(texelFetch(C,p+D[i],0).a>.5&&q.x!=g.x&&dep(q)<z-1.1) e=true; }
  if(e) return vec4(c.rgb*vec3(.50,.36,.50),1.);
  if(g.x<.98&&(texelFetch(C,p+D[0],0).a<.5||texelFetch(C,p+D[1],0).a<.5)) c.rgb=mix(c.rgb,c.rgb*1.12+.05,.8);
  return c; }
vec4 fine(sampler2D C,sampler2D G,vec2 f,bool line){
  vec2 S=vec2(textureSize(C,0)),k=S/uRes; ivec2 p=ivec2(f*k); vec4 c=texture(C,f/uRes),g=texelFetch(G,p,0); if(!line){
    vec4 s=vec4(0); for(int i=0;i<4;i++) s+=texture(C,(f+vec2(i&1,i>>1)*uDpr*.5-uDpr*.25)/uRes); return s*.25; }
  float r=max(1.,uDpr*k.x*.9), e=0.,z=c.a>.5?dep(g):1e3; float n=0.;
  for(int i=0;i<12;i++){ float a=float(i)*2.39996,rr=r*sqrt((float(i)+.5)/12.)*1.35; ivec2 q=ivec2(f*k+vec2(cos(a),sin(a))*rr); vec4 h=texelFetch(G,q,0); float ha=texelFetch(C,q,0).a;
    bool pet=ha>.5&&h.x>.98, me=c.a>.5&&g.x>.98; if((ha>.5)!=(c.a>.5)){ e+=(pet||me)?.35:1.; } else if(ha>.5&&(h.x!=g.x&&abs(dep(h)-z)>.5||abs(dep(h)-z)>7.)) e+=.8; }
  e=smoothstep(.12,.5,e/12.); vec3 col=c.a>.01?c.rgb/c.a:vec3(0); return vec4(mix(col,INK,e)*max(c.a,e),max(c.a,e)); }
vec4 draw(int s,sampler2D C,sampler2D G,vec2 f){ return s==0?pix(C,G,f):fine(C,G,f,s==2); }
float sw(int s,sampler2D C,sampler2D G,vec2 f){ ivec2 S=textureSize(C,0); ivec2 p=s==0?ivec2(floor((f-uOrg)/uCell))+S/2:ivec2(f*vec2(S)/uRes); p=clamp(p,ivec2(0),S-1); return texelFetch(C,p,0).a>.5&&texelFetch(G,p,0).x<.98?texelFetch(G,p,0).w:-1.; }
void main(){
  vec2 f=gl_FragCoord.xy, u=f/uRes; float mn=min(uRes.x,uRes.y); vec2 c=(f-uRes*.5)/mn;
  // the wall: near black, with light falling through a paper window, off to one side
  vec3 bg=vec3(.034,.032,.035); vec2 q=vec2(c.x+c.y*.42+.16,c.y-.12-c.x*.10); vec2 b=abs(q)-vec2(.40,.56);
  float win=(1.-smoothstep(-.10,.10,b.x))*(1.-smoothstep(-.14,.14,b.y)); vec2 pane=abs(fract(q/vec2(.2,.28)+.5)-.5)*vec2(.2,.28);
  float bars=smoothstep(.0,.026,pane.x)*smoothstep(.0,.026,pane.y); bg+=vec3(.062,.050,.056)*win*(.45+.55*bars)*(.8+.35*u.y);
  bg*=1.-.72*texture(uWall,u).r; bg+=(h12(f)-.5)*.010;
  vec4 r;
  if(!uMix) r=draw(uSt.y,uCb,uGb,f);
  else {
    float cz=max(uCell,3.*uDpr); vec2 ce=floor((f-uOrg)/cz), m=(ce+.5)*cz+uOrg; float h=h12(ce+floor(uTime*18.)*.0), h2=h12(ce+91.);
    vec2 j=(vec2(h12(ce+17.),h12(ce+43.))-.5)*cz*7.;
    float a=sw(uSt.x,uCa,uGa,m), bb=sw(uSt.y,uCb,uGb,m), s=max(a,bb); float near=s;
    if(near<0.) for(int i=0;i<4;i++){ vec2 n=m+vec2(i<2?float(i*2-1):0.,i>1?float(i*2-5):0.)*cz*1.5; near=max(near,max(sw(uSt.x,uCa,uGa,n),sw(uSt.y,uCb,uGb,n))); }
    if(near<0.){ near=max(sw(uSt.x,uCa,uGa,m+j),sw(uSt.y,uCb,uGb,m+j)); }
    float d=near<0.?9.:(uFront-near)/${BAND.toFixed(3)}; // 0..1 inside the front
    bool nw = near<0. ? uFront>.5 : d>h;
    r=nw?draw(uSt.y,uCb,uGb,f):draw(uSt.x,uCa,uGa,f);
    float hot=1.-abs(d-.5)*2.; if(near>=0.&&hot>0.){ float t=hot*(s<0.?.55:1.05); if(h2<t){ vec4 k=s<0.?vec4(0):texture(uCb,((m-uOrg)+uOrg)/uRes); vec3 pk=mix(vec3(1.,.72,.77),vec3(1.,.97,.96),step(.6,h)); pk=mix(pk,vec3(.80,.42,.58),step(.82,h12(ce+5.))); r=vec4(pk,1.); } }
  }
  if(uClear<-1.5){ o=vec4(r.rgb+(1.-r.a)*max(bg-.0392,0.),r.a+(1.-r.a)*.7*texture(uWall,u).r); return; }
  if(uClear>=0.){ float a=r.a+(1.-r.a)*uClear*.42*texture(uWall,u).r; o=vec4(r.rgb,a); return; }
  o=vec4(bg*(1.-r.a)+r.rgb,1.);
}`;

function program(vs, fs) {
  const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[n] = gl.getUniformLocation(p, n); }
  return { p, u };
}
const tex = (w, h, f = gl.RGBA8, filter = gl.LINEAR) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, f, w, h); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
function target(w, h, n) {
  const f = gl.createFramebuffer(), t = []; gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  for (let i = 0; i < n; i++) { t.push(tex(w, h, gl.RGBA8, i ? gl.NEAREST : gl.LINEAR)); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t[i], 0); }
  let d = null; if (n > 1) { d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); gl.drawBuffers(t.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); }
  return { f, t, w, h, free() { t.forEach(x => gl.deleteTexture(x)); if (d) gl.deleteRenderbuffer(d); gl.deleteFramebuffer(f); } };
}
function vao(m, inst) {
  const a = gl.createVertexArray(); gl.bindVertexArray(a); const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, m.v, gl.STATIC_DRAW);
  [[0, 3, 0], [1, 3, 3], [2, 2, 6], [3, 3, 8], [4, 4, 11], [5, 1, 15]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, STRIDE * 4, o * 4); });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.i, gl.STATIC_DRAW);
  if (inst) { gl.bindBuffer(gl.ARRAY_BUFFER, inst); [[6, 0], [7, 16], [8, 32]].forEach(([l, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 48, o); gl.vertexAttribDivisor(l, 1); }); }
  gl.bindVertexArray(null); return { a, n: m.n };
}
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

function load(o) {
  if (o.gpu) return o.gpu;
  const names = Object.keys(o.ramps), M = Object.fromEntries(names.map((n, i) => [n, i])), px = new Uint8Array(5 * names.length * 4);
  names.forEach((n, y) => o.ramps[n].forEach((c, x) => px.set([...hex(c), 255], (y * 5 + x) * 4)));
  const ramp = tex(5, names.length, gl.RGBA8, gl.NEAREST); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 5, names.length, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const gloss = new Float32Array(32); for (const n in o.gloss || {}) gloss[M[n]] = o.gloss[n];
  const defs = names.map((n, i) => `const int ${n}=${i};`).join(' ') + `\n#define TEXEL ${(o.texel || .052).toFixed(4)}`;
  const r = rng(5), g = { M, ramp, gloss, geo: [], petal: [], prog: [], pprog: [], tris: [] }; let fine;
  // the fine build is needed at once (petals start from its blossoms); the rest is made when first drawn, or by warm()
  const make = b => { const k = new Kit(!!b, p => Math.min(1, Math.max(0, o.sweep(p)))); o.build(k, M); const m = k.done(); if (!b) fine = m; g.tris[b] = m.n / 3; return vao(m); }, lazy = (a, i, f) => Object.defineProperty(a, i, { configurable: true, enumerable: true, get() { const v = f(); Object.defineProperty(a, i, { value: v }); return v; } });
  g.geo[0] = make(0); lazy(g.geo, 1, () => make(1));
  g.petals = new Petals(o, fine.spawns, fine.solids);
  const ib = g.inst = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, ib); gl.bufferData(gl.ARRAY_BUFFER, g.petals.data.byteLength, gl.DYNAMIC_DRAW);
  for (const b of [0, 1]) { const k = new Kit(!!b, () => 0); k.part(M.pink).petal([0, -.5, 0], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], 1, .5); g.petal[b] = vao(k.done(), ib); }
  const vpet = VS(true).replace('PETALA', M.pink).replace('PETALB', M.white ?? M.pink);
  STYLES.forEach((s, i) => { lazy(g.prog, i, () => program(VS(false), FS(i, o.surface || '', defs))); lazy(g.pprog, i, () => program(vpet, FS(i, '', defs))); });
  g.todo = [1, 2, 0].flatMap(i => [() => g.prog[i], () => g.pprog[i], () => g.geo[STYLES[i].build]]);
  return o.gpu = g;
}

// one piece of what is still to be made; false when all is there
function warm() { const g = S.obj.gpu, f = g && g.todo.shift(); if (!f) return false; f(); gl.bindVertexArray(null); return true; }

const pShadow = program(FULL, SHADOW), pComp = program(FULL, COMP), empty = gl.createVertexArray();
const smap = (() => { const n = 1024, f = gl.createFramebuffer(), t = tex(n, n, gl.DEPTH_COMPONENT24, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); return { f, t, n }; })();
const L3 = (() => { const z = V.norm([-.52, .72, .62]), x = V.norm(V.cross([0, 1, 0], z)), y = V.cross(z, x); return new Float32Array([x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]); })();

// ---- state
const S = { obj: OBJECTS[0], from: 0, to: 0, t0: -99, time: 0, view: 0, yaw: 0, pitch: 0, zoom: 1, at: [0, 0, 0], goal: null, vy: 0, vp: 0, idle: 0, grab: false, front: 9, last: 9, maxDpr: 3, draws: 0 };
let W = 0, H = 0, DPR = 1, RD = 1, CELL = 6, rt = {}, wall;
function size() {
  const r = canvas.getBoundingClientRect(); DPR = Math.min(EMBED && !Q.has('still') ? 2 : S.maxDpr, window.devicePixelRatio || 1); W = canvas.width = Math.round(r.width * DPR); H = canvas.height = Math.round(r.height * DPR);
  const m = Math.min(r.width, r.height); CELL = +Q.get('cell') || Math.max(1, Math.round(DPR * Math.max(EMBED ? 1.5 : 2, m / 330)));
  RD = Math.min(Math.max(1, 1.9 / DPR), Math.sqrt(2.4e6 / (W * H))); // the fine styles never draw more than 2.4 million pixels
  Object.values(rt).forEach(t => t.free()); rt = {}; if (wall) wall.free(); wall = target(Math.ceil(W / 10), Math.ceil(H / 10), 1);
}
const rtFor = i => rt[i] || (rt[i] = i === 0 ? target(2 * Math.ceil(W / CELL / 2) + 2, 2 * Math.ceil(H * 1.24 / CELL / 2) + 2, 2) : target(Math.round(W * RD), Math.round(H * RD), 2));
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);

function setStyle(i) { if (i === S.to) return; S.from = S.to; S.to = i; S.t0 = S.time; S.fresh = false; ui(); }
function setView(i, now) {
  const v = S.obj.views[i]; S.view = i; let y = v.yaw; while (y - S.yaw > Math.PI) y -= 2 * Math.PI; while (y - S.yaw < -Math.PI) y += 2 * Math.PI;
  S.vy = S.vp = 0; S.idle = 0; const g = { yaw: y, pitch: v.pitch, zoom: v.zoom, at: v.at }; if (now) Object.assign(S, g, { goal: null }); else S.goal = { a: { yaw: S.yaw, pitch: S.pitch, zoom: S.zoom, at: S.at }, b: g, t: 0 }; ui();
}
function setObject(i) { S.obj = OBJECTS[i]; load(S.obj); S.t0 = S.time; S.to = S.obj.style ?? S.to; S.from = S.to; if (!EMBED) ui(); S.fresh = true; setView(0, true); step(0); }

const turn = () => { const cy = Math.cos(S.yaw), sy = Math.sin(S.yaw), cp = Math.cos(S.pitch), sp = Math.sin(S.pitch); return new Float32Array([cy, sp * sy, -cp * sy, 0, cp, sp, sy, -sp * cy, cp * cy]); }; // Rx(pitch)*Ry(yaw), columns

const SWING = new Float32Array(24); // four free parts: a turn (axis times angle) and a shift each
const MOVE = new Float32Array(128); // slots of moving parts; object.move(f, set) with f 0..1 over 4 pi seconds, so it loops
function uniforms(p, g, m, style) {
  const u = p.u, o = S.obj; gl.useProgram(p.p); gl.uniformMatrix3fv(u.uR, false, m.R); gl.uniformMatrix3fv(u.uL, false, L3); gl.uniform3fv(u.uT, S.at); gl.uniform3fv(u.uC, o.center); gl.uniform2f(u.uS, m.sx, m.sy); gl.uniform1f(u.uOff, m.off);
  gl.uniform1f(u.uRad, o.radius); gl.uniform1f(u.uFront, m.front); gl.uniform1f(u.uGrow, GROW); gl.uniform1f(u.uTime, CALM ? 0 : LOOP ? (S.phase || 0) * 12.566371 : S.time); gl.uniform1i(u.uDepth, m.depth ? 1 : 0);
  if (u.uMove && o.move) { MOVE.fill(0); o.move(CALM ? 0 : (LOOP ? (S.phase || 0) : S.time / 12.566371) % 1, (i, x, y, z, a) => MOVE.set([x, y, z, a], i * 4)); gl.uniform4fv(u.uMove, MOVE); }
  if (u.uSwing) gl.uniform3fv(u.uSwing, SWING);
  if (u.uGloss) gl.uniform1fv(u.uGloss, g.gloss); if (u.uRip) gl.uniform4fv(u.uRip, g.petals.rip); if (u.uPar) gl.uniform4fv(u.uPar, o.params ? o.params(STYLES[style].build, S) : [0, 0, 0, 0]); gl.uniform1i(u.uRamp, 0); gl.uniform1i(u.uShadow, 1);
}
function geometry(g, style, m) {
  const b = STYLES[style].build; uniforms(g.prog[style], g, m, style); gl.bindVertexArray(g.geo[b].a); gl.drawElements(gl.TRIANGLES, g.geo[b].n, gl.UNSIGNED_INT, 0); S.draws++;
  if (m.depth || !S.petals) return; uniforms(g.pprog[style], g, m, style); gl.bindVertexArray(g.petal[b].a); gl.drawElementsInstanced(gl.TRIANGLES, g.petal[b].n, gl.UNSIGNED_INT, 0, S.petals); S.draws++;
}
function render() {
  const o = S.obj, g = load(o); S.draws = 0;
  const R = turn();
  const ui = EMBED ? .02 : Math.min(.36, PAD[1] * DPR / H), tp = EMBED ? .02 : PAD[0] * DPR / H, px = Math.min(W / (2 * o.fit[0]), H * (1 - ui - tp) * .97 / (2 * o.fit[1])) * S.zoom, off = ui - tp; S.px = px / DPR; S.top = (H * (1 - .5 - off / 2) - (EMBED ? 2 : PAD[0] - 4) * DPR) / px; S.side = EMBED ? W / 2 / px : 99; S.low = EMBED ? H * (.5 + off / 2) / px : window.KATACHI_PAD ? (H * (.5 + off / 2) - PAD[1] * .8 * DPR) / px : 99;
  const el = S.time - S.t0, mixing = !S.fresh && el < SWEEP * (1 + BAND) && S.from !== S.to; S.front = S.fresh ? el / 1.1 : el / SWEEP;
  const styles = mixing ? [S.from, S.to] : [S.to], org = [Math.round(W / 2), Math.round(H / 2 + off * H / 2)];
  styles.forEach(rtFor); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
  for (const s of styles) {
    const front = s === S.to ? S.front : 9;
    gl.bindFramebuffer(gl.FRAMEBUFFER, smap.f); gl.viewport(0, 0, smap.n, smap.n); gl.clear(gl.DEPTH_BUFFER_BIT); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, g.ramp);
    gl.colorMask(false, false, false, false); geometry(g, s, { R, sx: 1, sy: 1, off: 0, front, depth: true }); gl.colorMask(true, true, true, true);
    const t = rtFor(s); gl.bindFramebuffer(gl.FRAMEBUFFER, t.f); gl.viewport(0, 0, t.w, t.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, smap.t); gl.activeTexture(gl.TEXTURE0);
    const k = s === 0 ? { sx: px / CELL * 2 / t.w, sy: px / CELL * 2 / t.h, off: 0 } : { sx: px * 2 / W, sy: px * 2 / H, off: org[1] / H * 2 - 1 }; geometry(g, s, { R, front, ...k });
  }
  gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(empty); const last = rtFor(S.to);
  gl.bindFramebuffer(gl.FRAMEBUFFER, wall.f); gl.viewport(0, 0, wall.w, wall.h); gl.useProgram(pShadow.p);
  // the pixel buffer is centred on the object, not on the screen: give the shadow pass its own scale and shift
  const main = mixing && S.front < .5 ? S.from : S.to, src = rtFor(main); gl.bindTexture(gl.TEXTURE_2D, src.t[0]); gl.uniform1i(pShadow.u.uA, 0);
  gl.uniform2f(pShadow.u.uRes, wall.w, wall.h); gl.uniform1f(pShadow.u.uU, px * .1);
  if (main === 0) { const a = CELL * src.w, b = CELL * src.h; gl.uniform4f(pShadow.u.uK, W / a, H / b, .5 - org[0] / a, .5 - org[1] / b); } else gl.uniform4f(pShadow.u.uK, 1, 1, 0, 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); const c = pComp.u; gl.useProgram(pComp.p); const A = rtFor(mixing ? S.from : S.to);
  [A.t[0], A.t[1], last.t[0], last.t[1], wall.t[0]].forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); }); gl.activeTexture(gl.TEXTURE0);
  ['uCa', 'uGa', 'uCb', 'uGb', 'uWall'].forEach((n, i) => gl.uniform1i(c[n], i)); gl.uniform2i(c.uSt, S.from, S.to); gl.uniform2f(c.uRes, W, H); gl.uniform2f(c.uOrg, org[0], org[1]); gl.uniform1f(c.uCell, CELL); gl.uniform1f(c.uDpr, DPR); gl.uniform1f(c.uClear, EMBED ? LIGHT : CLEAR ? -2 : -1); gl.uniform1f(c.uTime, S.time);
  gl.uniform1f(c.uFront, S.front * (1 + BAND)); gl.uniform1i(c.uMix, mixing ? 1 : 0); gl.drawArrays(gl.TRIANGLES, 0, 3); S.draws += 2; S.mixing = mixing;
}
function step(dt) {
  S.time += dt; camera(dt); const P = load(S.obj).petals, f = S.fresh || S.from === S.to ? 9 : (S.time - S.t0) / SWEEP;
  if (f < 1.2 && !CALM) P.shake(f, S.last < f ? S.last : -1); S.last = f;
  if (LOOP) P.loop(S.phase || 0, LOOP);
  P.step(CALM || LOOP ? 0 : dt, turn(), quat.mul(quat.axis([1, 0, 0], S.pitch), quat.axis([0, 1, 0], S.yaw))); S.petals = P.write([S.top ?? 9, S.low ?? 99, S.side ?? 99], S.px || 1e4); gl.bindBuffer(gl.ARRAY_BUFFER, S.obj.gpu.inst); gl.bufferSubData(gl.ARRAY_BUFFER, 0, P.data);
}
function camera(dt) {
  if (S.goal) { const G = S.goal; G.t += dt / (CALM ? .01 : 1.1); const k = ease(G.t), a = G.a, b = G.b; S.yaw = a.yaw + (b.yaw - a.yaw) * k; S.pitch = a.pitch + (b.pitch - a.pitch) * k; S.zoom = a.zoom * Math.pow(b.zoom / a.zoom, k); S.at = V.mix(a.at, b.at, k); if (G.t >= 1) S.goal = null; return; }
  if (S.grab) { S.idle = 0; return; }
  S.yaw += S.vy * dt; S.pitch = Math.max(-1.35, Math.min(1.35, S.pitch + S.vp * dt)); const f = Math.exp(-dt * 3.2); S.vy *= f; S.vp *= f; S.idle += dt;
  if (!CALM) S.yaw += .16 * ease((S.idle - 1.2) / 2.5) * dt / Math.sqrt(S.zoom);
}

// play: the parts of an object answer a finger. A touch on a part moves that part, a touch anywhere else turns the object.
// PLAY[id] = { parts(): [{ id, c, s, pose?, test?, rub? }], walls: [{ c, s }], down(hit, h), drag(h), up(h, tap), step(dt), move(f, set), turned(dx, dz) }; boxes in the object's own space
const PLAY = {}, held = new Map(), found = new Set(); // found: the objects of which a part has been touched; until then its parts stir a little by themselves
class Spring { // x runs after `to`; k stiff, c damping
  constructor(k, c, x = 0) { this.k = k; this.c = c; this.x = x; this.v = 0; this.to = x; }
  step(dt, k = this.k, c = this.c) { for (let n = Math.ceil(dt * 240), h = dt / n; n-- > 0;) { this.v += ((this.to - this.x) * k - this.v * c) * h; this.x += this.v * h; } }
}
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// ---- from the glass into the object and back
const lens9 = () => { const r = canvas.getBoundingClientRect(), off = Math.min(.36, PAD[1] / r.height) - PAD[0] / r.height; return { r, x0: r.width / 2, y0: r.height / 2 * (1 - off) }; };
const back = (R, v) => [0, 1, 2].map(i => R[i * 3] * v[0] + R[i * 3 + 1] * v[1] + R[i * 3 + 2] * v[2]);
function ray(x, y) { const L = lens9(), R = turn(), a = (x - L.r.left - L.x0) / S.px, b = (L.y0 - (y - L.r.top)) / S.px; return { o: V.add(back(R, [0, 0, 9]), S.at), d: V.norm(back(R, [a, b, -9])) }; }
function project(p) { const L = lens9(), R = turn(), d = V.sub(p, S.at), v = [0, 1, 2].map(i => R[i] * d[0] + R[i + 3] * d[1] + R[i + 6] * d[2]), t = 1 - v[2] / 9; return [L.r.left + L.x0 + v[0] / t * S.px, L.r.top + L.y0 - v[1] / t * S.px]; }
const hitBox = (r, c, s, g = 0) => { let a = 0, b = 99; for (let i = 0; i < 3; i++) { const e = s[i] / 2 + g, d = Math.abs(r.d[i]) < 1e-9 ? 1e-9 : r.d[i], p = (c[i] - e - r.o[i]) / d, q = (c[i] + e - r.o[i]) / d; a = Math.max(a, Math.min(p, q)); b = Math.min(b, Math.max(p, q)); } return a < b ? a : null; };
// the part under a point: small parts get a wider edge for a fingertip; a part behind the body does not count
function pick(x, y, fat) {
  const P = PLAY[S.obj.id]; if (!P) return null; const r = ray(x, y); let best = null, wall = 99; for (const w of P.walls) { const t = hitBox(r, w.c, w.s); if (t !== null) wall = Math.min(wall, t); }
  for (const q of P.parts()) { const l = q.pose ? { o: q.pose(r.o), d: V.sub(q.pose(V.add(r.o, r.d)), q.pose(r.o)) } : r, g = q.tight ? 0 : (fat ? 11 : 3) / S.px; const t0 = hitBox(l, q.c, q.s), t = t0 ?? hitBox(l, q.c, q.s, g); if (t === null || t > wall + .1) continue;
    const p = V.mad(l.o, l.d, t); if (q.test && !q.test(p, fat ? 9 / S.px : 0)) continue;
    const m = V.sub(q.c, l.o), off = V.len(V.sub(m, V.mul(l.d, V.dot(m, l.d)))), score = q.tight ? t : off / Math.max(...q.s) + (t0 === null ? .5 : 0) + (q.last ? 5 : 0); if (!best || score < best.score) best = { id: q.id, p, t, score }; }
  return best;
}
// the angle at which a point that turns about an axis lies nearest to the finger
function follow(p, c, ax, x, y, from) { let a = from; const at = a => { const d = V.sub(p, c), k = Math.cos(a), s = Math.sin(a); return project(V.add(c, ax === 2 ? [k * d[0] - s * d[1], s * d[0] + k * d[1], d[2]] : ax === 1 ? [k * d[0] + s * d[2], d[1], k * d[2] - s * d[0]] : [d[0], k * d[1] - s * d[2], s * d[1] + k * d[2]])); };
  for (let i = 0; i < 4; i++) { const q = at(a), e = at(a + .01), j = [(e[0] - q[0]) * 100, (e[1] - q[1]) * 100], l = j[0] * j[0] + j[1] * j[1]; if (l < 60) break; a += clamp(((x - q[0]) * j[0] + (y - q[1]) * j[1]) / l, -.35, .35); } return a; }

// ---- sound: made here, only after a touch; the phone's silent switch keeps it quiet
const snd = { on() { if (!this.a) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const a = this.a = new A(), c = a.createDynamicsCompressor(); this.out = a.createGain(); this.out.gain.value = .16; this.out.connect(c); c.connect(a.destination); const n = this.n = a.createBuffer(1, a.sampleRate * .3, a.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } if (this.a.state !== 'running' && !document.hidden) this.a.resume().catch(() => {}); },
  env(g, len, at = 0, to = this.out) { const a = this.a, t = a.currentTime + at, e = a.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + .002); e.gain.exponentialRampToValueAtTime(.0001, t + len); e.connect(to); return [e, t]; },
  tone(f, g, len, at = 0, type = 'sine') { if (!this.a) return; const [e, t] = this.env(g, len, at), o = this.a.createOscillator(); o.type = type; o.frequency.value = f; o.connect(e); o.start(t); o.stop(t + len + .02); return e; },
  click(f, g, len = .02, at = 0) { if (!this.a) return; const [e, t] = this.env(g, len, at), s = this.a.createBufferSource(), b = this.a.createBiquadFilter(); s.buffer = this.n; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = 1.4; s.connect(b); b.connect(e); s.start(t, Math.random() * .2, len + .02); },
};
document.addEventListener('visibilitychange', () => { if (snd.a) document.hidden ? snd.a.suspend() : snd.a.resume(); });
const buzz = ms => { if (!CALM && navigator.vibrate) navigator.vibrate(ms); };

// ---- fingers
const stopIt = e => { e.stopImmediatePropagation(); };
canvas.addEventListener('pointerdown', e => {
  if (e.button) return; if (snd.a) snd.on(); const hit = !S.goal && pts.size === 0 && pick(e.clientX, e.clientY, e.pointerType !== 'mouse'); if (!hit) return;
  stopIt(e); snd.on(); touched = true; found.add(S.obj.id); ui(); canvas.setPointerCapture(e.pointerId); S.vy = S.vp = 0; canvas.style.cursor = 'grabbing';
  const h = { ...hit, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: e.timeStamp, far: 0, obj: S.obj.id }; held.set(e.pointerId, h); PLAY[h.obj].down(h);
}, true);
canvas.addEventListener('pointermove', e => {
  const h = held.get(e.pointerId); if (!h) { if (e.pointerType === 'mouse' && !e.buttons) canvas.style.cursor = pick(e.clientX, e.clientY) ? 'pointer' : ''; return; }
  stopIt(e); h.px = h.x; h.py = h.y; h.x = e.clientX; h.y = e.clientY; h.far = Math.max(h.far, Math.hypot(h.x - h.x0, h.y - h.y0)); if (PLAY[h.obj].drag) PLAY[h.obj].drag(h);
}, true);
const letGo = e => { const h = held.get(e.pointerId); if (!h) return; stopIt(e); held.delete(e.pointerId); snd.on(); canvas.style.cursor = ''; PLAY[h.obj].up(h, e.type === 'pointerup' && h.far < 8 && e.timeStamp - h.t0 < 350); };
canvas.addEventListener('pointerup', letGo, true); canvas.addEventListener('pointercancel', letGo, true); addEventListener('touchend', () => { if (found.size) snd.on(); }, { passive: true });

// ---- every frame: the parts, and what a quick turn does to whatever hangs
{ const step0 = step; let v0 = [0, 0], id = '';
  step = dt => {
    const P = PLAY[S.obj.id]; if (P && dt) {
      if (id !== S.obj.id) { id = S.obj.id; v0 = [S.vy, S.vp]; }
      if (held.size) { S.idle = -1.5; S.vy = S.vp = 0; }
      const still = S.grab && performance.now() - (S.moved || 0) > 70, v = still ? [0, 0] : [S.vy, S.vp], c = Math.cos(S.yaw), s = Math.sin(S.yaw), a = clamp(v[0] - v0[0], -3, 3), b = clamp(v[1] - v0[1], -3, 3); v0 = v; // a turn to the right drags the hanging parts to the left
      if (P.turned && (a || b)) P.turned(-a * c + b * s * .7, -a * s - b * c * .7);
      P.step(dt);
    }
    step0(dt);
  };
}

// the camera: release, wind lever, speed dial, rewind knob, lens ring, self-timer, the two strap rings
{ const o = OBJECTS.find(o => o.id === 'camera'), L = [0, -.07, 0], T = [-.66, .06, .33], W = [-.74, .53, .06], CLICK = Math.PI / 6;
  const btn = new Spring(1500, 42), lever = new Spring(190, 13), dial = new Spring(900, 24), ring = new Spring(90, 9), arm = new Spring(700, 30), eyes = [new Spring(130, 2.2), new Spring(130, 2.2)];
  const knob = { x: 0, v: 0 }; let wound = true, shot = 9, timer = false, tooth = 0, next = 4, turnBy = null, notch = 0;
  const by = id => [...held.values()].find(h => h.id === id);
  const fire = () => {
    if (!wound) { lever.v -= 3.2; snd.click(900, .25, .02); return; } // not wound on: the lever stirs, that is what it waits for
    wound = false; shot = 0; buzz(12); snd.click(2600, .9, .025); snd.tone(190, .35, .05); snd.click(1500, .7, .035, .075); snd.click(3800, .3, .02, .10);
  };
  const turnable = { lever: [W, 1, -1.5, 0], ring: [L, 2, -.15, 1.25], arm: [T, 2, -1.75, 0] };
  PLAY.camera = {
    walls: [{ c: [0, -.06, 0], s: [2.08, 1.1, .56] }, { c: [0, .62, .02], s: [.44, .26, .36] }],
    list: [{ id: 'btn', c: [-.74, .57, .06], s: [.16, .10, .16] }, { id: 'lever', c: [-.90, .575, -.19], s: [.20, .07, .26] }, { id: 'dial', c: [-.45, .55, 0], s: [.25, .10, .25] }, { id: 'knob', c: [.74, .60, 0], s: [.32, .19, .30] }, { id: 'arm', c: [-.66, -.01, .32], s: [.16, .30, .07] },
      { id: 'eye0', c: [-1.115, .27, 0], s: [.05, .15, .15] }, { id: 'eye1', c: [1.115, .27, 0], s: [.05, .15, .15] },
      { id: 'ring', last: true, c: [0, -.07, .61], s: [.96, .96, .36], test: (p, g) => { const r = Math.hypot(p[0], p[1] + .07); return r < .50 + g && (r > .31 || p[2] < .74); } }], // the glass itself is not a part: a drag there turns the camera
    parts() { return this.list; },
    down(h) {
      h.last = h.x; if (h.id === 'btn') { btn.to = 1; fire(); } const t = turnable[h.id], s = { lever, ring, arm }[h.id];
      if (t) { const a = -s.x, d = V.sub(h.p, t[0]), k = Math.cos(a), q = Math.sin(a); h.rest = V.add(t[0], t[1] === 2 ? [k * d[0] - q * d[1], q * d[0] + k * d[1], d[2]] : [k * d[0] + q * d[2], d[1], k * d[2] - q * d[0]]); h.a = s.x; h.slip = null; s.to = s.x; s.hand = true; if (h.id === 'arm') timer = false; }
      if (h.id.startsWith('eye')) eyes[+h.id[3]].v += 7;
    },
    drag(h) {
      const t = turnable[h.id], s = { lever, ring, arm }[h.id], dx = h.x - h.px;
      if (t) { h.slip ??= h.a - follow(h.rest, t[0], t[1], h.x0, h.y0, h.a); h.f = follow(h.rest, t[0], t[1], h.x, h.y, h.f ?? h.a); const a = h.f + h.slip, lo = t[2], hi = t[3]; s.to = a < lo ? lo - Math.tanh(lo - a) * .08 : a > hi ? hi + Math.tanh(a - hi) * .08 : a; }
      if (h.id === 'dial') { dial.raw = (dial.raw ?? dial.to) + dx / (.125 * S.px) * .8; const n = Math.round(dial.raw / CLICK) * CLICK; dial.to = n; }
      if (h.id === 'knob') { const a = dx / (.15 * S.px); knob.x += a; knob.v = knob.v * .5 + a * 60 * .5; }
      if (h.id.startsWith('eye')) eyes[+h.id[3]].v += clamp((h.y - h.py) * .6 + dx * .3, -6, 6);
    },
    up(h, tap) {
      if (h.id === 'btn') btn.to = 0;
      if (h.id === 'lever') { lever.hand = false; lever.to = 0; if (tap) lever.stroke = true; }
      if (h.id === 'ring') { ring.hand = false; ring.to = tap ? (ring.x > .55 ? 0 : 1.1) : clamp(ring.x + ring.v * .10, 0, 1.1); }
      if (h.id === 'arm') { arm.hand = false; if (tap) arm.wind = true; else if (arm.x < -.25) timer = true; else arm.to = 0; }
      if (h.id === 'dial') { if (tap) dial.to += CLICK; dial.raw = null; }
      if (h.id === 'knob' && tap) knob.v += 11;
    },
    turned(x, z) { eyes.forEach(e => { e.v -= z * 3.2 + x * 1.2; }); },
    step(dt) {
      btn.step(dt); shot += dt; const was = lever.x;
      if (lever.stroke) { lever.to = -1.5; if (lever.x < -1.44) { lever.stroke = false; lever.to = 0; } }
      lever.step(dt, lever.hand ? 2600 : lever.stroke ? 260 : 190, lever.hand ? 95 : lever.stroke ? 20 : 13); if (lever.x > 0) { if (lever.v > 1.5) snd.click(1300, Math.min(.5, lever.v * .05), .025); lever.x = 0; lever.v *= -.28; }
      if (lever.x < was && !wound) { knob.x += (was - lever.x) * 1.4; const n = Math.floor(-lever.x / .16); if (n > tooth) { tooth = n; snd.click(3100, .22, .012); } } if (lever.x > -.05) tooth = 0;
      if (lever.x < -1.36 && !wound) { wound = true; buzz(8); snd.click(1700, .6, .03); }
      dial.step(dt); const n = Math.round(dial.x / CLICK); if (n !== notch) { notch = n; snd.click(3400, .35, .012); buzz(4); }
      if (!by('knob')) knob.x += knob.v * dt; knob.v *= Math.exp(-dt * 2.6);
      ring.step(dt, ring.hand ? 2200 : 90, ring.hand ? 85 : 12);
      if (arm.wind) { arm.to = -1.6; if (arm.x < -1.55) { arm.wind = false; timer = true; } }
      if (timer) { const q = Math.floor(arm.to / .09); arm.to = Math.min(0, arm.to + dt * .55); if (Math.floor(arm.to / .09) !== q) snd.click(4200, .10, .008); if (arm.to >= 0) { timer = false; btn.x = 1; fire(); } }
      arm.step(dt, arm.hand ? 2200 : arm.wind ? 160 : 700, arm.hand ? 85 : arm.wind ? 20 : 30);
      eyes.forEach(e => { e.step(dt); if (Math.abs(e.x) > 1.5) { e.x = Math.sign(e.x) * 1.5; e.v *= -.4; } });
      // before the first touch: now and then one part stirs
      if (!found.has('camera') && !CALM && (next -= dt) < 0) { next = 4.5; turnBy = turnBy === 'lever' ? 'ring' : 'lever'; if (turnBy === 'lever') lever.v = -5; else { ring.to = ring.to > .3 ? 0 : .6; } }
    },
    move(f, set) {
      const s = shot < .035 ? shot / .035 : shot < .10 ? 1 : shot < .20 ? 1 - ease((shot - .10) / .10) : 0, out = .13 * ring.x / 1.1; set(0, 0, 0, out, ring.x); set(9, 0, 0, out, 0);
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; set(1 + i, Math.sin(a) * -.165 * s, Math.cos(a) * -.165 * s, out, 0); }
      set(7, 0, -.052 * btn.x, 0, 0); set(8, 0, 0, 0, lever.x); set(10, 0, 0, 0, dial.x); set(11, 0, 0, 0, knob.x); set(12, 0, 0, 0, arm.x); set(13, 0, 0, 0, eyes[0].x); set(14, 0, 0, 0, eyes[1].x);
    },
    get state() { return { btn: btn.x, lever: lever.x, dial: dial.x, knob: knob.x, ring: ring.x, arm: arm.x, eye: eyes[0].x, wound, timer }; },
  };
  o.move = PLAY.camera.move;
}

// the wind bell: iron, clapper and paper strip are three pendulums, one hanging in the other. The clapper sounds only when it really meets the iron.
{ const o = OBJECTS.find(o => o.id === 'bell'), A = [0, 1.3, 0], B = [0, .74, 0], C = [0, -.44, 0], GAP = .29; o.swing = true;
  const pen = () => ({ x: 0, z: 0, u: 0, w: 0, to: null }), iron = pen(), clap = pen(), strip = pen(), tw = new Spring(9, 1.3); let t = 0, rang = 9;
  // a bottom that leans to +x turns about z, one that leans to +z about -x
  const rot = (a, p) => { const l = Math.hypot(...a); if (l < 1e-6) return p; const n = V.mul(a, 1 / l), c = Math.cos(l), s = Math.sin(l); return V.add(V.add(V.mul(p, c), V.mul(V.cross(n, p), s)), V.mul(n, V.dot(n, p) * (1 - c))); };
  const vec = q => [-q.z, 0, q.x], turnS = () => [-strip.z, tw.x, strip.x], bAt = () => V.add(A, rot(vec(iron), V.sub(B, A))), cAt = () => V.add(bAt(), rot(vec(clap), V.sub(C, B)));
  const inv = (a, at, home) => p => V.add(home, rot(V.mul(a, -1), V.sub(p, at)));
  const chime = g => { if (rang < .05) return; rang = 0; const f = 1975 * (1 + (Math.random() - .5) * .004); [[1, .5, 2.6], [1.003, .25, 2.9], [2.63, .22, 1.3], [4.41, .10, .6], [6.7, .05, .25]].forEach(([k, a, l]) => snd.tone(f * k, a * g, l * (.5 + .5 * g))); snd.click(5200, .25 * g, .01); buzz(5); };
  const pull = (q, k, c, dt, rx = 0, rz = 0) => { q.u += (-(q.x - rx) * k - q.u * c) * dt; q.w += (-(q.z - rz) * k - q.w * c) * dt; };
  PLAY.bell = {
    walls: [],
    parts() { return [{ id: 'strip', c: [0, -.97, 0], s: [.46, 1.06, .14], pose: inv(turnS(), cAt(), C) }, { id: 'iron', last: true, c: [0, .42, 0], s: [1.16, .86, 1.16], pose: inv(vec(iron), A, A), test: p => Math.hypot(p[0], p[2]) < .84 && p[1] < 1.02 - Math.hypot(p[0], p[2]) * .3 }]; },
    down(h) {
      const R = turn(); h.n = back(R, [0, 0, 1]); h.w = V.mad(ray(h.x, h.y).o, ray(h.x, h.y).d, h.t); h.at0 = h.w; h.dx = h.p[0]; const into = V.mul([h.n[0], 0, h.n[2]], -1);
      if (h.id === 'iron') { iron.u += into[0] * .9; iron.w += into[2] * .9; h.q = [iron.x, iron.z]; chime(.28); } else { strip.u += into[0] * 1.6; strip.w += into[2] * 1.6; tw.v += clamp(-h.dx * 22, -5, 5); h.q = [strip.x, strip.z]; }
    },
    // the finger holds on: the held point goes where the finger goes, in the plane that faces you
    drag(h) {
      const r = ray(h.x, h.y), k = V.dot(V.sub(h.at0, r.o), h.n) / V.dot(r.d, h.n), d = V.sub(V.mad(r.o, r.d, k), h.at0), q = h.id === 'iron' ? iron : strip, l = h.id === 'iron' ? Math.max(.5, 1.3 - h.p[1]) : 1.18 + Math.max(.25, -.44 - h.p[1]), m = h.id === 'iron' ? .42 : .95;
      let x = h.q[0] + d[0] / l, z = h.q[1] + d[2] / l; const n = Math.hypot(x, z) || 1, e = m * Math.tanh(n / m); q.to = [x / n * e, z / n * e];
    },
    up(h) { (h.id === 'iron' ? iron : strip).to = null; },
    turned(x, z) { iron.u += x * .22; iron.w += z * .22; clap.u += x * 1.15; clap.w += z * 1.15; strip.u += x * 1.1; strip.w += z * 1.1; tw.v += (x + z) * .5; },
    step(dt) {
      rang += dt; const wind = CALM ? 0 : 1, n = Math.ceil(dt * 240), h = dt / n;
      for (let i = 0; i < n; i++) { t += h; const g = wind * (.55 + .45 * Math.sin(t * .37)), wx = g * (1.1 * Math.sin(t * 1.1) + .6 * Math.sin(t * 2.3 + 1)), wz = g * .7 * Math.sin(t * .9 + 2);
        pull(iron, 17, .9, h); pull(clap, 23, .5, h); pull(strip, 27, 1.0, h, clap.x * .6, clap.z * .6);
        clap.u += (strip.x - clap.x) * 5 * h; clap.w += (strip.z - clap.z) * 5 * h; strip.u += wx * h * 1.6; strip.w += wz * h * 1.6; iron.u += wx * .05 * h; tw.v += wind * (Math.sin(t * .8) + .5 * Math.sin(t * 1.9)) * 1.5 * h;
        if (iron.to) pull(iron, 600, 42, h, ...iron.to); if (strip.to) { pull(strip, 600, 42, h, ...strip.to); pull(clap, 420, 24, h, ...strip.to); }
        for (const q of [iron, clap, strip]) { q.x += q.u * h; q.z += q.w * h; }
        const x = clap.x - iron.x, z = clap.z - iron.z, r = Math.hypot(x, z); if (r > GAP) { const nx = x / r, nz = z / r, v = (clap.u - iron.u) * nx + (clap.w - iron.w) * nz; clap.x = iron.x + nx * GAP; clap.z = iron.z + nz * GAP; if (v > 0) { clap.u -= nx * v * 1.3; clap.w -= nz * v * 1.3; iron.u += nx * v * .16; iron.w += nz * v * .16; if (v > .35) chime(clamp(v / 3.2, .15, 1)); } }
      }
      tw.step(dt); const b = bAt(), c = cAt(), a = turnS(); SWING.set([...vec(iron), 0, 0, 0, ...vec(clap), ...V.sub(b, B), ...a, ...V.sub(c, C)]);
    },
    get state() { return { iron: [iron.x, iron.z], clap: [clap.x, clap.z], strip: [strip.x, strip.z], rang }; },
  };
}

// the piano: every key goes down under a finger, a finger drawn along them plays them one by one; the right pedal lets the notes ring on
{ const o = OBJECTS.find(o => o.id === 'piano'), idle = o.move.bind(o), n = 14, w = 1.96 / n, X = i => -.98 + (i + .5) * w, WHITE = [0, 2, 4, 5, 7, 9, 11], keys = [];
  for (let i = 0; i < n; i++) keys.push({ id: i, c: [X(i), -.012, .275], s: [w, .075, .40], semi: WHITE[i % 7] + 12 * Math.floor(i / 7), tight: true });
  for (let i = 0; i < n - 1; i++) if (![2, 6].includes(i % 7)) keys.push({ id: keys.length, c: [X(i) + w / 2, .052, .205], s: [w * .66, .075, .25], semi: WHITE[i % 7] + 1 + 12 * Math.floor(i / 7), tight: true });
  const sp = keys.map(() => new Spring(620, 26)), notes = [], pedals = [0, 1, 2].map(i => ({ id: 'p' + i, c: [-.13 + i * .13, -.63, .12], s: [.10, .06, .20] })), ps = pedals.map(() => new Spring(420, 20)), down = i => [...held.values()].some(h => h.key === i);
  const damp = i => { const e = notes[i]; if (!e || !snd.a) return; notes[i] = null; const t = snd.a.currentTime; for (const g of e) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, .09); } };
  const press = (h, i, soft = 1) => { if (h.key === i) return; const was = h.key; h.key = i; if (was != null && !down(was)) { sp[was].to = 0; if (!ps[2].to) damp(was); } if (i == null) return; sp[i].to = 1; sp[i].v = Math.max(sp[i].v, 14); if (!snd.a) return; damp(i);
    const f = 261.63 * Math.pow(2, keys[i].semi / 12); notes[i] = [[1, .42, 2.6], [2.002, .16, 1.6], [3.006, .07, 1.0], [4.02, .035, .6]].map(([k, g, l]) => snd.tone(f * k, g * soft, l)); snd.click(700, .10 * soft, .02); };
  PLAY.piano = {
    walls: [{ c: [0, .30, -.10], s: [2.16, 1.32, .30] }, { c: [0, -.12, .24], s: [2.2, .1, .52] }, { c: [-1.045, .01, .24], s: [.11, .17, .54] }, { c: [1.045, .01, .24], s: [.11, .17, .54] }],
    parts: () => [...keys, ...pedals],
    down(h) { const i = h.id; if (typeof i === 'number') press(h, i); else ps[+i[1]].to = 1; },
    drag(h) { if (typeof h.id !== 'number') return; const m = Math.max(1, Math.ceil(Math.hypot(h.x - h.px, h.y - h.py) / 6)); for (let j = 1; j <= m; j++) { const q = pick(h.px + (h.x - h.px) * j / m, h.py + (h.y - h.py) * j / m); press(h, q && typeof q.id === 'number' ? q.id : null, .8); } },
    up(h) { if (typeof h.id === 'number') press(h, null); else { ps[+h.id[1]].to = 0; if (h.id === 'p2') notes.forEach((e, i) => { if (e && !down(i)) damp(i); }); } },
    step(dt) { sp.forEach(s => { s.step(dt, s.to ? 1700 : 620, s.to ? 58 : 24); if (s.x > 1.06) { s.x = 1.06; s.v *= -.2; } }); ps.forEach(s => s.step(dt)); },
    move(f, set) { if (!found.has('piano')) idle(f, set); else sp.forEach((s, i) => set(i, 0, 0, 0, .115 * s.x)); ps.forEach((s, i) => set(24 + i, 0, 0, 0, .20 * s.x)); },
    get state() { return { down: sp.map((s, i) => s.x > .5 ? i : -1).filter(i => i >= 0), pedal: ps.map(s => +s.x.toFixed(2)) }; },
  };
  o.move = PLAY.piano.move;
}

// page: the live object on top, ten thumbnails under it. One finger turns, two fingers zoom, arrow keys turn, 1 2 3 change the style.
const $ = s => document.querySelector(s), thumbs = [...document.querySelectorAll('#objects button')], looks = [...document.querySelectorAll('#styles button')];
function ui() {
  looks.forEach((b, i) => b.setAttribute('aria-pressed', i === S.to)); thumbs.forEach(b => b.setAttribute('aria-pressed', b.dataset.id === S.obj.id));
  const b = thumbs.find(b => b.dataset.id === S.obj.id), own = b.dataset.hint; $('#name').textContent = b.getAttribute('aria-label');
  $('#hint').textContent = own || TURN; $('#hint').hidden = !S.up || (own ? found.has(S.obj.id) : touched); // an object with parts says so until one of them has been touched
}
const TURN = $('#hint').textContent;
var touched, shown = 0; // until the first touch the page shows the three styles by itself
looks.forEach((b, i) => b.onclick = () => { touched = true; setStyle(i); });
const centre = now => { const b = thumbs.find(b => b.dataset.id === S.obj.id), box = $('#objects'); box.scrollTo({ left: b.offsetLeft - (box.clientWidth - b.offsetWidth) / 2, behavior: now ? 'auto' : 'smooth' }); };
const show = (id, quiet) => { const i = OBJECTS.findIndex(o => o.id === id); if (i < 0 || OBJECTS[i] === S.obj && S.up) return; const to = S.to; setObject(i); S.to = S.from = to; S.up = true; shown = S.time; ui();
  centre(quiet || CALM); };
thumbs.forEach(b => b.onclick = () => { touched = true; ui(); show(b.dataset.id); history.replaceState(null, '', '#' + b.dataset.id); });
addEventListener('hashchange', () => show(location.hash.slice(1)));

const tilt = p => Math.max(-1.35, Math.min(1.35, p)), pts = new Map(); let pinch = 0;
canvas.addEventListener('pointerdown', e => { if (e.button) return; if (!touched) { touched = true; ui(); } canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY, e.timeStamp]); S.grab = true; S.goal = null; S.vy = S.vp = 0; pinch = 0; });
canvas.addEventListener('pointermove', e => {
  const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1], dt = Math.max(4, e.timeStamp - p[2]) / 1000; pts.set(e.pointerId, [e.clientX, e.clientY, e.timeStamp]);
  if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) S.zoom = Math.max(.6, Math.min(5, S.zoom * d / pinch)); pinch = d; return; }
  if (pts.size > 2) return;
  const k = .0085 / Math.sqrt(S.zoom); S.yaw += dx * k; S.pitch = tilt(S.pitch + dy * k); S.vy = S.vy * .6 + dx * k / dt * .4; S.vp = S.vp * .6 + dy * k / dt * .4; S.moved = e.timeStamp;
});
const up = e => { if (!pts.delete(e.pointerId)) return; pinch = 0; if (!pts.size) { S.grab = false; if (e.timeStamp - (S.moved || 0) > 90) S.vy = S.vp = 0; S.vy = Math.max(-9, Math.min(9, S.vy)); S.vp = Math.max(-6, Math.min(6, S.vp)); } };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
['touchstart', 'touchmove', 'gesturestart'].forEach(n => canvas.addEventListener(n, e => e.preventDefault(), { passive: false })); // the page stays where it is while a finger is on the object
canvas.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); touched = true; S.zoom = Math.max(.6, Math.min(5, S.zoom * Math.exp(-e.deltaY * .01))); }, { passive: false }); // a pinch on a trackpad; a plain wheel scrolls
addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; const k = { ArrowLeft: [-.12, 0], ArrowRight: [.12, 0], ArrowUp: [0, -.12], ArrowDown: [0, .12] }[e.key];
  if (k && (k[0] || document.activeElement === canvas)) { touched = true; S.goal = null; S.idle = 0; S.yaw += k[0]; S.pitch = tilt(S.pitch + k[1]); e.preventDefault(); } if ('1' <= e.key && e.key <= '3' && e.key.length === 1) { touched = true; setStyle(+e.key - 1); } });
// the phone took the graphics away: start again, but not over and over
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); run(false); let last = 0; try { last = +sessionStorage.katachi || 0; sessionStorage.katachi = Date.now(); } catch { last = Date.now(); } if (Date.now() - last > 60000) location.reload(); else window.katachiFail(); });

// if frames come slowly, try fewer pixels; keep that only when it really helped (a phone in low power mode is capped at 30 anyway)
const A = { n: 0, sum: 0, base: 0, done: false };
function adapt(ms) {
  if (A.done || S.time < 2.5 || ms > 300 || S.mixing) return; A.sum += ms; if (++A.n < 60) return; const m = A.sum / A.n; A.n = A.sum = 0;
  if (A.base) { if (m > A.base * .85) { S.maxDpr = A.old; size(); A.done = true; } A.base = 0; return; }
  if (m > 21 && DPR > 1.5) { A.base = m; A.old = S.maxDpr; S.maxDpr = Math.max(1.5, DPR * .75); size(); }
}
let prev = 0, raf = 0, seen = true;
function loop(t) {
  raf = requestAnimationFrame(loop); const raw = t - prev; prev = t; step(Math.min(.05, Math.max(0, raw) / 1000)); render(); adapt(raw);
  if (!S.mixing && !S.grab && S.time - S.t0 > 1.2) warm(); // the other styles are made in the quiet after the first one is up
  if (!touched && !CALM && S.time - Math.max(S.t0, shown) > 4.5) setStyle((S.to + 1) % 3);
}
const run = on => { cancelAnimationFrame(raf); if (on && !Q.has('still')) { prev = performance.now(); raf = requestAnimationFrame(loop); } };
document.addEventListener('visibilitychange', () => run(!document.hidden && seen));
new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(seen && !document.hidden); }).observe(canvas);
let rs; addEventListener('resize', () => { clearTimeout(rs); rs = setTimeout(() => { const r = canvas.getBoundingClientRect(); if (Math.round(r.width * DPR) !== W || Math.round(r.height * DPR) !== H) { fit(); size(); centre(true); } if (Q.has('still')) render(); }, 80); });
const fit = () => { PAD[0] = $('header').offsetHeight + 6; PAD[1] = $('#foot').offsetHeight + (innerHeight > 480 ? 20 : 0); }; // room for the object: what the texts leave
fit(); size(); S.to = S.from = Math.max(0, STYLES.findIndex(s => s.id === Q.get('style'))); S.obj = null; show(OBJECTS.some(o => o.id === location.hash.slice(1)) ? location.hash.slice(1) : 'bowl', true);
render(); document.body.classList.add('live'); run(true);

} catch (e) { console.error(e); window.katachiFail(); }
})();
