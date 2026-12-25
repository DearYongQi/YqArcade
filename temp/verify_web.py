import base64, json, time, urllib.request, websocket, sys

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:9003/index.html#fc/007加强版"
SHOT = sys.argv[2] if len(sys.argv) > 2 else "/Users/liangyongqi/Desktop/YqArcade/temp/web-fc.png"

try:
    with urllib.request.urlopen("http://127.0.0.1:9341/json", timeout=5) as r:
        tabs = [t for t in json.load(r) if t.get('type') == 'page']
    ws = websocket.create_connection(tabs[0]['webSocketDebuggerUrl'], timeout=60)
except Exception as e:
    print("CDP connect fail:", e); sys.exit(1)

ws.settimeout(12)
_id = [0]
logs = []

def call(method, params=None, wait=35):
    _id[0] += 1
    my = _id[0]
    ws.send(json.dumps({"id": my, "method": method, "params": params or {}}))
    t = time.time() + wait
    while time.time() < t:
        try:
            msg = json.loads(ws.recv())
        except Exception:
            break
        if msg.get('method') in ('Runtime.consoleAPICalled', 'Log.entryAdded', 'Runtime.exceptionThrown'):
            logs.append(json.dumps(msg)[:300])
        if msg.get('id') == my:
            return msg
    return {}

def q(expr):
    return call("Runtime.evaluate", {"expression": expr, "returnByValue": True}).get('result', {}).get('result', {}).get('value')

call("Runtime.enable")
call("Log.enable")
call("Page.enable")
call("Page.navigate", {"url": URL})
time.sleep(9)

print("url:", q("location.href"))
print("err:", q("(document.getElementById('dev-err')||{}).textContent || 'none'"))
print("canvas:", q("(()=>{const c=document.querySelector('.yq-core-canvas');if(!c)return 'none';const b=c.getBoundingClientRect();return c.width+'x'+c.height+'@'+Math.round(b.width)+'x'+Math.round(b.height)})()"))
print("pixels:", q("(()=>{const c=document.querySelector('.yq-core-canvas');if(!c)return 'none';const g=c.getContext('2d');const d=g.getImageData(0,0,c.width,c.height).data;let nb=0,s=new Set();for(let i=0;i<d.length;i+=4){if(d[i]||d[i+1]||d[i+2])nb++;s.add(d[i]<<16|d[i+1]<<8|d[i+2]);}return JSON.stringify({nonBlack:nb,uniq:s.size})})()"))

res = call("Page.captureScreenshot", {"format": "png"})
if 'result' in res:
    open(SHOT, "wb").write(base64.b64decode(res['result']['data']))
    print("shot:", SHOT)
print("--- logs ---")
for l in logs[-8:]:
    print(l)
