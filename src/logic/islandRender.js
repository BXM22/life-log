// Draws an island field into RGBA pixels. Pure: returns a Uint8ClampedArray, so Node can test it.
// In the browser: ctx.putImageData(new ImageData(px, width, height), 0, 0).
import { FIELD } from './islandField.js';

const mix = (a, b, t) => a + (b - a) * t;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

const LIGHT = {
  day: { sun: [-0.84, 0.36, -0.40], zen: [84, 90, 82], hor: [196, 164, 122], key: [255, 214, 158], amb: [62, 62, 60], sea: [26, 34, 33], haze: 0.030 },
  night: { sun: [0.55, 0.50, 0.20], zen: [9, 12, 18], hor: [50, 58, 64], key: [132, 142, 148], amb: [24, 29, 34], sea: [13, 20, 23], haze: 0.034 },
};

// Slope light and cast shadow per grid cell. Row 0 is the oldest (far) day; +z points away from the viewer.
function lightGrid(f, L) {
  const { w, d, data } = f; const out = new Float32Array(w * d); const snow = new Float32Array(w * d);
  const cx = (2 * FIELD.halfWidth) / (w - 1); const cz = f.depth / (d - 1);
  const ln = Math.hypot(...L.sun); const [lx, ly, lz] = L.sun.map((v) => v / ln);
  for (let j = 0; j < d; j += 1) for (let i = 0; i < w; i += 1) {
    const k = j * w + i; const h = data[k]; if (h < -0.02) continue;
    const gx = (data[j * w + Math.min(w - 1, i + 1)] - data[j * w + Math.max(0, i - 1)]) / (2 * cx);
    const gz = (data[Math.max(0, j - 1) * w + i] - data[Math.min(d - 1, j + 1) * w + i]) / (2 * cz); // away from viewer
    const il = 1 / Math.sqrt(1 + gx * gx + gz * gz);
    let sh = 1; let x = i; let z = j; let y = h + 0.01;
    for (let s = 0; s < 40 && sh > 0; s += 1) {
      x += (lx * 0.09) / cx; z -= (lz * 0.09) / cz; y += ly * 0.09;
      if (x < 0 || z < 0 || x > w - 1 || z > d - 1 || y > 2.2) break;
      sh = Math.min(sh, 1 + (y - data[(z | 0) * w + (x | 0)]) * 9);
    }
    out[k] = clamp((-gx * lx + ly - gz * lz) * il) * clamp(sh);
    snow[k] = ss(0.46, 0.72, il) * ss(0.86, 1.2, h) * 0.85;
  }
  return { out, snow };
}

/**
 * view: { eye: height above water, back: distance behind the newest day, pitch: horizon as a share of height, fov }.
 * mode: 'day' | 'night'.
 */
export function renderIsland(f, width, height, { mode = 'day', eye = 1.75, back = 6.1, horizon = 0.26, fov = 1.36 } = {}) {
  const L = LIGHT[mode] || LIGHT.day; const px = new Uint8ClampedArray(width * height * 4);
  const { out: lit, snow } = lightGrid(f, L); const { w, d, data, fog } = f;
  const hy = height * horizon; const focal = (width / 2) * fov;
  const put = (k, r, g, b) => { px[k] = r; px[k + 1] = g; px[k + 2] = b; px[k + 3] = 255; };
  for (let y = 0; y < height; y += 1) {
    const t = y < hy ? Math.pow(1 - y / hy, 0.8) : 0; const s = y >= hy ? ss(0, 0.5, (y - hy) / (height - hy)) : 0;
    for (let x = 0; x < width; x += 1) {
      const g = ((x * 13 + y * 7) % 5) * 0.4 - 0.8; const k = (y * width + x) * 4;
      if (y < hy) put(k, mix(L.hor[0], L.zen[0], t) + g, mix(L.hor[1], L.zen[1], t) + g, mix(L.hor[2], L.zen[2], t) + g);
      else put(k, mix(L.hor[0] * 0.94, L.sea[0], Math.pow(s, 0.36)) + g, mix(L.hor[1] * 0.94, L.sea[1], Math.pow(s, 0.36)) + g, mix(L.hor[2] * 0.96, L.sea[2], Math.pow(s, 0.36)) + g);
    }
  }
  const newest = f.depth - FIELD.pad; const sky = new Float32Array(width); // top of what is drawn so far
  for (let x = 0; x < width; x += 1) {
    const dir = (x - width / 2 + 0.5) / focal; let top = height; let reflBottom = 0; let shoreSeen = false;
    for (let q = back - FIELD.pad; q < back + f.depth; q *= 1.0042) {
      const z = newest - (q - back); if (z < -FIELD.pad) break;
      const gi = ((dir * q) / (2 * FIELD.halfWidth) + 0.5) * (w - 1); if (gi < 0 || gi > w - 2) continue;
      const gj = ((z + FIELD.pad) / f.depth) * (d - 1); if (gj < 0 || gj > d - 2) continue;
      const i = gi | 0; const j = gj | 0; const fx = gi - i; const fz = gj - j; const k = j * w + i;
      if (fog[j]) continue;
      const S = (a) => mix(mix(a[k], a[k + 1], fx), mix(a[k + w], a[k + w + 1], fx), fz);
      const h = S(data); if (h <= 0) continue;
      const y = hy + ((eye - h) / q) * focal; const base = hy + (eye / q) * focal;
      const li = S(lit); const sn = S(snow); const wet = 1 - ss(0, 0.05, h);
      const n = 0.86 + 0.28 * (((Math.imul((gi * 5) | 0, 374761393) ^ Math.imul((gj * 5 + h * 60) | 0, 668265263)) >>> 13 & 255) / 255);
      const rock = [112 * n, 88 * n, 60 * n]; const c = [0, 0, 0];
      const a = clamp(1 - Math.exp(-Math.pow(q * L.haze, 1.4) * 1.2));
      for (let m = 0; m < 3; m += 1) {
        const alb = mix(mix(rock[m], [232, 228, 216][m], sn), rock[m] * 0.6, wet) / 255;
        c[m] = mix(alb * (L.amb[m] * 1.5 + L.key[m] * 1.28 * li), L.hor[m], a);
      }
      if (y < top) { for (let yy = Math.max(0, Math.ceil(y)); yy < Math.min(top, base); yy += 1) put((yy * width + x) * 4, c[0], c[1], c[2]); top = Math.min(top, y); }
      if (!shoreSeen) { shoreSeen = true; reflBottom = base; }
      const ry = hy + ((eye + h) / q) * focal; // mirror in the water
      if (ry > reflBottom) {
        for (let yy = Math.max(Math.ceil(reflBottom), 0); yy < Math.min(height, ry); yy += 1) {
          const wob = Math.sin(yy * 1.7 + x * 0.06) * Math.sin(yy * 0.61 - x * 0.021);
          const o = (yy * width + x) * 4; const t = 0.50 + 0.16 * wob;
          put(o, mix(px[o], c[0] * 0.62, t), mix(px[o + 1], c[1] * 0.62, t), mix(px[o + 2], c[2] * 0.66, t));
        }
        reflBottom = ry;
      }
    }
    sky[x] = top;
  }
  return px;
}

