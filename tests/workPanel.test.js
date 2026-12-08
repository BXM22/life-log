import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FULL_BRIEF_KEY, CHECKS_KEY, checkKey } from '../src/logic/brief.js';
import { BRIEF_PATH, BRIEF_FULL_PATH } from '../src/dropbox/dropbox.js';
import { workPanelHtml } from '../src/ui/workPanel.js';
import { createBriefSync } from '../src/ui/briefCard.js';

const TODAY = '2026-12-08';
const NOW = Date.parse('2026-12-08T08:00:00-08:00');

const full = (over = {}) => ({
  schemaVersion: 1,
  generatedAt: '2026-12-07T17:15:00-08:00',
  forDate: TODAY,
  work: {
    kumio: {
      startDate: '2026-12-07',
      project: 'GRACE: proof-of-concept assistant',
      kickoff: 'Done with <Avery>',
      week: 'Week 1 of the contract',
      milestone: { id: 'M1', target: 'Week 2 (~12/18)', state: 'warn' },
      standupDue: 'Mon',
      openItems: ['Onboarding left'],
      whatsNew: [1, 2, 3, 4, 5].map((n) => ({ date: `12/0${n}`, source: 'Gmail', sender: 'Avery', gist: `News ${n}` })),
      nextUp: [
        { task: 'Post the first standup update', short: 'Post first standup', reason: 'Today is Monday', blocked: false },
        { task: 'Finish onboarding', short: 'Finish onboarding', reason: 'Invites pending', blocked: true },
      ],
      waitingOn: ['Platform invites'],
      deliverables: [],
    },
    vrs: {
      checkIn: { weekday: 3, hour: 9, minute: 30 },
      whatsNew: [1, 2, 3, 4].map((n) => ({ date: `12/0${n}`, source: 'Slack', sender: 'Eric', gist: `Eric says ${n}` })),
      m1DemoStart: '2026-12-10',
      weekLabel: 'Week 3: schema live',
      deliverables: [{ tag: 'M1-1 Adapter', status: 'Done', state: 'good' }, { tag: 'M1-3 Pipeline', status: 'Pending', state: 'warn' }],
      waitingOnEric: ['Real rates'],
      nextUp: [{ task: 'Script the M1 demo', short: 'Script the M1 demo', reason: 'Demo window opens 12/10', blocked: false }],
      repo: { branch: 'main', lastCommit: '376c059 Document', uncommitted: 'none' },
    },
  },
  inbox: { items: [{ from: 'Avery Kim', subject: 'Watch for invites', tag: 'Kumio' }], note: 'Rest skipped.' },
  weather: { location: 'Somewhere', temp: 60 },
  ...over,
});

function memoryStorage(seed = {}) {
  const m = new Map(Object.entries(seed));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    map: m,
  };
}

async function withStorage(storage, fn) {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
  try { return await fn(); } finally {
    if (before) Object.defineProperty(globalThis, 'localStorage', before); else delete globalThis.localStorage;
  }
}

const opts = { connected: true, today: TODAY, now: NOW };
const render = (brief, o = opts) => workPanelHtml({ brief: { error: '', open: true, ...brief } }, o);
const fullState = (over, brief = {}) => ({ fullText: JSON.stringify(full(over)), ...brief });

test('nothing when not connected', () => {
  assert.equal(render(fullState(), { ...opts, connected: false }), '');
});

test('falls back to the today.json card when the full brief is missing or broken', () => {
  const todayJson = JSON.stringify({
    schemaVersion: 1, generatedAt: '2026-12-07T22:50:00-08:00', forDate: TODAY,
    kumio: { startDate: '2026-12-07', kickoff: 'k', focus: 'f' },
    vrs: { nextCheckIn: '2026-12-09T09:30:00-08:00', m1DemoStart: '2026-12-10', top: ['Sample task'], waitingOnEric: 1 },
    inboxFlags: 0,
  });
  for (const fullText of [null, '', '{', '[]']) {
    const out = render({ fullText, text: todayJson });
    assert.match(out, /brief-card/);
    assert.match(out, /Sample task/);
    assert.doesNotMatch(out, /tw-panel/);
  }
});

