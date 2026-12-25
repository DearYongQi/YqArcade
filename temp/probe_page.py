#!/usr/bin/env python3
"""打开 WebPreview 的指定 hash 页面，检查核心实例与 canvas 像素，并截图。"""
import base64
import json
import sys
import time
import urllib.parse
import urllib.request

import websocket

PORT = 9343
BASE = "http://127.0.0.1:9005/index.html"


def page(port=PORT):
    with urllib.request.urlopen("http://127.0.0.1:%d/json" % port, timeout=6) as r:
        items = [x for x in json.load(r) if x.get("type") == "page"]
    items.sort(key=lambda x: 0 if "127.0.0.1:9005" in x.get("url", "") else 1)
    return items[0]


class CDP:
    def __init__(self):
        self.ws = websocket.create_connection(page()["webSocketDebuggerUrl"], timeout=40)
        self.ws.settimeout(12)
        self.i = 0
        self.logs = []

    def call(self, method, params=None, wait=30):
        self.i += 1
        self.ws.send(json.dumps({"id": self.i, "method": method, "params": params or {}}))
        end = time.time() + wait
        while time.time() < end:
            msg = json.loads(self.ws.recv())
            m = msg.get("method")
            if m == "Runtime.consoleAPICalled":
                txt = " ".join(
                    str(a.get("value") or a.get("description", "")[:160])
                    for a in msg["params"].get("args", [])
                )
                self.logs.append("[%s] %s" % (msg["params"]["type"], txt[:260]))
            elif m == "Runtime.exceptionThrown":
                d = msg["params"].get("exceptionDetails", {})
                self.logs.append("[exc] " + str(d.get("exception", {}).get("description"))[:260])
            if msg.get("id") == self.i:
                return msg
        return {}

    def q(self, expr, wait=25):
        r = self.call("Runtime.evaluate",
                      {"expression": expr, "returnByValue": True, "awaitPromise": True}, wait)
        rr = r.get("result", {}).get("result", {})
        return rr.get("value", rr.get("description"))

    def shot(self, path):
        r = self.call("Page.captureScreenshot", {"format": "png"})
        if "result" in r:
            with open(path, "wb") as f:
                f.write(base64.b64decode(r["result"]["data"]))
            return True
        return False


PIX = """(()=>{const c=document.querySelector('canvas');if(!c)return 'nocanvas';
const w=c.width,h=c.height;let d;try{d=c.getContext('2d').getImageData(0,0,w,h).data}catch(e){return 'ctx:'+e.message}
let nb=0,s=new Set();for(let i=0;i<d.length;i+=4){if(d[i]||d[i+1]||d[i+2])nb++;s.add(d[i]<<16|d[i+1]<<8|d[i+2]);}
return JSON.stringify({size:w+'x'+h,nonBlack:nb,uniq:s.size})})()"""


def run(hash_path, wait=10, shot_path=None):
    c = CDP()
    c.call("Runtime.enable")
    c.call("Network.enable")
    c.call("Network.setCacheDisabled", {"cacheDisabled": True})
    url = BASE + "?v=%d#%s" % (int(time.time()), hash_path)
    c.call("Page.navigate", {"url": url})
    time.sleep(wait)
    print("core:", c.q("window.__yqApp && window.__yqApp.state && (window.__yqApp.state.core ? window.__yqApp.state.core.core : 'nocore')"))
    print("pixels:", c.q(PIX))
    print("toast:", c.q("(document.querySelector('.emu-toast')||{}).textContent||'none'"))
    if shot_path and c.shot(shot_path):
        print("shot:", shot_path)
    print("--- logs ---")
    for line in c.logs[-8:]:
        print(line)
    return c


if __name__ == "__main__":
    hp = sys.argv[1] if len(sys.argv) > 1 else "fc/007加强版"
    plan = urllib.parse.quote(hp, safe="/")
    run(plan, int(sys.argv[2]) if len(sys.argv) > 2 else 10, sys.argv[3] if len(sys.argv) > 3 else None)
