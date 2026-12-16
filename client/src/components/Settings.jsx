import { useEffect, useRef, useState } from "react";

function Toggle({ label, detail, checked, disabled, onChange }) {
  return (
    <label className="flex items-center justify-between gap-4 py-4 cursor-pointer has-disabled:opacity-55">
      <span>
        <span className="block text-sm font-bold">{label}</span>
        <span className="block text-xs text-muted mt-1">{detail}</span>
      </span>
      <input type="checkbox" role="switch" checked={checked} disabled={disabled}
        onChange={event => onChange(event.target.checked)}
        className="appearance-none w-11 h-6 rounded-full shrink-0 bg-muted checked:bg-action cursor-pointer
          before:block before:m-1 before:bg-white before:size-4 before:rounded-full before:transition-transform
          checked:before:translate-x-5 disabled:cursor-default" />
    </label>
  );
}

const categories = [
  ["custom", "Custom quest reminders", "Use each quest’s time instead of the general daily and streak alerts. Quests at the same time share one alert."],
  ["boss", "Weekly boss", "New bosses, victories, unclaimed rewards and 24-hour reminders"],
  ["daily", "Daily quests", "09:00 · When you have unfinished quests"],
  ["streak", "Streak reminder", "20:00 · When a streak quest is still open"],
  ["weekly", "Weekly missions", "Monday at 12:00 · A fresh set of goals"],
];
const defaults = { daily: true, streak: true, weekly: true, boss: true, custom: true, showNames: false };

function Notifications({ authFetch, apiUrl, zone, storageKey }) {
  const supported = window.isSecureContext && "serviceWorker" in navigator &&
    "PushManager" in window && "Notification" in window;
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [prefs, setPrefs] = useState(() => ({
    ...defaults, ...JSON.parse(localStorage.getItem(storageKey)), showNames: false,
  }));

  useEffect(() => {
    if (!supported) return;
    let ignore = false;
    async function load() {
      const registration = await navigator.serviceWorker.register("/sw.js");
      const subscription = await registration.pushManager.getSubscription();
      const response = await authFetch(apiUrl + "/api/push/status", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: subscription?.endpoint }),
      });
      if (!response.ok) throw new Error();
      const { publicKey, preferences } = await response.json();
      if (ignore) return;
      if (preferences) setPrefs({ boss: false, custom: true, showNames: false, ...preferences });
      setStatus({ publicKey, subscription, enabled: Boolean(preferences) });
    }
    load().catch(() => { if (!ignore) setError("Could not load push settings. Reopen Settings to retry."); });
    return () => { ignore = true; };
  }, [authFetch, apiUrl, supported]);

  async function save(enabled, preferences) {
    setBusy(true);
    setError("");
    try {
      let { subscription } = status;
      if (enabled && !status.enabled) {
        if (await Notification.requestPermission() !== "granted") {
          throw new Error("Allow notifications in your browser to enable push.");
        }
        const registration = await navigator.serviceWorker.ready;
        subscription = await registration.pushManager.getSubscription() ||
          await registration.pushManager.subscribe({
            userVisibleOnly: true, applicationServerKey: status.publicKey,
          });
      }
      const response = await authFetch(apiUrl + "/api/push", {
        method: enabled ? "PUT" : "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(enabled ? { subscription, preferences } : { endpoint: subscription.endpoint }),
      });
      if (!response.ok) throw new Error("Could not save push settings. Please try again.");
      setStatus({ ...status, enabled, subscription: enabled ? subscription : null });
      setPrefs(preferences);
      localStorage.setItem(storageKey, JSON.stringify(preferences));
      if (!enabled) await subscription.unsubscribe();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const blocked = supported && Notification.permission === "denied";
  const enabled = Boolean(status?.enabled);
  return (
    <div>
      <Toggle label="Push notifications" detail="Reminders stay on this device after logout."
        disabled={busy || (!enabled && (!status?.publicKey || blocked))}
        checked={enabled} onChange={value => save(value, prefs)} />
      <div role="status" className="text-xs text-muted">
        {error || (!supported ? "Push requires a supported browser and HTTPS. On iPhone, open the app from your Home Screen."
          : blocked ? "Notifications are blocked in your browser settings."
          : !status ? "Checking this device…"
          : !status.publicKey ? "Push hasn't been configured on this server."
          : busy ? "Saving…" : `Reminder times follow the game clock (${zone}).`)}
      </div>
      <div className="flex justify-between mt-5 pt-4 border-t border-line text-xs font-bold">
        <span className="text-muted uppercase tracking-wide">Reminders</span>
        <button className="text-brand cursor-pointer disabled:opacity-50" disabled={!enabled || busy || blocked || !status?.publicKey}
          onClick={() => save(true, { ...defaults, showNames: prefs.showNames })}>Enable all</button>
      </div>
      {categories.map(([key, label, detail]) => (
        <Toggle key={key} label={label} detail={detail} checked={enabled && prefs[key]}
          disabled={!enabled || busy || blocked || !status?.publicKey}
          onChange={value => {
            const next = { ...prefs, [key]: value };
            if (categories.some(([name]) => next[name])) save(true, next);
            else save(false, defaults);
          }} />
      ))}
      <div className="mt-3 pt-4 border-t border-line text-xs font-bold uppercase tracking-wide text-muted">Privacy</div>
      <Toggle label="Show quest names" detail="Allow names on this device’s lock screen. Descriptions always stay private."
        checked={enabled && prefs.showNames}
        disabled={!enabled || busy || blocked || !status?.publicKey}
        onChange={showNames => save(true, { ...prefs, showNames })} />
    </div>
  );
}

export default function Settings({ general, changeGeneral, onClose, ...props }) {
  const dialog = useRef(null);
  const [tab, setTab] = useState("General");
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog ref={dialog} onCancel={onClose} aria-label="Settings"
      className="m-auto w-[min(92vw,28rem)] max-h-[90dvh] rounded-lg bg-panel border border-edge text-copy p-5 shadow-xl backdrop:bg-black/60">
      <header className="flex items-center justify-between mb-4">
        <h2 className="font-black text-lg">Settings</h2>
        <button onClick={onClose} aria-label="Close settings" className="text-xl cursor-pointer px-2">×</button>
      </header>
      <div className="flex rounded p-1 bg-sunken mb-2">
        {["General", "Notifications"].map(name => (
          <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}
            className="flex-1 py-2 font-bold rounded text-sm cursor-pointer text-muted aria-pressed:bg-action aria-pressed:text-white">
            {name}
          </button>
        ))}
      </div>
      <div hidden={tab !== "General"}>
        <Toggle label="Sound effects" detail="Quests, critical hits, victories, level ups and gacha."
          checked={general.sound} onChange={sound => changeGeneral({ ...general, sound })} />
        <Toggle label="Focus Mode" detail="Hide the boss and weekly missions. Your quests still count toward both."
          checked={!!general.focusMode} onChange={focusMode => changeGeneral({ ...general, focusMode })} />
        <Toggle label="Weekly missions" detail="Show weekly progress on the quest board." disabled={general.focusMode}
          checked={general.weekly} onChange={weekly => changeGeneral({ ...general, weekly })} />
        <p className="text-xs text-muted mt-3">Saved on this device for your account.</p>
      </div>
      <div hidden={tab !== "Notifications"}><Notifications {...props} /></div>
    </dialog>
  );
}
