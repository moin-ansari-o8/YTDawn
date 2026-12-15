// Download history kept in this browser (localStorage), so you can always see what was
// downloaded, what is downloading and what is waiting, even after the server forgot a job.
import type { Job } from './api';

const KEY = 'ytdawn_history_v1';
const MAX = 300;

export type HistoryStatus = Job['status'] | 'stopped';

export type HistoryItem = Omit<Job, 'status'> & {
  status: HistoryStatus;
  seen: number;   // last time the server reported it (ms)
};

export function loadHistory(): HistoryItem[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function save(list: HistoryItem[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX)));
  } catch {
    /* storage full or blocked: history just isn't kept */
  }
}

/** Merges the server's list into the stored history. Returns the new history (newest first). */
export function mergeHistory(prev: HistoryItem[], jobs: Job[]): HistoryItem[] {
  const now = Date.now();
  const byId = new Map(prev.map((h) => [h.id, h]));
  for (const j of jobs) byId.set(j.id, { ...byId.get(j.id), ...j, seen: now });
  const onServer = new Set(jobs.map((j) => j.id));
  const list = [...byId.values()].map((h) =>
    // the server no longer knows a download that was still running: it was stopped
    !onServer.has(h.id) && ['queued', 'downloading', 'processing'].includes(h.status) ? { ...h, status: 'stopped' as const } : h,
  );
  list.sort((a, b) => b.created - a.created);
  save(list);
  return list;
}

export function removeFromHistory(prev: HistoryItem[], ids: string[]): HistoryItem[] {
  const drop = new Set(ids);
  const list = prev.filter((h) => !drop.has(h.id));
  save(list);
  return list;
}
