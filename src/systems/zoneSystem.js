import { angleBetween, dist } from '../utils/math.js';

const MAX_ZONES = 32;

const ZONE_STYLE = {
  fire: { fill: 'rgba(249, 115, 22, 0.22)', stroke: '#f97316' },
  poison: { fill: 'rgba(34, 197, 94, 0.20)', stroke: '#22c55e' },
  vine: { fill: 'rgba(74, 222, 128, 0.18)', stroke: '#4ade80' },
  blood: { fill: 'rgba(225, 29, 72, 0.22)', stroke: '#e11d48' },
  laserGrid: { fill: 'rgba(34, 211, 238, 0.14)', stroke: '#22d3ee' },
  gravity: { fill: 'rgba(124, 58, 237, 0.20)', stroke: '#8b5cf6' },
  blackhole: { fill: 'rgba(88, 28, 135, 0.36)', stroke: '#a855f7' },
  slowTime: { fill: 'rgba(251, 191, 36, 0.16)', stroke: '#fbbf24' },
  holyCross: { fill: 'rgba(253, 224, 71, 0.20)', stroke: '#fde047' },
  thunderCloud: { fill: 'rgba(192, 132, 252, 0.18)', stroke: '#c084fc' },
  iceWall: { fill: 'rgba(56, 189, 248, 0.22)', stroke: '#38bdf8' },
  worldTree: { fill: 'rgba(74, 222, 128, 0.18)', stroke: '#10b981' },
  mine: { fill: 'rgba(251, 146, 60, 0.22)', stroke: '#fb923c' },
  frostMine: { fill: 'rgba(56, 189, 248, 0.22)', stroke: '#38bdf8' },
  timeBomb: { fill: 'rgba(244, 63, 94, 0.22)', stroke: '#f43f5e' },
  timeRift: { fill: 'rgba(251, 191, 36, 0.22)', stroke: '#fbbf24' },
};

/**
 * 持续地面区域与地雷/延迟爆炸系统（含上限保护确保 iPad 流畅）
 */
export class ZoneSystem {
  constructor() {
    this.zones = [];
  }

  clear() {
    this.zones.length = 0;
  }

  spawnZone(cfg) {
    if (this.zones.length >= MAX_ZONES) {
      this.zones.shift();
    }
    this.zones.push({
      zoneType: cfg.zoneType || 'fire',
      weaponId: cfg.weaponId || 'unknown',
      x: cfg.x,
      y: cfg.y,
      radius: cfg.radius || 80,
      triggerRadius: cfg.triggerRadius || 42,
      damage: cfg.damage || 12,
      duration: cfg.duration || 3.5,
      maxDuration: cfg.duration || 3.5,
      tickTimer: 0.05,
      tickInterval: cfg.tickInterval || 0.42,
      status: cfg.status || null,
      pull: cfg.pull || 0,
      lifesteal: cfg.lifesteal || 0,
      healTick: cfg.healTick || 0,
      isMine: !!cfg.isMine,
      detonateOnEnd: !!cfg.detonateOnEnd,
    });
  }

