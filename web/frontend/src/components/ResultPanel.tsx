import { Download, Eye, ListOrdered, Loader2, TriangleAlert, User } from 'lucide-react';
import type { VideoInfo } from '../lib/api';
import { formatBytes, formatDuration, formatViews } from '../lib/format';
import { QualityPicker } from './QualityPicker';

export type Adding = 'picking' | 'creating' | null;

type Props = {
  info: VideoInfo;
  selected: string;
  onSelect: (id: string) => void;
  adding: Adding;
  addError: string | null;
  onDownload: () => void;
  laptop: boolean;
  queued: number;          // downloads still running/waiting
  onShowQueue: () => void;
};

// Visual = MATH × AI "InteractivePanel": 3px ink border, cream-white fill, big hard shadow,
// rotated sticker on the top-left corner as the panel title.
export function ResultPanel({ info, selected, onSelect, adding, addError, onDownload, laptop, queued, onShowQueue }: Props) {
  const option = info.options.find((o) => o.id === selected);
  const busy = adding !== null;

  return (
    <section className="animate-scale-in relative flex flex-col border-[3px] border-ink bg-cream-white shadow-neo-lg lg:max-h-[calc(100vh-230px)]" aria-label="Video found">
      <div className="absolute -left-3 -top-4 z-10 -rotate-2 border-2 border-ink bg-yellow px-4 py-1.5 text-xs font-bold uppercase tracking-wider shadow-neo-sm">
        Video found
      </div>
      {queued > 0 && (
        <button onClick={onShowQueue} className="absolute -top-4 left-44 z-10 inline-flex items-center gap-1.5 rotate-1 border-2 border-ink bg-violet-soft px-3 py-1.5 text-xs font-bold uppercase tracking-wider shadow-neo-sm hover:-translate-y-0.5">
          <ListOrdered className="h-3.5 w-3.5" strokeWidth={3} /> {queued} downloading
        </button>
      )}

      <div className="flex min-h-0 flex-col gap-5 p-5 pt-9 md:p-6 md:pt-9">
        {/* video card */}
        <div className="flex shrink-0 flex-col gap-4 sm:flex-row">
          <div className="relative w-full shrink-0 self-start overflow-hidden rounded-xl border-2 border-ink bg-ink sm:w-44">
            {info.thumbnail ? (
              <img src={info.thumbnail} alt="" className="aspect-video w-full object-cover" referrerPolicy="no-referrer" />
            ) : (
              <div className="aspect-video w-full" />
            )}
            {info.duration > 0 && (
              <span className="absolute bottom-2 right-2 rounded-md border-2 border-ink bg-yellow px-1.5 font-mono text-xs font-bold">
                {formatDuration(info.duration)}
              </span>
            )}
          </div>
          {/* right padding on xl: the floating "good videos" note sits over this corner */}
          <div className="min-w-0 xl:pr-24">
            <h3 className="line-clamp-3 text-lg leading-tight md:text-xl" title={info.title}>{info.title}</h3>
            <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-muted">
              {info.channel && <span className="inline-flex items-center gap-1"><User className="h-4 w-4" />{info.channel}</span>}
              {info.views > 0 && <span className="inline-flex items-center gap-1"><Eye className="h-4 w-4" />{formatViews(info.views)}</span>}
            </p>
          </div>
        </div>

        {/* list scrolls; padding keeps the selected card's border + shadow from being clipped,
            height shrinks on short screens so the whole panel stays on screen */}
        <div className="-m-1 max-h-[420px] min-h-[150px] overflow-y-auto pb-2 pl-1 pr-3 pt-1 lg:max-h-none lg:flex-auto">
          <QualityPicker options={info.options} value={selected} onChange={onSelect} disabled={busy} />
        </div>

        <div className="grid shrink-0 gap-3">
          {addError && (
            <p role="alert" className="flex items-start gap-2 rounded-xl border-2 border-ink bg-coral-soft/40 px-4 py-3 text-sm font-medium">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2.5} /> {addError}
            </p>
          )}
          <button
            type="button"
            onClick={onDownload}
            disabled={!option || busy}
            className="btn-tactile flex w-full items-center justify-center gap-3 rounded-full border-2 border-ink bg-yellow px-8 py-4 text-lg font-bold shadow-neo-sm disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-5 w-5 animate-spin" strokeWidth={3} /> : <Download className="h-5 w-5" strokeWidth={3} />}
            {adding === 'picking' ? 'Choose a folder in the window…' : adding === 'creating' ? 'Adding to downloads…' : <>
              {queued > 0 ? 'Add to queue' : 'Download'} {option?.label}
              {option?.size ? <span className="font-mono text-sm">· {formatBytes(option.size)}</span> : null}
            </>}
          </button>
          <p className="text-center text-xs text-ink-muted">
            {adding === 'picking'
              ? 'The folder window may be behind your browser. Check the taskbar.'
              : laptop
                ? 'You\u2019ll choose the folder next. The file is saved straight into it.'
                : 'It downloads on the laptop first, then saves to this phone\u2019s Downloads.'}
          </p>
        </div>
      </div>
    </section>
  );
}

export function ResultSkeleton() {
  return (
    <div className="relative border-[3px] border-ink bg-cream-white shadow-neo-lg" role="status" aria-live="polite">
      <div className="absolute -left-3 -top-4 z-10 -rotate-2 border-2 border-ink bg-yellow px-4 py-1.5 text-xs font-bold uppercase tracking-wider shadow-neo-sm">
        Reading the video…
      </div>
      <div className="grid gap-4 p-7 pt-10">
        <div className="flex gap-4">
          <div className="aspect-video w-56 animate-pulse rounded-xl border-2 border-ink bg-cream-dark" />
          <div className="flex-1 space-y-3">
            <div className="h-6 w-4/5 animate-pulse rounded bg-cream-dark" />
            <div className="h-4 w-1/2 animate-pulse rounded bg-cream-dark" />
          </div>
        </div>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-16 animate-pulse rounded-xl border-2 border-ink/20 bg-cream" />
        ))}
        <p className="text-center font-mono text-xs text-ink-muted">Asking YouTube for every quality. This takes about 10–20 seconds.</p>
      </div>
    </div>
  );
}
