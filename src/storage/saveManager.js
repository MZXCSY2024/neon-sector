import { DEFAULT_SETTINGS } from '../data/config.js';

const SAVE_VERSION = 3;
const KEYS = {
  RUN_V3: 'neon_sector_run_v3',
  RUN_V2: 'neon_sector_run_v2',
  RUN_V1: 'neon_sector_run_v1',
  HISTORY: 'neon_sector_history_v1',
  SETTINGS: 'neon_sector_settings_v1',
  UNLOCKS: 'neon_sector_unlocks_v1',
};

function safeRead(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function safeWrite(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export const SaveManager = {
  hasActiveRun() {
    return !!this.loadRun();
  },

  loadRun() {
    const v3 = safeRead(KEYS.RUN_V3);
    if (v3 && v3.version === SAVE_VERSION && v3.player && v3.map) {
      return v3;
    }
    const v2 = safeRead(KEYS.RUN_V2);
    if (v2 && v2.player && v2.map) {
      return { ...v2, version: SAVE_VERSION, migratedFrom: 2 };
    }
    const v1 = safeRead(KEYS.RUN_V1);
    if (v1 && v1.player && v1.map) {
      return { ...v1, version: SAVE_VERSION, migratedFrom: 1 };
    }
    return null;
  },

  saveRun(payload) {
    return safeWrite(KEYS.RUN_V3, {
      version: SAVE_VERSION,
      savedAt: Date.now(),
      ...payload,
    });
  },

  clearRun() {
    try {
      localStorage.removeItem(KEYS.RUN_V3);
      localStorage.removeItem(KEYS.RUN_V2);
      localStorage.removeItem(KEYS.RUN_V1);
    } catch {
      // 忽略存储受限错误
    }
  },

  loadSettings() {
    const s = safeRead(KEYS.SETTINGS);
    if (!s || typeof s !== 'object') return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...s };
  },

  saveSettings(settings) {
    return safeWrite(KEYS.SETTINGS, { ...DEFAULT_SETTINGS, ...settings });
  },

  loadUnlocks() {
    const u = safeRead(KEYS.UNLOCKS);
    if (!u || typeof u !== 'object') {
      return { clearedDifficulties: [], titles: [] };
    }
    return {
      clearedDifficulties: Array.isArray(u.clearedDifficulties) ? u.clearedDifficulties : [],
      titles: Array.isArray(u.titles) ? u.titles : [],
    };
  },

  recordDifficultyClear(diffId, title) {
    const u = this.loadUnlocks();
    if (!u.clearedDifficulties.includes(diffId)) u.clearedDifficulties.push(diffId);
    if (title && !u.titles.includes(title)) u.titles.push(title);
    return safeWrite(KEYS.UNLOCKS, u);
  },

  loadHistory() {
    const list = safeRead(KEYS.HISTORY);
    return Array.isArray(list) ? list : [];
  },

  appendHistory(record) {
    const list = this.loadHistory();
    list.unshift({
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
      ...record,
    });
    return safeWrite(KEYS.HISTORY, list.slice(0, 30));
  },
};
