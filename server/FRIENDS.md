# Friends and leaderboards v1.3

Apply [20261215_friends.sql](migrations/20261215_friends.sql), [20261215_social.sql](migrations/20261215_social.sql), then [20261215_parties.sql](migrations/20261215_parties.sql) before deploying the API and client. All three are safe to rerun. Existing friends remain connected. Earlier duo damage does not carry over. Previously claimed co-op rewards still count for the current week. The game uses the database session time zone for daily and weekly resets.

Open Leaderboard → Manage friends to send requests by numeric UID, review received and sent requests, and remove friends. The list refreshes when opened, after an action, or through Refresh friends. Only the recipient can accept or decline. Either player can remove an accepted friendship.

Global is the default leaderboard. Friends ranks the current player and accepted friends before search and pagination. Level and streak use the existing scoring rules. Friendships do not change public profile visibility. The API returns only the signed-in player’s connections with UID, username, level and relationship status.

## Social tab

Open Leaderboard → Social to cheer a friend, return a cheer, or cheer all remaining friends. Each direction is available once per pair per day. Sending is free. Each of the first five sent earns 2 gems and each of the first five received earns 5 gems. These limits are independent. Removing and adding the same friend does not reset either limit. The app checks for unseen cheers when opened, when visible again and every minute while visible. In-app alerts group the past seven days of unseen cheers from current friends. Currency is credited at send time.

The feed shows up to 30 recent milestones from the last seven game days. It includes Perfect Days, level ups and personal boss victories earned after friendship acceptance. Removing a friend ends feed access. Joined parties are separate from friendships. The server records a completion time and milestone fields for each new completion. It excludes habit names, habit identifiers and descriptions. Existing completions are not backfilled.

## Weekly parties

Open Quests → Weekly party or Leaderboard → Social. Create a lobby and invite friends individually, or accept an invitation. Pending invites reserve seats. Creating or joining clears other pending invitations. The leader can cancel invites, remove members or disband before starting. The party shares only usernames and damage totals.

The leader starts the Twin Drakes fight with two to four players. Starting cancels pending invites and closes recruitment. HP is 10 per player per remaining day, including today. Four players starting Monday face 280 HP. Every subsequent completed quest deals 10 damage in addition to personal boss progress. Focus Mode hides the card without stopping contributions.

At least two players must contribute. Each contributing member may claim 50 gems once per week across all parties. A player who leaves keeps no claim on that party and cannot rejoin an active fight. Their damage remains in the team total. Leaving or removing friends does not reset weekly payouts. Parties and unclaimed rewards expire on Monday.

Run `node server/tests/achievements.cjs` from the repository root with the isolated test setup described in [QUESTS.md](QUESTS.md). The suite checks access controls, request direction, duplicate prevention, both rankings, search, removal, cheer rewards, feed visibility, co-op progress and resets.
