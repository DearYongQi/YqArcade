// 本地核心引擎：不依赖 EmulatorJS / RetroArch，直接驱动纯 JS 模拟核心在本地渲染
// 已接入：FC(jsnes) / GBA·GB·GBC(mGBA wasm，内置 HLE BIOS)
// 强制 WebGL 保留帧缓冲，否则 mGBA 等 WebGL 核心截图（存档缩略图）抓到黑帧（同 mac 做法）
(function patchCanvasContext() {
  if (window.__yqCtxPatched) return;
  window.__yqCtxPatched = true;
  const raw = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, attrs) {
    if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') {
      attrs = Object.assign({}, attrs || {}, { preserveDrawingBuffer: true });
    }
    return raw.call(this, type, attrs);
  };
})();

const _scripts = {};
function loadScript(src) {
  if (_scripts[src]) return _scripts[src];
  _scripts[src] = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => res(true);
    s.onerror = () => rej(new Error('核心脚本加载失败: ' + src));
    document.head.appendChild(s);
  });
  return _scripts[src];
}

export function supportsLocal(core) {
  // 统一走 EmulatorJS 本地核心（自带虚拟手柄 UI），纯 JS 自绘核心不再接管
  return false;
}

const KEYMAP = {
  nes: {
    ArrowUp: 'UP', ArrowDown: 'DOWN', ArrowLeft: 'LEFT', ArrowRight: 'RIGHT',
    KeyZ: 'A', KeyX: 'B', Enter: 'START', ShiftRight: 'SELECT', ShiftLeft: 'SELECT',
  },
};

function makeCanvas(container, w, h, cls) {
  container.innerHTML = '';
  const wrap = document.createElement('div');
  wrap.className = 'yq-core-wrap';
  const cv = document.createElement('canvas');
  cv.className = 'yq-core-canvas' + (cls ? ' ' + cls : '');
  cv.width = w;
  cv.height = h;
  wrap.appendChild(cv);
  container.appendChild(wrap);
  return cv;
}

