import { useEffect, useState } from 'react';

// One warm hue, light to dark. These colours are used for damage grades and nothing else.
export const GRADES = [
  { name: 'No damage', color: '#aeaeb2' },
  { name: 'Minor', color: '#e6cb96' },
  { name: 'Major', color: '#d08c4c' },
  { name: 'Destroyed', color: '#b5452f' },
];
export const FIELD_CHECK = 0.6;   // below this confidence, a person should look
export const pct = (v) => Math.round(v * 100) + '%';
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const clock = (d) => d.toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function useSize(ref) {
  const [s, set] = useState([0, 0]);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => set([Math.round(e.contentRect.width), Math.round(e.contentRect.height)]));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, [ref]);
  return s;
}
export function useNarrow() {
  const q = '(max-width: 720px)', [n, set] = useState(() => window.matchMedia(q).matches);
  useEffect(() => { const m = window.matchMedia(q), f = () => set(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  return n;
}
export function fit(cv, w, h) {
  const d = Math.min(2, window.devicePixelRatio || 1);
  if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
  const g = cv.getContext('2d');
  g.setTransform(d, 0, 0, d, 0, 0);
  return g;
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* blocked: use the old way */ }
  const t = document.createElement('textarea');
  t.value = text; t.style.position = 'fixed'; t.style.opacity = '0';
  document.body.append(t); t.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  t.remove();
  return ok;
}
// Saves a file. Inside a frame, where downloads are blocked, it copies the text instead.
export async function saveText(name, text) {
  if (window.self !== window.top) return (await copyText(text)) ? 'GeoJSON copied' : 'Could not copy the GeoJSON';
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/geo+json' })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return 'GeoJSON saved';
}
