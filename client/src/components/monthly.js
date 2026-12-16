const day = 86400000;

// The server sends game dates. Keep calendar math independent of the device zone.
export function monthCalendar({ month, resets }, today) {
  const start = new Date(month + "-01T00:00:00Z");
  const reset = new Date(resets + "T00:00:00Z");
  const date = new Date(today + "T00:00:00Z");
  return {
    title: start.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }),
    resetLabel: reset.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
    days: (reset - start) / day,
    daysLeft: (reset - date) / day - 1,
    offset: (start.getUTCDay() + 6) % 7,
    today: date.getUTCDate(),
  };
}

export function applyMonthlyClaim(player, receipt) {
  const monthly = player.questProgress?.monthly;
  if (player.id !== receipt.id || monthly?.month !== receipt.month || monthly.claimed) return player;
  const { skins, reward } = monthly;
  const owned = skins.some(s => s.id === reward.id) ? skins : [...skins, reward];
  return { ...player, questProgress: { ...player.questProgress, monthly: { ...monthly, claimed: true, skins: owned } } };
}
