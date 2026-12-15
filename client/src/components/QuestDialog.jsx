import { useEffect, useRef } from "react";

export default function QuestDialog({ title, onClose, busy = false, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} aria-busy={busy}
      onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
      onClick={event => { if (!busy && event.target === ref.current) onClose(); }}
      className="quest-dialog m-auto w-[min(92vw,28rem)] max-h-[90dvh] overflow-auto overscroll-contain rounded-lg bg-panel text-copy shadow-xl backdrop:bg-black/65 backdrop:backdrop-blur-sm">
      <div className="relative">
        <button type="button" aria-label="Close" disabled={busy} onClick={onClose}
          className="absolute z-10 right-2 top-2 grid size-9 place-items-center rounded-full bg-sunken text-xl text-copy hover:bg-edge cursor-pointer disabled:opacity-50">×</button>
        {children}
      </div>
    </dialog>
  );
}
