import { Download, Eye, User } from 'lucide-react';
import type { VideoInfo } from '../lib/api';
import { formatBytes, formatDuration, formatViews } from '../lib/format';
import { DownloadStatus, type Phase } from './DownloadStatus';
import { QualityPicker } from './QualityPicker';

type Props = {
  info: VideoInfo;
  selected: string;
  onSelect: (id: string) => void;
  phase: Phase | null;
  onDownload: () => void;
  onCancel: () => void;
  onReset: () => void;
  onReveal: (jobId: string) => void;
  laptop: boolean;
};

// Visual = MATH × AI "InteractivePanel": 3px ink border, cream-white fill, big hard shadow,
// rotated sticker badge on the top-left corner, black title bar.
export function ResultPanel({ info, selected, onSelect, phase, onDownload, onCancel, onReset, onReveal, laptop }: Props) {
  const option = info.options.find((o) => o.id === selected);
  const busy = phase?.name === 'running' || phase?.name === 'picking';

  return (
    <section className="animate-scale-in relative flex flex-col border-[3px] border-ink bg-cream-white shadow-neo-lg lg:max-h-[calc(100vh-190px)]" aria-label="Video found">
      <div className="absolute -left-3 -top-4 z-10 -rotate-2 border-2 border-ink bg-yellow px-4 py-1.5 text-xs font-bold uppercase tracking-wider shadow-neo-sm">
        Pick one
      </div>
      <div className="shrink-0 bg-ink px-6 py-3 font-display text-sm font-bold uppercase tracking-widest text-cream">Video found</div>

      <div className="flex min-h-0 flex-col gap-5 p-5 md:p-6">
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
          <div className="min-w-0">
            <h3 className="line-clamp-3 text-lg leading-tight md:text-xl" title={info.title}>{info.title}</h3>
            <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-muted">
              {info.channel && <span className="inline-flex items-center gap-1"><User className="h-4 w-4" />{info.channel}</span>}
              {info.views > 0 && <span className="inline-flex items-center gap-1"><Eye className="h-4 w-4" />{formatViews(info.views)}</span>}
            </p>
          </div>
        </div>

        {/* list scrolls; padding keeps the selected card's border + shadow from being clipped,
            height shrinks on short screens so the whole panel stays on screen */}
        {phase?.name !== 'saved' && (<div className="-m-1 max-h-[420px] min-h-[150px] overflow-y-auto pb-2 pl-1 pr-3 pt-1 lg:max-h-none lg:flex-auto">
          <QualityPicker options={info.options} value={selected} onChange={onSelect} disabled={busy} />
        </div>)}

        {phase && phase.name !== 'error' && phase.name !== 'saved' ? (
          <DownloadStatus phase={phase} onCancel={onCancel} onReset={onReset} onReveal={onReveal} />
        ) : (
          <div className="grid gap-3">
            {phase && <DownloadStatus phase={phase} onCancel={onCancel} onReset={onReset} onReveal={onReveal} />}
            {!phase && (
              <>
                <button
                  type="button"
                  onClick={onDownload}
                  disabled={!option}
                  className="btn-tactile flex w-full items-center justify-center gap-3 rounded-full border-2 border-ink bg-yellow px-8 py-4 text-lg font-bold shadow-neo-sm disabled:opacity-50"
                >
                  <Download className="h-5 w-5" strokeWidth={3} />
                  Download {option?.label}
                  {option?.size ? <span className="font-mono text-sm">· {formatBytes(option.size)}</span> : null}
                </button>
                <p className="text-center text-xs text-ink-muted">
                  {laptop
                    ? 'You\u2019ll choose the folder next. The file is saved straight into it.'
                    : 'It downloads on the laptop first, then saves to this phone\u2019s Downloads.'}
                </p>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

export function ResultSkeleton() {
  return (
    <div className="relative border-[3px] border-ink bg-cream-white shadow-neo-lg" role="status" aria-live="polite">
      <div className="bg-ink px-6 py-3 font-display text-sm font-bold uppercase tracking-widest text-cream">Reading the video…</div>
      <div className="grid gap-4 p-7">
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
