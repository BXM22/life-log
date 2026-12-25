// HISTORY v2 actions (pages, All entries search and filter, delete confirm inside the Edit entry sheet).
//   export:  createHistoryActions({ state, today, saveEntries, saveFail })
//   actions: hvOpen (data-win: weight | habits | lifts | entries) | hvSearch (input value) | hvFilter (data-key) | hvClear |
//            hvEditWeigh (data-id: opens All entries with that weigh-in's Edit sheet) | hvAsk (data-id) | hvAskCancel | hvDelete (data-id)
//            nlLog (data-date, data-area, data-min: opens Learn filled in for that day) |
//            nlSkip / nlUnskip (data-date, data-kind, data-label; nlUnskip is also the toast's Undo)
//   state:   histWin, editId (shared with app.js), hvQuery, hvFilter, hvAsk, planSkips (logic/planSkips.js, this phone only)
// The edit itself still runs through app.js startEdit / saveEdit / cancelEdit, which read the same ed-* field ids.

import { deleteEntry } from '../logic/entries.js';
import { tabSwitchReset } from '../logic/backNav.js';
import { pastDay } from '../logic/notLogged.js';
import { loadSkips, saveSkips, addSkip, removeSkip } from '../logic/planSkips.js';

const WINS = ['weight', 'habits', 'lifts', 'entries'];
const FILTERS = ['all', 'waiting', 'weigh', 'lifts'];
const top = () => { try { globalThis.scrollTo?.(0, 0); } catch { /* no window in tests */ } };

const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
const weekday = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long' });

export function createHistoryActions({ state, today, saveEntries, saveFail = (err) => String(err?.message || err) }) {
  state.planSkips = (() => { try { return loadSkips(localStorage); } catch { return []; } })();
  /** Shows the new list even when the phone refuses to store it. Returns false then. */
  const keepSkips = (list) => {
    state.planSkips = list;
    try { return saveSkips(localStorage, list); } catch { return false; }
  };
  const itemOf = ({ date, kind, label } = {}) => ({ date, kind, label });

  return {
    nlLog: (el) => {
      const date = pastDay(el.dataset.date, today());
      if (!date) return;
      const area = (state.areas ?? []).find((a) => same(a.name, el.dataset.area));
      if (!area) { state.msg = 'That area is not in Learn any more.'; return; }
      const l = state.learn ?? {};
      const kept = l.draft ?? {}; // typed focus and notes stay; the minutes and metric belong to this item
      state.learn = {
        ...l, area: area.name, type: 'practice', edit: null, recent: l.recent ?? false, more: Boolean(l.more || kept.focus || kept.notes), date,
        draft: { focus: '', notes: '', ...kept, minutes: el.dataset.min || '', metric: '' },
      };
      Object.assign(state, tabSwitchReset(state, 'today'), { todayWin: 'learn', manageHabits: null });
      top();
    },
    nlSkip: (el) => {
      const item = itemOf(el.dataset);
      const saved = keepSkips(addSkip(state.planSkips, item, today()));
      state.msg = saved ? `Skipped ${item.label} on ${weekday(item.date)}.` : `Skipped ${item.label}, but this phone could not store it.`;
      state.undo = { msg: state.msg, action: 'nlUnskip', item };
    },
    nlUnskip: (el) => {
      const item = el?.dataset?.date ? itemOf(el.dataset) : state.undo?.item;
      state.undo = null;
      if (!item) return;
      keepSkips(removeSkip(state.planSkips, item));
      state.msg = 'Skip undone.';
    },
    hvOpen: (el) => {
      const win = el.dataset.win;
      if (!WINS.includes(win)) return;
      Object.assign(state, { histWin: win, editId: null, hvAsk: null, msg: '' });
      if (win === 'entries') Object.assign(state, { hvQuery: '', hvFilter: 'all' });
      top();
    },
    hvSearch: (el) => { state.hvQuery = String(el?.value ?? '').slice(0, 80); },
    hvFilter: (el) => { state.hvFilter = FILTERS.includes(el.dataset.key) ? el.dataset.key : 'all'; },
    hvClear: () => { Object.assign(state, { hvQuery: '', hvFilter: 'all' }); },
    hvEditWeigh: (el) => {
      const e = state.entries.find((x) => x.id === el.dataset.id && !x.deletedAt);
      if (!e) return;
      Object.assign(state, { histWin: 'entries', editId: e.id, hvAsk: null, hvQuery: '', hvFilter: 'weigh', msg: '' });
      top();
    },
    hvAsk: (el) => { state.hvAsk = el.dataset.id || null; },
    hvAskCancel: () => { state.hvAsk = null; },
    hvDelete: async (el) => {
      const e = state.entries.find((x) => x.id === el.dataset.id);
      state.hvAsk = null;
      // A habit check is toggled, never deleted: the Dropbox copy would stay "done".
      if (!e || e.deletedAt || e.type === 'habit_check') return;
      const gone = deleteEntry(e, Date.now());
      try { await saveEntries([gone]); } catch (err) { state.msg = saveFail(err); return; }
      state.entries = state.entries.map((x) => (x.id === e.id ? gone : x));
      state.editId = null;
      state.msg = 'Deleted.';
    },
  };
}
