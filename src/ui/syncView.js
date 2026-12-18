// Sync tab building blocks (v2): Copies card (F47 meters), weekly review page (F37), page header, sheet and modal (F43).
//   html: copiesCard(state), reviewPage(state), pageHead(action, label, title), sheet(title, body, closeAction), modal(title, body)
//   Styles: src/styles/w3-sync.css (.sv-*). The modal keeps its old markup because Settings renders dropboxModal() with it.
import { nudgeMeters, nudgeDue, loadLastBackup } from '../logic/backupNudge.js';
import { buildReview, reviewMarkdown, isReviewDay } from '../logic/weeklyReview.js';
import { logicalDate } from '../logic/dates.js';
import { esc, backButton } from './format.js';

const svg = (d, size = 22) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICON = {
  chev: svg('<path d="M9 5l7 7-7 7"/>', 20),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 18),
  lock: svg('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>', 18),
  file: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>'),
  cloud: svg('<path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 9.5a4.25 4.25 0 0 1-.5 8.5z"/><path d="M12 15v-4.5M9.75 12.5L12 10.25l2.25 2.25"/>'),
  share: svg('<path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>'),
  calendar: svg('<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M8 3v4M16 3v4M4 10h16"/>'),
  archive: svg('<rect x="3.5" y="4" width="17" height="5" rx="1.5"/><path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4"/>'),
  alert: svg('<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.5v.01"/>'),
  send: svg('<path d="M4 12l16-8-6 16-2.5-6.5z"/>'),
};

const lastBackup = () => { try { return loadLastBackup(localStorage); } catch { return null; } };
const meters = (state) => nudgeMeters({ lastExportAt: state.lastExportAt, lastBackupAt: lastBackup() }, Date.now());
export const backupDue = (state) => nudgeDue(meters(state));
const isLate = (m) => m.level === 'due' || m.level === 'never';
/** The "3 days ago" half of a meter's text. */
export const meterWhen = (m) => m.text.slice(m.text.indexOf(': ') + 2);
export const backupMeter = (state) => meters(state)[1];

/** Copies card: two meters, red with an Overdue tag when a copy is due or was never made. */
export function copiesCard(state) {
  const rows = meters(state);
  const names = ['Dropbox export', 'Backup file'];
  const late = rows.filter(isLate).length;
  return `<h3 class="sv-head">Copies${late ? `<span class="sv-pill late">${late} overdue</span>` : '<span class="sv-pill">Up to date</span>'}</h3>
    <section class="sv-card sv-copies">${rows.map((m, i) => `<div class="sv-meter">
      <div class="sv-meter-top"><b>${names[i]}</b><span>${esc(meterWhen(m))}</span>${isLate(m) ? '<em class="sv-tag">Overdue</em>' : ''}</div>
      <div class="sv-bar" role="img" aria-label="${esc(`${names[i]}: ${meterWhen(m)}${isLate(m) ? ', overdue' : ''}`)}"><i class="${m.level}" style="width:${Math.max(4, m.pct)}%"></i></div>
    </div>`).join('')}</section>`;
}

/** Sub-page header: 44px back button and a 22px title. */
export const pageHead = (action, label, title, headline = '') => `<div class="backrow">${backButton(action, label)}</div>
  ${headline ? `<p class="hv-hl">${esc(headline)}</p>` : ''}<h2 class="subtitle">${esc(title)}</h2>`;

/** Bottom sheet over a scrim. Tapping the scrim runs closeAction. */
export const sheet = (title, body, closeAction) => `<div class="sv-sheet" role="dialog" aria-modal="true" aria-labelledby="sv-sheet-title">
  <button class="sv-scrim" data-action="${closeAction}" aria-label="Close" tabindex="-1"></button>
  <div class="sv-sheet-card"><span class="sv-grab" aria-hidden="true"></span><h2 id="sv-sheet-title">${esc(title)}</h2>${body}</div></div>`;

export const currentReview = (state) => buildReview(state.entries, state.habits, logicalDate(Date.now(), state.dayStartHour));

const NUM = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'];
const longDate = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
const dashes = (n) => `<span class="sv-dashes" aria-hidden="true">${Array.from({ length: 7 }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
const plain = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Weekly review page: a headline from the days logged, the week at a glance, the Markdown that gets sent, and Send to vault. */
export function reviewPage(state) {
  const r = currentReview(state);
  const sunday = isReviewDay(logicalDate(Date.now(), state.dayStartHour));
  const busy = state.msg === 'Sending review to Dropbox...';
  const logged = new Set(state.entries.filter((e) => !e.deletedAt && e.date >= r.start && e.date <= r.end).map((e) => e.date)).size;
  const headline = !logged ? 'Nothing logged this week' : logged >= 7 ? 'Every day logged this week' : `${NUM[logged]} ${logged === 1 ? 'day' : 'days'} logged this week`;
  const w = r.weight;
  const habitRows = r.habits.length ? r.habits.map((h) => `<div class="sv-hrow"><span>${esc(h.name)}</span>${dashes(h.done)}<em>${h.done} of 7</em></div>`).join('')
    : '<p class="sv-note">No habits yet.</p>';
  const row = (art, title, meta, val) => `<div class="sv-row static"><span class="sv-thumb" style="background-image:url(art/${art}.jpg)" aria-hidden="true"></span>
    <span class="sv-row-txt"><b>${title}</b><span>${meta}</span></span><em class="sv-val">${val}</em></div>`;
  return `${pageHead('svBack', 'Back to sync', 'Weekly review', headline)}
    <p class="sv-lede">${esc(longDate(r.start))} to ${esc(longDate(r.end))}. ${sunday ? 'It is Sunday, review day.' : 'Send it on Sunday, or any time.'}</p>
    <section class="sv-card sv-habits-board" aria-label="Habits this week"><h3 class="sv-card-title">Habits</h3>${habitRows}</section>
    <div class="sv-card sv-rows">
      ${row('peak', 'Weight', w.count ? `${w.first} lb to ${w.last} lb, ${plain(w.count, 'weigh-in')}` : 'No weigh-ins this week', w.count ? `${w.last} lb` : '')}
      ${row('plate', 'Workout', r.workout.sets ? `${plain(r.workout.sets, 'working set')} over ${plain(r.workout.days, 'day')}` : 'No sets logged', String(r.workout.sets))}
      ${row('strings', 'Guitar', `${r.guitar.minutes} min over ${plain(r.guitar.days, 'day')}`, plain(r.guitar.sessions, 'session'))}
    </div>
    <details class="sv-file"><summary>See the file that gets sent</summary><pre class="sv-pre">${esc(reviewMarkdown(r))}</pre></details>
    <button class="btn sv-iconbtn" data-action="sendReview" ${busy ? 'disabled aria-busy="true"' : ''}>${ICON.send}<span>${busy ? 'Sending…' : 'Send to vault'}</span></button>`;
}

/** An overlay in its own window. CLOSE runs closeModal. Markup unchanged: Settings uses it through dropboxModal(). */
export const modal = (title, body) => `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}">
  <div class="modal-card"><h2>${esc(title)}</h2>${body}<button class="btn secondary" data-action="closeModal">CLOSE</button></div></div>`;
