"""
YTDawn Web launcher.
 - first run: creates web/.venv and installs requirements.txt
 - requirements.txt changed: reinstalls
 - once a day: upgrades yt-dlp (YouTube changes often; an old yt-dlp is the #1 cause of failures)
 - then starts server.py with the venv's Python, passing any arguments through (e.g. --port 9000)
"""
import hashlib
import os
import subprocess
import sys
import time
from pathlib import Path

WEB = Path(__file__).parent.resolve()
VENV = WEB / ".venv"
PY = VENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
REQ = WEB / "requirements.txt"
STAMP = VENV / ".requirements.sha256"
UPDATED = VENV / ".yt-dlp-updated"


def pip(*args: str) -> None:
    subprocess.check_call([str(PY), "-m", "pip", "install", "--disable-pip-version-check", "-q", *args])


def main() -> None:
    if not PY.exists():
        print("First run: creating web/.venv ...")
        subprocess.check_call([sys.executable, "-m", "venv", str(VENV)])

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
            UPDATED.touch()
        except subprocess.CalledProcessError:
            print("(yt-dlp update skipped - offline?)")

    sys.exit(subprocess.call([str(PY), str(WEB / "server.py"), *sys.argv[1:]]))


if __name__ == "__main__":
    main()
