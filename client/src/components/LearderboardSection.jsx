import { useState, useEffect, useRef } from "react";
import FriendManager from "./FriendManager";
import SocialSection from "./SocialSection";

import LeftArrowIcon from "../assets/icons/left-arrow.svg?react";
import RightArrowIcon from "../assets/icons/right-arrow.svg?react";

const ITEMS_PER_PAGE = 10;

function StreakBadge({ days }) {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-highlight/40 bg-tint px-2 py-1 font-black tabular-nums text-brand">
      {days > 0 && (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className="size-4">
          <path d="M12 2c1 5-4 7-4 11-1-1-2-3-2-4-4 5-2 13 6 13s11-10 4-16c0 2 0 3-1 4 0-3-1-6-3-8Z" />
        </svg>
      )}
      {days > 0 ? `${days} ${days === 1 ? "day" : "days"}` : "No streak"}
    </span>
  );
}

const LeaderboardSection = (props) => {
  const [scope, setScope] = useState("global");
  const [revision, setRevision] = useState(0);
  const [tab, setTab] = useState("level");
  return (
    <div className="flex flex-col flex-1">
      <header className="flex flex-wrap justify-between gap-2 items-center border-b border-line bg-panel px-3 sm:px-6 py-2">
        <div className="flex gap-1 p-1 bg-sunken rounded-sm">
          {["global", "friends", "social"].map(value => (
            <button key={value} aria-pressed={scope === value} onClick={() => setScope(value)}
              className="px-2 sm:px-3 py-2 text-xs font-bold capitalize cursor-pointer rounded-sm text-muted aria-pressed:bg-panel aria-pressed:text-brand aria-pressed:shadow-sm">
              {value}
            </button>
          ))}
        </div>
        <FriendManager {...props} onChange={() => setRevision(n => n + 1)} />
      </header>
      {scope === "social" ?
        <SocialSection key={props.currentUserId} {...props} revision={revision} /> :
        <Rankings key={scope === "friends" ? "friends-" + revision : "global"}
          {...props} scope={scope} tab={tab} setTab={setTab} />}
    </div>
  );
};

