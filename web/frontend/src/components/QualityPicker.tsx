import type { Option } from '../lib/api';
import { formatBytes } from '../lib/format';

const TAG_COLORS: Record<string, string> = {
  '8K': 'bg-violet text-cream',
  '4K': 'bg-violet text-cream',
  '2K': 'bg-blue text-ink',
  'Full HD': 'bg-green text-ink',
  HD: 'bg-yellow text-ink',
  SD: 'bg-cream-dark text-ink',
};

type Props = { options: Option[]; value: string; onChange: (id: string) => void; disabled?: boolean };

/** Accessible radio group: real <input type="radio"> elements, styled as neo-brutalist cards. */
export function QualityPicker({ options, value, onChange, disabled }: Props) {
  const video = options.filter((o) => o.kind === 'video');
  const audio = options.filter((o) => o.kind === 'audio');
  return (
    <fieldset disabled={disabled} className="min-w-0 space-y-5">
      <legend className="sr-only">Choose a quality</legend>
      {video.length > 0 && <Group title="Video + audio · MP4" items={video} value={value} onChange={onChange} />}
      {audio.length > 0 && <Group title="Audio only" items={audio} value={value} onChange={onChange} />}
    </fieldset>
  );
}

function Group({ title, items, value, onChange }: { title: string; items: Option[]; value: string; onChange: (id: string) => void }) {
  return (
    <div>
      <p className="annotation-label mb-2">{title}</p>
      <div className="grid gap-2.5">
        {items.map((o) => {
          const checked = o.id === value;
          return (
            <label
              key={o.id}
              className={`group relative flex cursor-pointer items-center gap-4 rounded-xl border-2 border-ink px-4 py-3 transition-all duration-100 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-violet ${
                checked ? '-translate-x-0.5 -translate-y-0.5 bg-yellow-soft shadow-neo-md' : 'bg-cream-white hover:bg-cream'
              }`}
            >
              <input
                type="radio"
                name="quality"
                value={o.id}
                checked={checked}
                onChange={() => onChange(o.id)}
                className="peer sr-only"
              />
              {/* custom radio dot */}
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 border-ink bg-white" aria-hidden="true">
                <span className={`h-3 w-3 rounded-full bg-ink transition-transform ${checked ? 'scale-100' : 'scale-0'}`} />
              </span>

              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-xl font-bold leading-none">{o.label}</span>
                  <span className={`rounded-md border-2 border-ink px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider ${TAG_COLORS[o.tag] ?? 'bg-pink-soft text-ink'}`}>
                    {o.tag}
                  </span>
                  {o.best && (
                    <span className="rounded-md border-2 border-ink bg-ink px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-yellow">Best</span>
                  )}
                </span>
                <span className="mt-1 block break-words font-mono text-xs text-ink-muted">{o.detail}</span>
              </span>

              <span className="shrink-0 text-right font-mono text-sm font-bold">{o.size ? formatBytes(o.size) : '—'}</span>
            </label>
          );
        })}
      </div>
    </div>
  );
}
