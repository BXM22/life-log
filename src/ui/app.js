import { buildExport } from '../logic/exportBuilder.js';
import { mergeRecords, recordsMarkdown } from '../logic/records.js';
import { markExported, planWipe } from '../logic/wipeEligibility.js';
import { logicalDate } from '../logic/dates.js';
import { toggleCheck, toggleRestDay, isChecked } from '../logic/habits.js';
import { computeStats, emptyStats } from '../logic/retainedStats.js';
import { tabSwitchReset } from '../logic/backNav.js';
import { createBackNav } from './backNav.js';
import { createShell, navGroup } from './shell.js';
import { newEntry as makeEntry, parseWeight, parseEdit, editEntry, deleteEntry } from '../logic/entries.js';
import { demoEntries } from '../logic/demo.js';
import { saveAutoSync } from '../logic/autoSync.js';
import { saveAreas } from '../logic/areas.js';
import { createLearnActions } from './learnActions.js';
import { createAutoSync, createSyncNow } from './autoSync.js';
import { createBriefSync } from './briefCard.js';
import { createManageHabitsActions } from './manageHabitsActions.js';
import { label } from './format.js';
import { lastExportAt, saveReminderEnabled, maybeNotify, requestNotifyPermission } from '../logic/exportReminder.js';
import { expireSessionPick } from '../logic/workout.js';
import { createWorkoutActions } from './workoutActions.js';
import { createWorkoutNavActions, captureDraft } from './workoutNavActions.js';
import { createWorkoutSheetActions } from './workoutSheetActions.js';
import { createWorkoutHistoryActions } from './workoutHistoryActions.js';
import { createActivityActions } from './activityActions.js';
import { createLibraryActions, autofillForm } from './libraryActions.js';
import { createWorkoutExtrasActions } from './workoutExtrasActions.js';
import { createTemplateActions } from './templateActions.js';
import { createTemplateTagsActions } from './templateTagsActions.js';
import { createPlatesActions } from './platesActions.js';
import { createRestActions } from './restActions.js';
import { createMealActions } from './mealActions.js';
import { createNotesActions } from './notesActions.js';
import { updateNoteCount } from './notesView.js';
import { createPracticeActions } from './practiceActions.js';
import { createTodayActions } from './todayActions.js';
import { createTodayWinActions } from './todayWinActions.js';
import { setTemplate } from '../logic/template.js';
import { setWeekPlan, normalizePlan } from '../logic/weekPlan.js';
import { createPlanActions } from './planActions.js';
import { normalizeWeeks } from '../logic/savedWeeks.js';
import { normalizeTemplate } from '../logic/templateEdit.js';
import { wipeOpts } from './exportWipeView.js';
import { createSettingsActions, keepGroupFocus } from './settingsActions.js';
import { createFirstRunActions } from './firstRunActions.js';
import { shouldShowFirstRun } from '../logic/firstRun.js';
import { isSeeded } from '../logic/settings.js';
import { createTodayLayoutActions } from './todayLayoutActions.js';
import { createRestTokensActions } from './restTokensActions.js';
import { createHistoryActions } from './historyActions.js';
import { createQuickWorkoutActions } from './quickWorkoutActions.js';
import { backupActions } from './backupPanel.js';
import { createSyncActions } from './syncActions.js';
import { getConfig, disconnect, startAuth, finishAuthIfRedirected, upload } from '../dropbox/dropbox.js';
import { loadAll, putEntries, wipeWithStats, confirmExportRecord, putHabit, deleteHabit, saveTemplate, clearTemplate, savePlans, saveWeeks } from '../db/store.js';

import { state, persistSettings, syncTheme, seedStarterHabits } from './appState.js';

const $app = document.getElementById('app');
const resetFlow = () => { state.flow = { step: 'idle', result: null, viaDownload: false }; state.wipeTick = false; state.syncModal = null; state.svPage = null; };
const inputValue = (id) => document.getElementById(id)?.value ?? '';
const today = () => logicalDate(Date.now(), state.dayStartHour);
const shell = createShell({ state, $app, today });
const render = shell.render;
const { tabScroll } = shell;

