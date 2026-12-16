import test from "node:test";
import assert from "node:assert/strict";
import { createQuestQueue } from "../src/questBoard.js";

test("a slow save finishes before refresh and later edits, even after a failed request", async () => {
  const queue = createQuestQueue("player");
  const events = [];
  const save = Promise.withResolvers();
  const first = queue.run(async () => {
    events.push("saving");
    await save.promise;
    events.push("saved");
  });
  const failed = queue.run(() => {
    events.push("conflict");
    throw new Error("stale order");
  });
  const refresh = queue.run(() => events.push("refresh"));
  const edit = queue.run(() => events.push("edit"));
  await Promise.resolve();
  assert.deepEqual(events, ["saving"]);
  save.resolve();
  await first;
  await assert.rejects(failed, /stale order/);
  await Promise.all([refresh, edit]);
  assert.deepEqual(events, ["saving", "saved", "conflict", "refresh", "edit"]);
});

test("sign-out discards late responses and prevents queued writes", async () => {
  const queue = createQuestQueue("player");
  const delayed = Promise.withResolvers();
  let sent = false;
  const read = queue.run(() => delayed.promise);
  const write = queue.run(() => { sent = true; });
  await Promise.resolve();
  queue.cancel();
  delayed.resolve("old board");
  await Promise.all([read, write].map(task => assert.rejects(task, { name: "AbortError" })));
  assert.equal(sent, false);
  assert.equal(await queue.run(() => "fresh board"), "fresh board");
});
