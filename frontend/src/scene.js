// Draws one synthetic before/after tile and the demo buildings on it.
// Nothing here is real imagery or real model output.
const N = 1024, RES = 2;
  const rng = (a) => () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const TILT = -0.16;
  const rot = ([x, y]) => {
    const c = Math.cos(TILT), s = Math.sin(TILT), dx = x - N / 2, dy = y - N / 2;
    return [N / 2 + dx * c - dy * s, N / 2 + dx * s + dy * c];
  };
  const ROOFS = ['#8a4a3c', '#9c5746', '#7a4136', '#a5614c', '#a9a59b', '#918e86', '#c0bcb1', '#d3d0c6', '#7f8482', '#b3a48c'];

  // ---- layout -------------------------------------------------------------
  function layout() {
    const r = rng(20170919), out = [], greens = [], roads = [];
    const BW = 214, BH = 168, SX = 30, SY = 26;
    for (let row = -2; row < 7; row++) for (let col = -2; col < 6; col++) {
      const x0 = -40 + col * (BW + SX), y0 = -30 + row * (BH + SY);
      if (row === 2 && col === 2) { greens.push([x0, y0, BW, BH]); continue; }
      for (let side = 0; side < 2; side++) {
        let x = x0 + 4;
        while (x < x0 + BW - 26) {
          let w = 34 + r() * 40; if (x + w > x0 + BW - 24) w = x0 + BW - 4 - x;
          const d = 52 + r() * 24, y = side ? y0 + BH - 4 - d : y0 + 4;
          if (r() > 0.045) {
            const k = r(), g = 2;
            let p = [[x + g, y], [x + w - g, y], [x + w - g, y + d], [x + g, y + d]];
            if (k > 0.72 && w > 44) { const cx = w * 0.48, cy = d * 0.45; p = side
              ? [[x + g, y + cy], [x + cx, y + cy], [x + cx, y], [x + w - g, y], [x + w - g, y + d], [x + g, y + d]]
              : [[x + g, y], [x + w - g, y], [x + w - g, y + d], [x + cx, y + d], [x + cx, y + cy], [x + g, y + cy]]; }
            out.push({ local: p, box: [x + g, y, w - 2 * g, d], h: 0.5 + r() * 1.3, roof: ROOFS[Math.floor(r() * ROOFS.length)], seed: Math.floor(r() * 1e9) });
          }
          x += w;
        }
      }
      roads.push([x0, y0, BW, BH]);
    }
    return { out, greens, roads };
  }

  // ---- demo grades ----------------------------------------------------------
  function grade(list) {
    const r = rng(77); let id = 0;
    for (const b of list) {
      b.poly = b.local.map(rot);
      const xs = b.poly.map((p) => p[0]), ys = b.poly.map((p) => p[1]);
      b.x0 = Math.min(...xs); b.x1 = Math.max(...xs); b.y0 = Math.min(...ys); b.y1 = Math.max(...ys);
      b.cx = (b.x0 + b.x1) / 2; b.cy = (b.y0 + b.y1) / 2;
      b.inside = b.x0 > 6 && b.y0 > 6 && b.x1 < N - 6 && b.y1 < N - 6;
      const d = Math.hypot(b.cx - 650, b.cy - 400) / 430, k = r();
      b.label = 0;
      const p = Math.max(0, 0.96 - d * 0.78);
      if (k < p) { const j = r() + (0.45 - d) * 0.5; b.label = j > 0.6 ? 3 : j > 0.34 ? 2 : 1; }
      if (!b.inside) b.label = Math.min(b.label, 1);
      b.look = b.label; b.missed = false;
    }
    const inside = list.filter((b) => b.inside);
    inside.forEach((b) => (b.id = ++id));
    // Known failure case: a pancake collapse keeps an intact-looking roof.
    const hidden = inside.filter((b) => b.label === 3)[1];
    if (hidden) { hidden.look = 0; hidden.missed = true; }
    for (const b of inside) {
      let c = b.look; const e = r();
      if (!b.missed && b.look > 0 && e < 0.14) c += b.look === 1 ? 0.65 : b.look === 2 ? -0.7 : -0.6;
      if (b.look === 0 && !b.missed && e < 0.02) c += 0.8;
      const sharp = 1.5 + r() * r() * 3.4;
      b.logits = [0, 1, 2, 3].map((g) => -sharp * Math.abs(g - c) + (r() - 0.5) * 1.1);
      b.pred = b.logits.indexOf(Math.max(...b.logits));
    }
    return inside;
  }
  const probs = (logits, T) => {
    const m = Math.max(...logits), e = logits.map((v) => Math.exp((v - m) / T)), s = e.reduce((a, b) => a + b, 0);
    return e.map((v) => v / s);
  };

  // ---- drawing ----------------------------------------------------------------
  const path = (g, p) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
  const shade = (hex, k) => {
    const n = parseInt(hex.slice(1), 16), f = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
    return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  };
  function blob(g, r, x, y, R, k = 9, rough = 0.45) {
    g.beginPath();
    for (let i = 0; i < k; i++) { const a = (i / k) * 6.283, q = R * (1 - rough / 2 + r() * rough); g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); }
    g.closePath();
  }
  const RUB = ['#b8b0a2', '#9a9185', '#7d766c', '#cfc8ba', '#5b5650', '#a2887a', '#8b5a4c', '#474340', '#ded8cb'];
  function rubble(g, r, x, y, w, h, n) {
    for (let i = 0; i < n; i++) {
      const px = x + r() * w, py = y + r() * h, s = 1 + r() * r() * 7;
      g.save(); g.translate(px, py); g.rotate(r() * 3.14); g.fillStyle = 'rgba(25,22,20,.42)'; g.fillRect(-s / 2 + 1, -s / 3 + 1.2, s, s * 0.7);
      g.fillStyle = RUB[Math.floor(r() * RUB.length)]; g.fillRect(-s / 2, -s / 3, s, s * (0.35 + r() * 0.5)); g.restore();
    }
    for (let i = 0; i < n / 22; i++) { g.strokeStyle = r() > 0.5 ? '#3b3733' : '#d8d2c6'; g.lineWidth = 0.9; const px = x + r() * w, py = y + r() * h, a = r() * 6.28, l = 5 + r() * 12; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); g.stroke(); }
  }
  function tree(g, r, x, y, R) {
    g.fillStyle = 'rgba(18,22,16,.38)'; blob(g, r, x + R * 0.42, y + R * 0.5, R, 10); g.fill();
    const c = ['#3d4f2f', '#4a5e37', '#566b40', '#35462b'];
    g.fillStyle = c[Math.floor(r() * 4)]; blob(g, r, x, y, R, 11); g.fill();
    for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? 'rgba(125,146,88,.42)' : 'rgba(28,38,22,.36)'; blob(g, r, x + (r() - 0.6) * R, y + (r() - 0.6) * R, R * (0.2 + r() * 0.28), 7); g.fill(); }
  }
  function intactRoof(g, b, sun) {
    const r = rng(b.seed), [x, y, w, d] = b.box;
    g.fillStyle = 'rgba(16,18,24,.5)'; g.save(); g.translate(sun[0] * b.h, sun[1] * b.h); path(g, b.local); g.fill(); g.restore();
    path(g, b.local); g.fillStyle = b.roof; g.fill();
    g.save(); path(g, b.local); g.clip();
    for (let i = 0; i < 16; i++) { g.fillStyle = r() > 0.5 ? 'rgba(255,250,240,.07)' : 'rgba(20,15,12,.09)'; blob(g, r, x + r() * w, y + r() * d, 4 + r() * 15, 8, 0.8); g.fill(); }
    if (r() > 0.45) { g.fillStyle = shade(b.roof, r() > 0.5 ? 1.17 : 0.83); const s = 0.3 + r() * 0.35; r() > 0.5 ? g.fillRect(x, y, w * s, d) : g.fillRect(x, y + d * (1 - s), w, d * s); }
    if (r() > 0.5) { const q = 9 + r() * 6, px = x + 5 + r() * (w - q - 10), py = y + 5 + r() * (d - q - 10); g.fillStyle = 'rgba(16,18,24,.45)'; g.fillRect(px + 3, py + 4, q, q); g.fillStyle = shade(b.roof, 1.32); g.fillRect(px, py, q, q); }
    for (let i = 0, n = 1 + r() * 3; i < n; i++) { const px = x + 6 + r() * (w - 12), py = y + 6 + r() * (d - 12); g.fillStyle = 'rgba(16,18,24,.45)'; g.beginPath(); g.arc(px + 1.5, py + 2, 2.6, 0, 7); g.fill(); g.fillStyle = r() > 0.4 ? '#26282b' : '#dcdad3'; g.beginPath(); g.arc(px, py, 2.5, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(px - 1, py - 1, 1, 1); }
    if (r() > 0.6) { const n = 2 + Math.floor(r() * 3), px = x + 6 + r() * (w * 0.4), py = y + 6 + r() * (d * 0.5); for (let i = 0; i < n; i++) { g.fillStyle = '#dfe5e6'; g.fillRect(px + i * 6, py, 4, 7); g.fillStyle = 'rgba(40,60,70,.4)'; g.fillRect(px + i * 6, py + 5, 4, 2); } }
    g.restore();
    path(g, b.local); g.strokeStyle = shade(b.roof, 0.66); g.lineWidth = 2; g.stroke();
    g.strokeStyle = shade(b.roof, 1.36); g.lineWidth = 1.1; g.beginPath(); g.moveTo(x + 1, y + d - 1); g.lineTo(x + 1, y + 1); g.lineTo(x + w - 1, y + 1);
    if (b.local.length === 4) g.stroke();
  }
  function damage(g, b) {
    const r = rng(b.seed + 5), [x, y, w, d] = b.box;
    if (b.look === 1) {
      g.save(); path(g, b.local); g.clip();
      for (let i = 0; i < 3; i++) { const px = x + w * (0.15 + r() * 0.7), py = y + d * (0.15 + r() * 0.7); g.fillStyle = '#3a342f'; blob(g, r, px, py, 3 + r() * 5, 8, 0.9); g.fill(); rubble(g, r, px - 6, py - 5, 12, 11, 16); }
      if (r() > 0.35) { const q = w * 0.38, px = x + r() * (w - q), py = y + r() * (d * 0.55); g.save(); g.translate(px, py); g.rotate((r() - 0.5) * 0.3); g.fillStyle = '#2d63b0'; g.fillRect(0, 0, q, d * 0.36); g.strokeStyle = '#6f9cdb'; g.lineWidth = 0.9; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(0, (d * 0.36 * i) / 4); g.lineTo(q, (d * 0.36 * i) / 4 + r() * 3 - 1.5); g.stroke(); } g.restore(); }
      g.restore(); rubble(g, r, x + w * r() * 0.6, y + d - 2, w * 0.4, 8, 26);
    }
    if (b.look === 2) {
      const left = r() > 0.5, s = 0.42 + r() * 0.16, bx = left ? x - 3 : x + w * (1 - s), bw = w * s + 3;
      g.save(); g.beginPath(); const n = 8, ex = left ? bx + bw : bx, fx = left ? bx - 5 : bx + bw + 5;
      g.moveTo(fx, y - 5); for (let i = 0; i <= n; i++) g.lineTo(ex + (r() - 0.5) * 13, y - 4 + ((d + 8) * i) / n); g.lineTo(fx, y + d + 6); g.closePath();
      g.fillStyle = '#6d665d'; g.fill(); g.clip(); rubble(g, r, bx - 6, y - 5, bw + 12, d + 11, 380); g.restore();
      rubble(g, r, left ? x - 12 : x + w - 4, y - 6, 16, d + 14, 95); rubble(g, r, bx, y + d - 2, bw, 13, 70);
    }
    if (b.look === 3) {
      g.fillStyle = 'rgba(176,167,152,.42)'; blob(g, r, x + w / 2, y + d / 2, Math.max(w, d) * 0.86, 15, 0.35); g.fill();
      g.fillStyle = '#756e65'; blob(g, r, x + w / 2, y + d / 2, Math.min(w, d) * 0.6, 13, 0.4); g.fill();
      rubble(g, r, x - 8, y - 8, w + 16, d + 16, 340); rubble(g, r, x + 1, y + 1, w - 2, d - 2, 480);
      for (let i = 0; i < 4; i++) { g.save(); g.translate(x + w * (0.2 + r() * 0.6), y + d * (0.2 + r() * 0.6)); g.rotate(r() * 3); const q = 9 + r() * 12; g.fillStyle = 'rgba(20,18,16,.5)'; g.fillRect(-q / 2 + 2, -q / 4 + 3, q, q * 0.55); g.fillStyle = shade(b.roof, 0.9 + r() * 0.3); g.fillRect(-q / 2, -q / 4, q, q * 0.55); g.restore(); }
    }
  }
  function paint(L, after) {
    const c = document.createElement('canvas'); c.width = c.height = N * RES;
    const g = c.getContext('2d', { willReadFrequently: true }), r = rng(9), sun = after ? [8, 7] : [6, 9];
    g.scale(RES, RES); g.fillStyle = '#66676a'; g.fillRect(0, 0, N, N);
    g.save(); g.translate(N / 2, N / 2); g.rotate(TILT); g.translate(-N / 2, -N / 2); if (after) g.translate(2.5, -1.5);
    for (const [x, y, w, h] of L.roads) { g.fillStyle = '#9b978d'; g.fillRect(x - 5, y - 5, w + 10, h + 10); g.fillStyle = '#857f74'; g.fillRect(x, y, w, h); for (let i = 0; i < 26; i++) { g.fillStyle = r() > 0.5 ? 'rgba(210,200,180,.16)' : 'rgba(50,45,38,.16)'; blob(g, r, x + r() * w, y + r() * h, 5 + r() * 16, 8, 0.8); g.fill(); } }
    g.strokeStyle = 'rgba(232,230,222,.42)'; g.lineWidth = 1.2; g.setLineDash([9, 10]);
    for (let i = -2; i < 7; i++) { const x = -55 + i * 244; g.beginPath(); g.moveTo(x, -300); g.lineTo(x, 1330); g.stroke(); } g.setLineDash([]);
    const t = rng(41);
    for (const [x, y, w, h] of L.greens) {
      g.fillStyle = '#9b978d'; g.fillRect(x - 5, y - 5, w + 10, h + 10); g.fillStyle = '#6d7650'; g.fillRect(x, y, w, h);
      g.strokeStyle = '#b9ae98'; g.lineWidth = 7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y + h); g.moveTo(x + w, y); g.lineTo(x, y + h); g.stroke();
      g.fillStyle = '#b9ae98'; g.beginPath(); g.arc(x + w / 2, y + h / 2, 21, 0, 7); g.fill(); g.fillStyle = '#6b8a93'; g.beginPath(); g.arc(x + w / 2, y + h / 2, 10, 0, 7); g.fill();
      for (let i = 0; i < 40; i++) { const px = x + 8 + t() * (w - 16), py = y + 8 + t() * (h - 16), q = 6 + t() * 8; if (Math.abs(Math.abs(px - x - w / 2) / w - Math.abs(py - y - h / 2) / h) > 0.07) tree(g, t, px, py, q); }
      if (after) for (let i = 0; i < 8; i++) { const px = x + 58 + (i % 4) * 25, py = y + (i < 4 ? 18 : 128); g.fillStyle = 'rgba(16,18,24,.4)'; g.fillRect(px + 3, py + 3, 19, 13); g.fillStyle = i % 3 ? '#eceae4' : '#2d63b0'; g.fillRect(px, py, 19, 13); g.fillStyle = 'rgba(0,0,0,.13)'; g.fillRect(px, py + 6.5, 19, 6.5); }
    }
    for (const b of L.out) { if (after && b.look === 3) continue; intactRoof(g, b, sun); }
    if (after) for (const b of L.out) if (b.look) damage(g, b);
    for (const [x, y, w, h] of L.roads) for (let i = 0; i < 9; i++) if (t() > 0.35) tree(g, t, x + 10 + t() * (w - 20), t() > 0.5 ? y - 5 : y + h / 2 + (t() - 0.5) * 9, 4.5 + t() * 6);
    const q = rng(after ? 501 : 500), col = ['#e8e8e6', '#c9ccd0', '#2f3236', '#8f1f22', '#33527a', '#f1f1ee', '#6d7074'];
    for (const [x, y, w, h] of L.roads) for (let i = 0; i < (after ? 6 : 11); i++) { const v = q() > 0.62, px = v ? x - 11 : x + q() * w, py = v ? y + q() * h : y - 11; g.fillStyle = 'rgba(12,14,18,.5)'; g.fillRect(px + 1.4, py + 1.6, v ? 5 : 10, v ? 10 : 5); g.fillStyle = col[Math.floor(q() * 7)]; g.fillRect(px, py, v ? 5 : 10, v ? 10 : 5); g.fillStyle = 'rgba(15,20,28,.55)'; g.fillRect(px + (v ? 0.7 : 3), py + (v ? 3 : 0.7), v ? 3.6 : 3, v ? 3 : 3.6); }
    g.restore();
    // Sensor noise and a slightly different light on the second date.
    const im = g.getImageData(0, 0, N * RES, N * RES), p = im.data, z = rng(after ? 3 : 4), [kr, kg, kb, o] = after ? [0.93, 0.95, 0.97, 15] : [1.02, 1, 0.95, 0];
    for (let i = 0; i < p.length; i += 4) { const n = (z() - 0.5) * 19; const R = p[i] * kr + o + n, G = p[i + 1] * kg + o + n, B = p[i + 2] * kb + o + n, Y = 0.3 * R + 0.59 * G + 0.11 * B; p[i] = Y + (R - Y) * 0.4; p[i + 1] = Y + (G - Y) * 0.4; p[i + 2] = Y + (B - Y) * 0.4; }
    g.putImageData(im, 0, 0);
    return c;
  }

let made;
export { N, probs, path };
export function makeScene() {
  if (!made) { const L = layout(), list = grade(L.out); made = { list, byId: Object.fromEntries(list.map((b) => [b.id, b])), pre: paint(L, false), post: paint(L, true) }; }
  return made;
}
