import { ListOrdered, Search } from 'lucide-react';

export type View = 'video' | 'downloads';

type Props = {
  view: View;
  onChange: (v: View) => void;
  hasVideo: boolean;
  downloads: number;  // items in the list
  active: number;     // still running/waiting
};

// The panel's title stickers double as tabs: the open one is yellow and tilted,
// the other is white and lifts on hover. Switching never clears anything.
export function PanelTabs({ view, onChange, hasVideo, downloads, active }: Props) {
  const tabs: { id: View; label: string; icon: React.ReactNode; show: boolean }[] = [
    { id: 'video', label: 'Video found', icon: <Search className="h-3.5 w-3.5" strokeWidth={3} />, show: hasVideo },
    {
      id: 'downloads',
      label: active ? `Downloads · ${active} active` : `Downloads · ${downloads}`,
      icon: <ListOrdered className="h-3.5 w-3.5" strokeWidth={3} />,
      show: downloads > 0,
    },
  ];
  return (
    <div role="tablist" aria-label="Panel" className="absolute -left-3 -top-4 z-10 flex items-end gap-3">
      {tabs.filter((t) => t.show).map((t) => {
        const on = t.id === view;
        return (
          <button
            key={t.id}
            role="tab"
            aria-selected={on}
            onClick={() => onChange(t.id)}
            className={`inline-flex items-center gap-1.5 border-2 border-ink px-4 py-1.5 text-xs font-bold uppercase tracking-wider transition-transform ${
              on ? '-rotate-2 bg-yellow shadow-neo-sm' : 'rotate-1 bg-white shadow-[2px_2px_0_#161616] hover:-translate-y-0.5 hover:bg-cream-dark'
            }`}
          >
            {t.icon}
            {t.label}
            {t.id === 'downloads' && active > 0 && !on && <span className="ml-0.5 h-2 w-2 animate-pulse rounded-full bg-violet" aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}
