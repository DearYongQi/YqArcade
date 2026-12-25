#!/usr/bin/env python3
"""CDP：模拟真实点击（解锁音频）后截图，用于验证模拟器是否开始渲染"""
import base64, json, sys, time, urllib.request

import websocket

PORT = 9333


def send(ws, mid, method, params=None):
    ws.send(json.dumps({"id": mid, "method": method, "params": params or {}}))
    while True:
        msg = json.loads(ws.recv())
        if msg.get("id") == mid:
            return msg


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else "/tmp/click.png"
    x = int(sys.argv[2]) if len(sys.argv) > 2 else 215
    y = int(sys.argv[3]) if len(sys.argv) > 3 else 400
    with urllib.request.urlopen(f"http://127.0.0.1:{PORT}/json", timeout=5) as r:
        ts = [t for t in json.load(r) if t.get("type") == "page"]
    ws = websocket.create_connection(ts[0]["webSocketDebuggerUrl"], timeout=60)
    send(ws, 1, "Page.enable")
    for ev in ("mousePressed", "mouseReleased"):
        send(ws, 2, "Input.dispatchMouseEvent", {
            "type": ev, "x": x, "y": y, "button": "left", "clickCount": 1})
        time.sleep(0.15)
    # 顺带把音量/播放状态刷一下
    send(ws, 3, "Runtime.evaluate", {"expression": """
      (() => {
        try {
          const e = window.EJS_emulator;
          if (e) { e.play && e.play(); }
          if (window.EJS_emulator && window.EJS_emulator.audioContext) {
            window.EJS_emulator.audioContext.resume();
          }
          return 'ok';
        } catch (err) { return 'err ' + err; }
      })()""", "returnByValue": True, "userGesture": True})
    time.sleep(4)
    res = send(ws, 4, "Page.captureScreenshot", {"format": "png"})
    data = res.get("result", {}).get("data")
    if data:
        with open(out, "wb") as f:
            f.write(base64.b64decode(data))
        print("saved", out)
    else:
        print("fail", res)
    # 画布像素
    r = send(ws, 5, "Runtime.evaluate", {"expression": """
      (() => {
        const out = [];
        for (const c of document.querySelectorAll('canvas')) {
          const t = document.createElement('canvas'); t.width = 64; t.height = 64;
          const x = t.getContext('2d'); x.drawImage(c, 0, 0, 64, 64);
          const d = x.getImageData(0, 0, 64, 64).data;
          let nb = 0; const set = new Set();
          for (let i = 0; i < d.length; i += 4) { if (d[i]+d[i+1]+d[i+2] > 24) nb++; set.add(d[i]+','+d[i+1]+','+d[i+2]); }
          out.push({w: c.width, h: c.height, nonBlack: nb, uniq: set.size});
        }
        return JSON.stringify({canvas: out, paused: window.EJS_emulator && window.EJS_emulator.paused});
      })()""", "returnByValue": True})
    print(json.dumps(r.get("result", {}).get("result", {}), ensure_ascii=False)[:600])
    ws.close()


if __name__ == "__main__":
    main()
