// Paints <canvas data-island="day|night|aerial|map"> after a render. The app replaces #app's HTML on every
// action, so pictures are kept in a small cache and copied back at once; only a changed log draws a new one.
import { islandField } from '../logic/islandField.js';
import { renderIsland, renderMap } from '../logic/islandRender.js';
import { rowsKey } from '../logic/islandLog.js';

const VIEWS = {
  day: (f, w, h) => renderIsland(f, w, h),
  night: (f, w, h) => renderIsland(f, w, h, { mode: 'night' }),
  aerial: (f, w, h) => renderIsland(f, w, h, { eye: 7.5, back: 9.5, horizon: -0.12, fov: 1.5 }),
  map: (f, w, h) => renderMap(f, w, h),
};
const cache = new Map(); // key -> canvas, newest last
const last = new Map(); // view -> key shown before, for the cross-fade
const MAX = 8;
const later = (fn) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 400 }) : setTimeout(fn, 30));
const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return true; } };

function draw(view, rows, w, h) {
  const field = islandField(rows, view === 'map' ? { octaves: 3 } : undefined);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').putImageData(new ImageData(VIEWS[view](field, w, h), w, h), 0, 0);
  return c;
}

function blit(el, from, to) {
  const ctx = el.getContext('2d'); const put = (c, a) => { ctx.globalAlpha = a; ctx.drawImage(c, 0, 0); ctx.globalAlpha = 1; };
  if (!from || from === to || calm()) { put(to, 1); return; }
  const t0 = performance.now();
  const step = (t) => {
    if (!el.isConnected) return;
    const k = Math.min(1, (t - t0) / 600); put(from, 1); put(to, k);
    if (k < 1) requestAnimationFrame(step);
  };
  put(from, 1); requestAnimationFrame(step);
}

/** Call after every render. `rowsFor()` is only called when there is a canvas to paint. Never throws. */
export function paintIslands(root, rowsFor) {
  const els = [...root.querySelectorAll('canvas[data-island]')];
  if (!els.length) return;
  let rows; let sig;
  try { rows = rowsFor(); sig = rowsKey(rows); } catch { return; }
  for (const el of els) {
    const view = VIEWS[el.dataset.island] ? el.dataset.island : 'day';
    const box = el.getBoundingClientRect(); if (!box.width || !box.height) continue;
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    const w = Math.round(box.width * dpr); const h = Math.round(box.height * dpr);
    el.width = w; el.height = h;
    const slot = `${view}:${w}x${h}`; const key = `${slot}:${sig}`; const before = cache.get(last.get(slot));
    const show = (c) => { last.set(slot, key); blit(el, before, c); };
    if (cache.has(key)) { show(cache.get(key)); continue; }
    if (before) el.getContext('2d').drawImage(before, 0, 0); // keep the old picture until the new one is ready
    later(() => {
      if (!el.isConnected) return;
      try {
        const c = draw(view, rows, w, h); cache.set(key, c);
        while (cache.size > MAX) cache.delete(cache.keys().next().value);
        show(c);
      } catch { /* decoration only: the CSS background stays */ }
    });
  }
}
