import { useEffect, useRef } from "react";
import "./GachaOverlay.css";

const RARITY_STYLE = {
  R: { badge: "bg-sky-100 text-sky-800", card: "border-t-sky-400 bg-sky-400/10" },
  SR: { badge: "bg-purple-100 text-purple-800", card: "border-t-purple-400 bg-purple-400/10" },
  SSR: { badge: "bg-amber-100 text-amber-900", card: "border-t-amber-400 bg-amber-400/10" },
};
const REEL_START_INDEX = 2;
const DEFAULT_STYLE = { badge: "bg-sunken text-copy", card: "border-t-edge bg-board" };
const BANNER_NOTE = {
  limited_win: "Won the 50/50",
  limited_guaranteed: "Guaranteed featured pull",
  limited_lose: "Your next limited SSR is guaranteed to be featured.",
};

function GachaOverlay({ phase, animationMs, tickTimes, previewItems, result, onClose, onSkip }) {
  const dialogRef = useRef(null);
  const continueRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useEffect(() => {
    if (phase === "result") continueRef.current?.focus();
  }, [phase]);

  const finished = phase === "result";
  const specialReveal = phase === "ssr";
  const canSkip = !finished && phase !== "skipped";
  const rarity = RARITY_STYLE[result?.rarity] ?? DEFAULT_STYLE;
  const featured = result?.bannerResult === "limited_win" ||
    result?.bannerResult === "limited_guaranteed";
  const bannerNote = BANNER_NOTE[result?.bannerResult];
  const landingIndex = REEL_START_INDEX + tickTimes.length;
  const reelItems = Array.from(
    { length: landingIndex + REEL_START_INDEX + 1 },
    (_, index) => previewItems[index % previewItems.length],
  );
  const stops = phase === "rolling" && tickTimes.map((time, index) =>
    `${(index + 1) / tickTimes.length} ${100 * time / animationMs}%`
  );
  const landingItem = result?.rarity === "SSR" ? null : result;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="gacha-title"
      onCancel={(event) => {
        event.preventDefault();
        if (finished) onClose();
        else if (canSkip) onSkip();
      }}
      style={animationMs ? { "--gacha-duration": `${animationMs}ms` } : undefined}
      className={`gacha-dialog fixed inset-0 m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-md overflow-y-auto rounded-lg border border-line bg-panel p-0 text-copy shadow-2xl${specialReveal ? " gacha-dialog--ssr" : ""}`}
    >
      <header className="flex min-h-16 items-center justify-between gap-4 border-b border-line px-4 py-3 sm:px-6">
        <h2 id="gacha-title" className="text-lg font-black text-brand">
          {finished ? "Pull result" : "Gacha pull"}
        </h2>
        {canSkip && (
          <button
            type="button"
            onClick={onSkip}
            className="min-h-10 shrink-0 cursor-pointer rounded-md border border-line bg-panel px-3 text-sm font-bold text-brand transition-colors hover:border-brand/40 hover:bg-tint focus-visible:outline-2 focus-visible:outline-brand"
          >
            Skip
          </button>
        )}
      </header>

      <div className="p-4 sm:p-6">
        {phase === "rolling" && (
          <>
            <p role="status" className="mb-3 text-sm font-bold text-copy">
              Rolling...
            </p>
            <div className="gacha-reel relative overflow-hidden rounded-lg border border-line bg-board px-3 py-4" aria-hidden="true">
              <div
                className="gacha-reel-track"
                style={{
                  "--gacha-tempo": `linear(0, ${stops.join(", ")}, 1)`,
                  "--gacha-start-index": REEL_START_INDEX,
                  "--gacha-landing-index": landingIndex,
                }}
              >
                {reelItems.map((preview, index) => {
                  const isLandingCard = index === landingIndex;
                  const item = isLandingCard ? landingItem : preview;
                  const style = RARITY_STYLE[item?.rarity] ?? DEFAULT_STYLE;
                  return (
                    <div
                      key={`${preview.name}-${index}`}
                      className={`game-card gacha-reel-card rounded-lg border border-t-4 border-line p-2 shadow-sm ${style.card}`}
                      data-reel-landing={isLandingCard ? "" : undefined}
                    >
                      {item ? (
                        <>
                          <span className={`rounded px-1.5 py-0.5 text-[10px] font-black ${style.badge}`}>
                            {item.rarity}
                          </span>
                          <p className="mt-2 text-xs leading-snug font-bold text-copy">
                            {item.name}
                          </p>
                        </>
                      ) : (
                        <div className="grid h-full place-items-center text-2xl font-black text-brand">
                          ?
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="gacha-reel-marker" />
            </div>
          </>
        )}

        {(phase === "waiting" || phase === "skipped") && (
          <div role="status" className="flex min-h-28 items-center justify-center gap-3 rounded-lg border border-line bg-board px-4 text-center text-sm font-semibold text-copy">
            <span aria-hidden="true" className="size-5 shrink-0 rounded-full border-2 border-highlight/30 border-t-[#1e720f] motion-safe:animate-spin" />
            Waiting for the result...
          </div>
        )}

        {specialReveal && (
          <div className="gacha-ssr-stage" aria-hidden="true">
            <div className="gacha-ssr-glow" />
            <div className="gacha-ssr-card">
              <div className="gacha-ssr-face gacha-ssr-back">
                <span className="gacha-ssr-seal" />
              </div>
              <div className="gacha-ssr-face gacha-ssr-front">
                <span className="text-xs font-black tracking-widest text-amber-800">SSR</span>
                <p className="mt-2 text-base leading-tight font-black text-gray-900">{result.name}</p>
              </div>
            </div>
          </div>
        )}

        {finished && result && (
          <div className="gacha-result" aria-live="polite">
            <div className={`game-card rounded-xl border border-t-4 border-line p-4 sm:p-5 ${rarity.card}`}>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded px-2 py-1 text-xs font-black ${rarity.badge}`}>
                  {result.rarity}
                </span>
                {featured && (
                  <span className="rounded border border-amber-200 bg-white px-2 py-0.5 text-xs font-bold text-amber-900">
                    Featured
                  </span>
                )}
              </div>
              <h3 className="mt-3 text-xl leading-tight font-black text-copy sm:text-2xl">
                {result.name}
              </h3>
              {bannerNote && <p className="mt-2 text-xs font-semibold text-copy">{bannerNote}</p>}
              {result.isPityReward && !bannerNote && (
                <p className="mt-2 text-xs font-semibold text-copy">Pity reward</p>
              )}
            </div>

            {result.isDuplicate ? (
              <p className="mt-4 text-sm text-copy">
                Duplicate converted to <strong className="text-brand">+{result.shardsEarned} Shards</strong>.
              </p>
            ) : (
              <p className="mt-4 text-sm text-muted">Added to your inventory.
                {result.profileUnlocks && <strong className="mt-1 block text-brand">Profile unlock · {result.profileUnlocks}</strong>}
              </p>
            )}

            <button
              ref={continueRef}
              type="button"
              onClick={onClose}
              className="mt-4 min-h-11 w-full cursor-pointer rounded-md bg-action px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              Continue
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}

export default GachaOverlay;
