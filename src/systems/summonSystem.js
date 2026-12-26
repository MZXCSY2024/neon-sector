import { angleBetween, dist } from '../utils/math.js';

const MAX_SUMMONS = 24;

const SUMMON_META = {
  wolf: { color: '#818cf8', radius: 9, speed: 245, melee: true, cd: 0.45 },
  skeleton: { color: '#cbd5e1', radius: 10, speed: 190, melee: true, cd: 0.55 },
  turret: { color: '#38bdf8', radius: 12, speed: 0, melee: false, cd: 0.65, range: 380 },
  familiar: { color: '#c084fc', radius: 10, speed: 180, melee: false, cd: 0.72, range: 430 },
  golem: { color: '#a78bfa', radius: 18, speed: 125, melee: true, cd: 0.75 },
  scoutDrone: { color: '#22d3ee', radius: 8, speed: 230, melee: false, cd: 0.6, range: 390 },
  defenseDrone: { color: '#60a5fa', radius: 10, speed: 250, melee: true, cd: 0.42 },
  repairDrone: { color: '#34d399', radius: 9, speed: 170, melee: false, cd: 1.5, heal: 5, range: 320 },
  swarmDrone: { color: '#06b6d4', radius: 6, speed: 280, melee: false, cd: 0.5, range: 330 },
  mothership: { color: '#0ea5e9', radius: 20, speed: 45, melee: false, cd: 0.52, range: 460 },
  shadowClone: { color: '#a855f7', radius: 12, speed: 185, melee: false, cd: 0.6, range: 420 },
  natureSpirit: { color: '#4ade80', radius: 9, speed: 195, melee: false, cd: 0.8, heal: 3, range: 380 },
  eatFlower: { color: '#22c55e', radius: 14, speed: 0, melee: true, cd: 0.58 },
};

/**
 * 召唤物与机械无人机系统：支持近战追击、定点炮台、悬浮射手、治疗支援
 */
export class SummonSystem {
  constructor() {
    this.summons = [];
    this.shots = [];
  }

  clear() {
    this.summons.length = 0;
    this.shots.length = 0;
  }

  spawnSummon(cfg) {
    const type = cfg.summonType || 'wolf';
    const meta = SUMMON_META[type] || SUMMON_META.wolf;
    // 同武器数量上限控制
    const sameCount = this.summons.filter((s) => s.weaponId === cfg.weaponId).length;
    const cap = cfg.maxSummons || 4;
    if (sameCount >= cap) {
      const oldest = this.summons.findIndex((s) => s.weaponId === cfg.weaponId);
      if (oldest >= 0) this.summons.splice(oldest, 1);
    }
    if (this.summons.length >= MAX_SUMMONS) {
      this.summons.shift();
    }

    this.summons.push({
      type,
      weaponId: cfg.weaponId,
      x: cfg.x,
      y: cfg.y,
      damage: cfg.damage || 16,
      duration: cfg.duration || 10,
      color: meta.color,
      radius: meta.radius,
      speed: meta.speed,
      melee: meta.melee,
      fireCd: meta.cd,
      fireTimer: 0.15,
      range: meta.range || 340,
      heal: meta.heal || 0,
      orbitAngle: Math.random() * Math.PI * 2,
      status: cfg.status || null,
    });
  }

  update(dt, player, targets, combat, summonMult = 1, fireRateMult = 1) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const sh = this.shots[i];
      sh.life -= dt;
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      if (sh.life <= 0) {
        this.shots.splice(i, 1);
        continue;
      }
      for (let j = 0; j < targets.length; j++) {
        const t = targets[j];
        if (!t.active) continue;
        if (dist(sh.x, sh.y, t.x, t.y) <= (t.radius || 14) + 7) {
          combat.applyPlayerDamage(t, sh.damage, sh.weaponId, { status: sh.status, isSummon: true });
          this.shots.splice(i, 1);
          break;
        }
      }
    }

    for (let i = this.summons.length - 1; i >= 0; i--) {
      const s = this.summons[i];
      s.duration -= dt;
      if (s.duration <= 0) {
        this.summons.splice(i, 1);
        continue;
      }

      s.fireTimer -= dt;
      s.orbitAngle += dt * 1.9;

      // 寻找最近敌人
      let nearest = null;
      let bestD = Infinity;
      for (let j = 0; j < targets.length; j++) {
        const t = targets[j];
        if (!t.active) continue;
        const d = dist(s.x, s.y, t.x, t.y);
        if (d < bestD) {
          bestD = d;
          nearest = t;
        }
      }

      // 移动逻辑
      if (s.speed > 0) {
        if (s.melee && nearest && bestD < 360) {
          const ang = angleBetween(s.x, s.y, nearest.x, nearest.y);
          s.x += Math.cos(ang) * s.speed * dt;
          s.y += Math.sin(ang) * s.speed * dt;
        } else {
          // 围绕玩家伴飞
          const tx = player.x + Math.cos(s.orbitAngle) * (s.type === 'swarmDrone' ? 88 : 66);
          const ty = player.y + Math.sin(s.orbitAngle) * (s.type === 'swarmDrone' ? 88 : 66);
          const ang = angleBetween(s.x, s.y, tx, ty);
          const dP = dist(s.x, s.y, tx, ty);
          if (dP > 8) {
            s.x += Math.cos(ang) * Math.min(s.speed * dt, dP);
            s.y += Math.sin(ang) * Math.min(s.speed * dt, dP);
          }
        }
      }

      // 攻击 / 治疗触发
      if (s.fireTimer <= 0) {
        if (s.heal > 0) {
          player.heal(s.heal);
          s.fireTimer = s.fireCd / Math.max(0.5, fireRateMult);
        }
        if (nearest) {
          const dmg = Math.round(s.damage * summonMult);
          if (s.melee && bestD <= s.radius + (nearest.radius || 14) + 12) {
            combat.applyPlayerDamage(nearest, dmg, s.weaponId, { status: s.status, isSummon: true });
            s.fireTimer = s.fireCd / Math.max(0.5, fireRateMult);
          } else if (!s.melee && bestD <= s.range) {
            const ang = angleBetween(s.x, s.y, nearest.x, nearest.y);
            this.shots.push({
              x: s.x,
              y: s.y,
              vx: Math.cos(ang) * 430,
              vy: Math.sin(ang) * 430,
              damage: dmg,
              color: s.color,
              weaponId: s.weaponId,
              status: s.status,
              life: 1.5,
            });
            s.fireTimer = s.fireCd / Math.max(0.5, fireRateMult);
          }
        }
      }
    }
  }

  render(ctx) {
    for (let i = 0; i < this.shots.length; i++) {
      const sh = this.shots[i];
      ctx.fillStyle = sh.color;
      ctx.beginPath();
      ctx.arc(sh.x, sh.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < this.summons.length; i++) {
      const s = this.summons[i];
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.fillStyle = 'rgba(10, 15, 28, 0.88)';
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2;
      if (s.type === 'turret' || s.type === 'mothership') {
        ctx.fillRect(-s.radius, -s.radius, s.radius * 2, s.radius * 2);
        ctx.strokeRect(-s.radius, -s.radius, s.radius * 2, s.radius * 2);
      } else if (s.type === 'wolf' || s.type === 'scoutDrone' || s.type === 'swarmDrone') {
        ctx.rotate(s.orbitAngle);
        ctx.beginPath();
        ctx.moveTo(s.radius + 2, 0);
        ctx.lineTo(-s.radius, -s.radius * 0.8);
        ctx.lineTo(-s.radius, s.radius * 0.8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, s.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}
