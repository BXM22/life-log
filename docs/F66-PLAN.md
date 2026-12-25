# F66 Weekly plans: plan and as-built

Status: **built in five stages, shipped 2026-12-22** (see "As built" at the end). The text before that section is the Part 1 review written before the build; where it differs from "As built", "As built" is right. Baseline when Part 1 was written: `npm test` 500 of 500 passing.

Parts 2 (mockup match) and 3 (staged build plan) were never written, because the mockups never existed. The build followed the Part 1 decisions and the stages listed under "As built".

## Facts from the code that drive the verdicts

| Fact | Where |
| --- | --- |
| The workout week is two hardcoded maps (`SCHEDULE`, `SCHEDULE_3`), chosen by `planDays` (3 or 4). | `src/logic/template.js` |
| Which session the Workout tab shows: today's pick, then any template with `active === true`, then the weekday schedule, then Upper A. | `activeSessionId`, `src/logic/workout.js:21-30` |
| Today's workout card does **not** use that function. It uses the pick, then the weekday schedule, and ignores the active template. Today and Workout can already disagree once "Set active" has been tapped. | `src/ui/todayView.js:91` |
| `setActive` sets `active: true` on one session and `false` on all others, so after one tap that template wins every day on the Workout tab. | `src/logic/templateTags.js` |
| The schedule is read through `state.planDays` in 20+ places, mostly through `activeSessionId`. | `grep planDays src` |
| A logged set already says which session it belongs to (`data.session`), so "done" can be worked out from entries. | header of `src/logic/workout.js` |
| BJJ, Calisthenics and custom activities have their own weekdays and their own `habit_check` entries. | `src/logic/activities.js` |
| Learn areas have no id: they are stored by name in localStorage, and session entries carry the area name as text. | `src/logic/areas.js`, `src/logic/sessions.js` |
| A Learn session needs whole minutes 1 to 600, so an item with no target cannot become a valid entry by itself. | `parseSession`, `src/logic/sessions.js` |
| The edited workout template lives in `retained_stats` under key `template`. Wipe only deletes from `entries`. A plan stored the same way survives Wipe. | `src/db/store.js:57, 78` |
| Wipe hard-deletes entries. Nothing records which days were wiped. | `wipeWithStats`, `src/db/store.js:78` |
| `computeStats` returns a fixed object and does not spread the previous record, so any new field on the stats record (such as a wiped-through date) would be dropped on the next wipe unless it is added there. | `src/logic/retainedStats.js`, last line of `computeStats` |
| The backup holds entries, habits and export records only. Templates, plans, areas, activities and settings are not in it. | `buildBackup`, `src/logic/backup.js` |
| `parseBackup` rejects any `schemaVersion` other than 1, so a version 2 file cannot be read by today's app. | `src/logic/backup.js:44` |

## Part 1: do the changes make sense?

| # | Change | Verdict | Reason | Proof |
| --- | --- | --- | --- | --- |
| 1a | Today workout card reads from the plan | **Keep** | It is one function swap, and it can fix the Today/Workout disagreement at the same time. | `todayView.js:91` |
| 1b | Planned today list above habits | **Drop** | Today is already hero, workout card, work panel, rows panel and recent. A new list pushes habits down and adds scrolling to a daily screen. Show a planned line on the existing Learn row instead. | `todayView.js:93-97` |
| 2a | Workout opens on the planned session | **Keep** | Already true through `activeSessionId`. Making it plan-aware adds no UI. | `workout.js:21` |
| 2b | Link to the plan from the Workout root | **Change** | Put it in Templates (already the home for session lists), not on the root. | `workoutView.js` |
| 3 | Switch workout stays today-only | **Keep** | The pick is day-scoped and expires on its own. | `pickedFor`, `workout.js:34-41` |
| 3b | Plan link inside the Switch sheet | **Drop** | The sheet is crowded and a link adds a tap target. Keep only the "from your plan" tag. | `workoutSheets.js` |
| 4 | Finishing a workout marks the planned item done | **Drop as an action** | Done is derived from `lift_set` entries with `data.session`. Writing a second "done" flag creates two sources of truth that break on delete and undo. | `workout.js` header |
| 5a | Learn area cards show what is planned | **Change** | Show one line ("Planned: 30 min") on the existing area row. Do not add a new card or list. | `areas.js` |
| 5b | Adjust opens Learn pre-filled | **Keep** | It is the only way to act on an item with no target (see conflict 7). The Learn form needs a pre-fill entry point; I did not read `learnActions.js`, so size that when staging. | `sessions.js` |
| 6a | History: Not logged list | **Keep, later** | Needs conflicts 5 and 6 settled first. Show it only for the current week. | `weekPanel.js` |
| 6b | History: separate Planned this week grid | **Drop** | The week card already has a habit grid. Mark planned days on it instead. | `weekPanel.js` |
| 7 | Weekly review line | **Drop for now** | The review writes a Markdown file to the vault. Revisit after History ships, and only when a plan exists. | `weeklyReview.js` |
| 8a | Settings: Weekly plans row | **Keep** | One entry, shows "Not set" until a plan exists. | `settingsView.js` |
| 8b | Remove "Lifting days per week" | **Change** | Removing it when no plan exists breaks "no plan = app unchanged". Keep the dropdown until a plan is created, then replace it with the link. Keep the stored value so rolling back works. | `settingsView.js:74` |
| 9a | Plans survive Wipe | **Keep** | Store under `retained_stats` key `plans`. | `store.js:57` |
| 9b | Plans in the backup | **Keep, last stage, with care** | Today a lost phone loses the template and any plan. A bump to schema 2 must make the app accept 1 and 2, and old apps will refuse new files. Make that its own stage. | `backup.js:44` |