// ---------- FC / NES : jsnes ----------
async function startNes(container, romBuffer) {
  await loadScript('js/vendor/jsnes.min.js');
  const cv = makeCanvas(container, 256, 240);
  const ctx = cv.getContext('2d', { alpha: false });
  const img = ctx.createImageData(256, 240);

  const nes = new window.jsnes.NES({
    onFrame(fb) {
      const d = img.data;
      for (let i = 0, j = 0; i < 256 * 240; i++, j += 4) {
        const p = fb[i];
        d[j] = (p >> 16) & 0xff;
        d[j + 1] = (p >> 8) & 0xff;
        d[j + 2] = p & 0xff;
        d[j + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    },
    onAudioSample() {},
  });

  const bytes = new Uint8Array(romBuffer);
  let rom = '';
  for (let i = 0; i < bytes.length; i++) rom += String.fromCharCode(bytes[i]);
  nes.loadROM(rom);
  // jsnes 1.2.1 的 NES 缺 stop 方法，遇到非法指令会抛异常；补一个空实现避免崩循环
  if (typeof nes.stop !== 'function') {
    nes.stop = function () {
      if (this.crashMessage) console.warn('核心已停止：' + this.crashMessage);
    };
  }

  const BTN = window.jsnes.Controller;
  const down = (code) => {
    const b = KEYMAP.nes[code];
    if (!b) return false;
    nes.buttonDown(1, BTN['BUTTON_' + b]);
    return true;
  };
  const up = (code) => {
    const b = KEYMAP.nes[code];
    if (!b) return false;
    nes.buttonUp(1, BTN['BUTTON_' + b]);
    return true;
  };

  let raf = 0, last = 0, running = true;
  const step = (t) => {
    if (!running) return;
    if (t - last >= 1000 / 60 - 1) {
      try { nes.frame(); } catch (e) { console.error('FC 帧执行失败', e); }
      last = t;
    }
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);

  const api = {
    core: 'nes',
    canvas: cv,
    down, up,
    pause() { running = false; cancelAnimationFrame(raf); },
    resume() { if (running) return; running = true; last = 0; raf = requestAnimationFrame(step); },
    saveState() { return { type: 'jsnes', data: nes.toJSON() }; },
    loadState(s) {
      if (!s || s.type !== 'jsnes') throw new Error('存档格式不匹配');
      nes.fromJSON(s.data);
    },
    screenshot() { try { return cv.toDataURL('image/png'); } catch (_) { return null; } },
    destroy() { running = false; cancelAnimationFrame(raf); container.innerHTML = ''; },
  };
  window.__yqCore = api;
  window.__yqNes = nes;
  window.__yqFrames = 0;
  const origOnFrame = nes.opts?.onFrame;
  return api;
}

// ---------- GBA : mGBA (wasm, 内置 HLE BIOS，无需外部 bios.bin) ----------
let mgbaFactory = null;
let mgbaInstance = null;

async function getMgba(canvas) {
  if (!mgbaFactory) {
    const mod = await import('./vendor/mgba/mgba.wrapper.js');
    mgbaFactory = mod.default;
  }
  const Module = await mgbaFactory({ canvas });
  await Module.FSInit();
  return Module;
}

const MGBA_BUTTONS = {
  ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right',
  KeyZ: 'A', KeyX: 'B', KeyA: 'L', KeyS: 'R', Enter: 'Start', ShiftRight: 'Select',
};

async function startMgba(container, romBuffer, opts = {}) {
  const cv = makeCanvas(container, 240, 160, 'yq-mgba-canvas');
  const wrap = cv.parentNode;
  const Module = await getMgba(cv);
  const paths = Module.filePaths ? Module.filePaths() : null;
  const gamePath = (paths && paths.gamePath) || '/data/games';
  const safeName = (opts.title || 'game').replace(/[^0-9A-Za-z._-]/g, '_').slice(0, 40) || 'game';
  const ext = opts.ext || '.gba';
  const romPath = `${gamePath}/${safeName}${ext}`;
  try {
    Module.FS.writeFile(romPath, new Uint8Array(romBuffer));
  } catch (_) {}
  let ok = false;
  try { ok = Module.loadGame(romPath); } catch (e) { console.warn('mGBA loadGame 失败', e); }
  if (ok === false) throw new Error('mGBA 无法加载该 ROM');

  let paused = false;

  // WebGL 帧缓冲在合成后被清空，直接 toDataURL 得到黑图；
  // 用 rAF 同帧镜像到 2D canvas，存档缩略图从镜像取
  const shotCv = document.createElement('canvas');
  shotCv.width = cv.width;
  shotCv.height = cv.height;
  const shotCtx = shotCv.getContext('2d', { alpha: false });
  let shotTick = 0;
  let shotRaf = 0;
  const mirror = () => {
    shotRaf = requestAnimationFrame(mirror);
    shotTick++;
    if (shotTick % 5) return;
    try { shotCtx.drawImage(cv, 0, 0, shotCv.width, shotCv.height); } catch (_) {}
  };
  mirror();

  const api = {
    core: opts.core || 'gba',
    canvas: cv,
    down(code) {
      const b = MGBA_BUTTONS[code];
      if (!b) return false;
      try { Module.buttonPress(b); } catch (_) {}
      return true;
    },
    up(code) {
      const b = MGBA_BUTTONS[code];
      if (!b) return false;
      try { Module.buttonUnpress(b); } catch (_) {}
      return true;
    },
    pause() { try { Module.pauseGame(); Module.pauseAudio(); } catch (_) {} paused = true; },
    resume() { try { Module.resumeGame(); Module.resumeAudio(); } catch (_) {} paused = false; },
    isPaused: () => paused,
    saveState() {
      let data = null;
      try {
        Module.forceAutoSaveState();
        const st = Module.getAutoSaveState();
        if (st && st.data) data = st.data;
      } catch (e) { console.warn('mGBA 存档失败', e); }
      if (!data) throw new Error('mGBA 存档失败');
      return { type: 'mgba', data };
    },
    loadState(state) {
      const data = state && state.data ? state.data : state;
      const path = '/autosave/restore_' + Date.now() + '.ss';
      try { Module.FS.writeFile(path, data); } catch (_) {}
      try { Module.uploadAutoSaveState(new File([data], 'restore.ss'), () => Module.loadAutoSaveState()); }
      catch (e) { console.warn('mGBA 读档失败', e); }
    },
    screenshot() { try { return shotCv.toDataURL('image/png'); } catch (_) { return null; } },
    destroy() {
      try { cancelAnimationFrame(shotRaf); } catch (_) {}
      try { Module.pauseGame(); Module.pauseAudio(); } catch (_) {}
      container.innerHTML = '';
      mgbaInstance = null;
    },
  };
  if (wrap) wrap.__yqSim = Module;
  mgbaInstance = Module;
  return api;
}

// ---------- 入口 ----------
export async function startLocalCore({ core, container, romBuffer, title, ext }) {
  const e = (ext || '').toLowerCase();
  if (core === 'nes') return startNes(container, romBuffer);
  if (core === 'gba') return startMgba(container, romBuffer, { title, core: 'gba', ext: e || '.gba' });
  if (core === 'gb') return startMgba(container, romBuffer, { title, core: 'gb', ext: e || '.gbc' });
  throw new Error('未接入的本地核心: ' + core);
}
