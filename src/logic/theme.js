// Resolve Appearance (system | light | dark) to an effective light/dark theme and apply it on the document.
// Pure helpers take prefersDark / a document stub so tests do not need a browser.
// The color palette (F62) goes on <html data-palette>; expedition, the default, has no attribute.

import { paletteById } from './palettes.js';

/** Status bar colors of the default palette. Other palettes: paletteById(id).themeColor. */
export const THEME_COLORS = paletteById('expedition').themeColor;

/** @returns {'light' | 'dark'} */
export function resolveTheme(theme, prefersDark) {
  if (theme === 'light' || theme === 'dark') return theme;
  return prefersDark ? 'dark' : 'light';
}

function prefersDarkScheme(win = typeof window !== 'undefined' ? window : null) {
  try { return !!(win && win.matchMedia && win.matchMedia('(prefers-color-scheme: dark)').matches); } catch { return false; }
}

/** Sets data-theme, data-palette, color-scheme, theme-color meta, and iOS status-bar style. An unknown palette counts as expedition. */
export function applyTheme(theme, doc = typeof document !== 'undefined' ? document : null, win = typeof window !== 'undefined' ? window : null, palette = 'expedition') {
  if (!doc || !doc.documentElement) return 'light';
  const effective = resolveTheme(theme, prefersDarkScheme(win));
  doc.documentElement.dataset.theme = effective;
  doc.documentElement.style.colorScheme = effective;
  const { id, themeColor } = paletteById(palette);
  if (id === 'expedition') delete doc.documentElement.dataset.palette;
  else doc.documentElement.dataset.palette = id;
  const meta = doc.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', themeColor[effective]);
  const bar = doc.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
  if (bar) bar.setAttribute('content', effective === 'dark' ? 'black-translucent' : 'default');
  return effective;
}

/** Attach a prefers-color-scheme listener only when theme is system. Returns an unsubscribe fn. */
export function watchSystemTheme(theme, onChange, win = typeof window !== 'undefined' ? window : null) {
  if (theme !== 'system' || !win || !win.matchMedia) return () => {};
  let mql;
  try { mql = win.matchMedia('(prefers-color-scheme: dark)'); } catch { return () => {}; }
  const handler = () => { onChange(); };
  if (typeof mql.addEventListener === 'function') mql.addEventListener('change', handler);
  else if (typeof mql.addListener === 'function') mql.addListener(handler);
  return () => {
    if (typeof mql.removeEventListener === 'function') mql.removeEventListener('change', handler);
    else if (typeof mql.removeListener === 'function') mql.removeListener(handler);
  };
}