### Duplicates and weight on daily use

- **Duplicates an existing feature:** "Planned today" repeats the workout card and the Activities card for workouts. The Switch link repeats the Templates link. "Template" for a saved week repeats the existing word.
- **Adds taps to a daily action:** none, if the planned line sits on existing rows and a one-tap tick is kept for items with a target.
- **Makes Today too long:** the Planned today list. Dropped above.

### Smallest version worth shipping

**Workout plan only.** A weekday-to-session map stored with a start date, read by one function that replaces `sessionForDate` everywhere. An editor page reached from Workout > Templates. No saved weeks, no other areas, no History, no backup change. Today and Workout agree. With no plan, nothing changes. Also write the wiped-through marker in the same stage (it is harmless, and History needs it later).

## The ten conflicts

| # | Question | Recommendation |
| --- | --- | --- |
| 1 | What wins: today's switch, the active template, or the plan? | **Today's switch, then the plan for the date, then (no plan) today's behaviour.** With a plan, "Set active" no longer picks the session; it only controls which chips show. Fix Today to use `activeSessionId` first, as a separate small fix. See question 1 below. |
| 2 | Keep "template" for saved weeks? | **Call them "Saved weeks".** "Template" stays for a list of exercises. Data key can still be `weeks`. |
| 3 | BJJ, Calisthenics and custom activities beside a Workout plan | **The plan holds lifting sessions only.** Activities keep their own weekdays and their own card. A BJJ day is simply unplanned for lifting, so it never reads "Not logged". |
| 4 | How an item counts as done | **Derived, never stored.** Workout item: a live working `lift_set` that day with `data.session` equal to the item's session. Learn item: any live session entry in that area that day. Limit v1 to **one item per area per day**, so two items in one area cannot be ambiguous. Edit, delete and undo then just work, because deleting the entry un-does the item and there is no link to dangle. |
| 5 | Editing a plan must not rewrite past days | **Versions with a start date.** The plan is a list of `{ from, days }`. A date uses the newest version with `from <=` that date. "Changes start today" is then true by construction, and nothing is stored per day, so Wipe has nothing to clean. |
| 6 | Telling a wiped day from a day you skipped | **Add `wipedThrough` (a date) to the stats record**, written in the same transaction as the wipe, and carry it through `computeStats` (which currently drops unknown fields). A planned past day with no live entry and a date on or before `wipedThrough` shows "Not on this phone", never "Not logged". Plans start from a `from` date, so wipes before this feature cannot cause false "Not logged". |
| 7 | Ticking an item with no target | **Do not ask.** A one-tap tick is offered only when the item has a target. An item with no target opens the Learn form pre-filled, because a Learn entry needs minutes 1 to 600. |
| 8 | Do auto-saved old plans count toward the 30 limit? | **Do not auto-save.** Versions already keep history. "Save the old plan first" is an explicit checkbox that makes a normal Saved week. Only those count toward 30. Cap stored versions at about a year. |
| 9 | Migrating the stored 3 or 4 into a plan | **Write nothing on upgrade.** No plan means `scheduleFor(planDays)` exactly as now. "Start a plan" seeds the editor from that schedule and shows a preview of the week, so tomorrow's session is the same. Once a plan exists, `planDays` is ignored but kept. Warn in the preview if an active template exists, because it will stop winning. |
| 10 | Rename or delete of an area or session | **Sessions are stored by id**, so rename needs nothing; delete leaves the item marked "Session removed" in the editor and the day treated as unplanned (the code already tolerates a deleted scheduled session, `workout.js:26`). **Areas are stored by name**, so a rename must rewrite plan items in the same save; deleting an area asks first and drops its plan items. Saved weeks keep the area name as text and skip a missing area on use, with a note. |

## Things I think are bad ideas

1. A Planned today list above habits.
2. Marking a planned item done when a workout finishes.
3. A weekly review line in the first release.
4. Auto-saving old plans into the template limit.
5. Removing "Lifting days per week" before a plan exists.

## Decisions (confirmed by the owner)

1. **Plan beats the "Set active" flag once a plan exists.** Until then Workout keeps today's behaviour, and Today is fixed to use `activeSessionId` so the two tabs agree. "Set active" keeps its F42 job: it controls which sessions show as chips.
2. **Saved copies of a week are called "Saved weeks".** "Template" stays for a list of exercises.
3. **One planned item per area per day** in the first release.
4. **An item with no target opens the Learn form pre-filled**; one-tap tick only when the item has a target.

