import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FULL_BRIEF_KEY, CHECKS_KEY, parseFullBrief, daysUntilText, checkInText, checkKey, loadChecks, toggleCheck,
} from '../src/logic/brief.js';

// Trimmed copy of the real brief.json (shape kept, text shortened).
const SAMPLE = {
  schemaVersion: 1,
  generatedAt: '2026-12-07T17:15:00-08:00',
  forDate: '2026-12-08',
  work: {
    vrs: {
      updatedAt: '2026-12-07 5:15 PM',
      checkIn: { weekday: 3, hour: 9, minute: 30 },
      m1DemoStart: '2026-12-10', m1DemoEnd: '2026-12-16', m1Payment: '$1,000 on acceptance (~12/18)',
      weekLabel: 'Week 3 (12/03–12/09)',
      whatsNew: [{ date: '12/07 4:48 PM', source: 'Slack', sender: 'Eric Prouty', gist: 'Emailed Google.' }],
      deliverables: [
        { tag: 'M1-1 Adapter', status: 'Done.', state: 'good' },
        { tag: 'M1-3 Pipeline', status: 'Placeholder rates.', state: 'warn' },
      ],
      waitingOnEric: ['Google answer', ' Real assemblies ', ''],
      nextUp: [
        { short: 'Prep Wed check-in asks', task: 'Prep Wed 12/09 check-in asks', reason: 'Check-in Wednesday', blocked: false },
        { short: 'Run TC-2 live (1 call)', task: 'Run commercial sample TC-2 live', reason: 'Needed', blocked: true },
      ],
      repo: { branch: 'main', lastCommit: '376c059 · Document', uncommitted: 'none' },
      sources: 'Slack, Gmail.',
    },
    kumio: {
      startDate: '2026-12-07',
      project: 'GRACE',
      terms: '4-month contract',
      kickoff: 'Done today.',
      week: 'Week 1 of the contract',
      milestone: { id: 'M1', target: 'Week 2 (~12/18)', state: 'good' },
      standupDue: 'Mon',
      openItems: ['Onboarding left: Vanta'],
      whatsNew: [{ date: '12/07 3:51 PM', source: 'Gmail', sender: 'Chris Dhong', gist: 'No action.' }],
      nextUp: [
        { task: 'Post the first standup update', short: 'Post first standup', reason: 'Today is Monday', blocked: false },
        { task: 'Finish onboarding when invites land', reason: 'Invites pending', blocked: true },
      ],
      waitingOn: ['Platform invites (Avery)'],
      deliverables: [{ tag: 'Proposal', status: 'Not started', state: 'good' }],
      repo: null,
    },
  },
  inbox: {
    items: [{ from: 'Avery Kim (Kumio)', subject: 'Watch for invites.', tag: 'Kumio', threadId: '1a251e734782473c' }],
    note: 'The rest was job alerts.',
  },
  weather: { location: 'Rancho Santa Margarita, CA', temp: 60, days: [{ label: 'Tue', hi: 68, lo: 52 }] },
};
const TEXT = JSON.stringify(SAMPLE);
const NOW = Date.parse('2026-12-07T19:15:00-08:00'); // 2 h after generatedAt

test('keys are exported', () => {
  assert.equal(FULL_BRIEF_KEY, 'lifelog.briefFull');
  assert.equal(CHECKS_KEY, 'lifelog.briefChecks');
});

test('parses the real sample shape', () => {
  const b = parseFullBrief(TEXT, '2026-12-07', NOW);
  assert.equal(b.ok, true);
  assert.equal(b.schemaVersion, 1);
  assert.equal(b.forDate, '2026-12-08');
  assert.equal(b.updatedText, 'Updated 2 h ago');
  assert.equal(b.stale, false);
  assert.equal(b.staleText, '');
  assert.deepEqual(b.vrs.checkIn, { weekday: 3, hour: 9, minute: 30 });
  assert.deepEqual(b.vrs.waitingOnEric, ['Google answer', 'Real assemblies']);
  assert.equal(b.vrs.nextUp[1].blocked, true);
  assert.equal(b.vrs.deliverables[1].state, 'warn');
  assert.equal(b.vrs.repo.branch, 'main');
  assert.equal(b.kumio.milestone.id, 'M1');
  assert.equal(b.kumio.nextUp[1].short, 'Finish onboarding when invites land', 'short falls back to task');
  assert.deepEqual(b.kumio.waitingOn, ['Platform invites (Avery)']);
  assert.equal(b.inbox.items.length, 1);
  assert.equal(b.inbox.note, 'The rest was job alerts.');
  assert.equal(b.weather.temp, 60);
});

