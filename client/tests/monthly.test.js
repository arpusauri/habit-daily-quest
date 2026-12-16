import test from "node:test";
import assert from "node:assert/strict";
import { applyMonthlyClaim, monthCalendar } from "../src/components/monthly.js";

test("monthly calendar starts on Monday and uses game dates across leap day and year end", () => {
  const feb = { month: "2028-02", resets: "2028-03-01" };
  assert.deepEqual(monthCalendar(feb, "2028-02-29"), {
    title: "February 2028", resetLabel: "Mar 1", offset: 1, days: 29, daysLeft: 0, today: 29,
  });
  const dec = monthCalendar({ month: "2026-12", resets: "2027-01-01" }, "2026-12-16");
  assert.equal(dec.days, 31);
  assert.equal(dec.daysLeft, 15);
  assert.equal(dec.resetLabel, "Jan 1");
  assert.equal(monthCalendar({ month: "2027-02", resets: "2027-03-01" }, "2027-02-01").offset, 0);
});

test("a claim adds a permanent skin once and ignores stale account or month responses", () => {
  const reward = { id: "frostleaf", species: "sprig", name: "Frostleaf Sprig" };
  const receipt = { id: 7, month: "2026-12" };
  const player = { id: 7, questProgress: { monthly: { month: receipt.month, reward, skins: [] } } };
  assert.equal(applyMonthlyClaim(player, { ...receipt, id: 2 }), player);
  assert.equal(applyMonthlyClaim(player, { ...receipt, month: "2026-11" }), player);
  const updated = applyMonthlyClaim(player, receipt);
  assert.equal(updated.questProgress.monthly.claimed, true);
  assert.deepEqual(updated.questProgress.monthly.skins, [reward]);
  assert.equal(applyMonthlyClaim(updated, receipt), updated);
  const repeat = { ...player, questProgress: { monthly: { ...player.questProgress.monthly, skins: [reward] } } };
  assert.deepEqual(applyMonthlyClaim(repeat, receipt), updated);
});
