import React, { useState, useEffect, useEffectEvent, useRef, useCallback } from "react";

import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";

import QuestSection from "./components/QuestSection";
import Inventory from "./components/InventorySection";
import ItemIndex from "./components/ItemIndex";
import ShopSection from "./components/ShopSection";
import BannerOverlay from "./components/BannerOverlay";
import LeaderboardSection from "./components/LearderboardSection";
import HabitHeatmap from "./components/HabitHeatmap";
import GachaOverlay from "./components/GachaOverlay";
import { playSound } from "./utils/soundEngine";
import { supabase } from "./supabaseClient";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import { getAchievements } from "./components/achievements";
import ShowcaseModal from "./components/ShowcaseModal";
import NotificationOverlay from "./components/NotificationOverlay";
import LoadingScreen from "./components/LoadingScreen"
import Footer from "./components/FooterSection";

import Dropdown from "./assets/icons/down.svg?react";
import GachaIcon from "./assets/icons/stars.svg?react";
import GemIcon from "./assets/icons/gem.svg?react";
import ShardIcon from "./assets/icons/shard.svg?react";
{
  /* Ikon hamburger sederhana — taruh di dekat komponen ikon lain */
}
const HamburgerIcon = (props) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <line x1="4" y1="6" x2="20" y2="6" />
    <line x1="4" y1="12" x2="20" y2="12" />
    <line x1="4" y1="18" x2="20" y2="18" />
  </svg>
);

const GACHA_ANIMATION_MS = { rolling: 3200, ssr: 1750 };
// Each tick marks a card crossing the center, from the opening burst to the final glide.
const GACHA_TICK_TIMES_MS = [140, 235, 315, 395, 480, 580, 710, 875, 1090, 1410, 1930, 2880];

function waitForGachaAnimation(duration, signal) {
  if (signal.aborted) return Promise.resolve();

  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const timer = setTimeout(finish, duration);
    signal.addEventListener("abort", finish, { once: true });
  });
}

const API_URL =
  import.meta.env.VITE_API_URL ||
  (window.location.hostname === "localhost" ? "http://localhost:5000" : ""); 

const ITEM_NAME_MAP = {
  r_blue: "Cyan Border",
  r_pink: "Pink Text Font",
  sr_dark: "Obsidian Dark Theme",
  sr_gold: "Golden Name Tag",
  ssr_matrix: "Animated Cyberpunk Matrix",
  ssr_starforge: "Starforge Celestial Theme",
  ssr_notepad: "Notepad Theme",
  shop_aurora: "Aurora Dream Theme",
  shop_crown: "Diamond Crown Tag",
};

const POOL_ITEMS = [
  // Standard pool items
  { name: "Cyan Border", rarity: "R" },
  { name: "Pink Text Font", rarity: "R" },
  { name: "Obsidian Dark Theme", rarity: "SR" },
  { name: "Golden Name Tag", rarity: "SR" },
  { name: "Starforge Celestial Theme", rarity: "SSR" },
  { name: "Notepad Theme", rarity: "SSR" },
];

