// Goal layouts for Today (F63). Pure. A goal arranges the sections of Today and picks what leads.
//   GOALS:                 { id: { label, hint, order, hidden, lead, quick } }
//   layoutFor(appearance): { order, hidden, lead, quick }. A custom layout wins for order and hidden;
//                          the goal always sets lead and quick. Works with undefined (Balanced).
//   leadFacts(lead, state, day): the lead line's numbers as { text, side, share }, or null when nothing leads.
// lead: null | 'protein' | 'learn' | 'habits'.   quick: the kind Quick add opens on.
import { SECTION_IDS, GOAL_IDS, DEFAULT_APPEARANCE, normalizeLayout } from './appearance.js';
import { liveEntries, dayProtein, PROTEIN_TARGET } from './entries.js';
import { minutesToday, weekMinutes } from './areas.js';
import { habitShare } from './todayStats.js';

// Balanced is Today as it was before goals existed. Keep its order in step with docs/screens/today.md.
export const GOALS = {
  balanced: {
    label: 'Balanced', hint: 'A bit of everything',
    order: ['recent', 'workout', 'habits', 'work', 'body', 'sync', 'log', 'learn', 'notes'], hidden: [], lead: null, quick: 'weight',
  },
  fitness: {
    label: 'Fitness', hint: 'Workout, body and protein first',
    order: ['workout', 'body', 'log', 'habits', 'sync', 'work', 'recent', 'learn', 'notes'], hidden: ['learn', 'notes'], lead: 'protein', quick: 'meal',
  },
  learning: {
    label: 'Learning', hint: 'Practice, study and notes first',
    order: ['learn', 'notes', 'habits', 'sync', 'work', 'workout', 'log', 'body', 'recent'], hidden: [], lead: 'learn', quick: 'session',
  },
  habits: {
    label: 'Habits', hint: 'Daily check-offs first',
    order: ['habits', 'sync', 'log', 'learn', 'notes', 'workout', 'body', 'work', 'recent'], hidden: [], lead: 'habits', quick: 'note',
  },
};

export const SECTION_NAMES = {
  habits: 'Habits', body: 'Body and practice', sync: 'Sync', workout: 'Workout', work: "Today's work",
  log: 'Log', learn: 'Learn', notes: 'Notes', recent: 'Recent entries',
};

/** A known goal id; anything else is the default goal. */
export const goalOf = (appearance) => (GOAL_IDS.includes(appearance?.goal) ? appearance.goal : DEFAULT_APPEARANCE.goal);

export function layoutFor(appearance) {
  const g = GOALS[goalOf(appearance)];
  const { order, hidden } = normalizeLayout(appearance?.layout) || g;
  return { order: [...order], hidden: [...hidden], lead: g.lead, quick: g.quick };
}

/** The layout to store: null when it is the goal's own one, so "customized" always means it differs. */
export function customLayout(goal, order, hidden) {
  const g = GOALS[goal] || GOALS.balanced;
  const same = order.join() === g.order.join() && [...hidden].sort().join() === [...g.hidden].sort().join();
  return same ? null : { order: [...order], hidden: SECTION_IDS.filter((id) => hidden.includes(id)) };
}

/** text: the metric in words. side: what is left, or ''. share: 0 to 1 of a stored target, or null when there is none. */
export function leadFacts(lead, state, day) {
  const entries = state.entries || [];
  if (lead === 'protein') {
    const g = dayProtein(entries, day);
    return { text: `${g} of ${PROTEIN_TARGET} g protein today`, side: g < PROTEIN_TARGET ? `${PROTEIN_TARGET - g} g to go` : 'Target reached', share: Math.min(1, g / PROTEIN_TARGET) };
  }
  if (lead === 'learn') {
    const live = liveEntries(entries);
    // No share: there is no daily learning goal to compare with. The side line adds up the areas that have a weekly goal.
    const aimed = (state.areas || []).filter((a) => a.weeklyGoal > 0);
    const goal = aimed.reduce((n, a) => n + a.weeklyGoal, 0);
    // Each area is capped at its own goal, so extra time in one never hides another that is behind.
    const done = aimed.reduce((n, a) => n + Math.min(a.weeklyGoal, weekMinutes(live, a.name, day)), 0);
    return { text: `${minutesToday(live, day)} min learned today`, side: goal ? `Weekly goals ${done} of ${goal} min` : '', share: null };
  }
  if (lead === 'habits') {
    const { done, total } = habitShare(entries, state.habits || [], day);
    return total ? { text: `${done} of ${total} habits done today`, side: '', share: done / total } : null;
  }
  return null;
}
