import { useEffect, useRef, useState } from 'react';
import { History, ListOrdered, Menu } from 'lucide-react';

type Props = { active: number; history: number; onQueue: () => void; onOpen: () => void };

/** Round menu button (next to the phone button): Queue and History. */
export function MenuButton({ active, history, onQueue, onOpen }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  const item = 'flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-bold hover:bg-yellow-soft disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent';
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Queue and history"
        title="Queue and history"
        className="btn-tactile relative grid h-11 w-11 place-items-center rounded-full border-2 border-ink bg-white shadow-neo-sm"
      >
        <Menu className="h-5 w-5" strokeWidth={2.5} />
        {active > 0 && (
          <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full border-2 border-ink bg-violet-soft px-1 font-mono text-[10px] font-bold">
            {active}
          </span>
        )}
      </button>
      {open && (
        <div role="menu" className="animate-scale-in absolute right-0 top-14 z-50 w-60 overflow-hidden rounded-xl border-2 border-ink bg-white shadow-neo-md">
          <button role="menuitem" disabled={!active} onClick={() => { onQueue(); setOpen(false); }} className={item}>
            <ListOrdered className="h-4 w-4" strokeWidth={2.5} /> Queue
            <span className="ml-auto font-mono text-xs text-ink-muted">{active ? `${active} active` : 'empty'}</span>
          </button>
          <button role="menuitem" disabled={!history} onClick={() => { onOpen(); setOpen(false); }} className={`${item} border-t-2 border-dashed border-ink/15`}>
            <History className="h-4 w-4" strokeWidth={2.5} /> History
            <span className="ml-auto font-mono text-xs text-ink-muted">{history}</span>
          </button>
        </div>
      )}
    </div>
  );
}
