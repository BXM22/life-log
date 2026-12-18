// Entry animations that run once, when something first opens.
// render() replaces all of #app on every action, so a plain CSS animation would replay on every tap.
// Instead markFresh() compares this render with the last one and sets data-fresh on #app only for things
// that just appeared: a sheet or dialog, a toast, or a new tab. CSS in expedition-parts.css reads the flag.
// Decoration only: nothing here changes what is stored or shown, and reduced motion turns it all off in CSS.

const SHEET = '.qa-sheet, .sv-sheet-card, .modal-card';

/** Pure: which things are new since the last render. */
export function freshFlags(prev, now) {
  const out = [];
  if (now.sheet && !prev.sheet) out.push('sheet');
  if (now.toast && !prev.toast) out.push('toast');
  if (prev.tab && now.tab !== prev.tab) out.push('tab');
  return out;
}

let last = { sheet: false, toast: false, tab: '' };

/** Call right after #app.innerHTML is set. */
export function markFresh($app, tab) {
  const now = { sheet: Boolean($app.querySelector(SHEET)), toast: Boolean($app.querySelector('.toast')), tab: tab || '' };
  const flags = freshFlags(last, now);
  last = now;
  if (flags.length) $app.dataset.fresh = flags.join(' ');
  else delete $app.dataset.fresh;
}
