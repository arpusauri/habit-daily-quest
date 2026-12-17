// Date keys are database calendar days. UTC arithmetic avoids local DST shifts.
export const dayKey = date => date.toISOString().slice(0, 10);
export const asDate = day => new Date(day + "T00:00:00Z");
export function advance(day, amount) {
  const date = asDate(day);
  date.setUTCDate(date.getUTCDate() + amount);
  return dayKey(date);
}
export const weekday = day => asDate(day).getUTCDay() || 7;
export const label = (day, options) => asDate(day).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });

export function period(day, unit, shift = 0) {
  if (unit === "week") {
    const start = advance(day, 1 - weekday(day) + shift * 7);
    return { start, end: advance(start, 6) };
  }
  const date = asDate(day);
  date.setUTCMonth(date.getUTCMonth() + shift, 1);
  const start = dayKey(date);
  date.setUTCMonth(date.getUTCMonth() + 1, 0);
  return { start, end: dayKey(date) };
}

export function indexActivity(data) {
  const totals = new Map(data.totals.map(row => [row.date, row.count]));
  const habits = data.habits.map(h => ({ ...h, completed: new Set(h.clears) }));
  const earliest = habits.reduce((start, h) => {
    const first = h.schedules[0]?.since;
    return first && (!start || first < start) ? first : start;
  }, null);
  const year = [];
  let streak = 0, longest = 0, active = 0, peak = 0;
  for (let offset = -364; offset <= 0; offset++) {
    const date = advance(data.today, offset);
    const count = totals.get(date) ?? 0;
    year.push({ date, count, level: [1, 3, 5, 10].filter(n => count >= n).length });
    if (count) active++;
    peak = Math.max(peak, count);
    streak = count ? streak + 1 : 0;
    longest = Math.max(streak, longest);
  }
  return { today: data.today, zone: data.zone, totals, habits, earliest, year, longest, active, peak,
    victories: data.victories, challenge: data.challenge };
}

// Only these aggregate values and public seasonal artwork reach the exported card.
export function monthlyRecap(index, day) {
  const { start, end } = period(day, "month");
  const through = end < index.today ? end : index.today;
  let clears = 0, active = 0, best = 0, run = 0;
  for (let date = start; date <= through; date = advance(date, 1)) {
    const count = index.totals.get(date) ?? 0;
    clears += count;
    if (count > 0) active++;
    run = count > 0 ? run + 1 : 0;
    best = Math.max(best, run);
  }
  const month = start.slice(0, 7);
  const { goal, rewards } = index.challenge;
  const { id, species } = rewards[asDate(start).getUTCMonth()];
  return {
    month, through, partial: through < end, clears, active, best,
    wins: index.victories[month] ?? 0, goal, skin: id, species,
  };
}

export function reportFor(index, range) {
  const rows = index.habits.map(habit => ({ habit, due: 0, done: 0 }));
  const days = [];
  let done = 0, due = 0, total = 0;
  for (let day = range.start; day <= range.end; day = advance(day, 1)) {
    const entries = [];
    const future = day > index.today;
    const dow = weekday(day);
    const count = index.totals.get(day) ?? 0;
    total += count;
    if (!future) for (const row of rows) {
      const { habit } = row;
      const schedule = habit.schedules.findLast(s => s.since <= day);
      const cleared = habit.completed.has(day);
      // Flexible goals have a weekly denominator. Only actual clears belong on the calendar.
      if (habit.weekly) {
        if (cleared) entries.push({ habit, status: "Cleared" });
        continue;
      }
      if (!cleared && !schedule?.days.includes(dow)) continue;
      entries.push({ habit, status: cleared ? "Cleared" : day === index.today ? "Pending" : "Missed" });
      // A completion remains earned if the schedule was changed later that day.
      // Legacy last-clear timestamps cannot establish a historical denominator.
      if (!schedule) continue;
      due++;
      row.due++;
      if (cleared) { done++; row.done++; }
    }
    days.push({ day, entries, count, future });
  }
  return { days, rows, total, done, due };
}

export const rate = (done, due) => due ? Math.round(100 * done / due) + "%" : "—";
