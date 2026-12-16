import { useState, useEffect, useEffectEvent, useRef, useCallback, useReducer } from "react";
import { questBoard } from "./questBoard";

import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";

import QuestSection from "./components/QuestSection";
import Settings from "./components/Settings";
import Inventory from "./components/InventorySection";
import ItemIndex from "./components/ItemIndex";
import ShopSection from "./components/ShopSection";
import BannerOverlay from "./components/BannerOverlay";
import LeaderboardSection from "./components/LearderboardSection";
import HabitHeatmap from "./components/HabitHeatmap";
import GachaOverlay from "./components/GachaOverlay";
import { playSound as soundEffect } from "./utils/soundEngine";
import { supabase } from "./supabaseClient";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import { getAchievements } from "./components/achievements";
import { Portrait } from "./components/ProfileArt";
import { ITEM_NAME_MAP, profileExtras, equipmentSlot } from "./components/itemNames";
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

  const [userData, setUserData] = useState({
    username: "",
    gems: 0,
    inventory: [],
  });

  const [{ habits }, setHabits] = useReducer(questBoard, { habits: [], deleted: new Set() });
  const [gachaPhase, setGachaPhase] = useState(null);
  const [gachaPreviewItems, setGachaPreviewItems] = useState(POOL_ITEMS);
  const [gachaResult, setGachaResult] = useState(null);
  const [newHabitName, setNewHabitName] = useState("");
  const [creatingHabit, setCreatingHabit] = useState(false);
  const [equipping, setEquipping] = useState(false);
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
  const [showBanner, setShowBanner] = useState(false);
  const [profileView, setProfileView] = useState(null);
  const [viewingPlayer, setViewingPlayer] = useState(null);
  const playerRequestRef = useRef(null);
  const [activeTab, setActiveTab] = useState("quests");
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsByPlayer, setSettingsByPlayer] = useState({});
  const settingsKey = "quest-settings-" + userData.id;
  const general = settingsByPlayer[settingsKey] ?? JSON.parse(localStorage.getItem(settingsKey))
    ?? { sound: true, weekly: true };
  const changeGeneral = values => {
    localStorage.setItem(settingsKey, JSON.stringify(values));
    setSettingsByPlayer(previous => ({ ...previous, [settingsKey]: values }));
  };
  const playSound = type => { if (general.sound) soundEffect(type); };
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const menuRef = useRef(null);
  const [loadedAccount, setLoadedAccount] = useState(null);
  const [failedAccount, setFailedAccount] = useState(null);

  
  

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
        badge_two: user.badge_two,
        badge_three: user.badge_three,
        refreshProfile: false,
      } : current);
    }).catch(error => {
      if (!request.signal.aborted) console.warn("Profile refresh failed", error);
    });
    return () => request.abort();
  }, [profileView, userData, loadDashboard]);

  const saveProfile = async (changes) => {
    const response = await authFetch(API_URL + "/api/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(changes),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.profile) throw new Error(data?.error || "Could not save your profile.");
    setUserData(previous => previous.id === userData.id ? { ...previous, ...data } : previous);
  };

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
      if (action !== "claim") return { ...prev, equipped_badge: data.equipped_badge, badge_two: data.badge_two, badge_three: data.badge_three };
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
  const syncSocialGems = useCallback((id, gems) => {
    setUserData(prev => prev.id === id && prev.gems !== gems ? { ...prev, gems } : prev);
  }, []);

  useEffect(() => {
    if (!accountId || loadedAccount !== accountId || !userData.id) return;
    const controller = new AbortController();
    let checking = false;
    async function checkCheers() {
      if (checking || document.hidden) return;
      checking = true;
      try {
        const response = await authFetch(API_URL + "/api/social/inbox", {
          method: "POST", signal: controller.signal,
        });
        if (!response.ok) return;
        const { cheers, gems } = await response.json();
        if (controller.signal.aborted || !cheers.length) return;
        const from = cheers.length === 1 ? cheers[0].username : cheers.length + " cheers";
        const earned = cheers.reduce((sum, cheer) => sum + cheer.gems, 0);
        syncSocialGems(userData.id, gems);
        showSuccess("Daily cheers", (cheers.length === 1 ? from + " cheered you on!" : from + " from friends!") +
          (earned ? " +" + earned + " gems" : ""), 4500);
      } catch (error) {
        if (!controller.signal.aborted) console.warn("Could not check cheers", error);
      } finally {
        checking = false;
      }
    }
    const first = setTimeout(checkCheers, 0);
    const timer = setInterval(checkCheers, 60000);
    document.addEventListener("visibilitychange", checkCheers);
    return () => {
      controller.abort();
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", checkCheers);
    };
  }, [accountId, loadedAccount, userData.id, authFetch, showSuccess, syncSocialGems]);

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
        setLoadedAccount(accountId);
        setFailedAccount(null);
        if (initialized) setActivityTrigger((previous) => previous + 1);
        initialized = true;

        const deadline = Date.parse(nextQuestResetAt);
        if (Number.isFinite(deadline)) {
          timer = setTimeout(refresh, Math.max(deadline - Date.now(), 1000));
        }
      } catch (error) {
        if (request.signal.aborted) return;
        if (!initialized) setFailedAccount(accountId);
        console.error("Dashboard refresh error:", error);
        timer = setTimeout(refresh, 60000);
      }
    };

    refresh();
    return () => {
      request.abort();
      clearTimeout(timer);
    };
  }, [accountId]);

  const completeHabit = (habitId) => {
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
        const boss = !general.focusMode && data.user.boss;
        const victory = boss?.strike && boss.damage === boss.hp;
        playSound(victory ? "victory" : boss?.strike?.critical ? "critical" : "complete");

        const { earnedGems, earnedExp } = data.rewardInfo;
        showSuccess("Quest Complete!", `+${earnedGems} Gems, +${earnedExp} XP`, 3000);
        for (const bonus of data.user.questProgress?.bonuses ?? []) {
          if (general.focusMode && bonus.id !== "perfect") continue;
          showSuccess(bonus.name, `+${bonus.gems} bonus gems`, 4500);
        }

        if (data.user.level > oldLevel) {
          if (!victory) setTimeout(() => playSound("level_up"), 100);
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

    const habitIds = reorderedHabits.map(h => h.id);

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
        profileUnlocks: profileExtras(userData.profileOptions, pulledItem.id),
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

  const updatePreview = boss => setUserData(current =>
    boss && current.id === userData.id && !current.boss?.damage ? { ...current, boss } : current);

  const claimBoss = async () => {
    const week = userData.boss.week;
    const response = await authFetch(`${API_URL}/api/boss/${week}/claim`, { method: "POST" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    setUserData(current => current.id === data.id && current.boss?.week === week
      ? { ...current, ...data, boss: { ...current.boss, claimed: true } } : current);
  };

  const saveSchedule = async (id, weekdays, category) => {
    try {
      const response = await authFetch(`${API_URL}/api/habits/${id}/schedule`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ weekdays, category }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setHabits(previous => previous.map(h => h.id === id ? data.habit : h));
      updatePreview(data.boss);
      return true;
    } catch (error) {
      showWarning("Schedule", error.message || "Could not save schedule.");
      return false;
    }
  };

  const addHabit = async (weekdays, category) => {
    const name = newHabitName.trim();
    if (!name || creatingHabit) return false;

    setCreatingHabit(true);
    try {
      const response = await authFetch(`${API_URL}/api/habits`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, weekdays, category }),
      });
      const data = await response.json();
      if (!response.ok || !data.habit?.id) {
        throw new Error(data.error || "Could not confirm the save.");
      }
      setHabits(previous => previous.some(h => h.id === data.habit.id)
        ? previous : [...previous, data.habit]);
      updatePreview(data.boss);
      setNewHabitName("");
      if (data.alreadyExists) showWarning("Already on your board", name, 3000);
      return true;
    } catch (error) {
      showWarning("Quest save unconfirmed", error.message || "Please try again.", 4000);
      return false;
    } finally {
      setCreatingHabit(false);
    }
  };

  const archiveHabit = async (id, archived) => {
    const response = await authFetch(`${API_URL}/api/habits/${id}/archive`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ archived }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    setHabits(data.habits);
    setUserData(prev => prev.id === userData.id ?
      { ...prev, questProgress: data.questProgress, boss: data.boss } : prev);
    setActivityTrigger(n => n + 1);
    showSuccess("Quest", archived ? "Archived. Restore it in Activity → Statistics." : "Quest restored.");
  };

  const deleteHabit = async (habitId) => {
    const response = await authFetch(`${API_URL}/api/habits/${habitId}`, { method: "DELETE" });
    const data = await response.json();
    if (!response.ok || data.error || !Array.isArray(data.habits) ||
        (data.deletedId != null && data.deletedId !== habitId) ||
        data.habits.some(h => h.id === habitId)) {
      throw new Error(data.error || "Could not delete this quest.");
    }
    setHabits({ type: "delete", id: habitId });
    setActivityTrigger(n => n + 1);
    const removed = habits.find(h => h.id === habitId);
    if (removed && data.habits.some(h => h.name === removed.name && h.category === removed.category &&
        h.weekdays.length === removed.weekdays.length && h.weekdays.every(day => removed.weekdays.includes(day)))) {
      showWarning("One copy deleted", "Another matching quest is still in All quests.", 5000);
    }
    updatePreview(data.boss);
  };

  const changeEquipment = async (itemId, remove) => {
    if (equipping) return;
    const slot = equipmentSlot(itemId);
    const before = userData[slot];
    const selected = remove ? null : itemId;
    setEquipping(true);
    setUserData(prev => ({ ...prev, [slot]: selected }));
    try {
      const response = await authFetch(`${API_URL}/api/gacha/${remove ? "unequip" : "equip"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId }),
      });
      const data = await response.json();
      if (!response.ok || data.user?.[slot] !== selected) throw new Error("Equipment change failed");
      setUserData(prev => prev.id === userData.id ? { ...prev, [slot]: selected } : prev);
    } catch {
      setUserData(prev => prev.id === userData.id ? { ...prev, [slot]: before } : prev);
      showWarning("Inventory", "Could not save equipment. Please try again.");
    } finally {
      setEquipping(false);
    }
  };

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

  if (accountId && failedAccount === accountId) {
    return (
      <main className="grid min-h-screen place-content-center gap-4 bg-white p-6 text-center text-gray-800">
        <p role="alert">Could not load your dashboard. Retrying automatically.</p>
        <button type="button" onClick={() => window.location.reload()}
          className="cursor-pointer rounded bg-[#1e720f] px-4 py-2 font-bold text-white">
          Retry now
        </button>
      </main>
    );
  }
  if (!accountId || loadedAccount !== accountId) return <LoadingScreen />;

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
    <div className="game-shell min-h-screen w-full flex flex-col" data-game-theme={userData.equipped_theme || "default"}>
      {userData.equipped_theme === "ssr_matrix" && (
        <div aria-hidden="true" className="code-rain">
          {Array.from({ length: 32 }, (_, index) => (
            <span key={index} style={{ animationDuration: (9 + index % 7) + "s", animationDelay: -(index * 3.71) + "s" }}>
              {index % 2 ? "01001+0110/1011001" : "11010010:001.010"}
            </span>
          ))}
        </div>
      )}
      <div className="relative flex min-h-svh w-full flex-1 flex-col overflow-x-clip">
        <header className="game-nav w-full bg-nav shadow-xl relative z-30">
          <div className="max-w-8xl mx-auto px-4 sm:px-6 flex items-stretch justify-between gap-4 flex-wrap sm:flex-nowrap">
            {/* SISI KIRI: Hamburger (mobile) + Title + Tabs (desktop) */}
            <div className="flex items-stretch gap-4 min-w-0">
              {/* Hamburger — hanya muncul di mobile */}
              <button
                type="button"
                onClick={() => setMobileNavOpen((prev) => !prev)}
                className="flex lg:hidden items-center justify-center shrink-0 text-white hover:text-muted transition-colors cursor-pointer px-1"
                aria-label="Toggle menu"
              >
                <HamburgerIcon className="w-6 h-6" />
              </button>

              {/* Title — disembunyikan di mobile */}
              <div className="hidden lg:flex items-center py-3 shrink-0">
                <h1 className="text-lg font-black text-white tracking-wider cursor-pointer select-none">
                  Gambit
                </h1>
              </div>

              {/* Tabs — hanya muncul di desktop */}
              <nav className="hidden lg:flex items-stretch gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTab("quests")}
                  className={`relative flex items-center px-3 text-sm text-white font-bold transition-colors cursor-pointer ${
                    activeTab === "quests" ? "" : "hover:bg-white/15"
                  }`}
                >
                  Quests
                  <span
                    className={`absolute left-0 right-0 bottom-0 h-[4px] ${
                      activeTab === "quests" ? "bg-highlight" : "bg-transparent"
                    }`}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("heatmap")}
                  className={`relative flex items-center px-3 text-sm text-white font-bold transition-colors cursor-pointer ${
                    activeTab === "heatmap" ? "" : "hover:bg-white/15"
                  }`}
                >
                  Activity
                  <span
                    className={`absolute left-0 right-0 bottom-0 h-[4px] ${
                      activeTab === "heatmap"
                        ? "bg-highlight"
                        : "bg-transparent"
                    }`}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("leaderboard")}
                  className={`relative flex items-center px-3 text-sm text-white font-bold transition-colors cursor-pointer ${
                    activeTab === "leaderboard" ? "" : "hover:bg-white/15"
                  }`}
                >
                  Leaderboard
                  <span
                    className={`absolute left-0 right-0 bottom-0 h-[4px] ${
                      activeTab === "leaderboard"
                        ? "bg-highlight"
                        : "bg-transparent"
                    }`}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("inventory")}
                  className={`relative flex items-center px-3 text-sm text-white font-bold transition-colors cursor-pointer ${
                    activeTab === "inventory" ? "" : "hover:bg-white/15"
                  }`}
                >
                  Inventory
                  <span
                    className={`absolute left-0 right-0 bottom-0 h-[4px] ${
                      activeTab === "inventory"
                        ? "bg-highlight"
                        : "bg-transparent"
                    }`}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("shop")}
                  className={`relative flex items-center px-3 text-sm text-white font-bold transition-colors cursor-pointer ${
                    activeTab === "shop" ? "" : "hover:bg-white/15"
                  }`}
                >
                  Shops
                  <span
                    className={`absolute left-0 right-0 bottom-0 h-[4px] ${
                      activeTab === "shop" ? "bg-highlight" : "bg-transparent"
                    }`}
                  />
                </button>
              </nav>
            </div>

            {/* SISI KANAN: Gems/Shards (desktop only), Gacha, Menu, Profile */}
            <div className="flex items-center gap-3 sm:gap-6 shrink-0 py-3">
              {/* Currency — disembunyikan di mobile, dipindah ke panel */}
              <div className="hidden lg:flex items-center gap-1.5">
                <ShardIcon className="w-5 h-5 text-yellow-400" />
                <span className="text-md font-bold text-white">
                  {userData?.shards || 0}
                </span>
              </div>

              <div className="hidden lg:flex items-center gap-1.5 px-2 py-1.5">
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
                <GachaIcon className="w-6 h-6 sm:w-7 sm:h-7 text-white hover:text-muted transition-colors" />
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
                      className={`w-3 h-3 shrink-0 text-white hover:text-muted transition-transform ${
                        menuOpen ? "rotate-180" : ""
                      }`}
                    />
                    <h2
                      data-font={userData.equipped_font} className="player-name max-w-32 truncate text-lg font-black leading-tight text-white"
                    >
                      {userData?.username || "Player"}
                    </h2>
                  </button>

                  {menuOpen && (
                    <div className="absolute right-0 top-full mt-1.5 w-44 bg-panel border border-line shadow-xl overflow-hidden z-10 animate-fade-in">
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setProfileView("achievements");
                        }}
                        className="w-full text-left px-4 py-2.5 text-sm font-semibold text-muted hover:bg-highlight/20 transition-colors flex items-center gap-2 cursor-pointer"
                      >
                        Achievements
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setSettingsOpen(true);
                        }}
                        className="w-full text-left px-4 py-2.5 text-sm font-semibold text-muted hover:bg-highlight/20 transition-colors flex items-center gap-2 cursor-pointer"
                      >
                        Settings
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                        }}
                        className="w-full text-left px-4 py-2.5 text-sm font-semibold text-muted hover:bg-highlight/20 transition-colors flex items-center gap-2 cursor-pointer"
                      >
                        Help
                      </button>

                      <div className="border-t border-line" />

                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          supabase.auth.signOut();
                        }}
                        className="w-full text-left px-4 py-2.5 text-sm font-semibold text-muted hover:bg-highlight/20 transition-colors flex items-center gap-2 cursor-pointer"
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
                  <div data-frame={userData.equipped_border} className="profile-frame grid size-9 place-items-center rounded-sm text-sm font-black">
                    {userData.profile?.avatar
                      ? <Portrait avatar={userData.profile.avatar} username={userData.username} />
                      : <span className="text-[10px]">Lv. {userData.level || 1}</span>}
                  </div>
                  {/* Mini EXP bar */}
                  <div className="w-9 h-1 bg-white/20 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-highlight transition-all duration-500"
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
            className={`lg:hidden grid transition-all duration-300 ease-in-out ${
              mobileNavOpen
                ? "grid-rows-[1fr] opacity-100"
                : "grid-rows-[0fr] opacity-0"
            }`}
          >
            <div className="overflow-hidden">
              <div className="bg-nav border-t border-white/10">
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
                          ? "border-highlight bg-white/20 text-white"
                          : "border-transparent text-white/80 hover:bg-white/10"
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
                partyProps={{ apiUrl: API_URL, authFetch, currentUserId: userData.id,
                  onSocialGems: syncSocialGems, refreshTrigger: activityTrigger }}
                player={userData}
                claimBoss={claimBoss}
                progress={userData.questProgress}
                saveSchedule={saveSchedule}
                showWeekly={general.weekly}
                focusMode={general.focusMode}
                habits={habits}
                newHabitName={newHabitName}
                setNewHabitName={setNewHabitName}
                addHabit={addHabit}
                creatingHabit={creatingHabit}
                completeHabit={completeHabit}
                deleteHabit={deleteHabit}
                archiveHabit={archiveHabit}
                onReorderHabits={handleReorderHabits}
              />
            )}

            {activeTab === "heatmap" && (
              <HabitHeatmap
                key={userData.id}
                apiUrl={API_URL}
                authFetch={authFetch}
                archiveHabit={archiveHabit}
                equippedTheme={userData?.equipped_theme}
                refreshTrigger={activityTrigger}
              />
            )}

            {activeTab === "inventory" && (
              <Inventory
                userData={userData}
                changeEquipment={changeEquipment}
                equipping={equipping}
                setShowItemIndex={setShowItemIndex}
              />
            )}

            {activeTab === "leaderboard" && (
              <LeaderboardSection
                onSocialGems={syncSocialGems}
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
                onUseTicket={() => rollGacha({ endpoint: "/api/shop/use-ticket", requireGems: false })}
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
      {settingsOpen && (
        <Settings key={settingsKey} general={general} changeGeneral={changeGeneral}
          authFetch={authFetch} apiUrl={API_URL} zone={userData.questProgress?.zone}
          storageKey={settingsKey + "-push"} onClose={() => setSettingsOpen(false)} />
      )}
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
          onSave={saveProfile}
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
