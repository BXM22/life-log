// Phone Back for in-app pages (nav plan phase 1). Without this, the back gesture or Android Back button leaves the app.
//   createBackNav({ state, actions, render }) -> { sync }
//   sync() runs after every render.
// How it works: while any layer is open on the current tab (topLayer in logic/backNav.js), one extra history entry
// sits on top. Back pops it; popstate closes the top layer and re-renders, and sync() pushes a new entry if a layer
// is still open. Closing the last layer with an in-app button pops that entry quietly, so the next Back leaves as usual.
// iOS home-screen apps have no back gesture, so there a swipe from the left edge does the same as Back.

import { topLayer } from '../logic/backNav.js';

const EDGE = 24; // px from the left edge where a back swipe may start
const MIN_DX = 70; // px to the right before it counts
const MAX_DY = 60; // px of vertical drift allowed

export function createBackNav({ state, actions, render }) {
  if (typeof window === 'undefined' || !window.history?.pushState) return { sync: () => {} };
  let guard = false; // our extra history entry is on top
  let ignore = 0; // popstate events we caused ourselves

  const sync = () => {
    const open = Boolean(topLayer(state));
    if (open && !guard) { window.history.pushState({ lifelogBack: true }, ''); guard = true; }
    else if (!open && guard) { guard = false; ignore += 1; window.history.back(); }
  };

  window.addEventListener('popstate', async () => {
    if (ignore > 0) { ignore -= 1; return; }
    if (!guard) return; // a Back past our entry: let the browser leave
    guard = false;
    const layer = topLayer(state);
    if (!layer || !actions[layer.action]) return;
    await actions[layer.action]({ dataset: {} });
    render(); // render() calls sync(), which re-arms the entry if something is still open
  });

  const ua = navigator.userAgent || '';
  const ios = /iP(hone|ad|od)/.test(ua) || (navigator.maxTouchPoints > 1 && /Mac/.test(ua));
  const standalone = Boolean(navigator.standalone || window.matchMedia?.('(display-mode: standalone)').matches);
  if (ios && standalone) {
    let start = null;
    document.addEventListener('touchstart', (ev) => {
      const t = ev.touches[0];
      start = ev.touches.length === 1 && t.clientX <= EDGE && topLayer(state) ? { x: t.clientX, y: t.clientY } : null;
    }, { passive: true });
    document.addEventListener('touchend', (ev) => {
      if (!start) return;
      const t = ev.changedTouches[0];
      const dx = t.clientX - start.x;
      const dy = Math.abs(t.clientY - start.y);
      start = null;
      if (dx >= MIN_DX && dy <= MAX_DY && guard) window.history.back(); // same path as a real Back
    }, { passive: true });
    document.addEventListener('touchcancel', () => { start = null; }, { passive: true });
  }

  return { sync };
}
