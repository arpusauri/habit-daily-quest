import { useState, useEffect } from "react";
import GemIcon from "../assets/icons/gem.svg?react";

const HARD_PITY = 20;

function PullLabel() {
  return (
    <span className="inline-flex items-center whitespace-nowrap">
      Pull 1x (
      <GemIcon aria-hidden="true" className="mx-1 h-5 w-5 shrink-0" />
      50 Gems)
    </span>
  );
}

const PityBar = ({ pity, color }) => (
  <div className="w-full max-w-xs mx-auto mb-4">
    <div className="flex justify-between text-[10px] text-muted mb-1 font-bold">
      <span>PITY</span>
      <span>
        {pity} / {HARD_PITY}
      </span>
    </div>
    <div className="w-full h-2 bg-edge rounded-full overflow-hidden">
      <div
        className={`h-full ${color} transition-all duration-500`}
        style={{ width: `${Math.min((pity / HARD_PITY) * 100, 100)}%` }}
      />
    </div>
  </div>
);

function BannerOverlay({ isOpen, ...props }) {
  return isOpen ? <BannerContent {...props} /> : null;
}

function BannerContent({ onClose, rollGacha, isRolling, userData, apiUrl }) {
  const [activeBanner, setActiveBanner] = useState("standard"); // 'standard' | 'limited'
  const [status, setStatus] = useState(null);
  const [reload, setReload] = useState(0);
  const refresh = () => setReload(value => value + 1);
  useEffect(() => {
    const controller = new AbortController();
    let timer;
    async function load() {
      let delay = 60000;
      try {
        const res = await fetch(apiUrl + "/api/banner/limited-status", {
          signal: controller.signal, cache: "no-store",
        });
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (controller.signal.aborted) return;
        if (data.isActive && !data.currentBanner?.key) throw new Error();
        const boundary = data.currentBanner?.endDate ?? data.nextBanner?.startDate;
        const remaining = Date.parse(boundary) - Date.parse(data.serverTime);
        if (remaining > 0) delay = Math.min(delay, remaining + 50);
        setStatus(data);
      } catch {
        if (!controller.signal.aborted) setStatus({ failed: true });
      }
      if (!controller.signal.aborted) timer = setTimeout(load, delay);
    }
    load();
    const resume = () => { if (!document.hidden) refresh(); };
    document.addEventListener("visibilitychange", resume);
    return () => {
      clearTimeout(timer);
      controller.abort();
      document.removeEventListener("visibilitychange", resume);
    };
  }, [apiUrl, reload]);

  const banner = status?.currentBanner;
  const upcoming = status?.nextBanner;
  const minutes = Math.ceil((banner?.timeRemaining ?? 0) / 60000);
  const countdown = minutes >= 1440
    ? Math.floor(minutes / 1440) + "d " + Math.floor(minutes / 60 % 24) + "h"
    : Math.floor(minutes / 60) + "h " + minutes % 60 + "m";
  const standardPity = userData?.standard_pity || 0;
  const limitedPity = userData?.limited_pity || 0;
  const limitedGuaranteed = userData?.limited_guaranteed || false;
  const handlePull = async () => {
    const limited = activeBanner === "limited";
    if (limited && !banner) return;
    await rollGacha({
      endpoint: "/api/gacha/pull",
      featuredItemName: limited ? banner.rateUpItemName : undefined,
      body: limited ? { bannerType: "limited", bannerKey: banner.key } : { bannerType: "standard" },
    });
    if (limited) refresh();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="bg-panel border border-line w-full max-w-2xl rounded-lg text-copy shadow-2xl relative flex flex-col max-h-[90vh] sm:max-h-[85vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex justify-between items-center border-b border-line px-4 sm:px-6 py-3 sm:py-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-black text-brand tracking-wide truncate">
                GACHA BANNERS
              </h2>
              <p className="text-[10px] sm:text-xs text-muted hidden sm:block">
                Choose your banner and pull for cosmetic items!
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-muted hover:text-copy font-bold text-xl p-2 rounded-lg hover:bg-sunken shrink-0"
          >
            ✕
          </button>
        </div>

        {/* Body: Tab (kiri di desktop / atas di mobile) + Preview */}
        <div className="flex flex-col sm:flex-row flex-1 overflow-hidden">
          {/* Tab Bar — horizontal di mobile, sidebar vertikal di desktop */}
          <div className="w-full sm:w-32 md:w-36 shrink-0 bg-board border-b sm:border-b-0 sm:border-r border-line flex flex-row sm:flex-col p-2 gap-2">
            <button
              type="button"
              onClick={() => setActiveBanner("standard")}
              className={`flex-1 sm:flex-none flex flex-row sm:flex-col items-center justify-center gap-1 py-2.5 sm:py-4 px-2 text-xs font-black rounded-md transition-all ${
                activeBanner === "standard"
                  ? "bg-action text-white shadow-md"
                  : "text-muted hover:text-copy hover:bg-panel"
              }`}
            >
              STANDARD
            </button>

            <button
              type="button"
              onClick={() => setActiveBanner("limited")}
              className={`relative flex-1 sm:flex-none flex flex-row sm:flex-col items-center justify-center gap-1 py-2.5 sm:py-4 px-2 text-xs font-black rounded-md transition-all ${
                activeBanner === "limited"
                  ? "bg-amber-400 text-black shadow-md"
                  : "text-muted hover:text-copy hover:bg-panel"
              }`}
            >
              LIMITED
              {banner && limitedGuaranteed && (
                <span className="absolute -top-1.5 -right-1.5 bg-red-500 text-white text-[7px] px-1.5 py-0.5 rounded-full font-black">
                  GUARANTEED
                </span>
              )}
              {!banner && upcoming && <span className="text-[9px] tracking-wide">UPCOMING</span>}
            </button>
          </div>

          {/* Preview Banner */}
          <div className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-6">
            {activeBanner === "standard" ? (
              <div className="banner-card p-5 sm:p-8 rounded-md border border-highlight/30 text-center shadow-sm">
                <span className="inline-block px-3 py-1 bg-action/10 border border-highlight/30 text-brand text-[10px] font-black rounded-full mb-3">
                  PERMANENT POOL
                </span>
                <h3 className="text-2xl sm:text-3xl font-black text-brand mb-2">
                  STANDARD BANNER
                </h3>
                <p className="text-xs text-muted mb-5 max-w-sm mx-auto">
                  Echoes That Remain!
                </p>
                {banner && <button type="button" onClick={() => setActiveBanner("limited")}
                  className="mb-4 text-xs font-bold text-price hover:underline cursor-pointer wrap-anywhere">
                  Limited now &middot; {banner.name} &rsaquo;
                </button>}

                <PityBar pity={standardPity} color="bg-action" />

                <button
                  type="button"
                  onClick={handlePull}
                  disabled={isRolling}
                  className="w-full sm:w-auto px-2 sm:px-8 py-3 text-sm font-black bg-action text-white rounded-xl hover:bg-action-hover transition-all transform hover:scale-105 shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <PullLabel />
                </button>
              </div>
            ) : (
              <div className="banner-card banner-card--limited p-4 sm:p-6 rounded-md border border-amber-300 text-center shadow-sm">
                {banner ? <>
                  <p className="text-xs text-muted mb-2">Ends in {countdown}</p>
                  <h3 className="text-xl sm:text-2xl font-black text-price wrap-anywhere">{banner.name}</h3>
                  <p className="mt-2 mb-3 text-sm font-bold text-copy wrap-anywhere">Rate up &middot; {banner.rateUpItemName}</p>
                  <p className="mb-3 text-xs text-muted">
                    {limitedGuaranteed ? "Your next SSR is guaranteed to be featured." : "50% chance of the featured item on an SSR."}
                    {" "}Pity and guarantee carry over.
                  </p>
                  <PityBar pity={limitedPity} color="bg-amber-400" />
                  <button type="button" onClick={handlePull} disabled={isRolling}
                    className="w-full sm:w-auto px-2 sm:px-8 py-3 text-sm font-black bg-amber-400 text-black rounded-xl hover:bg-amber-300 disabled:opacity-50">
                    <PullLabel />
                  </button>
                </> : status?.failed ? <p role="alert" className="text-sm">
                  Could not load limited banners. <button className="text-brand font-bold underline" onClick={refresh}>Retry</button>
                </p> : <p className="font-bold">{status ? "No limited banner is active" : "Checking schedule..."}</p>}
                {upcoming && <div className="mt-4 border-t border-line pt-3 text-xs text-muted">
                  <p className="font-bold text-copy wrap-anywhere">Up next &middot; {upcoming.name}</p>
                  <p className="wrap-anywhere">{upcoming.rateUpItemName}</p>
                  <time dateTime={upcoming.startDate}>{new Date(upcoming.startDate).toLocaleString(undefined,
                    { month:"short", day:"numeric", year:"numeric", hour:"numeric", minute:"2-digit", timeZoneName:"short" })}</time>
                </div>}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default BannerOverlay;
