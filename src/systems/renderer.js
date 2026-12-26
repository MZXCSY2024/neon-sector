import { COLORS, GAME_CONFIG } from '../data/config.js';
import { getDoorRect } from '../maps/room.js';

const ROOM_COLOR = {
  start: '#38bdf8',
  combat: '#64748b',
  elite: '#f59e0b',
  reward: '#10b981',
  rest: '#2dd4bf',
  boss: '#f43f5e',
};

export function renderRoomBackground(ctx, room, rooms, doorsUnlocked, highQuality) {
  const w = room.width;
  const h = room.height;
  const wt = GAME_CONFIG.wallThickness;

  // 地板
  ctx.fillStyle = COLORS.floor;
  ctx.fillRect(0, 0, w, h);

  // 极简科幻网格
  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = wt; x < w - wt; x += 60) {
    ctx.moveTo(x, wt);
    ctx.lineTo(x, h - wt);
  }
  for (let y = wt; y < h - wt; y += 60) {
    ctx.moveTo(wt, y);
    ctx.lineTo(w - wt, y);
  }
  ctx.stroke();

  // 房间中央水印标识（辅助识别）
  if (room.type === 'rest' || room.type === 'reward' || room.type === 'boss') {
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.strokeStyle =
      room.type === 'rest'
        ? 'rgba(45, 212, 191, 0.22)'
        : room.type === 'reward'
        ? 'rgba(16, 185, 129, 0.22)'
        : 'rgba(244, 63, 94, 0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, room.type === 'boss' ? 120 : 68, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 外墙
  ctx.fillStyle = COLORS.wall;
  ctx.fillRect(0, 0, w, wt);
  ctx.fillRect(0, h - wt, w, wt);
  ctx.fillRect(0, 0, wt, h);
  ctx.fillRect(w - wt, 0, wt, h);

  ctx.strokeStyle = COLORS.wallBorder;
  ctx.lineWidth = 2;
  ctx.strokeRect(wt, wt, w - wt * 2, h - wt * 2);

  // 掩体障碍
  for (let i = 0; i < room.obstacles.length; i++) {
    const o = room.obstacles[i];
    ctx.fillStyle = COLORS.obstacle;
    ctx.fillRect(o.x, o.y, o.w, o.h);
    ctx.strokeStyle = COLORS.obstacleBorder;
    ctx.lineWidth = 2;
    ctx.strokeRect(o.x, o.y, o.w, o.h);
  }

  // 房间连接门
  for (const dir of ['N', 'S', 'E', 'W']) {
    const nbId = room.neighbors[dir];
    if (nbId === null) continue;
    const rect = getDoorRect(room, dir);
    const nbRoom = rooms[nbId];
    let color = COLORS.doorLocked;
    if (doorsUnlocked) {
      color =
        nbRoom.type === 'boss'
          ? COLORS.doorBoss
          : nbRoom.type === 'elite'
          ? COLORS.doorElite
          : nbRoom.type === 'reward'
          ? COLORS.doorReward
          : nbRoom.type === 'rest'
          ? COLORS.doorRest
          : COLORS.doorOpen;
    }

    ctx.save();
    if (highQuality) {
      ctx.shadowColor = color;
      ctx.shadowBlur = doorsUnlocked ? 16 : 6;
    }
    ctx.fillStyle = doorsUnlocked ? color : 'rgba(244, 63, 94, 0.35)';
    ctx.globalAlpha = doorsUnlocked ? 0.85 : 0.7;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.restore();

    // 箭头提示
    if (doorsUnlocked) {
      ctx.save();
      ctx.fillStyle = '#04111c';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const arrow = dir === 'N' ? '▲' : dir === 'S' ? '▼' : dir === 'W' ? '◀' : '▶';
      ctx.fillText(arrow, rect.x + rect.w / 2, rect.y + rect.h / 2);
      ctx.restore();
    }
  }
}

export function renderRoomMap(canvas, mapData, showAllLabels = false) {
  if (!canvas || !mapData) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const rooms = mapData.rooms;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const r of rooms) {
    if (r.gx < minX) minX = r.gx;
    if (r.gx > maxX) maxX = r.gx;
    if (r.gy < minY) minY = r.gy;
    if (r.gy > maxY) maxY = r.gy;
  }

  const cols = Math.max(1, maxX - minX + 1);
  const rows = Math.max(1, maxY - minY + 1);
  const pad = showAllLabels ? 56 : 16;
  const cellW = (w - pad * 2) / cols;
  const cellH = (h - pad * 2) / rows;
  const step = Math.min(cellW, cellH);
  const offsetX = w / 2 - ((minX + maxX) / 2) * step;
  const offsetY = h / 2 - ((minY + maxY) / 2) * step;

  const boxW = showAllLabels ? Math.min(52, step * 0.62) : Math.max(10, step * 0.56);
  const boxH = showAllLabels ? Math.min(34, step * 0.44) : Math.max(8, step * 0.46);

  // 连线
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = showAllLabels ? 2 : 1.5;
  for (const r of rooms) {
    const rx = offsetX + r.gx * step;
    const ry = offsetY + r.gy * step;
    for (const dir of ['E', 'S']) {
      const nbId = r.neighbors[dir];
      if (nbId === null) continue;
      const nb = rooms[nbId];
      const nx = offsetX + nb.gx * step;
      const ny = offsetY + nb.gy * step;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(nx, ny);
      ctx.stroke();
    }
  }

  // 房间节点
  for (const r of rooms) {
    const rx = offsetX + r.gx * step;
    const ry = offsetY + r.gy * step;
    const isCurrent = r.id === mapData.currentRoomId;
    const isVisible =
      showAllLabels ||
      r.visited ||
      r.type === 'boss' ||
      Object.values(rooms[mapData.currentRoomId].neighbors).includes(r.id);
    if (!isVisible) continue;

    ctx.save();
    ctx.fillStyle = r.visited || isCurrent ? ROOM_COLOR[r.type] || '#94a3b8' : 'rgba(30, 41, 59, 0.9)';
    ctx.strokeStyle = isCurrent ? '#ffffff' : ROOM_COLOR[r.type] || '#64748b';
    ctx.lineWidth = isCurrent ? 2.5 : 1.2;
    ctx.globalAlpha = r.visited || isCurrent || r.type === 'boss' ? 1 : 0.65;
    ctx.fillRect(rx - boxW / 2, ry - boxH / 2, boxW, boxH);
    ctx.strokeRect(rx - boxW / 2, ry - boxH / 2, boxW, boxH);

    if (showAllLabels) {
      ctx.fillStyle = r.visited || isCurrent ? '#020617' : '#e2e8f0';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tag =
        r.type === 'start' ? '起' :
        r.type === 'boss' ? 'BOSS' :
        r.type === 'elite' ? '精英' :
        r.type === 'reward' ? '奖' :
        r.type === 'rest' ? '休' : '战';
      ctx.fillText(tag, rx, ry);
    }
    ctx.restore();
  }
}
