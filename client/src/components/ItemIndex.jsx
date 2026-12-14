import { useEffect, useRef, useState } from "react";

const MASTER_ITEMS = [
  {
    id: "r_blue",
    name: "Cyan Border",
    rarity: "R",
    category: "BORDERS",
    desc: "Border warna cyan yang elegan.",
  },
  {
    id: "r_pink",
    name: "Pink Text Font",
    rarity: "R",
    category: "TITLES",
    desc: "Font dengan warna pink ceria.",
  },
  {
    id: "sr_dark",
    name: "Obsidian Dark Theme",
    rarity: "SR",
    category: "THEMES",
    desc: "Tema gelap yang misterius.",
  },
  {
    id: "sr_gold",
    name: "Golden Name Tag",
    rarity: "SR",
    category: "TITLES",
    desc: "Nametag emas berkilau sultan.",
  },
  {
    id: "ssr_matrix",
    name: "Animated Cyberpunk Matrix",
    rarity: "SSR",
    category: "THEMES",
    limited: true,
    desc: "Animasi hujan kode matrix. Eksklusif Limited Banner!",
  },
  {
    id: "ssr_starforge",
    name: "Starforge Celestial Theme",
    rarity: "SSR",
    category: "THEMES",
    desc: "Langit malam berbintang bertabur cahaya emas.",
  },
  {
    id: "shop_aurora",
    name: "Aurora Dream Theme",
    rarity: "SR",
    category: "THEMES",
    shopOnly: true,
    desc: "Cahaya aurora ungu-fuchsia. Eksklusif Shop!",
  },
  {
    id: "shop_crown",
    name: "Diamond Crown Tag",
    rarity: "SSR",
    category: "TITLES",
    shopOnly: true,
    desc: "Nametag gradient shimmer. Eksklusif Shop!",
  },
];

const CATEGORIES = [
  { id: "ALL", label: "All" },
  { id: "THEMES", label: "Themes" },
  { id: "BORDERS", label: "Borders" },
  { id: "TITLES", label: "Titles & Fonts" },
];

const RARITY_ORDER = { SSR: 1, SR: 2, R: 3 };
const RARITY_STYLE = {
  R: { badge: "bg-sky-100 text-sky-700", accent: "border-t-sky-400" },
  SR: { badge: "bg-purple-100 text-purple-700", accent: "border-t-purple-400" },
  SSR: { badge: "bg-amber-100 text-amber-700", accent: "border-t-amber-400" },
};

const ItemIndex = ({ userData, onClose }) => {
  const [activeCategory, setActiveCategory] = useState("ALL");
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const inventory = Array.isArray(userData?.inventory) ? userData.inventory : [];
  const ownedIds = new Set(inventory.map((item) => item?.id ?? item));
  const ownedCount = MASTER_ITEMS.filter((item) => ownedIds.has(item.id)).length;
  const visibleItems = MASTER_ITEMS.filter(
    (item) => activeCategory === "ALL" || item.category === activeCategory,
  ).sort((a, b) => RARITY_ORDER[a.rarity] - RARITY_ORDER[b.rarity]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="item-index-title"
      aria-describedby="item-index-count"
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 m-auto max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-2xl overflow-hidden rounded-lg border border-gray-200 bg-white p-0 text-gray-900 shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm"
    >
      <div className="flex max-h-[85dvh] flex-col">
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-gray-200 px-4 py-4 sm:px-6">
          <div>
            <h2 id="item-index-title" className="text-xl font-black text-[#1e720f]">
              Item Index
            </h2>
            <p id="item-index-count" className="mt-0.5 text-xs text-gray-500">
              {ownedCount} / {MASTER_ITEMS.length} unlocked
            </p>
          </div>
          <button
            type="button"
            aria-label="Close Item Index"
            onClick={onClose}
            className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-md text-xl font-bold text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-[#1e720f]"
          >
            <span aria-hidden="true">&times;</span>
          </button>
        </header>

        <div
          role="group"
          aria-label="Item categories"
          className="flex shrink-0 gap-5 overflow-x-auto border-b border-gray-200 bg-gray-50 px-4 sm:gap-6 sm:px-6"
        >
          {CATEGORIES.map((category) => (
            <button
              key={category.id}
              type="button"
              aria-pressed={activeCategory === category.id}
              onClick={() => setActiveCategory(category.id)}
              className={`shrink-0 cursor-pointer whitespace-nowrap border-b-4 px-0.5 pt-3 pb-2 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1e720f] ${
                activeCategory === category.id
                  ? "border-[#1e720f] text-[#1e720f]"
                  : "border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700"
              }`}
            >
              {category.label}
            </button>
          ))}
        </div>

        <div className="min-h-0 overflow-y-auto p-4 sm:p-6">
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
            {visibleItems.map((item) => {
              const isOwned = ownedIds.has(item.id);
              const rarity = RARITY_STYLE[item.rarity];

              return (
                <li
                  key={item.id}
                  className={`flex flex-col gap-2 rounded-xl border border-t-4 border-gray-200 p-4 ${
                    isOwned ? `bg-white shadow-sm ${rarity.accent}` : "border-t-gray-300 bg-gray-50"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`rounded px-2 py-0.5 text-[10px] font-black ${rarity.badge}`}>
                        {item.rarity}
                      </span>
                      {item.limited && (
                        <span className="rounded bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                          Limited
                        </span>
                      )}
                      {item.shopOnly && (
                        <span className="rounded bg-fuchsia-50 px-2 py-0.5 text-[10px] font-bold text-fuchsia-700">
                          Shop Exclusive
                        </span>
                      )}
                    </div>
                    <span className={`text-xs font-bold ${isOwned ? "text-[#1e720f]" : "text-gray-500"}`}>
                      {isOwned ? "Owned" : "Locked"}
                    </span>
                  </div>

                  <h3 className={`text-sm font-bold ${isOwned ? "text-gray-900" : "text-gray-600"}`}>
                    {isOwned ? item.name : "???"}
                  </h3>
                  <p className="text-xs leading-relaxed text-gray-600">
                    {isOwned
                      ? item.desc
                      : item.shopOnly
                        ? "Dapatkan item ini dari Shop menggunakan Shards."
                        : item.limited
                          ? "Dapatkan item ini dari Limited Banner."
                          : "Dapatkan item ini dari gacha banner untuk membuka koleksi."}
                  </p>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </dialog>
  );
};

export default ItemIndex;
