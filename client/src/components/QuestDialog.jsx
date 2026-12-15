import { useEffect, useRef } from "react";

export default function QuestDialog({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={onClose}
      onClick={event => { if (event.target === ref.current) onClose(); }}
      className="m-auto w-[min(92vw,28rem)] max-h-[90dvh] overflow-auto overscroll-contain rounded-lg bg-panel text-copy shadow-xl backdrop:bg-black/65 backdrop:backdrop-blur-sm">
      <div className="relative">
        <button type="button" aria-label="Close" onClick={onClose}
          className="absolute z-10 right-2 top-2 grid size-9 place-items-center rounded-full bg-black/60 text-xl text-white hover:bg-black/80 cursor-pointer">×</button>
        {children}
      </div>
    </dialog>
  );
}
