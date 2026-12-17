import { ITEM_NAME_MAP, profileExtras, bonusStyles, inventoryStyles, themeIds } from "./itemNames";
import { useState } from "react";

const RARITY_STYLE = {
  R: { badge: "bg-sky-100 text-sky-700", accent: "border-sky-400" },
  SR: { badge: "bg-purple-100 text-purple-700", accent: "border-purple-400" },
  SSR: { badge: "bg-amber-100 text-amber-700", accent: "border-amber-400" },
};


const SPECIAL_RARITY = {
  ...Object.fromEntries(bonusStyles.map(style => [style.id, style.rarity])),
  shop_aurora: "SR",
  shop_crown: "SSR",
  ssr_starforge: "SSR",
  ssr_notepad: "SSR",
};

const BANNER_TYPE = {
  ssr_matrix: "LIMITED",
  ssr_starforge: "STANDARD",
  ssr_notepad: "STANDARD",
  shop_crown: "LIMITED",
};

const CATEGORIES = [
  {
    id: "THEMES",
    label: "Themes",
    itemIds: themeIds,
  },
  { id: "BORDERS", label: "Borders", itemIds: ["r_blue", "gold", "prism", "flare"] },
  {
    id: "TITLES",
    label: "Titles & Fonts",
    itemIds: ["r_pink", "sr_gold", "shop_crown", "mono"],
  },
];

