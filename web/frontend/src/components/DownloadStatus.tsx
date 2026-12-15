import { CircleCheck, FolderDown, RotateCcw, TriangleAlert, X } from 'lucide-react';
import type { Job } from '../lib/api';
import { formatBytes, formatEta, formatSpeed } from '../lib/format';

export type Phase =
  | { name: 'running'; job: Job }
  | { name: 'saving'; written: number; total: number }
  | { name: 'saved'; fileName: string; size: number; viaPicker: boolean }
  | { name: 'error'; message: string };

type Props = { phase: Phase; onCancel: () => void; onReset: () => void };

export function DownloadStatus({ phase, onCancel, onReset }: Props) {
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
    return (
      <div role="status" className="animate-scale-in rounded-xl border-2 border-ink bg-card-green p-4 shadow-neo-sm">
        <p className="flex items-center gap-2 font-display text-lg font-bold"><CircleCheck className="h-5 w-5 text-green" strokeWidth={2.5} /> Saved!</p>
        <p className="mt-1 break-all font-mono text-xs text-ink-soft">{phase.fileName} · {formatBytes(phase.size)}</p>
        {!phase.viaPicker && <p className="mt-1 text-xs text-ink-muted">Your browser saved it to its download folder.</p>}
        <button onClick={onReset} className="btn-tactile mt-3 inline-flex items-center gap-2 rounded-full border-2 border-ink bg-white px-4 py-2 text-sm font-bold shadow-neo-sm">
          <FolderDown className="h-4 w-4" strokeWidth={2.5} /> Download another quality
        </button>
      </div>
    );
  }

  const isSaving = phase.name === 'saving';
  const job = phase.name === 'running' ? phase.job : null;
  const percent = isSaving ? (phase.total ? (phase.written / phase.total) * 100 : 100) : job!.percent;
  const stage = isSaving ? 'Saving to your folder' : job!.stage;
  const indeterminate = job?.status === 'processing' || job?.status === 'queued';

  return (
    <div role="status" aria-live="polite" className="rounded-xl border-2 border-ink bg-cream-white p-4 shadow-neo-sm">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-display text-lg font-bold">{stage}…</p>
        <p className="font-mono text-2xl font-bold">{indeterminate ? '' : `${Math.floor(percent)}%`}</p>
      </div>
      <div className="mt-3 h-6 overflow-hidden rounded-full border-2 border-ink bg-white" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(percent)}>
        <div
          className={`progress-stripes h-full border-r-2 border-ink transition-[width] duration-300 ${isSaving ? 'bg-green' : 'bg-violet-soft'}`}
          style={{ width: `${indeterminate ? 100 : Math.max(percent, 3)}%` }}
        />
      </div>
      <div className="mt-2 flex items-center justify-between font-mono text-xs text-ink-muted">
        <span>
          {isSaving
            ? `${formatBytes(phase.written)}${phase.total ? ' / ' + formatBytes(phase.total) : ''}`
            : [job!.total ? `${formatBytes(job!.downloaded)} / ${formatBytes(job!.total)}` : '', formatSpeed(job!.speed), formatEta(job!.eta)].filter(Boolean).join(' · ')}
        </span>
        {!isSaving && (
          <button onClick={onCancel} className="inline-flex items-center gap-1 rounded-full px-2 py-1 font-bold text-ink hover:bg-cream-dark">
            <X className="h-3.5 w-3.5" strokeWidth={3} /> Cancel
          </button>
        )}
      </div>
    </div>
  );
}
