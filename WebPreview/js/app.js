import { Store, platformByExt, withTimeout } from './store.js?v=2026122601';
import { supportsLocal, startLocalCore } from './localcore.js?v=2026122601';
import { launchFlash } from './flash.js?v=2026122601';
import { launchJ2ME } from './j2me.js?v=2026122601';

// 开发期错误可见化：任何 JS 异常直接贴到页面上，避免静默失败
function showDevErr(msg) {
  let bar = document.getElementById('dev-err');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'dev-err';
    bar.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:99999;background:#b00020;color:#fff;font:12px/1.4 monospace;padding:6px 8px;white-space:pre-wrap';
    document.body.appendChild(bar);
  }
  bar.textContent = String(msg).slice(0, 300);
}
window.addEventListener('error', (e) => showDevErr(e.message));
window.addEventListener('unhandledrejection', (e) => showDevErr(e.reason?.message || e.reason));

// ============ 平台定义：只保留本地核心可跑的那几款 ============
const PLATFORMS = [
  { key: 'fc',   name: 'FC',    desc: '红白机 / NES',      icon: 'platforms/fc.png',    core: 'nes',   exts: ['.nes', '.fds'] },
  { key: 'gba',  name: 'GBA',   desc: 'Game Boy Advance',  icon: 'platforms/gba.png',   core: 'gba',   exts: ['.gba'] },
  { key: 'gbc',  name: 'GBC',   desc: 'Game Boy Color',    icon: 'platforms/gbc.png',   core: 'gb',    exts: ['.gbc', '.gb'] },
  { key: 'flash', name: 'Flash', desc: 'Flash 游戏',        icon: 'platforms/flash.svg', core: 'flash', exts: ['.swf'] },
  { key: 'h5',   name: 'H5',    desc: '网页小游戏',         icon: 'platforms/h5.svg',    core: 'h5',    exts: ['.html', '.htm'] },
  { key: 'j2me', name: 'J2ME',  desc: 'Java 手游',          icon: 'platforms/j2me.png',  core: 'j2me',  exts: ['.jar', '.jad'] },
];

const PLATFORM_ASPECT = { gba: '3/2', gb: '10/9', gbc: '10/9', nes: '4/3', snes: '4/3', md: '4/3', psx: '4/3' };

// mac 播放器同款图标
const ICON_SAVE = '<svg viewBox="0 0 24 24"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>';
const ICON_LOAD = '<svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';

const PAGE_SIZE = 12;
const MAX_SLOTS = 6;

const state = {
  view: 'select',
  platform: null,
  game: null,
  search: '',
  page: 1,
  roms: [],
  manifestCache: null,
  ejs: null,
  romUrl: null,
  saveMode: null,
};

const app = document.getElementById('app');

// ============ 工具 ============
function h(tag, props = {}, children = []) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  for (const c of [].concat(children)) {
    if (c == null) continue;
    el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return el;
}

const blobToDataURL = (blob) => new Promise((res) => {
  const fr = new FileReader();
  fr.onload = () => res(fr.result);
  fr.readAsDataURL(blob);
});

