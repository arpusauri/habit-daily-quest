export function remaining(deadline) {
  const mins = Math.ceil((Date.parse(deadline) - Date.now()) / 60000);
  if (mins <= 0) return "Expired";
  return mins >= 1440 ? Math.floor(mins / 1440) + "d " + Math.floor(mins / 60 % 24) + "h"
    : Math.floor(mins / 60) + "h " + mins % 60 + "m";
}
