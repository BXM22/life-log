import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BRIEF_KEY, FETCH_MS, parseBrief, daysUntil, kumioChip, demoLabel, checkInLabel, updatedLabel,
  loadBrief, saveBrief, fetchDue,
} from '../src/logic/briefCard.js';
import { BRIEF_PATH, downloadText } from '../src/dropbox/dropbox.js';
import { briefCardHtml } from '../src/ui/briefCard.js';

const TODAY = '2026-12-04';
const raw = (over = {}) => ({
  schemaVersion: 1,
  generatedAt: '2026-12-03T22:50:00-08:00',
  forDate: TODAY,
  kumio: { startDate: '2026-12-07', kickoff: ' Meet the team ', focus: 'Read the handbook' },
  vrs: { nextCheckIn: '2026-12-09T09:30:00-08:00', m1DemoStart: '2026-12-10', top: ['Sample task'], waitingOnEric: 4 },
  inboxFlags: 2,
  ...over,
});
const parse = (over, today = TODAY) => parseBrief(JSON.stringify(raw(over)), today);
const local = (...parts) => new Date(...parts).getTime(); // device time, so tests hold in any time zone
const iso = (...parts) => new Date(...parts).toISOString();

test('valid brief parses, with strings trimmed', () => {
  assert.deepEqual(parse(), {
    ok: true,
    stale: false,
    forDate: TODAY,
    generatedAt: '2026-12-03T22:50:00-08:00',
    kumio: { startDate: '2026-12-07', kickoff: 'Meet the team', focus: 'Read the handbook' },
    vrs: { nextCheckIn: '2026-12-09T09:30:00-08:00', m1DemoStart: '2026-12-10', top: ['Sample task'], waitingOnEric: 4 },
    inboxFlags: 2,
  });
});

test('anything that is not a version 1 object is rejected without throwing', () => {
  for (const text of [null, undefined, '', '{', 'null', '[]', '"text"', '3', '{}']) {
    const r = parseBrief(text, TODAY);
    assert.equal(r.ok, false, String(text));
    assert.equal(typeof r.reason, 'string');
  }
  for (const schemaVersion of [2, '1', null]) assert.equal(parse({ schemaVersion }).ok, false);
});

test('every field is checked for type and real dates', () => {
  const bad = {
    generatedAt: [5, null, 'soon', '2026-12-03', '2026-02-30T10:00:00Z', '2026-12-03T99:00:00Z'],
    forDate: [5, null, '2026-02-30', '2026-13-01', '12/04/2026'],
    inboxFlags: ['2', null, -1, 1.5],
    kumio: [null, [], 'text'],
    vrs: [null, [], 'text'],
  };
  const nested = {
    kumio: { startDate: [null, '2026-02-30'], kickoff: [null, 5], focus: [null, {}] },
    vrs: {
      nextCheckIn: [null, '2026-12-09', '2026-02-30T09:30:00-08:00'],
      m1DemoStart: [null, '2026-02-30'],
      top: [null, 'text', ['ok', 5]],
      waitingOnEric: ['4', null, -1],
    },
  };
  for (const [key, values] of Object.entries(bad)) {
    for (const v of values) assert.equal(parse({ [key]: v }).reason, `bad ${key}`, JSON.stringify(v));
  }
  for (const [group, fields] of Object.entries(nested)) {
    for (const [key, values] of Object.entries(fields)) {
      for (const v of values) {
        assert.equal(parse({ [group]: { ...raw()[group], [key]: v } }).reason, `bad ${group}.${key}`, JSON.stringify(v));
      }
    }
  }
});

test('stale only when the brief is for an earlier day', () => {
  assert.equal(parse({}, '2026-12-05').stale, true);
  assert.equal(parse({}, TODAY).stale, false);
  assert.equal(parse({}, '2026-12-03').stale, false);
});

test('top drops empty strings, then keeps 3', () => {
  const top = ['', 'a', '  ', ' b ', 'c', 'd'];
  assert.deepEqual(parse({ vrs: { ...raw().vrs, top } }).vrs.top, ['a', 'b', 'c']);
});

