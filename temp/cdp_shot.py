#!/usr/bin/env python3
"""用 CDP 对已打开的 Chrome 页面截图并评估画布内容（开发期验证用）"""
import base64, json, sys, time, urllib.request

import websocket


def targets(port=9333):
    with urllib.request.urlopen(f"http://127.0.0.1:{port}/json", timeout=5) as r:
        return [t for t in json.load(r) if t.get("type") == "page"]


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else "/tmp/cdp.png"
    wait = float(sys.argv[2]) if len(sys.argv) > 2 else 0
    time.sleep(wait)
    ts = targets()
    if not ts:
        print("no page target")
        return 1
    t = ts[0]
    ws = websocket.create_connection(t["webSocketDebuggerUrl"], timeout=30)
    mid = 0

    def send(method, params=None):
        nonlocal mid
        mid += 1
        ws.send(json.dumps({"id": mid, "method": method, "params": params or {}}))
        while True:
            msg = json.loads(ws.recv())
            if msg.get("id") == mid:
                return msg

    send("Page.enable")
    res = send("Page.captureScreenshot", {"format": "png", "captureBeyondViewport": False})
    data = res.get("result", {}).get("data")
    if not data:
        print("capture failed", res.get("error"))
        return 1
    with open(out, "wb") as f:
        f.write(base64.b64decode(data))

    # 读取画布像素统计，判断是否真的在渲染
    expr = r"""
    (() => {
      const cvs = [...document.querySelectorAll('canvas')];
      const out = [];
      for (const c of cvs) {
        let info = {w: c.width, h: c.height, ctx: null, nonBlack: -1, uniq: -1};
        try {
          const tmp = document.createElement('canvas');
          tmp.width = 64; tmp.height = 64;
          const ctx = tmp.getContext('2d');
          ctx.drawImage(c, 0, 0, 64, 64);
          const d = ctx.getImageData(0, 0, 64, 64).data;
          const set = new Set(); let nb = 0;
          for (let i = 0; i < d.length; i += 4) {
            if (d[i] + d[i+1] + d[i+2] > 24) nb++;
            set.add(d[i] + ',' + d[i+1] + ',' + d[i+2]);
          }
          info.nonBlack = nb; info.uniq = set.size;
        } catch (e) { info.err = String(e); }
        out.push(info);
      }
      const e = window.EJS_emulator;
      const gm = e && e.gameManager;
      return JSON.stringify({
        url: location.href,
        started: e ? !!e.started : null,
        paused: e ? !!e.paused : null,
        volume: e ? e.volume : null,
        core: gm ? (gm.Module ? 'module-ok' : 'no-module') : 'no-gm',
        canvas: out,
        errs: (window.__yqErrs || []).slice(-3)
      });
    })()
    """
    r = send("Runtime.evaluate", {"expression": expr, "returnByValue": True})
    print(json.dumps(r.get("result", {}).get("result", {}), ensure_ascii=False)[:1200])
    ws.close()
    print("saved", out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