const Inventory = ({ userData, changeEquipment, equipping, setShowItemIndex }) => {
  const [activeTab, setActiveTab] = useState("THEMES");
  const [selectedRarities, setSelectedRarities] = useState(["All"]);
  const [searchQuery, setSearchQuery] = useState("");

  if (!userData) return null;

  const userInventory = inventoryStyles(userData);

  const handleToggleRarity = (rarity) => {
    if (rarity === "All") {
      setSelectedRarities(selectedRarities.includes("All") ? [] : ["All"]);
      return;
    }
    let updated = selectedRarities.filter((r) => r !== "All");
    updated = updated.includes(rarity)
      ? updated.filter((r) => r !== rarity)
      : [...updated, rarity];
    setSelectedRarities(updated);
  };

  const getRank = (itemId) =>
    SPECIAL_RARITY[itemId] ||
    (itemId.startsWith("ssr_") ? "SSR" : itemId.startsWith("sr_") ? "SR" : "R");

  const matchesRarity = (itemId) => {
    if (selectedRarities.includes("All") || selectedRarities.length === 0)
      return true;
    return selectedRarities.includes(getRank(itemId));
  };

  const matchesSearch = (itemId) => {
    if (!searchQuery.trim()) return true;
    const name = ITEM_NAME_MAP[itemId] || itemId;
    return name.toLowerCase().includes(searchQuery.trim().toLowerCase());
  };

  const activeCategory = CATEGORIES.find((c) => c.id === activeTab);
  const visibleItems = userInventory.filter(
    (itemId) =>
      activeCategory.itemIds.includes(itemId) &&
      matchesRarity(itemId) &&
      matchesSearch(itemId),
  );

  return (
    <div className="w-full flex-1 flex flex-col">
      <div className="flex flex-1">
        {/* ── SIDEBAR ── */}
        <aside className="w-64 shrink-0 border-r border-line bg-board p-4 hidden sm:block">
          <div className="relative mb-6">
            <input
              type="text"
              placeholder="Search items..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-panel border-2 border-brand/30 rounded-sm px-3 py-2 text-sm text-copy placeholder-muted focus:outline-none focus:ring-1 focus:ring-brand focus:border-brand transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted hover:text-copy"
              >
                Clear
              </button>
            )}
          </div>

          <p className="text-xs font-black text-muted uppercase tracking-wide mb-3">
            Rarity
          </p>
          <div className="space-y-1">
            {["All", "R", "SR", "SSR"].map((rarity) => {
              const isSelected = selectedRarities.includes(rarity);
              return (
                <button
                  key={rarity}
                  type="button"
                  onClick={() => handleToggleRarity(rarity)}
                  className="flex items-center gap-2.5 w-full cursor-pointer text-left py-1 group"
                >
                  <div
                    className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${
                      isSelected
                        ? "bg-action border-brand text-white"
                        : "bg-panel border-edge group-hover:border-muted"
                    }`}
                  >
                    {isSelected && (
                      <svg
                        className="w-3 h-3 stroke-current"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth="3.5"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M5 13l4 4L19 7"
                        />
                      </svg>
                    )}
                  </div>
                  <span
                    className={`text-sm ${
                      isSelected
                        ? "font-bold text-copy"
                        : "font-medium text-muted group-hover:text-copy"
                    }`}
                  >
                    {rarity === "All" ? "All" : `Rarity ${rarity}`}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* ── CONTENT ── */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Top Bar: Title */}
          <div className="border-b border-line px-3 pt-2 sm:px-6 sm:pt-4 bg-board/50">
            <h2 className="text-xl font-black text-copy mb-3">
              Inventory ({userInventory.length})
            </h2>

            {/* Tabs + Item Index */}
            <div className="flex items-end justify-between gap-4">
              <div className="flex overflow-x-auto gap-6 -mb-[1px]">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveTab(cat.id)}
                    className={`pb-3 text-sm font-bold whitespace-nowrap cursor-pointer transition-all border-b-4 ${
                      activeTab === cat.id
                        ? "border-brand text-brand"
                        : "border-transparent text-muted hover:text-copy hover:border-edge"
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowItemIndex(true)}
                className="shrink-0 mb-2 text-xs px-3 py-1.5 rounded-md font-bold bg-action text-white hover:bg-action-hover cursor-pointer transition-all"
              >
                Item Index
              </button>
            </div>
          </div>

          {/* Mobile Search + Rarity Filter */}
          <div className="sm:hidden px-3 pt-2">
            <div className="relative mb-3">
              <input
                type="text"
                placeholder="Search items..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-panel border border-edge rounded-sm px-3 py-2 text-sm text-copy placeholder-muted focus:outline-none focus:ring-1 focus:ring-brand focus:border-brand"
              />
            </div>
            <div className="flex gap-2 overflow-x-auto">
              {["All", "R", "SR", "SSR"].map((rarity) => {
                const isSelected = selectedRarities.includes(rarity);
                return (
                  <button
                    key={rarity}
                    type="button"
                    onClick={() => handleToggleRarity(rarity)}
                    className={`shrink-0 px-3 py-1.5 text-xs font-black rounded-md transition-all ${
                      isSelected
                        ? "bg-action text-white"
                        : "bg-sunken text-muted"
                    }`}
                  >
                    {rarity}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Item Grid */}
          <div className="p-3 sm:p-6 flex-1">
            {visibleItems.length === 0 ? (
              <div className="py-16 text-center text-muted text-sm bg-board rounded-xl border border-line">
                {searchQuery
                  ? `Item "${searchQuery}" not found.`
                  : "No items found in this category."}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2 sm:gap-4">
                {visibleItems.map((itemId) => {
                  const rank = getRank(itemId);
                  const extra = profileExtras(userData.profileOptions, itemId);
                  const style = RARITY_STYLE[rank];
                  const bannerType = BANNER_TYPE[itemId];
                  const isExclusive =
                    itemId === "shop_aurora" || itemId === "shop_crown";
                  const isEquipped =
                    userData.equipped_border === itemId ||
                    userData.equipped_font === itemId ||
                    userData.equipped_theme === itemId;

                  return (
                    <div
                      key={itemId}
                      className={`game-card bg-panel rounded-xl border border-line shadow-sm flex flex-col relative overflow-hidden transition-all hover:shadow-md border-t-4 ${style.accent}`}
                    >
                      <div className="absolute top-2 left-2 flex gap-1">
                        <span
                          className={`w-6 h-6 flex items-center justify-center rounded-full text-[10px] font-black ${style.badge}`}
                        >
                          {rank[0]}
                        </span>
                      </div>
                      {isEquipped && (
                        <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-action" />
                      )}

                      <div className="flex-1 flex flex-col items-center justify-center p-2 pt-7 sm:p-4 sm:pt-8 text-center">
                        {activeTab === "THEMES" && (
                          <div data-game-theme={itemId} className="theme-sample mb-2 flex h-12 w-full max-w-36 flex-col gap-1 rounded border border-line p-1.5" aria-hidden="true">
                            <div className="h-2 rounded-sm bg-nav" />
                            <div className="game-card flex flex-1 items-center justify-between rounded-sm border-l-2 border-highlight bg-panel px-2">
                              <span className="h-1 w-1/2 rounded bg-muted" /><span className="h-2 w-1/4 rounded-sm bg-action" />
                            </div>
                          </div>
                        )}
                        {activeTab === "BORDERS" && <span className="profile-frame mb-2 grid size-10 place-items-center rounded-sm font-black" data-frame={itemId}>{userData.username?.[0]}</span>}
                        {activeTab === "TITLES" && <span className="mb-2 rounded-sm bg-nav px-3 py-1"><span className="player-name font-bold" data-font={itemId}>Gambit</span></span>}
                        <h4 className="font-bold text-xs text-copy mb-1.5">
                          {ITEM_NAME_MAP[itemId] || itemId}
                        </h4>
                        {userData.itemBonuses?.[itemId] && (
                          <p className="mb-1 text-xs font-bold text-brand">+{userData.itemBonuses[itemId]}% boss damage</p>
                        )}
                        {extra && <p className="mb-1 text-[11px] font-semibold text-brand">+ {extra}</p>}
                        <div className="flex flex-wrap justify-center gap-1">
                          {bannerType && (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-sunken text-muted">
                              {bannerType}
                            </span>
                          )}
                          {isExclusive && (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-fuchsia-50 text-fuchsia-600">
                              Exclusive
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={equipping}
                        onClick={() => changeEquipment(itemId, isEquipped)}
                        className={`w-full disabled:cursor-wait disabled:opacity-60 border-t py-2.5 text-xs font-black cursor-pointer transition-colors ${
                          isEquipped
                            ? "bg-panel border-line text-danger hover:bg-danger/10"
                            : "bg-action border-highlight text-white hover:bg-action-hover"
                        }`}
                      >
                        {isEquipped ? "Unequip" : "Equip"}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Inventory;
