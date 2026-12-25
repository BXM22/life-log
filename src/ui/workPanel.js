// Today's work panel from the full morning brief (brief.json). Read only and view only:
// check-offs and open sections live in localStorage and memory, never in entries or exports.
//   html: workPanelHtml(state, { today, now, connected })
// Falls back to the today.json card (briefCardHtml) when there is no readable full brief.

import { logicalDate } from '../logic/dates.js';
import { parseFullBrief, daysUntilText, checkInText, checkKey, loadChecks } from '../logic/brief.js';
import { isConnected } from '../dropbox/dropbox.js';
import { briefCardHtml } from './briefCard.js';
import { esc } from './format.js';
import { chevronRight } from './icons.js';

export const WHATS_NEW_SHOWN = 3;
const STATES = new Set(['good', 'warn', 'bad']);
const stateCls = (s) => (STATES.has(s) ? ` tw-${s}` : '');
const chip = (text) => (text ? `<span class="tw-chip">${esc(text)}</span>` : '');
const sec = (title, body) => (body ? `<div class="tw-sec"><h4 class="tw-sub">${esc(title)}</h4>${body}</div>` : '');
const list = (items) => (items.length ? `<ul class="tw-list">${items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '');

import { loadWorkDays, plannedWorkFor } from '../logic/workDays.js';
import { weekdayOf } from '../logic/weekPlan.js';

/** Tasks the user put on today's weekday on the Weekly plan page. Same tick keys as the cards, so ticking one ticks both. */
function plannedBlock(full, today, checks) {
  let map = {};
  try { map = loadWorkDays(localStorage); } catch { /* storage blocked */ }
  const items = plannedWorkFor(full, map, weekdayOf(today));
  if (!items.length) return '';
  const rows = items.map((x) => {
    const key = checkKey(full.forDate, x.card, x.index);
    const on = checks[key] === true;
    return `<button type="button" class="tw-check" role="checkbox" aria-checked="${on}" data-action="briefCheck" data-key="${esc(key)}">
      <span class="tw-box" aria-hidden="true"></span><span class="tw-ctext"><span class="tw-short">${esc(x.item.short || x.item.task)}</span><span class="tw-why">${x.card === 'vrs' ? 'VRS' : 'Kumio'}</span></span></button>`;
  }).join('');
  return `<section class="tw-card" aria-label="Planned for today"><p class="tw-kicker">Planned for today</p><div class="tw-checks">${rows}</div></section>`;
}

const readChecks = () => {
  try { return loadChecks(localStorage); } catch { return {}; }
};

function checkRows(items, forDate, card, checks) {
  if (!items.length) return '';
  return `<div class="tw-checks">${items.map((n, i) => {
    const key = checkKey(forDate, card, i);
    const on = checks[key] === true;
    return `<button type="button" class="tw-check" role="checkbox" aria-checked="${on}" data-action="briefCheck" data-key="${esc(key)}">
      <span class="tw-box" aria-hidden="true"></span><span class="tw-ctext"><span class="tw-short">${esc(n.short || n.task)}</span>${
  n.blocked ? ' <span class="tw-tag tw-warn">blocked</span>' : ''}${n.reason ? `<span class="tw-why">${esc(n.reason)}</span>` : ''}</span></button>`;
  }).join('')}</div>`;
}

function whatsNewHtml(items, secName, more) {
  if (!items.length) return '';
  const open = more?.[secName] === true;
  const shown = open ? items : items.slice(0, WHATS_NEW_SHOWN);
  const hidden = items.length - WHATS_NEW_SHOWN;
  const rows = shown.map((w) => {
    const meta = [w.date, w.source, w.sender].filter(Boolean).join(' · ');
    return `<li>${meta ? `<span class="tw-dim">${esc(meta)}:</span> ` : ''}${esc(w.gist)}</li>`;
  }).join('');
  const toggle = hidden > 0
    ? `<button type="button" class="tw-more" data-action="briefMore" data-sec="${esc(secName)}" aria-expanded="${open}">${open ? 'Show less' : `Show ${hidden} more`}</button>`
    : '';
  return `<ul class="tw-list">${rows}</ul>${toggle}`;
}

function delivHtml(items) {
  if (!items.length) return '';
  return `<dl class="tw-deliv">${items.map((d) =>
    `<dt class="${stateCls(d.state).trim()}">${esc(d.tag)}</dt><dd>${esc(d.status)}</dd>`).join('')}</dl>`;
}

function kumioCard(k, forDate, checks, more) {
  const title = k.project.split(':')[0].trim() || 'Contract';
  const ms = k.milestone;
  const nowLine = [k.week, ms && ms.target ? `${ms.id || 'Milestone'} due ${ms.target}` : ''].filter(Boolean).join(' · ');
  return `<section class="tw-card" data-art="keys" aria-label="Kumio">
    <p class="tw-kicker">Kumio</p>
    <h3 class="tw-title">${esc(title)}</h3>
    ${nowLine ? `<p class="tw-row tw-ms${stateCls(ms?.state)}">${esc(nowLine)}</p>` : ''}
    ${k.standupDue ? `<p class="tw-row">${chip('Standup due today')}</p>` : ''}
    ${k.kickoff ? `<p class="tw-row"><span class="tw-dim">Kickoff:</span> ${esc(k.kickoff)}</p>` : ''}
    ${sec('Next up', checkRows(k.nextUp, forDate, 'kumio', checks))}
    ${sec("What's new", whatsNewHtml(k.whatsNew, 'kumio', more))}
    ${sec('Waiting on Kumio', list(k.waitingOn))}
    ${sec('Open items', list(k.openItems))}
  </section>`;
}

function vrsCard(v, forDate, checks, today, now, more) {
  const chips = chip(daysUntilText(v.m1DemoStart, today)) + chip(checkInText(v.checkIn, now));
  const repo = v.repo ? [v.repo.branch, v.repo.lastCommit, v.repo.uncommitted ? `uncommitted: ${v.repo.uncommitted}` : '']
    .filter(Boolean).join(' · ') : '';
  return `<section class="tw-card" data-art="roof" aria-label="VRS">
    <p class="tw-kicker">VRS</p>
    <h3 class="tw-title">Milestone 1</h3>
    ${chips ? `<p class="tw-chips">${chips}</p>` : ''}
    ${v.weekLabel ? `<p class="tw-row">${esc(v.weekLabel)}</p>` : ''}
    ${sec('Next up', checkRows(v.nextUp, forDate, 'vrs', checks))}
    ${sec("What's new", whatsNewHtml(v.whatsNew, 'vrs', more))}
    ${sec('Deliverables', delivHtml(v.deliverables))}
    ${sec('Waiting on Eric', list(v.waitingOnEric))}
    ${repo ? `<p class="tw-row tw-dim tw-repo">${esc(repo)}</p>` : ''}
  </section>`;
}

function inboxCard(inbox, open) {
  if (!inbox.items.length && !inbox.note) return '';
  const n = inbox.items.length;
  const head = `<button type="button" class="tw-inbox-head" data-action="briefInbox" aria-expanded="${open}">
    <span class="tw-inbox-name">Inbox</span><span class="tw-dim">${n ? `${n} to look at` : 'Note'}</span>${chevronRight}</button>`;
  if (!open) return `<section class="tw-card tw-inbox" aria-label="Inbox">${head}</section>`;
  const rows = inbox.items.map((it) => `<li>${chip(it.tag)} <span>${esc([it.from, it.subject].filter(Boolean).join(': '))}</span></li>`).join('');
  return `<section class="tw-card tw-inbox" aria-label="Inbox">${head}
    ${rows ? `<ul class="tw-list tw-inbox-list">${rows}</ul>` : ''}
    ${inbox.note ? `<p class="tw-row tw-dim">${esc(inbox.note)}</p>` : ''}</section>`;
}

/** The full panel when brief.json parses, else the today.json card. '' when Dropbox is not connected. */
export function workPanelHtml(state, {
  connected = isConnected(), today = logicalDate(Date.now(), state.dayStartHour), now = Date.now(),
} = {}) {
  if (!connected) return '';
  const b = state.brief || {};
  const full = b.fullText ? parseFullBrief(b.fullText, today, now) : { ok: false };
  if (!full.ok) return briefCardHtml(state, { connected, today, now });

  const checks = readChecks();
  const cards = [
    full.kumio ? kumioCard(full.kumio, full.forDate, checks, b.more) : '',
    full.vrs ? vrsCard(full.vrs, full.forDate, checks, today, now, b.more) : '',
  ].join('');
  return `<section class="panel tw-panel" aria-label="Today's work">
    <header class="tw-head"><h2 class="tw-name">Today's work</h2>${full.updatedText ? `<span class="tw-updated">${esc(full.updatedText)}</span>` : ''}</header>
    ${full.stale && full.staleText ? `<p class="tw-stale" role="note">${esc(full.staleText)}</p>` : ''}
    ${b.error ? `<p class="tw-stale">${esc(b.error)}</p>` : ''}
    ${plannedBlock(full, today, checks)}
    ${cards ? `<div class="tw-grid">${cards}</div>` : ''}
    ${inboxCard(full.inbox, b.inboxOpen === true)}
    <p class="tw-note">Ticks here are only for today. They never go into your log or exports.</p>
  </section>`;
}