// Save first, then update the screen state, so a failed save never leaves the two out of step.
const saveEntries = async (entries) => { if (state.storageOk) await putEntries(entries); };
const SAVE_FAIL = 'Could not save to this phone. Nothing changed.';
const saveFail = (e) => `${SAVE_FAIL} (${e && e.name}: ${e && e.message})`;

// Mark an export confirmed and record it. Used by both the upload and the manual YES path.
async function stampExport(result) {
  const stamped = markExported(state.entries, result.manifest, Date.now());
  const record = { filename: result.filename, exportId: result.manifest.exportId, confirmedAt: Date.now() };
  if (state.storageOk) await confirmExportRecord(stamped, record);
  state.entries = stamped;
  state.exportedNames.push(result.filename);
  state.lastExportAt = record.confirmedAt;
}
async function confirmExport(result, how) {
  await stampExport(result);
  state.flow.step = 'confirmed';
  state.msg = how;
}

function download(file) {
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: file.name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---- actions ----
const rest = createRestActions({ state, onChange: () => render() });
const persistAreas = () => { try { saveAreas(localStorage, state.areas); } catch { /* storage blocked */ } };
const practice = createPracticeActions({ state, saveEntries, saveFail, inputValue, today });
// F73: a new brief redraws Today only when no text field is on screen, so a half-typed note is never lost.
// F75: Finish on a quick workout ticks the Workout habit; Keep logging unticks it. Returns true when it changed.
async function setWorkoutHabit(done) {
  const habit = state.habits.find((h) => h.id === 'workout');
  if (!habit || isChecked(state.entries, habit, today()) === done) return false;
  const e = toggleCheck(state.entries, habit, today(), Date.now());
  try { await saveEntries([e]); } catch (err) { state.msg = saveFail(err); return false; }
  const i = state.entries.findIndex((x) => x.id === e.id);
  if (i >= 0) state.entries[i] = e; else state.entries.push(e);
  return true;
}
const TYPING = 'textarea, select, input:not([type="checkbox"]):not([type="hidden"])';
const brief = createBriefSync({ state, render: () => { if (state.tab === 'today' && !$app.querySelector(TYPING)) render(); } });
const planActions = createPlanActions({ state, today, saveFail, savePlans, saveWeeks, inputValue, download });
const actions = {
  ...brief.actions,
  ...createWorkoutActions({ state, saveEntries, saveFail, inputValue, today, onWorkingSet: rest.startIfAuto }),
  ...createWorkoutNavActions({ state, today }),
  ...createWorkoutSheetActions({ state, today }),
  ...createQuickWorkoutActions({ state, today, saveFail, saveTemplate: async (s) => { if (state.storageOk) await saveTemplate(s); }, setWorkoutHabit, saveEntries, inputValue }),
  ...createWorkoutHistoryActions({ state }),
  ...createActivityActions({ state, saveEntries, saveFail, inputValue, today, setWorkoutHabit }),
  ...createLibraryActions({ state, today }),
  ...createWorkoutExtrasActions({ state, today }),
  ...createTemplateTagsActions({ state, saveFail, saveTemplate: async (s) => { if (state.storageOk) await saveTemplate(s); } }),
  ...planActions,
  ...createPlatesActions({ state, inputValue }),
  ...rest.actions,
  ...createSyncActions({ state, onChange: () => render() }),
  ...createSettingsActions({ state, persist: persistSettings, syncTheme }),
  ...createFirstRunActions({ state, syncTheme, persistSettings }),
  ...createTodayLayoutActions({ state }),
  ...createRestTokensActions({ state, saveEntries, saveFail, today }),
  ...createHistoryActions({ state, today, saveEntries, saveFail }),
  ...practice.actions,
  ...createTodayActions({ state, saveEntries, saveFail, inputValue, today, persistAreas }),
  ...createManageHabitsActions({ state, today, saveFail, inputValue, putHabit, deleteHabit }),
  ...createLearnActions({ state, saveEntries, saveFail, inputValue, today, persistAreas, planAreas: { renamed: planActions.planAreaRenamed, removed: planActions.planAreaRemoved } }),
  syncNow: () => syncNow(),
  ...createTodayWinActions({ state }),
  ...createMealActions({ state, saveEntries, saveFail, inputValue, today }),
  ...createNotesActions({ state, saveEntries, saveFail, inputValue, today, download, onChange: () => render() }),
  ...createTemplateActions({
    state, saveFail, today,
    saveTemplate: async (s) => { if (state.storageOk) await saveTemplate(s); },
    clearTemplate: async () => { if (state.storageOk) await clearTemplate(); },
  }),

  // Nav plan phase 1: switching tabs keeps open pages and typed drafts; tapping the current tab goes back to its main screen.
  tab: (el) => {
    expireSessionPick(state);
    const next = el.dataset.tab;
    tabScroll[navGroup(state.tab)] = window.scrollY;
    const same = navGroup(next) === navGroup(state.tab);
    Object.assign(state, tabSwitchReset(state, next));
    shell.scrollNextRender(same ? 0 : (tabScroll[navGroup(next)] ?? 0));
  },

  dismissMsg: () => { state.msg = ''; },

  // Undo the set that was just logged (tap the toast). Removes it like DEL and returns to that exercise.
  undoSet: async () => {
    const u = state.undo;
    state.undo = null;
    const e = u && state.entries.find((x) => x.id === u.id);
    if (!e || e.deletedAt) { state.msg = ''; return; }
    const gone = deleteEntry(e, Date.now());
    try { await saveEntries([gone]); } catch (err) { state.msg = saveFail(err); return; }
    state.entries = state.entries.map((x) => (x.id === e.id ? gone : x));
    state.pr = null;
    if (state.tab === 'workout' && u.i != null) { state.wEx = u.i; state.wMore = null; }
    state.msg = 'Set removed.';
  },
  dismissPR: () => { state.pr = null; },

  setKeep: (el) => { state.keepDays = Number(el.value); state.wipeTick = false; persistSettings(); },

  setDayStart: (el) => { state.dayStartHour = Number(el.value); persistSettings(); },

  setTheme: (el) => { state.theme = el.value; persistSettings(); syncTheme(); },

  setExportReminder: async (el) => {
    state.exportReminder = el.checked;
    try { saveReminderEnabled(localStorage, el.checked); } catch { /* storage blocked */ }
    if (el.checked) await requestNotifyPermission();
  },

  setAutoSync: (el) => {
    state.autoSync = el.checked;
    try { saveAutoSync(localStorage, el.checked); } catch { /* storage blocked */ }
    if (el.checked) autoSync.run();
  },

  toggleEx: (el) => { const n = el.dataset.name; state.exOpen[n] = !(state.exOpen[n] === true); },
  setPlanDays: (el) => { state.planDays = Number(el.value); state.wSession = null; persistSettings(); },

  install: async () => {
    const ev = state.installEvent;
    if (!ev) return;
    state.installEvent = null;
    try { await ev.prompt(); } catch { /* the browser may refuse a second prompt */ }
  },

  logWeighIn: async () => {
    const r = parseWeight(inputValue('wt'));
    if (r.error) { state.msg = r.error; return; }
    const now = Date.now();
    const e = makeEntry('weigh_in', today(), { weight_lb: r.value }, now);
    try { await saveEntries([e]); } catch (err) { state.msg = saveFail(err); return; }
    state.entries.push(e);
    state.weighEdit = false; // F68: back to the saved row
    state.msg = `Saved ${r.value} lb.`;
  },

  openHistWin: (el) => { state.histWin = el.dataset.win; state.editId = null; window.scrollTo(0, 0); },
  closeHistWin: () => { state.histWin = null; state.editId = null; window.scrollTo(0, 0); },
  pickLift: (el) => { state.histLift = el.dataset.lift; },

  startEdit: (el) => { state.editId = el.dataset.id; state.msg = ''; },

  cancelEdit: () => { state.editId = null; },

  saveEdit: async (el) => {
    const e = state.entries.find((x) => x.id === el.dataset.id);
    if (!e) return;
    const r = parseEdit(e, {
      weight: inputValue('ed-w'), minutes: inputValue('ed-m'), focus: inputValue('ed-f'), bpm: inputValue('ed-b'),
      reps: inputValue('ed-r'), seconds: inputValue('ed-s'),
      mealType: inputValue('ed-mt'), name: inputValue('ed-mn'), protein: inputValue('ed-mp'), title: inputValue('ed-nt'), body: inputValue('ed-nb'),
      sessionType: inputValue('ed-st'), sessionMinutes: inputValue('ed-sm'), metric: inputValue('ed-sx'), sessionFocus: inputValue('ed-sf'), notes: inputValue('ed-sn'),
      done: document.getElementById('ed-d')?.checked,
    });
    if (r.error) { state.msg = r.error; return; }
    const edited = editEntry(e, r.data, Date.now());
    try { await saveEntries([edited]); } catch (err) { state.msg = saveFail(err); return; }
    state.entries = state.entries.map((x) => (x.id === e.id ? edited : x));
    state.editId = null;
    state.msg = `Saved. ${e.date} is waiting to export again.`;
  },

  deleteEntry: async (el) => {
    const e = state.entries.find((x) => x.id === el.dataset.id);
    if (!e) return;
    const kept = e.exportedAt != null ? ' It is already in your Dropbox export; that copy stays.' : '';
    if (!window.confirm(`Delete ${label(e)} on ${e.date}?${kept}`)) return;
    const gone = deleteEntry(e, Date.now());
    try { await saveEntries([gone]); } catch (err) { state.msg = saveFail(err); return; }
    state.entries = state.entries.map((x) => (x.id === e.id ? gone : x));
    state.msg = 'Deleted.';
  },

  toggleHabit: async (el) => {
    const habit = state.habits.find((h) => h.id === el.dataset.habit);
    if (!habit) return;
    const e = toggleCheck(state.entries, habit, today(), Date.now());
    try { await saveEntries([e]); } catch (e) { state.msg = saveFail(e); return; }
    const i = state.entries.findIndex((x) => x.id === e.id);
    if (i >= 0) state.entries[i] = e; else state.entries.push(e);
    state.msg = '';
  },

  toggleRestDay: async () => {
    const habit = state.habits.find((h) => h.id === 'workout');
    if (!habit) return;
    const e = toggleRestDay(state.entries, habit, today(), Date.now());
    if (!e) return;
    try { await saveEntries([e]); } catch (err) { state.msg = saveFail(err); return; }
    const i = state.entries.findIndex((x) => x.id === e.id);
    if (i >= 0) state.entries[i] = e; else state.entries.push(e);
    state.msg = '';
  },

  demo: async () => {
    const demo = demoEntries(Date.now());
    try { await saveEntries(demo); } catch (e) { state.msg = saveFail(e); return; }
    state.entries.push(...demo);
    state.msg = 'Loaded 12 days of demo data.';
  },

  build: () => {
    const result = buildExport(state.entries, { now: Date.now(), existingFilenames: state.exportedNames, recordsMd: recordsMarkdown(mergeRecords(state.stats?.records, state.entries)) });
    if (!result) { state.msg = 'Nothing to export.'; return; }
    state.flow = { step: 'built', result, viaDownload: false };
    state.wipeTick = false;
    state.msg = '';
  },

  share: async () => {
    const { filename, markdown } = state.flow.result;
    const file = new File([markdown], filename, { type: 'text/markdown' });
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: filename });
        state.flow.viaDownload = false;
      } else {
        download(file);
        state.flow.viaDownload = true;
      }
      state.flow.step = 'shared';
      state.msg = '';
    } catch (err) {
      if (err && err.name === 'AbortError') {
        state.msg = 'Share cancelled. Nothing changed.';
        return;
      }
      // Share is unavailable or blocked here (common on desktop or plain http). Fall back to a download.
      try {
        download(file);
        state.flow.viaDownload = true;
        state.flow.step = 'shared';
        state.msg = `Share unavailable (${err && err.name}: ${err && err.message}). Downloaded the file instead.`;
      } catch (dlErr) {
        state.msg = `Share and download both failed (${err && err.name}; ${dlErr && dlErr.name}). Nothing changed.`;
      }
    }
  },

  connect: async () => {
    try {
      await startAuth(inputValue('appKey'));
    } catch (err) {
      state.msg = err.message;
    }
  },

  disconnect: () => { disconnect(); state.msg = 'Disconnected from Dropbox.'; },

  // Direct upload. Dropbox reports size and hash, so a verified upload confirms the export itself.
  upload: async () => {
    const { result } = state.flow;
    state.msg = 'Uploading to Dropbox...';
    render();
    let path;
    try {
      const res = await upload(result.filename, result.markdown, getConfig().folder);
      path = res.path;
      if (!res.verified) {
        state.msg = `Uploaded ${path}, but Dropbox's size or hash did not match. Not confirmed. Check the file, then use the share sheet or try again.`;
        return;
      }
    } catch (err) {
      state.msg = err.message || 'Upload failed. Nothing changed.';
      return;
    }
    try {
      await confirmExport(result, `Uploaded and verified: ${path}. Wipe is now available.`);
    } catch {
      state.msg = `Uploaded ${path}, but saving the confirmation failed. Nothing was marked exported. Do not export again today: the file already exists.`;
    }
  },

  confirmYes: async () => {
    try {
      await confirmExport(state.flow.result, 'Export confirmed. Wipe is now available.');
    } catch {
      state.msg = SAVE_FAIL;
    }
  },

  confirmNo: () => {
    resetFlow();
    state.msg = 'Not confirmed. Nothing was marked exported and nothing will be wiped.';
  },

  tick: (el) => { state.wipeTick = el.checked; },

  backup: async () => { state.msg = await backupActions.backup(state); },

  restore: async () => {
    const r = await backupActions.restore(state);
    state.msg = r.msg;
    if (r.merged) {
      state.entries = r.merged.entries;
      state.habits = r.merged.habits.sort((a, b) => a.name.localeCompare(b.name));
      state.exportedNames = r.merged.exports.map((x) => x.filename);
      state.lastExportAt = lastExportAt(r.merged.exports);
      if (r.merged.plans?.versions?.length) setWeekPlan(r.merged.plans); // F66: restored plans and Saved weeks go live now
      if (r.merged.weeks) state.weeks = r.merged.weeks;
      if (r.merged.appearance) { state.appearance = r.merged.appearance; syncTheme(); }
    }
  },

  wipe: async () => {
    const plan = planWipe(state.entries, state.flow.result.manifest, wipeOpts(state));
    if (plan.count === 0) return;
    if (state.keepDays === 0 && !window.confirm(`Keep window is 0. This wipes ALL ${plan.count} exported entries, including today. Continue?`)) return;
    // Compute the facts that must outlive these entries BEFORE deleting, from every entry we hold.
    const stats = computeStats(state.entries, state.stats || emptyStats(), Date.now(), { habits: state.habits, today: today() });
    // F66: remember the newest day Wipe has cleared, so a planned day with nothing logged there reads "Not on this phone".
    if (plan.range && (!stats.wipedThrough || plan.range.to > stats.wipedThrough)) stats.wipedThrough = plan.range.to;
    try {
      // One transaction writes the stats and deletes the entries, all or nothing.
      if (state.storageOk) await wipeWithStats(plan.ids, stats);
    } catch {
      state.msg = 'Wipe failed. Nothing was deleted.';
      return;
    }
    state.stats = stats;
    const gone = new Set(plan.ids);
    state.entries = state.entries.filter((e) => !gone.has(e.id));
    resetFlow();
    state.msg = `Wiped ${plan.count} entries.`;
  },
};

