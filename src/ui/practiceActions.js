// Actions and the ticking clock for the practice timer (Learn window). app.js merges `actions` into its
// action table and passes in what it owns. Stopping saves a `session` entry for the timer's area.
//   actions: practiceStart | practiceStop | practiceDiscard
//            metroToggle | metroStep (data-d: -5, -1, 1, 5) | metroSet (input value)   F46 metronome
//   state:   practice (logic/practiceTimer.js), metro { bpm, on, note }
// The metronome lives here, outside the markup, so it keeps ticking when the shell redraws #app. It is off until a tap,
// goes quiet while the page is hidden, and stops with the timer. #metro-bpm is read as it changes, without a redraw.

import { buildSession } from '../logic/sessions.js';
import { clock, elapsedSeconds, idlePractice, loadPractice, practiceMinutes, savePractice, startPractice, timerMetric } from '../logic/practiceTimer.js';
import { beatsDue, clampBpm, isBpmLabel, loadBpm, saveBpm } from '../logic/metronome.js';

const AHEAD = 0.12; // seconds of beats handed to the audio clock at a time
const LOOP = 25; // ms between looks at the audio clock
const NO_SOUND = 'This browser cannot play the metronome sound.';
const BLOCKED = 'The phone is holding the sound back. Tap Start tick again.';
const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return true; } };