test('kumio and vrs at the top level also work', () => {
  const b = parseFullBrief(JSON.stringify({ schemaVersion: 1, kumio: SAMPLE.work.kumio, vrs: SAMPLE.work.vrs }), '2026-12-07', NOW);
  assert.equal(b.kumio.project, 'GRACE');
  assert.equal(b.vrs.m1DemoStart, '2026-12-10');
});

test('missing text, malformed JSON and non-objects fail softly', () => {
  assert.deepEqual(parseFullBrief(null, '2026-12-07', NOW), { ok: false, reason: 'empty' });
  assert.deepEqual(parseFullBrief('', '2026-12-07', NOW), { ok: false, reason: 'empty' });
  assert.equal(parseFullBrief('{"a":', '2026-12-07', NOW).ok, false);
  assert.equal(parseFullBrief('[1,2]', '2026-12-07', NOW).ok, false);
  assert.equal(parseFullBrief('"hi"', '2026-12-07', NOW).ok, false);
});

test('missing keys normalize to empty values', () => {
  const b = parseFullBrief('{}', '2026-12-07', NOW);
  assert.equal(b.ok, true);
  assert.equal(b.kumio, null);
  assert.equal(b.vrs, null);
  assert.equal(b.weather, null);
  assert.deepEqual(b.inbox, { items: [], note: '' });
  assert.equal(b.updatedText, '');
  assert.equal(b.forDate, '');
  assert.equal(b.stale, false);
  const v = parseFullBrief(JSON.stringify({ vrs: { checkIn: { weekday: 9 }, nextUp: 'x', repo: 'no' }, kumio: {} }), '2026-12-07', NOW);
  assert.equal(v.vrs.checkIn, null);
  assert.deepEqual(v.vrs.nextUp, []);
  assert.equal(v.vrs.repo, null);
  assert.equal(v.kumio.milestone, null);
  assert.deepEqual(v.kumio.openItems, []);
  assert.equal(v.kumio.startDate, '');
});

test('unknown schemaVersion still renders', () => {
  const b = parseFullBrief(JSON.stringify({ ...SAMPLE, schemaVersion: 7 }), '2026-12-07', NOW);
  assert.equal(b.ok, true);
  assert.equal(b.schemaVersion, 7);
  assert.equal(b.kumio.project, 'GRACE');
});

test('stale by forDate', () => {
  const b = parseFullBrief(JSON.stringify({ ...SAMPLE, forDate: '2026-12-05', generatedAt: '2026-12-07T08:00:00-08:00' }), '2026-12-07', NOW);
  assert.equal(b.stale, true);
  assert.equal(b.staleText, 'This brief is from Dec 5. Run the morning brief to refresh.');
});

test('stale after 48 hours even when forDate is today', () => {
  const later = Date.parse('2026-12-09T17:16:00-08:00');
  const b = parseFullBrief(TEXT, '2026-12-08', later);
  assert.equal(b.stale, true);
  assert.match(b.staleText, /^This brief is from Dec \d+\. Run the morning brief to refresh\.$/);
  assert.equal(b.updatedText, 'Updated 2 d ago');
  assert.equal(parseFullBrief(TEXT, '2026-12-08', Date.parse('2026-12-09T17:14:00-08:00')).stale, false);
});

test('updatedText wording', () => {
  const gen = Date.parse(SAMPLE.generatedAt);
  assert.equal(parseFullBrief(TEXT, '2026-12-07', gen + 20000).updatedText, 'Updated just now');
  assert.equal(parseFullBrief(TEXT, '2026-12-07', gen + 5 * 60000).updatedText, 'Updated 5 min ago');
  assert.equal(parseFullBrief(TEXT, '2026-12-07', gen + 3 * 86400000).updatedText, 'Updated 3 d ago');
});

test('daysUntilText', () => {
  assert.equal(daysUntilText('2026-12-10', '2026-12-10'), 'Demo today');
  assert.equal(daysUntilText('2026-12-10', '2026-12-09'), 'Demo tomorrow');
  assert.equal(daysUntilText('2026-12-10', '2026-12-07'), 'Demo in 3 days');
  assert.equal(daysUntilText('2026-12-10', '2026-12-11'), '');
  assert.equal(daysUntilText('nope', '2026-12-11'), '');
  assert.equal(daysUntilText('2026-12-10', '2026-12-07', 'Payment'), 'Payment in 3 days');
});

