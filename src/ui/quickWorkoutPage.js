// Quick workout live page (F75): one page for a quick workout. A running clock, an add-by-name bar,
// one card per exercise with its sets and an inline Log set row, and a sticky Finish workout button.
// After Finish the page shows the summary instead.
//   html:    quickPage(state)
//   actions: qwAdd (reads #qw-name), logSet (data-i, data-kind; inputs w-i, r-i, s-i, sd-i, ld-i as on the Exercise page),
//            editExtraOpen (data-name), qwFinish, qwReopen, qwToday, wSaveQuick, wMenuToggle, restOpen,
//            F77: syncNow, qwDeleteAsk, qwDeleteCancel, qwDelete
//            F78: qwSetMenu (data-id, data-n), qwSetMenuClose, qwEditSet (data-id, data-n, data-i), qwDeleteSet (data-id, data-n),
//            qwSaveSet (data-id, data-n, data-i; same inputs as logSet), qwEditCancel. Reads state.qwSetMenu / state.qwEditSet (entry id | null).
//   clock:   [data-qw-clock] with data-start (ms); quickWorkoutActions.js ticks it once a second without a re-render.

import { logicalDate } from '../logic/dates.js';
import { lastWorking, setsFor, setText } from '../logic/workout.js';
import { loadRun, runElapsed, clockText, durationText, quickSummary, quickSynced, quickSets } from '../logic/quickRun.js';
import { isConnected } from '../dropbox/dropbox.js';
import { prsOn } from '../logic/progress.js';
import { prefillFor } from '../logic/deload.js';
import { isChecked } from '../logic/habits.js';
import { workoutContext } from './workoutNavActions.js';
import { libraryDatalist } from './libraryActions.js';
import { restChip } from './restView.js';
import { esc } from './format.js';

const store = () => { try { return localStorage; } catch { return null; } };
const PEN = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>';
const PLUS = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
const DOTS = '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>';

