"""
YTDawn Web - local web app for downloading videos (with audio) or audio only, via yt-dlp.

Run:  python server.py                 (opens http://127.0.0.1:8765 in your browser)
      python server.py --no-browser --port 9000

On the laptop (127.0.0.1) the finished file is written straight into a folder you pick.
Phones on the same Wi-Fi can use it too after scanning the QR code (needs the access key);
they get the file as a normal browser download.
"""

from __future__ import annotations

import argparse
import ipaddress
import itertools
import json
import os
import re
import secrets
import shutil
import socket
import subprocess
import sys
import threading
import time
import uuid
import webbrowser
from pathlib import Path
from typing import Any

import segno
import uvicorn
import yt_dlp
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

# ---------------------------------------------------------------- paths
# APP_DIR: where the code + built UI live (PyInstaller unpacks into sys._MEIPASS).
# DATA_DIR: writable place for temp downloads + settings (env YTDAWN_DATA, used by the .exe).
APP_DIR = Path(getattr(sys, "_MEIPASS", Path(__file__).parent)).resolve()
DIST_DIR = APP_DIR / "frontend" / "dist"
DATA_DIR = Path(os.environ.get("YTDAWN_DATA") or Path(__file__).parent).resolve()
JOBS_DIR = DATA_DIR / ".jobs"
SETTINGS_FILE = DATA_DIR / "settings.json"
JOBS_FILE = DATA_DIR / "jobs.json"        # queue + history, so a restart resumes where it stopped
JOB_TTL_SECONDS = 60 * 60  # finished temp downloads (phone path) are deleted after 1 hour
PORT = 8765                # set in main()

# ---------------------------------------------------------------- yt-dlp base options
BASE_YDL_OPTS: dict[str, Any] = {
    "quiet": True,
    "noprogress": True,        # we report progress through hooks, not the console
    "no_warnings": True,
    "noplaylist": True,          # a watch?v=..&list=.. link downloads only that video
    "windowsfilenames": True,
    "js_runtimes": {"deno": {}, "node": {}},  # YouTube needs a JS runtime; Node is installed
    "socket_timeout": 20,
    "retries": 10,
    "fragment_retries": 10,
    "continuedl": True,
    "updatetime": False,       # file date = when you downloaded it (not the upload date)
}

CODEC_RANK = {"avc1": 0, "vp9": 1, "vp09": 1, "av01": 2}  # lower = preferred (compatibility)

# ---------------------------------------------------------------- settings (access key, last folder)
_settings_lock = threading.Lock()


def load_settings() -> dict:
    try:
        return json.loads(SETTINGS_FILE.read_text(encoding="utf-8"))
    except Exception:
        return {}


def save_setting(key: str, value: Any) -> None:
    with _settings_lock:
        data = load_settings()
        data[key] = value
        SETTINGS_FILE.parent.mkdir(parents=True, exist_ok=True)
        SETTINGS_FILE.write_text(json.dumps(data, indent=2), encoding="utf-8")


def access_key() -> str:
    key = load_settings().get("access_key")
    if not key:
        key = secrets.token_urlsafe(9)
        save_setting("access_key", key)
    return key


def lan_ip() -> str | None:
    """IP of this laptop on the home network (no packet is actually sent)."""
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("10.255.255.255", 1))
            ip = s.getsockname()[0]
        return None if ip.startswith("127.") else ip
    except OSError:
        return None


def is_loopback(host: str | None) -> bool:
    try:
        return ipaddress.ip_address(host or "").is_loopback
    except ValueError:
        return False


def is_private(host: str | None) -> bool:
    try:
        return ipaddress.ip_address(host or "").is_private
    except ValueError:
        return False


def is_laptop(request: Request) -> bool:
    return is_loopback(request.client.host if request.client else None)


# ================================================================ helpers
def codec_family(vcodec: str | None) -> str:
    v = (vcodec or "").lower()
    for key in ("avc1", "vp09", "vp9", "av01"):
        if v.startswith(key):
            return "vp9" if key == "vp09" else key
    return v.split(".")[0] or "unknown"


def size_of(fmt: dict | None) -> int:
    if not fmt:
        return 0
    return int(fmt.get("filesize") or fmt.get("filesize_approx") or 0)


