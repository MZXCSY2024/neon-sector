import { GAME_CONFIG } from '../data/config.js';

export const ROOM_LABELS = {
  start: '起始大厅',
  combat: '能源通道',
  elite: '高危核心区',
  reward: '补给库房',
  rest: '冷却休整舱',
  boss: '区域主控室',
};

export function createRoom(id, gx, gy, type) {
  const isBoss = type === 'boss';
  const width = isBoss ? GAME_CONFIG.bossRoomWidth : GAME_CONFIG.roomWidth;
  const height = isBoss ? GAME_CONFIG.bossRoomHeight : GAME_CONFIG.roomHeight;
  const obstacles = generateObstacles(type, width, height);

  return {
    id,
    gx,
    gy,
    type,
    name: ROOM_LABELS[type] || '未知房间',
    width,
    height,
    neighbors: { N: null, S: null, E: null, W: null },
    obstacles,
    visited: type === 'start',
    cleared: type === 'start' || type === 'reward' || type === 'rest',
    rewardClaimed: false,
    restUsed: false,
    waveIndex: 0,
    totalWaves: type === 'combat' ? 2 : type === 'elite' ? 1 : type === 'boss' ? 1 : 0,
  };
}

function generateObstacles(type, w, h) {
  const obs = [];
  if (type === 'start' || type === 'rest' || type === 'reward') {
    return obs;
  }
  if (type === 'boss') {
    // 四个对称掩体柱，保留宽敞中心与走位通道
    const ox = 250;
    const oy = 180;
    obs.push(
      { x: ox - 32, y: oy - 32, w: 64, h: 64 },
      { x: w - ox - 32, y: oy - 32, w: 64, h: 64 },
      { x: ox - 32, y: h - oy - 32, w: 64, h: 64 },
      { x: w - ox - 32, y: h - oy - 32, w: 64, h: 64 }
    );
    return obs;
  }
  // 普通战斗 & 精英房间随机对称掩体布局
  const pattern = Math.floor(Math.random() * 3);
  const cx = w / 2;
  const cy = h / 2;
  if (pattern === 0) {
    obs.push(
      { x: cx - 260, y: cy - 150, w: 72, h: 44 },
      { x: cx + 188, y: cy - 150, w: 72, h: 44 },
      { x: cx - 260, y: cy + 106, w: 72, h: 44 },
      { x: cx + 188, y: cy + 106, w: 72, h: 44 }
    );
  } else if (pattern === 1) {
    obs.push(
      { x: cx - 240, y: cy - 28, w: 56, h: 56 },
      { x: cx + 184, y: cy - 28, w: 56, h: 56 }
    );
  } else {
    obs.push(
      { x: cx - 44, y: cy - 170, w: 88, h: 42 },
      { x: cx - 44, y: cy + 128, w: 88, h: 42 }
    );
  }
  return obs;
}

export function getDoorRect(room, dir) {
  const wt = GAME_CONFIG.wallThickness;
  const dw = GAME_CONFIG.doorWidth;
  if (dir === 'N') return { x: room.width / 2 - dw / 2, y: 0, w: dw, h: wt };
  if (dir === 'S') return { x: room.width / 2 - dw / 2, y: room.height - wt, w: dw, h: wt };
  if (dir === 'W') return { x: 0, y: room.height / 2 - dw / 2, w: wt, h: dw };
  if (dir === 'E') return { x: room.width - wt, y: room.height / 2 - dw / 2, w: wt, h: dw };
  return null;
}

export function getRoomSpawnPoint(room, fromDir) {
  const pad = GAME_CONFIG.wallThickness + 46;
  if (fromDir === 'N') return { x: room.width / 2, y: pad };
  if (fromDir === 'S') return { x: room.width / 2, y: room.height - pad };
  if (fromDir === 'W') return { x: pad, y: room.height / 2 };
  if (fromDir === 'E') return { x: room.width - pad, y: room.height / 2 };
  return { x: room.width / 2, y: room.height / 2 };
}
