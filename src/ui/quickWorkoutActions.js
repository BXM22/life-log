// Switch today's workout v2 and Quick workout (F72, docs/screens/workout.md).
//   actions: wSwitchTo (data-id, one tap, offers Undo), wSwitchUndo, wQuickLabel (data-label), wQuickStart, wSaveQuick,
//            F75 live page: qwAdd (reads #qw-name), qwFinish, qwReopen, qwToday, qwResume,
//            F77 summary: qwDeleteAsk, qwDeleteCancel, qwDelete (Sync uses the existing syncNow)
//            F78 one set: qwSetMenu (data-id, toggles), qwSetMenuClose, qwEditSet (data-id), qwEditCancel,
//            qwSaveSet (data-id, data-n, data-i; reads w-/r-/s-{i}), qwDeleteSet (data-id, data-n, offers Undo), qwRestoreSet
//   state:   wSession / wSessionDay (today-only pick, shared with workoutSheetActions.js), wQuickLabel (chip key or null),
//            undo ({ msg, action: 'wSwitchUndo', prev } while the toast shows; app.js runs undo.action),
//            qwRun (today's run { day, startAt, finishedAt }, mirrored in localStorage lifelog.quickRun),
//            qwTicked (true when Finish ticked the Workout habit, so Keep logging can untick it),
//            qwConfirmDelete (true while the summary asks 'Delete this workout?'),
//            qwSetMenu (entry id whose set menu is open, or null), qwEditSet (entry id being edited inline, or null),
//            undo ({ msg, action: 'qwRestoreSet', entry } after a single set is deleted; entry is the pre-delete set)

import { getSessions, setTemplate, sessionById, quickId, isQuickId, QUICK_LABELS } from '../logic/template.js';
import { activeSessionId, pickedFor } from '../logic/workout.js';
import { extrasFor, saveExtras, addExtra } from '../logic/extras.js';
import { deleteEntry, editEntry, parseEdit } from '../logic/entries.js';
import { workoutByActivity } from '../logic/activities.js';
import { sessionFromExtras } from '../logic/templateEdit.js';
import { loadRun, saveRun, startRun, finishRun, reopenRun, runElapsed, clockText, durationText, quickSets } from '../logic/quickRun.js';

const store = () => { try { return localStorage; } catch { return null; } };
const top = () => { try { window.scrollTo(0, 0); } catch { /* no window */ } };

// The clock ticks in place once a second; nothing re-renders. Runs only while a [data-qw-clock] is on screen.
function startClock() {
  if (typeof document === 'undefined' || typeof setInterval === 'undefined') return;
  setInterval(() => {
    const el = document.querySelector('[data-qw-clock]');
    if (el) el.textContent = clockText(Date.now() - Number(el.dataset.start));
  }, 1000);
}

// Enter in the add box adds; Enter in a set box logs that card's set (taps the button, so the normal click path runs).
function bindKeys() {
  if (typeof document === 'undefined') return;
  document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter' || !ev.target?.closest) return;
    const t = ev.target;
    const btn = t.id === 'qw-name' ? document.querySelector('[data-action="qwAdd"]')
      : t.matches?.('[data-qw-set]') ? t.closest('.qw-log')?.querySelector('.qw-logbtn') : null;
    if (!btn) return;
    ev.preventDefault();
    btn.click();
  });
}

// Focus after the re-render. Skipped outside a browser (tests).
const focusLater = (find) => { if (typeof document !== 'undefined') setTimeout(() => find(document)?.focus({ preventScroll: true }), 60); };