test('full panel: header, both cards, escaped text, no sections without items', () => {
  const out = withStorage(memoryStorage(), () => render(fullState()));
  return out.then((html) => {
    assert.match(html, /class="panel tw-panel"/);
    assert.match(html, /Today's work/);
    assert.match(html, /Updated \d+ h ago/);
    assert.match(html, /<h3 class="tw-title">GRACE<\/h3>/);
    assert.match(html, /tw-ms tw-warn">Week 1 of the contract · M1 due Week 2/);
    assert.match(html, /Standup due today/);
    assert.match(html, /Done with &lt;Avery&gt;/);
    assert.doesNotMatch(html, /<Avery>/);
    assert.match(html, /Waiting on Kumio/);
    assert.match(html, /Open items/);
    assert.equal(html.match(/>Deliverables</g).length, 1); // only VRS; Kumio's list is empty
    assert.match(html, /Milestone 1/);
    assert.match(html, /Demo in 2 days/);
    assert.match(html, /Check-in Wed 9:30 AM/);
    assert.match(html, /<dt class="tw-good">M1-1 Adapter<\/dt>/);
    assert.match(html, /<dt class="tw-warn">M1-3 Pipeline<\/dt>/);
    assert.match(html, /Waiting on Eric/);
    assert.match(html, /main · 376c059 Document · uncommitted: none/);
    assert.doesNotMatch(html, /tw-stale/);
  });
});

test("What's new shows 3 and a toggle; briefMore expands it", async () => {
  await withStorage(memoryStorage(), async () => {
    const closed = render(fullState());
    assert.match(closed, /News 3/);
    assert.doesNotMatch(closed, /News 4/);
    assert.match(closed, /data-action="briefMore" data-sec="kumio" aria-expanded="false">Show 2 more/);
    const open = render(fullState({}, { more: { kumio: true } }));
    assert.match(open, /News 5/);
    assert.match(open, /Show less/);
  });
});

test("VRS What's new shows 3 with its own toggle", async () => {
  await withStorage(memoryStorage(), async () => {
    const closed = render(fullState());
    assert.match(closed, /Eric says 3/);
    assert.doesNotMatch(closed, /Eric says 4/);
    assert.match(closed, /data-action="briefMore" data-sec="vrs" aria-expanded="false">Show 1 more/);
    const open = render(fullState({}, { more: { vrs: true } }));
    assert.match(open, /Eric says 4/);
    assert.doesNotMatch(open, /News 4/); // the Kumio list stays folded
  });
});

test('check rows are buttons with checkbox state from storage, and blocked rows are tagged', async () => {
  const key = checkKey(TODAY, 'kumio', 0);
  await withStorage(memoryStorage({ [CHECKS_KEY]: JSON.stringify({ [key]: true }) }), async () => {
    const html = render(fullState());
    assert.match(html, new RegExp(`<button type="button" class="tw-check" role="checkbox" aria-checked="true" data-action="briefCheck" data-key="${key}">`));
    assert.match(html, new RegExp(`aria-checked="false" data-action="briefCheck" data-key="${checkKey(TODAY, 'kumio', 1)}"`));
    assert.match(html, new RegExp(`data-key="${checkKey(TODAY, 'vrs', 0)}"`));
    assert.match(html, /Finish onboarding<\/span> <span class="tw-tag tw-warn">blocked/);
    assert.match(html, /tw-why">Today is Monday/);
  });
});

test('inbox: collapsed by default, opens, hidden when empty', async () => {
  await withStorage(memoryStorage(), async () => {
    const closed = render(fullState());
    assert.match(closed, /data-action="briefInbox" aria-expanded="false"/);
    assert.doesNotMatch(closed, /Watch for invites/);
    const open = render(fullState({}, { inboxOpen: true }));
    assert.match(open, /<span class="tw-chip">Kumio<\/span> <span>Avery Kim: Watch for invites/);
    assert.match(open, /Rest skipped\./);
    assert.doesNotMatch(render(fullState({ inbox: { items: [], note: '' } })), /briefInbox/);
  });
});

test('a stale brief still shows its data, with a visible note', async () => {
  await withStorage(memoryStorage(), async () => {
    const html = render(fullState({ forDate: '2026-12-05', generatedAt: '2026-12-04T17:00:00-08:00' }));
    assert.match(html, /tw-stale/);
    assert.match(html, /This brief is from Dec 5/);
    assert.match(html, /GRACE/);
  });
});

test('a card without data is left out', async () => {
  await withStorage(memoryStorage(), async () => {
    const html = render(fullState({ work: { vrs: full().work.vrs } }));
    assert.doesNotMatch(html, /aria-label="Kumio"/);
    assert.match(html, /aria-label="VRS"/);
  });
});

// ---- runner and actions ----

const connectedStore = (seed) => memoryStorage({
  'lifelog.dropbox': JSON.stringify({ refresh: 'r', access: 'token', expires: Date.now() + 600000 }), ...seed,
});

async function runSync(storage, replies) {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'fetch');
  const paths = [];
  Object.defineProperty(globalThis, 'fetch', {
    configurable: true, writable: true,
    value: async (url, init) => {
      const { path } = JSON.parse(init.headers['Dropbox-API-Arg']);
      paths.push(path);
      return replies[path]();
    },
  });
  try {
    return await withStorage(storage, async () => {
      const state = {};
      let renders = 0;
      const sync = createBriefSync({ state, render: () => { renders += 1; } });
      await sync.run();
      return { state, renders, paths, sync };
    });
  } finally {
    if (before) Object.defineProperty(globalThis, 'fetch', before); else delete globalThis.fetch;
  }
}

const notFound = () => new Response('{"error_summary": "path/not_found/"}', { status: 409 });

test('run: downloads brief.json first, caches it and sets weather, skips today.json', async () => {
  const storage = connectedStore();
  const text = JSON.stringify(full());
  const { state, renders, paths } = await runSync(storage, { [BRIEF_FULL_PATH]: () => new Response(text) });
  assert.deepEqual(paths, [BRIEF_FULL_PATH]);
  assert.equal(state.brief.fullText, text);
  assert.equal(storage.getItem(FULL_BRIEF_KEY), text);
  assert.deepEqual(state.briefWeather, { location: 'Somewhere', temp: 60 });
  assert.equal(renders, 1);
});

test('run: falls back to today.json when brief.json is missing or unparseable, and drops the old full copy', async () => {
  for (const bad of [notFound, () => new Response('not json')]) {
    const storage = connectedStore({ [FULL_BRIEF_KEY]: JSON.stringify(full()) });
    const { state, paths } = await runSync(storage, { [BRIEF_FULL_PATH]: bad, [BRIEF_PATH]: notFound });
    assert.deepEqual(paths, [BRIEF_FULL_PATH, BRIEF_PATH]);
    // today.json also failed, so the cached full brief is kept for offline use.
    assert.ok(state.brief.fullText);
  }
  const todayJson = JSON.stringify({
    schemaVersion: 1, generatedAt: '2026-12-07T22:50:00-08:00', forDate: '2099-01-01',
    kumio: { startDate: '2026-12-07', kickoff: 'k', focus: 'f' },
    vrs: { nextCheckIn: '2026-12-09T09:30:00-08:00', m1DemoStart: '2026-12-10', top: ['t'], waitingOnEric: 1 },
    inboxFlags: 0,
  });
  const storage = connectedStore({ [FULL_BRIEF_KEY]: JSON.stringify(full()) });
  const { state } = await runSync(storage, { [BRIEF_FULL_PATH]: notFound, [BRIEF_PATH]: () => new Response(todayJson) });
  assert.equal(state.brief.text, todayJson);
  assert.equal(state.brief.fullText, null);
  assert.equal(state.briefWeather, null);
  assert.equal(storage.getItem(FULL_BRIEF_KEY), null);
});

test('actions: briefCheck toggles storage only, briefMore and briefInbox flip view state', async () => {
  const storage = connectedStore({ [FULL_BRIEF_KEY]: JSON.stringify(full()) });
  await withStorage(storage, async () => {
    const state = {};
    const { actions } = createBriefSync({ state, render() {} });
    assert.deepEqual(Object.keys(actions).sort(), ['briefCheck', 'briefInbox', 'briefMore', 'toggleBrief']);
    assert.deepEqual(state.briefWeather, { location: 'Somewhere', temp: 60 }); // from the cache at start
    const key = checkKey(TODAY, 'vrs', 0);
    actions.briefCheck({ dataset: { key } });
    assert.deepEqual(JSON.parse(storage.getItem(CHECKS_KEY)), { [key]: true });
    actions.briefCheck({ dataset: { key } });
    assert.deepEqual(JSON.parse(storage.getItem(CHECKS_KEY)), {});
    assert.equal(state.entries, undefined);
    actions.briefMore({ dataset: { sec: 'kumio' } });
    assert.equal(state.brief.more.kumio, true);
    assert.equal(state.brief.inboxOpen, false);
    actions.briefInbox();
    assert.equal(state.brief.inboxOpen, true);
    assert.equal(storage.getItem('lifelog.briefInboxOpen'), 'true');
  });
});
