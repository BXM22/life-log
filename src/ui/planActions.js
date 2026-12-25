// Actions for the Workout plan page (F66 stage 1). app.js merges these into its action table. See planView.js for the markup.
// Every change saves first, then switches the live plan, so a failed save never leaves the screen and the database apart.
// Changes always start today: they replace (or add) the version that starts today, so earlier days keep what they had.
// Stage 2 adds Learn-area plans: planAreaOpen | planAreaDay | planAreaMin | planAreaSave | planAreaRemove, and planAreaRenamed /
// planAreaRemoved, which learnActions.js calls when an area is renamed or deleted so its plan items follow (areas are stored by name).
// Saved weeks as files: weekShare (data-id) | weekImport (reads #weekFile). `download` saves a File when the share sheet cannot.

import { getWeekPlan, setWeekPlan, commitPlan, daysOf, planApplies, addItem, removeItem, starterDays, STARTERS, MAX_NOTE } from '../logic/weekPlan.js';
import { areasOf, areaDaysOf, setAreaDays, dropAreaIn, renameAreaIn } from '../logic/areaPlan.js';
import { saveWeek, renameWeek, deleteWeek, weekToApply, weekFile, importWeek, MAX_WEEK_FILE } from '../logic/savedWeeks.js';
import { sessionById } from '../logic/template.js';
import { sessionLabel } from './planView.js';
import { parseFullBrief } from '../logic/brief.js';
import { setWorkDay } from '../logic/workDays.js';

