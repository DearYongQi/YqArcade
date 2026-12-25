#!/usr/bin/env python3
"""在 CDP 页面上执行任意 JS 表达式（开发期调试用）"""
import json, sys, urllib.request

import websocket


def main():
    expr = sys.argv[1]
    port = 9333
    with urllib.request.urlopen(f"http://127.0.0.1:{port}/json", timeout=5) as r:
        ts = [t for t in json.load(r) if t.get("type") == "page"]
    if not ts:
        print("no page")
        return 1
    ws = websocket.create_connection(ts[0]["webSocketDebuggerUrl"], timeout=30)
    ws.send(json.dumps({"id": 1, "method": "Runtime.evaluate", "params": {
        "expression": expr, "returnByValue": True, "awaitPromise": True}}))
    while True:
        msg = json.loads(ws.recv())
        if msg.get("id") == 1:
            res = msg.get("result", {})
            if "exceptionDetails" in res:
                print("EXC:", json.dumps(res["exceptionDetails"], ensure_ascii=False)[:800])
            print(json.dumps(res.get("result", {}), ensure_ascii=False)[:3000])
            break
    ws.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