def quality_label(fmt: dict) -> int:
    """YouTube calls a letterboxed 1920x804 stream '1080p'. Use format_note first."""
    note = fmt.get("format_note") or ""
    m = re.search(r"(\d{3,4})p", note)
    if m:
        return int(m.group(1))
    w, h = fmt.get("width") or 0, fmt.get("height") or 0
    if not (w and h):
        return h
    # letterboxed/vertical video: snap the long side to the usual 16:9 ladder (1920 -> 1080p)
    guess = round(max(w, h) * 9 / 16)
    ladder = [144, 240, 360, 480, 720, 1080, 1440, 2160, 4320]
    return min(ladder, key=lambda x: abs(x - guess))


def quality_tag(p: int) -> str:
    if p >= 4320: return "8K"
    if p >= 2160: return "4K"
    if p >= 1440: return "2K"
    if p >= 1080: return "Full HD"
    if p >= 720: return "HD"
    return "SD"


def is_audio_only(f: dict) -> bool:
    return f.get("vcodec") == "none" and f.get("acodec") not in (None, "none")


def is_video_only(f: dict) -> bool:
    return f.get("vcodec") not in (None, "none") and f.get("acodec") in (None, "none") and bool(f.get("height"))


def is_progressive(f: dict) -> bool:
    return f.get("vcodec") not in (None, "none") and f.get("acodec") not in (None, "none") and bool(f.get("height"))


def build_options(info: dict) -> list[dict]:
    """Turn yt-dlp's format list into a short, clean list of choices.

    yt-dlp already sorts `formats` worst -> best (it accounts for original-language
    audio, DRC tracks, protocols...), so the LAST matching item is the best one.
    """
    formats = [f for f in info.get("formats") or [] if f.get("format_id")]
    audios = [f for f in formats if is_audio_only(f)]
    best_audio = audios[-1] if audios else None
    m4a = [a for a in audios if a.get("ext") == "m4a"]
    best_m4a = m4a[-1] if m4a else None
    opus = [a for a in audios if (a.get("acodec") or "").startswith("opus")]
    best_opus = opus[-1] if opus else None
    audio_for_video = best_m4a or best_audio  # AAC keeps the MP4 playable everywhere

    options: list[dict] = []

    # Direct https (DASH) streams are faster and carry sizes; ignore HLS (m3u8) duplicates when they exist.
    direct = [f for f in formats if is_video_only(f) and f.get("protocol") in ("https", "http")]
    video_pool = direct or [f for f in formats if is_video_only(f)]

    # ---- video + audio (DASH: separate streams merged by ffmpeg)
    groups: dict[tuple[int, int], dict] = {}
    for f in video_pool:
        p = quality_label(f)
        fps = int(round(f.get("fps") or 30))
        key = (p, 60 if fps > 30 else 30)
        rank = CODEC_RANK.get(codec_family(f.get("vcodec")), 9)
        cur = groups.get(key)
        # same codec rank -> later (better) item wins because formats are sorted worst->best
        if cur is None or rank <= cur["rank"]:
            groups[key] = {"fmt": f, "rank": rank}

    for (p, fps_bucket), g in sorted(groups.items(), key=lambda kv: (kv[0][0], kv[0][1]), reverse=True):
        v = g["fmt"]
        fmt_str = f"{v['format_id']}+{audio_for_video['format_id']}" if audio_for_video else v["format_id"]
        options.append({
            "id": f"v-{v['format_id']}",
            "kind": "video",
            "label": f"{p}p" + ("60" if fps_bucket == 60 else ""),
            "tag": quality_tag(p),
            "detail": f"{v.get('width')}×{v.get('height')} · {int(round(v.get('fps') or 0))} fps · {codec_family(v.get('vcodec')).upper()} + {(audio_for_video or {}).get('ext', '').upper() or 'no audio'}",
            "ext": "mp4",
            "size": size_of(v) + size_of(audio_for_video),
            "format": fmt_str,
            "postprocess": None,
        })

    # ---- fallback: sites with only progressive (already muxed) formats
    if not options:
        seen: set[int] = set()
        for f in reversed([f for f in formats if is_progressive(f)]):
            p = quality_label(f)
            if p in seen:
                continue
            seen.add(p)
            options.append({
                "id": f"v-{f['format_id']}", "kind": "video", "label": f"{p}p", "tag": quality_tag(p),
                "detail": f"{f.get('width')}×{f.get('height')} · {f.get('ext', '').upper()}",
                "ext": "mp4", "size": size_of(f), "format": f["format_id"], "postprocess": None,
            })

    # ---- audio only
    if best_m4a:
        options.append({
            "id": "a-m4a", "kind": "audio", "label": "M4A", "tag": "AAC",
            "detail": f"Original AAC · {int(best_m4a.get('abr') or 0)} kbps · no re-encode",
            "ext": "m4a", "size": size_of(best_m4a), "format": best_m4a["format_id"], "postprocess": None,
        })
    if best_opus:
        options.append({
            "id": "a-opus", "kind": "audio", "label": "OPUS", "tag": "Best",
            "detail": f"Original Opus · {int(best_opus.get('abr') or 0)} kbps · no re-encode",
            "ext": "opus", "size": size_of(best_opus), "format": best_opus["format_id"], "postprocess": "opus",
        })
    if best_audio:
        options.append({
            "id": "a-mp3", "kind": "audio", "label": "MP3", "tag": "320k",
            "detail": "Converted to MP3 320 kbps · plays on anything",
            "ext": "mp3", "size": 0, "format": best_audio["format_id"], "postprocess": "mp3",
        })

    # ---- nothing recognisable: let yt-dlp decide
    if not options:
        options.append({
            "id": "best", "kind": "video", "label": "BEST", "tag": "Auto",
            "detail": "Best available video and audio", "ext": "mp4", "size": 0,
            "format": "bv*+ba/b", "postprocess": None,
        })

    if options and options[0]["kind"] == "video":
        options[0]["best"] = True
    return options


