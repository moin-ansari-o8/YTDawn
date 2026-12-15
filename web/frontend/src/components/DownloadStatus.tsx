import { CircleCheck, FolderDown, FolderOpen, RotateCcw, TriangleAlert, X } from 'lucide-react';
import type { Job, Option } from '../lib/api';
import { formatBytes, formatDuration, formatEta, formatSpeed } from '../lib/format';

export type Phase =
  | { name: 'picking' }
  | { name: 'running'; job: Job }
  | { name: 'saved'; jobId: string; fileName: string; size: number; folder: string | null; option: Option; elapsed: number; videoLength: number }
  | { name: 'error'; message: string };

type Props = { phase: Phase; onCancel: () => void; onReset: () => void; onReveal: (jobId: string) => void };

export function DownloadStatus({ phase, onCancel, onReset, onReveal }: Props) {
  if (phase.name === 'error') {
    return (
      <div role="alert" className="rounded-xl border-2 border-ink bg-coral-soft/40 p-4 shadow-neo-sm">
        <p className="flex items-center gap-2 font-display text-lg font-bold"><TriangleAlert className="h-5 w-5" strokeWidth={2.5} /> Download failed</p>
        <p className="mt-1 break-words text-sm text-ink-soft">{phase.message}</p>
        <button onClick={onReset} className="btn-tactile mt-3 inline-flex items-center gap-2 rounded-full border-2 border-ink bg-white px-4 py-2 text-sm font-bold shadow-neo-sm">
          <RotateCcw className="h-4 w-4" strokeWidth={2.5} /> Try again
        </button>
      </div>
    );
  }

  if (phase.name === 'saved') {
    const rows: [string, string][] = [
      ['File', phase.fileName],
      ['Quality', `${phase.option.label} · ${phase.option.tag}`],
      ['Format', phase.option.kind === 'video' ? `${phase.option.ext.toUpperCase()} · ${phase.option.detail}` : phase.option.detail],
      ['Size', formatBytes(phase.size)],
      ...(phase.videoLength ? [['Length', formatDuration(phase.videoLength)] as [string, string]] : []),
      ['Saved in', phase.folder ?? 'Phone \u203a Downloads'],
      ['Took', formatTook(phase.elapsed)],
    ];
    return (
      <div role="status" className="animate-scale-in rounded-xl border-2 border-ink bg-card-green p-4 shadow-neo-sm">
        <p className="flex items-center gap-2 font-display text-lg font-bold"><CircleCheck className="h-5 w-5 text-green" strokeWidth={2.5} /> Saved!</p>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 border-t-2 border-dashed border-ink/20 pt-3 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="font-mono text-xs font-bold uppercase tracking-wider text-ink-muted">{k}</dt>
              <dd className="min-w-0 break-words font-medium text-ink">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-4 flex flex-wrap gap-2">
          {phase.folder && (
            <button onClick={() => onReveal(phase.jobId)} className="btn-tactile inline-flex items-center gap-2 rounded-full border-2 border-ink bg-yellow px-4 py-2 text-sm font-bold shadow-neo-sm">
              <FolderOpen className="h-4 w-4" strokeWidth={2.5} /> Show in folder
            </button>
          )}
          <button onClick={onReset} className="btn-tactile inline-flex items-center gap-2 rounded-full border-2 border-ink bg-white px-4 py-2 text-sm font-bold shadow-neo-sm">
            <FolderDown className="h-4 w-4" strokeWidth={2.5} /> Download another
          </button>
        </div>
      </div>
    );
  }

  if (phase.name === 'picking') {
    return (
      <div role="status" aria-live="polite" className="rounded-xl border-2 border-ink bg-cream-white p-4 shadow-neo-sm">
        <p className="font-display text-lg font-bold">Choose a folder in the window that just opened…</p>
        <p className="mt-1 text-xs text-ink-muted">It may be behind your browser. Check the taskbar.</p>
      </div>
    );
  }

  const job = phase.job;
  const indeterminate = job.status === 'processing' || job.status === 'queued';
  return (
    <div role="status" aria-live="polite" className="rounded-xl border-2 border-ink bg-cream-white p-4 shadow-neo-sm">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-display text-lg font-bold">{job.stage}…</p>
        <p className="font-mono text-2xl font-bold">{indeterminate ? '' : `${Math.floor(job.percent)}%`}</p>
      </div>
      <div className="mt-3 h-6 overflow-hidden rounded-full border-2 border-ink bg-white" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(job.percent)}>
        <div
          className="progress-stripes h-full border-r-2 border-ink bg-violet-soft transition-[width] duration-300"
          style={{ width: `${indeterminate ? 100 : Math.max(job.percent, 3)}%` }}
        />
      </div>
      <div className="mt-2 flex items-center justify-between font-mono text-xs text-ink-muted">
        <span>
          {[job.total ? `${formatBytes(job.downloaded)} / ${formatBytes(job.total)}` : '', formatSpeed(job.speed), formatEta(job.eta)].filter(Boolean).join(' · ')}
        </span>
        <button onClick={onCancel} className="inline-flex items-center gap-1 rounded-full px-2 py-1 font-bold text-ink hover:bg-cream-dark">
          <X className="h-3.5 w-3.5" strokeWidth={3} /> Cancel
        </button>
      </div>
    </div>
  );
}

function formatTook(sec: number): string {
  if (sec < 60) return `${sec}s`;
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), r = sec % 60;
  return h ? `${h}h ${m}m` : `${m}m ${r}s`;
}