export function createPracticeActions({ state, saveEntries, saveFail, inputValue, today }) {
  state.practice = (() => { try { return loadPractice(localStorage); } catch { return idlePractice(); } })();
  state.metro = { bpm: (() => { try { return loadBpm(localStorage); } catch { return clampBpm(''); } })(), on: false, note: '' };
  let timer = 0;

  const persist = () => { try { savePractice(localStorage, state.practice); } catch { /* storage blocked */ } };
  const paint = () => {
    const el = document.getElementById('practice-time');
    if (el) el.textContent = clock(elapsedSeconds(state.practice, Date.now()));
  };
  const end = () => { clearInterval(timer); timer = 0; metroStop(); };
  const begin = () => { clearInterval(timer); timer = setInterval(() => (state.practice.startAt == null ? end() : paint()), 500); };

  // ---- metronome ----
  let ctx = null;
  let bus = null; // one gain per run: cutting it silences beats already handed to the audio clock
  let loop = 0;
  let nextBeat = 0;

  const pulse = (delay) => setTimeout(() => {
    if (!state.metro.on || calm()) return;
    document.getElementById('metro-dot')?.animate?.([{ opacity: 1, transform: 'scale(1.5)' }, { opacity: 0.45, transform: 'scale(1)' }], { duration: 160, easing: 'ease-out' });
  }, Math.max(0, delay * 1000));

  function click(at) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = 1000;
    g.gain.setValueAtTime(0.5, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.045);
    o.connect(g);
    g.connect(bus);
    o.start(at);
    o.stop(at + 0.05);
  }
  function look() {
    if (state.practice.startAt == null) { metroStop(); return; }
    if (document.hidden) return;
    const due = beatsDue({ next: nextBeat, bpm: state.metro.bpm, now: ctx.currentTime, ahead: AHEAD });
    nextBeat = due.next;
    for (const at of due.times) { click(at); pulse(at - ctx.currentTime); }
  }
  /** Repaint the tick button and its message in place, for changes that do not come from a tap. */
  function paintMetro() {
    const btn = document.getElementById('metro-toggle');
    if (btn) { btn.textContent = state.metro.on ? 'Stop tick' : 'Start tick'; btn.classList.toggle('on', state.metro.on); }
    const note = document.getElementById('metro-note');
    if (note && state.metro.note) note.textContent = state.metro.note;
  }
  // iOS can leave the audio asleep (a call, a locked screen). If it is not running shortly after we ask, say so and switch off.
  function wake() {
    const run = bus;
    try { ctx.resume?.()?.catch?.(() => {}); } catch { /* checked below */ }
    setTimeout(() => {
      if (!state.metro.on || bus !== run || ctx.state === 'running' || document.hidden) return;
      metroStop();
      state.metro.note = BLOCKED;
      paintMetro();
    }, 700);
  }
  function metroStart() {
    try {
      ctx ??= new (window.AudioContext || window.webkitAudioContext)();
      bus = ctx.createGain();
      bus.connect(ctx.destination);
    } catch { metroStop(); state.metro.note = NO_SOUND; return; }
    Object.assign(state.metro, { on: true, note: '' });
    wake();
    nextBeat = ctx.currentTime + 0.06;
    clearInterval(loop);
    loop = setInterval(look, LOOP);
    look();
    markUsed();
  }
  function metroStop() {
    clearInterval(loop);
    loop = 0;
    try { bus?.disconnect(); } catch { /* already gone */ }
    bus = null;
    Object.assign(state.metro, { on: false, note: '' });
  }
  /** The tempo that really ticked is what Stop and log saves. */
  function markUsed() { state.practice.bpm = state.metro.bpm; persist(); }
  function setBpm(v) {
    state.metro.bpm = clampBpm(v, state.metro.bpm);
    try { saveBpm(localStorage, state.metro.bpm); } catch { /* storage blocked */ }
    if (state.metro.on) markUsed();
  }
  const readTyped = () => { const v = inputValue('metro-bpm'); if (v !== '') setBpm(v); };
  // A redraw replaces the controls, so put keyboard focus back on the one that was used.
  const keepFocus = (sel) => setTimeout(() => { if (document.activeElement === document.body) document.querySelector(sel)?.focus({ preventScroll: true }); }, 0);
  const canTick = () => state.practice.startAt != null && isBpmLabel(timerMetric(state.areas, state.practice.area));

  document.addEventListener?.('change', (ev) => { if (ev.target?.id === 'metro-bpm') actions.metroSet(ev.target); });
  document.addEventListener?.('input', (ev) => { if (ev.target?.id === 'pt-metric') state.practice.metric = ev.target.value; }); // survives redraws
  document.addEventListener?.('visibilitychange', () => { if (!document.hidden && state.metro.on) wake(); });

  const actions = {
    practiceStart: (el) => {
      end();
      state.practice = startPractice(
        Date.now(),
        inputValue('learn-focus'),
        el?.dataset?.area || state.learn?.area || (state.areas || [])[0]?.name || 'Guitar',
        state.learn?.type || 'practice',
      );
      persist();
      begin();
    },
    // The timer always logs for today, even while the form below is set to an earlier day.
    practiceStop: async () => {
      const p = state.practice;
      if (p.startAt == null) return;
      if (state.metro.on) readTyped();
      const mins = practiceMinutes(elapsedSeconds(p, Date.now()));
      const area = (state.areas || []).find((a) => String(a.name).toLowerCase() === String(p.area).toLowerCase());
      const ticked = canTick() && p.bpm != null ? p.bpm : '';
      const metric = inputValue('pt-metric') || p.metric || ticked; // a typed value wins over the metronome
      const r = buildSession({ area: p.area, type: p.type, minutes: mins, metric, metricLabel: area?.metricLabel ?? '', focus: p.focus, notes: '' }, today(), Date.now());
      if (r.error) { state.msg = r.error; return; } // timer keeps running so nothing is lost
      try { await saveEntries([r.entry]); } catch (err) { state.msg = saveFail(err); return; }
      state.entries.push(r.entry);
      state.practice = idlePractice();
      persist();
      end();
      state.msg = r.message;
    },
    practiceDiscard: () => {
      if (!window.confirm('Discard this practice without logging it?')) return;
      state.practice = idlePractice();
      persist();
      end();
      state.msg = 'Practice discarded.';
    },

    metroToggle: () => {
      if (!canTick()) return;
      readTyped();
      if (state.metro.on) metroStop(); else metroStart();
      keepFocus('#metro-toggle');
    },
    metroStep: (el) => {
      if (!canTick()) return;
      readTyped();
      const d = Number(el.dataset.d) || 0;
      setBpm(state.metro.bpm + d);
      keepFocus(`[data-action="metroStep"][data-d="${d}"]`);
    },
    metroSet: (el) => {
      setBpm(el.value);
      el.value = String(state.metro.bpm); // shows the limit when the number was out of range
    },
  };

  return {
    actions,
    // At boot: pick up a timer that was left running.
    resume: () => { if (state.practice.startAt != null) begin(); },
  };
}
