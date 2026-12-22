// WORKOUT tab (v2): a short Today list, an Exercise page per lift, and pages for rest timer, templates, edit template and history.
//   html:    workoutView(state)
// Routing, highest priority first: Edit template (tScreen), Templates (tWin), History (wHistory), Exercise page (wEx),
// Quick workout live page (F75, today's session is a quick workout), Today list.
// The rest timer page itself is drawn by app.js render() when state.restOpen is set. Sheets and dropdown menus
// (position: fixed) are appended after the page. See docs/screens/workout.md.

import { templatesWindow, editScreen } from './templateTagsView.js';
import { workoutHistoryView } from './workoutHistoryView.js';
import { todayPage } from './workoutToday.js';
import { exercisePage } from './workoutExercise.js';
import { quickPage } from './quickWorkoutPage.js';
import { isQuickId } from '../logic/template.js';
import { activeSessionId } from '../logic/workout.js';
import { logicalDate } from '../logic/dates.js';
import { libraryWindow } from './libraryWindow.js';
import { menuLayer, sheetLayer } from './workoutSheets.js';
import { planPage } from './planView.js';

export function workoutView(state) {
  if (state.planWin) return planPage(state);
  if (state.tScreen) return editScreen(state);
  if (state.libWin) return libraryWindow(state);
  if (state.tWin) return templatesWindow(state);
  if (state.wHistory) return workoutHistoryView(state);
  const day = logicalDate(Date.now(), state.dayStartHour);
  const quick = isQuickId(activeSessionId(state.wSession, day, state.planDays));
  const page = state.wEx != null ? exercisePage(state) : quick ? quickPage(state) : todayPage(state);
  // Today carries its rest pill in the header and Exercise a chip in the logging card, so no fixed rest bar.
  return `${page}${menuLayer(state)}${sheetLayer(state)}`;
}