// ---- views ----
const backNav = createBackNav({ state, actions, render });
shell.attachBackNav(backNav);
keepGroupFocus($app);

async function dispatch(el) {
  const fn = actions[el.dataset.action];
  if (!fn) return;
  await fn(el);
  captureDraft(state); // keep typed weight/reps on the open Exercise page across the re-render
  render();
}

$app.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-action]');
  if (!el || el.disabled || el.tagName === 'SELECT' || el.tagName === 'INPUT') return;
  dispatch(el);
});
// Escape closes the open dropdown first, then a Quick workout set menu or set edit (F78), then the open sheet (Workout v2).
document.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Escape') return;
  if (state.wMenu) { actions.wMenuClose(); render(); } else if (state.qwSetMenu) { actions.qwSetMenuClose(); render(); } else if (state.qwEditSet) { actions.qwEditCancel(); render(); } else if (state.wSheet) { actions.wSheetClose(); render(); } else if (state.goalAsk) { actions.goalAskClose(); render(); } else if (state.stSheet) { actions.stSheetClose(); render(); } else if (state.syncModal) { actions.closeModal(); render(); } else if (state.tab === 'history' && state.editId) { actions.cancelEdit(); render(); }
});
$app.addEventListener('scroll', rest.onScroll, true); // the rest-time wheels scroll without a re-render
document.addEventListener('visibilitychange', () => { if (!document.hidden) rest.resume(); });
// Picking a saved exercise name fills the rest of the form in place (no re-render, so nothing typed is lost).
$app.addEventListener('input', (ev) => { if (ev.target.id === 'note-body') updateNoteCount(); }); // F68: live note count, no re-render
// F67: History search filters as you type; re-render, then put the cursor back so typing is not interrupted.
$app.addEventListener('input', async (ev) => {
  if (ev.target.id !== 'w-hist-search' && ev.target.id !== 'lib-search' && ev.target.id !== 'hv-search') return;
  const pos = ev.target.selectionStart;
  await dispatch(ev.target);
  const box = document.getElementById(ev.target.id);
  if (box) { box.focus(); box.setSelectionRange(pos, pos); }
});
$app.addEventListener('change', (ev) => { if (ev.target.matches?.('input[data-libfill]')) autofillForm(state, ev.target); });
$app.addEventListener('change', (ev) => {
  const el = ev.target.closest('[data-action]');
  if (el && (el.tagName === 'SELECT' || el.type === 'checkbox')) dispatch(el);
});

