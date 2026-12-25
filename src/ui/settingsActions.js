// Settings v2 actions: color palette, sub-pages, the New day sheet and the rest default length.
// Also exports keepGroupFocus(root): arrow keys in radio groups, and focus kept on the chosen button after a re-render.
// app.js spreads these into its action table. Existing actions (setTheme, setKeep, setPlanDays,
// setExportReminder, setAutoSync, restAuto, openDropbox, disconnect) are reused from the view as they are.
//
// state fields (all start null):
//   appearance { palette, goal, layout, onboarded }, see logic/appearance.js
//   stPage     null | 'layout' | 'rest' | 'dropbox'   sub-page shown on the Settings tab
//   stSheet    null | 'dayStart'           bottom sheet open on the Settings tab
//   stDayPick  hour picked in the sheet, saved only on Use

import { DAY_START_OPTIONS, saveSettings } from '../logic/settings.js';
import { PALETTE_IDS, normalizeAppearance, saveAppearance } from '../logic/appearance.js';
import { clampRest, saveRest } from '../logic/rest.js';

const PAGES = ['layout', 'rest', 'dropbox'];
const top = () => { try { window.scrollTo(0, 0); } catch { /* not in a browser */ } };
const store = () => { try { return localStorage; } catch { return null; } };

const GROUPS = ':is(.st-page, .st-sheet, .fr-page) :is([role="radiogroup"], [role="group"])';
const STEP = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/**
 * Every action rebuilds the page, which would drop keyboard and screen reader focus. Call once with #app:
 * a button chosen inside a group gets focus back after the re-render, and arrow keys move through radio groups.
 */
export function keepGroupFocus(root) {
  root.addEventListener('click', (ev) => {
    const btn = ev.target.closest('button[data-action]');
    const group = btn?.closest(GROUPS);
    if (!group) return;
    const label = group.getAttribute('aria-label');
    const i = [...group.querySelectorAll('button')].indexOf(btn);
    setTimeout(() => {
      if (btn.isConnected) return;
      const dialog = root.querySelector('[role="dialog"]');
      const again = [...root.querySelectorAll(GROUPS)].find((g) => g.getAttribute('aria-label') === label);
      if (again && (!dialog || dialog.contains(again))) again.querySelectorAll('button')[i]?.focus({ preventScroll: true });
    }, 0);
  });
  root.addEventListener('keydown', (ev) => {
    const step = STEP[ev.key];
    const radio = step && ev.target.closest('[role="radio"]');
    const group = radio && radio.closest(GROUPS);
    if (!group) return;
    const all = [...group.querySelectorAll('[role="radio"]')];
    ev.preventDefault();
    all[(all.indexOf(radio) + step + all.length) % all.length].click();
  });
}

/** persist: app.js persistSettings. Without it, the four settings are saved straight to lifelog.settings. syncTheme: puts state.theme and the palette on the page. */
export function createSettingsActions({ state, persist, syncTheme = () => {} }) {
  const saveDay = persist || (() => {
    const s = store();
    if (s) saveSettings(s, { keepDays: state.keepDays, dayStartHour: state.dayStartHour, planDays: state.planDays, theme: state.theme });
  });
  return {
    // Color palette (F62): applies and saves right away.
    setPalette: (el) => {
      if (!PALETTE_IDS.includes(el.value)) return;
      state.appearance = { ...normalizeAppearance(state.appearance), palette: el.value };
      const s = store();
      if (s) saveAppearance(s, state.appearance);
      syncTheme();
    },

    // Works from any tab: data-page="layout" | "rest" | "dropbox" opens that page, no data-page opens the Settings root.
    stOpen: (el) => {
      const p = el.dataset.page;
      state.tab = 'settings'; state.svPage = null; state.stPage = PAGES.includes(p) ? p : null; state.stSheet = null; state.syncModal = null; state.wipeTick = false; state.msg = '';
      top();
    },
    stBack: () => { state.stPage = null; state.stSheet = null; state.syncModal = null; top(); },

    // New day starts at: row tap only selects, Use saves, Cancel closes.
    stDayOpen: () => { state.stSheet = 'dayStart'; state.stDayPick = state.dayStartHour; },
    stDayPick: (el) => { const h = Number(el.dataset.h); if (DAY_START_OPTIONS.includes(h)) state.stDayPick = h; },
    stDayUse: () => {
      const h = state.stDayPick;
      if (DAY_START_OPTIONS.includes(h) && h !== state.dayStartHour) { state.dayStartHour = h; saveDay(); }
      state.stSheet = null; state.stDayPick = null;
    },
    stSheetClose: () => { state.stSheet = null; state.stDayPick = null; },

    // Rest timer default length (the same rest.seconds the rest page wheel sets). A running timer keeps its end time.
    stRestLen: (el) => {
      if (!state.rest) return;
      state.rest.seconds = clampRest(el.dataset.s);
      const s = store();
      if (s) saveRest(s, state.rest);
    },
    // Custom: open the rest page wheel on the Workout tab.
    stRestCustom: () => { state.stPage = null; state.stSheet = null; state.tab = 'workout'; state.restOpen = true; top(); },

    stGoSync: () => { state.stPage = null; state.stSheet = null; state.syncModal = null; state.tab = 'export'; top(); },
  };
}
