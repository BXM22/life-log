// F66 stage 4 views: the Saved weeks sheets and the read-only Work to-dos block on the Weekly plan page.
//   saveWeekSheet(state)   name a copy of the current plan (also used to rename)
//   weeksSheet(state)      the list of saved weeks: Use, Rename, Delete
//   workTodos(state, day)  the morning brief's Next up tasks, view only ('' with no brief)
// Actions: planWeekSaveOpen | planWeekSave | planWeeksOpen | planWeekUse | planWeekRenameOpen | planWeekDelete (planActions.js).

import { esc } from './format.js';
import { frame, sheetHead } from './planAreaView.js';
import { weekSummary, MAX_WEEK_NAME } from '../logic/savedWeeks.js';
import { parseFullBrief } from '../logic/brief.js';

export function saveWeekSheet(state) {
  const renaming = Boolean(state.planWeekId);
  const title = renaming ? 'Rename saved week' : 'Save this week';
  const err = state.planErr ? `<p class="wp-err" role="alert">${esc(state.planErr)}</p>` : '';
  return frame(title, `${sheetHead(title)}
    <p class="w2-sub">${renaming ? 'Pick a new name.' : 'Keeps a copy of your Workout plan and Learn-area plans, so you can start from it again.'}</p>
    <label class="lbl" for="plan-wname">Name</label>
    <input id="plan-wname" class="field" maxlength="${MAX_WEEK_NAME}" placeholder="Busy week" autocomplete="off" value="${esc(state.planName ?? '')}">${err}
    <div class="pair"><button class="btn secondary" data-action="planSheetClose">Cancel</button>
      <button class="btn" data-action="planWeekSave">${renaming ? 'Rename' : 'Save week'}</button></div>`);
}

export function weeksSheet(state) {
  const list = Array.isArray(state.weeks) ? state.weeks : [];
  const rows = list.map((w) => `<div class="wp-start"><b>${esc(w.name)}</b><small>${esc(weekSummary(w))}</small>
      <button class="btn" data-action="planWeekUse" data-id="${esc(w.id)}">Use this week</button>
      <div class="pair"><button class="btn secondary" data-action="planWeekRenameOpen" data-id="${esc(w.id)}">Rename</button>
        <button class="btn secondary" data-action="planWeekDelete" data-id="${esc(w.id)}" aria-label="Delete ${esc(w.name)}">Delete</button></div></div>`).join('');
  const body = list.length ? rows : '<p class="w2-sub">Nothing saved yet. Open More and choose Save this week to keep one.</p>';
  return frame('Saved weeks', `${sheetHead('Saved weeks')}<p class="w2-sub">Using one starts it today. Earlier days stay as they were.</p>${body}`);
}

/** Next up tasks from the cached morning brief, for planning beside the week. Read only: ticking stays on Today. */
export function workTodos(state, day) {
  const head = '<h3 class="wp-h">Work to-dos</h3>';
  const text = state.brief?.fullText;
  const b = text ? parseFullBrief(text, day, Date.now()) : { ok: false };
  if (!b.ok) return `${head}<p class="wp-sub2">Your work to-dos come from the morning brief in Dropbox. Connect Dropbox and tap Sync now on Today to see them here.</p>`;
  const groups = [['Kumio', b.kumio?.nextUp], ['VRS', b.vrs?.nextUp]].filter(([, l]) => l?.length);
  if (!groups.length) return `${head}<p class="wp-sub2">Nothing in Next up in today's brief.</p>`;
  const body = groups.map(([name, items]) => `<div class="wp-work"><b>${name}</b><ul>${items.map((n) => `<li>${esc(n.short || n.task)}${n.blocked ? ' <span class="wp-blocked">Blocked</span>' : ''}</li>`).join('')}</ul></div>`).join('');
  return `${head}<p class="wp-sub2">From your morning brief${b.stale ? ' (older brief)' : ''}. Tick them off on Today.</p>${body}`;
}
