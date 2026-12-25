// Actions for the Learn window (areas, sessions). app.js merges these into its action table.

import { addArea, updateArea, removeArea, buildLearnEntry, STARTER_AREAS, AREA_TYPES } from '../logic/areas.js';
import { deleteEntry } from '../logic/entries.js';
import { pastDay } from '../logic/notLogged.js';

const dayName = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });

// F66 stage 2 adds planLog (one tap logs a planned item's target), planFill (opens the form for a planned item) and planLogUndo.
// F66 Log it: state.learn.date (YYYY-MM-DD, or null for today) is the day logSession logs for; learnDateClear goes back to today.
// `planAreas` = { renamed(from, to), removed(name) } keeps the weekly plan's items in step with an area's name.
export function createLearnActions({ state, saveEntries, saveFail, inputValue, today, persistAreas, planAreas = {} }) {
  const learn = () => {
    if (!state.learn) state.learn = { area: '', type: 'practice', more: false, recent: false, edit: null, draft: null };
    return state.learn;
  };
  const areas = () => (Array.isArray(state.areas) ? state.areas : (state.areas = []));
  const persist = () => { if (typeof persistAreas === 'function') persistAreas(); };

  // The view re-renders after every action, which would clear the form. Copy what is typed into the draft first.
  // A field that is not on screen (More details closed) reads '' and keeps its earlier draft value.
  const keepTyped = () => {
    const l = learn();
    const d = l.draft || {};
    const get = (id, k) => { const v = inputValue(id); return v !== '' ? v : (d[k] ?? ''); };
    l.draft = { minutes: get('learn-min', 'minutes'), metric: get('learn-metric', 'metric'), focus: get('learn-focus', 'focus'), notes: get('learn-notes', 'notes') };
  };

  // Whatever is typed goes into the draft as it is typed, so no redraw (a timer button, another tab) can lose it.
  const FIELDS = { 'learn-min': 'minutes', 'learn-metric': 'metric', 'learn-focus': 'focus', 'learn-notes': 'notes' };
  globalThis.document?.addEventListener?.('input', (ev) => {
    const k = FIELDS[ev.target?.id];
    if (k) { const l = learn(); l.draft = { ...l.draft, [k]: ev.target.value }; }
  });

  return {
    // Area chips carry data-area; the drop-down (more than 6 areas) carries value.
    pickArea: (el) => { keepTyped(); const l = learn(); l.area = (el.dataset && el.dataset.area) || el.value; l.draft.metric = ''; }, // the metric belongs to one area
    learnFocus: (el) => { keepTyped(); learn().draft.focus = el.dataset.focus || ''; },
    pickType: (el) => { keepTyped(); if (AREA_TYPES.includes(el.dataset.type)) learn().type = el.dataset.type; },
    learnMin: (el) => { keepTyped(); learn().draft.minutes = el.dataset.min; },

    logSession: async () => {
      const l = learn();
      const list = areas();
      const area = list.find((a) => a.name === l.area) || list[0];
      if (!area) { state.msg = 'Add an area first.'; return; }
      const raw = { minutes: inputValue('learn-min'), metric: inputValue('learn-metric'), focus: inputValue('learn-focus'), notes: inputValue('learn-notes') };
      const day = l.date || today();
      if (day !== today() && !pastDay(day, today())) {
        Object.assign(l, { date: null, draft: raw });
        state.msg = 'That day has not happened yet. The form is back on today.';
        return;
      }
      const r = buildLearnEntry(area, { type: l.type, ...raw }, day, Date.now());
      if (r.error) { l.draft = raw; state.msg = r.error; return; } // keep what was typed
      try { await saveEntries([r.entry]); } catch (err) { l.draft = raw; state.msg = saveFail(err); return; }
      state.entries.push(r.entry); // save first, mutate after
      l.draft = null;
      l.date = null;
      state.msg = day !== today() ? r.message.replace(/\.$/, ` for ${dayName(day)}.`) : r.message;
    },
    learnDateClear: () => { keepTyped(); learn().date = null; },

    toggleLearn: (el) => {
      const s = el.dataset.section;
      if (s === 'more' || s === 'recent') { keepTyped(); const l = learn(); l[s] = !l[s]; }
    },

    // A planned item with a target: log it in one tap (Undo in the toast). Types default to practice.
    planLog: async (el) => {
      const area = areas().find((a) => a.name === el.dataset.area);
      if (!area) { state.msg = 'That area is not in Learn any more.'; return; }
      const r = buildLearnEntry(area, { type: 'practice', minutes: el.dataset.min }, today(), Date.now());
      if (r.error) { state.msg = r.error; return; }
      try { await saveEntries([r.entry]); } catch (err) { state.msg = saveFail(err); return; }
      state.entries.push(r.entry); // save first, mutate after
      state.msg = r.message;
      state.undo = { msg: r.message, action: 'planLogUndo', id: r.entry.id };
    },
    planLogUndo: async () => {
      const id = state.undo?.id;
      state.undo = null;
      const e = state.entries.find((x) => x.id === id && !x.deletedAt);
      if (!e) return;
      const gone = deleteEntry(e, Date.now());
      try { await saveEntries([gone]); } catch (err) { state.msg = saveFail(err); return; }
      state.entries[state.entries.indexOf(e)] = gone;
      state.msg = 'Undone.';
    },
    // A planned item: pick its area and put the target in the form, for the person to adjust and save.
    planFill: (el) => {
      keepTyped();
      const l = learn();
      l.area = el.dataset.area;
      l.type = 'practice';
      l.draft = { ...l.draft, minutes: el.dataset.min || '', metric: '' };
    },

    openAreaEdit: (el) => { learn().edit = { name: el.dataset.area || '' }; },
    closeAreaEdit: () => { learn().edit = null; },

    saveArea: async () => {
      const l = learn();
      if (!l.edit) return;
      const g = inputValue('area-goal');
      const fields = { name: inputValue('area-name'), metricLabel: inputValue('area-metric'), weeklyGoal: g === '' || g == null ? null : Number(g) };
      // Renaming does NOT rewrite old entries: history keeps the old area name.
      const was = l.edit.name;
      const r = was === '' ? addArea(areas(), fields) : updateArea(areas(), was, fields);
      if (r.error) { state.msg = r.error; return; } // stay open
      state.areas = r.list;
      persist();
      l.edit = null;
      state.msg = 'Area saved.';
      if (was !== '' && was !== fields.name) await planAreas.renamed?.(was, fields.name); // last, so the plan follows the new name before the screen redraws
    },

    deleteArea: async (el) => {
      const l = learn();
      const name = el.dataset.area || (l.edit && l.edit.name) || '';
      if (!name) return;
      state.areas = removeArea(areas(), name); // entries are never deleted
      persist();
      if (l.area === name) l.area = state.areas[0] ? state.areas[0].name : '';
      l.edit = null;
      state.msg = 'Area removed.';
      await planAreas.removed?.(name); // last, so the plan drops its items before the screen redraws
    },

    addStarterArea: (el) => {
      const name = el.dataset.area || '';
      const starter = (STARTER_AREAS || []).find((a) => a.name === name) || { name, metricLabel: '', weeklyGoal: null };
      const r = addArea(areas(), starter);
      if (r.error) { state.msg = r.error; return; }
      state.areas = r.list;
      persist();
      state.msg = `Added ${starter.name}.`;
    },
  };
}