## Redundancy audit: what stays, what goes, what is replaced

Rule applied: keep every shipped feature that still does a job nothing else does; remove or merge only what the plan makes a duplicate or a conflict.

| Existing or proposed thing | After F66 | Why |
| --- | --- | --- |
| `SCHEDULE`, `SCHEDULE_3`, `scheduleFor` in `template.js` | **Keep** | The no-plan fallback, and the seed for "Start a plan". Removing them breaks "no plan = unchanged". |
| `sessionForDate` | **Keep as the fallback inside one new lookup**; callers stop using it directly | Two readers of the week (Today and Workout) is the bug found above. One function, `plannedSessionFor(date)`. |
| Settings "Lifting days per week" (`setPlanDays`, `PLAN_DAYS_OPTIONS`) | **Keep until a plan exists**, then replaced by the Weekly plans row | It is the only control for people with no plan. After a plan exists it would do nothing, which is the conflict. The stored value stays so rollback works. |
| Settings Plan card text ("Tue Upper A, Thu Lower...") | **Replaced** by the plan summary once a plan exists | Same information from the plan. |
| "Set active" on templates | **Keep** (chip visibility, and the no-plan default) | Different job from the plan, once Decision 1 is applied. |
| Switch today's workout sheet, Quick workout | **Keep unchanged** | Today-only overrides are not weekly plans. Only a "from your plan" tag is added. |
| Activities card (BJJ, Calisthenics, runs, custom) | **Keep unchanged** | Plans hold lifting sessions only, so there is no second place to set BJJ days. |
| Workout > Templates | **Keep**, gains one "Weekly plan" link | Single entry to the plan, no Settings copy of it beyond the row above. |
| Planned today list above habits | **Not built** | Dropped in Part 1. A planned line on the Learn row replaces it. |
| Plan link in the Switch sheet | **Not built** | Dropped in Part 1. |
| Separate "Planned this week" grid on History | **Not built**; planned days are marked on the existing week card | Duplicates the habit grid. |
| Weekly review line | **Not built** for now | Dropped in Part 1. |
| "Mark done on finish" | **Not built**; done is derived | One source of truth. |
| Auto-saved old plans | **Not built**; start-dated versions keep history | Avoids a second history store and the 30 limit question. |

## As built

Five stages, each its own commit on `main`. Tests went from 500 to 546.

| Stage | Commit | What shipped |
| --- | --- | --- |
| 1 Workout plan | `85ac001` | `src/logic/weekPlan.js` (start-dated versions, `plannedSessionFor`), Weekly plan page (Workout > Templates > Weekly plan), Start a plan, Clear plan with Undo, Today and Workout read the plan, `shownSessionId` so both tabs agree |
| 2 Learn areas | `4c8c35e` | `src/logic/areaPlan.js`; one item per area per day (day, minutes, note); a "Planned today" block on Learn with one-tap log (when a target exists) or Adjust, which opens the Learn form pre-filled; a planned line on the Today Learn row; renaming or deleting an area rewrites the plan |
| 3 History | `323caca` | `src/logic/notLogged.js`; a "Planned, not logged" list under the week card's habit grid; days on or before `wipedThrough` read "Not on this phone" |
| 4 Saved weeks and work to-dos | `ad64afb` | `src/logic/savedWeeks.js`; More > Save this week and Saved weeks (use, rename, delete, each with Undo, max 30, unique names); a read-only Work to-dos block from the cached morning brief |
| 5 Backup | `d4360c3` | `plans` and `weeks` as optional backup fields; schemaVersion 2 only when present; restore merges and never removes |

Storage: `retained_stats` keys `plans` and `weeks`, so Wipe never touches them. Done is always derived from logged entries, never stored.

### Differences from the Part 1 plan and the old spec

- **No template library, starters, area-by-area plan editors, Share as a file, or Settings > Weekly plans row.** The plan page is one page (Workout section, Learn areas section, Work to-dos). The way in is Workout > Templates > Weekly plan.
- **"Template" is not used for plans.** Saved copies are Saved weeks. A Saved week keeps the Workout days and Learn-area items together, not one area at a time.
- **Using a Saved week starts today** and never edits earlier days. A saved area that no longer exists in Learn is skipped, with a note.
- **Not built:** Skip and Log it on History (the Learn form always logs for today, so past-day logging needs a date field first), Planned today list above habits, plan link in the Switch sheet, weekly review line, mark done on finish, auto-saved old plans.
- **Work to-dos** come from the Dropbox morning brief and nothing is written back to Dropbox. Each task has Mon to Sun chips on the plan page; Today's work shows a "Planned for today" block for the chosen weekday. Matched by task text and saved in localStorage (`lifelog.workDays`) on this phone only, so they are not in backups. A task the brief stops listing drops off.
- **Settings > Lifting days per week** stays until a plan exists, then the plan wins.

### Not checked

Light theme on the Saved weeks and Learn-area sheets, 320 px width, and a real phone. Everything was checked at 390 px in Dark with demo data in a clean browser profile.