const WED = { weekday: 3, hour: 9, minute: 30 };

test('checkInText days, hours, minutes and now', () => {
  assert.equal(checkInText(WED, Date.parse('2026-12-07T17:15:00-08:00')), 'Check-in Wed 9:30 AM · in 2 d');
  assert.equal(checkInText(WED, Date.parse('2026-12-09T04:30:00-08:00')), 'Check-in Wed 9:30 AM · in 5 h');
  assert.equal(checkInText(WED, Date.parse('2026-12-09T09:10:00-08:00')), 'Check-in Wed 9:30 AM · in 20 min');
  assert.equal(checkInText(WED, Date.parse('2026-12-09T09:30:30-08:00')), 'Check-in now');
  assert.equal(checkInText(WED, Date.parse('2026-12-09T09:31:00-08:00')), 'Check-in Wed 9:30 AM · in 7 d');
  assert.equal(checkInText({ weekday: 1, hour: 14, minute: 5 }, Date.parse('2026-12-07T10:00:00-08:00')), 'Check-in Mon 2:05 PM · in 4 h');
});

test('checkInText is invalid-safe', () => {
  assert.equal(checkInText(null, NOW), '');
  assert.equal(checkInText({ weekday: 3 }, NOW), '');
  assert.equal(checkInText(WED, NaN), '');
});

test('checkInText across DST changes uses real elapsed time', () => {
  const sun = { weekday: 0, hour: 9, minute: 30 };
  // Fall back: Sat Oct 31 2026 11 PM PDT to Sun Nov 1 9:30 AM PST is 11.5 real hours.
  assert.equal(checkInText(sun, Date.parse('2026-10-31T23:00:00-07:00')), 'Check-in Sun 9:30 AM · in 11 h');
  // Spring forward: Sat Mar 7 2026 11 PM PST to Sun Mar 8 9:30 AM PDT is 9.5 real hours.
  assert.equal(checkInText(sun, Date.parse('2026-03-07T23:00:00-08:00')), 'Check-in Sun 9:30 AM · in 9 h');
  // Days count calendar days in LA across the change.
  assert.equal(checkInText({ weekday: 1, hour: 9, minute: 30 }, Date.parse('2026-10-30T09:30:00-07:00')), 'Check-in Mon 9:30 AM · in 3 d');
});

const memStorage = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m };
};

test('checkKey format', () => {
  assert.equal(checkKey('2026-12-08', 'vrs', 2), '2026-12-08:vrs:2');
});

test('loadChecks handles garbage and blocked storage', () => {
  assert.deepEqual(loadChecks(memStorage()), {});
  assert.deepEqual(loadChecks(memStorage({ [CHECKS_KEY]: 'not json' })), {});
  assert.deepEqual(loadChecks(memStorage({ [CHECKS_KEY]: '[1]' })), {});
  assert.deepEqual(loadChecks(memStorage({ [CHECKS_KEY]: '{"a":true,"b":1}' })), { a: true });
  assert.deepEqual(loadChecks({ getItem() { throw new Error('blocked'); } }), {});
  assert.deepEqual(loadChecks(null), {});
});

test('toggleCheck flips, saves and prunes old dates', () => {
  const s = memStorage();
  const k = checkKey('2026-12-08', 'vrs', 0);
  assert.deepEqual(toggleCheck(s, k), { [k]: true });
  assert.deepEqual(loadChecks(s), { [k]: true });
  assert.deepEqual(toggleCheck(s, k), {});
  const old = checkKey('2026-11-30', 'kumio', 1);
  const edge = checkKey('2026-12-01', 'kumio', 0);
  const s2 = memStorage({ [CHECKS_KEY]: JSON.stringify({ [old]: true, [edge]: true }) });
  const next = toggleCheck(s2, k);
  assert.deepEqual(next, { [edge]: true, [k]: true });
  assert.deepEqual(loadChecks(s2), next);
  const blocked = { getItem: () => null, setItem() { throw new Error('full'); } };
  assert.deepEqual(toggleCheck(blocked, k), { [k]: true });
});
