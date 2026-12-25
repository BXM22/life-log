// Back navigation (nav plan phase 1): which sub-page, sheet or menu is open on the current tab, top-most first.
// Pure: no DOM. src/ui/backNav.js uses topLayer() to decide what the phone's Back (history, edge swipe) closes,
// and the tab action uses tabSwitchReset() to decide what survives a tab change.
//
// Each layer is [state field, action that closes it]. Order matters: the first open one is closed first,
// so menus and sheets come before the page they sit on, and nested pages before their parent.

export const LAYERS = {
  today: [
    ['quick', 'closeQuick'],
    ['manageHabits', 'closeManageHabits'],
    ['todayWin', 'closeTodayWin'],
  ],
  workout: [
    ['planSheet', 'planSheetClose'],
    ['planMenu', 'planMenuToggle'],
    ['wMenu', 'wMenuClose'],
    ['wSheet', 'wSheetClose'],
    ['qwSetMenu', 'qwSetMenuClose'],
    ['qwEditSet', 'qwEditCancel'],
    ['qwConfirmDelete', 'qwDeleteCancel'],
    ['restOpen', 'restClose'],
    ['libAsk', 'libAskCancel'],
    ['libEdit', 'libEditCancel'],
    ['libWin', 'libCloseWin'],
    ['planWin', 'planClose'],
    ['tScreen', 'tplBack'],
    ['tWin', 'tplCloseWin'],
    ['wHistory', 'toggleHistory'],
    ['wActForm', 'aFormBack'],
    ['wEx', 'wCloseEx'],
  ],
  history: [
    ['hvAsk', 'hvAskCancel'],
    ['editId', 'cancelEdit'],
    ['histWin', 'closeHistWin'],
  ],
  export: [
    ['syncModal', 'closeModal'],
    ['svPage', 'svBack'],
  ],
  settings: [
    ['goalAsk', 'goalAskClose'],
    ['stSheet', 'stSheetClose'],
    ['syncModal', 'closeModal'],
    ['stPage', 'stBack'],
  ],
};
LAYERS.wipe = LAYERS.export;

const isOpen = (v) => v != null && v !== false && v !== '';

/** The top-most open layer on the current tab as { field, action }, or null when the tab shows its main screen. */
export function topLayer(state) {
  if (state.firstRun) return state.firstRun.step > 1 ? { field: 'firstRun', action: 'frBack' } : null;
  for (const [field, action] of LAYERS[state.tab] ?? []) {
    if (isOpen(state[field])) return { field, action };
  }
  return null;
}

// Short-lived things that never survive leaving a tab: menus, sheets, confirms, inline edits.
export const TRANSIENT = ['wMenu', 'wSheet', 'wSheetPick', 'wAct', 'wActForm', 'plates', 'qwSetMenu', 'qwEditSet', 'qwConfirmDelete',
  'planSheet', 'planMenu', 'quick', 'hvAsk', 'editId', 'libAsk', 'syncModal', 'stSheet', 'stDayPick', 'goalAsk'];

// Pages a tab can have open. Tapping the tab you are already on clears these too (back to that tab's main screen).
export const PAGES = ['planWin', 'todayWin', 'manageHabits', 'restOpen', 'wEx', 'tWin', 'libWin', 'libEdit', 'tScreen', 'tplDraft', 'tEdit',
  'wHistory', 'histWin', 'svPage', 'stPage'];

const sameTab = (a, b) => a === b || (a === 'wipe' && b === 'export') || (a === 'export' && b === 'wipe');

/**
 * The state changes for a tab tap. Switching to another tab closes only transient layers, so open pages and
 * typed drafts (wDraft is never touched) are still there when you come back. Tapping the current tab also
 * closes its pages. Returns a plain object to Object.assign onto state.
 */
export function tabSwitchReset(state, nextTab) {
  const reset = { tab: nextTab, msg: '', wipeTick: false };
  for (const f of TRANSIENT) reset[f] = null;
  if (sameTab(state.tab, nextTab)) for (const f of PAGES) reset[f] = null;
  return reset;
}
