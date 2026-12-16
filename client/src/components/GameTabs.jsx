const tabs = [
  { key: "quests", label: "Quests", icon: "M9 5H5v16h14V5h-4M9 3h6v4H9zM8 14l3 3 5-6" },
  { key: "heatmap", label: "Activity", icon: "M4 20V10h3v10zM11 20V4h3v16zM18 20v-7h3v7z" },
  { key: "leaderboard", label: "Leaderboard", short: "Ranks", icon: "M7 3h10v6a5 5 0 0 1-10 0zM7 5H3v2q0 5 5 5m9-7h4v2q0 5-5 5m-4 2v6m-4 1h8" },
  { key: "inventory", label: "Inventory", icon: "M5 20V10a7 7 0 0 1 14 0v10H5zM9 20v-6h6v6M10 9h4" },
  { key: "shop", label: "Shops", short: "Shop", icon: "M3 10l2-6h14l2 6q-2 4-6 1-3 3-6 0-4 3-6-1zM5 12v8h14v-8M10 20v-5h4v5" },
];

export default function GameTabs({ activeTab, onSelect }) {
  return (
    <nav aria-label="Main" className="game-tabs fixed bottom-0 inset-x-0 grid grid-cols-5 bg-panel border-t border-line lg:static lg:flex lg:gap-1 lg:border-0 lg:bg-transparent">
      {tabs.map(({ key, label, short, icon }) => (
        <button key={key} type="button" aria-current={key === activeTab ? "page" : undefined}
          onClick={() => onSelect(key)}
          className="group flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold text-muted aria-[current=page]:text-brand cursor-pointer lg:relative lg:px-3 lg:text-sm lg:text-white lg:aria-[current=page]:text-white lg:hover:bg-white/15">
          <span className="grid h-7 w-11 place-items-center rounded-full group-aria-[current=page]:bg-tint lg:hidden">
            <svg className="size-5" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
              <path d={icon} />
            </svg>
          </span>
          <span className="lg:hidden">{short ?? label}</span>
          <span className="hidden lg:inline">{label}</span>
          <span className="hidden lg:group-aria-[current=page]:block absolute inset-x-0 bottom-0 h-1 bg-highlight" />
        </button>
      ))}
    </nav>
  );
}