# ================================================================ info cache
_info_cache: dict[str, tuple[float, dict]] = {}
_INFO_TTL = 15 * 60


def extract(url: str) -> dict:
    hit = _info_cache.get(url)
    if hit and time.time() - hit[0] < _INFO_TTL:
        return hit[1]
    with yt_dlp.YoutubeDL({**BASE_YDL_OPTS, "skip_download": True}) as ydl:
        info = ydl.extract_info(url, download=False)
    if info.get("_type") == "playlist" or "entries" in info:
        raise HTTPException(400, "That's a playlist link. Paste a single video link instead.")
    info = ydl.sanitize_info(info)
    _info_cache[url] = (time.time(), info)
    return info


def clean_url(url: str) -> str:
    url = (url or "").strip()
    if not re.match(r"^https?://", url, re.I):
        raise HTTPException(400, "Paste a full link that starts with https://")
    return url



# ================================================================ jobs
_order = itertools.count(1)


def _order_bump(n: float) -> None:
    """After loading jobs.json, keep new jobs after every loaded one."""
    global _order
    _order = itertools.count(max(int(n) + 1, next(_order)))


class Job:
    def __init__(self, url: str, option: dict, info: dict, folder: Path | None):
        self.id = uuid.uuid4().hex[:12]
        self.url, self.option = url, option
        self.title = info.get("title") or "video"
        self.thumbnail = info.get("thumbnail")
        self.duration = info.get("duration") or 0
        self.folder = folder                                   # laptop: save straight here
        self.dir = (folder / f".ytdawn-{self.id}") if folder else (JOBS_DIR / self.id)  # temp parts
        self.status = "queued"        # queued|downloading|processing|done|error|cancelled
        self.stage = "Waiting to start"
        self.downloaded = 0
        self.total = option.get("size") or 0
        self.speed = 0.0
        self.eta: int | None = None
        self.error: str | None = None
        self.filepath: Path | None = None
        self.created_at = time.time()
        self.started_at: float | None = None   # set when the job leaves the queue
        self.finished_at: float | None = None
        self.order = next(_order)     # queue order; smaller runs first (drag & drop changes it)
        self.cancel = threading.Event()
        self._done_bytes = 0          # bytes of finished parts (video part, then audio part)

    # ---- persistence (jobs.json). Progress numbers are not saved; they come back on resume.
    def to_disk(self) -> dict:
        return {
            "id": self.id, "url": self.url, "option": self.option, "folder": str(self.folder) if self.folder else None,
            "title": self.title, "thumbnail": self.thumbnail, "duration": self.duration,
            "status": self.status, "stage": self.stage, "error": self.error, "total": self.total,
            "filepath": str(self.filepath) if self.filepath else None,
            "created_at": self.created_at, "started_at": self.started_at, "finished_at": self.finished_at,
            "order": self.order,
        }

    @classmethod
    def from_disk(cls, d: dict) -> "Job":
        job = cls(d["url"], d["option"], {"title": d.get("title"), "thumbnail": d.get("thumbnail"), "duration": d.get("duration")},
                  Path(d["folder"]) if d.get("folder") else None)
        job.id = d["id"]
        job.dir = (job.folder / f".ytdawn-{job.id}") if job.folder else (JOBS_DIR / job.id)
        job.status, job.stage, job.error = d.get("status", "queued"), d.get("stage", ""), d.get("error")
        job.total = d.get("total") or job.total
        job.filepath = Path(d["filepath"]) if d.get("filepath") else None
        job.created_at = d.get("created_at") or time.time()
        job.started_at, job.finished_at = d.get("started_at"), d.get("finished_at")
        job.order = d.get("order", job.order)
        if job.status in ACTIVE:      # the app was closed mid-download: queue it again, it resumes
            job.status, job.stage, job.finished_at = "queued", "Resuming", None
        return job

    def public(self) -> dict:
        pct = min(100.0, self.downloaded / self.total * 100) if self.total else 0.0
        if self.status in ("processing", "done"):
            pct = 100.0
        return {
            "id": self.id, "status": self.status, "stage": self.stage,
            "percent": round(pct, 1), "downloaded": self.downloaded, "total": self.total,
            "speed": self.speed, "eta": self.eta, "error": self.error,
            "filename": self.filepath.name if self.filepath else None,
            "filesize": self.filepath.stat().st_size if self.filepath and self.filepath.exists() else 0,
            "file_exists": bool(self.filepath and self.filepath.exists()),
            "saved_to": str(self.folder) if self.folder and self.status == "done" else None,
            "elapsed": round((self.finished_at or time.time()) - self.started_at) if self.started_at else 0,
            "position": queue_position(self),
            "created": self.created_at,
            # enough to draw the card and to retry without fetching the link again
            "url": self.url, "title": self.title, "thumbnail": self.thumbnail, "duration": self.duration,
            "option": {k: v for k, v in self.option.items() if k not in ("format", "postprocess")},
            "folder": str(self.folder) if self.folder else None,
        }


