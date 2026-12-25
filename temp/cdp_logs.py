#!/usr/bin/env python3
"""CDP：重载页面并收集 console / 异常日志，定位模拟器黑屏"""
import json, sys, time, urllib.request

import websocket

PORT = 9333


def main():
    url = sys.argv[1]
    seconds = float(sys.argv[2]) if len(sys.argv) > 2 else 25
    with urllib.request.urlopen(f"http://127.0.0.1:{PORT}/json", timeout=5) as r:
        ts = [t for t in json.load(r) if t.get("type") == "page"]
    ws = websocket.create_connection(ts[0]["webSocketDebuggerUrl"], timeout=60)
    ws.settimeout(1.0)
    for i, m in enumerate(["Runtime.enable", "Log.enable", "Page.enable"], start=1):
        ws.send(json.dumps({"id": i, "method": m}))
    ws.send(json.dumps({"id": 9, "method": "Page.navigate", "params": {"url": url}}))

    logs = []
    end = time.time() + seconds
    while time.time() < end:
        try:
            msg = json.loads(ws.recv())
        except Exception:
            continue
        m = msg.get("method")
        if m == "Runtime.consoleAPICalled":
            p = msg["params"]
            txt = " ".join(str(a.get("value", a.get("description", ""))) for a in p.get("args", []))
            logs.append(f"[{p.get('type')}] {txt[:300]}")
        elif m == "Runtime.exceptionThrown":
            d = msg["params"]["exceptionDetails"]
            logs.append(f"[EXC] {d.get('text')} {str(d.get('exception', {}).get('description', ''))[:300]}")
        elif m == "Log.entryAdded":
            e = msg["params"]["entry"]
            logs.append(f"[log:{e.get('level')}] {e.get('text')[:300]}")
    for line in logs:
        print(line)
    print(f"--- total {len(logs)} lines")
    ws.close()


if __name__ == "__main__":
    main()
