"""
YTDawn Web launcher.

  python run.py               start in this console (logs visible, Ctrl+C to stop)
  pythonw run.py --background start hidden (used by the Desktop / Start menu shortcut)
  python run.py --stop        stop a running YTDawn server

If YTDawn is already running, it just opens the browser tab - so clicking the shortcut
again is instant. On start it also:
 - first run: creates web/.venv and installs requirements.txt
 - requirements.txt changed: reinstalls
 - once a day: upgrades yt-dlp (YouTube changes often; an old yt-dlp is the #1 cause of failures)
"""
import hashlib
import json
import os
import subprocess
import sys
import time
import urllib.request
import webbrowser
from pathlib import Path

WEB = Path(__file__).parent.resolve()
VENV = WEB / ".venv"
SCRIPTS = VENV / ("Scripts" if os.name == "nt" else "bin")
PY = SCRIPTS / ("python.exe" if os.name == "nt" else "python")
PYW = SCRIPTS / "pythonw.exe" if os.name == "nt" else PY
REQ = WEB / "requirements.txt"
STAMP = VENV / ".requirements.sha256"
UPDATED = VENV / ".yt-dlp-updated"
LOG = WEB / "ytdawn.log"
NO_WINDOW = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0


def port_from_args() -> int:
    args = sys.argv[1:]
    if "--port" in args and args.index("--port") + 1 < len(args):
        return int(args[args.index("--port") + 1])
    return 8765


def running(port: int) -> bool:
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/health", timeout=1.5) as r:
            return json.load(r).get("ok") is True
    except Exception:
        return False


def pip(*args: str) -> None:
    subprocess.check_call([str(PY), "-m", "pip", "install", "--disable-pip-version-check", "-q", *args],
                          creationflags=NO_WINDOW)


def prepare() -> None:
    if not PY.exists():
        print("First run: creating web/.venv ...")
        subprocess.check_call([sys.executable, "-m", "venv", str(VENV)], creationflags=NO_WINDOW)

    digest = hashlib.sha256(REQ.read_bytes()).hexdigest()
    if not STAMP.exists() or STAMP.read_text().strip() != digest:
        print("Installing Python packages (one time) ...")
        pip("-r", str(REQ))
        STAMP.write_text(digest)
        UPDATED.touch()

    if not UPDATED.exists() or time.time() - UPDATED.stat().st_mtime > 24 * 3600:
        print("Checking for a newer yt-dlp ...")
        try:
            pip("--timeout", "10", "-U", "yt-dlp[default]")
        except subprocess.CalledProcessError:
            print("(yt-dlp update skipped - offline?)")
        UPDATED.touch()  # don't retry on every launch when offline


def stop(port: int) -> None:
    try:
        req = urllib.request.Request(f"http://127.0.0.1:{port}/api/shutdown", method="POST")
        urllib.request.urlopen(req, timeout=3)
        print("YTDawn stopped.")
    except Exception:
        print("YTDawn was not running.")


def main() -> None:
    port = port_from_args()
    url = f"http://127.0.0.1:{port}"
    background = "--background" in sys.argv
    passthrough = [a for a in sys.argv[1:] if a not in ("--background", "--stop")]

    if "--stop" in sys.argv:
        stop(port)
        return

    if running(port):  # already up: just show it
        if "--no-browser" not in sys.argv:
            webbrowser.open(url)
        return

    prepare()

    if not background:
        sys.exit(subprocess.call([str(PY), str(WEB / "server.py"), *passthrough]))

    # hidden server, logs to web/ytdawn.log; this launcher exits once the server answers
    with open(LOG, "a", encoding="utf-8") as log:
        log.write(f"\n==== start {time.strftime('%Y-%m-%d %H:%M:%S')} ====\n")
        log.flush()
        subprocess.Popen(
            [str(PYW), str(WEB / "server.py"), "--no-browser", *[a for a in passthrough if a != "--no-browser"]],
            stdout=log, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, cwd=str(WEB),
            creationflags=NO_WINDOW | (subprocess.DETACHED_PROCESS if os.name == "nt" else 0),
            close_fds=True,
        )
    for _ in range(60):  # up to ~30 s on a slow first start
        if running(port):
            if "--no-browser" not in sys.argv:
                webbrowser.open(url)
            return
        time.sleep(0.5)


if __name__ == "__main__":
    main()
