import test from "node:test";
import assert from "node:assert/strict";
import { growth } from "../src/components/companionGrowth.js";

test("companions use lifetime clears and evolve exactly at each threshold", () => {
  for (const [total, stage, remaining] of [
    [0, "Hatchling", 25], [24, "Hatchling", 1], [25, "Scout", 75],
    [99, "Scout", 1], [100, "Guardian", 0], [1500, "Guardian", 0],
  ]) {
    assert.equal(growth(total).stage.name, stage);
    assert.equal(growth(total).remaining, remaining);
  }
});
