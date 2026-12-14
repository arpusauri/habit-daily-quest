import { useState, useEffect, useRef } from "react";

import LeftArrowIcon from "../assets/icons/left-arrow.svg?react";
import RightArrowIcon from "../assets/icons/right-arrow.svg?react";

const ITEMS_PER_PAGE = 10;

const LeaderboardSection = ({ apiUrl, authFetch, onViewPlayer, refreshTrigger, currentUser, currentUserId }) => {
  const [tab, setTab] = useState("level");
  const [leaderboard, setLeaderboard] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [standing, setStanding] = useState(null);
  const listTopRef = useRef(null);
  const search = searchQuery.trim();

  const changeSearch = (value) => {
    setSearchQuery(value);
    setPage(1);
  };

  const changeTab = (value) => {
    setTab(value);
    setPage(1);
  };

  useEffect(() => {
    const request = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setLoadError(false);
      try {
        const params = new URLSearchParams({ page, q: search });
        const response = await authFetch(
          `${apiUrl}/api/leaderboard/${tab}?${params}`,
          { signal: request.signal },
        );
        if (!response.ok) throw new Error("Could not load leaderboard.");
        const result = await response.json();
        if (request.signal.aborted) return;
        setLeaderboard(result.leaderboard);
        setHasNextPage(result.hasNextPage);
        setStanding(result.standing);
      } catch {
        if (!request.signal.aborted) {
          setLoadError(true);
          setStanding(null);
        }
      } finally {
        if (!request.signal.aborted) setLoading(false);
      }
    }, search ? 300 : 0);

    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [apiUrl, authFetch, page, search, tab, refreshTrigger, currentUser?.level, currentUser?.exp]);

  const getRankBadge = (index) => {
    const actualRank = (page - 1) * ITEMS_PER_PAGE + index + 1;
    return `#${actualRank}`;
  };

  const formatLastSeen = (dateStr) => {
    if (!dateStr) return "—";
    const days = Math.floor((Date.now() - new Date(dateStr)) / 86400000);
    if (days === 0) return "Hari ini";
    if (days === 1) return "Kemarin";
    return `${days} hari lalu`;
  };

  const currentExp = currentUser?.exp || 0;
  const expNeeded = 100 - currentExp;
  const progressPercent = Math.min(100, Math.max(0, currentExp));

  return (
    <div className="w-full flex-1 flex flex-col">
      <div className="flex flex-1 bg-white">
        {/* ── SIDEBAR (DESKTOP) ── */}
        <aside className="w-64 shrink-0 border-r border-gray-200 bg-gray-50 p-4 hidden sm:block">
          <div className="relative mb-6">
            <input
              type="text"
              placeholder="Search Username / UID..."
              value={searchQuery}
              onChange={(e) => changeSearch(e.target.value)}
              className="w-full bg-white border-2 border-[#1e720f]/30 rounded-sm px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-[#053b05] focus:border-[#1e720f] transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => changeSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
          <p className="text-xs font-black text-gray-500 uppercase tracking-wide mb-2">
            Leaderboard Type
          </p>
          <div className="space-y-1">
            {/* Ditambahkan cursor-pointer pada tombol sidebar */}
            <button
              type="button"
              onClick={() => changeTab("level")}
              className={`w-full text-left px-3 py-2.5 rounded-md text-sm font-bold cursor-pointer transition-all ${
                tab === "level"
                  ? "bg-[#51b330]/10 text-[#1e720f] border-[#51b330]"
                  : "text-gray-600 hover:bg-gray-100 border-transparent"
              }`}
            >
              Top Level
            </button>
            <button
              type="button"
              onClick={() => changeTab("streak")}
              className={`w-full text-left px-3 py-2.5 rounded-md text-sm font-bold cursor-pointer transition-all ${
                tab === "streak"
                  ? "bg-[#51b330]/10 text-[#1e720f] border-[#51b330]"
                  : "text-gray-600 hover:bg-gray-100 border-transparent"
              }`}
            >
              Top Streak
            </button>
          </div>
        </aside>

        {/* ── CONTENT ── */}
        <div className="flex-1 min-w-0 p-6">
          <div className="relative mb-4 sm:hidden">
            <input
              type="text"
              placeholder="Cari username / UID..."
              value={searchQuery}
              onChange={(e) => changeSearch(e.target.value)}
              className="w-full bg-white border-2 border-[#1e720f]/30 rounded-sm px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-[#053b05] focus:border-[#1e720f] transition-colors"
            />
          </div>

          {/* TAB BONGKAR-PASANG MOBILE */}
          <div className="flex sm:hidden gap-2 mb-4">
            <button
              type="button"
              onClick={() => changeTab("level")}
              className={`flex-1 py-2 text-xs font-black rounded-md cursor-pointer transition-all ${
                tab === "level"
                  ? "bg-[#51b330] text-white"
                  : "bg-gray-100 text-gray-600"
              }`}
            >
              Top Level
            </button>
            <button
              type="button"
              onClick={() => changeTab("streak")}
              className={`flex-1 py-2 text-xs font-black rounded-md cursor-pointer transition-all ${
                tab === "streak"
                  ? "bg-[#51b330] text-white rounded-l-none border-l-0"
                  : "bg-gray-100 text-gray-600"
              }`}
            >
              Top Streak
            </button>
          </div>

          <div className="flex flex-col lg:flex-row gap-8 items-start w-full">
            {/* KOLOM KIRI: Daftar Peringkat */}
            <div className="flex-1 w-full min-w-0">
              <div
                ref={listTopRef}
                className="flex items-center gap-2 mb-5 pt-2"
              >
                <h3 className="text-lg font-black text-gray-900">
                  {tab === "level" ? "Top Level" : "Top Streak"}
                </h3>
              </div>

              {loading ? (
                <div className="py-16 text-center text-gray-400 text-sm animate-pulse">
                  Loading...
                </div>
              ) : loadError ? (
                <div role="alert" className="py-16 text-center text-red-600 text-sm">
                  Could not load the leaderboard. Try opening it again.
                </div>
              ) : leaderboard.length === 0 ? (
                <div className="py-16 text-center text-gray-400 text-sm">
                  {search
                    ? `Player "${search}" not found.`
                    : "No players found."}
                </div>
              ) : (
                <div className="space-y-2 w-full">
                  {leaderboard.map((player, index) => (
                    <div
                      key={player.id || index}
                      onClick={() => onViewPlayer && onViewPlayer(player.id, player.player_rank, tab)}
                      className={`flex items-center justify-between p-3 border rounded-lg hover:border-[#51b330] hover:bg-green-50/50 cursor-pointer transition-all ${
                        player.id === currentUserId
                          ? "bg-green-50/30 border-[#51b330]"
                          : "bg-white border-gray-200"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`text-base font-bold w-8 text-center ${player.id === currentUserId ? "text-[#1e720f]" : "text-gray-700"}`}
                        >
                          {getRankBadge(index)}
                        </span>
                        <div>
                          <p className="font-bold text-sm text-gray-900 flex items-center gap-2">
                            {player.username}
                            {player.id === currentUserId && (
                              <span className="text-[9px] bg-[#1e720f] text-white px-1.5 py-0.5 rounded-sm uppercase">
                                You
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-gray-500">
                            Last Seen · {formatLastSeen(player.last_login)}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        {tab === "level" ? (
                          <span className="text-xs font-black text-[#1e720f] bg-green-50 border border-green-200 px-2.5 py-1 rounded-md">
                            Lv. {player.level || 1}
                          </span>
                        ) : (
                          <span className="text-xs font-black text-orange-600 bg-orange-50 border border-orange-200 px-2.5 py-1 rounded-md">
                            {player.max_streak || 0} Hari
                          </span>
                        )}
                      </div>
                    </div>
                  ))}

                  {/* KONTROL PAGING */}
                  {!search && (
                    <div className="flex items-center justify-center gap-4 pt-6 mt-4 border-t border-gray-100">
                      <button
                        disabled={page === 1}
                        aria-label="Previous Page"
                        onClick={() => {
                          setPage((p) => p - 1);
                          setTimeout(() => {
                            if (listTopRef.current) {
                              listTopRef.current.scrollIntoView({
                                behavior: "smooth",
                                block: "start",
                              });
                            }
                          }, 100);
                        }}
                        className="flex items-center justify-center text-gray-700 bg-gray-100 hover:bg-gray-200 disabled:opacity-30 disabled:cursor-not-allowed p-3 rounded-lg transition-colors cursor-pointer"
                      >
                        <LeftArrowIcon className="w-4 h-4" />
                      </button>

                      <span className="text-sm font-bold text-gray-400 min-w-[3rem] text-center">
                        {page}
                      </span>

                      <button
                        disabled={!hasNextPage}
                        aria-label="Next Page"
                        onClick={() => {
                          setPage((p) => p + 1);
                          setTimeout(() => {
                            if (listTopRef.current) {
                              listTopRef.current.scrollIntoView({
                                behavior: "smooth",
                                block: "start",
                              });
                            }
                          }, 100);
                        }}
                        className="flex items-center justify-center text-gray-700 bg-gray-100 hover:bg-gray-200 disabled:opacity-30 disabled:cursor-not-allowed p-3 rounded-lg transition-colors cursor-pointer"
                      >
                        <RightArrowIcon className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* KOLOM KANAN: Kartu Statistik Pribadi */}
            <div className="w-full lg:w-[350px] shrink-0 bg-white border border-gray-200 rounded-xl p-6 shadow-sm mt-[50px] lg:mt-[56px]">
              <h3 className="text-sm font-black text-gray-800 mb-5 uppercase tracking-wider">
                Your Standings
              </h3>

              <div className="flex items-center justify-between mb-6">
                <div>
                  <p className="text-xs text-gray-500 font-medium mb-1">
                    Current Rank
                  </p>
                  <p
                    className={`text-4xl font-black ${tab === "level" ? "text-[#1e720f]" : "text-orange-600"}`}
                  >
                    {standing ? `#${standing.rank}` : loading ? "..." : "N/A"}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-gray-500 font-medium mb-1">
                    {tab === "level" ? "Level" : "Best Streak"}
                  </p>
                  <div
                    className={`inline-flex items-center justify-center px-3 py-1 rounded-md text-sm font-black border ${
                      tab === "level"
                        ? "bg-[#e8f5e9] text-[#1e720f] border-[#c8e6c9]"
                        : "bg-orange-50 text-orange-600 border-orange-200"
                    }`}
                  >
                    {tab === "level"
                      ? `Lv. ${currentUser?.level || 1}`
                      : `${standing?.maxStreak || 0} Hari`}
                  </div>
                </div>
              </div>

              <div className="border-t border-gray-100 pt-5">
                <div className="flex justify-between items-center text-sm mb-3">
                  <span className="font-bold text-gray-700">
                    {currentUser?.username || "Player"}
                  </span>
                  {tab === "level" && (
                    <span className="text-[#51b330] font-black">
                      {currentExp} / 100 EXP
                    </span>
                  )}
                </div>

                {tab === "level" && (
                  <>
                    <div className="w-full bg-gray-100 h-2.5 rounded-full overflow-hidden mb-3">
                      <div
                        className="bg-[#51b330] h-full rounded-full transition-all duration-1000 ease-out"
                        style={{ width: `${progressPercent}%` }}
                      ></div>
                    </div>
                    <p className="text-xs text-gray-500 text-center">
                      <span className="font-bold text-gray-700">
                        {expNeeded} EXP
                      </span>{" "}
                      needed to Level Up!
                    </p>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LeaderboardSection;
