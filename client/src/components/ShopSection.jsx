import { profileExtras } from "./itemNames";
import { useEffect, useState } from "react";

import ShardIcon from "../assets/icons/shard.svg?react";

const RARITY_STYLE = {
  R: {
    badge: "bg-sky-100 text-sky-700",
    accent: "border-sky-400",
  },
  SR: {
    badge: "bg-purple-100 text-purple-700",
    accent: "border-purple-400",
  },
  SSR: {
    badge: "bg-amber-100 text-amber-700",
    accent: "border-amber-400",
  },
};

const ITEM_ICON = {
  r_blue: "🔵",
  r_pink: "🌸",
  sr_dark: "🌙",
  sr_gold: "👑",
  ssr_matrix: "👾",
  ssr_notepad: "\u{1F4DD}",
  ssr_starforge: "\u2728",
  shop_aurora: "🌌",
  shop_crown: "💎",
};

const ShopSection = ({
  apiUrl,
  authFetch,
  userData,
  onRedeemSuccess,
  onBuyTicket,
  onUseTicket,
}) => {
  const [activeTab, setActiveTab] = useState("cosmetics"); // 'cosmetics' | 'boosters'

  const [selectedRarities, setSelectedRarities] = useState(["All"]);
  const [searchQuery, setSearchQuery] = useState("");

  const [shards, setShards] = useState(0);
  const [items, setItems] = useState([]);
  const [ticketPrice, setTicketPrice] = useState(150);
  const [shieldPrice, setShieldPrice] = useState(200);
  const [loading, setLoading] = useState(true);
  const [redeeming, setRedeeming] = useState(null);
  const [buyingShield, setBuyingShield] = useState(false);

  useEffect(() => {
    authFetch(`${apiUrl}/api/shop/items`)
      .then((res) => res.json())
      .then((data) => {
        setShards(data.shards || 0);
        setItems(data.items || []);
        if (data.ticketPrice) setTicketPrice(data.ticketPrice);
        if (data.shieldPrice) setShieldPrice(data.shieldPrice);
      })
      .catch((err) => console.error("Shop fetch error:", err))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiUrl]);

  const handleToggleRarity = (rarity) => {
    if (rarity === "All") {
      if (selectedRarities.includes("All")) {
        setSelectedRarities([]);
      } else {
        setSelectedRarities(["All"]);
      }
    } else {
      let updated = selectedRarities.filter((r) => r !== "All");

      if (updated.includes(rarity)) {
        updated = updated.filter((r) => r !== rarity);
      } else {
        updated.push(rarity);
      }

      setSelectedRarities(updated);
    }
  };

  const handleRedeem = (item) => {
    setRedeeming(item.id);
    authFetch(`${apiUrl}/api/shop/redeem`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemId: item.id }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.error) {
          alert(data.error);
          return;
        }
        setItems((prev) => prev.filter((i) => i.id !== item.id));
        setShards((prev) => prev - item.price);
        if (onRedeemSuccess) onRedeemSuccess(data.user);
      })
      .catch((err) => console.error("Redeem error:", err))
      .finally(() => setRedeeming(null));
  };

  const handleBuyShield = () => {
    if (shards < shieldPrice || buyingShield) return;
    setBuyingShield(true);
    authFetch(`${apiUrl}/api/shop/buy-shield`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.error) {
          alert(data.error);
          return;
        }
        setShards((prev) => prev - shieldPrice);
        if (onRedeemSuccess) onRedeemSuccess(data.user);
      })
      .catch((err) => console.error("Buy shield error:", err))
      .finally(() => setBuyingShield(false));
  };

  const handleBuyTicket = () => {
    if (shards < ticketPrice) return;
    if (onBuyTicket) onBuyTicket();
  };

  // Filter Cosmetics
  const filteredItems = items.filter((item) => {
    if (
      searchQuery &&
      !item.name.toLowerCase().includes(searchQuery.toLowerCase())
    )
      return false;

    if (selectedRarities.includes("All") || selectedRarities.length === 0) {
      return true;
    }

    return selectedRarities.includes(item.rarity);
  });

  // Data & Filter Boosters / Consumables
  const boosterList = [
    {
      id: "ticket",
      name: "Gacha Ticket",
      icon: "🎟️",
      description: "1x pull gratis tanpa Gems",
      price: ticketPrice,
      priceLabel: ticketPrice,
      borderColor: "border-indigo-400",
      disabled: shards < ticketPrice,
      onClick: handleBuyTicket,
    },
    {
      id: "shield",
      name: "Streak Shield",
      icon: "🛡️",
      description: "Melindungi streak semua quest untuk 1 hari terlewat",
      price: shieldPrice,
      priceLabel: buyingShield ? "..." : shieldPrice,
      borderColor: "border-cyan-400",
      disabled: shards < shieldPrice || buyingShield,
      onClick: handleBuyShield,
    },
  ];

  const filteredBoosters = boosterList.filter((item) =>
    item.name.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  return (
    <div className="w-full flex-1 flex flex-col">
      <div className="flex flex-1">
        {/* ── SIDEBAR (DESKTOP) ── */}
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
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted hover:text-copy cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          <p className="text-xs font-black text-muted uppercase tracking-wide mb-3">
            Filters
          </p>

          {activeTab === "cosmetics" ? (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-copy mb-2 mt-4">
                Rarity
              </p>
              {["All", "R", "SR", "SSR"].map((rarity) => {
                const isSelected = selectedRarities.includes(rarity);
                return (
                  <button
                    key={rarity}
                    type="button"
                    onClick={() => handleToggleRarity(rarity)}
                    className="flex items-center gap-2.5 w-full text-left py-1 cursor-pointer group"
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
          ) : (
            <p className="text-xs text-muted font-medium">
              Filter not available for this category.
            </p>
          )}
        </aside>

        {/* ── CONTENT ── */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Top Bar: Tabs & Currency */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between border-b border-line px-3 pt-2 sm:px-6 sm:pt-4 bg-board/50">
            <div className="flex overflow-x-auto hide-scrollbar gap-6 -mb-[1px]">
              <button
                onClick={() => {
                  setActiveTab("cosmetics");
                  setSelectedRarities(["All"]);
                }}
                className={`pb-3 text-sm font-bold whitespace-nowrap transition-all cursor-pointer border-b-4 ${
                  activeTab === "cosmetics"
                    ? "border-brand text-brand"
                    : "border-transparent text-muted hover:text-copy hover:border-edge"
                }`}
              >
                Cosmetics
              </button>
              <button
                onClick={() => setActiveTab("boosters")}
                className={`pb-3 text-sm font-bold whitespace-nowrap transition-all cursor-pointer border-b-4 ${
                  activeTab === "boosters"
                    ? "border-brand text-brand"
                    : "border-transparent text-muted hover:text-copy hover:border-edge"
                }`}
              >
                Consumables
              </button>
            </div>
          </div>

          {/* Item Grid Area */}
          <div className="p-3 sm:p-6 overflow-y-auto flex-1">
            {/* MOBILE SEARCH */}
            <div className="relative mb-3 sm:hidden">
              <input
                type="text"
                placeholder="Search items..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-panel border border-edge rounded-sm px-3 py-2 text-sm text-copy placeholder-muted focus:outline-none focus:ring-1 focus:ring-brand focus:border-brand"
              />
            </div>

            {/* TAB: COSMETICS */}
            {userData.boss_tickets > 0 && (
              <button onClick={onUseTicket} className="mb-4 rounded-sm bg-action text-white font-bold px-4 py-2 cursor-pointer">
                Use free gacha ticket · {userData.boss_tickets} left
              </button>
            )}
            {activeTab === "cosmetics" && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2 sm:gap-4">
                {loading ? (
                  <div className="col-span-full py-16 text-center text-muted text-sm animate-pulse">
                    Loading items...
                  </div>
                ) : filteredItems.length === 0 ? (
                  <div className="col-span-full py-16 text-center text-muted text-sm bg-board rounded-xl border border-line">
                    {items.length === 0
                      ? "Thanks for playing! Wait for more items in the future."
                      : "Item not found."}
                  </div>
                ) : (
                  filteredItems.map((item) => {
                    const extra = profileExtras(userData.profileOptions, item.id);
                    const style = RARITY_STYLE[item.rarity];
                    const canAfford = shards >= item.price;
                    return (
                      <div
                        key={item.id}
                        className={`game-card bg-panel rounded-xl border border-line shadow-sm flex flex-col relative overflow-hidden transition-all hover:shadow-md border-t-4 ${style.accent}`}
                      >
                        <div className="absolute top-2 left-2 flex gap-1">
                          <span
                            className={`w-6 h-6 flex items-center justify-center rounded-full text-[10px] font-black ${style.badge}`}
                          >
                            {item.rarity[0]}
                          </span>
                        </div>
                        {item.shopOnly && (
                          <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-fuchsia-500"></span>
                        )}

                        <div className="flex-1 flex flex-col items-center justify-center p-2 sm:p-4 mt-4">
                          <div className="text-4xl mb-3 drop-shadow-sm">
                            {ITEM_ICON[item.id]}
                          </div>
                          <h4 className="font-bold text-xs text-center text-copy line-clamp-1">
                            {item.name}
                          </h4>
                          {extra && <p className="mt-1 text-center text-[11px] font-semibold text-brand">+ {extra}</p>}
                        </div>

                        <button
                          onClick={() => handleRedeem(item)}
                          disabled={!canAfford || redeeming === item.id}
                          className="w-full bg-board border-t border-line py-2.5 flex justify-center items-center gap-1.5 hover:bg-sunken disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
                        >
                          <ShardIcon className="w-3 h-3 text-white hover:text-muted transition-colors" />
                          <span className="text-xs font-black text-price">
                            {redeeming === item.id ? "..." : item.price}
                          </span>
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* TAB: BOOSTERS / CONSUMABLES */}
            {activeTab === "boosters" && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-4">
                {filteredBoosters.length === 0 ? (
                  <div className="col-span-full py-16 text-center text-muted text-sm bg-board rounded-xl border border-line">
                    Item not found.
                  </div>
                ) : (
                  filteredBoosters.map((booster) => (
                    <div
                      key={booster.id}
                      className={`game-card bg-panel rounded-xl border border-line shadow-sm flex flex-col relative overflow-hidden transition-all hover:shadow-md border-t-4 ${booster.borderColor}`}
                    >
                      <div className="flex-1 flex flex-col items-center justify-center p-2 sm:p-4 mt-2">
                        <div className="text-4xl mb-2 drop-shadow-sm">
                          {booster.icon}
                        </div>
                        <h4 className="font-bold text-xs text-center text-copy">
                          {booster.name}
                        </h4>
                        <p className="text-[10px] text-muted mt-1 text-center leading-tight">
                          {booster.description}
                        </p>
                      </div>
                      <button
                        onClick={booster.onClick}
                        disabled={booster.disabled}
                        className="w-full bg-board border-t border-line py-2.5 flex justify-center items-center gap-1.5 hover:bg-sunken disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
                      >
                        <ShardIcon className="w-3 h-3 text-white hover:text-muted transition-colors" />
                        <span className="text-xs font-black text-price">
                          {booster.priceLabel}
                        </span>
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ShopSection;
