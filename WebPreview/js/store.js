// 本地存储层（IndexedDB）：ROM 与存档全部落在设备本地，不依赖任何服务器
const DB_NAME = 'yqarcade';
const DB_VER = 1;
let dbPromise = null;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('roms')) {
        const s = db.createObjectStore('roms', { keyPath: 'id' });
        s.createIndex('platform', 'platform');
      }
      if (!db.objectStoreNames.contains('saves')) {
        const s = db.createObjectStore('saves', { keyPath: 'id' });
        s.createIndex('game', 'gameKey');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function tx(storeName, mode) {
  const db = await openDB();
  return db.transaction(storeName, mode).objectStore(storeName);
}

function wrap(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// 兜底：个别 WebView/无痕环境下 IndexedDB 可能挂起，超时后降级而不是卡死页面
export function withTimeout(promise, ms = 2000, fallback = []) {
  return new Promise((resolve, reject) => {
    let done = false;
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      console.warn('[YqArcade] 本地库响应超时，降级处理');
      resolve(fallback);
    }, ms);
    promise.then(
      (v) => { if (!done) { done = true; clearTimeout(timer); resolve(v); } },
      (e) => { if (!done) { done = true; clearTimeout(timer); reject(e); } }
    );
  });
}

export const Store = {
  // ---------- ROM ----------
  async listRoms(platform) {
    const store = await tx('roms', 'readonly');
    const rows = await withTimeout(wrap(store.index('platform').getAll(platform)));
    return rows || [];
  },

  async getRom(id) {
    const store = await tx('roms', 'readonly');
    return wrap(store.get(id));
  },

  async putRom(rom) {
    const store = await tx('roms', 'readwrite');
    await wrap(store.put(rom));
    return rom;
  },

  async deleteRom(id) {
    const store = await tx('roms', 'readwrite');
    return wrap(store.delete(id));
  },

  async setFavorite(id, favorited) {
    const rom = await this.getRom(id);
    if (!rom) return null;
    rom.favorited = favorited;
    return this.putRom(rom);
  },

  // ---------- 存档 ----------
  async listSaves(gameKey) {
    const store = await tx('saves', 'readonly');
    const rows = await wrap(store.index('game').getAll(gameKey));
    return (rows || []).sort((a, b) => a.slot - b.slot);
  },

  async getSave(id) {
    const store = await tx('saves', 'readonly');
    return wrap(store.get(id));
  },

  async putSave(save) {
    const store = await tx('saves', 'readwrite');
    await wrap(store.put(save));
    return save;
  },

  async deleteSave(id) {
    const store = await tx('saves', 'readwrite');
    return wrap(store.delete(id));
  },
};

// ROM 文件路径 → 平台 key（按扩展名判定，全部本地）
export const EXT_MAP = {
  '.nes': 'fc', '.fds': 'fc',
  '.gba': 'gba',
  '.gbc': 'gbc', '.gb': 'gbc',
  '.swf': 'flash',
  '.jar': 'j2me', '.jad': 'j2me',
  '.html': 'h5', '.htm': 'h5', '.zip': 'h5',
};

export function platformByExt(name) {
  const lower = String(name || '').toLowerCase();
  const idx = lower.lastIndexOf('.');
  if (idx < 0) return null;
  return EXT_MAP[lower.slice(idx)] || null;
}
