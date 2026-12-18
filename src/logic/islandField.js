// Island terrain from the habit log. Pure: no DOM, no storage, no clock.
// Each day is a row, each habit a column. A done habit raises a hill; consecutive days raise it
// further and join up, so a run of logged days becomes one island and quiet days stay water.
//
// rows: oldest first, [{ date, done: boolean[] | null }]. `done: null` means the day is not on this
// phone any more (wiped), which is drawn as fog, never as water.

const hash = (x, y) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) & 0xffffff) / 16777216;
};

// Value noise with its gradient, [value, d/dx, d/dy].
function noiseD(x, y, out) {
  const i = Math.floor(x); const j = Math.floor(y); const f = x - i; const g = y - j;
  const u = f * f * f * (f * (f * 6 - 15) + 10); const v = g * g * g * (g * (g * 6 - 15) + 10);
  const du = 30 * f * f * (f * (f - 2) + 1); const dv = 30 * g * g * (g * (g - 2) + 1);
  const a = hash(i, j); const k1 = hash(i + 1, j) - a; const k2 = hash(i, j + 1) - a;
  const k4 = a + hash(i + 1, j + 1) - hash(i + 1, j) - hash(i, j + 1);
  out[0] = a + k1 * u + k2 * v + k4 * u * v; out[1] = du * (k1 + k4 * v); out[2] = dv * (k2 + k4 * u);
  return out;
}
const tmp = [0, 0, 0];
// Eroded ridges: each octave counts less where the slope is already steep.
function ridges(x, y, octaves) {
  let a = 0; let b = 1; let dx = 0; let dy = 0;
  for (let o = 0; o < octaves; o += 1) {
    noiseD(x, y, tmp); dx += tmp[1]; dy += tmp[2];
    a += (b * tmp[0]) / (1 + dx * dx + dy * dy); b *= 0.5;
    const t = x * 1.6 - y * 1.2; y = x * 1.2 + y * 1.6; x = t;
  }
  return a;
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Hill height per day and habit: 0 when not done, higher for each day of the current run (caps at 4). */
export function hills(rows) {
  const n = rows.reduce((m, r) => Math.max(m, r.done ? r.done.length : 0), 0);
  const run = new Array(n).fill(0);
  return rows.map((r) => Array.from({ length: n }, (_, h) => {
    run[h] = r.done && r.done[h] ? run[h] + 1 : 0;
    return run[h] ? 0.92 + 0.26 * Math.min(3, run[h] - 1) : 0;
  }));
}

export const FIELD = { halfWidth: 5.2, pad: 1.1 };
/** World x of habit column h out of n. Columns span the same width whatever the count. */
export const habitX = (h, n) => (n < 2 ? 0 : (h / (n - 1) - 0.5) * 7.1);

/**
 * Height grid, { w, d, data, fog, depth }. Column 0 is the left edge; row 0 is the OLDEST day.
 * World size: 2 * halfWidth across, one unit per day deep (plus `pad` at both ends).
 */
export function islandField(rows, { w = 208, perDay = 14, octaves = 7 } = {}) {
  const H = hills(rows); const n = H[0] ? H[0].length : 0;
  const depth = rows.length - 1 + 2 * FIELD.pad;
  const d = Math.max(2, Math.round(depth * perDay));
  const data = new Float32Array(w * d); const fog = new Float32Array(d);
  const sx = n > 1 ? 7.1 / (n - 1) : 1.42;
  for (let j = 0; j < d; j += 1) {
    const z = (j / (d - 1)) * depth - FIELD.pad; // in days, oldest = 0
    const near = Math.min(rows.length - 1, Math.max(0, Math.round(z)));
    fog[j] = rows[near] && rows[near].done === null ? 1 : 0;
    // Noise is anchored to the calendar, so an island keeps its shape as days scroll by.
    const nz = z + (rows[0] && rows[0].date ? Date.parse(`${rows[0].date}T00:00:00Z`) / 864e5 % 4096 : 0);
    for (let i = 0; i < w; i += 1) {
      const x = (i / (w - 1) - 0.5) * 2 * FIELD.halfWidth;
      let s = 0;
      for (let k = Math.floor(z) - 1; k <= Math.floor(z) + 2; k += 1) {
        if (k < 0 || k >= rows.length) continue;
        for (let h = 0; h < n; h += 1) {
          const a = H[k][h]; if (!a) continue;
          const dx = (x - habitX(h, n)) / sx; const dz = z - k;
          s += a * Math.exp(-(dx * dx * 2.9 + dz * dz * 1.7));
        }
      }
      const b = 1.75 * (1 - Math.exp(-s / 1.45));
      const e = ridges(x * 0.8 + 3.2, nz * 0.8 + 1.7, octaves);
      data[j * w + i] = b * (0.52 + 0.62 * e) + 0.2 * e * smooth(0.01, 0.35, b) - 0.1;
    }
  }
  return { w, d, data, fog, depth, days: rows.length, habits: n };
}

/** Words for the same picture, for aria-labels: { land, water, unknown, islands }. A one-day gap does not split an island. */
export function islandSummary(rows) {
  const out = { land: 0, water: 0, unknown: 0, islands: 0 };
  let gap = 9;
  for (const r of rows) {
    if (r.done === null) { out.unknown += 1; gap = 9; continue; }
    if (r.done.some(Boolean)) { out.land += 1; if (gap > 1) out.islands += 1; gap = 0; } else { out.water += 1; gap += 1; }
  }
  return out;
}
