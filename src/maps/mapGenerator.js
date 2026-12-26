import { GAME_CONFIG } from '../data/config.js';
import { createRoom } from './room.js';

const DIRS = [
  { key: 'N', opp: 'S', dx: 0, dy: -1 },
  { key: 'S', opp: 'N', dx: 0, dy: 1 },
  { key: 'W', opp: 'E', dx: -1, dy: 0 },
  { key: 'E', opp: 'W', dx: 1, dy: 0 },
];

/**
 * 程序化生成连通的房间图，并通过 BFS 校验确保 BOSS 房一定可达
 */
export function generateAreaMap(targetCount = GAME_CONFIG.targetRooms) {
  const grid = new Map();
  const rooms = [];
  const keyOf = (x, y) => `${x},${y}`;

  const start = createRoom(0, 0, 0, 'start');
  grid.set(keyOf(0, 0), start);
  rooms.push(start);

  // 随机扩展房间图
  let safety = 0;
  while (rooms.length < targetCount && safety < 200) {
    safety++;
    const base = rooms[Math.floor(Math.random() * rooms.length)];
    const dir = DIRS[Math.floor(Math.random() * DIRS.length)];
    const nx = base.gx + dir.dx;
    const ny = base.gy + dir.dy;
    const k = keyOf(nx, ny);
    if (grid.has(k)) continue;
    const room = createRoom(rooms.length, nx, ny, 'combat');
    grid.set(k, room);
    rooms.push(room);
  }

  // 建立相邻房间门连接
  for (const room of rooms) {
    for (const d of DIRS) {
      const nb = grid.get(keyOf(room.gx + d.dx, room.gy + d.dy));
      if (nb) {
        room.neighbors[d.key] = nb.id;
      }
    }
  }

  // BFS 计算从起点到所有房间的最短距离
  const distMap = new Map();
  const queue = [start.id];
  distMap.set(start.id, 0);
  while (queue.length > 0) {
    const id = queue.shift();
    const curr = rooms[id];
    const cd = distMap.get(id);
    for (const d of DIRS) {
      const nbId = curr.neighbors[d.key];
      if (nbId !== null && !distMap.has(nbId)) {
        distMap.set(nbId, cd + 1);
        queue.push(nbId);
      }
    }
  }

  // 选择最远房间作为 BOSS 房
  let bossRoom = rooms[rooms.length - 1];
  let maxDist = -1;
  for (const r of rooms) {
    if (r.id === start.id) continue;
    const d = distMap.get(r.id) ?? -1;
    if (d > maxDist) {
      maxDist = d;
      bossRoom = r;
    }
  }

  // 分配特殊房间类型（确保互不冲突）
  const assignRoomType = (room, newType) => {
    const fresh = createRoom(room.id, room.gx, room.gy, newType);
    fresh.neighbors = room.neighbors;
    rooms[room.id] = fresh;
  };

  assignRoomType(bossRoom, 'boss');

  const candidates = rooms
    .filter((r) => r.id !== start.id && r.id !== bossRoom.id)
    .sort((a, b) => (distMap.get(b.id) || 0) - (distMap.get(a.id) || 0));

  if (candidates[0]) assignRoomType(candidates[0], 'elite');
  if (candidates[1]) assignRoomType(candidates[1], 'reward');
  if (candidates[2]) assignRoomType(candidates[2], 'rest');

  // 合法性验证：确认起点到 BOSS 连通
  const verified = verifyConnectivity(rooms, start.id, bossRoom.id);
  if (!verified) {
    return generateAreaMap(targetCount);
  }

  return {
    rooms,
    startRoomId: start.id,
    bossRoomId: bossRoom.id,
    currentRoomId: start.id,
  };
}

export function verifyConnectivity(rooms, startId, bossId) {
  const visited = new Set([startId]);
  const queue = [startId];
  while (queue.length > 0) {
    const id = queue.shift();
    const room = rooms[id];
    if (!room) continue;
    for (const dir of ['N', 'S', 'E', 'W']) {
      const nb = room.neighbors[dir];
      if (nb !== null && !visited.has(nb)) {
        visited.add(nb);
        queue.push(nb);
      }
    }
  }
  return visited.size === rooms.length && visited.has(bossId);
}
