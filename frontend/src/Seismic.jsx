import { useEffect, useRef } from 'react';
import { HZ, SPAN } from './station.js';
import { fit, useSize } from './lib.js';

export default function Seismic({ station, onBusy }) {
  const box = useRef(), cv = useRef(), [w, h] = useSize(box), top = useRef(1.2);
  useEffect(() => {
    if (!w || !h) return;
    let raf, last = performance.now(), owed = 0, busy = null;
    const frame = (now) => {
      owed += (Math.min(0.1, (now - last) / 1000)) * HZ; last = now;
      const k = Math.floor(owed); owed -= k; station.run(k);
      if (station.busy !== busy) { busy = station.busy; onBusy(busy); }
      const g = fit(cv.current, w, h), css = getComputedStyle(cv.current), ink = css.color, soft = css.caretColor, line = css.columnRuleColor;
      const n = station.n, len = SPAN * HZ, plot = h - 30, mid = plot / 2 + 18, X = (t) => w - ((n / HZ - t) / SPAN) * w;
      g.clearRect(0, 0, w, h); g.font = `12px ${css.fontFamily}`;
      g.fillStyle = line; g.fillRect(0, plot, w, 1);
      g.fillStyle = soft; g.textAlign = 'center';
      for (let s = 5; s < SPAN; s += 5) { const x = w - (s / SPAN) * w; g.globalAlpha = 0.5; g.fillStyle = line; g.fillRect(x, 48, 1, plot - 48); g.globalAlpha = 1; g.fillStyle = soft; g.fillText(`${s} s ago`, x, h - 8); }
      g.textAlign = 'right'; g.fillText('Now', w - 2, h - 8);
      let peak = 0; for (const v of station.trace) peak = Math.max(peak, Math.abs(v));
      top.current += (Math.max(1.2, peak) - top.current) * 0.12;
      const A = (plot - 70) / 2 / top.current, per = len / w;
      g.fillStyle = ink;
      for (let x = 0; x < w; x++) {
        let lo = 1e9, hi = -1e9;
        for (let i = Math.floor(x * per); i < (x + 1) * per; i++) { const v = station.trace[(n + i) % len]; lo = Math.min(lo, v); hi = Math.max(hi, v); }
        g.fillRect(x, mid - hi * A, 1, Math.max(1.2, (hi - lo) * A));
      }
      for (const m of station.marks) {
        const x = X(m.t), p = m.kind === 'P-wave'; if (x < 0) continue;
        g.strokeStyle = p ? soft : css.outlineColor; g.lineWidth = 1.5; g.setLineDash(p ? [4, 3] : []);
        g.beginPath(); g.moveTo(x, p ? 8 : 26); g.lineTo(x, plot); g.stroke(); g.setLineDash([]);
        g.fillStyle = p ? soft : css.outlineColor; g.font = `600 13px ${css.fontFamily}`; g.textAlign = 'right'; g.fillText(m.kind, x - 6, p ? 18 : 36);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [w, h, station]);
  return <div className="wave" ref={box}><canvas ref={cv} role="img" aria-label="Live simulated ground motion, last 30 seconds" /></div>;
}
