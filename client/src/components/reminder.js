import { advance, weekday } from "./activity.js";

// Compare wall-clock dates in the game zone, regardless of the device's local zone.
export function nextReminder({ now, zone, time, days, habit, gameDay, device }) {
  if (!time || habit?.archived) return null;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const { year, month, day, hour, minute } = Object.fromEntries(parts.map(p => [p.type, p.value]));
  const today = `${year}-${month}-${day}`;
  const sent = device?.day === today && device.delivered?.includes(habit?.id);
  const cleared = habit?.is_completed && gameDay === today;
  for (let offset = 0; offset <= 7; offset++) {
    if (!offset && (time <= `${hour}:${minute}` || sent || cleared)) continue;
    const date = advance(today, offset);
    if (habit?.weekly?.met && date < advance(habit.weekly.week, 7)) continue;
    if (days.includes(weekday(date))) return { date, offset };
  }
  return null;
}