function fmtTime(ts) {
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function toast(msg) {
  let el = document.querySelector('.emu-toast');
  if (!el) {
    el = h('div', { class: 'emu-toast' });
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('emu-toast--show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('emu-toast--show'), 1800);
}

// ============ ROM 数据源：本地目录清单 + 本地导入 ============
async function loadManifest() {
  if (state.manifestCache) return state.manifestCache;
  if (window.YQ_MANIFEST) {
    state.manifestCache = window.YQ_MANIFEST;
    return state.manifestCache;
  }
  try {
    const r = await fetch('roms/manifest.json', { cache: 'no-store' });
    state.manifestCache = r.ok ? await r.json() : {};
  } catch (_) {
    state.manifestCache = {};
  }
  return state.manifestCache;
}

async function listGames(platformKey) {
  let imported = [];
  try {
    imported = await withTimeout(Store.listRoms(platformKey), 1500);
  } catch (err) {
    console.warn('[YqArcade] 本地库读取失败，仅用目录清单:', err);
  }
  const manifest = await loadManifest();
  const map = new Map();
  for (const g of (manifest[platformKey] || [])) {
    map.set(g.file, {
      id: `${platformKey}/${g.file}`,
      platform: platformKey,
      file: g.file,
      name: g.name || g.file.replace(/\.[^.]+$/, ''),
      cover: g.cover ? 'roms/' + g.cover : null,
      src: 'roms/' + g.path,
      favorited: !!g.favorited,
    });
  }
  for (const r of imported) {
    map.set(r.file, {
      id: r.id,
      platform: platformKey,
      file: r.file,
      name: r.name,
      cover: r.cover || null,
      src: null,
      favorited: !!r.favorited,
      local: true,
      size: r.size,
    });
  }
  return [...map.values()].sort((a, b) => {
    if (!!a.favorited !== !!b.favorited) return a.favorited ? -1 : 1;
    const ah = /[\u4e00-\u9fff]/.test(a.name) ? 0 : 1;
    const bh = /[\u4e00-\u9fff]/.test(b.name) ? 0 : 1;
    if (ah !== bh) return ah - bh;
    return a.name.localeCompare(b.name, 'zh-CN');
  });
}

// ============ 视图：平台选择 ============
function renderSelect() {
  state.view = 'select';
  const grid = h('div', { class: 'emu-platform-grid' },
    PLATFORMS.map((p) => h('div', {
      class: 'emu-platform-card',
      onclick: () => openList(p),
    }, [
      h('div', { class: 'emu-platform-icon' }, [h('img', { src: p.icon, alt: '' })]),
      h('div', { class: 'emu-platform-name' }, [p.name]),
      h('div', { class: 'emu-platform-desc' }, [p.desc]),
    ]))
  );
  app.replaceChildren(
    h('div', { class: 'emu-page' }, [
      h('h1', { class: 'emu-title' }, ['模拟器']),
      h('p', { class: 'emu-subtitle' }, ['选择平台，重温经典游戏']),
      grid,
    ])
  );
}

// ============ 视图：游戏列表 ============
async function openList(platform) {
  state.platform = platform;
  state.search = '';
  state.page = 1;
  state.view = 'list';
  renderList();
  try {
    state.roms = await listGames(platform.key);
  } catch (err) {
    showDevErr('listGames 失败: ' + (err && err.message));
    state.roms = [];
  }
  renderList();
}

function renderList() {
  const p = state.platform;
  const q = state.search.toLowerCase();
  const filtered = state.roms.filter((g) => g.name.toLowerCase().includes(q));
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  state.page = Math.min(state.page, totalPages);
  const start = (state.page - 1) * PAGE_SIZE;
  const visible = filtered.slice(start, start + PAGE_SIZE);

  const fileInput = h('input', {
    type: 'file', multiple: true, style: 'display:none',
    accept: p.exts.join(','),
    onchange: (e) => importRoms(p, e.target.files),
  });

  const grid = h('div', { class: 'emu-game-grid' },
    visible.length === 0
      ? h('div', { class: 'emu-empty' }, [state.search ? '没有匹配的游戏' : `暂无本地 ROM，点右上角「＋ 导入」把 ${p.name} 游戏放进设备`])
      : visible.map((g) => gameCard(g))
  );

  app.replaceChildren(
    h('div', { class: 'emu-page emu-page--list' }, [
      h('div', { class: 'emu-list-header' }, [
        h('img', { src: p.icon, alt: '' }),
        h('span', { class: 'emu-list-platform-name' }, [p.name]),
        h('button', { class: 'emu-fetch-entry-btn', onclick: () => fileInput.click() }, ['＋ 导入']),
        fileInput,
      ]),
      h('div', { class: 'emu-game-list' }, [
        h('div', { class: 'emu-game-header' }, [
          h('button', { class: 'emu-back-btn', onclick: renderSelect }, ['← 返回']),
          h('input', {
            class: 'emu-search', type: 'text', placeholder: '搜索游戏...', value: state.search,
            oninput: (e) => { state.search = e.target.value; state.page = 1; renderList(); },
          }),
        ]),
        h('div', { class: 'emu-game-count' }, [`共 ${filtered.length} 个游戏`]),
        grid,
        filtered.length > PAGE_SIZE
          ? h('div', { class: 'emu-pagination' }, [
              h('button', { class: 'emu-page-btn', disabled: state.page <= 1, onclick: () => { state.page--; renderList(); } }, ['上一页']),
              h('span', { class: 'emu-page-info' }, [`第 ${state.page} / ${totalPages} 页`]),
              h('button', { class: 'emu-page-btn', disabled: state.page >= totalPages, onclick: () => { state.page++; renderList(); } }, ['下一页']),
            ])
          : null,
      ]),
    ])
  );
}

function gameCard(g) {
  let pressTimer = null;
  let suppressed = false;
  const card = h('div', {
    class: 'emu-game-card',
    oncontextmenu: (e) => { e.preventDefault(); openCardMenu(g); },
    onclick: () => { if (suppressed) { suppressed = false; return; } playGame(g); },
  }, [
    h('div', { class: 'emu-game-cover' }, [
      g.cover
        ? h('img', { src: g.cover, alt: g.name, loading: 'lazy' })
        : h('div', { class: 'emu-game-cover-placeholder' }, ['🎮']),
      h('div', { class: 'emu-game-cover-actions' }, [
        h('button', {
          class: 'emu-fav-btn' + (g.favorited ? ' emu-fav-btn--active' : ''),
          onclick: async (e) => {
            e.stopPropagation();
            if (g.local) {
              await Store.setFavorite(g.id, !g.favorited);
            } else {
              const key = `${g.platform}/${g.file}`;
              const existing = await Store.getRom(key);
              await Store.putRom({
                id: key, platform: g.platform, file: g.file, name: g.name,
                favorited: !g.favorited, manifest: true, cover: null, size: 0,
              });
              void existing;
            }
            state.roms = await listGames(state.platform.key);
            renderList();
          },
          html: '<svg width="13" height="13" viewBox="0 0 24 24" fill="' + (g.favorited ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
        }),
      ]),
    ]),
    h('div', { class: 'emu-game-name', title: g.name }, [g.name]),
  ]);

  card.addEventListener('touchstart', () => {
    pressTimer = setTimeout(() => { suppressed = true; openCardMenu(g); }, 600);
  }, { passive: true });
  const cancel = () => { clearTimeout(pressTimer); };
  card.addEventListener('touchend', cancel);
  card.addEventListener('touchmove', cancel);
  return card;
}

function openCardMenu(g) {
  const overlay = h('div', { class: 'emu-cover-overlay', onclick: (e) => { if (e.target === overlay) overlay.remove(); } }, [
    h('div', { class: 'emu-card-menu' }, [
      h('div', { class: 'emu-card-menu-title' }, [g.name]),
      h('button', {
        class: 'emu-card-menu-item',
        onclick: async () => {
          overlay.remove();
          if (g.local) await Store.setFavorite(g.id, !g.favorited);
          else await Store.putRom({ id: `${g.platform}/${g.file}`, platform: g.platform, file: g.file, name: g.name, favorited: !g.favorited, manifest: true, cover: null, size: 0 });
          state.roms = await listGames(state.platform.key);
          renderList();
        },
      }, [g.favorited ? '取消收藏' : '收藏']),
      g.local ? h('button', {
        class: 'emu-card-menu-item',
        onclick: async () => {
          overlay.remove();
          await Store.deleteRom(g.id);
          state.roms = await listGames(state.platform.key);
          renderList();
          toast('已从设备删除');
        },
      }, ['从设备删除']) : null,
      h('button', { class: 'emu-card-menu-item emu-card-menu-cancel', onclick: () => overlay.remove() }, ['取消']),
    ]),
  ]);
  document.body.appendChild(overlay);
}

// ============ 导入本地 ROM ============
async function importRoms(platform, files) {
  const list = [...(files || [])];
  if (!list.length) return;
  let ok = 0;
  for (const f of list) {
    const pf = platformByExt(f.name) || platform.key;
    const id = `${pf}/${f.name}`;
    await Store.putRom({
      id, platform: pf, file: f.name,
      name: f.name.replace(/\.[^.]+$/, ''),
      blob: f, size: f.size, cover: null, favorited: false, addedAt: Date.now(),
    });
    ok++;
  }
  state.roms = await listGames(state.platform.key);
  renderList();
  toast(`已导入 ${ok} 个游戏到本机`);
}

// ============ 播放 ============
function orientationNow() {
  return window.innerWidth > window.innerHeight ? 'landscape' : 'portrait';
}

function confirmExit() {
  const overlay = h('div', { class: 'emu-confirm-overlay', onclick: (e) => { if (e.target === overlay) overlay.remove(); } }, [
    h('div', { class: 'emu-confirm-dialog' }, [
      h('p', { class: 'emu-confirm-text' }, ['确定要返回吗？请确保已保存存档。']),
      h('div', { class: 'emu-confirm-buttons' }, [
        h('button', { class: 'emu-confirm-btn emu-confirm-cancel', onclick: () => overlay.remove() }, ['取消']),
        h('button', { class: 'emu-confirm-btn emu-confirm-ok', onclick: () => { overlay.remove(); closePlayer(); } }, ['确定返回']),
      ]),
    ]),
  ]);
  document.body.appendChild(overlay);
}

async function playGame(g) {
  state.game = g;
  state.view = 'play';
  const p = state.platform;
  const container = h('div', { class: 'emu-game-container', id: 'emu-game-container' });

  const topbar = h('div', { class: 'emu-player-topbar' }, [
    h('button', { class: 'emu-back-btn', onclick: () => confirmExit() }, ['← 返回']),
    h('span', { class: 'emu-player-title' }, [g.name]),
    h('div', { class: 'emu-topbar-right' }, [
      h('button', { class: 'emu-save-btn', title: '存档', html: ICON_SAVE, onclick: () => openSavePanel('save') }),
      h('button', { class: 'emu-load-btn', title: '读档', html: ICON_LOAD, onclick: () => openSavePanel('load') }),
      h('button', { class: 'emu-fs-btn', onclick: () => toggleFullscreen() }, ['\u26f6']),
    ]),
  ]);

  const portrait = orientationNow() === 'portrait';
  state.portrait = portrait;
  const wrapper = h('div', {
    class: 'emu-player-wrapper ' + (portrait ? 'emu-portrait' : 'emu-landscape'),
    style: 'padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);padding-left:env(safe-area-inset-left,0px);padding-right:env(safe-area-inset-right,0px)',
  }, [topbar]);

  if (portrait) {
    container.setAttribute('style', 'flex:1;min-height:0;width:100%;position:relative');
    wrapper.appendChild(container);
  } else {
    container.setAttribute('style', 'width:100%;height:100%');
    wrapper.appendChild(h('div', { class: 'emu-game-aspect-wrapper', style: 'flex:1;min-height:0;position:relative;overflow:hidden' }, [
      h('div', { style: 'height:100%;aspect-ratio:' + (PLATFORM_ASPECT[p.core] || '4/3') + ';margin:0 auto;max-width:100%;position:relative' }, [container]),
    ]));
  }
  app.replaceChildren(wrapper);

  let url = g.src;
  if (g.local || !url) {
    const rec = await Store.getRom(g.id);
    if (rec && rec.blob) {
      if (state.romUrl) URL.revokeObjectURL(state.romUrl);
      state.romUrl = URL.createObjectURL(rec.blob);
      url = state.romUrl;
    }
  }
  if (!url) { toast('没有找到本地 ROM 文件'); return; }

  // Flash / J2ME：沿用 mac 原版自绘 UI（不接管模拟器自带界面）
  if (p.core === 'flash') {
    try {
      state.core = await launchFlash(container, url, g.name);
      toast('Flash 已启动');
    } catch (e) {
      console.error(e);
      container.innerHTML = '';
      container.appendChild(h('div', { class: 'emu-empty', style: 'padding:32px;text-align:center' }, [
        'Flash 启动失败：' + (e.message || e),
      ]));
    }
    return;
  }
  if (p.core === 'j2me') {
    state.core = launchJ2ME(container, url, g.name);
    toast('J2ME 已启动');
    return;
  }

  if (!supportsLocal(p.core)) {
    launchCore(p, g, url);
    return;
  }
  try {
    const buf = await fetch(url).then((r) => {
      if (!r.ok) throw new Error('ROM 读取失败 ' + r.status);
      return r.arrayBuffer();
    });
    const ext = ((g.file || '').match(/\.[^.]+$/) || [''])[0].toLowerCase();
    const inst = await startLocalCore({ core: p.core, container, romBuffer: buf, title: g.name, ext });
    state.core = inst;
    bindKeys(inst, p.core);
    toast('本地核心已启动');
  } catch (e) {
    console.error(e);
    container.innerHTML = '';
    container.appendChild(h('div', { class: 'emu-empty', style: 'padding:32px;text-align:center' }, [
      '本地核心启动失败：' + (e.message || e),
    ]));
  }
}

function bindKeys(inst, core) {
  if (state.keyHandler) window.removeEventListener('keydown', state.keyHandler);
  if (state.keyUpHandler) window.removeEventListener('keyup', state.keyUpHandler);
  state.keyHandler = (e) => {
    if (inst.down && inst.down(e.code)) e.preventDefault();
  };
  state.keyUpHandler = (e) => {
    if (inst.up && inst.up(e.code)) e.preventDefault();
  };
  window.addEventListener('keydown', state.keyHandler);
  window.addEventListener('keyup', state.keyUpHandler);
}

function showCorePending(p) {
  const box = document.getElementById('emu-game-container');
  box.innerHTML = '';
  box.appendChild(h('div', { class: 'emu-empty', style: 'padding:32px;text-align:center' }, [
    `${p.name} 本地核心接入中：布局与存档已就位，核心下一步替换到本地 wasm。`,
  ]));
}

let loaderInjected = false;

function launchCore(platform, game, url) {
  const cfg = {
    gameUrl: url,
    gameName: game.name,
    system: platform.core,
    dataPath: './data/',
    startOnLoad: true,
    noAutoFocus: false,
    language: 'zh-CN',
    threads: false,
    cacheLimit: false,
  };

  const boot = () => {
    const holder = document.getElementById('emu-game-container');
    holder.innerHTML = '';
    const Ctor = window.EmulatorJS || window.EJS_emulator?.constructor;
    const inst = new Ctor('#emu-game-container', cfg);
    state.ejs = inst;
    inst.on('start', () => {
      try { inst.menu.close(); } catch (_) {}
    });
    inst.on('exit', closePlayer);
  };

  if (!loaderInjected) {
    window.EJS_player = '#emu-game-container';
    window.EJS_core = platform.core;
    window.EJS_gameUrl = url;
    window.EJS_gameName = game.name;
    window.EJS_pathtodata = './data/';
    window.EJS_startOnLoaded = true;
    window.EJS_noAutoFocus = false;
    window.EJS_language = 'zh-CN';
    window.EJS_threads = false;
    window.EJS_cacheLimit = false;
    window.EJS_disableCue = true;
    loaderInjected = true;
    const s = document.createElement('script');
    s.src = 'data/loader.js';
    s.onload = () => { state.ejs = window.EJS_emulator; };
    document.body.appendChild(s);
  } else {
    boot();
  }
}

function closePlayer() {
  if (state.core) {
    try { state.core.destroy(); } catch (_) {}
    state.core = null;
  }
  if (state.keyHandler) { window.removeEventListener('keydown', state.keyHandler); state.keyHandler = null; }
  if (state.keyUpHandler) { window.removeEventListener('keyup', state.keyUpHandler); state.keyUpHandler = null; }
  if (state.ejs) {
    try { state.ejs.pause?.(); } catch (_) {}
    try { state.ejs.exit?.(); } catch (_) {}
    state.ejs = null;
  }
  if (state.romUrl) { URL.revokeObjectURL(state.romUrl); state.romUrl = null; }
  const c = document.getElementById('emu-game-container');
  if (c) c.innerHTML = '';
  loaderInjected = false;
  state.view = 'list';
  renderList();
}

function toggleFullscreen() {
  const el = document.querySelector('.emu-player-wrapper');
  if (!document.fullscreenElement && !document.webkitFullscreenElement) {
    (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el);
  } else {
    (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
  }
}

// ============ 存档面板（6 槽位，本地 IndexedDB，抄 mac SavePanel 结构） ============
async function openSavePanel(mode) {
  state.saveMode = mode;
  const p = state.platform;
  const g = state.game;
  const gameKey = `${p.key}|${g.name}`;
  let saves = await Store.listSaves(gameKey);
  let confirmOverwrite = null;
  let confirmDelete = null;
  let msg = '';

  const overlay = h('div', { class: 'emu-save-overlay' });
  const close = () => overlay.remove();
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

  const bySlot = (slot) => saves.find((s) => s.slot === slot);

  const refresh = async (m) => {
    saves = await Store.listSaves(gameKey);
    if (m) msg = m;
    render();
  };

  function slotItem(idx) {
    const rec = bySlot(idx);
    const confirming = confirmOverwrite === idx || confirmDelete === idx;
    const item = h('div', { class: 'emu-save-load-item' + (confirming ? ' confirming' : '') });

    if (mode === 'save') {
      if (!rec) {
        item.appendChild(h('div', { class: 'emu-save-load-empty-thumb' }));
        item.appendChild(h('span', { class: 'emu-save-load-name' }, ['空位']));
        item.appendChild(h('button', {
          class: 'emu-save-load-btn',
          onclick: async () => { await doSave(idx); await refresh('保存成功'); },
        }, ['保存']));
      } else if (confirmOverwrite === idx) {
        item.appendChild(h('div', { class: 'emu-save-load-confirm' }, [
          h('span', {}, ['确认覆盖？']),
          h('div', { class: 'emu-slot-actions' }, [
            h('button', { onclick: async () => { confirmOverwrite = null; await doSave(idx); await refresh('覆盖保存成功'); } }, ['确认']),
            h('button', { onclick: () => { confirmOverwrite = null; render(); } }, ['取消']),
          ]),
        ]));
      } else {
        if (rec.thumb) item.appendChild(h('img', { src: rec.thumb, alt: '', class: 'emu-save-load-thumb' }));
        else item.appendChild(h('div', { class: 'emu-save-load-empty-thumb' }));
        item.appendChild(h('span', { class: 'emu-save-load-name' }, [fmtTime(rec.time)]));
        item.appendChild(h('button', {
          class: 'emu-save-load-btn',
          onclick: () => { confirmOverwrite = idx; render(); },
        }, ['覆盖']));
      }
      return item;
    }

    // 读档模式
    if (!rec) {
      item.appendChild(h('div', { class: 'emu-save-load-empty-thumb' }));
      item.appendChild(h('span', { class: 'emu-save-load-name' }, ['空位']));
      return item;
    }
    if (confirmDelete === idx) {
      item.appendChild(h('div', { class: 'emu-save-load-confirm' }, [
        h('span', {}, [`确认删除「${fmtTime(rec.time)}」？`]),
        h('div', { class: 'emu-slot-actions' }, [
          h('button', { onclick: async () => {
            confirmDelete = null;
            await Store.deleteSave(rec.id);
            await refresh('已删除');
          } }, ['确认']),
          h('button', { onclick: () => { confirmDelete = null; render(); } }, ['取消']),
        ]),
      ]));
      return item;
    }
    if (rec.thumb) item.appendChild(h('img', { src: rec.thumb, alt: '', class: 'emu-save-load-thumb' }));
    else item.appendChild(h('div', { class: 'emu-save-load-empty-thumb' }));
    item.appendChild(h('span', {
      class: 'emu-save-load-name',
      onclick: async () => { await doLoad(rec); close(); },
    }, [fmtTime(rec.time)]));
    item.appendChild(h('button', {
      class: 'emu-save-load-del',
      onclick: () => { confirmDelete = idx; render(); },
    }, ['删除']));
    return item;
  }

  function render() {
    const totalSaved = saves.length;
    const bodyChildren = [];
    if (mode === 'save') {
      bodyChildren.push(h('div', { class: 'emu-save-hint' }, [`共 ${totalSaved}/${MAX_SLOTS} 个存档（上限 ${MAX_SLOTS} 个）`]));
    }
    bodyChildren.push(h('div', { class: 'emu-save-load-list' }, Array.from({ length: MAX_SLOTS }, (_, i) => slotItem(i))));

    overlay.replaceChildren(
      h('div', { class: 'emu-save-panel' }, [
        h('div', { class: 'emu-save-header' }, [
          h('span', { class: 'emu-save-title' }, [mode === 'save' ? '保存存档' : '加载存档']),
          h('button', { class: 'emu-save-close', onclick: close }, ['\u2715']),
        ]),
        h('div', { class: 'emu-save-body' }, bodyChildren),
        msg ? h('div', { class: 'emu-save-msg' }, [msg]) : null,
      ])
    );
  }

  render();
  document.body.appendChild(overlay);
}

async function doSave(slot) {
  const inst = state.core;
  if (!inst?.saveState) { toast('核心还没就绪'); return; }
  let snap;
  try {
    snap = inst.saveState();
  } catch (e) {
    toast(e.message || '该核心暂不支持即时存档');
    return;
  }
  const thumb = inst.screenshot ? inst.screenshot() : null;

  const gameKey = `${state.platform.key}|${state.game.name}`;
  await Store.putSave({
    id: `${gameKey}|${slot}`,
    gameKey,
    platform: state.platform.key,
    game: state.game.name,
    slot,
    state: snap,
    thumb,
    time: Date.now(),
  });
  toast('存档已保存到本机');
}

async function doLoad(rec) {
  const inst = state.core;
  if (!inst?.loadState) { toast('核心还没就绪'); return; }
  const full = await Store.getSave(rec.id);
  if (!full?.state) { toast('存档数据丢失'); return; }
  try {
    inst.loadState(full.state);
    toast('已读取存档');
  } catch (e) {
    toast(e.message || '存档读取失败');
  }
}

// ============ 启动（hash 深链接便于调试：#gba 或 #gba/游戏名） ============
renderSelect();
(async function bootRoute() {
  const raw = decodeURIComponent((location.hash || '').replace(/^#\/?/, ''));
  if (!raw) return;
  const [key, gameName] = raw.split('/');
  const p = PLATFORMS.find((x) => x.key === key);
  if (!p) return;
  await openList(p);
  if (gameName) {
    const g = state.roms.find((x) => x.name === gameName);
    if (g) playGame(g);
  }
})();
