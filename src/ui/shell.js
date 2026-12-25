// Shell: the header, the tab bar, the toast and the one render() that rebuilds #app after every action.
// Split out of app.js (which was over 500 lines) with no change in behavior. createShell() gets what render needs from app.js.
import { installKind } from '../logic/install.js';
import { esc } from './format.js';
import { icon } from './icons.js';
import { paintIslands } from './islandCanvas.js';
import { markFresh } from './motion.js';
import { islandRows } from '../logic/islandLog.js';
import { syncChipHtml } from './syncChip.js';
import { historyView, historyHeadline } from './historyView.js';
import { prBanner } from './progressView.js';
import { settingsView } from './settingsView.js';
import { workoutView } from './workoutView.js';
import { firstRunView } from './firstRunView.js';
import { todayView } from './todayView.js';
import { positionWheels, restPage } from './restView.js';
import { exportView, wipeView, svSubpage, syncHeadline } from './exportWipeView.js';

// Bottom tab bar: five top-level screens. Export and Wipe share the Sync tab (one screen since Sync v2).
export const NAV = [['today', 'TODAY'], ['workout', 'WORKOUT'], ['history', 'HISTORY'], ['export', 'SYNC'], ['settings', 'SETTINGS']];
const TITLES = { today: 'TODAY', workout: 'WORKOUT', history: 'HISTORY', export: 'SYNC', wipe: 'SYNC', settings: 'SETTINGS' };
export const navGroup = (t) => (t === 'wipe' ? 'export' : t);

/** { render, tabScroll, scrollNextRender, attachBackNav }. today() is the logical date; backNav is attached once it exists. */
export function createShell({ state, $app, today }) {
  let toastTimer = 0;
  let pendingScroll = null;
  let sync = () => {};
  const tabScroll = {}; // last scroll position per tab, restored when you come back
  function storageLine() {
    if (!state.storageOk) return 'Storage unavailable. Entries are lost when you close this page.';
    if (state.persisted === true) return 'Storage protected.';
    if (state.persisted === false) return 'Storage not protected. Export weekly, and add this app to your Home Screen.';
    return '';
  }

  const standalone = () => Boolean(navigator.standalone || window.matchMedia?.('(display-mode: standalone)').matches);
  const refreshInstall = () => {
    state.installKind = installKind({
      userAgent: navigator.userAgent, standalone: standalone(), canPrompt: Boolean(state.installEvent), maxTouchPoints: navigator.maxTouchPoints || 0,
    });
  };

  function header() {
    const d = new Date(`${today()}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    const kicker = `Life Log · ${d}`;
    if (state.tab === 'history' && !state.histWin) return `<header class="top hv-top"><p class="hv-hl">${esc(historyHeadline(state, today()))}</p><h1>History</h1></header>`;
    if ((state.tab === 'export' || state.tab === 'wipe') && !svSubpage(state)) return `<header class="top sv-top"><p class="hv-hl">${esc(syncHeadline(state))}</p><h1>Sync</h1></header>`;
    if (state.tab === 'settings' && !state.stPage) return `<header class="top st-top"><p class="hv-hl">Set your pace</p><h1>Settings</h1></header>`;
    if (state.tab === 'today') {
      const at = new Date(`${today()}T12:00:00`);
      const day = at.toLocaleDateString('en-US', { weekday: 'long' });
      const date = at.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
      return `<header class="top today-top"><h1><span class="w2-sr">Today, </span>${esc(day)}</h1><span class="kicker">(${esc(date)})</span>${syncChipHtml(state)}</header>`;
    }
    return `<header class="top"><span class="kicker">${esc(kicker)}</span><h1>${TITLES[state.tab]}</h1></header>`;
  }

  function render() {
    if (state.firstRun) { clearTimeout(toastTimer); $app.innerHTML = firstRunView(state); sync(); return; }
    state.storageLine = storageLine();
    refreshInstall();
    const views = { today: todayView, workout: workoutView, history: historyView, export: exportView, wipe: wipeView, settings: settingsView };
    const tabs = NAV.map(([t, text]) =>
      `<button class="tab" data-action="tab" data-tab="${t}" aria-label="${text[0]}${text.slice(1).toLowerCase()}" ${navGroup(state.tab) === t ? 'aria-current="page"' : ''}>${icon(t)}<span>${text}</span></button>`).join('');
    const undo = state.undo && state.undo.msg === state.msg ? state.undo : null; // only while the message that offered it is showing
    const page = state.tab === 'workout' && state.restOpen ? restPage(state) : `${(state.tab === 'today' && state.todayWin) || (state.tab === 'history' && state.histWin) || (state.tab === 'settings' && state.stPage) || ((state.tab === 'export' || state.tab === 'wipe') && svSubpage(state)) || (state.tab === 'workout' && !state.tScreen && !state.tWin && !state.libWin && !state.wHistory) ? '' : header()}${prBanner(state)}${views[state.tab](state)}`;
    $app.innerHTML = `${page}
      ${state.msg ? `<button class="toast" data-action="${undo ? (undo.action || 'undoSet') : 'dismissMsg'}" role="status">${esc(state.msg)}${undo ? ' <b class="toast-undo">UNDO</b>' : ''}</button>` : ''}
      <nav class="tabbar" aria-label="Main">${tabs}</nav>`;
    markFresh($app, state.tab); // one-time entry animation flags; styling only
    paintIslands($app, () => islandRows(state.entries, state.habits, today())); // decoration only; does nothing without a canvas
    if (state.tab === 'workout' && state.restOpen) positionWheels(state);
    clearTimeout(toastTimer);
    if (state.msg && (state.msg.length < 60 || undo)) toastTimer = setTimeout(() => { state.msg = ''; state.undo = null; $app.querySelector('.toast')?.remove(); }, 6000);
    if (pendingScroll != null) { window.scrollTo(0, pendingScroll); pendingScroll = null; }
    sync();
  }
  return {
    render,
    tabScroll,
    scrollNextRender: (y) => { pendingScroll = y; },
    attachBackNav: (backNav) => { sync = () => backNav.sync(); },
  };
}