JOBS: dict[str, Job] = {}
ACTIVE = ("queued", "downloading", "processing")
_jobs_lock = threading.RLock()
_wake = threading.Condition(_jobs_lock)
_save_lock = threading.Lock()


def waiting_jobs() -> list[Job]:
    return sorted((j for j in JOBS.values() if j.status == "queued"), key=lambda j: j.order)


def queue_position(job: Job) -> int:
    """1 = next to start. 0 = not waiting."""
    if job.status != "queued":
        return 0
    return next((i + 1 for i, j in enumerate(waiting_jobs()) if j is job), 0)


def save_jobs() -> None:
    """Writes the queue + history to jobs.json (atomic replace)."""
    with _jobs_lock:
        data = [j.to_disk() for j in JOBS.values() if j.status != "cancelled"]
    try:
        with _save_lock:
            DATA_DIR.mkdir(parents=True, exist_ok=True)
            tmp = JOBS_FILE.with_suffix(".tmp")
            tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
            tmp.replace(JOBS_FILE)
    except OSError as exc:
        print("!! could not save jobs.json:", exc)


def load_jobs() -> None:
    try:
        data = json.loads(JOBS_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return
    for d in data:
        try:
            job = Job.from_disk(d)
        except (KeyError, TypeError):
            continue
        JOBS[job.id] = job
        _order_bump(job.order)


def worker() -> None:
    """ONE worker = a real queue: downloads run one after another, each at full speed,
    in the order shown in the app (drag & drop changes it)."""
    while True:
        with _wake:
            while not waiting_jobs():
                _wake.wait()
            job = waiting_jobs()[0]
            job.status, job.stage = "downloading", "Starting"
        save_jobs()
        try:
            run_job(job)
        finally:
            save_jobs()


def submit(job: Job) -> None:
    with _wake:
        JOBS[job.id] = job
        _wake.notify()
    save_jobs()


def run_job(job: Job) -> None:
    if job.cancel.is_set():           # cancelled just as it was picked from the queue
        job.status, job.stage, job.finished_at = "cancelled", "Cancelled", time.time()
        return
    job.started_at = time.time()
    job.dir.mkdir(parents=True, exist_ok=True)
    if os.name == "nt" and job.folder:
        subprocess.run(["attrib", "+h", str(job.dir)], capture_output=True)  # hide the temp folder
    opt = job.option

    def progress_hook(d: dict) -> None:
        if job.cancel.is_set():
            raise yt_dlp.utils.DownloadCancelled("Cancelled by user")
        if d["status"] == "downloading":
            job.status = "downloading"
            part_total = d.get("total_bytes") or d.get("total_bytes_estimate") or 0
            vcodec = (d.get("info_dict") or {}).get("vcodec")
            job.stage = "Downloading audio" if vcodec in (None, "none") else "Downloading video"
            job.downloaded = job._done_bytes + (d.get("downloaded_bytes") or 0)
            job.total = max(job.total, job._done_bytes + part_total)
            # yt-dlp's own speed/eta are per chunk (YouTube is fetched in ~10 MB pieces) and per
            # part (video, then audio), so they jump to 0s and back. Smooth the speed and work out
            # the time left from the WHOLE remaining size instead.
            if d.get("speed"):
                job.speed = d["speed"] if not job.speed else 0.15 * d["speed"] + 0.85 * job.speed
            remaining = max(0, job.total - job.downloaded)
            job.eta = int(remaining / job.speed) if job.speed > 0 and job.total else None
        elif d["status"] == "finished":
            job._done_bytes += d.get("total_bytes") or d.get("downloaded_bytes") or 0
            job.downloaded = job._done_bytes

    def pp_hook(d: dict) -> None:
        if d["status"] == "started":
            name = d.get("postprocessor", "")
            if name == "Merger":
                job.status, job.stage = "processing", "Merging video + audio (ffmpeg)"
            elif name == "ExtractAudio":
                job.status, job.stage = "processing", "Converting audio (ffmpeg)"
            elif name == "MoveFiles":
                job.status, job.stage = "processing", "Moving into your folder"

    # Video files get the quality in the name so 720p and 1080p of one video don't collide.
    suffix = f" [{opt['label']}]" if opt["kind"] == "video" else ""
    ydl_opts = {
        **BASE_YDL_OPTS,
        "format": opt["format"],
        # parts are written to the temp folder; the finished file is moved to "home".
        # In folder mode temp sits INSIDE the chosen folder, so that move is an instant rename.
        "paths": {"home": str(job.folder or job.dir), "temp": str(job.dir)},
        "outtmpl": "%(title).150B" + suffix.replace("%", "%%") + ".%(ext)s",
        # no "overwrites": that would also turn off resuming. A half-done download (app closed,
        # PC restarted) continues from its .part file; an identical finished file is kept.
        "progress_hooks": [progress_hook],
        "postprocessor_hooks": [pp_hook],
    }
    if opt["kind"] == "video":
        ydl_opts["merge_output_format"] = "mp4"
    if opt.get("postprocess") == "mp3":
        ydl_opts["postprocessors"] = [{"key": "FFmpegExtractAudio", "preferredcodec": "mp3", "preferredquality": "320"}]
    elif opt.get("postprocess") == "opus":
        ydl_opts["postprocessors"] = [{"key": "FFmpegExtractAudio", "preferredcodec": "opus"}]

    try:
        job.status, job.stage = "downloading", "Connecting to YouTube"
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(job.url, download=True)
        final = None
        candidates = [rd.get("filepath") for rd in (info or {}).get("requested_downloads") or []]
        candidates.append((info or {}).get("filepath"))
        for c in candidates:
            if c and Path(c).exists() and Path(c).parent.resolve() == (job.folder or job.dir).resolve():
                final = Path(c)
        if final is None:  # fallback: biggest finished file in the output folder
            home = job.folder or job.dir
            files = [p for p in home.iterdir() if p.is_file() and p.suffix.lower() == "." + opt["ext"]]
            final = max(files, key=lambda p: p.stat().st_mtime)
        job.filepath = final
        job.status, job.stage = "done", "Saved" if job.folder else "Ready to save"
        if job.folder:
            shutil.rmtree(job.dir, ignore_errors=True)
    except yt_dlp.utils.DownloadCancelled:
        job.status, job.stage = "cancelled", "Cancelled"
        shutil.rmtree(job.dir, ignore_errors=True)
    except Exception as exc:  # noqa: BLE001 - surface any yt-dlp/ffmpeg error to the UI
        job.status, job.stage = "error", "Failed"
        job.error = re.sub(r"\x1b\[[0-9;]*m", "", str(exc)).replace("ERROR: ", "")[:400]
        if job.folder:
            shutil.rmtree(job.dir, ignore_errors=True)
    finally:
        job.finished_at = time.time()


def cleanup_old_jobs() -> None:
    now = time.time()
    for jid, job in list(JOBS.items()):
        # folder jobs are history: they stay until removed in the app. Phone copies expire.
        if job.status == "cancelled" or (not job.folder and job.finished_at and now - job.finished_at > JOB_TTL_SECONDS):
            if not job.folder:
                shutil.rmtree(job.dir, ignore_errors=True)
            JOBS.pop(jid, None)


# ================================================================ native folder picker (laptop only)
_picker_lock = threading.Lock()


def pick_folder_dialog(initial: str | None) -> str | None:
    """Opens the Windows 'Select folder' dialog on the laptop, on top of the browser."""
    import tkinter as tk
    from tkinter import filedialog

    with _picker_lock:  # one dialog at a time
        root = tk.Tk()
        root.withdraw()
        root.attributes("-topmost", True)
        root.update()
        try:
            folder = filedialog.askdirectory(
                parent=root, title="YT Dawn - choose where to save",
                initialdir=initial if initial and Path(initial).is_dir() else str(Path.home() / "Downloads"),
                mustexist=True,
            )
        finally:
            root.destroy()
    return str(Path(folder)) if folder else None


# ================================================================ API
app = FastAPI(title="YTDawn Web")


@app.middleware("http")
async def guard(request: Request, call_next):
    """Laptop (127.0.0.1 / localhost) always allowed.
    Other devices: only from a private home-network address AND with the access key,
    given once as ?key=... (from the QR code) and then kept in a cookie."""
    client = request.client.host if request.client else None
    host = (request.headers.get("host") or "").rsplit(":", 1)[0].strip("[]").lower()
    if is_loopback(client):
        if host in ("127.0.0.1", "localhost", "::1"):
            return await call_next(request)
        return JSONResponse({"error": "Open http://127.0.0.1:%d" % PORT}, status_code=400)

    key = access_key()
    given = request.query_params.get("key") or request.headers.get("x-ytdawn-key") or request.cookies.get("ytdawn_key")
    if is_private(client) and given and secrets.compare_digest(given, key):
        response = await call_next(request)
        if request.query_params.get("key"):
            response.set_cookie("ytdawn_key", key, max_age=400 * 24 * 3600, httponly=True, samesite="lax")
        return response
    return HTMLResponse(
        "<meta name=viewport content='width=device-width'><body style='font-family:sans-serif;padding:24px;background:#FFF9F2'>"
        "<h2>YT &times; DAWN</h2><p>Open YT Dawn on your laptop, press the phone button and scan the QR code.</p></body>",
        status_code=403,
    )


class InfoRequest(BaseModel):
    url: str


class JobRequest(BaseModel):
    url: str
    option_id: str
    folder: str | None = None


@app.get("/api/health")
def health(request: Request) -> dict:
    return {
        "ok": True,
        "ffmpeg": bool(shutil.which("ffmpeg")),
        "yt_dlp": yt_dlp.version.__version__,
        "laptop": is_laptop(request),          # UI: folder picker on the laptop, plain download on a phone
        "last_folder": load_settings().get("last_folder") if is_laptop(request) else None,
        "features": ["queue-order", "history"],
    }


@app.post("/api/info")
def api_info(req: InfoRequest) -> dict:
    url = clean_url(req.url)
    try:
        info = extract(url)
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        msg = re.sub(r"\x1b\[[0-9;]*m", "", str(exc)).replace("ERROR: ", "")
        raise HTTPException(422, f"Couldn't read that link. {msg[:300]}") from exc
    return {
        "url": url,
        "id": info.get("id"),
        "title": info.get("title") or "video",
        "channel": info.get("channel") or info.get("uploader") or "",
        "duration": info.get("duration") or 0,
        "thumbnail": info.get("thumbnail"),
        "views": info.get("view_count") or 0,
        "options": [{k: v for k, v in o.items() if k not in ("format", "postprocess")} for o in build_options(info)],
    }


@app.post("/api/pick-folder")
def api_pick_folder(request: Request) -> dict:
    if not is_laptop(request):
        raise HTTPException(403, "The folder picker only works on the laptop.")
    folder = pick_folder_dialog(load_settings().get("last_folder"))
    if folder:
        save_setting("last_folder", folder)
    return {"folder": folder}


@app.post("/api/jobs")
def api_create_job(req: JobRequest, request: Request) -> dict:
    cleanup_old_jobs()
    url = clean_url(req.url)
    folder: Path | None = None
    if req.folder:
        if not is_laptop(request):
            raise HTTPException(403, "Only the laptop can save into a folder.")
        folder = Path(req.folder)
        if not folder.is_dir():
            raise HTTPException(400, "That folder doesn't exist any more. Pick it again.")
    info = extract(url)
    option = next((o for o in build_options(info) if o["id"] == req.option_id), None)
    if option is None:
        raise HTTPException(400, "That quality is no longer available. Fetch the link again.")
    if (option["kind"] == "video" or option.get("postprocess")) and not shutil.which("ffmpeg"):
        raise HTTPException(500, "ffmpeg was not found on PATH. Install it to merge video and audio.")
    job = Job(url, option, info, folder)
    submit(job)
    return job.public()


@app.get("/api/jobs")
def api_jobs(request: Request) -> list[dict]:
    """The download list (newest first). A phone only sees its own phone downloads."""
    cleanup_old_jobs()
    laptop = is_laptop(request)
    jobs = [j for j in JOBS.values() if j.status != "cancelled" and (laptop or not j.folder)]
    return [j.public() for j in sorted(jobs, key=lambda j: j.created_at, reverse=True)]


class OrderRequest(BaseModel):
    ids: list[str]


@app.post("/api/queue/order")
def api_queue_order(req: OrderRequest) -> dict:
    """Drag & drop: the waiting downloads, in the new order (first = next to start)."""
    with _jobs_lock:
        waiting = waiting_jobs()
        slots = sorted(j.order for j in waiting)          # reuse the same order numbers
        by_id = {j.id: j for j in waiting}
        ordered = [by_id[i] for i in req.ids if i in by_id]
        ordered += [j for j in waiting if j not in ordered]  # anything the page didn't know about
        for job, slot in zip(ordered, slots):
            job.order = slot
    save_jobs()
    return {"ok": True}


def get_job(job_id: str) -> Job:
    job = JOBS.get(job_id)
    if not job:
        raise HTTPException(404, "Download not found (it may have expired).")
    return job


@app.get("/api/jobs/{job_id}")
def api_job(job_id: str) -> dict:
    return get_job(job_id).public()


@app.get("/api/jobs/{job_id}/file")
def api_job_file(job_id: str) -> FileResponse:
    job = get_job(job_id)
    if job.status != "done" or not job.filepath or not job.filepath.exists():
        raise HTTPException(409, "The file isn't ready yet.")
    return FileResponse(job.filepath, filename=job.filepath.name, media_type="application/octet-stream")


@app.post("/api/jobs/{job_id}/reveal")
def api_reveal(job_id: str, request: Request) -> dict:
    """Opens Explorer with the finished file selected (laptop only)."""
    if not is_laptop(request):
        raise HTTPException(403, "Only available on the laptop.")
    job = get_job(job_id)
    if not job.filepath or not job.filepath.exists():
        raise HTTPException(404, "The file was moved or deleted.")
    if os.name == "nt":
        subprocess.Popen(["explorer", "/select,", str(job.filepath)])
    return {"ok": True}


@app.delete("/api/jobs/{job_id}")
def api_delete_job(job_id: str) -> dict:
    job = get_job(job_id)
    if job.status in ACTIVE:
        job.cancel.set()
        if job.status == "queued":     # not started yet: drop it from the list right away
            job.status, job.stage, job.finished_at = "cancelled", "Cancelled", time.time()
            if job.dir.exists():       # a resumed job may already have parts
                shutil.rmtree(job.dir, ignore_errors=True)               # run_job removes the temp folder when it stops
    else:
        if not job.folder:             # phone/temp copy only - never delete the user's saved file
            shutil.rmtree(job.dir, ignore_errors=True)
        JOBS.pop(job_id, None)
    save_jobs()
    return {"ok": True}


@app.get("/api/phone")
def api_phone(request: Request) -> dict:
    """Link + QR code (SVG) for opening YT Dawn on a phone on the same Wi-Fi."""
    if not is_laptop(request):
        raise HTTPException(403, "Only available on the laptop.")
    ip = lan_ip()
    if not ip:
        return {"url": None, "qr": None, "error": "This laptop isn't connected to a Wi-Fi / network right now."}
    url = f"http://{ip}:{PORT}/?key={access_key()}"
    qr = segno.make(url, error="m").svg_inline(scale=5, border=2, dark="#161616", light="#FFFDF8")
    return {"url": url, "qr": qr}


@app.post("/api/phone/reset")
def api_phone_reset(request: Request) -> dict:
    """New access key: phones that scanned the old QR code lose access."""
    if not is_laptop(request):
        raise HTTPException(403, "Only available on the laptop.")
    save_setting("access_key", secrets.token_urlsafe(9))
    return api_phone(request)


@app.post("/api/shutdown")
def api_shutdown(request: Request) -> dict:
    """Stops the server (used by `run.py --stop` and the tray's Quit)."""
    if not is_laptop(request):
        raise HTTPException(403, "Only available on the laptop.")
    for job in JOBS.values():
        job.cancel.set()
    threading.Timer(0.5, lambda: os._exit(0)).start()
    return {"ok": True}


@app.exception_handler(HTTPException)
async def http_error(_, exc: HTTPException) -> JSONResponse:
    return JSONResponse({"error": exc.detail}, status_code=exc.status_code)


class UIFiles(StaticFiles):
    """Serves the built React app. index.html is never cached, so a rebuilt UI shows up at once
    (the hashed JS/CSS files it points to can be cached forever)."""

    async def get_response(self, path, scope):  # type: ignore[override]
        response = await super().get_response(path, scope)
        if response.headers.get("content-type", "").startswith("text/html"):
            response.headers["Cache-Control"] = "no-cache"
        return response


if DIST_DIR.exists():
    app.mount("/", UIFiles(directory=DIST_DIR, html=True), name="ui")


# ================================================================ entry point
def serve(port: int = 8765, open_browser: bool = True) -> None:
    global PORT
    PORT = port
    if sys.stdout is None or sys.stderr is None:  # started with pythonw / the .exe (no console)
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        log = open(DATA_DIR / "ytdawn.log", "a", encoding="utf-8", buffering=1)
        sys.stdout = sys.stdout or log
        sys.stderr = sys.stderr or log

    JOBS_DIR.mkdir(parents=True, exist_ok=True)
    load_jobs()
    for d in JOBS_DIR.iterdir():                  # phone temp folders nobody owns any more
        if d.is_dir() and d.name not in JOBS:
            shutil.rmtree(d, ignore_errors=True)
    threading.Thread(target=worker, daemon=True, name="ytdawn-queue").start()
    access_key()
    if not DIST_DIR.exists():
        print("!! frontend/dist is missing. Run:  cd frontend && npm install && npm run build")
    if not shutil.which("ffmpeg"):
        print("!! ffmpeg not found on PATH - video+audio merging will fail.")

    url = f"http://127.0.0.1:{port}"
    print(f"YTDawn Web running at {url}  (Ctrl+C to stop)")
    if lan_ip():
        print(f"Phones on the same Wi-Fi: use the phone button in the app (http://{lan_ip()}:{port})")
    if open_browser:
        threading.Timer(1.2, lambda: webbrowser.open(url)).start()
    # 0.0.0.0 so phones on the home Wi-Fi can connect; the guard middleware blocks everyone
    # without the access key, and anything that isn't a private (home-network) address.
    uvicorn.run(app, host="0.0.0.0", port=port, log_level="warning", log_config=None)


def main() -> None:
    parser = argparse.ArgumentParser(description="YTDawn Web")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()
    serve(args.port, not args.no_browser)


if __name__ == "__main__":
    main()
