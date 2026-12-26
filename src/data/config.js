/**
 * 集中式数值与视觉配置文件，便于后续平衡调整
 */
export const GAME_CONFIG = {
  areaName: '区域 1 · 废弃能源设施',
  roomWidth: 1200,
  roomHeight: 760,
  bossRoomWidth: 1360,
  bossRoomHeight: 840,
  wallThickness: 28,
  doorWidth: 110,
  maxActiveEnemies: 72,
  maxDelta: 0.05,
  targetRooms: 9,
};

export const COLORS = {
  bg: '#07090f',
  floor: '#0b0f1a',
  grid: 'rgba(34, 211, 238, 0.065)',
  wall: '#162033',
  wallBorder: '#334155',
  obstacle: '#111827',
  obstacleBorder: 'rgba(56, 189, 248, 0.3)',
  doorLocked: '#f43f5e',
  doorOpen: '#22d3ee',
  doorBoss: '#fb7185',
  doorElite: '#f59e0b',
  doorReward: '#10b981',
  doorRest: '#2dd4bf',
  player: '#22d3ee',
  playerCore: '#e0f2fe',
  xp: '#38bdf8',
  gold: '#f59e0b',
  energy: '#a855f7',
  heal: '#10b981',
  telegraph: 'rgba(244, 63, 94, 0.35)',
};

export const PLAYER_BASE = {
  radius: 14,
  maxHp: 110,
  moveSpeed: 265,
  pickupRange: 95,
  damageMult: 1,
  fireRateMult: 1,
  critRate: 0.08,
  critMult: 1.75,
  xpMult: 1,
  invulnDuration: 0.55,
  baseXpReq: 26,
  xpGrowth: 1.28,
};

export const UPGRADE_LIMITS = {
  rerolls: 2,
  skips: 1,
  locks: 2,
  skipGoldBonus: 15,
};

export const DEFAULT_SETTINGS = {
  quality: 'high',
  showDamageNumbers: true,
  joystickMode: 'auto',
  screenShake: true,
};
