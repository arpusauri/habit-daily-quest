# Quest board v1.8.0

## Monthly challenge

Deploy the API before the client and restart any local API process. Existing v1.7 installations already have the required [quest bonuses](migrations/20261215_quests.sql) and [profile storage](migrations/20261215_profile_customization.sql). No new migration or scheduled job is required.

Open **Quests → Adventure → Monthly challenge** outside Focus Mode. Consistency counts each game date with a positive daily activity total once, including earlier days this month and clears in Focus Mode. The server uses its database calendar for both progress and the first-of-month reset. Finish 15 different days and claim before the month ends. Extra clears do not award additional challenges, currency or boss damage.

The dashboard and quest responses include `questProgress.monthly`. Authenticated `POST /api/monthly/YYYY-MM/claim` checks the current month and activity in the same statement that records a `consistency` bonus on the first date of the month. The existing player, period and mission key prevents duplicate rewards. Expired, incomplete and duplicate claims return HTTP 409.

Each calendar month unlocks one seasonal skin. The same skin returns annually. Preserve the mapping in [monthly.js](monthly.js) and historical consistency rows because those records establish ownership. Claiming leaves the current companion unchanged. Equip the reward in the challenge dialog or select the matching species in the companion picker. Hiding or changing companions retains ownership. Public profiles show the equipped companion without the activity calendar or collection.

Run `node server/tests/achievements.cjs` from the repository root for rollover, leap day, duplicate claim and ownership checks. In staging, test two clients claiming at once and confirm that exactly one succeeds.

## v1.6.1

## Smart reminders

After v1.6.0, apply [20261216_smart_reminders.sql](migrations/20261216_smart_reminders.sql) as the database owner, then deploy the API, reminder worker and client in that order. Existing quests start with reminders off. Use the same PostgreSQL time zone on all instances. Update an external reminder job to run **every minute**. The built-in Node scheduler already uses this interval.

In **Settings → Notifications**, enable push and custom quest reminders on each device. In **Quest options** or **Edit quest**, enable the reminder and pick a time in the displayed game zone. The API accepts `reminderTime` as 24-hour `HH:MM` or null to switch it off. Older clients that omit the field preserve the saved time. Custom alerts replace general daily and streak alerts for that quest on opted-in devices. Existing subscriptions support custom alerts when the player sets a time. Showing names on the lock screen requires separate opt-in. Descriptions never enter the delivery query.

The worker groups eligible quests with the same time by device. A device receives at most one successful custom delivery for a quest per game day, including after time edits. Completed, archived, deleted, unscheduled and weekly goals already met are excluded. The job allows five minutes for scheduler delays and retries. Expired subscriptions are removed. Check the server integration suite with simulated sends, then verify a real subscribed device in staging, including the hidden-name default.

## v1.6.0

## Quest customization

Apply [20261216_quest_customization.sql](migrations/20261216_quest_customization.sql) after the v1.5 weekly goals and starter quests migrations. Deploy the API before the client. The migration is repeatable. Existing quests start with a blank description and edit revision zero.

Quick add still accepts a name alone. Open **Quest options** for the private description, category and repeat settings. On a saved quest, **Details** expands its description and **Edit quest** opens the editor. Descriptions accept up to 500 characters of plain text. Only the owner's board and quest responses include them. Activity, public profiles, social events, exports and notification previews omit them.

The editor submits the name, description, category, schedule and current edit revision to `PATCH /api/habits/:id/schedule`. Edits keep the same quest ID and recorded clears. A conflicting edit returns HTTP 409. Reopen the editor to load the current version. Fixed quests can switch between daily and selected days. Weekly target changes start next Monday.

## v1.5

## First login

Apply [20261216_starter_quests.sql](migrations/20261216_starter_quests.sql) after the weekly goals migration. Existing accounts keep their boards. New accounts receive three ordinary quests when they first open the dashboard. All quests opens initially so the weekend run is visible on weekdays. Deleting any or all starters is permanent. Reapplying the migration preserves this choice.

## Flexible weekly goals

After [v1.4 activity tracking](ACTIVITY.md), apply [20261216_weekly_goals.sql](migrations/20261216_weekly_goals.sql) using the database owner. Deploy the API and reminder workers before the client. Older servers interpret every-day availability as a fixed schedule, so drain old instances before enabling weekly goal creation. The migration is repeatable and existing quests retain their schedules. No new scheduler is required.

In Quests, open Quest options → Weekly target and choose 1–7 days. A player can have one active weekly goal per name and category. A fixed schedule with the same name can coexist. The schedule editor changes the category immediately and the weekly target the following Monday. To change between fixed and weekly modes, archive the original quest and create a new one.

