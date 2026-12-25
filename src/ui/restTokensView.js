// Rest token views (F44). The rules live in logic/restTokens.js.
//   restTokensPanel(state, today)  the card on History > Habits: balance, how one is earned, missed days, tokens used this week
//   restTokensLine(state)          one line for the Manage habits sheet
// Actions: tokenUse | tokenUndo, both data-habit (id) data-date (restTokensActions.js). Styles: expedition-care.css (.care-*).

import { tokenLedger, missedDays, MAX_TOKENS, TOKEN_WINDOW } from '../logic/restTokens.js';
import { habitId } from '../logic/habits.js';
import { addDays, logicalDate } from '../logic/dates.js';
import { esc } from './format.js';

const HOW = 'Finish every habit each day from Monday to Sunday to earn one.';
const dayText = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const count = (n) => `${n} rest token${n === 1 ? '' : 's'}`;

function missedRow(m, canUse) {
  const day = dayText(m.date);
  const effect = m.after > m.before ? `Streak goes from ${m.before} to ${m.after} days` : 'Does not change your current streak';
  return `<li class="care-row"><span class="care-rowtext"><b>${esc(m.habit.name)}</b><small>Missed ${esc(day)}. ${effect}.</small></span>
    ${canUse ? `<button class="btn secondary" data-action="tokenUse" data-habit="${esc(m.habit.id)}" data-date="${esc(m.date)}" aria-label="Use a rest token for ${esc(m.habit.name)} on ${esc(day)}">Use a rest token</button>` : ''}</li>`;
}

export function restTokensPanel(state, today) {
  const habits = state.habits ?? [];
  if (!habits.length) return '';
  const entries = state.entries ?? [];
  const { balance, spends } = tokenLedger(entries, habits, state.stats, today);
  const missed = missedDays(entries, habits, state.stats, today);
  // Days that join up an older run come first; the rest are folded away so this stays a short card.
  const useful = missed.filter((m) => m.after - m.before >= 2);
  const other = missed.filter((m) => !useful.includes(m));
  const rows = (list) => `<ul class="care-list">${list.map((m) => missedRow(m, balance > 0)).join('')}</ul>`;

  const used = spends.filter((s) => s.date >= addDays(today, -TOKEN_WINDOW))
    .map((s) => ({ ...s, h: habits.find((h) => h.id === habitId(s.habit)) }))
    .filter((s) => s.h && entries.some((e) => e.type === 'habit_check' && e.date === s.date && e.data.token && habitId(e.data.habit) === s.h.id));
  const usedRows = used.map((s) => `<li class="care-row"><span class="care-rowtext"><b>${esc(s.habit)}</b><small>Rest day on ${esc(dayText(s.date))}, with a token.</small></span>
    <button class="btn secondary" data-action="tokenUndo" data-habit="${esc(s.h.id)}" data-date="${esc(s.date)}" aria-label="Take back the rest token for ${esc(s.habit)} on ${esc(dayText(s.date))}">Take back</button></li>`).join('');

  const pips = Array.from({ length: MAX_TOKENS }, (_, i) => `<i class="${i < balance ? 'on' : ''}"></i>`).join('');
  const none = missed.length ? '' : '<p class="care-text">No missed days in the last week, so there is nothing to cover.</p>';
  return `<section class="hv-card care-tokens" aria-labelledby="care-rt"><div class="care-tokenhead"><h3 class="hv-sec" id="care-rt">Rest tokens</h3>
      <span class="care-pips" aria-hidden="true">${pips}</span><span class="care-balance">${balance} of ${MAX_TOKENS}</span></div>
    <p class="care-text dim">A token turns a missed day from the last ${TOKEN_WINDOW} days into a rest day, so that habit's streak holds. ${HOW}</p>
    ${useful.length ? rows(useful) : none}
    ${other.length ? `<details class="care-more"><summary>${useful.length ? 'Other missed days' : 'Missed days'} (${other.length})</summary>${rows(other)}</details>` : ''}
    ${usedRows ? `<ul class="care-list">${usedRows}</ul>` : ''}</section>`;
}

export function restTokensLine(state) {
  if (!state.habits?.length) return '';
  const { balance } = tokenLedger(state.entries ?? [], state.habits, state.stats, logicalDate(Date.now(), state.dayStartHour));
  return `<p class="care-text care-line"><b>You have ${count(balance)}.</b> ${HOW} Use them in History, under Habits.</p>`;
}