test('daysUntil counts whole days, also across DST changes', () => {
  assert.equal(daysUntil('2026-12-07', TODAY), 3);
  assert.equal(daysUntil(TODAY, TODAY), 0);
  assert.equal(daysUntil('2026-12-01', TODAY), -3);
  assert.equal(daysUntil('2026-03-09', '2026-03-07'), 2);
  assert.equal(daysUntil('2026-11-02', '2026-10-31'), 2);
});

test('kumio chip', () => {
  const chip = (today) => kumioChip('2026-12-07', today);
  assert.equal(chip('2026-12-03'), 'Starts in 4 days');
  assert.equal(chip('2026-12-06'), 'Starts tomorrow');
  assert.equal(chip('2026-12-07'), 'Week 1');
  assert.equal(chip('2026-12-13'), 'Week 1');
  assert.equal(chip('2026-12-14'), 'Week 2'); // 7 days after the start
});

test('demo label', () => {
  const label = (today) => demoLabel('2026-12-10', today);
  assert.equal(label('2026-12-03'), 'demo in 7 days');
  assert.equal(label('2026-12-09'), 'demo tomorrow');
  assert.equal(label('2026-12-10'), 'demo today');
  assert.equal(label('2026-12-11'), '');
});

test('check-in label', () => {
  const at = iso(2026, 11, 9, 9, 30);
  assert.equal(checkInLabel(at, local(2026, 11, 4, 8)), 'Check-in Dec 9, 9:30 AM');
  assert.equal(checkInLabel(at, local(2026, 11, 8, 23, 59)), 'Check-in tomorrow, 9:30 AM');
  assert.equal(checkInLabel(at, local(2026, 11, 9, 9, 30)), 'Check-in today, 9:30 AM');
  assert.equal(checkInLabel(at, local(2026, 11, 9, 9, 31)), '');
  assert.equal(checkInLabel(iso(2026, 11, 9, 12, 5), local(2026, 11, 9, 8)), 'Check-in today, 12:05 PM');
  assert.equal(checkInLabel(iso(2026, 11, 9, 0, 5), local(2026, 11, 8, 8)), 'Check-in tomorrow, 12:05 AM');
});

test('updated label', () => {
  const now = local(2026, 11, 4, 8);
  assert.equal(updatedLabel(parse({ generatedAt: iso(2026, 11, 4, 7, 5) }), now), 'Updated 7:05 AM');
  assert.equal(updatedLabel(parse({ generatedAt: iso(2026, 11, 3, 22, 50) }), now), 'Updated Dec 3, 10:50 PM');
  assert.equal(updatedLabel(parse({ forDate: '2026-12-03' }), now), 'From Dec 3, sync your brief');
});

test('cache keeps the raw text and survives blocked storage', () => {
  const m = new Map();
  const storage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  assert.equal(loadBrief(storage), null);
  assert.equal(saveBrief(storage, '{"a": 1}'), true);
  assert.equal(m.get(BRIEF_KEY), '{"a": 1}');
  assert.equal(loadBrief(storage), '{"a": 1}');
  const blocked = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
  assert.equal(loadBrief(blocked), null);
  assert.equal(saveBrief(blocked, 'a'), false);
});

test('fetch at most every 30 minutes', () => {
  const now = 100 * FETCH_MS;
  assert.equal(fetchDue(0, now), true);
  assert.equal(fetchDue(null, now), true);
  assert.equal(fetchDue(now - FETCH_MS + 1, now), false);
  assert.equal(fetchDue(now - FETCH_MS, now), true);
});

/** Run fn with a connected Dropbox and a stubbed fetch. Returns the fetch calls. */
async function withDropbox(reply, fn) {
  const before = ['fetch', 'localStorage'].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  const calls = [];
  const stub = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  stub('localStorage', {
    getItem: () => JSON.stringify({ refresh: 'r', access: 'token', expires: Date.now() + 60000 }),
    setItem() {},
  });
  stub('fetch', async (url, init) => { calls.push({ url, init }); return reply(); });
  try { await fn(); } finally {
    for (const [k, d] of before) { if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; }
  }
  return calls;
}

