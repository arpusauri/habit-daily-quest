import test from "node:test";
import assert from "node:assert/strict";
import { indexActivity, monthlyRecap, reportFor, period, rate } from "../src/components/activity.js";

test("recap uses only elapsed days, resets streaks and exports an allowlist of totals and art", () => {
  const data = indexActivity({
    today: "2027-01-05", victories: { "2027-01": 1 },
    challenge: { goal: 15, rewards: Array(12).fill({ species: "sprig", id: "frostleaf" }) },
    habits: [{ name: "Private", description: "Sensitive", reminder_time: "08:00", schedules: [], clears: [] }],
    totals: ["2026-12-31","2027-01-01","2027-01-02","2027-01-04","2027-01-05","2027-01-06"]
      .map(date => ({ date, count: 3 })),
  });
  assert.deepEqual(monthlyRecap(data, data.today), {
    month:"2027-01", through:"2027-01-05", partial:true, active:4, best:2, clears:12,
    wins:1, goal:15, species:"sprig", skin:"frostleaf",
  });
  const empty = monthlyRecap(data, "2026-11-10");
  assert.deepEqual([empty.clears,empty.active,empty.best,empty.wins],[0,0,0,0]);
  assert.equal(empty.through,"2026-11-30");
  assert.equal(empty.partial,false);
});

test("flexible goals appear only on clear days and leave the daily rate unchanged", () => {
  const index = indexActivity({today:"2027-03-07", totals:[{date:"2027-03-03",count:1}],
    habits:[{weekly:{target:3},clears:["2027-03-03"],schedules:[{since:"2027-03-01",days:[1,2,3,4,5,6,7]}]}]});
  const report = reportFor(index,period(index.today,"week"));
  assert.equal(report.total,1);
  assert.equal(report.due,0);
  assert.deepEqual(report.days.flatMap(d=>d.entries.map(e=>e.status)),["Cleared"]);
});

test("calendar weeks start Monday and month navigation respects leap years", () => {
  assert.deepEqual(period("2027-01-03","week"),{ start:"2026-12-28", end:"2027-01-03" });
  assert.deepEqual(period("2024-03-31","month",-1),{ start:"2024-02-01", end:"2024-02-29" });
});

test("historical rates exclude archives, future dates and untracked clears", () => {
  const data = indexActivity({today:"2027-02-06",
    totals:[{date:"2027-02-01",count:6},{date:"2027-02-02",count:1}],
    habits:[{clears:["2027-02-01","2027-02-02"],schedules:[
      {since:"2027-02-02",days:[3,4]}, {since:"2027-02-04",days:[]},
      {since:"2027-02-06",days:[6,7]},
    ]}]});
  const report=reportFor(data,period(data.today,"week"));
  assert.equal(report.total,7);
  assert.equal(data.longest,2);
  assert.equal(data.peak,6);
  assert.deepEqual(report.days.map(d=>d.entries[0]?.status),
    ["Cleared","Cleared","Missed",undefined,undefined,"Pending",undefined]);
  assert.equal(rate(report.done,report.due),"33%");
  assert.equal(rate(0,0),"—");
});
