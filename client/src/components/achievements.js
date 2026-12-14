const milestones = [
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
      const value = player[stat] ?? 0;
      const noun = unit ? ` ${unit}${goal === 1 ? "" : "s"}` : "";
      return {
        id, stat, name, goal, record,
        description: `${verb} ${goal}${noun}`,
        progress: Math.min(value, goal),
        unlocked: saved ? saved.includes(id) : value >= goal,
      };
    }),
  );
}
