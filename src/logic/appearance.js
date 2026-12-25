// Appearance choices kept on this device: color palette (F62), Today goal and layout (F63), first-run flag (F64).
// Pure except for the storage object the caller passes in. Light/dark mode stays in settings.js (`theme`).
// Never exported to the vault; the JSON backup carries it as an optional field.
//
// { palette, goal, layout, onboarded }   layout: null = the goal's own layout, or { order: [section ids], hidden: [section ids] }

export const APPEARANCE_KEY = 'lifelog.appearance';
export const PALETTE_IDS = ['expedition', 'sage', 'ocean', 'lavender', 'mono'];
export const GOAL_IDS = ['balanced', 'fitness', 'learning', 'habits'];
export const SECTION_IDS = ['habits', 'body', 'sync', 'workout', 'work', 'log', 'learn', 'notes', 'recent'];
export const DEFAULT_APPEARANCE = { palette: 'expedition', goal: 'balanced', layout: null, onboarded: false };

const known = (list) => [...new Set(Array.isArray(list) ? list : [])].filter((id) => SECTION_IDS.includes(id));

/** Unknown sections are dropped; sections missing from a saved order are added at the end and shown, so an old layout never hides a new feature. */
export function normalizeLayout(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.order)) return null;
  const order = known(raw.order);
  if (!order.length) return null;
  const hidden = known(raw.hidden).filter((id) => order.includes(id));
  return { order: [...order, ...SECTION_IDS.filter((id) => !order.includes(id))], hidden };
}

/** Any stored value in, a valid appearance out. */
export function normalizeAppearance(raw) {
  const a = raw && typeof raw === 'object' ? raw : {};
  return {
    palette: PALETTE_IDS.includes(a.palette) ? a.palette : DEFAULT_APPEARANCE.palette,
    goal: GOAL_IDS.includes(a.goal) ? a.goal : DEFAULT_APPEARANCE.goal,
    layout: normalizeLayout(a.layout),
    onboarded: a.onboarded === true,
  };
}

export function loadAppearance(storage) {
  try { return normalizeAppearance(JSON.parse(storage.getItem(APPEARANCE_KEY) || 'null')); } catch { return normalizeAppearance(null); }
}

/** Returns true if saved, false if storage refused. */
export function saveAppearance(storage, appearance) {
  try { storage.setItem(APPEARANCE_KEY, JSON.stringify(normalizeAppearance(appearance))); return true; } catch { return false; }
}