const timeOfDay = (ms) => {
  const d = new Date(ms);
  const h = d.getHours();
  return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const fmtLb = (n) => `${Math.round(n).toLocaleString('en-US')}<small> lb</small>`;
const val = (v) => (v == null ? '' : String(v));

/** Prefill: what you typed, else the last set today, else your last working set ever. */
function prefill(state, i, ex, today, day) {
  const draft = state.wDraft?.[i] ?? {};
  const pre = prefillFor(state.entries, state.stats, ex.name, state.deload, day); // lower during a lighter week (F45)
  const last = today.length ? today[today.length - 1].data : pre.base && { ...pre.base, weight: pre.weight };
  return {
    w: draft.w ?? val(last?.weight),
    r: draft.r ?? val(last?.reps),
    s: draft.s ?? val(last?.seconds),
    sd: draft.sd ?? (last?.side === 'L' ? 'R' : 'L'),
    ld: draft.ld ?? (last?.load ?? 'resistance'),
  };
}

/** F78: editing a logged set fills the row from that set, not from the draft. */
function fromEntry(d) {
  return { w: val(d.weight), r: val(d.reps), s: val(d.seconds), sd: d.side === 'R' ? 'R' : 'L', ld: d.load ?? 'resistance' };
}

/** F78: one logged set as a button that opens its Edit / Delete menu. n is its 1-based place in today's sets. */
export function setChip(e, n, { open = false, editing = false } = {}) {
  const text = setText(e.data);
  const cls = `qw-set${e.data.kind === 'warmup' ? ' is-warm' : ''}${open ? ' is-open' : ''}${editing ? ' is-editing' : ''}`;
  return `<li><button type="button" class="${cls}" data-action="qwSetMenu" data-id="${esc(e.id)}" data-n="${n}" aria-haspopup="menu" aria-expanded="${open}" aria-label="Set ${n}, ${esc(text)}. Options">${esc(text)}</button></li>`;
}

/** F78: the menu under a card's sets for the set you tapped. i is the exercise index (for the edit row). */
export function setMenu(e, n, i) {
  const id = esc(e.id);
  return `<div class="qw-setmenu" role="menu" aria-label="Set ${n} options">
    <button type="button" class="qw-setmenu-btn" role="menuitem" data-action="qwEditSet" data-id="${id}" data-n="${n}" data-i="${i}">Edit set ${n}</button>
    <button type="button" class="qw-setmenu-btn is-danger" role="menuitem" data-action="qwDeleteSet" data-id="${id}" data-n="${n}">Delete set ${n}</button>
    <button type="button" class="qw-setmenu-btn is-quiet" role="menuitem" data-action="qwSetMenuClose">Cancel</button>
  </div>`;
}

function field(id, label, value, attrs) {
  return `<label class="qw-field" for="${id}"><span class="qw-field-l">${label}</span>
    <input id="${id}" class="qw-in" ${attrs} value="${esc(value)}" autocomplete="off" data-qw-set></label>`;
}

function exCard(state, x, day) {
  const { ex, i } = x;
  const today = setsFor(state.entries, day, ex.name);
  const menuN = today.findIndex((e) => e.id === state.qwSetMenu) + 1;
  const editN = today.findIndex((e) => e.id === state.qwEditSet) + 1;
  const editing = editN ? today[editN - 1] : null;
  const v = editing ? fromEntry(editing.data) : prefill(state, i, ex, today, day);
  const cali = ex.equipment === 'calisthenics';
  const inputs = [];
  if (ex.mode !== 'bodyweight' || cali) inputs.push(field(`w-${i}`, cali ? 'Added lb' : 'Weight lb', v.w, 'type="number" inputmode="decimal" min="0" max="1000" step="2.5"'));
  if (ex.mode === 'timed') inputs.push(field(`s-${i}`, 'Seconds', v.s, 'type="number" inputmode="numeric" min="1" max="3600"'));
  else inputs.push(field(`r-${i}`, 'Reps', v.r, 'type="number" inputmode="numeric" min="1" max="100"'));
  const side = ex.perSide ? `<label class="qw-field qw-field-sm" for="sd-${i}"><span class="qw-field-l">Side</span>
      <select id="sd-${i}" class="qw-in"${editing ? ' disabled' : ''}>${['L', 'R'].map((s) => `<option ${v.sd === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>` : '';
  const load = cali ? `<input type="hidden" id="ld-${i}" value="${esc(v.ld)}">` : '';
  const sets = today.length
    ? `<ol class="qw-sets" aria-label="${esc(ex.name)} sets">${today.map((e, k) => setChip(e, k + 1, { open: k + 1 === menuN, editing: k + 1 === editN })).join('')}</ol>${menuN ? setMenu(today[menuN - 1], menuN, i) : ''}`
    : `<p class="qw-hint">${lastWorking(state.entries, state.stats, ex.name) ? (prefillFor(state.entries, state.stats, ex.name, state.deload, day).mode === 'light' ? 'Filled in for your lighter week.' : 'Filled in from last time.') : 'No sets yet.'}</p>`;
  const edit = x.kind === 'extra'
    ? `<button class="qw-iconbtn" data-action="editExtraOpen" data-name="${esc(ex.name)}" aria-label="Edit ${esc(ex.name)}">${PEN}</button>` : '';
  return `<article class="qw-ex" aria-label="${esc(ex.name)}">
    <header class="qw-ex-head"><h2 class="qw-ex-name">${esc(ex.name)}</h2>${today.length ? `<span class="qw-ex-count">${plural(today.length, 'set')}</span>` : ''}${edit}</header>
    ${sets}
    ${editing ? `<div class="qw-editbar"><span class="qw-editbar-t">Editing set ${editN}</span><button class="linkbtn qw-editcancel" data-action="qwEditCancel">Cancel</button></div>` : ''}
    <div class="qw-log${editing ? ' is-editing' : ''}">${inputs.join('')}${side}${load}
      ${editing
    ? `<button class="qw-logbtn" data-action="qwSaveSet" data-id="${esc(editing.id)}" data-n="${editN}" data-i="${i}">Save set ${editN}</button>`
    : `<button class="qw-logbtn" data-action="logSet" data-kind="working" data-i="${i}">Log set</button>`}</div>
  </article>`;
}

function runCard(run, now, exCount, setCount) {
  const counts = setCount ? `${plural(exCount, 'exercise')}, ${plural(setCount, 'set')}` : 'Log sets as you go';
  return `<section class="qw-run" aria-label="Quick workout clock">
    <div class="qw-run-top"><span class="qw-run-name">Quick workout</span><span class="qw-live"><i aria-hidden="true"></i>Running</span></div>
    <p class="qw-clock" role="timer" aria-live="off" data-qw-clock data-start="${run.startAt}">${clockText(runElapsed(run, now))}</p>
    <p class="qw-run-sub">Started ${timeOfDay(run.startAt)}. ${counts}.</p>
  </section>`;
}

function addBar(state) {
  return `<div class="qw-add">
    <label class="qw-add-l" for="qw-name">Add an exercise</label>
    <div class="qw-add-row"><input id="qw-name" class="qw-add-in" maxlength="60" placeholder="Bench press" autocomplete="off" list="lib-names" enterkeyhint="done">${libraryDatalist(state)}
      <button class="qw-add-btn" data-action="qwAdd" aria-label="Add exercise">${PLUS}<span>Add</span></button></div>
  </div>`;
}

// F77: Sync now uploads today to Dropbox (the existing syncNow); once every set is in, the row says so instead.
function syncRow(state, s, day) {
  if (!s.setCount) return '';
  if (quickSynced(state.entries, day)) return '<p class="qw-synced">Synced to Dropbox.</p>';
  const connected = (() => { try { return isConnected(); } catch { return false; } })();
  return `<button class="btn qw-sync" data-action="syncNow">${connected ? 'Sync now' : 'Connect Dropbox to sync'}</button>`;
}

function deleteConfirm(state, s, day) {
  const synced = quickSets(state.entries, day).some((e) => e.exportedAt != null);
  return `<div class="qw-confirm" role="alertdialog" aria-labelledby="qw-confirm-t" aria-describedby="qw-confirm-d">
    <p class="qw-confirm-t" id="qw-confirm-t">Delete this workout?</p>
    <p class="qw-confirm-d" id="qw-confirm-d">${s.setCount ? `${s.setCount} ${s.setCount === 1 ? 'set' : 'sets'} from ${s.exercises.length} ${s.exercises.length === 1 ? 'exercise' : 'exercises'} will be removed from this phone, and the Workout habit unticked.` : 'The clock and today\'s exercises will be cleared.'}${synced ? ' The copy already in Dropbox stays.' : ''} This can\'t be undone.</p>
    <div class="qw-confirm-btns"><button class="btn secondary" data-action="qwDeleteCancel">Cancel</button><button class="btn qw-danger" data-action="qwDelete">Delete workout</button></div>
  </div>`;
}

function summary(state, run, day) {
  const s = quickSummary(state.entries, day);
  const prs = prsOn(state.entries, state.stats, day).filter((p) => s.exercises.some((e) => e.name === p.exercise));
  const habit = (state.habits ?? []).find((h) => h.id === 'workout');
  const ticked = habit && isChecked(state.entries, habit, day);
  const stat = (k, v) => `<div class="qw-stat"><dt>${k}</dt><dd>${v}</dd></div>`;
  const list = s.exercises.length
    ? `<ul class="qw-done-list">${s.exercises.map((e) => `<li><b>${esc(e.name)}</b><span>${esc(e.sets.join(', '))}</span></li>`).join('')}</ul>`
    : '<p class="qw-hint">No sets were logged.</p>';
  const prLine = prs.length ? `<p class="qw-pr">New best: ${prs.map((p) => esc(p.exercise)).join(', ')}</p>` : '';
  const habitLine = habit ? `<p class="qw-habit">${ticked ? 'Workout habit ticked for today.' : 'Workout habit not ticked.'}</p>` : '';
  return `<section class="qw-done" aria-label="Workout summary">
    <p class="qw-done-k">Workout done</p>
    <p class="qw-done-time">${durationText(runElapsed(run, Date.now()))}</p>
    <dl class="qw-stats">${stat('Exercises', s.exercises.length)}${stat('Sets', s.workingCount)}${stat('Volume', s.volume ? fmtLb(s.volume) : '—')}</dl>
    ${prLine}${list}${habitLine}
    ${syncRow(state, s, day)}
    <div class="qw-done-btns">
      <button class="btn${s.setCount && !quickSynced(state.entries, day) ? ' secondary' : ''}" data-action="qwToday">Back to Today</button>
      ${s.exercises.length ? '<button class="btn secondary" data-action="wSaveQuick">Save as template</button>' : ''}
      <div class="qw-done-links"><button class="linkbtn" data-action="qwReopen">Keep logging</button>
        <button class="linkbtn qw-del" data-action="qwDeleteAsk">Delete workout</button></div>
    </div>
    ${state.qwConfirmDelete ? deleteConfirm(state, s, day) : ''}
  </section>`;
}

/** The whole Workout page while today's session is a quick workout. */
export function quickPage(state, now = Date.now()) {
  const day = logicalDate(now, state.dayStartHour);
  const run = state.qwRun ?? (store() ? loadRun(store(), day) : null) ?? { day, startAt: now, finishedAt: null };
  // Only what you add: the calisthenics block stays on its own card in the regular Workout page. Indexes (x.i) are kept for logSet.
  const list = workoutContext(state, day).list.filter((x) => x.kind !== 'cali');
  const head = `<header class="w2-head"><div><span class="w2-over">Life log</span><h1>Workout</h1></div>
    <div class="w2-headact">${restChip(state)}
    <button class="w2-icon" data-action="wMenuToggle" data-menu="today" aria-label="Workout menu" aria-haspopup="menu">${DOTS}</button></div></header>`;
  if (run.finishedAt) return `<div class="w2-page qw-page" data-art="plate">${head}${summary(state, run, day)}</div>`;

  const logged = list.filter((x) => setsFor(state.entries, day, x.ex.name).length).length;
  const setCount = list.reduce((n, x) => n + setsFor(state.entries, day, x.ex.name).length, 0);
  // Newest exercise first, so the one you just added sits right under the add bar.
  const cards = [...list].reverse().map((x) => exCard(state, x, day)).join('');
  const empty = '<div class="qw-empty"><p><b>Type your first exercise above.</b></p><p>Each set saves as you log it. Add more exercises whenever you move on.</p></div>';
  return `<div class="w2-page qw-page" data-art="plate">${head}
    ${runCard(run, now, logged, setCount)}
    ${addBar(state)}
    <div class="qw-list">${cards || empty}</div>
    <div class="qw-finishbar"><button class="qw-finish" data-action="qwFinish">Finish workout</button></div>
  </div>`;
}
