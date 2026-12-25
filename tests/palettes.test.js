import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PALETTES, SIGNAL_COLORS, paletteById } from '../src/logic/palettes.js';
import { PALETTE_IDS } from '../src/logic/appearance.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

/** Custom properties of the first block with exactly this selector; var(--x) is resolved inside the same block. */
function block(css, selector) {
  const start = css.indexOf(`\n${selector} {`);
  assert.notEqual(start, -1, `no block for ${selector}`);
  const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}
const each = (fn) => PALETTES.forEach((p) => ['light', 'dark'].forEach((mode) => fn(p, mode, p[mode], `${p.id} ${mode}`)));

test('palettes cover exactly the ids in appearance.js; unknown ids fall back to expedition', () => {
  assert.deepEqual(PALETTES.map((p) => p.id), PALETTE_IDS);
  assert.equal(paletteById('nope').id, 'expedition');
  assert.equal(paletteById(undefined).id, 'expedition');
});

test('every palette and mode: text, dim and signal colors reach 4.5:1 on every surface', () => {
  each((p, mode, t, name) => {
    const fronts = { text: t.text, dim: t.dim, ...SIGNAL_COLORS };
    const backs = { panel: t.panel, 'panel-2': t['panel-2'], field: t.field, soft: t.shade, bg: t['haze-4'] };
    for (const [f, fg] of Object.entries(fronts)) for (const [b, bg] of Object.entries(backs)) {
      assert.ok(contrast(fg, bg) >= 4.5, `${name}: ${f} on ${b} is ${contrast(fg, bg).toFixed(2)}`);
    }
    assert.ok(contrast(t.text, t['haze-1']) >= 4.5, `${name}: text on the top of the page is ${contrast(t.text, t['haze-1']).toFixed(2)}`);
    assert.ok(contrast(t['on-accent'], t.accent) >= 4.5, `${name}: on-accent on accent`);
  });
});

test('every palette and mode: control outlines reach 3:1', () => {
  each((p, mode, t, name) => {
    for (const f of ['line', 'check-border']) for (const b of ['panel', 'panel-2', 'field', 'haze-4']) {
      assert.ok(contrast(t[f], t[b]) >= 3, `${name}: ${f} on ${b} is ${contrast(t[f], t[b]).toFixed(2)}`);
    }
  });
});

test('the stylesheets hold the same values as palettes.js', () => {
  const base = read('src/styles/expedition.css');
  const extra = read('src/styles/expedition-palettes.css');
  const root = block(base, ':root');
  const night = { ...root, ...block(base, 'html[data-theme="dark"]') };
  for (const [k, v] of Object.entries(SIGNAL_COLORS)) { assert.equal(root[k], v); assert.equal(night[k], v); }
  each((p, mode, t, name) => {
    const css = p.id === 'expedition' ? (mode === 'dark' ? night : root) : block(extra, `html[data-palette="${p.id}"]${mode === 'dark' ? '[data-theme="dark"]' : ''}`);
    for (const [k, v] of Object.entries(t)) assert.equal(css[k], v, `${name}: --${k}`);
    if (p.id !== 'expedition') for (const k of Object.keys(css)) assert.ok(k in t, `${name}: --${k} is in the CSS but not in palettes.js`);
  });
});

test('the shared copies in the palette file match how expedition.css pairs its tokens', () => {
  const base = read('src/styles/expedition.css');
  const copies = block(read('src/styles/expedition-palettes.css'), 'html[data-palette]');
  const root = block(base, ':root');
  const night = { ...root, ...block(base, 'html[data-theme="dark"]') };
  for (const [k, v] of Object.entries(copies)) {
    const source = v.match(/^var\(--([\w-]+)\)$/)[1];
    assert.equal(root[k], root[source], `Dawn --${k} should equal --${source}`);
    assert.equal(night[k], night[source], `Night --${k} should equal --${source}`);
  }
});

test('the palette file never touches expedition: every rule needs data-palette', () => {
  const css = read('src/styles/expedition-palettes.css').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of css.matchAll(/([^{}]+)\{/g)) {
    for (const part of m[1].trim().split(/,\s*\n/)) for (const sel of part.split(/,\s+(?=html)/)) assert.match(sel.trim(), /^html\[data-palette/);
  }
});

// Runs the real inline head script against a stub page.
function runHead(stored, prefersDark = false) {
  const script = read('index.html').match(/<script>([\s\S]*?)<\/script>/)[1];
  const root = { dataset: {}, style: {} };
  const meta = {};
  const document = { documentElement: root, querySelector: (s) => (s.includes('theme-color') ? { setAttribute: (_k, v) => { meta.color = v; } } : null) };
  const window = { matchMedia: () => ({ matches: prefersDark }) };
  new Function('document', 'window', 'localStorage', script)(document, window, { getItem: (k) => stored[k] ?? null });
  return { ...root.dataset, color: meta.color };
}

test('head script: palette and bar color are set before paint and match palettes.js', () => {
  each((p, mode, t, name) => {
    const r = runHead({ 'lifelog.settings': JSON.stringify({ theme: mode }), 'lifelog.appearance': JSON.stringify({ palette: p.id }) });
    assert.equal(r.theme, mode);
    assert.equal(r.palette, p.id === 'expedition' ? undefined : p.id, name);
    assert.equal(r.color, p.themeColor[mode], name);
  });
});

test('head script: missing, corrupt or unknown appearance still sets the theme', () => {
  for (const bad of [undefined, 'not json', 'null', '5', '{"palette":"constructor"}', '{"palette":7}']) {
    const r = runHead({ 'lifelog.appearance': bad }, true);
    assert.deepEqual(r, { theme: 'dark', color: '#2C3331' }, String(bad));
  }
});