const Rankings = ({ apiUrl, authFetch, onViewPlayer, refreshTrigger, currentUser, currentUserId, scope, tab, setTab }) => {
  const [leaderboard, setLeaderboard] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [loadedAt, setLoadedAt] = useState(0);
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
        const params = new URLSearchParams({ page, q: search, scope });
        const response = await authFetch(
          `${apiUrl}/api/leaderboard/${tab}?${params}`,
          { signal: request.signal },
        );
        if (!response.ok) throw new Error("Could not load leaderboard.");
        const result = await response.json();
        if (request.signal.aborted) return;
        setLoadedAt(Date.now());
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
  }, [apiUrl, authFetch, page, search, tab, scope, refreshTrigger, currentUser?.level, currentUser?.exp]);

  const getRankBadge = (index) => {
    const actualRank = (page - 1) * ITEMS_PER_PAGE + index + 1;
    return `#${actualRank}`;
  };

  const formatLastSeen = (dateStr) => {
    if (!dateStr) return "—";
    const days = Math.floor((loadedAt - new Date(dateStr)) / 86400000);
    if (days <= 0) return "Today";
    if (days === 1) return "Yesterday";
    return `${days} days ago`;
  };

  const currentExp = currentUser?.exp || 0;
  const expNeeded = 100 - currentExp;
  const progressPercent = Math.min(100, Math.max(0, currentExp));

  return (
    <div className="w-full flex-1 flex flex-col">
      <div className="flex flex-1">
        {/* ── SIDEBAR (DESKTOP) ── */}
        <aside className="w-64 shrink-0 border-r border-line bg-board p-4 hidden sm:block">
          <div className="relative mb-6">
            <input
              type="text"
              placeholder="Search Username / UID..."
              value={searchQuery}
              onChange={(e) => changeSearch(e.target.value)}
              className="w-full bg-panel border-2 border-brand/30 rounded-sm px-3 py-2 text-sm text-copy placeholder-muted focus:outline-none focus:ring-1 focus:ring-brand focus:border-brand transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => changeSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted hover:text-copy cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
          <p className="text-xs font-black text-muted uppercase tracking-wide mb-2">
            Leaderboard Type
          </p>
          <div className="space-y-1">
            {/* Ditambahkan cursor-pointer pada tombol sidebar */}
            <button
              type="button"
              onClick={() => changeTab("level")}
              className={`w-full text-left px-3 py-2.5 rounded-md text-sm font-bold cursor-pointer transition-all ${
                tab === "level"
                  ? "bg-action/10 text-brand border-highlight"
                  : "text-muted hover:bg-sunken border-transparent"
              }`}
            >
              Top Level
            </button>
            <button
              type="button"
              onClick={() => changeTab("streak")}
              className={`w-full text-left px-3 py-2.5 rounded-md text-sm font-bold cursor-pointer transition-all ${
                tab === "streak"
                  ? "bg-action/10 text-brand border-highlight"
                  : "text-muted hover:bg-sunken border-transparent"
              }`}
            >
              Top Streak
            </button>
          </div>
        </aside>

        {/* ── CONTENT ── */}
        <div className="flex-1 min-w-0 p-3 sm:p-6">
          <div className="relative mb-4 sm:hidden">
            <input
              type="text"
              placeholder="Cari username / UID..."
              value={searchQuery}
              onChange={(e) => changeSearch(e.target.value)}
              className="w-full bg-panel border-2 border-brand/30 rounded-sm px-3 py-2 text-sm text-copy placeholder-muted focus:outline-none focus:ring-1 focus:ring-brand focus:border-brand transition-colors"
            />
          </div>

          {/* TAB BONGKAR-PASANG MOBILE */}
          <div className="flex sm:hidden gap-2 mb-4">
            <button
              type="button"
              onClick={() => changeTab("level")}
              className={`flex-1 py-2 text-xs font-black rounded-md cursor-pointer transition-all ${
                tab === "level"
                  ? "bg-action text-white"
                  : "bg-sunken text-muted"
              }`}
            >
              Top Level
            </button>
            <button
              type="button"
              onClick={() => changeTab("streak")}
              className={`flex-1 py-2 text-xs font-black rounded-md cursor-pointer transition-all ${
                tab === "streak"
                  ? "bg-action text-white rounded-l-none border-l-0"
                  : "bg-sunken text-muted"
              }`}
            >
              Top Streak
            </button>
          </div>

          <div className="flex flex-col lg:flex-row gap-3 lg:gap-8 items-start w-full">
            {/* KOLOM KIRI: Daftar Peringkat */}
            <div className="flex-1 w-full min-w-0">
              <div
                ref={listTopRef}
                className="flex items-center gap-2 mb-5 pt-2"
              >
                <h3 className="text-lg font-black text-copy">
                  {scope === "friends" && "Friends · "}{tab === "level" ? "Top Level" : "Top Streak"}
                </h3>
              </div>

              {loading ? (
                <div className="py-16 text-center text-muted text-sm animate-pulse">
                  Loading...
                </div>
              ) : loadError ? (
                <div role="alert" className="py-16 text-center text-danger text-sm">
                  Could not load the leaderboard. Try opening it again.
                </div>
              ) : leaderboard.length === 0 ? (
                <div className="py-16 text-center text-muted text-sm">
                  {search
                    ? `Player "${search}" not found.`
                    : "No players found."}
                </div>
              ) : (
                <div className="space-y-2 w-full">
                  {leaderboard.map((player, index) => (
                    <div
                      key={player.id || index}
                      onClick={() => onViewPlayer && onViewPlayer(player.id, player.player_rank, scope === "friends" ? "friends-" + tab : tab)}
                      className={`flex items-center justify-between p-3 border rounded-lg hover:border-highlight hover:bg-tint/50 cursor-pointer transition-all ${
                        player.id === currentUserId
                          ? "bg-tint/30 border-highlight"
                          : "bg-panel border-line"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2 pr-2 sm:gap-3">
                        <span
                          className={`text-base font-bold w-8 shrink-0 text-center ${player.id === currentUserId ? "text-brand" : "text-copy"}`}
                        >
                          {player.player_rank ? "#" + player.player_rank : getRankBadge(index)}
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-copy flex items-center gap-2">
                            <span className="truncate" title={player.username}>{player.username}</span>
                            {player.id === currentUserId && (
                              <span className="text-[9px] bg-action text-white px-1.5 py-0.5 rounded-sm uppercase">
                                You
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-muted">
                            Last Seen · {formatLastSeen(player.last_login)}
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0 text-right text-xs">
                        {tab === "level" ? (
                          <span className="text-xs font-black text-brand bg-tint border border-highlight/40 px-2.5 py-1 rounded-md">
                            Lv. {player.level || 1}
                          </span>
                        ) : (
                          <StreakBadge days={player.max_streak} />
                        )}
                      </div>
                    </div>
                  ))}

                  {/* KONTROL PAGING */}
                  {(page > 1 || hasNextPage) && (
                    <div className="flex items-center justify-center gap-4 pt-6 mt-4 border-t border-line">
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
                        className="flex items-center justify-center text-copy bg-sunken hover:bg-edge disabled:opacity-30 disabled:cursor-not-allowed p-3 rounded-lg transition-colors cursor-pointer"
                      >
                        <LeftArrowIcon className="w-4 h-4" />
                      </button>

                      <span className="text-sm font-bold text-muted min-w-[3rem] text-center">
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
                        className="flex items-center justify-center text-copy bg-sunken hover:bg-edge disabled:opacity-30 disabled:cursor-not-allowed p-3 rounded-lg transition-colors cursor-pointer"
                      >
                        <RightArrowIcon className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* KOLOM KANAN: Kartu Statistik Pribadi */}
            <div className="game-card w-full lg:w-[350px] shrink-0 bg-panel border border-line rounded-xl p-3 sm:p-6 shadow-sm lg:mt-[56px]">
              <h3 className="text-sm font-black text-copy mb-5 uppercase tracking-wider">
                Your Standings
              </h3>

              <div className="flex items-center justify-between mb-6">
                <div>
                  <p className="text-xs text-muted font-medium mb-1">
                    {scope === "friends" ? "Rank among friends" : "Current Rank"}
                  </p>
                  <p className="text-4xl font-black text-brand">
                    {standing ? `#${standing.rank}` : loading ? "..." : "N/A"}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-muted font-medium mb-1">
                    {tab === "level" ? "Level" : "Best Streak"}
                  </p>
                  <div className="text-sm">
                    {tab === "level" ? (
                      <span className="inline-flex rounded-md border border-highlight/30 bg-tint px-3 py-1 font-black text-brand">
                        Lv. {currentUser?.level || 1}
                      </span>
                    ) : standing ? (
                      <StreakBadge days={standing.maxStreak} />
                    ) : loading ? "..." : "N/A"}
                  </div>
                </div>
              </div>

              <div className="border-t border-line pt-5">
                <div className="flex justify-between items-center text-sm mb-3">
                  <span className="font-bold text-copy">
                    {currentUser?.username || "Player"}
                  </span>
                  {tab === "level" && (
                    <span className="text-brand font-black">
                      {currentExp} / 100 EXP
                    </span>
                  )}
                </div>

                {tab === "level" && (
                  <>
                    <div className="w-full bg-sunken h-2.5 rounded-full overflow-hidden mb-3">
                      <div
                        className="bg-action h-full rounded-full transition-all duration-1000 ease-out"
                        style={{ width: `${progressPercent}%` }}
                      ></div>
                    </div>
                    <p className="text-xs text-muted text-center">
                      <span className="font-bold text-copy">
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
