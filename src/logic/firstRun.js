// First run picker (F64): shown once, on a new install only. Pure.
//   shouldShowFirstRun({ appearance, seeded, entryCount })   seeded: isSeeded(localStorage) read BEFORE the starter habits are added
//   FIRST_RUN_STEPS   how many steps the picker has

export const FIRST_RUN_STEPS = 3;

/** True only when nobody has been through the picker, the starter habits were never added and nothing is logged. */
export function shouldShowFirstRun({ appearance, seeded, entryCount } = {}) {
  return appearance?.onboarded !== true && seeded === false && !entryCount;
}