function saveFile(file) {
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: file.name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function createPlanActions({ state, today, savePlans, saveWeeks, saveFail, inputValue, download = saveFile }) {
  state.planWin = false; // the Workout plan page is open (reached from Templates or Settings)
  state.planSheet = null; // null | 'add' | 'edit' | 'start' | 'clear'
  state.planMenu = false; // More menu open
  state.planDraft = null; // { session, days: [weekday], note, editDay } typed in the add / edit sheet, not saved yet
  state.planErr = '';
  state.weeks = []; // Saved weeks (stage 4), loaded at boot
  state.planName = ''; // the name typed in the save / rename sheet
  state.planWeekId = null; // set while renaming a saved week
  state.planArea = null; // { area, days: [weekday], minutes, note } typed in the area plan sheet, not saved yet

  const note = () => String(document.getElementById('plan-note')?.value ?? state.planDraft?.note ?? '').slice(0, MAX_NOTE);
  const closeSheet = () => { state.planSheet = null; state.planDraft = null; state.planArea = null; state.planName = ''; state.planWeekId = null; state.planErr = ''; };

  // Save the new plan, then make it live. `undo` shows an Undo toast that restores the plan as it was.
  async function persist(next, msg, undo = true) {
    const prev = getWeekPlan();
    try { if (state.storageOk) await savePlans(next); } catch (err) { state.msg = saveFail(err); return false; }
    setWeekPlan(next);
    state.wSession = null; // a picked session was chosen against the old plan
    if (msg) { state.msg = msg; state.undo = undo ? { msg, action: 'planUndo', prev } : null; }
    return true;
  }
  const commit = (days, msg, undo = true) => persist(commitPlan(getWeekPlan(), today(), days), msg, undo);
  const commitAreas = (areas, msg, undo = true) => persist(commitPlan(getWeekPlan(), today(), undefined, areas), msg, undo);
  const areas = () => areasOf(getWeekPlan(), today());
  async function putWeeks(list) {
    try { if (state.storageOk) await saveWeeks(list); } catch (err) { state.msg = saveFail(err); return false; }
    state.weeks = list;
    return true;
  }
  const areaNote = () => String(document.getElementById('plan-anote')?.value ?? state.planArea?.note ?? '').slice(0, MAX_NOTE);
  const areaMinutes = () => (inputValue ? inputValue('plan-amin') : String(document.getElementById('plan-amin')?.value ?? ''));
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

    // Learn-area plans (stage 2)
    planAreaOpen: (el) => {
      const name = el.dataset.area;
      const cur = areaDaysOf(areas(), name);
      const days = Object.keys(cur).map(Number);
      const items = days.map((d) => cur[d]);
      const first = items[0];
      const mixed = items.some((it) => (it.minutes ?? null) !== (first.minutes ?? null));
      state.planArea = { area: name, days, minutes: !days.length || mixed ? '' : String(first.minutes ?? ''), note: !days.length ? '' : (items.every((it) => (it.note ?? '') === (first.note ?? '')) ? (first.note ?? '') : ''), mixed, existing: days.length > 0 };
      state.planSheet = 'area'; state.planErr = ''; state.planMenu = false;
    },
    planAreaDay: (el) => {
      const a = state.planArea;
      if (!a) return;
      const d = Number(el.dataset.day);
      a.minutes = areaMinutes(); a.note = areaNote();
      a.days = a.days.includes(d) ? a.days.filter((x) => x !== d) : [...a.days, d];
      state.planErr = '';
    },
    planAreaMin: (el) => { const a = state.planArea; if (a) { a.note = areaNote(); a.minutes = String(el.dataset.min); state.planErr = ''; } },
    planAreaSave: async () => {
      const a = state.planArea;
      if (!a) return;
      a.minutes = areaMinutes(); a.note = areaNote();
      const base = dropAreaIn(areas(), a.area);
      if (!a.days.length) {
        if (!a.existing) { state.planErr = 'Pick at least one day.'; return; }
        if (await commitAreas(base, `Cleared the ${a.area} plan.`)) closeSheet();
        return;
      }
      const r = setAreaDays(base, a.area, a.days, { minutes: a.minutes, note: a.note });
      if (r.error) { state.planErr = r.error; return; }
      if (await commitAreas(r.areas, `Saved the ${a.area} plan.`)) closeSheet();
    },
    planAreaRemove: async () => {
      const a = state.planArea;
      if (!a) return;
      if (await commitAreas(dropAreaIn(areas(), a.area), `Cleared the ${a.area} plan.`)) closeSheet();
    },
    // Called by learnActions.js. Saves quietly: the Learn screen already shows its own message.
    planAreaRenamed: async (from, to) => {
      const cur = areas();
      const next = renameAreaIn(cur, from, to);
      if (next !== cur) await commitAreas(next, '');
    },
    planAreaRemoved: async (name) => {
      const cur = areas();
      const next = dropAreaIn(cur, name);
      if (next !== cur) await commitAreas(next, '');
    },

    // Saved weeks (stage 4). The list saves first, then the screen changes.
    planWeekSaveOpen: () => { state.planName = ''; state.planWeekId = null; state.planSheet = 'saveWeek'; state.planErr = ''; state.planMenu = false; },
    planWeeksOpen: () => { state.planSheet = 'weeks'; state.planErr = ''; state.planMenu = false; },
    planWeekRenameOpen: (el) => {
      const w = state.weeks.find((x) => x.id === el.dataset.id);
      if (!w) return;
      state.planName = w.name; state.planWeekId = w.id; state.planSheet = 'saveWeek'; state.planErr = '';
    },
    planWeekSave: async () => {
      const name = String(document.getElementById('plan-wname')?.value ?? state.planName ?? '');
      state.planName = name;
      const cur = getWeekPlan();
      const r = state.planWeekId
        ? renameWeek(state.weeks, state.planWeekId, name, Date.now())
        : saveWeek(state.weeks, name, { days: planApplies(cur, today()) ? daysOf(cur, today()) : null, areas: areas() }, Date.now());
      if (r.error) { state.planErr = r.error; return; }
      if (!(await putWeeks(r.list))) return;
      const renamed = Boolean(state.planWeekId);
      closeSheet();
      if (renamed) state.planSheet = 'weeks';
      state.msg = renamed ? 'Renamed.' : `Saved ${r.list.find((w) => w.name === name.replace(/\s+/g, ' ').trim())?.name ?? 'the week'}.`;
    },
    planWeekUse: async (el) => {
      const w = state.weeks.find((x) => x.id === el.dataset.id);
      if (!w) return;
      const a = weekToApply(w, (state.areas ?? []).map((x) => x.name));
      const note = a.skipped.length ? ` Skipped ${a.skipped.join(', ')}: not in Learn.` : '';
      const next = commitPlan(getWeekPlan(), today(), a.days, a.areas);
      if (await persist(next, `Started ${w.name}.${note}`)) closeSheet();
    },
    planWeekDelete: async (el) => {
      const prev = state.weeks;
      const w = prev.find((x) => x.id === el.dataset.id);
      if (!w || !(await putWeeks(deleteWeek(prev, w.id)))) return;
      state.msg = `Deleted ${w.name}.`;
      state.undo = { msg: state.msg, action: 'planWeeksUndo', prevWeeks: prev };
    },
    // Hand one saved week over as a file: the share sheet when it takes files, else a download.
    weekShare: async (el) => {
      const w = state.weeks.find((x) => x.id === el.dataset.id);
      if (!w) return;
      const { name, text } = weekFile(w);
      const file = new File([text], name, { type: 'application/json' });
      try {
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file], title: w.name });
          state.msg = `Shared ${w.name}.`;
          return;
        }
      } catch (err) {
        if (err?.name === 'AbortError') { state.msg = ''; return; } // closed the share sheet: nothing went wrong
      }
      try { download(file); state.msg = `Saved ${name} to your downloads.`; } catch { state.msg = 'Could not make the file. Nothing changed.'; }
    },
    weekImport: async () => {
      state.msg = '';
      const file = document.getElementById('weekFile')?.files?.[0];
      if (!file) { state.planErr = 'Choose a file first.'; return; }
      if (file.size > MAX_WEEK_FILE) { state.planErr = 'That file is too big to be a saved week.'; return; }
      let text;
      try { text = await file.text(); } catch { state.planErr = 'Could not read that file. Choose it again.'; return; }
      const r = importWeek(state.weeks, text, Date.now());
      if (r.error) { state.planErr = r.error; return; }
      if (!(await putWeeks(r.list))) return;
      state.planErr = '';
      // Templates stay on the phone they were made on, so a shared week can point at one that is not here.
      const lost = Object.values(r.week.days ?? {}).flat().filter((it) => !sessionById(it.session)).length;
      state.msg = `Added ${r.week.name}.${lost ? ` ${lost} ${lost === 1 ? 'session uses a template' : 'sessions use templates'} not on this phone.` : ''}`;
    },
    planWeeksUndo: async () => {
      const prev = state.undo?.prevWeeks;
      state.undo = null;
      if (prev && await putWeeks(prev)) state.msg = 'Undone.';
    },

    // Brief work tasks on weekdays (localStorage only, like the brief's ticks). The same day again clears it.
    workDay: (el) => {
      const text = state.brief?.fullText;
      const full = text ? parseFullBrief(text, today(), Date.now()) : null;
      try { setWorkDay(localStorage, el.dataset.key, Number(el.dataset.day), full?.ok ? full : null); } catch { /* storage blocked */ }
    },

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
