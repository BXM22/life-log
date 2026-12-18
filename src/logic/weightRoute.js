// The Weight page route: a path up the peak from the highest weight you logged to the goal weight.
// The marker sits at your share of the way along it. Points are in a 390 x 560 frame over art/peak.jpg.

export const ROUTE = [[318, 420], [262, 382], [206, 302], [189, 228]];

/** Share of the way from the highest weight (0) to the goal (1). Anything past the goal counts as 1. */
export function routeShare(latest, high, goal) {
  if (!(high > goal)) return 1;
  return Math.min(1, Math.max(0, (high - latest) / (high - goal)));
}

/** Point on the route at `share` (0..1), measured by distance along the path. */
export function routePoint(share, pts = ROUTE) {
  const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
  let left = Math.min(1, Math.max(0, share)) * seg.reduce((a, b) => a + b, 0);
  for (let i = 0; i < seg.length; i += 1) {
    if (left <= seg[i] || i === seg.length - 1) {
      const t = seg[i] ? Math.min(1, left / seg[i]) : 0;
      return { x: pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, y: pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t };
    }
    left -= seg[i];
  }
  return { x: pts[0][0], y: pts[0][1] };
}
