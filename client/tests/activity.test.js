import test from "node:test";
import assert from "node:assert/strict";
import { indexActivity, reportFor, period, rate } from "../src/components/activity.js";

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