The API accepts an integer `weeklyTarget` on creation and weekly schedule edits. The database calendar determines the Monday start and the distinct days cleared. Completed goals stop accepting clears and daily reminders until Monday. Existing daily reward tiers, activity, party contributions, achievement totals and weekly missions include every clear. Perfect Day and daily streaks use fixed schedules only. Boss HP estimates include the remaining weekly clears that fit before Monday. Reaching a target adds no extra payout.

Activity → Statistics shows lifetime success rates and week-by-week results. Reaching the target credits the week immediately. An unfinished full week breaks the streak at the following Monday reset. A partial starting week or a week interrupted by archiving preserves the streak if unfinished. Daily streak shields are never spent on weekly goals.

Run `node server/tests/achievements.cjs` from the repository root and `node --test tests/*.test.js` in the client directory. In staging, verify the same goal in two sessions, including simultaneous attempts on the final day, and check a subscribed device after reaching its target.

## Quest board v1.2

## Weekly boss rollout

After the v1.1 quest and achievement migrations, apply [20261215_boss.sql](migrations/20261215_boss.sql) before deploying the server and client together. The migration adds weekly results, ticket balances, four achievement definitions and a stats function. The first hit after deployment starts the fight. Previous completions do not deal retroactive damage.

Apply [20261215_boss_collectibles.sql](migrations/20261215_boss_collectibles.sql) after the boss migration and before updating the API. It credits one permanent badge per defeated boss, including wins with expired rewards. Each badge can be pinned and grants a one-time 10-shard reward in Achievements. The weekly reward remains separate. The boss dialog previews next Monday’s opponent and shows the last 12 completed weeks in which the player attacked.

Bosses rotate every Monday in the game time zone, starting with Verdant Slime King on December 14, 2026. The first hit locks HP at 80% of potential damage, rounded up. Count today through Sunday at 10 per scheduled quest, 25 per scheduled day and 30 for each unpaid weekly goal reachable from that schedule alone. A player with one quest every day starting Monday faces 244 HP. Existing battles keep their saved HP.

Each completion deals 10 damage plus 20 for a multiple of seven in that habit’s streak and 30 per newly earned weekly mission. A Perfect Day adds 25 once. Equipment adds up to 30%, and a 10% critical chance doubles the whole hit. Lifetime damage excludes overkill.

Claim a victory before Monday for 150 gems, 50 shards and one standard gacha ticket. Tickets carry over. The free pull button in the shop spends one ticket. Shard purchases remain separate.

Existing push subscribers can enable Weekly boss in Settings. The reminder job checks for a new boss Monday at 09:00, victory on the next run while unclaimed, expiry Sunday at 00:00 and unclaimed rewards Sunday at 18:00. Use the v1.1 scheduler below.

## Quest board v1.1

Apply [20261215_quests.sql](migrations/20261215_quests.sql) in the game database after the existing migrations and before rolling out the API. Run `npm ci` in `server`. Deploy the API and client together. Existing quests default to every day. The game uses the PostgreSQL session time zone for weekday selection, reset, mission periods and reminders.

A quest completion that clears the last scheduled quest grants 10 extra gems once per day. Editing a schedule or deleting a quest alone does not pay a bonus. On Monday the weekly counters restart. Clearing 10 quests pays 30 gems, playing on 4 distinct days pays 25, and earning 3 Perfect Days pays 40. Awards are automatic on completion. The first week includes existing activity from that week for quest and active day goals.

## Enable Web Push

1. From `server`, run `npx web-push generate-vapid-keys` once. Keep the same pair across deployments. Store the private key only on the server.
2. Set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` (a contact such as `mailto:admin@example.com`) in the API environment. Without these, the rest of the game works and the client explains that push is unavailable.
3. For an always-running Node server set `PUSH_SCHEDULER=true`. The API checks on startup and every minute. For serverless hosting set a random `CRON_SECRET` and schedule an authenticated GET to `/api/cron/reminders` every minute with an `Authorization: Bearer <CRON_SECRET>` header. The route is disabled without the secret.
4. Serve the client over HTTPS or localhost. In Settings → Notifications, enable push and allow the browser prompt. Subscriptions belong to the current browser profile. Enabling another account on the same browser transfers the subscription. Turn push off on shared devices before signing out.
5. Check with a subscribed device and an unfinished quest at 09:00 game time. Streak reminders run at 20:00 for unfinished quests with a streak. Weekly reminders run Monday at noon. Each category is sent at most once per game day per device. Failed deliveries can retry within that hour. Expired subscriptions are removed.

## Local verification

Run `node server/tests/achievements.cjs` from the repository root to simulate four weeks of daily quest completions through the local API. The in-memory database uses Jakarta time for this scenario. The test checks Sunday claims at 23:59:59 and Monday resets at 00:00:00, including an expired reward, an unfinished boss, the year boundary, weekly counters and ticket carryover. It leaves your system clock and live database untouched.

For first-time setup, see [tests/achievements.cjs](tests/achievements.cjs). Authentication and push delivery are simulated. No real VAPID credentials are needed.
