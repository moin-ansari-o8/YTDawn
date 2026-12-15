import { History, ListOrdered, Search } from 'lucide-react';

export type View = 'video' | 'queue' | 'history';

type Props = {
  view: View;
  onChange: (v: View) => void;
  hasVideo: boolean;
  active: number;    // downloading + waiting
  history: number;   // items in history
};

// The panel's title stickers double as tabs: the open one is yellow and tilted,
// the others are white and lift on hover. Switching never clears anything.
export function PanelTabs({ view, onChange, hasVideo, active, history }: Props) {
  const tabs: { id: View; label: string; icon: React.ReactNode; show: boolean }[] = [
    { id: 'video', label: 'Video found', icon: <Search className="h-3.5 w-3.5" strokeWidth={3} />, show: hasVideo },
    { id: 'queue', label: `Queue · ${active}`, icon: <ListOrdered className="h-3.5 w-3.5" strokeWidth={3} />, show: active > 0 },
    { id: 'history', label: 'History', icon: <History className="h-3.5 w-3.5" strokeWidth={3} />, show: history > 0 },
  ];
  return (
    <div role="tablist" aria-label="Panel" className="absolute -left-3 -top-4 z-10 flex items-end gap-2.5">
      {tabs.filter((t) => t.show).map((t) => {
        const on = t.id === view;
        return (
          <button
            key={t.id}
            role="tab"
            aria-selected={on}
            onClick={() => onChange(t.id)}
            className={`inline-flex items-center gap-1.5 border-2 border-ink px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider transition-transform ${
              on ? '-rotate-2 bg-yellow shadow-neo-sm' : 'rotate-1 bg-white shadow-[2px_2px_0_#161616] hover:-translate-y-0.5 hover:bg-cream-dark'
            }`}
          >
            {t.icon}
            {t.label}
            {t.id === 'queue' && !on && <span className="ml-0.5 h-2 w-2 animate-pulse rounded-full bg-violet" aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}
