// Rest token actions (F44): createRestTokensActions({ state, saveEntries, saveFail, today }) -> tokenUse | tokenUndo.
//   data-habit (id) and data-date name the day. tokenUndo also runs from the toast, which carries them in state.undo.

import { useToken, undoToken, tokenLedger } from '../logic/restTokens.js';

const dayText = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long' });

export function createRestTokensActions({ state, saveEntries, saveFail, today }) {
  const put = async (entry) => {
    try { await saveEntries([entry]); } catch (err) { state.msg = saveFail(err); return false; }
    const i = state.entries.findIndex((e) => e.id === entry.id);
    if (i >= 0) state.entries[i] = entry; else state.entries.push(entry);
    return true;
  };
  const left = () => { const n = tokenLedger(state.entries, state.habits, state.stats, today()).balance; return `${n} token${n === 1 ? '' : 's'} left`; };
  const habitOf = (id) => state.habits.find((h) => h.id === id);

  return {
    tokenUse: async (el) => {
      const habit = habitOf(el.dataset.habit);
      if (!habit) return;
      const { date } = el.dataset;
      const r = useToken(state.entries, state.habits, state.stats, habit, date, today(), Date.now());
      if (r.error) { state.msg = r.error; return; }
      if (!(await put(r.entry))) return;
      state.msg = `${habit.name} rested on ${dayText(date)}. ${left()}.`;
      state.undo = { msg: state.msg, action: 'tokenUndo', habit: habit.id, date };
    },
    tokenUndo: async (el) => {
      const from = el?.dataset?.date ? el.dataset : state.undo;
      state.undo = null;
      const habit = habitOf(from?.habit);
      if (!habit) return;
      const r = undoToken(state.entries, habit, from.date, Date.now());
      if (r.error) { state.msg = r.error; return; }
      if (await put(r.entry)) state.msg = `Token taken back. ${left()}.`;
    },
  };
}
