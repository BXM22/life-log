// App state and the saved settings it starts from. Split out of app.js with no change in behavior.
import { loadAutoSync } from '../logic/autoSync.js';
import { loadAreas } from '../logic/areas.js';
import { loadSettings, saveSettings, normalizeSettings } from '../logic/settings.js';
import { applyTheme, watchSystemTheme } from '../logic/theme.js';
import { loadAppearance, normalizeAppearance } from '../logic/appearance.js';
import { loadReminderEnabled } from '../logic/exportReminder.js';
import { loadRest } from '../logic/rest.js';
import { isSeeded, markSeeded } from '../logic/settings.js';
import { starterHabits } from '../logic/habits.js';
import { putHabit } from '../db/store.js';

export const settings = (() => { try { return loadSettings(localStorage); } catch { return normalizeSettings(null); } })();
export const persistSettings = () => {
  try { saveSettings(localStorage, { keepDays: state.keepDays, dayStartHour: state.dayStartHour, planDays: state.planDays, theme: state.theme }); } catch { /* storage blocked */ }
};
let stopThemeWatch = () => {};
export const syncTheme = () => {
  const apply = () => applyTheme(state.theme, undefined, undefined, state.appearance.palette);
  apply();
  stopThemeWatch();
  stopThemeWatch = watchSystemTheme(state.theme, apply);
};

export const state = {
  tab: 'today',
  restOpen: false, // the full rest timer page is showing (Workout tab)
  entries: [],
  habits: [], // [{ id, name }]
  stats: null, // retained_stats record kept across wipes (best streaks, anchors, last sets, weigh-ins)
  keepDays: settings.keepDays,
  dayStartHour: settings.dayStartHour,
  planDays: settings.planDays, // 3 or 4 lifting days a week, see logic/template.js scheduleFor
  theme: settings.theme, // system | light | dark — see logic/theme.js
  appearance: (() => { try { return loadAppearance(localStorage); } catch { return normalizeAppearance(null); } })(), // palette, Today goal and layout, see logic/appearance.js
  goalAsk: null, // goal id waiting for "replace my layout?"
  firstRun: null, // { step } while the first run page is showing
  editId: null, // id of the entry being edited on the History tab
  histWin: null, // History own window: null | 'lifts' | 'entries' | 'weight' | 'habits'
  hvQuery: '', hvFilter: 'all', hvAsk: null, // History v2: All entries search, filter chip, delete awaiting confirm
  histLift: null, // lift shown in the Lift progress window
  exOpen: {}, // exercise panels expanded on the Workout tab, by exercise name
  wSession: null, // workout session picked on the Workout tab (null = today's)
  rest: (() => { try { return loadRest(localStorage, Date.now()); } catch { return loadRest({ getItem: () => null }, Date.now()); } })(), // rest timer, see logic/rest.js
  wHistory: false, // Workout tab showing past workouts
  tEdit: null, // exercise form open: { mode: 'add' } or { mode: 'edit', i }
  tDraft: null, // form values kept when a save is refused
  installEvent: null, // the browser's deferred install prompt, when it offers one
  installKind: 'other',
  storageLine: '',
  exportedNames: [],
  exportReminder: (() => { try { return loadReminderEnabled(localStorage); } catch { return true; } })(), // F33
  autoSync: (() => { try { return loadAutoSync(localStorage); } catch { return true; } })(), // upload finished days to Dropbox on open
  areas: (() => { try { return loadAreas(localStorage); } catch { return loadAreas({ getItem: () => null }); } })(), // Learn areas, see logic/areas.js
  lastExportAt: null, // newest confirmed export, null if never
  // flow.step: idle | built | shared | confirmed
  flow: { step: 'idle', result: null, viaDownload: false },
  svPage: null, // Sync v2 page: null (root) | 'wipe' | 'review' | 'backup'
  stPage: null, stSheet: null, stDayPick: null, // Settings v2 sub-page, sheet, picked hour
  wipeTick: false,
  storageOk: true, // false when IndexedDB is unavailable; entries then live in memory only
  persisted: null, // true/false once the browser answers
  msg: '',
};

// First run on this device: add Guitar, Coding and Workout once. Deleting them later does not bring them back.
export async function seedStarterHabits() {
  let seeded = true;
  try { seeded = isSeeded(localStorage); } catch { /* storage blocked: skip seeding */ }
  if (seeded) return;
  if (!state.habits.length) {
    const starters = starterHabits();
    try { if (state.storageOk) for (const h of starters) await putHabit(h); } catch { return; }
    state.habits = starters.sort((a, b) => a.name.localeCompare(b.name));
  }
  try { markSeeded(localStorage); } catch { /* storage blocked */ }
}
