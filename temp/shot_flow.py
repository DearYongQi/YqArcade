#!/usr/bin/env python3
# 通用流程截图：打开页面 -> 执行一段 JS -> 等待 -> 截图 -> 统计
import json, sys, time, base64, urllib.request
from websocket import create_connection

PORT = 9343

def cdp_targets():
    for _ in range(30):
        try:
            data = json.load(urllib.request.urlopen(f"http://127.0.0.1:{PORT}/json"))
            pages = [t for t in data if t.get("type") == "page"]
            if pages:
                return pages
        except Exception:
            pass
        time.sleep(0.3)
    raise RuntimeError("no cdp target")

def main():
    url = sys.argv[1]
    out = sys.argv[2]
    js = sys.argv[3] if len(sys.argv) > 3 else ""
    wait = float(sys.argv[4]) if len(sys.argv) > 4 else 2.0
    t = cdp_targets()[0]
    ws = create_connection(t["webSocketDebuggerUrl"], timeout=30)
    mid = [0]
    def send(m, p=None):
        mid[0] += 1
        ws.send(json.dumps({"id": mid[0], "method": m, "params": p or {}}))
        while True:
            msg = json.loads(ws.recv())
            if msg.get("id") == mid[0]:
                return msg
    send("Page.enable"); send("Runtime.enable")
    send("Network.enable", {})
    send("Network.setCacheDisabled", {"cacheDisabled": True})
    send("Page.navigate", {"url": url})
    time.sleep(3.5)
    if js:
        r = send("Runtime.evaluate", {"expression": js, "awaitPromise": True, "returnByValue": True})
        print("js:", json.dumps(r.get("result", {}).get("result", {}).get("value"), ensure_ascii=False)[:800])
        time.sleep(wait)
    shot = send("Page.captureScreenshot", {"format": "png"})
    open(out, "wb").write(base64.b64decode(shot["result"]["data"]))
    info = send("Runtime.evaluate", {"expression": "(()=>{const c=document.querySelector('canvas');const g=document.querySelector('.emu-game-grid');return JSON.stringify({cards:document.querySelectorAll('.emu-game-card').length,grid:g?g.className:null,canvas:c?c.width+'x'+c.height:null,title:(document.querySelector('.emu-title')||{}).textContent,body:document.body.scrollHeight})})()", "returnByValue": True})
    print("info:", info["result"]["result"].get("value"))
    print("shot:", out)

main()