/** The same field from above. Build it with { octaves: 3 } so the contour lines read cleanly.
 * Drawn as land tinted by height, contour lines, shore rings. Days run left to right, habits top to bottom. */
export function renderMap(f, width, height, { lines = 11 } = {}) {
  const px = new Uint8ClampedArray(width * height * 4); const { w, d, data, fog } = f;
  let max = 0.4; for (const v of data) if (v > max) max = v;
  const step = max / lines; const ramp = [[94, 86, 63], [122, 117, 83], [167, 154, 108], [216, 199, 156], [243, 234, 211]];
  const val = new Float32Array(width * height); const fg = new Uint8Array(width);
  for (let x = 0; x < width; x += 1) {
    const gj = (x / (width - 1)) * (d - 1.001); const j = gj | 0; const fz = gj - j; fg[x] = fog[j];
    for (let y = 0; y < height; y += 1) {
      const gi = (y / (height - 1)) * (w - 1.001); const i = gi | 0; const fx = gi - i; const k = j * w + i;
      val[y * width + x] = mix(mix(data[k], data[k + 1], fx), mix(data[k + w], data[k + w + 1], fx), fz);
    }
  }
  const cov = (v, gr, at, wd) => clamp(wd + 0.5 - Math.abs(v - at) / (gr + 1e-6)); // anti-aliased line
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const k = y * width + x; const v = val[k]; let c;
    const gx = val[y * width + Math.min(width - 1, x + 1)] - val[y * width + Math.max(0, x - 1)];
    const gy = val[Math.min(height - 1, y + 1) * width + x] - val[Math.max(0, y - 1) * width + x];
    const gr = Math.hypot(gx, gy) / 2;
    if (fg[x]) { const s = (x + y) % 8 < 1 ? 14 : 0; c = [52 + s, 58 + s, 54 + s]; } else if (v < 0) {
      c = [36, 49, 47]; for (const at of [-0.035, -0.06]) { const a = cov(v, gr, at, 0.1); c = [mix(c[0], 72, a), mix(c[1], 98, a), mix(c[2], 94, a)]; }
    } else {
      const t = clamp((Math.floor(v / step) * step) / max) * 3.999; const r = t | 0; const u = t - r; const sh = clamp(1 - (gx * 0.7 + gy * 0.7) * 2.2, 0.72, 1.16);
      c = [0, 1, 2].map((m) => mix(ramp[r][m], ramp[r + 1][m], u) * sh);
      const a = cov(v, gr, Math.round(v / step) * step, 0.25) * 0.85; c = c.map((q, m) => mix(q, [42, 33, 27][m], a));
    }
    const a = cov(v, gr, 0, 0.7); if (!fg[x]) c = c.map((q, m) => mix(q, [42, 33, 27][m], a));
    px[k * 4] = c[0]; px[k * 4 + 1] = c[1]; px[k * 4 + 2] = c[2]; px[k * 4 + 3] = 255;
  }
  return px;
}