// The browser offers its install dialog through this event (Chrome and Android; Safari never fires it).
window.addEventListener('beforeinstallprompt', (ev) => { ev.preventDefault(); state.installEvent = ev; render(); });
window.addEventListener('appinstalled', () => { state.installEvent = null; render(); });

const autoSync = createAutoSync({ state, render, today, stamp: stampExport });
const { syncNow } = createSyncNow({ state, render, stamp: stampExport });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { autoSync.run(); brief.run(); } });

// ---- boot ----
syncTheme(); // before first paint from the module (inline head script already reduced FOUC)
async function boot() {
  try {
    const saved = await loadAll();
    state.entries = saved.entries;
    state.habits = (saved.habits || []).sort((a, b) => a.name.localeCompare(b.name));
    state.exportedNames = saved.exports.map((x) => x.filename);
    state.lastExportAt = lastExportAt(saved.exports);
    state.stats = saved.stats || null;
    setTemplate(normalizeTemplate(saved.template)); // null keeps the built-in plan
    setWeekPlan(normalizePlan(saved.plans)); // F66: no saved plan = the built-in week, as before
    state.weeks = normalizeWeeks(saved.weeks); // F66 stage 4: Saved weeks
  } catch {
    state.storageOk = false;
    state.msg = 'Storage is unavailable here, so entries will not be saved.';
  }
  // F64: the first run page, new installs only. Checked before seeding, which marks this phone as set up.
  let seeded = true;
  try { seeded = isSeeded(localStorage); } catch { /* storage blocked: treat as set up */ }
  if (state.storageOk && shouldShowFirstRun({ appearance: state.appearance, seeded, entryCount: state.entries.length })) state.firstRun = { step: 1 };
  await seedStarterHabits();
  try { maybeNotify({ enabled: state.exportReminder, lastAt: state.lastExportAt, storage: localStorage }); } catch { /* optional */ }
  try {
    if (navigator.storage?.persist) await navigator.storage.persist();
    if (navigator.storage?.persisted) state.persisted = await navigator.storage.persisted();
  } catch { /* the browser may refuse; the banner then says not protected */ }
  render();
  rest.resume();
  practice.resume();
  autoSync.run();

  // Back from the Dropbox sign-in page: finish connecting and open the Export tab.
  try {
    if (await finishAuthIfRedirected()) {
      state.tab = 'export';
      state.msg = 'Connected to Dropbox.';
      render();
    }
  } catch (err) {
    state.tab = 'export';
    state.msg = err.message;
    render();
  }
  brief.run(); // after sign-in, so a reconnect that adds files.content.read is used right away
}

boot();
