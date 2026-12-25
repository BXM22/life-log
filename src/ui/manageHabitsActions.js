// Manage habits sheet: open, close, add and remove a habit. The scrim and X both use data-action="closeManageHabits".
import { addHabit } from '../logic/habits.js';

export function createManageHabitsActions({ state, today, saveFail, inputValue, putHabit, deleteHabit }) {
  return {
    openManageHabits: () => { state.manageHabits = true; state.msg = ''; },
    closeManageHabits: () => { state.manageHabits = false; },

    addHabit: async () => {
      const r = addHabit(state.habits, inputValue('habitName'), today());
      if (r.error) { state.msg = r.error; return; }
      try { if (state.storageOk) await putHabit(r.habit); } catch (e) { state.msg = saveFail(e); return; }
      state.habits = r.habits;
      state.msg = `Added ${r.habit.name}.`;
    },

    deleteHabit: async (el) => {
      const habit = state.habits.find((h) => h.id === el.dataset.habit);
      if (!habit) return;
      if (!window.confirm(`Remove ${habit.name} from the list? Past check-ins stay in your log.`)) return;
      try { if (state.storageOk) await deleteHabit(habit.id); } catch (e) { state.msg = saveFail(e); return; }
      state.habits = state.habits.filter((h) => h.id !== habit.id);
      state.msg = `Removed ${habit.name}.`;
    },
  };
}
