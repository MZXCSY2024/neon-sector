import { DEFAULT_SETTINGS } from '../data/config.js';

const SAVE_VERSION = 1;
const KEYS = {
  RUN: 'neon_sector_run_v1',
  HISTORY: 'neon_sector_history_v1',
  SETTINGS: 'neon_sector_settings_v1',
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
    const data = safeRead(KEYS.RUN);
    return !!(data && data.version === SAVE_VERSION && data.player && data.map);
  },

  loadRun() {
    const data = safeRead(KEYS.RUN);
    if (!data || data.version !== SAVE_VERSION || !data.player || !data.map) {
      return null;
    }
    return data;
  },

  saveRun(payload) {
    return safeWrite(KEYS.RUN, {
      version: SAVE_VERSION,
      savedAt: Date.now(),
      ...payload,
    });
  },

  clearRun() {
    try {
      localStorage.removeItem(KEYS.RUN);
    } catch {
      // 忽略无痕模式或存储受限错误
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
    // 保留最近 30 条记录
    return safeWrite(KEYS.HISTORY, list.slice(0, 30));
  },
};