export function createQuickWorkoutActions({ state, today, saveTemplate, saveFail, setWorkoutHabit = async () => false, saveEntries = async () => {},
  inputValue = (id) => (typeof document !== 'undefined' ? document.getElementById(id)?.value ?? '' : '') }) {
  state.wQuickLabel = null;
  state.qwRun = store() ? loadRun(store(), today()) : null;
  state.qwTicked = false;
  // The day's pick lives in memory, so after iOS closes the app it would be lost. A run from today brings it back.
  if (state.qwRun && !(state.wSession && state.wSessionDay === today())) { state.wSession = state.qwRun.session; state.wSessionDay = today(); }
  startClock();
  bindKeys();
  const setRun = (run) => { state.qwRun = run; const s = store(); if (s) saveRun(s, run); };
  const goWorkout = () => Object.assign(state, { tab: 'workout', todayWin: null, restOpen: false, libWin: false, tWin: false, tScreen: null, wHistory: false, wEx: null, wSheet: null, wMenu: null });
  const prevPick = () => ({ session: state.wSession ?? null, day: state.wSessionDay ?? null });
  const closeSheet = () => { state.wSheet = null; state.wSheetPick = null; state.wMenu = null; };
  const liveSet = (id) => state.entries.find((e) => e.id === id && e.type === 'lift_set' && !e.deletedAt);
  // Save one changed entry and swap it into state.entries. False (with the message set) when the save fails.
  const putEntry = async (e) => {
    try { await saveEntries([e]); } catch (err) { state.msg = saveFail(err); return false; }
    state.entries = state.entries.map((x) => (x.id === e.id ? e : x));
    return true;
  };

  return {
    // Template card tap: switch today right away, keep the old pick for Undo.
    wSwitchTo: (el) => {
      const id = el.dataset.id;
      const s = sessionById(id);
      if (!s) return;
      const prev = prevPick();
      state.wSession = id; state.wSessionDay = today();
      closeSheet();
      state.msg = `Switched to ${s.name}`;
      state.undo = { msg: state.msg, action: 'wSwitchUndo', prev };
    },
    wSwitchUndo: () => {
      const prev = state.undo?.prev;
      state.undo = null;
      state.msg = '';
      if (!prev) return;
      state.wSession = prev.session; state.wSessionDay = prev.day;
      if ('run' in prev) setRun(prev.run); // undoing a Quick workout start also stops its clock
    },

    wQuickLabel: (el) => {
      const k = el.dataset.label;
      state.wQuickLabel = QUICK_LABELS[k] && state.wQuickLabel !== k ? k : null;
    },
    // Start an empty session for today (or resume today's running one) and open the live page.
    wQuickStart: () => {
      const day = today();
      const running = state.qwRun && state.qwRun.day === day && !state.qwRun.finishedAt;
      const prev = { ...prevPick(), run: state.qwRun ?? null };
      state.wSession = isQuickId(state.wSession) && state.wSessionDay === day ? state.wSession : quickId(state.wQuickLabel);
      state.wSessionDay = day;
      state.wQuickLabel = null;
      closeSheet();
      goWorkout();
      if (!running) setRun(startRun(day, Date.now(), state.wSession));
      state.qwTicked = false;
      state.msg = running ? 'Quick workout resumed' : 'Quick workout started';
      state.undo = running ? null : { msg: state.msg, action: 'wSwitchUndo', prev };
      top();
      focusLater((d) => d.getElementById('qw-name'));
    },
    qwResume: () => { goWorkout(); top(); },

    // Add by name only. A library match fills in equipment, what you log and left/right; otherwise weight x reps.
    qwAdd: () => {
      const box = typeof document !== 'undefined' ? document.getElementById('qw-name') : null;
      const name = String(box?.value ?? '').trim();
      if (!name) { state.msg = 'Type an exercise name first.'; focusLater((d) => d.getElementById('qw-name')); return; }
      const lib = (state.library ?? []).find((e) => e.name.toLowerCase() === name.toLowerCase());
      const day = today();
      const list = extrasFor(state.wExtras, day);
      const r = addExtra(list, [], { name: lib?.name ?? name, mode: lib?.mode ?? 'weight', equipment: lib?.equipment ?? '', perSide: Boolean(lib?.perSide), target: '' });
      if (r.error) { state.msg = r.error; return; }
      state.wExtras = { day, list: r.list };
      const s = store();
      if (s) saveExtras(s, state.wExtras);
      state.msg = `Added ${r.list[r.list.length - 1].name}. Log your first set.`;
      // Focus the new card's first box (the newest card is drawn first).
      focusLater((d) => d.querySelector('.qw-ex .qw-in'));
    },

    // Stop the clock, tick the Workout habit (Undo in the toast reopens and unticks), show the summary.
    qwFinish: async () => {
      const day = today();
      if (!state.qwRun || state.qwRun.day !== day) setRun(startRun(day, Date.now(), state.wSession));
      setRun(finishRun(state.qwRun, Date.now()));
      const logged = quickSets(state.entries, day).some((e) => e.data.kind === 'working');
      state.qwTicked = logged ? await setWorkoutHabit(true) : false;
      state.msg = `Workout done in ${durationText(runElapsed(state.qwRun, Date.now()))}.`;
      state.undo = { msg: state.msg, action: 'qwReopen' };
      top();
    },
    qwReopen: async () => {
      state.undo = null;
      setRun(reopenRun(state.qwRun));
      if (state.qwTicked) { await setWorkoutHabit(false); state.qwTicked = false; }
      state.msg = 'Back to your workout. The clock kept running.';
    },
    // Discard the whole quick workout: every set (tombstoned like a deleted set, so it never exports again), today's
    // exercises, the clock and the pick. The Workout habit is unticked unless BJJ or a run still counts today.
    qwDeleteAsk: () => { state.qwConfirmDelete = true; state.msg = ''; focusLater((d) => { const box = d.querySelector('.qw-confirm'); box?.scrollIntoView({ block: 'center' }); return d.querySelector('[data-action="qwDeleteCancel"]'); }); },
    qwDeleteCancel: () => { state.qwConfirmDelete = false; },
    qwDelete: async () => {
      const day = today();
      const now = Date.now();
      const gone = quickSets(state.entries, day).map((e) => deleteEntry(e, now));
      try { if (gone.length) await saveEntries(gone); } catch (err) { state.msg = saveFail(err); return; }
      const byId = new Map(gone.map((e) => [e.id, e]));
      state.entries = state.entries.map((e) => byId.get(e.id) ?? e);
      if (!workoutByActivity(state.entries, state.activities, day)) await setWorkoutHabit(false);
      state.wExtras = { day, list: [] };
      const s = store();
      if (s) saveExtras(s, state.wExtras);
      setRun(null);
      state.qwConfirmDelete = false;
      state.qwTicked = false;
      state.undo = null;
      state.pr = null;
      state.wSession = null; state.wSessionDay = null; // back to today's plan
      Object.assign(state, { tab: 'today', wEx: null, wSheet: null, wMenu: null });
      state.msg = gone.length ? `Workout deleted: ${gone.length} ${gone.length === 1 ? 'set' : 'sets'} removed.` : 'Workout deleted.';
      top();
    },
    // F78: fix one logged set. The ... menu offers Edit (inline boxes in the card) and Delete (Undo in the toast).
    qwSetMenu: (el) => { const id = el.dataset.id; state.qwSetMenu = state.qwSetMenu === id ? null : id; state.qwEditSet = null; },
    qwSetMenuClose: () => { state.qwSetMenu = null; },
    qwEditSet: (el) => {
      const id = el.dataset.id;
      state.qwEditSet = id; state.qwSetMenu = null; state.msg = '';
      focusLater((d) => d.querySelector(`[data-id="${String(id).replace(/["\\]/g, '\\$&')}"]`)?.closest('.qw-ex')?.querySelector('.qw-in'));
    },
    qwEditCancel: () => { state.qwEditSet = null; },
    qwSaveSet: async (el) => {
      const entry = liveSet(el.dataset.id);
      if (!entry) { state.qwEditSet = null; return; }
      const i = el.dataset.i;
      const r = parseEdit(entry, { weight: inputValue(`w-${i}`), reps: inputValue(`r-${i}`), seconds: inputValue(`s-${i}`) });
      if (r.error) { state.msg = r.error; return; } // stay in edit mode so the user can fix it
      if (!(await putEntry(editEntry(entry, r.data, Date.now())))) return;
      state.qwEditSet = null;
      state.pr = null;
      state.msg = `Set ${el.dataset.n} updated.`;
    },
    qwDeleteSet: async (el) => {
      const entry = liveSet(el.dataset.id);
      if (!entry) { state.qwSetMenu = null; return; }
      if (!(await putEntry(deleteEntry(entry, Date.now())))) return;
      state.qwSetMenu = null; state.qwEditSet = null; state.pr = null;
      state.msg = `Set ${el.dataset.n} removed.`;
      state.undo = { msg: state.msg, action: 'qwRestoreSet', entry };
    },
    // Undo: bring the set back. Stamped from the current tombstone so the restore always wins over the delete.
    qwRestoreSet: async () => {
      const entry = state.undo?.entry;
      state.undo = null;
      if (!entry) return;
      const tomb = state.entries.find((e) => e.id === entry.id) ?? entry;
      if (!(await putEntry(editEntry(tomb, entry.data, Date.now())))) return;
      state.pr = null;
      state.msg = 'Set restored.';
    },
    qwToday: () => { Object.assign(state, { tab: 'today', wEx: null, wSheet: null, wMenu: null }); state.msg = ''; top(); },

    // Turn today's quick workout into a template and make it today's pick.
    wSaveQuick: async () => {
      state.wMenu = null;
      const day = today();
      const id = activeSessionId(pickedFor(state, day), day, state.planDays);
      if (!isQuickId(id)) { state.msg = 'Only a quick workout can be saved this way.'; return; }
      const extras = extrasFor(state.wExtras, day);
      const r = sessionFromExtras(getSessions(), sessionById(id).name.replace(/^Quick: /, ''), extras);
      if (r.error) { state.msg = r.error; return; }
      try { await saveTemplate(r.sessions); } catch (err) { state.msg = saveFail(err); return; }
      setTemplate(r.sessions);
      state.wExtras = { day, list: [] }; // the exercises now live in the template
      const s = store();
      if (s) saveExtras(s, state.wExtras);
      state.wSession = r.id; state.wSessionDay = day;
      state.msg = `Saved as template: ${sessionById(r.id).name}`;
    },
  };
}
