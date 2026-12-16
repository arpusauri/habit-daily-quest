import test from "node:test";
import assert from "node:assert/strict";
import { nextReminder } from "../src/components/reminder.js";

const plan = {
  now: new Date("2027-04-18T23:50:00Z"), // Monday 06:50 in Jakarta
  zone: "Asia/Jakarta", time: "07:32", days: [1,2,3,4,5,6,7],
  habit: { id: 12 }, gameDay: "2027-04-19",
};

test("preview uses game time and handles selected days and passed reminders", () => {
  assert.deepEqual(nextReminder(plan), { date:"2027-04-19", offset:0 });
  assert.equal(nextReminder({...plan,days:[6,7]}).offset,5);
  assert.equal(nextReminder({...plan,days:[1],time:"06:50"}).offset,7);
  assert.equal(nextReminder({...plan,time:"00:00"}).offset,1);
  assert.equal(nextReminder({...plan,time:null}),null);
});

test("today's clear or delivery skips today and a met weekly goal waits for Monday", () => {
  assert.equal(nextReminder({...plan,habit:{is_completed:true}}).offset,1);
  assert.equal(nextReminder({...plan,device:{day:plan.gameDay,delivered:[12]}}).offset,1);
  assert.equal(nextReminder({...plan,device:{day:plan.gameDay,delivered:[13]}}).offset,0);
  assert.equal(nextReminder({...plan,device:{day:"2027-04-18",delivered:[12]}}).offset,0);
  assert.equal(nextReminder({...plan,habit:{weekly:{week:plan.gameDay,met:true}}}).offset,7);
  assert.equal(nextReminder({...plan,habit:{archived:true}}),null);
});
