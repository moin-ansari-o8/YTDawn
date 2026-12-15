// Typed wrappers around the Python API in web/server.py.
// Requests from a phone are authorised by the ytdawn_key cookie the server sets after the QR link.

export type Option = {
  id: string;
  kind: 'video' | 'audio';
  label: string;   // "1080p", "720p60", "MP3"
  tag: string;     // "Full HD", "4K", "AAC"
  detail: string;  // "1920×804 · 24 fps · AVC1 + M4A"
  ext: string;     // "mp4" | "m4a" | "opus" | "mp3"
  size: number;    // bytes, 0 = unknown
  best?: boolean;
};

export type VideoInfo = {
  url: string;
  id: string;
  title: string;
  channel: string;
  duration: number;
  thumbnail: string | null;
  views: number;
  options: Option[];
};

export type JobStatus = 'queued' | 'downloading' | 'processing' | 'done' | 'error' | 'cancelled';

export type Job = {
  id: string;
  status: JobStatus;
  stage: string;
  percent: number;
  downloaded: number;
  total: number;
  speed: number;
  eta: number | null;
  error: string | null;
  filename: string | null;
  filesize: number;
  saved_to: string | null; // laptop: folder the file was saved into
  elapsed: number;         // seconds the download took (0 while queued)
  position: number;        // place in the queue, 1 = next; 0 = not waiting
  created: number;
  url: string;
  title: string;
  thumbnail: string | null;
  duration: number;
  option: Option;
  folder: string | null;   // laptop: folder chosen for it
};

export type Health = { ok: boolean; ffmpeg: boolean; yt_dlp: string; laptop: boolean; last_folder: string | null; features?: string[] };

export type PhoneLink = { url: string | null; qr: string | null; error?: string };

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...init });
  } catch {
    throw new Error('Cannot reach the YTDawn server. Is it still running?');
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
  return body as T;
}

export const api = {
  health: () => request<Health>('/api/health'),
  info: (url: string) => request<VideoInfo>('/api/info', { method: 'POST', body: JSON.stringify({ url }) }),
  createJob: (url: string, optionId: string, folder: string | null) =>
    request<Job>('/api/jobs', { method: 'POST', body: JSON.stringify({ url, option_id: optionId, folder }) }),
  /** Opens the Windows "choose folder" dialog on the laptop. null = cancelled. */
  pickFolder: () => request<{ folder: string | null }>('/api/pick-folder', { method: 'POST' }),
  reveal: (id: string) => request<{ ok: boolean }>(`/api/jobs/${id}/reveal`, { method: 'POST' }),
  phone: () => request<PhoneLink>('/api/phone'),
  phoneReset: () => request<PhoneLink>('/api/phone/reset', { method: 'POST' }),
  job: (id: string) => request<Job>(`/api/jobs/${id}`),
  /** Every download, newest first (a phone only gets its own). */
  jobs: () => request<Job[]>('/api/jobs'),
  /** Drag & drop: the waiting downloads in their new order. */
  queueOrder: (ids: string[]) => request<{ ok: boolean }>('/api/queue/order', { method: 'POST', body: JSON.stringify({ ids }) }),
  deleteJob: (id: string) => request<{ ok: boolean }>(`/api/jobs/${id}`, { method: 'DELETE' }),
  fileUrl: (id: string) => `/api/jobs/${id}/file`,
};
