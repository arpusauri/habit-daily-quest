import assert from "node:assert/strict";
import test from "node:test";
import { getAchievements } from "../src/components/achievements.js";

test("a new player starts without earned achievements", () => {
  const badges = getAchievements({ level: 1 });
  assert.equal(badges.length, 24);
  assert.equal(new Set(badges.map(b => b.name)).size, badges.length);
  assert.ok(badges.every(b => !b.unlocked));
});

test("each milestone unlocks at its threshold and caps displayed progress", () => {
  for (const { name, stat, goal } of getAchievements({})) {
    const at = value => getAchievements({ [stat]: value }).find(b => b.name === name);
    assert.equal(at(goal - 1).unlocked, false, name);
    assert.equal(at(goal).unlocked, true, name);
    assert.equal(at(goal + 1).progress, goal, name);
  }
});

test("historical totals unlock all tiers on both personal and public cards", () => {
  const player = { totalQuestsCompleted: 500, activeDays: 100, level: 25, totalPulls: 100, cosmeticsCount: 10,
    bossWins: 10, bossRun: 4, bossDamage: 10000,
    bossNature: 1, bossFire: 1, bossIce: 1, bossDarkness: 1 };
  assert.ok(getAchievements(player).every(b => b.unlocked));
  assert.deepEqual(getAchievements(player), getAchievements({ ...player, inventory: ["ssr_matrix"] }));
});

test("stored unlocks remain earned even if progress drops", () => {
  const record = { id: "level_5", claimedAt: "2026-12-15T00:00:00Z" };
  const badges = getAchievements({ level: 1, achievements: [record] });
  assert.deepEqual(badges.filter(b => b.unlocked).map(b => b.record), [record]);
  const publicBadges = getAchievements({ achievementIds: [record.id] });
  assert.equal(publicBadges.find(b => b.id === record.id).unlocked, true);
  assert.ok(publicBadges.every(b => !b.record));
});

test("each boss has its own pin, independent of total wins", () => {
  const badges = getAchievements({ bossWins: 12, achievementIds: ["bossIce_1"] });
  const earned = badges.filter(b => b.unlocked);
  assert.equal(earned.length, 1);
  assert.equal(earned[0].name, "Glacier Scale");
  assert.equal(earned[0].progress, 1);
});
