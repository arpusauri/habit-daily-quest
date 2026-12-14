export const ITEM_NAME_MAP = {
  r_blue: "Cyan Border",
  gold: "Gilded Frame",
  prism: "Prism Frame",
  flare: "Solar Flare Frame",
  mono: "Typewriter Font",
  r_pink: "Pink Text Font",
  sr_dark: "Obsidian Dark Theme",
  sr_gold: "Golden Name Tag",
  ssr_matrix: "Animated Cyberpunk Matrix",
  ssr_starforge: "Starforge Celestial Theme",
  ssr_notepad: "Notepad Theme",
  shop_aurora: "Aurora Dream Theme",
  shop_crown: "Diamond Crown Tag",
};

export const bonusStyles = [
  { id: "gold", parent: "sr_gold", rarity: "SR", category: "BORDERS" },
  { id: "prism", parent: "shop_crown", rarity: "SSR", category: "BORDERS" },
  { id: "flare", level: 25, rarity: "SSR", category: "BORDERS" },
  { id: "mono", parent: "ssr_notepad", rarity: "SSR", category: "TITLES" },
];

export const themeIds = ["sr_dark", "ssr_matrix", "shop_aurora", "ssr_starforge", "ssr_notepad"];

export function equipmentSlot(id) {
  if (themeIds.includes(id)) return "equipped_theme";
  if (["r_blue", "gold", "prism", "flare"].includes(id)) return "equipped_border";
  return "equipped_font";
}

export function inventoryStyles(player) {
  const ids = new Set((player.inventory ?? []).map(item => item?.id ?? item));
  for (const style of bonusStyles) {
    if (style.level ? player.level >= style.level : ids.has(style.parent)) ids.add(style.id);
  }
  return [...ids];
}

export function profileExtras(options, itemId) {
  const extras = bonusStyles.filter(style => style.parent === itemId).map(style => ITEM_NAME_MAP[style.id]);
  for (const field of ["avatar", "banner"]) {
    const option = options?.[field]?.find(choice => choice.item === itemId);
    if (option) extras.push(option.label + " " + field);
  }
  return extras.join(", ");
}
