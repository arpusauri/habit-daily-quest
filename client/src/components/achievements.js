export const bossBadges = {
  bossNature: ["Verdant Crown", "Verdant Slime King"],
  bossFire: ["Ember Crest", "Infernal Knight"],
  bossIce: ["Glacier Scale", "Frostbound Dragon"],
  bossDarkness: ["Eclipse Seal", "Shadow Monarch"],
};

const milestones = [
  ["bossWins", "Defeat", "weekly boss", [[1, "First Blood"], [10, "Boss Hunter"]]],
  ["bossRun", "Defeat bosses for", "consecutive week", [[4, "Unstoppable"]]],
  ["bossDamage", "Deal", "", [[10000, "Heavy Hitter"]]],
  ...Object.entries(bossBadges).map(([stat, [name]]) => [stat, "Defeat", "", [[1, name]]]),
  ["totalQuestsCompleted", "Complete", "quest", [
    [1, "First steps"], [25, "Quest regular"], [100, "Centurion"], [500, "Quest master"],
  ]],
  ["activeDays", "Complete quests on", "day", [
    [7, "Seven active days"], [30, "Steady rhythm"], [100, "Daily legend"],
  ]],
  ["level", "Reach level", "", [
    [5, "Rising star"], [10, "Veteran"], [25, "Elite"],
  ]],
  ["totalPulls", "Make", "pull", [
    [1, "First roll"], [20, "On a roll"], [100, "Hundred club"],
  ]],
  ["cosmeticsCount", "Own", "item", [
    [1, "Starter kit"], [5, "Curator"], [10, "Collector"],
  ]],
];

export function getAchievements(player) {
  return milestones.flatMap(([stat, verb, unit, tiers]) =>
    tiers.map(([goal, name]) => {
      const id = stat + "_" + goal;
      const record = player.achievements?.find(row => row.id === id);
      // Older APIs supply only totals. They cannot authorize badge or claim actions.
      const saved = player.achievementIds ?? player.achievements?.map(row => row.id);
      const value = saved?.includes(id) ? goal : player[stat] ?? 0;
      const plural = goal === 1 ? "" : unit.endsWith("boss") ? "es" : "s";
      const noun = unit ? ` ${unit}${plural}` : "";
      return {
        id, stat, name, goal, record,
        description: bossBadges[stat] ? "Defeat " + bossBadges[stat][1] :
          stat === "bossDamage" ? "Deal 10,000 boss damage" :
          `${verb} ${goal}${noun}`,
        progress: Math.min(value, goal),
        unlocked: saved ? saved.includes(id) : value >= goal,
      };
    }),
  );
}
