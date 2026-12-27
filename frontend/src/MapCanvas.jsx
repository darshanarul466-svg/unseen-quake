import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { ChevronsLeftRight } from 'lucide-react';
import { N, path } from './scene.js';
import { GRADES, calm, clamp, fit, useSize } from './lib.js';

const inside = (p, x, y) => {
  let hit = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
};
const FILL = [0, 0.38, 0.46, 0.54];

const MapCanvas = forwardRef(function MapCanvas({ scene, sel, onSelect, shown, mode, tagLeft }, api) {
  const box = useRef(), cv = useRef(), [w, h] = useSize(box);
  const [cut, setCut] = useState(0.42), [hover, setHover] = useState(false);
  const cam = useRef(null), goal = useRef(null), raf = useRef(0), draw = useRef(() => {});
  const ptrs = useRef(new Map()), moved = useRef(0), sliding = useRef(false);

  const mid = w / 2, cutX = w * cut;
  const minZoom = () => Math.max(w, h) / N;
  const keepIn = (c) => {
    c.z = clamp(c.z, minZoom(), 6);
    const hx = w / 2 / c.z, hy = h / 2 / c.z;
    c.x = clamp(c.x, hx, N - hx); c.y = clamp(c.y, hy, N - hy);
    return c;
  };
  const toScreen = (c, x, y) => [mid + (x - c.x) * c.z, h / 2 + (y - c.y) * c.z];
  const toGround = (c, x, y) => [c.x + (x - mid) / c.z, c.y + (y - h / 2) / c.z];

  draw.current = () => {
    const c = cam.current;
    if (!c || !w || !h) return;
    const g = fit(cv.current, w, h), x = mode === 'split' ? cutX : mode === 'before' ? w : 0;
    const side = (img, x0, x1, after) => {
      if (x1 <= x0) return;
      g.save(); g.beginPath(); g.rect(x0, 0, x1 - x0, h); g.clip();
      g.translate(mid - c.x * c.z, h / 2 - c.y * c.z); g.scale(c.z, c.z);
      g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, N, N);
      if (after) for (const b of scene.list) {
        if (!shown(b)) continue;
        path(g, b.poly);
        if (b.pred) { g.globalAlpha = FILL[b.pred]; g.fillStyle = GRADES[b.pred].color; g.fill(); g.globalAlpha = 1; }
        g.lineWidth = (b.pred ? 2 : 1) / c.z; g.strokeStyle = b.pred ? GRADES[b.pred].color : 'rgba(255,255,255,.55)'; g.stroke();
      }
      const b = scene.byId[sel];
      if (b) { path(g, b.poly); g.lineJoin = 'round'; g.lineWidth = 6 / c.z; g.strokeStyle = 'rgba(0,0,0,.55)'; g.stroke(); g.lineWidth = 3 / c.z; g.strokeStyle = '#fff'; g.stroke(); }
      g.restore();
    };
    side(scene.pre, 0, x, false); side(scene.post, x, w, true);
  };

  const run = () => {
    cancelAnimationFrame(raf.current);
    let last = performance.now();
    const step = (now) => {
      const c = cam.current, t = goal.current, k = calm() ? 1 : 1 - Math.exp(-Math.max(0, now - last) / 80); last = now;
      let far = 0;
      for (const q of ['x', 'y', 'z']) { const d = t[q] - c[q]; c[q] += d * k; far = Math.max(far, Math.abs(d) / (q === 'z' ? 1 : 400)); }
      if (far < 0.0008) Object.assign(c, t);
      draw.current();
      if (far >= 0.0008) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  useEffect(() => {
    if (!w || !h) return;
    if (!cam.current) { goal.current = keepIn({ x: 610, y: 440, z: minZoom() * 1.12 }); cam.current = { ...goal.current }; }
    else keepIn(goal.current);
    run();
  }, [w, h]);
  useEffect(() => {   // bring the picked building into the visible part of the after image
    const b = scene.byId[sel], t = goal.current;
    if (!b || !t) return;
    const left = mode === 'split' ? cutX : 0, [x, y] = toScreen(t, b.cx, b.cy);
    if (x < left + 50 || x > w - 50 || y < 60 || y > h - 60) { t.x = b.cx - ((left + w) / 2 - mid) / t.z; t.y = b.cy; keepIn(t); run(); }
  }, [sel]);
  useEffect(() => { if (cam.current) draw.current(); });

  const zoomAt = (k, sx = mid, sy = h / 2) => {
    const t = goal.current; if (!t) return;
    const [gx, gy] = toGround(t, sx, sy), z0 = t.z;
    t.z = clamp(t.z * k, minZoom(), 6);
    const f = z0 / t.z; t.x = gx + (t.x - gx) * f; t.y = gy + (t.y - gy) * f;
    keepIn(t); run();
  };
  useImperativeHandle(api, () => ({ zoomIn: () => zoomAt(1.5), zoomOut: () => zoomAt(1 / 1.5) }));
  useEffect(() => {
    const el = cv.current, wheel = (e) => { e.preventDefault(); const r = el.getBoundingClientRect(); zoomAt(Math.exp(-e.deltaY * 0.0016), e.clientX - r.left, e.clientY - r.top); };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  });

  const at = (e) => { const r = cv.current.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const find = (p) => { const [x, y] = toGround(cam.current, ...p); return scene.list.find((b) => shown(b) && inside(b.poly, x, y)); };
  const down = (e) => { e.currentTarget.setPointerCapture(e.pointerId); ptrs.current.set(e.pointerId, at(e)); moved.current = ptrs.current.size > 1 ? 99 : 0; };
  const move = (e) => {
    const p = at(e), was = ptrs.current.get(e.pointerId);
    if (!was) { setHover(!!find(p)); return; }
    const other = [...ptrs.current].find(([id]) => id !== e.pointerId)?.[1];
    if (other) zoomAt(Math.hypot(p[0] - other[0], p[1] - other[1]) / Math.max(1, Math.hypot(was[0] - other[0], was[1] - other[1])), (p[0] + other[0]) / 2, (p[1] + other[1]) / 2);
    else {
      moved.current += Math.hypot(p[0] - was[0], p[1] - was[1]);
      if (moved.current > 4) { const t = goal.current; t.x -= (p[0] - was[0]) / t.z; t.y -= (p[1] - was[1]) / t.z; keepIn(t); Object.assign(cam.current, { x: t.x, y: t.y }); run(); }
    }
    ptrs.current.set(e.pointerId, p);
  };
  const up = (e) => {
    if (ptrs.current.has(e.pointerId) && moved.current <= 4) { const b = find(at(e)); if (b) onSelect(b.id); }
    ptrs.current.delete(e.pointerId);
  };
  const slide = (e) => { const r = box.current.getBoundingClientRect(); setCut(clamp((e.clientX - r.left) / r.width, 0.06, 0.94)); };
  const nudge = (e) => { const k = { ArrowLeft: -0.04, ArrowRight: 0.04 }[e.key]; if (k) { e.preventDefault(); setCut((c) => clamp(c + k, 0.06, 0.94)); } };

  return (
    <div className="map" ref={box}>
      <canvas ref={cv} role="img" aria-label={`Satellite view with ${scene.list.length} buildings. Pick buildings from the list in the sidebar.`} style={{ cursor: hover ? 'pointer' : 'grab' }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={(e) => ptrs.current.delete(e.pointerId)} />
      {mode === 'split' ? (
        <div className="cut" style={{ left: cutX }}>
          <span className="tag left">Before</span><span className="tag right">After</span>
          <button className="grip" role="slider" aria-label="Before and after divider" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(cut * 100)} onKeyDown={nudge}
            onPointerDown={(e) => { sliding.current = true; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={(e) => sliding.current && slide(e)}
            onPointerUp={() => { sliding.current = false; }} onPointerCancel={() => { sliding.current = false; }}><ChevronsLeftRight size={18} /></button>
        </div>
      ) : <span className="tag solo" style={{ left: tagLeft }}>{mode === 'before' ? 'Before' : 'After'}</span>}
    </div>
  );
});
export default MapCanvas;
