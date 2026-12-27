// A simulated seismic station: noise, an optional earthquake, and the STA/LTA trigger from the plan.
export const HZ = 100, SPAN = 30;
const KEEP = SPAN * HZ, STA = 0.5 * HZ, LTA = 10 * HZ, ON = 3.5, OFF = 1;

function filter(kind, f) {   // second-order high-pass or low-pass
  const o = (2 * Math.PI * f) / HZ, c = Math.cos(o), a = Math.sin(o) / Math.SQRT2, d = 1 + a, k = kind === 'high' ? (1 + c) / 2 : (1 - c) / 2;
  const b0 = k / d, b1 = ((kind === 'high' ? -2 : 2) * k) / d, a1 = (-2 * c) / d, a2 = (1 - a) / d;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x) => { const y = b0 * x + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
}

export function createStation() {
  const trace = new Float32Array(KEEP), power = new Float64Array(LTA), high = filter('high', 1), low = filter('low', 10);
  let n = 0, sta = 0, lta = 0, open = false, quake = null, drift = 0;
  const s = {
    trace, marks: [], onTrigger: null,
    get n() { return n; }, get busy() { return !!quake; },
    shake() { if (!quake) { const p = n / HZ + 1.2; quake = { p, s: p + 5 + Math.random() * 2, seen: false, fired: false }; } },
    stop() { quake = null; },   // the shaking ends at once; the station keeps listening
    run(steps) { for (let i = 0; i < steps; i++) step(); },
  };
  function step() {
    const t = n / HZ;
    drift = 0.3 * drift + (Math.random() - 0.5);
    let v = drift * 0.7 + Math.sin(t * 1.1) * 0.1;
    if (quake) {
      const u = t - quake.p, q = t - quake.s;
      if (u >= 0) { if (!quake.seen) { quake.seen = true; s.marks.push({ t: quake.p, kind: 'P-wave' }); } v += 1.3 * Math.min(1, u * 5) * Math.exp(-u / 5) * Math.sin(u * 34 + Math.sin(u * 7)) * (0.6 + Math.random() * 0.7); }
      if (q >= 0) v += 5 * Math.min(1, q * 3) * Math.exp(-q / 6) * Math.sin(q * 17 + Math.sin(q * 5) * 1.4) * (0.6 + Math.random() * 0.7);
      if (q > 24) quake = null;
    }
    trace[n % KEEP] = v;
    const e = low(high(v)) ** 2;
    sta += e - (n >= STA ? power[(n - STA) % LTA] : 0);
    lta += e - (n >= LTA ? power[n % LTA] : 0);
    power[n % LTA] = e; n++;
    if (n < 2 * LTA) return;
    const ratio = sta / STA / (lta / LTA + 1e-9);
    if (!open && ratio >= ON) {
      open = true;
      if (!quake?.fired) {   // one event per earthquake, so the later S wave does not count twice
        if (quake) quake.fired = true;
        s.marks.push({ t, kind: 'Trigger' });
        s.onTrigger?.({ delay: quake && t >= quake.p ? t - quake.p : null });
      }
    } else if (open && ratio < OFF) open = false;
    if (s.marks.length && s.marks[0].t < t - SPAN) s.marks.shift();
  }
  s.run(4 * LTA);
  return s;
}