  update(dt, player, targets, combat, hasSynergy) {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.duration -= dt;

      // 感应地雷逻辑
      if (z.isMine) {
        let triggered = false;
        for (let j = 0; j < targets.length; j++) {
          const t = targets[j];
          if (!t.active) continue;
          if (dist(z.x, z.y, t.x, t.y) <= z.triggerRadius + (t.radius || 14)) {
            triggered = true;
            break;
          }
        }
        if (triggered) {
          this._explodeZone(z, targets, combat);
          this.zones.splice(i, 1);
          continue;
        }
        if (z.duration <= 0) {
          this.zones.splice(i, 1);
        }
        continue;
      }

      // 定时炸弹 / 时间裂缝结束引爆
      if (z.detonateOnEnd && z.duration <= 0) {
        this._explodeZone(z, targets, combat);
        this.zones.splice(i, 1);
        continue;
      }

      if (z.duration <= 0) {
        this.zones.splice(i, 1);
        continue;
      }

      // 重力持续吸附
      if (z.pull > 0) {
        for (let j = 0; j < targets.length; j++) {
          const t = targets[j];
          if (!t.active) continue;
          const d = dist(z.x, z.y, t.x, t.y);
          if (d <= z.radius + 35 && d > 8) {
            const ang = angleBetween(t.x, t.y, z.x, z.y);
            const force = t.isBoss ? z.pull * 0.16 : z.pull;
            t.x += Math.cos(ang) * force * dt;
            t.y += Math.sin(ang) * force * dt;
            if (hasSynergy && hasSynergy('gravity_slow')) {
              combat.statusSystem.apply(t, 'slow', 0.5, 1, null);
            }
          }
        }
      }

      // 周期性伤害/状态/治疗跳字
      if (!z.detonateOnEnd) {
        z.tickTimer -= dt;
        if (z.tickTimer <= 0) {
          z.tickTimer = z.tickInterval;
          if (z.healTick > 0 && dist(z.x, z.y, player.x, player.y) <= z.radius + player.radius) {
            player.heal(z.healTick);
          }
          for (let j = 0; j < targets.length; j++) {
            const t = targets[j];
            if (!t.active) continue;
            if (dist(z.x, z.y, t.x, t.y) <= z.radius + (t.radius || 14)) {
              combat.applyPlayerDamage(t, z.damage, z.weaponId, {
                status: z.status,
                lifesteal: z.lifesteal,
              });
            }
          }
        }
      }
    }
  }

  _explodeZone(z, targets, combat) {
    const st = ZONE_STYLE[z.zoneType] || ZONE_STYLE.fire;
    combat.spawnBurst(z.x, z.y, st.stroke, 12);
    for (let j = 0; j < targets.length; j++) {
      const t = targets[j];
      if (!t.active) continue;
      if (dist(z.x, z.y, t.x, t.y) <= z.radius + (t.radius || 14)) {
        combat.applyPlayerDamage(t, z.damage, z.weaponId, { status: z.status });
      }
    }
  }

  render(ctx) {
    for (let i = 0; i < this.zones.length; i++) {
      const z = this.zones[i];
      const st = ZONE_STYLE[z.zoneType] || ZONE_STYLE.fire;
      const alpha = Math.min(1, z.duration / 0.8);

      ctx.save();
      ctx.globalAlpha = Math.max(0.2, alpha);
      if (z.isMine) {
        ctx.fillStyle = st.fill;
        ctx.strokeStyle = st.stroke;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(z.x, z.y, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.triggerRadius, 0, Math.PI * 2);
        ctx.stroke();
      } else if (z.detonateOnEnd) {
        const prog = 1 - Math.max(0, z.duration / z.maxDuration);
        ctx.fillStyle = st.fill;
        ctx.strokeStyle = st.stroke;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius * prog, 0, Math.PI * 2);
        ctx.stroke();
      } else if (z.zoneType === 'holyCross') {
        ctx.fillStyle = st.fill;
        ctx.strokeStyle = st.stroke;
        ctx.lineWidth = 2;
        ctx.fillRect(z.x - z.radius, z.y - 24, z.radius * 2, 48);
        ctx.fillRect(z.x - 24, z.y - z.radius, 48, z.radius * 2);
        ctx.strokeRect(z.x - z.radius, z.y - 24, z.radius * 2, 48);
      } else if (z.zoneType === 'laserGrid') {
        ctx.fillStyle = st.fill;
        ctx.strokeStyle = st.stroke;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(z.x - z.radius * 0.7, z.y - z.radius * 0.7);
        ctx.lineTo(z.x + z.radius * 0.7, z.y + z.radius * 0.7);
        ctx.moveTo(z.x + z.radius * 0.7, z.y - z.radius * 0.7);
        ctx.lineTo(z.x - z.radius * 0.7, z.y + z.radius * 0.7);
        ctx.stroke();
      } else {
        ctx.fillStyle = st.fill;
        ctx.strokeStyle = st.stroke;
        ctx.lineWidth = z.zoneType === 'blackhole' ? 3 : 2;
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (z.zoneType === 'blackhole') {
          ctx.fillStyle = '#03010a';
          ctx.beginPath();
          ctx.arc(z.x, z.y, Math.max(12, z.radius * 0.25), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }
}
