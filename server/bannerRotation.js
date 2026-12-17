// Slot times are absolute, independent of the API host or a player's clock.
const epoch = Date.parse("2026-12-14T00:00:00+07:00");
const day = 86400000;
const run = 14 * day;
const singleThemeBreak = 7 * day;

function automatic(at, lineup) {
  if (!lineup.length || at < epoch) return null;
  const slotLength = run + (lineup.length === 1 ? singleThemeBreak : 0);
  const slot = Math.floor((at - epoch) / slotLength);
  const start = epoch + slot * slotLength;
  if (at >= start + run) return null;
  const item = lineup[slot % lineup.length];
  return { id: `rotation-${slot}-${item.id}`, name: item.bannerName || item.name,
    item, start, end: start + run };
}

// The latest enabled admin event wins. A scheduled override can shorten an
// automatic slot, and a longer interrupted event can resume afterwards.
function resolveBanners(now, catalog, events) {
  const lineup = catalog.filter(item => item.limited && item.rarity === "SSR" && !item.shopOnly);
  const manual = events.map(row => ({
    id: row.id, name: row.name, start: Number(row.start_ms), end: Number(row.end_ms),
    item: catalog.find(item => item.id === row.rate_up_item_id && item.rarity === "SSR" && !item.shopOnly),
  })).filter(event => event.item && event.end > event.start);

  function at(time) {
    // Events arrive ordered by descending start and id.
    const active = manual.find(e => e.start <= time && time < e.end) || automatic(time, lineup);
    if (!active) return null;
    const end = manual.reduce((until, e) => e.start > time ? Math.min(until, e.start) : until, active.end);
    return { ...active, end };
  }

  const current = at(now);
  const boundary = current?.end ?? now;
  let next = at(boundary);
  let nextStart = boundary;
  if (!next) {
    const cycle = run + singleThemeBreak;
    const restart = boundary < epoch ? epoch : epoch + (Math.floor((boundary - epoch) / cycle) + 1) * cycle;
    nextStart = manual.reduce((until, e) => e.start > boundary ? Math.min(until, e.start) : until,
      lineup.length ? restart : Infinity);
    if (Number.isFinite(nextStart)) next = at(nextStart);
  }
  function describe(event, start) {
    if (!event) return null;
    return {
      id: event.id, name: event.name, rateUpItem: event.item.id, rateUpItemName: event.item.name,
      startDate: new Date(start).toISOString(), endDate: new Date(event.end).toISOString(),
      key: [event.id, event.item.id, event.start, event.end].join(":"),
    };
  }
  const currentBanner = describe(current, current?.start);
  if (current) {
    const remaining = current.end - now;
    Object.assign(currentBanner, { timeRemaining: remaining, daysRemaining: Math.floor(remaining / day),
      hoursRemaining: Math.floor(remaining % day / 3600000) });
  }
  return { isActive: !!current, serverTime: new Date(now).toISOString(),
    currentBanner, nextBanner: describe(next, nextStart) };
}

async function bannerStatus(db, catalog) {
  const { rows } = await db.query(`
    SELECT extract(epoch FROM statement_timestamp()) * 1000 AS now_ms,
      b.id, b.name, b.rate_up_item_id,
      extract(epoch FROM b.start_date::timestamptz) * 1000 AS start_ms,
      extract(epoch FROM b.end_date::timestamptz) * 1000 AS end_ms
    FROM (SELECT 1) clock LEFT JOIN limited_banners b
      ON b.is_active AND b.end_date > statement_timestamp()
    ORDER BY b.start_date DESC, b.id DESC`);
  return resolveBanners(Math.floor(Number(rows[0].now_ms)), catalog, rows);
}

module.exports = { bannerStatus, resolveBanners };
