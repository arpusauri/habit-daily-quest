# Gambit v1.4 · Habit analytics

Apply [20261215_activity.sql](migrations/20261215_activity.sql) after the v1.3 migrations, then deploy the API and client together. Use the same PostgreSQL session time zone for migration and API requests. The migration is repeatable. No background job is needed.

## What counts

The migration preserves each existing quest’s latest known completion and current streak. It starts schedule tracking on migration day. Earlier daily totals remain available on the calendar and year heatmap. The app cannot reconstruct earlier missed days or streak records that were already reset.

The API records a dated schedule for each new quest, schedule edit, archive and restoration. The last schedule saved on a game day applies that day. A completion remains credited even if its schedule changes later that day. A quest completion is stored in the same transaction as its rewards, once per quest per game day.

The tracked completion rate uses scheduled occurrences through today, including pending quests. Future days, rest days and archived periods are excluded. A day with no tracked occurrences has no rate. Cleared counts include historical totals, so the total can exceed the number of tracked completions. Weeks begin Monday. Monthly and weekly comparisons use elapsed days in the previous period up to its end.

## Managing habits

Choose a category under Repeat when adding a quest, or select its schedule to change the category. The current category applies to that habit across reports.

Archive from Activity → Statistics or the quest deletion dialog. Archiving pauses the streak, removes the quest from daily goals, reminders and streak rankings, and retains its history. Restore from Statistics. Restoring a quest already cleared today cannot pay a second reward. Permanent deletion removes its detailed schedules and completions. Daily totals remain.

GET /api/activity is authenticated and private. Exported PNGs are generated locally using the equipped palette, period and aggregate statistics. Names, UIDs and habit lists are excluded.

## Verification

Run `node server/tests/achievements.cjs` from the repository root using the isolated setup in [QUESTS.md](QUESTS.md). In the client directory run `node --test tests/activity.test.js tests/achievements.test.js tests/equipment.test.js`.
