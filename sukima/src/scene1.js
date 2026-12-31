// Scene 1: an iron drain grate seen from straight ahead, small flowers in its black slots, one wedge of sun on them
function scene1() {
  const G = Geo(41), { rr, gauss, R } = G, SX = i => i * GRATE.P, wall = { v: [], i: [] };
  // slot walls: a rounded outline pulled down through the thickness of the iron
  for (let s = -3; s <= 3; s++) {
    const pts = [], { SW, SL, SR } = GRATE; for (const [cx, cz, a0] of [[SW - SR, SL - SR, 0], [-(SW - SR), SL - SR, 1], [-(SW - SR), -(SL - SR), 2], [SW - SR, -(SL - SR), 3]]) for (let k = 0; k <= 14; k++) { const a = (a0 + k / 14) * Math.PI / 2; pts.push([cx + Math.cos(a) * SR, cz + Math.sin(a) * SR, Math.cos(a), Math.sin(a)]); }
    const rows = 8, n = pts.length, base = wall.v.length / 6; for (let r = 0; r <= rows; r++) for (const p of pts) { const t = r / rows, y = -GRATE.LIP - (GRATE.T - GRATE.LIP) * t, w = .10 * t; wall.v.push(SX(s) + p[0] + p[2] * w, y, p[1] + p[3] * w, -p[2], -.04, -p[3]); }
    for (let r = 0; r < rows; r++) for (let k = 0; k < n; k++) { const a = base + r * n + k, b = base + r * n + (k + 1) % n; wall.i.push(a, b, a + n, b, b + n, a + n); }
  }
  const plant = (o, f) => { G.joint(typeof o === 'object' ? o : {}); f(); G.sway = 0; G.j = 0; G.nod = 0; };
  // long thin stems swing slowly and far, short ones quick and little
  const swing = L => ({ amp: 2.1 * Math.pow(L / 13, 1.5) * rr(.85, 1.15), f: 1.45 * Math.pow(13 / L, .85) * rr(.9, 1.1), z: rr(.12, .19), nod: rr(.16, .26), nf: 2.5 * Math.pow(13 / L, .5) * rr(.85, 1.15), nz: rr(.15, .24) });
  const side = (p, sway, o) => { const st = G.joints[G.j].stem; G.joint({ stem: st, piv: p, pw: sway, nod: rr(.10, .20), nf: rr(3, 4.4), nz: rr(.08, .14), ...o }); G.nod = 1; G.sway = sway; }, back = j => { G.j = j; G.nod = 0; };
  const face = (yaw, tilt) => { const a = yaw * Math.PI / 180, t = tilt * Math.PI / 180; return [Math.sin(a) * Math.sin(t), Math.cos(t), Math.cos(a) * Math.sin(t)]; }; // tilt from straight up, yaw 0 = towards the viewer
  const flowerOn = (root, mid, head, ax, r0, r1, sway, o = {}) => { const a = V3.norm(ax), neck = V3.sub(head, V3.mul(a, o.neck ?? .9)); Object.assign(G.joints[G.j], swing(head[1] + 4.2), { piv: head, pw: 1 }); G.stem([root, ...mid, neck, head], r0, r1, { n: 60, m: 10, ...o }); G.sway = 1; G.nod = 1; return G.frame(head, a, rr(0, 6)); };

  const radial = (o, a, up) => { const n = V3.norm([-Math.cos(a) * Math.sin(up), Math.cos(up), -Math.sin(a) * Math.sin(up)]), f0 = G.frame(o, n), x = [Math.cos(a), 0, Math.sin(a)]; return G.frame(o, n, Math.atan2(V3.dot(x, f0.dir([0, 0, 1])), V3.dot(x, f0.dir([1, 0, 0])))); };
  // where a flower stands is said as it is seen: sideways and up in the picture (cm from the middle of the grate), and how high above the iron
  const E = 62 * Math.PI / 180, seen = (x, v, y) => [x, y, (y * Math.cos(E) - v) / Math.sin(E)];

  // daisies on the left: a big one, a smaller one, one half open, a bud, and their leaves in the slot between
  G.mark('daisy');
  plant(1.1, () => { const h = seen(-15.4, .7, 8.2), f = flowerOn([-17.6, -6.6, 7.2], [[-17.8, -2, 6.6], [-16.7, 3.4, 5.2]], h, [.05, .96, .27], .115, .09, 1); G.daisy(f, 5.0, 1.0, { petals: 23, lost: [7], torn: [15], old: [20] }); });
  G.mark('daisy');
  plant(2.7, () => { const h = seen(-6.3, 1.4, 7.2), f = flowerOn([-5.6, -6.6, 7.0], [[-5.4, -2, 6.4], [-5.8, 2.6, 4.6]], h, [-.08, .96, .27], .095, .07, 1); G.daisy(f, 3.5, .97, { petals: 20, lost: [3], torn: [11] }); });
  G.mark('daisy');
  plant(4.4, () => { const h = seen(-7.5, -2.2, 4.6), f = flowerOn([-6.4, -6.6, 7.6], [[-6.6, -2.4, 7.4], [-7.2, 1.6, 6.0]], h, [-.22, .95, .22], .08, .062, 1); G.daisy(f, 3.0, .34, { petals: 18, florets: 170, old: [1, 6], torn: [9] }); });
  G.mark('bud');
  plant(3.3, () => { const h = seen(-12.0, 2.0, 8.4), f = flowerOn([-12.3, -6.6, 6.8], [[-12.5, -1, 6.3], [-12.4, 3.6, 4.4]], h, [.3, .9, .2], .062, .05, 1); G.daisyBud(f, .42); });
  G.mark('leaves');
  for (let i = 0; i < 15; i++) plant({}, () => { const a = rr(0, 6.28), k = i / 15, p = [SX(-2) + gauss() * .7, rr(-3.6, -1.2), 8.4 + gauss() * 1.6]; Object.assign(G.joints[G.j], { piv: p, nod: .10, nf: rr(2.6, 4) }); G.nod = 1; G.weedLeaf(radial(p, a, rr(.75, 1.35)), rr(3.2, 6.6)); });

  // morning glory, slim and violet, seen from the side; its leaves stay low in the slot
  G.mark('glory');
  plant(5.9, () => {
    const root = [6.8, -6.8, 6.6], ax = V3.norm([-.20, .76, -.56]), top = seen(7.4, 2.6, 8.4), s = G.stem([root, [6.6, -1.5, 6.2], [6.1, 3.0, 4.4], [6.9, 6.2, 3.0], V3.sub(top, V3.mul(ax, .9)), top], .085, .062, { n: 90 }), J = G.j; Object.assign(G.joints[J], swing(12.6), { piv: top, pw: 1, amp: 1.6, nod: .20 }); G.sway = 1; G.nod = 1;
    G.bindweed(G.frame(top, ax, 1.0), 5.6, { slim: 1.05 });
    back(J); const b = s.at(.62), bh = V3.add(b.p, [-1.7, 1.5, .2]); side(b.p, b.sway, { nod: .14 }); G.stem([b.p, V3.add(b.p, [-.8, 1.5, -.1]), V3.add(bh, [-.1, .5, -.1]), bh], .042, .036, { sway0: b.sway, sway1: b.sway }); G.bindBud(G.frame(bh, [-.62, -.55, .3]), 1.5);
    for (const [t, az, L, up, sd] of [[.44, 200, 2.7, .55, .12], [.52, 20, 2.4, .3, .33], [.33, 75, 2.6, .15, .52]]) { const q = s.at(t), a = az * Math.PI / 180, d = [Math.cos(a), up, Math.sin(a)], e = V3.add(q.p, V3.mul(d, 1.0)); back(J); side(q.p, q.sway); G.stem([q.p, V3.add(q.p, [d[0] * .5, .5 * up + .3, d[2] * .5]), e], .036, .030, { n: 12, m: 6, sway0: q.sway, sway1: q.sway }); const n = V3.norm([-d[0] * .15 + gauss() * .2, 1, -d[2] * .15 + .2 + gauss() * .2]), f0 = G.frame(e, n), x = V3.norm([Math.cos(a), 0, Math.sin(a)]); G.bindLeaf(G.frame(e, n, Math.atan2(V3.dot(x, f0.dir([0, 0, 1])), V3.dot(x, f0.dir([1, 0, 0])))), L, { seed: sd }); }
  });

  // wood sorrel: a few leaves at the lit ends of the slots, black behind them, and many small flowers in groups
  const clump = (cx, cz, n, sx, sz, y0, y1, size, soil) => { for (let i = 0; i < n; i++) plant({ amp: rr(.10, .22), f: rr(3.2, 5), z: rr(.08, .14), nod: rr(.07, .16), nf: rr(5, 8), nz: rr(.09, .16) }, () => { const y = rr(y0, y1), lim = GRATE.SW - .35, x = soil ? cx + gauss() * sx : cx + Math.max(-lim, Math.min(lim, gauss() * sx)), z = cz + gauss() * sz, e = [x, y, z], root = soil ? [x + gauss() * .8, -.6, z + gauss() * .6] : [cx + gauss() * sx * .5, -7 + rr(0, 2), z + gauss() * .8], m = soil ? [(root[0] + x) / 2 + gauss() * .2, y * .55, (root[2] + z) / 2] : [(root[0] + x) / 2 + gauss() * .3, Math.min(-1, y * .4 - 3), (root[2] + z) / 2]; const f0 = [gauss() * .35, 1, gauss() * .35 + .22]; G.joints[G.j].piv = e; G.stem([root, m, e], .045, .032, { n: 18, m: 6 }); G.sway = 1; G.nod = 1; G.clover(G.frame(e, f0), size * (1 + gauss() * .25)); }); };
  G.mark('leaves');
  clump(SX(-3), 9.4, 5, .8, 1.3, -3.4, .6, .98); clump(SX(-1), 9.4, 8, .9, 1.6, -3.2, .7, .98); clump(SX(0), 9.8, 8, .9, 1.5, -3.4, .6, .92); clump(SX(1), 9.6, 7, .9, 1.4, -3.4, .5, .92); clump(SX(2), 9.2, 9, .9, 1.7, -3.2, .8, .98); clump(SX(3), 9.8, 6, .9, 1.2, -3.4, .4, .92);
  for (const s of [-3, -1, 0, 1, 2, 3]) clump(SX(s), 9.6, 9, .9, 1.7, -6, -3.6, .85);
  const sorrel = (s, x, v, y, size, yaw, tilt, open = 1, o) => G.mark('sorrel') && plant({}, () => { const h = seen(x, v, y), cx = SX(s) + Math.max(-1.2, Math.min(1.2, (x - SX(s)) * .5)) + gauss() * .2, cz = Math.min(11, h[2] + 1.6 + y * .25), f = flowerOn([cx, -6.5, cz], [[cx + gauss() * .15, -1.6, cz], [(cx + x) / 2 + gauss() * .25, y * .55, (cz + h[2]) / 2 + .2]], h, face(yaw + gauss() * 45, tilt * .72 + gauss() * 11), .036, .027, 1, { n: 34, m: 6, neck: .4, seed: .55 }); G.sorrel(f, size * 1.14 * (1 + gauss() * .10), open * rr(.80, 1), o); });
  for (const a of [[0, -.7, .3, 6.0, 1.06, -20, 34], [0, 1.2, -1.1, 5.2, .98, 40, 38], [0, -.4, -3.0, 4.4, 1.08, -10, 30], [0, 1.0, -4.8, 3.3, 1.04, 30, 36], [0, -.9, -7.0, 2.2, 1.0, -40, 38], [0, .9, -8.4, 1.5, .96, 20, 30],
    [1, 4.9, -5.2, 3.0, 1.0, -30, 36], [1, 7.2, -3.8, 3.8, .9, 50, 44, .8], [1, 7.3, -7.9, 1.9, 1.08, 25, 30],
    [2, 11.2, -1.2, 5.2, 1.0, -30, 36], [2, 13.2, .5, 6.2, .92, 60, 48, .7], [2, 12.5, -2.6, 4.6, 1.0, 20, 32], [2, 11.4, -4.2, 3.6, 1.02, -15, 34],
    [3, 17.9, .8, 6.0, 1.10, 0, 30], [3, 19.4, -1.7, 5.0, 1.06, 35, 34], [3, 18.3, -3.1, 4.4, .98, -40, 44, .85], [3, 17.8, -6.4, 2.8, 1.08, 10, 32], [-1, -4.6, -3.4, 3.4, .86, 60, 50, .7]]) sorrel(...a);

  // outside: weeds against the rim on the left and along the front, dead leaves, twigs
  G.mark('weeds');
  const blade = (x, y, z, L) => G.joint({ piv: [x, Math.max(1, y + L * .5), z], amp: .17 * L, f: 3.1 * Math.pow(4 / (L + .8), .7) * rr(.85, 1.2), z: rr(.08, .16) });
  const tuft = (x, z, n, L, spread) => { const y = z > GRATE.HZ + 1.9 || Math.abs(x) > GRATE.HX + 1.9 ? -.35 : -.9; for (let i = 0; i < n; i++) { const l = L * rr(.35, 1.15), px = x + gauss() * spread, pz = z + gauss() * spread * .6; blade(px, y, pz, l); G.grass([px, y, pz], rr(0, 6.28), l, rr(.045, .12), rr(.25, 1.1), rr(.5, 1.9)); } };
  tuft(9.5, 19.6, 70, 5.4, 1.7); tuft(14.8, 19.4, 40, 4.2, 1.6); tuft(-3.6, 19.8, 22, 3.2, 1.2); tuft(20.5, 19.3, 26, 3.0, 1.4); tuft(28.6, 5.0, 44, 4.6, 1.2); tuft(29.4, 11.0, 26, 3.6, 1.2); tuft(-28.0, 5.4, 46, 4.6, 1.3); tuft(-28.6, 9.0, 30, 3.8, 1.2); tuft(-16, 20.2, 24, 3.6, 1.8); tuft(17, 25.5, 22, 3.8, 1.6); tuft(29.5, 19.5, 20, 3.4, 1.6); tuft(28.6, -5, 20, 4.0, 1.2);
  for (let i = 0; i < 260; i++) { const s = R() < .75, x = s ? rr(-36, 36) : rr(27.5, 35) * (R() < .5 ? -1 : 1), z = s ? rr(19.4, 30) : rr(-24, 19); const l = rr(.8, 3.0); blade(x, 0, z, l); G.grass([x, -.45, z], rr(0, 6.28), l, rr(.035, .08), rr(.7, 1.45), rr(.2, 1.2), { n: 7 }); }
  const feather = (x, z, n, L, sx, sz) => { for (let i = 0; i < n; i++) plant({}, () => { const a = rr(0, 6.28), p = [x + gauss() * sx, -.4, z + gauss() * sz]; Object.assign(G.joints[G.j], { piv: p, nod: .12, nf: rr(2.4, 4) }); G.nod = 1; G.weedLeaf(radial(p, a, rr(.35, 1.25)), L * rr(.6, 1.15)); }); };
  feather(-28.0, 6.4, 44, 4.4, .8, 1.9); feather(12.2, 20.0, 18, 3.4, 1.4, .4);
  clump(5.6, 20.0, 15, 1.9, .7, .6, 2.6, 1.05, true); clump(1.6, 20.6, 7, 1.0, .6, .4, 1.6, .95, true); clump(-27.6, 9.6, 7, .8, 1.0, .5, 1.8, .9, true);
  plant({}, () => { const h = [.6, 3.4, 20.6], f = flowerOn([1.0, -.6, 21.0], [[1.1, 1.2, 20.9]], h, face(-15, 32), .04, .03, 1, { n: 24, m: 6, neck: .4, seed: .55 }); Object.assign(G.joints[G.j], swing(4.5)); G.sorrel(f, 1.12, 1); });
  G.j = 0;
  const rosette = (x, z, n, L) => { for (let i = 0; i < n; i++) plant(i + x, () => { const a = i * 2.4 + gauss() * .35, k = i / n; Object.assign(G.joints[G.j], { piv: [x, 1, z], nod: .035, nf: rr(4, 6) }); G.nod = 1; G.weedLeaf(radial([x + Math.cos(a) * .12, .22 + k * .18, z + Math.sin(a) * .12], a, .12 + k * .75 + gauss() * .12), L * (1.1 - .55 * k) * (1 + gauss() * .18)); }); };
  rosette(32.4, 14.6, 14, 3.6); rosette(-24.5, 22.5, 12, 3.2); rosette(27.5, 25.5, 11, 2.8);
  const lying = (x, y, z, L, W, yaw, ax = [gauss() * .2, 1, gauss() * .2], o) => { G.j = 0; G.nod = 0; G.sway = 0; G.dryLeaf(G.frame([x, y, z], ax, yaw), L, W, o); };
  lying(26.0, .15, 19.4, 4.4, 1.15, -.45, [.1, 1, .25], { curl: 1.0, bend: .4, seed: .15 }); lying(-29.2, .1, 12.6, 4.2, 1.3, 1.9, [.2, 1, .1]); lying(-13.5, .05, 21.6, 3.8, 1.1, 2.2); lying(15.5, .1, 27.0, 3.8, 1.0, 4.0); lying(-6.6, -.0, 26.5, 3.4, .9, 3.0); lying(32.0, .1, 8.2, 3.0, .8, 1.2); lying(-19.4, .1, -11.6, 3.0, .75, .9, [.05, 1, .1], { curl: .8, seed: .7 });
  G.mark('inside');
  for (let i = 0; i < 9; i++) lying(SX(i % 7 - 3) + gauss() * .8, rr(-5.6, -4.4), rr(5, 10), rr(2.4, 4), rr(.7, 1.1), rr(0, 6), [gauss() * .5, 1, gauss() * .5]);
  G.mark('weeds');
  for (let i = 0; i < 26; i++) { const x = rr(-35, 35), z = i < 20 ? rr(19.6, 29) : rr(-22, 18), px = i < 20 ? x : 30 + rr(-2, 4), a = rr(0, 6.28), L = rr(1.5, 5.5), y = rr(-.05, .2); G.stem([[px, y, z], [px + Math.cos(a) * L * .5, y + rr(0, .25), z + Math.sin(a) * L * .5 + gauss() * .3], [px + Math.cos(a) * L, y - .05, z + Math.sin(a) * L]], rr(.05, .11), .03, { mat: M.twig, n: 14, m: 6, sway1: 0, seed: R(), bump: .2 }); }
  // a daisy petal that came down on the iron
  G.mark('petal');
  for (const [x, z, a] of [[-9.2, 13.6, .6]]) { G.j = 0; G.sway = 0; const f = G.frame([x, .05, z], [.06, 1, .1], a), sd = R(); G.sheet(14, 8, (u, v) => { const q = v * 2 - 1, w = .27 * (.4 + .6 * sstep(0, .5, u)) * Math.sqrt(Math.max(0, 1 - Math.pow(u, 7))); return f([(u - .5) * 1.7, .06 + .12 * Math.pow(u * 2 - 1, 2) + q * q * .05, q * w]); }, { mat: M.petal, seed: sd }); }

  // the patch of sun: half planes in ground coordinates (nx, nz, distance, softness), then leaves along its edge
  const pl = (x0, z0, x1, z1, soft) => { const n = V3.norm([-(z1 - z0), 0, x1 - x0]); return [n[0], n[2], n[0] * x0 + n[2] * z0, soft]; };
  // one clean wedge falling from the top middle; the lower left corner is taken by a branch close by
  const patch = [pl(-3.4, -19.5, -25, 2.4, 1.5), pl(-1.0, -19.5, 26.5, 5.2, 1.5), pl(-30, 8.0, -7, 25.5, 1.5), pl(-20, 33, 40, 33, 1.5)];
  { const C = [4, 6]; patch.forEach(p => { if (p[0] * C[0] + p[1] * C[1] - p[2] > 0) { p[0] *= -1; p[1] *= -1; p[2] *= -1; } }); }
  const canopy = [], RL = rng(9), r2 = (a, b) => a + (b - a) * RL(), di = (x, z) => patch.map(p => p[0] * x + p[1] * z - p[2]);
  // leaves outside the wedge close it; along its two long sides they hardly reach in, in the corner they do
  for (let i = 0; i < 4000 && canopy.length < 420; i++) { const x = r2(-50, 50), z = r2(-50, 50), k = di(x, z), d = Math.max(...k), low = k[2] >= d - 1.5; if (d < (low ? -2.4 : -.2) || d > 12 || RL() > Math.exp(-Math.abs(d - 1) * .16)) continue; const L = r2(1.5, 3.6); canopy.push([x, z, L, L * r2(.30, .46), r2(-.5, 1.6) + (RL() < .3 ? 2 : 0), low ? r2(.4, .9) : r2(.8, 1.6), RL(), 0]); }
  for (const [x, z, a, L] of [[-17.5, 13.4, .5, 3.6], [-13.4, 15.4, .9, 3.4], [-9.6, 16.4, -.5, 3.8], [-15.2, 18.8, .2, 3.6], [-10.6, 20.2, 1.1, 3.4], [-21.5, 9.6, .7, 3.4]]) canopy.push([x, z, L, L * .42, a, 1.0, RL(), 0]);
  const sky = d => { const a = Math.max(0, V3.dot(d, V3.norm([-.55, .75, .30]))), b = Math.max(0, V3.dot(d, V3.norm([.3, .8, -.6]))), A = Math.pow(a, 7) * .55, B = Math.pow(b, 10) * .30; return [.020 + .55 * A + .75 * B, .026 + .78 * A + .85 * B, .028 + 1.05 * A + .92 * B]; };
  return { plants: G.data(), joints: G.joints, marks: G.marks, sheets: G.sheets, walls: { v: new Float32Array(wall.v), i: new Uint32Array(wall.i) }, tris: G.count(), half: 48, box: [-36, -9, -32, 36, 17, 32], sun: [-.28, .80, -.53], sunE: [11.5, 9.9, 7.6], patch, canopy, sky, wb: [1.02, 1, .97] };
}