test('downloadText reads the brief with one download call', async () => {
  const calls = await withDropbox(() => new Response('{"a": 1}'), async () => {
    assert.equal(await downloadText(BRIEF_PATH), '{"a": 1}');
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://content.dropboxapi.com/2/files/download');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer token');
  assert.deepEqual(JSON.parse(calls[0].init.headers['Dropbox-API-Arg']), { path: BRIEF_PATH });
});

test('downloadText refuses any other path before the network', async () => {
  const calls = await withDropbox(() => new Response('x'), async () => {
    for (const path of ['/myVault/other.json', `${BRIEF_PATH}/`, BRIEF_PATH.toUpperCase(), '', undefined]) {
      await assert.rejects(downloadText(path), { code: 'other' });
    }
  });
  assert.equal(calls.length, 0);
});

test('downloadText maps failures to safe messages', async () => {
  const scope = /files\.content\.read.*reconnect Dropbox/;
  const cases = [
    [409, '{"error_summary": "path/not_found/.. SECRET"}', 'not_found', /^No brief yet$/],
    [409, '{"error_summary": "path/restricted_content/.. SECRET"}', 'other', /^Could not load/],
    [401, '{"error_summary": "missing_scope/.. SECRET"}', 'missing_scope', scope],
    [401, '{"error_summary": "expired_access_token/.. SECRET"}', 'other', /^Could not load/],
    [400, "SECRET: your app does not have the required scope 'files.content.read'.", 'missing_scope', scope],
    [400, 'SECRET bad request', 'other', /^Could not load/],
    [500, 'SECRET', 'other', /^Could not load/],
  ];
  for (const [status, body, code, message] of cases) {
    await withDropbox(() => new Response(body, { status }), () => assert.rejects(downloadText(BRIEF_PATH), (err) => {
      assert.equal(err.code, code, body);
      assert.match(err.message, message);
      assert.doesNotMatch(err.message, /SECRET/);
      return true;
    }));
  }
  await withDropbox(() => { throw new TypeError('SECRET offline'); }, () =>
    assert.rejects(downloadText(BRIEF_PATH), { code: 'other', message: 'Could not load the brief from Dropbox.' }));
});

const html = (over, { brief, ...opts } = {}) => briefCardHtml(
  { brief: { text: JSON.stringify(raw(over)), error: '', open: true, ...brief } },
  { connected: true, today: TODAY, now: local(2026, 11, 4, 8), ...opts },
);

test('card html: nothing when not connected, even with a cached brief or an error', () => {
  assert.equal(html({}, { connected: false }), '');
  assert.equal(html({}, { connected: false, brief: { text: null, error: 'Fix me' } }), '');
  assert.equal(briefCardHtml({}, { connected: true, today: TODAY, now: 0 }), '');
});

test('card html: every brief string is escaped', () => {
  const evil = '<img src=x onerror="alert(1)">';
  const base = raw();
  const over = { kumio: { ...base.kumio, focus: evil }, vrs: { ...base.vrs, top: [evil] } };
  for (const open of [true, false]) {
    const out = html(over, { brief: { open, error: evil } });
    assert.ok(!out.includes('<img'));
    assert.ok(out.includes('&lt;img'));
  }
});

test('card html: the Kumio focus text is not shown, open or collapsed', () => {
  const over = { kumio: { ...raw().kumio, focus: 'Hidden focus' } };
  for (const open of [true, false]) assert.ok(!html(over, { brief: { open } }).includes('Hidden focus'));
  assert.match(html(over), /Starts in|Week/);
});

test('card html: read-only, collapses, and shows stale and missing-scope lines', () => {
  assert.ok(!html().includes('<input'));
  assert.match(html(), /aria-expanded="true"/);
  const closed = html({}, { brief: { open: false } });
  assert.match(closed, /aria-expanded="false"/);
  assert.ok(!closed.includes('brief-body'));
  assert.match(html({ forDate: '2026-12-03' }), /From Dec 3, sync your brief/);
  assert.equal(html({}, { brief: { text: null, error: 'Fix me' } }), '<p class="brief-error">Fix me</p>');
});
