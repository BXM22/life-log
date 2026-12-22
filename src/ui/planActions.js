// Actions for the Workout plan page (F66 stage 1). app.js merges these into its action table. See planView.js for the markup.
// Every change saves first, then switches the live plan, so a failed save never leaves the screen and the database apart.
// Changes always start today: they replace (or add) the version that starts today, so earlier days keep what they had.

import { getWeekPlan, setWeekPlan, commitPlan, daysOf, addItem, removeItem, starterDays, STARTERS, MAX_NOTE } from '../logic/weekPlan.js';
import { sessionLabel } from './planView.js';

export function createPlanActions({ state, today, savePlans, saveFail }) {
  state.planWin = false; // the Workout plan page is open (reached from Templates or Settings)
  state.planSheet = null; // null | 'add' | 'edit' | 'start' | 'clear'
  state.planMenu = false; // More menu open
  state.planDraft = null; // { session, days: [weekday], note, editDay } typed in the add / edit sheet, not saved yet
  state.planErr = '';

  const note = () => String(document.getElementById('plan-note')?.value ?? state.planDraft?.note ?? '').slice(0, MAX_NOTE);
  const closeSheet = () => { state.planSheet = null; state.planDraft = null; state.planErr = ''; };

  // Save the new plan, then make it live. `undo` shows an Undo toast that restores the plan as it was.
  async function commit(days, msg, undo = true) {
    const prev = getWeekPlan();
    const next = commitPlan(prev, today(), days);
    try { if (state.storageOk) await savePlans(next); } catch (err) { state.msg = saveFail(err); return false; }
    setWeekPlan(next);
    state.wSession = null; // a picked session was chosen against the old plan
    state.msg = msg;
    state.undo = undo ? { msg, action: 'planUndo', prev } : null;
    return true;
  }
  const days = () => daysOf(getWeekPlan(), today());

  return {
    planOpen: () => { state.tab = 'workout'; state.tWin = true; state.planWin = true; state.wHistory = false; state.tScreen = null; state.libWin = false; state.msg = ''; window.scrollTo(0, 0); },
    planClose: () => { state.planWin = false; closeSheet(); state.planMenu = false; },
    planMenuToggle: () => { state.planMenu = !state.planMenu; },
    planSheetClose: closeSheet,

    planAddOpen: (el) => {
      const d = el.dataset.day;
      state.planDraft = { session: null, days: d != null && d !== '' && !(days()[d] ?? []).length ? [Number(d)] : [], note: '', editDay: null };
      state.planSheet = 'add'; state.planErr = ''; state.planMenu = false;
    },
    planEditOpen: (el) => {
      const d = Number(el.dataset.day);
      const it = (days()[d] ?? [])[0];
      if (!it) return;
      state.planDraft = { session: it.session, days: [d], note: it.note ?? '', editDay: d };
      state.planSheet = 'edit'; state.planErr = '';
    },
    planPickSession: (el) => { if (state.planDraft) { state.planDraft.note = note(); state.planDraft.session = el.dataset.id; state.planErr = ''; } },
    planToggleDay: (el) => {
      const dr = state.planDraft;
      if (!dr) return;
      const d = Number(el.dataset.day);
      dr.note = note();
      dr.days = dr.days.includes(d) ? dr.days.filter((x) => x !== d) : [...dr.days, d];
      state.planErr = '';
    },

    planSave: async () => {
      const dr = state.planDraft;
      if (!dr?.session) { state.planErr = 'Pick a session.'; return; }
      dr.note = note();
      const name = sessionLabel(dr.session).name;
      if (state.planSheet === 'edit') {
        const next = { ...days(), [dr.editDay]: [{ session: dr.session, ...(dr.note.trim() ? { note: dr.note } : {}) }] };
        if (await commit(next, `Saved ${name}.`)) closeSheet();
        return;
      }
      const r = addItem(days(), dr.days, dr.session, dr.note);
      if (r.error) { state.planErr = r.error; return; }
      if (await commit(r.days, `Added ${name} to ${dr.days.length} ${dr.days.length === 1 ? 'day' : 'days'}.`)) closeSheet();
    },
    planRemove: async () => {
      const dr = state.planDraft;
      if (dr?.editDay == null) return;
      if (await commit(removeItem(days(), dr.editDay), 'Removed from the plan.')) closeSheet();
    },

    planStartOpen: () => { state.planSheet = 'start'; state.planMenu = false; state.planDraft = null; },
    planStartPick: async (el) => {
      const d = starterDays(el.dataset.id);
      if (!d) return;
      const name = STARTERS.find((s) => s.id === el.dataset.id)?.name ?? 'plan';
      if (await commit(d, el.dataset.id === 'blank' ? 'Started a blank plan.' : `Started ${name}.`)) closeSheet();
    },
    planClearAsk: () => { state.planSheet = 'clear'; state.planMenu = false; },
    planClear: async () => { if (await commit({}, 'Plan cleared.')) closeSheet(); },

    // Toast Undo: put the plan back exactly as it was (a plan that did not exist before goes back to "no plan").
    planUndo: async () => {
      const prev = state.undo?.prev;
      state.undo = null;
      if (!prev) return;
      try { if (state.storageOk) await savePlans(prev); } catch (err) { state.msg = saveFail(err); return; }
      setWeekPlan(prev);
      state.wSession = null;
      state.msg = 'Undone.';
    },
  };
}