function App() {
  const [notifications, setNotifications] = useState([]);

  const nextNotificationId = useRef(0);
  const addNotification = useCallback(
    (title, message, type = "success", duration = 3000) => {
      const id = ++nextNotificationId.current;
      const notification = { id, title, message, type };
      setNotifications((prev) => [...prev, notification]);
      if (duration > 0) {
        setTimeout(() => {
          setNotifications((prev) => prev.filter((n) => n.id !== id));
        }, duration);
      }
      return id;
    },
    [],
  );

  const showSuccess = useCallback(
    (title, message, duration = 3000) => {
      return addNotification(title, message, "success", duration);
    },
    [addNotification],
  );

  const showWarning = useCallback(
    (title, message, duration = 3000) => {
      return addNotification(title, message, "warning", duration);
    },
    [addNotification],
  );

  const showLevelUp = useCallback(
    (level) => {
      return addNotification(
        "Level Up!",
        `You reached level ${level}!`,
        "levelup",
        3000,
      );
    },
    [addNotification],
  );

  const [userData, setUserData] = useState({
    username: "",
    gems: 0,
    inventory: [],
  });

  const [habits, setHabits] = useState([]);
  const [gachaPhase, setGachaPhase] = useState(null);
  const [gachaPreviewItems, setGachaPreviewItems] = useState(POOL_ITEMS);
  const [gachaResult, setGachaResult] = useState(null);
  const [newHabitName, setNewHabitName] = useState("");
  const [selectedRarityFilter, setSelectedRarityFilter] = useState("ALL");
  const isRolling = gachaPhase !== null && gachaPhase !== "result";
  const [showItemIndex, setShowItemIndex] = useState(false);
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [activityTrigger, setActivityTrigger] = useState(0);
  const [authPage, setAuthPage] = useState(() => {
    if (
      typeof window !== "undefined" &&
      window.location.hash.includes("type=recovery")
    ) {
      return "reset-password";
    }
    return "login";
  });

  const gachaAnimationRef = useRef(null);
  const deletedHabitRef = useRef(null);
  const [showBanner, setShowBanner] = useState(false);
  const [profileView, setProfileView] = useState(null);
  const [viewingPlayer, setViewingPlayer] = useState(null);
  const playerRequestRef = useRef(null);
  const [activeTab, setActiveTab] = useState("quests");
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const menuRef = useRef(null);
  const [dataLoading, setDataLoading] = useState(true);

  
  

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setAuthLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    return () => playerRequestRef.current?.abort();
  }, [session?.user?.id]);

  const accessToken = session?.access_token;
  const authFetch = useCallback((url, options = {}) => {
    return fetch(url, {
      ...options,
      headers: {
        ...options.headers,
        Authorization: `Bearer ${accessToken}`,
      },
    });
  }, [accessToken]);

  const loadDashboard = useCallback(async (signal) => {
    const response = await authFetch(`${API_URL}/api/dashboard`, { signal });
    if (!response.ok) throw new Error("Could not load dashboard.");
    return response.json();
  }, [authFetch]);
  const readDashboard = useEffectEvent(loadDashboard);

  // Action responses omit lifetime stats. Keep them available while refreshing.
  const announceAchievements = (records) => {
    if (!records?.length) return;
    const names = getAchievements({ achievements: records }).filter(b => b.unlocked).map(b => b.name);
    if (names.length) showSuccess("Achievements", "Unlocked: " + names.join(", "), 4500);
  };

  const applyPlayerUpdate = (user, action) => {
    if (action !== "pull") announceAchievements(user.newAchievements);
    setUserData(previous => {
      if (previous.id !== user.id) return previous;
      return {
        ...previous,
        totalQuestsCompleted: (previous.totalQuestsCompleted ?? 0) + Number(action === "quest"),
        totalPulls: (previous.totalPulls ?? 0) + Number(action === "pull"),
        cosmeticsCount: user.inventory ? new Set(user.inventory).size : previous.cosmeticsCount,
        achievements: previous.achievements?.concat(user.newAchievements ?? []),
        ...user,
        refreshProfile: true,
      };
    });
  };

  useEffect(() => {
    if (!profileView || !userData.refreshProfile) return;
    const request = new AbortController();
    loadDashboard(request.signal).then(({ user }) => {
      if (request.signal.aborted || user.id !== userData.id) return;
      setUserData(current => current === userData ? {
        ...current,
        totalQuestsCompleted: user.totalQuestsCompleted,
        activeDays: user.activeDays,
        totalPulls: user.totalPulls,
        cosmeticsCount: user.cosmeticsCount,
        leaderboardRank: user.leaderboardRank,
        achievements: user.achievements,
        equipped_badge: user.equipped_badge,
        refreshProfile: false,
      } : current);
    }).catch(error => {
      if (!request.signal.aborted) console.warn("Profile refresh failed", error);
    });
    return () => request.abort();
  }, [profileView, userData, loadDashboard]);

  const updateAchievement = async (id, action) => {
    const response = await authFetch(`${API_URL}/api/achievements/${encodeURIComponent(id)}/${action}`, { method: "POST" });
    const data = await response.json();
    if (!response.ok) {
      if (response.status === 409) {
        setUserData(prev => ({ ...prev, refreshProfile: true }));
      }
      throw new Error(data.error || "Could not update achievement.");
    }
    setUserData(prev => {
      if (prev.id !== userData.id) return prev;
      if (action !== "claim") return { ...prev, equipped_badge: data.equipped_badge };
      return {
        ...prev,
        gems: data.gems,
        shards: data.shards,
        achievements: prev.achievements.map(row =>
          row.id === id ? { ...row, claimedAt: data.claimedAt } : row
        ),
      };
    });
  };

  const announceDashboardUnlocks = useEffectEvent(announceAchievements);
  const accountId = session?.user?.id;
  useEffect(() => {
    if (!accountId) return;

    const request = new AbortController();
    let timer;
    let initialized = false;

    const refresh = async () => {
      try {
        const { user, habits, nextQuestResetAt } = await readDashboard(request.signal);
        if (request.signal.aborted) return;
        announceDashboardUnlocks(user.newAchievements);
        setUserData(user);
        setHabits(habits);
        if (initialized) setActivityTrigger((previous) => previous + 1);
        initialized = true;

        const deadline = Date.parse(nextQuestResetAt);
        if (Number.isFinite(deadline)) {
          timer = setTimeout(refresh, Math.max(deadline - Date.now(), 1000));
        }
      } catch (error) {
        if (request.signal.aborted) return;
        console.error("Dashboard refresh error:", error);
        timer = setTimeout(refresh, 60000);
      } finally {
        if (!request.signal.aborted) setDataLoading(false);
      }
    };

    setDataLoading(true);
    refresh();
    return () => {
      request.abort();
      clearTimeout(timer);
    };
  }, [accountId]);

  const completeHabit = (habitId) => {
    if (typeof habitId === "string" && habitId.startsWith("temp_")) {
      showWarning("Saving", "Quest sedang disimpan ke server...", 2000);
      return;
    }

    const oldLevel = userData.level || 1;

    setHabits((prev) =>
      prev.map((h) =>
        h.id === habitId
          ? { ...h, is_completed: true }
          : h,
      ),
    );

    authFetch(`${API_URL}/api/habits/${habitId}/complete`, { method: "POST" })
      .then((res) => res.json())
      .then((data) => {
        if (data.error) {
          showWarning("Error", data.error, 3000);
          authFetch(`${API_URL}/api/dashboard`)
            .then((r) => r.json())
            .then((d) => {
              setUserData(d.user);
              setHabits(d.habits);
            });
          return;
        }
        applyPlayerUpdate(data.user, "quest");
        setHabits(data.habits);
        setActivityTrigger((prev) => prev + 1);
        playSound("complete");

        const { earnedGems, earnedExp } = data.rewardInfo;
        showSuccess("Quest Complete!", `+${earnedGems} Gems, +${earnedExp} XP`, 3000);

        if (data.user.level > oldLevel) {
          setTimeout(() => playSound("level_up"), 100);
          showSuccess(
            "Level Up!",
            `You reached level ${data.user.level}!`,
            3000,
          );
        }
      })
      .catch(() => {
        showWarning("Error", "Failed to complete quest", 2000);
        authFetch(`${API_URL}/api/dashboard`)
          .then((r) => r.json())
          .then((d) => {
            setUserData(d.user);
            setHabits(d.habits);
          });
      });
  };

  const handleReorderHabits = (reorderedHabits) => {
    const previousHabits = habits; // snapshot buat revert kalau gagal
    setHabits(reorderedHabits); // optimistic update

    // Filter habit temp (yang belum ke-save/ belum punya id asli dari server)
    const habitIds = reorderedHabits
      .map((h) => h.id)
      .filter((id) => !(typeof id === "string" && id.startsWith("temp_")));

    authFetch(`${API_URL}/api/habits/reorder`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ habitIds }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.error) {
          showWarning("Error", data.error, 3000);
          setHabits(previousHabits);
          return;
        }
        setHabits(data.habits);
      })
      .catch((err) => {
        console.error("Error reordering habits:", err);
        showWarning("Error", "Gagal menyimpan urutan quest", 2000);
        setHabits(previousHabits);
      });
  };

  const skipRoll = () => {
    gachaAnimationRef.current?.abort();
    setGachaPhase((phase) =>
      phase === "rolling" || phase === "waiting" ? "skipped" : phase,
    );
  };

  const rollGacha = async ({
    endpoint = "/api/gacha/pull",
    requireGems = true,
    body = {},
    featuredItemName,
  } = {}) => {
    if (gachaAnimationRef.current || gachaPhase === "result") return;
    if (requireGems && userData.gems < 50) {
      showWarning("Gacha", "Gems tidak cukup! Selesaikan quest dulu.", 3000);
      return;
    }

    const animation = new AbortController();
    const { signal } = animation;
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotionChange = (event) => {
      if (event.matches) skipRoll();
    };

    gachaAnimationRef.current = animation;
    motionPreference.addEventListener("change", onMotionChange);
    if (motionPreference.matches) animation.abort();

    setGachaResult(null);
    setGachaPreviewItems(
      featuredItemName && !POOL_ITEMS.some((item) => item.name === featuredItemName)
        ? [{ name: featuredItemName, rarity: "SSR" }, ...POOL_ITEMS]
        : POOL_ITEMS,
    );
    setGachaPhase(signal.aborted ? "skipped" : "rolling");
    playSound("pull_click");
    if (!signal.aborted) {
      const tickTimers = GACHA_TICK_TIMES_MS.map((delay) =>
        setTimeout(() => playSound("gacha_tick"), delay),
      );
      signal.addEventListener("abort", () => tickTimers.forEach(clearTimeout), { once: true });
    }

    // Skip only interrupts the animation. One request still settles the pull.
    const requestPull = async () => {
      const response = await authFetch(`${API_URL}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.pulledItem || !data.user) {
        throw new Error(data?.error || "Could not complete the pull.");
      }
      const { pulledItem, user, bannerResult, isPityReward, isDuplicate, shardsEarned } = data;
      const result = {
        ...pulledItem,
        newAchievements: user.newAchievements,
        name: ITEM_NAME_MAP[pulledItem.id] || pulledItem.name || pulledItem.id,
        bannerResult,
        isPityReward,
        isDuplicate,
        shardsEarned,
      };
      setGachaResult(result);
      return { result, user };
    };

    try {
      const [{ result, user }] = await Promise.all([
        requestPull(),
        waitForGachaAnimation(GACHA_ANIMATION_MS.rolling, signal).then(() => {
          if (gachaAnimationRef.current === animation && !signal.aborted) {
            setGachaPhase("waiting");
          }
        }),
      ]);

      applyPlayerUpdate(user, "pull");

      if (result.rarity === "SSR" && !signal.aborted) {
        setGachaPhase("ssr");
        await waitForGachaAnimation(GACHA_ANIMATION_MS.ssr, signal);
      }

      setGachaPhase("result");
      playSound(result.rarity === "SSR" ? "ssr_drop" : "complete");
    } catch (error) {
      setGachaPhase(null);
      showWarning("Pull failed", error.message || "Could not complete the pull.", 3000);
    } finally {
      gachaAnimationRef.current = null;
      animation.abort();
      motionPreference.removeEventListener("change", onMotionChange);
    }
  };

  const addHabit = (e) => {
    e.preventDefault();
    if (!newHabitName.trim()) return;

    const tempId = `temp_${Date.now()}`;
    const tempHabit = {
      id: tempId,
      name: newHabitName,
      streak: 0,
      is_completed: false,
    };
    setHabits((prev) => [...prev, tempHabit]);
    setNewHabitName("");

    authFetch(`${API_URL}/api/habits`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newHabitName }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.error) {
          alert(data.error);
          setHabits((prev) => prev.filter((h) => h.id !== tempId));
          return;
        }
        setHabits(data.habits);
      })
      .catch((err) => {
        console.error("Error adding habit:", err);
        setHabits((prev) => prev.filter((h) => h.id !== tempId));
      });
  };

  const deleteHabit = (habitId) => {
    if (!window.confirm("Are you sure you want to delete this quest?")) return;

    setHabits((prev) => {
      const deleted = prev.find((h) => h.id === habitId);
      deletedHabitRef.current = deleted;
      return prev.filter((h) => h.id !== habitId);
    });

    authFetch(`${API_URL}/api/habits/${habitId}`, { method: "DELETE" })
      .then((res) => res.json())
      .then((data) => {
        if (data.error) {
          alert(data.error);
          setHabits((prev) => [...prev, deletedHabitRef.current]);
          return;
        }
        setHabits(data.habits);
      })
      .catch((err) => {
        console.error("Error deleting habit:", err);
        setHabits((prev) => [...prev, deletedHabitRef.current]);
      });
  };

  const THEME_ITEMS = [
    "sr_dark",
    "ssr_matrix",
    "shop_aurora",
    "ssr_starforge",
    "ssr_notepad",
  ];
  const FONT_ITEMS = ["r_pink", "sr_gold", "shop_crown"];

  const equipItem = (itemId) => {
    setUserData((prev) => {
      const isTheme = THEME_ITEMS.includes(itemId);
      const isBorder = itemId === "r_blue";
      const isFont = FONT_ITEMS.includes(itemId);
      return {
        ...prev,
        equipped_theme: isTheme ? itemId : prev.equipped_theme,
        equipped_border: isBorder ? itemId : prev.equipped_border,
        equipped_font: isFont ? itemId : prev.equipped_font,
      };
    });

    authFetch(`${API_URL}/api/gacha/equip`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemId }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.error) {
          alert(data.error);
          setUserData((prev) => ({ ...prev }));
        }
      })
      .catch((err) => console.error("Error equipping:", err));
  };

  const unequipItem = (itemId) => {
    setUserData((prev) => {
      const isTheme = THEME_ITEMS.includes(itemId);
      const isBorder = itemId === "r_blue";
      const isFont = FONT_ITEMS.includes(itemId);
      return {
        ...prev,
        equipped_theme: isTheme ? null : prev.equipped_theme,
        equipped_border: isBorder ? null : prev.equipped_border,
        equipped_font: isFont ? null : prev.equipped_font,
      };
    });

    authFetch(`${API_URL}/api/gacha/unequip`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemId }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.error) alert(data.error);
      })
      .catch((err) => console.error("Error unequipping:", err));
  };

  const handleQuestSuccess = () => {
    setActivityTrigger((prev) => prev + 1);
  };

  // ── THEME DETECTION ──────────────────────────────────────────────────────
  const isDarkMode = userData?.equipped_theme === "sr_dark";
  const isMatrixMode = userData?.equipped_theme === "ssr_matrix";
  const isAuroraMode = userData?.equipped_theme === "shop_aurora";
  const isStarforgeMode = userData?.equipped_theme === "ssr_starforge";
  const isNotepadMode = userData?.equipped_theme === "ssr_notepad";

  // ── STYLING ──────────────────────────────────────────────────────────────
  const appBackground = isMatrixMode
    ? "bg-black text-green-400 border-2 border-green-500 min-h-screen font-mono shadow-[0_0_30px_rgba(34,197,94,0.2)]"
    : isAuroraMode
      ? "bg-gradient-to-b from-slate-950 via-indigo-950 to-slate-950 text-slate-100 min-h-screen font-sans"
      : isStarforgeMode
        ? "bg-gradient-to-b from-slate-950 via-amber-950/50 to-slate-950 text-amber-50 min-h-screen font-sans"
        : isNotepadMode
          ? "bg-amber-50 text-stone-800 min-h-screen font-sans"
          : isDarkMode
            ? "bg-slate-900 text-slate-100 min-h-screen font-sans"
            : "bg-white text-gray-900 min-h-[120vh] font-sans";

  const userCardBorder =
    userData.equipped_border === "r_blue"
      ? "border-4 border-cyan-400 shadow-[0_0_15px_rgba(34,211,238,0.5)]"
      : "border border-transparent";

  const nameTagStyle =
    userData?.equipped_font === "shop_crown"
      ? "text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 via-fuchsia-300 to-yellow-300 font-black tracking-widest drop-shadow-[0_2px_10px_rgba(217,70,239,0.6)] animate-pulse"
      : userData?.equipped_font === "sr_gold"
        ? "text-yellow-400 font-extrabold tracking-widest drop-shadow-[0_2px_8px_rgba(234,179,8,0.6)] animate-bounce"
        : userData?.equipped_font === "r_pink"
          ? "text-pink-400 font-serif italic font-bold tracking-wide"
          : "text-white font-bold";

  const questCardStyle = (isCompleted) => {
    if (isMatrixMode) {
      return isCompleted
        ? "bg-black border-2 border-green-400 text-green-300 shadow-[0_0_15px_rgba(34,197,94,0.4)] font-mono"
        : "bg-black border border-green-600/50 text-green-500 hover:border-green-400 shadow-[0_0_5px_rgba(34,197,94,0.1)] font-mono";
    }

    if (isAuroraMode) {
      return isCompleted
        ? "bg-purple-950/40 border border-fuchsia-500/40 text-fuchsia-300 shadow-[0_0_12px_rgba(217,70,239,0.2)]"
        : "bg-indigo-900/50 border border-purple-500/30 text-slate-100 hover:border-fuchsia-400/50 shadow-sm";
    }

    if (isStarforgeMode) {
      return isCompleted
        ? "bg-amber-950/30 border border-yellow-500/40 text-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.2)]"
        : "bg-slate-900/60 border border-amber-600/30 text-amber-50 hover:border-yellow-400/50 shadow-sm";
    }

    if (isNotepadMode) {
      return isCompleted
        ? "bg-orange-50 border border-orange-200 text-orange-800"
        : "bg-white border border-stone-200 text-stone-800 hover:shadow-md transition-shadow";
    }

    if (isDarkMode) {
      return isCompleted
        ? "bg-emerald-950/40 border border-emerald-500/40 text-emerald-400 shadow-inner"
        : "bg-slate-800 border border-slate-700 text-slate-100 hover:border-slate-600 shadow-sm";
    }

    return isCompleted
      ? "bg-gray-50 border border-gray-300 text-gray-400"
      : "bg-white border border-gray-300 text-gray-900 hover:border-gray-500 transition-colors";
  };

  const questTitleStyle = (isCompleted) => {
    if (isCompleted) return "line-through opacity-60 font-medium";
    if (isMatrixMode) return "text-green-400 font-bold";
    if (isAuroraMode) return "text-fuchsia-100 font-bold";
    if (isStarforgeMode) return "text-amber-100 font-bold";
    if (isNotepadMode) return "text-stone-900 font-bold";
    if (isDarkMode) return "text-slate-100 font-bold";
    return "text-gray-900 font-bold";
  };

  // ── AUTH GUARD ────────────────────────────────────────────────────────────
  if (authLoading) return <LoadingScreen />;

  if (authPage === "reset-password") {
    return (
      <ResetPasswordPage
        onSuccess={() => {
          setAuthPage("login");
          window.location.hash = "";
        }}
      />
    );
  }

  if (!session) {
    if (authPage === "forgot-password") {
      return (
        <ForgotPasswordPage onSwitchToLogin={() => setAuthPage("login")} />
      );
    }

    if (authPage === "register") {
      return (
        <RegisterPage
          onLogin={(session) => setSession(session)}
          apiUrl={API_URL}
          onSwitchToLogin={() => setAuthPage("login")}
        />
      );
    }

    return (
      <LoginPage
        onLogin={(session) => setSession(session)}
        apiUrl={API_URL}
        onSwitchToRegister={() => setAuthPage("register")}
        onSwitchToForgotPassword={() => setAuthPage("forgot-password")}
      />
    );
  }

  if (dataLoading) return <LoadingScreen />;

  const closeGachaOverlay = () => {
    announceAchievements(gachaResult?.newAchievements);
    setGachaPhase(null);
    setGachaResult(null);
  };

  const handleViewPlayer = async (playerId, rank, board) => {
    setViewingPlayer({ id: playerId, loading: true });
    playerRequestRef.current?.abort();
    const request = new AbortController();
    playerRequestRef.current = request;
    try {
      const response = await authFetch(
        `${API_URL}/api/players/${encodeURIComponent(playerId)}/showcase`,
        { signal: request.signal },
      );
      if (!response.ok) throw new Error("Could not load player showcase.");
      const { player } = await response.json();
      if (!request.signal.aborted) setViewingPlayer({ ...player, leaderboardRank: rank, board });
    } catch (error) {
      if (!request.signal.aborted) {
        setViewingPlayer(null);
        showWarning("Error", error.message, 3000);
      }
    } finally {
      if (playerRequestRef.current === request) playerRequestRef.current = null;
    }
  };

  const closeViewingPlayer = () => {
    playerRequestRef.current?.abort();
    setViewingPlayer(null);
  };


  return (
    <div className="w-full min-h-screen bg-white flex flex-col justify-between">
      {/* 🌌 AREA UTAMA: Warna Tema (appBackground) Full Lebar Kiri-Kanan */}
      <div
        className={`w-full flex-1 flex flex-col ${appBackground} relative overflow-x-hidden`}
      >
        {/* 🌌 Aurora Glow Blobs */}
        {isAuroraMode && (
          <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
            <div className="absolute top-[-8%] left-[-10%] w-72 h-72 bg-fuchsia-500/20 rounded-full blur-3xl" />
            <div className="absolute top-[15%] right-[-12%] w-80 h-80 bg-cyan-400/15 rounded-full blur-3xl" />
            <div className="absolute bottom-[-10%] left-[15%] w-96 h-96 bg-purple-500/20 rounded-full blur-3xl" />
          </div>
        )}

        {/* Starforge Glow Blobs */}
        {isStarforgeMode && (
          <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
            <div className="absolute top-[-8%] right-[-10%] w-72 h-72 bg-amber-400/20 rounded-full blur-3xl" />
            <div className="absolute top-[20%] left-[-12%] w-80 h-80 bg-yellow-300/10 rounded-full blur-3xl" />
            <div className="absolute bottom-[-10%] right-[10%] w-96 h-96 bg-orange-400/15 rounded-full blur-3xl" />
          </div>
        )}

        {/*  TOP NAVIGATION HEADER - FULL WIDTH */}
        <header className="w-full bg-[#1e720f]/80 shadow-xl relative z-30">
          <div className="max-w-8xl mx-auto px-4 sm:px-6 flex items-stretch justify-between gap-4 flex-wrap sm:flex-nowrap">
            {/* SISI KIRI: Hamburger (mobile) + Title + Tabs (desktop) */}
            <div className="flex items-stretch gap-4 min-w-0">
              {/* Hamburger — hanya muncul di mobile */}
              <button
                type="button"
                onClick={() => setMobileNavOpen((prev) => !prev)}
                className="flex md:hidden items-center justify-center shrink-0 text-white hover:text-gray-300 transition-colors cursor-pointer px-1"
                aria-label="Toggle menu"
              >
                <HamburgerIcon className="w-6 h-6" />
              </button>

              {/* Title — disembunyikan di mobile */}
              <div className="hidden md:flex items-center py-3 shrink-0">
                <h1 className="text-lg font-black text-white tracking-wider cursor-pointer select-none">
                  Gambit
                </h1>
              </div>

              {/* Tabs — hanya muncul di desktop */}
              <nav className="hidden md:flex items-stretch gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTab("quests")}
                  className={`relative flex items-center px-3 text-sm text-white font-bold transition-colors cursor-pointer ${
                    activeTab === "quests" ? "" : "hover:bg-[#51b330]"
                  }`}
                >
                  Quests
                  <span
                    className={`absolute left-0 right-0 bottom-0 h-[4px] ${
                      activeTab === "quests" ? "bg-[#7ad950]" : "bg-transparent"
                    }`}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("heatmap")}
                  className={`relative flex items-center px-3 text-sm text-white font-bold transition-colors cursor-pointer ${
                    activeTab === "heatmap" ? "" : "hover:bg-[#51b330]"
                  }`}
                >
                  Activity
                  <span
                    className={`absolute left-0 right-0 bottom-0 h-[4px] ${
                      activeTab === "heatmap"
                        ? "bg-[#7ad950]"
                        : "bg-transparent"
                    }`}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("leaderboard")}
                  className={`relative flex items-center px-3 text-sm text-white font-bold transition-colors cursor-pointer ${
                    activeTab === "leaderboard" ? "" : "hover:bg-[#51b330]"
                  }`}
                >
                  Leaderboard
                  <span
                    className={`absolute left-0 right-0 bottom-0 h-[4px] ${
                      activeTab === "leaderboard"
                        ? "bg-[#7ad950]"
                        : "bg-transparent"
                    }`}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("inventory")}
                  className={`relative flex items-center px-3 text-sm text-white font-bold transition-colors cursor-pointer ${
                    activeTab === "inventory" ? "" : "hover:bg-[#51b330]"
                  }`}
                >
                  Inventory
                  <span
                    className={`absolute left-0 right-0 bottom-0 h-[4px] ${
                      activeTab === "inventory"
                        ? "bg-[#7ad950]"
                        : "bg-transparent"
                    }`}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("shop")}
                  className={`relative flex items-center px-3 text-sm text-white font-bold transition-colors cursor-pointer ${
                    activeTab === "shop" ? "" : "hover:bg-[#51b330]"
                  }`}
                >
                  Shops
                  <span
                    className={`absolute left-0 right-0 bottom-0 h-[4px] ${
                      activeTab === "shop" ? "bg-[#7ad950]" : "bg-transparent"
                    }`}
                  />
                </button>
              </nav>
            </div>

            {/* SISI KANAN: Gems/Shards (desktop only), Gacha, Menu, Profile */}
            <div className="flex items-center gap-3 sm:gap-6 shrink-0 py-3">
              {/* Currency — disembunyikan di mobile, dipindah ke panel */}
              <div className="hidden md:flex items-center gap-1.5">
                <ShardIcon className="w-5 h-5 text-yellow-400" />
                <span className="text-md font-bold text-white">
                  {userData?.shards || 0}
                </span>
              </div>

              <div className="hidden md:flex items-center gap-1.5 px-2 py-1.5">
                <GemIcon className="w-5 h-5 text-yellow-400" />
                <span className="text-md font-bold text-white">
                  {userData?.gems || 0}
                </span>
              </div>

              {/* Gacha Icon — tetap tampil di semua ukuran layar */}
              <button
                type="button"
                onClick={() => setShowBanner(true)}
                className="flex items-center justify-center transition-all active:scale-95 cursor-pointer text-sm"
                title="Gacha Banner"
              >
                <GachaIcon className="w-6 h-6 sm:w-7 sm:h-7 text-white hover:text-gray-300 transition-colors" />
              </button>

              {/* Grup Dropdown Menu + Profile */}
              <div className="flex items-center gap-3">
                {/* Nama + Arrow — buka Dropdown Menu */}
                <div className="relative" ref={menuRef}>
                  <button
                    type="button"
                    onClick={() => setMenuOpen((prev) => !prev)}
                    className={`flex items-center gap-2 px-2 py-1.5 rounded-md transition-colors cursor-pointer ${
                      menuOpen ? "bg-white/15" : "hover:bg-white/10"
                    }`}
                    aria-label="Menu"
                  >
                    <Dropdown
                      className={`w-3 h-3 shrink-0 text-white hover:text-gray-300 transition-transform ${
                        menuOpen ? "rotate-180" : ""
                      }`}
                    />
                    <h2
                      className={`font-black text-lg truncate leading-none ${nameTagStyle}`}
                    >
                      {userData?.username || "Player"}
                    </h2>
                  </button>

                  {menuOpen && (
                    <div className="absolute right-0 top-full mt-1.5 w-44 bg-white border border-gray-200 shadow-xl overflow-hidden z-10 animate-fade-in">
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setProfileView("achievements");
                        }}
                        className="w-full cursor-pointer px-4 py-2.5 text-left text-sm font-bold text-[#1e720f] hover:bg-green-50"
                      >
                        Achievements
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                        }}
                        className="w-full text-left px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-[#7ad950]/20 transition-colors flex items-center gap-2 cursor-pointer"
                      >
                        Settings
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                        }}
                        className="w-full text-left px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-[#7ad950]/20 transition-colors flex items-center gap-2 cursor-pointer"
                      >
                        Help
                      </button>

                      <div className="border-t border-gray-200" />

                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          supabase.auth.signOut();
                        }}
                        className="w-full text-left px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-[#7ad950]/20 transition-colors flex items-center gap-2 cursor-pointer"
                      >
                        Logout
                      </button>
                    </div>
                  )}
                </div>
                {/* Avatar — buka Player Card */}
                <button
                  type="button"
                  onClick={() => setProfileView("profile")}
                  title="Player card" aria-label="Open player card"
                  className="flex flex-col items-center gap-1 shrink-0 cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-md bg-gradient-to-br from-purple-500 to-indigo-600 border border-purple-400/60 flex flex-col items-center justify-center shrink-0 shadow-[0_0_8px_rgba(168,85,247,0.4)]">
                    <span className="text-[6px] font-bold text-purple-200 uppercase leading-none">
                      Lv
                    </span>
                    <span className="font-black text-[11px] text-white leading-none">
                      {userData?.level || 1}
                    </span>
                  </div>
                  {/* Mini EXP bar */}
                  <div className="w-9 h-1 bg-white/20 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#7ad950] transition-all duration-500"
                      style={{
                        width: `${Math.min(((userData?.exp || 0) / 100) * 100, 100)}%`,
                      }}
                    />
                  </div>
                </button>
              </div>
            </div>
          </div>

          {/* MOBILE NAV PANEL — selalu di-render, animasi buka/tutup lewat grid-rows */}
          <div
            className={`md:hidden grid transition-all duration-300 ease-in-out ${
              mobileNavOpen
                ? "grid-rows-[1fr] opacity-100"
                : "grid-rows-[0fr] opacity-0"
            }`}
          >
            <div className="overflow-hidden">
              <div className="bg-[#1e720f] border-t border-white/10">
                <div className="px-4 py-3.5 flex items-center justify-center gap-6 bg-black/20 border-b border-white/10">
                  <div className="flex items-center gap-1.5">
                    <ShardIcon className="w-5 h-5 text-yellow-400" />
                    <span className="text-sm font-bold text-white">
                      {userData?.shards || 0}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <GemIcon className="w-5 h-5 text-yellow-400" />
                    <span className="text-sm font-bold text-white">
                      {userData?.gems || 0}
                    </span>
                  </div>
                </div>

                <nav className="flex flex-col">
                  {[
                    { key: "quests", label: "Quests" },
                    { key: "heatmap", label: "Activity" },
                    { key: "leaderboard", label: "Leaderboard" },
                    { key: "inventory", label: "Inventory" },
                    { key: "shop", label: "Shops" },
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => {
                        setActiveTab(tab.key);
                        setMobileNavOpen(false);
                      }}
                      className={`text-left px-4 py-3 text-sm font-bold transition-colors cursor-pointer ${
                        activeTab === tab.key
                          ? "border-[#7ad950] bg-[#51b330]/40 text-white"
                          : "border-transparent text-white/80 hover:bg-[#51b330]/30"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </nav>
              </div>
            </div>
          </div>
        </header>

        <div className="w-full relative z-10 flex-1 flex flex-col">
          <main className="w-full flex-1 flex flex-col">
            {activeTab === "quests" && (
              <QuestSection
                habits={habits}
                newHabitName={newHabitName}
                setNewHabitName={setNewHabitName}
                addHabit={addHabit}
                completeHabit={completeHabit}
                deleteHabit={deleteHabit}
                isMatrixMode={isMatrixMode}
                isDarkMode={isDarkMode}
                isAuroraMode={isAuroraMode}
                isStarforgeMode={isStarforgeMode}
                isNotepadMode={isNotepadMode}
                onReorderHabits={handleReorderHabits}
                theme={isDarkMode ? "obsidian" : "default"}

                // ATAU jika value dari userData.equipped_theme sudah persis sama
                // dengan key di THEMES (misal: "default", "obsidian"), gunakan ini:
                // theme={userData?.equipped_theme || "default"}
              />
            )}

            {activeTab === "heatmap" && (
              <HabitHeatmap
                apiUrl={API_URL}
                equippedTheme={userData?.equipped_theme}
                refreshTrigger={activityTrigger}
                unlockedCosmeticsCount={userData?.inventory?.length || 0}
              />
            )}

            {activeTab === "inventory" && (
              <Inventory
                userData={userData}
                selectedRarityFilter={selectedRarityFilter}
                setSelectedRarityFilter={setSelectedRarityFilter}
                equipItem={equipItem}
                unequipItem={unequipItem}
                setShowItemIndex={setShowItemIndex}
                isAuroraMode={isAuroraMode}
                isMatrixMode={isMatrixMode}
                isStarforgeMode={isStarforgeMode}
                isNotepadMode={isNotepadMode}
                isDarkMode={isDarkMode}
              />
            )}

            {activeTab === "leaderboard" && (
              <LeaderboardSection
                apiUrl={API_URL}
                authFetch={authFetch}
                onViewPlayer={handleViewPlayer}
                refreshTrigger={activityTrigger}
                currentUser={userData}
                currentUserId={userData.id}
              />
            )}

            {activeTab === "shop" && (
              <ShopSection
                apiUrl={API_URL}
                authFetch={authFetch}
                userData={userData}
                onRedeemSuccess={(updatedUser) => applyPlayerUpdate(updatedUser, "shop")}
                onBuyTicket={() => {
                  rollGacha({
                    endpoint: "/api/shop/buy-ticket",
                    requireGems: false,
                  });
                }}
              />
            )}
          </main>
        </div>
      </div>

      <Footer />

      {/* MODALS & OVERLAYS */}
      <NotificationOverlay notifications={notifications} />
      {viewingPlayer && (
        <ShowcaseModal
          onClose={closeViewingPlayer}
          userData={viewingPlayer}
        />
      )}
      <BannerOverlay
        isOpen={showBanner}
        onClose={() => setShowBanner(false)}
        rollGacha={rollGacha}
        isRolling={isRolling}
        userData={userData}
        apiUrl={API_URL}
      />
      {showItemIndex && (
        <ItemIndex
          userData={userData}
          onClose={() => setShowItemIndex(false)}
        />
      )}
      {profileView && (
        <ShowcaseModal
          onClose={() => setProfileView(null)}
          userData={userData}
          onAchievement={updateAchievement}
          initialTab={profileView === "achievements" ? 1 : 0}
        />
      )}
      {gachaPhase && (
        <GachaOverlay
          phase={gachaPhase}
          animationMs={GACHA_ANIMATION_MS[gachaPhase]}
          previewItems={gachaPreviewItems}
          tickTimes={GACHA_TICK_TIMES_MS}
          result={gachaResult}
          onClose={closeGachaOverlay}
          onSkip={skipRoll}
        />
      )}
      <Analytics />
      <SpeedInsights />
    </div>
  );
}

export default App;
