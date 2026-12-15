export function formatBytes(bytes: number): string {
  if (!bytes) return '0 MB';
  const mb = bytes / 1024 / 1024;
  return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${mb.toFixed(mb < 10 ? 1 : 0)} MB`;
}

export function formatDuration(seconds: number): string {
  if (!seconds) return '';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const mm = h ? String(m).padStart(2, '0') : String(m);
  return `${h ? h + ':' : ''}${mm}:${String(s).padStart(2, '0')}`;
}

export function formatViews(n: number): string {
  if (!n) return '';
  return Intl.NumberFormat('en', { notation: 'compact' }).format(n) + ' views';
}

export function formatSpeed(bps: number): string {
  return bps ? `${formatBytes(bps)}/s` : '';
}

export function formatEta(sec: number | null): string {
  if (sec == null) return '';
  const t = Math.round(sec);
  if (t >= 3600) return `${Math.floor(t / 3600)}h ${Math.floor((t % 3600) / 60)}m left`;
  return t >= 60 ? `${Math.floor(t / 60)}m ${t % 60}s left` : `${t}s left`;
}

/** Windows-safe file name (no \ / : * ? " < > |, no trailing dots/spaces). */
export function safeFileName(title: string): string {
  const clean = title.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '');
  return (clean || 'video').slice(0, 150);
}
