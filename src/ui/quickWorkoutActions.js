// Switch today's workout v2 and Quick workout (F72, docs/screens/workout.md).
//   actions: wSwitchTo (data-id, one tap, offers Undo), wSwitchUndo, wQuickLabel (data-label), wQuickStart, wSaveQuick,
//            F75 live page: qwAdd (reads #qw-name), qwFinish, qwReopen, qwToday, qwResume
//   state:   wSession / wSessionDay (today-only pick, shared with workoutSheetActions.js), wQuickLabel (chip key or null),
//            undo ({ msg, action: 'wSwitchUndo', prev } while the toast shows; app.js runs undo.action),
//            qwRun (today's run { day, startAt, finishedAt }, mirrored in localStorage lifelog.quickRun),
//            qwTicked (true when Finish ticked the Workout habit, so Keep logging can untick it)

import { getSessions, setTemplate, sessionById, quickId, isQuickId, QUICK_LABELS } from '../logic/template.js';
import { activeSessionId, pickedFor } from '../logic/workout.js';
import { extrasFor, saveExtras, addExtra } from '../logic/extras.js';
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
const focusLater = (find) => { if (typeof document !== 'undefined') setTimeout(() => find(document)?.focus(), 60); };

export function createQuickWorkoutActions({ state, today, saveTemplate, saveFail, setWorkoutHabit = async () => false }) {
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
