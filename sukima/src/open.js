// The opening. The page shows seven lines while the scene is made (open.html); then the light comes up as a lens would open, in stops, and the lines part to the
// rims of the real gaps. Nothing here touches the view, and at the end nothing of it is left
const Opening = (P, g, off) => {
  const gap = document.getElementById('gap'), EX = P.ex, UP = 1.5, o = { t: -1, on: true }; let was = 0;
  const gone = () => { gap.style.transition = 'opacity .2s'; gap.style.opacity = 0; }; addEventListener('pointerdown', gone, { once: true }); addEventListener('wheel', gone, { once: true, passive: true }); // once the view is turned the lines would stand wrong
  // Before every picture. The first one is drawn in the dark: there the card still learns its programs, and no time passes.
  // It goes by the clock, as the lines do: a slow machine shows fewer pictures, not a longer opening
  o.step = dt => {
    const now = performance.now(); if (o.t < 0) { o.t = 0; P.ex = EX / 256; return; }
    if (!was) { was = now; for (let e, i = 0; i < 9 && (e = g.getError()); i++) if (e === g.OUT_OF_MEMORY) off(); gap.className = 'lit'; setTimeout(() => gap.remove(), 1700); }
    o.t += Math.max(dt, Math.min(.2, (now - was) / 1000)); was = now; const u = Math.max(0, 1 - o.t / UP); P.ex = u ? EX * Math.pow(2, -8 * Math.pow(u, 1.45)) : EX; o.on = u > 0;
  };
  return o;
};
