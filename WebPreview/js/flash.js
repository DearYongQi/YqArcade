// Flash 播放器：Ruffle + mac 原版自绘虚拟键盘（与 FlashPlayer.jsx 同一套布局/类名）

const DEFAULT_LAYOUT = [
  { code: 'ArrowUp',    label: '上',    type: 'dpad',   x: 17, y: 45, w: 11, h: 13 },
  { code: 'ArrowLeft',  label: '左',    type: 'dpad',   x: 6,  y: 58, w: 11, h: 13 },
  { code: 'ArrowRight', label: '右',    type: 'dpad',   x: 28, y: 58, w: 11, h: 13 },
  { code: 'ArrowDown',  label: '下',    type: 'dpad',   x: 17, y: 71, w: 11, h: 13 },
  { code: 'KeyA',       label: 'A',     type: 'action', x: 66, y: 45, w: 10, h: 13 },
  { code: 'KeyS',       label: 'S',     type: 'action', x: 78, y: 45, w: 10, h: 13 },
  { code: 'KeyZ',       label: 'Z',     type: 'action', x: 66, y: 71, w: 10, h: 13 },
  { code: 'KeyX',       label: 'X',     type: 'action', x: 78, y: 71, w: 10, h: 13 },
  { code: 'Space',      label: '空格',  type: 'ctrl',   x: 32, y: 85, w: 16, h: 10 },
  { code: 'Enter',      label: 'Enter', type: 'ctrl',   x: 52, y: 85, w: 16, h: 10 },
];

const KEY_NAMES = {
  ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight',
  Space: ' ', Enter: 'Enter', Tab: 'Tab', Escape: 'Escape', ShiftLeft: 'Shift', ControlLeft: 'Control', AltLeft: 'Alt',
};

const CODE_TO_KEYCODE = {
  ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40,
  Space: 32, Enter: 13, Tab: 9, Escape: 27, ShiftLeft: 16, ControlLeft: 17, AltLeft: 18,
};

let ruffleScriptPromise = null;

function loadRuffleScript() {
  if (window.RufflePlayer) return Promise.resolve(window.RufflePlayer);
  if (ruffleScriptPromise) return ruffleScriptPromise;
  ruffleScriptPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'ruffle/ruffle.js';
    s.async = true;
    s.onload = () => resolve(window.RufflePlayer);
    s.onerror = () => reject(new Error('Ruffle 脚本加载失败'));
    document.body.appendChild(s);
  });
  return ruffleScriptPromise;
}

function dispatchKey(type, code) {
  const keyCode = CODE_TO_KEYCODE[code] || (code.startsWith('Key') ? code.charCodeAt(3) : 0);
  const key = KEY_NAMES[code] || (code.startsWith('Key') ? code.slice(3).toLowerCase() : code);
  const ev = new KeyboardEvent(type, {
    key, code, keyCode, which: keyCode,
    bubbles: true, cancelable: true, composed: true,
  });
  Object.defineProperty(ev, 'keyCode', { get: () => keyCode });
  Object.defineProperty(ev, 'which', { get: () => keyCode });
  window.dispatchEvent(ev);
}

function sendVKey(code) {
  // 脱离 iOS touch 同步上下文，等浏览器把 focus 交回播放器再派发
  setTimeout(() => {
    try { document.activeElement && document.activeElement.blur && document.activeElement.blur(); } catch (_) {}
    dispatchKey('keydown', code);
    setTimeout(() => dispatchKey('keyup', code), 70);
  }, 0);
}

function renderLayoutItem(item) {
  const el = document.createElement('div');
  el.className = 'emu-keyconfig-item emu-keyconfig-item--' + item.type + ' emu-flash-key';
  el.style.cssText = `left:${item.x}%;top:${item.y}%;width:${item.w}%;height:${item.h}%`;
  const lbl = document.createElement('span');
  lbl.className = 'emu-keyconfig-item-label';
  lbl.textContent = item.label;
  el.appendChild(lbl);

  const press = (e) => { e.preventDefault(); e.stopPropagation(); el.classList.add('is-pressing'); sendVKey(item.code); };
  const release = (e) => { if (e) e.stopPropagation(); el.classList.remove('is-pressing'); };
  el.addEventListener('touchstart', press, { passive: false });
  el.addEventListener('touchend', release);
  el.addEventListener('touchcancel', release);
  el.addEventListener('mousedown', press);
  el.addEventListener('mouseup', release);
  el.addEventListener('mouseleave', release);
  return el;
}

function renderVKeyboard(host) {
  const area = document.createElement('div');
  area.className = 'emu-flash-vkeyboard-area';
  area.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  const box = document.createElement('div');
  box.className = 'emu-flash-layout-container';
  for (const item of DEFAULT_LAYOUT) box.appendChild(renderLayoutItem(item));
  area.appendChild(box);
  host.appendChild(area);
  return area;
}

/**
 * 在 container 内启动 Flash 播放（Ruffle + 自绘键盘）
 * @param {HTMLElement} container 播放容器
 * @param {string} romUrl swf 的 blob/网络地址
 * @param {string} title 游戏名
 * @returns {{destroy: Function, container: HTMLElement}}
 */
export async function launchFlash(container, romUrl, title) {
  container.innerHTML = '';
  const layout = document.createElement('div');
  layout.className = 'emu-flash-game-layout';

  const gameWrap = document.createElement('div');
  gameWrap.className = 'emu-game-aspect-wrapper';
  gameWrap.style.cssText = 'flex:1;min-height:0;position:relative;overflow:hidden;background:#000';
  const embed = document.createElement('div');
  embed.className = 'emu-flash-embed';
  embed.style.cssText = 'width:100%;height:100%;display:flex;align-items:center;justify-content:center';
  gameWrap.appendChild(embed);
  layout.appendChild(gameWrap);

  const vkeys = renderVKeyboard(layout);
  container.appendChild(layout);

  let player = null;
  try {
    await loadRuffleScript();
    const Ruffle = window.RufflePlayer.newest();
    player = Ruffle.createPlayer();
    player.style.width = '100%';
    player.style.height = '100%';
    try { player.contextMenu = 'off'; } catch (_) {}
    embed.appendChild(player);
    const loadPromise = player.load(romUrl, { allowScriptAccess: true });
    if (loadPromise && typeof loadPromise.catch === 'function') loadPromise.catch((e) => console.error('[Flash] 加载失败', e));
    setTimeout(() => { try { embed.querySelector('canvas')?.focus(); } catch (_) {} }, 1200);
    console.log('[Flash] Ruffle 已加载', title);
  } catch (e) {
    console.error('[Flash] Ruffle 初始化失败', e);
    embed.innerHTML = '<div class="emu-empty" style="padding:24px;text-align:center;color:#bbb">Flash 核心启动失败：' + (e.message || e) + '</div>';
  }

  return {
    container,
    vkeys,
    destroy() {
      try { player && player.remove && player.remove(); } catch (_) {}
      try { container.innerHTML = ''; } catch (_) {}
    },
  };
}
