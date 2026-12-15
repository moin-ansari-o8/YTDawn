import sys, time, json
sys.path.insert(0, str(__import__("pathlib").Path(__file__).resolve().parents[1]))
import server
from fastapi.testclient import TestClient
server.JOBS_DIR.mkdir(parents=True, exist_ok=True)
c = TestClient(server.app, base_url="http://127.0.0.1")
URL = "https://www.youtube.com/watch?v=Wb8Tq_HD4E8&pp=ygUZYXZlbmdlcnMgZG9vbXNkYXkgdHJhaWxlcg%3D%3D"
print("health", c.get("/api/health").json())
print("badhost", c.get("/api/health", headers={"host": "evil.com"}).status_code)
print("badurl", c.post("/api/info", json={"url": "hello"}).json())
t = time.time(); r = c.post("/api/info", json={"url": URL}); info = r.json()
print("info", r.status_code, round(time.time()-t,1), "s", info.get("title"), info.get("duration"))
for o in info["options"]:
    print("  ", o["id"], o["label"], o["tag"], o["ext"], round(o["size"]/2**20,1), "MB |", o["detail"], "BEST" if o.get("best") else "")
want = sys.argv[1].split(",") if len(sys.argv) > 1 else []
for oid in want:
    j = c.post("/api/jobs", json={"url": URL, "option_id": oid}).json()
    stages = set()
    while True:
        s = c.get(f"/api/jobs/{j['id']}").json(); stages.add(s["stage"])
        if s["status"] in ("done", "error", "cancelled"): break
        time.sleep(0.5)
    print("JOB", oid, s["status"], s["filename"], round(s["filesize"]/2**20,2), "MB", s["error"], sorted(stages))
    if s["status"] == "done":
        f = c.get(f"/api/jobs/{j['id']}/file"); print("   file GET", f.status_code, len(f.content), f.headers.get("content-disposition"))
# cancel test
if "cancel" in sys.argv:
    j = c.post("/api/jobs", json={"url": URL, "option_id": info["options"][0]["id"]}).json()
    time.sleep(4); c.delete(f"/api/jobs/{j['id']}"); time.sleep(2)
    print("CANCEL", c.get(f"/api/jobs/{j['id']}").json()["status"])
