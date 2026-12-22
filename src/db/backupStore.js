// Reads and writes the data a backup covers: entries, habits, exports, and (F66) the weekly plan and Saved weeks.
// The plan and weeks live in retained_stats under the keys 'plans' and 'weeks'; no other retained_stats key is read or written.

import { openDb } from './store.js';

function finished(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Transaction aborted.'));
  });
}

/** Everything a backup covers: { entries, habits, exports, plans, weeks }. */
export async function loadForBackup() {
  const db = await openDb();
  const tx = db.transaction(['entries', 'habits', 'exports', 'retained_stats'], 'readonly');
  const plans = tx.objectStore('retained_stats').get('plans');
  const weeks = tx.objectStore('retained_stats').get('weeks');
  const entries = tx.objectStore('entries').getAll();
  const habits = tx.objectStore('habits').getAll();
  const exports = tx.objectStore('exports').getAll();
  await finished(tx);
  return { entries: entries.result, habits: habits.result, exports: exports.result, plans: plans.result?.plan ?? null, weeks: weeks.result?.list ?? [] };
}

/** Write merged data in ONE transaction. Puts only, so nothing is deleted. All or nothing. */
export async function applyRestore(merged) {
  const db = await openDb();
  const tx = db.transaction(['entries', 'habits', 'exports', 'retained_stats'], 'readwrite');
  const entries = tx.objectStore('entries');
  const habits = tx.objectStore('habits');
  const exports = tx.objectStore('exports');
  for (const e of merged.entries) entries.put(e);
  for (const h of merged.habits) habits.put(h);
  for (const x of merged.exports) exports.put(x);
  // Only when there is something to keep: a restore never clears a plan or the Saved weeks.
  if (merged.plans?.versions?.length) tx.objectStore('retained_stats').put({ key: 'plans', plan: merged.plans });
  if (merged.weeks?.length) tx.objectStore('retained_stats').put({ key: 'weeks', list: merged.weeks });
  await finished(tx);
}
