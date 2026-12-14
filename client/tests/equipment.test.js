import test from "node:test";
import assert from "node:assert/strict";
import { inventoryStyles, equipmentSlot, themeIds } from "../src/components/itemNames.js";

test("each theme changes only the theme slot", () => {
  assert.equal(themeIds.length, 5);
  for (const theme of themeIds) assert.equal(equipmentSlot(theme), "equipped_theme");
});

test("bonus inventory styles follow ownership without adding collectibles", () => {
  const inventory = ["r_blue", "sr_gold", "shop_crown", "ssr_notepad"];
  const styles = inventoryStyles({ inventory, level: 24 });
  assert.deepEqual(styles, [...inventory, "gold", "prism", "mono"]);
  assert.equal(inventory.length, 4);
  assert.deepEqual(inventoryStyles({ inventory: [], level: 25 }), ["flare"]);
  for (const frame of ["gold", "prism", "flare", "r_blue"]) {
    assert.equal(equipmentSlot(frame), "equipped_border");
  }
  for (const font of ["r_pink", "sr_gold", "shop_crown", "mono"]) {
    assert.equal(equipmentSlot(font), "equipped_font");
  }
});

test("legacy card styles cannot grant or override equipment", () => {
  const profile = { frame: "prism", theme: "ssr_matrix", font: "mono" };
  assert.deepEqual(inventoryStyles({ profile, inventory: [], level: 1 }), []);
});
