import { WEAPONS_DATA } from '../data/weaponsData.js';
import { angleBetween, dist, pointToSegmentDistSq } from '../utils/math.js';
import { ObjectPool } from '../utils/pool.js';

/**
 * 武器自动索敌与执行系统：脉冲激光 / 追踪导弹 / 环绕飞刃
 */
export class WeaponSystem {
  constructor() {
    this.timers = {
      laser: 0,
      homing: 0,
    };
    this.orbitAngle = 0;
    this.bladeCooldowns = new Map();
    this.beams = []; // 瞬时光束特效

    this.missilePool = new ObjectPool(() => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      speed: 350,
      damage: 20,
      splash: 45,
      life: 0,
      target: null,
    }), 80);
  }

  reset() {
    this.timers.laser = 0;
    this.timers.homing = 0;
    this.orbitAngle = 0;
    this.bladeCooldowns.clear();
    this.beams.length = 0;
    this.missilePool.clear();
  }

  update(dt, player, targets, combat) {
    // 激光光束衰减
    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].life -= dt;
      if (this.beams[i].life <= 0) {
        this.beams.splice(i, 1);
      }
    }

    // 环绕飞刃命中冷却递减
    for (const [key, cd] of this.bladeCooldowns.entries()) {
      const next = cd - dt;
      if (next <= 0) this.bladeCooldowns.delete(key);
      else this.bladeCooldowns.set(key, next);
    }

    // 1. 脉冲激光
    const laserLv = player.weapons.laser || 0;
    if (laserLv > 0) {
      const spec = WEAPONS_DATA.laser.levels[laserLv - 1];
      this.timers.laser -= dt;
      if (this.timers.laser <= 0 && targets.length > 0) {
        const fired = this._fireLaser(player, targets, spec, combat);
        if (fired) {
          this.timers.laser = spec.cooldown / player.fireRateMult;
        }
      }
    }

    // 2. 追踪导弹
    const homingLv = player.weapons.homing || 0;
    if (homingLv > 0) {
      const spec = WEAPONS_DATA.homing.levels[homingLv - 1];
      this.timers.homing -= dt;
      if (this.timers.homing <= 0 && targets.length > 0) {
        this._fireHoming(player, targets, spec);
        this.timers.homing = spec.cooldown / player.fireRateMult;
      }
    }

    // 3. 环绕飞刃
    const orbitalLv = player.weapons.orbital || 0;
    if (orbitalLv > 0) {
      const spec = WEAPONS_DATA.orbital.levels[orbitalLv - 1];
      this.orbitAngle += spec.spinSpeed * (0.85 + 0.15 * player.fireRateMult) * dt;
      this._updateOrbitalBlades(player, targets, spec, combat);
    }

    // 更新飞行中的追踪导弹
    this._updateMissiles(dt, targets, combat);
  }

  _pickTargetsByThreat(player, targets, range, count) {
    const inRange = [];
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      if (!t.active) continue;
      const d = dist(player.x, player.y, t.x, t.y);
      if (d <= range) {
        // 优先高威胁 + 较近距离
        const score = (t.threat || 1) * 140 - d * 0.45;
        inRange.push({ target: t, score });
      }
    }
    inRange.sort((a, b) => b.score - a.score);
    return inRange.slice(0, count).map((x) => x.target);
  }

  _pickNearestTargets(player, targets, range, count) {
    const inRange = [];
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      if (!t.active) continue;
      const d = dist(player.x, player.y, t.x, t.y);
      if (d <= range) inRange.push({ target: t, d });
    }
    inRange.sort((a, b) => a.d - b.d);
    return inRange.slice(0, count).map((x) => x.target);
  }

  _fireLaser(player, targets, spec, combat) {
    const chosen = this._pickTargetsByThreat(player, targets, spec.range, spec.count);
    if (chosen.length === 0) return false;

    for (const primary of chosen) {
      const ang = angleBetween(player.x, player.y, primary.x, primary.y);
      const ex = player.x + Math.cos(ang) * spec.range;
      const ey = player.y + Math.sin(ang) * spec.range;

      this.beams.push({
        x1: player.x,
        y1: player.y,
        x2: ex,
        y2: ey,
        width: spec.beamWidth,
        life: 0.14,
        maxLife: 0.14,
        color: WEAPONS_DATA.laser.color,
      });

      // 按距离排序执行穿透命中
      const hitCandidates = [];
      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        if (!t.active) continue;
        const r = (t.radius || 14) + spec.beamWidth + 4;
        const d2 = pointToSegmentDistSq(t.x, t.y, player.x, player.y, ex, ey);
        if (d2 <= r * r) {
          hitCandidates.push({ t, d: dist(player.x, player.y, t.x, t.y) });
        }
      }
      hitCandidates.sort((a, b) => a.d - b.d);

      const maxHits = spec.pierce;
      for (let i = 0; i < Math.min(maxHits, hitCandidates.length); i++) {
        combat.applyPlayerDamage(hitCandidates[i].t, spec.damage, 'laser', {
          knockbackX: Math.cos(ang) * 45,
          knockbackY: Math.sin(ang) * 45,
        });
      }
    }
    return true;
  }

  _fireHoming(player, targets, spec) {
    const chosen = this._pickNearestTargets(player, targets, spec.range, spec.count);
    if (chosen.length === 0) return;

    for (let i = 0; i < spec.count; i++) {
      const t = chosen[i % chosen.length];
      const baseAngle = angleBetween(player.x, player.y, t.x, t.y);
      const spread = (i - (spec.count - 1) / 2) * 0.35;
      const m = this.missilePool.acquire();
      m.x = player.x + Math.cos(baseAngle + spread) * 14;
      m.y = player.y + Math.sin(baseAngle + spread) * 14;
      m.vx = Math.cos(baseAngle + spread) * spec.speed;
      m.vy = Math.sin(baseAngle + spread) * spec.speed;
      m.speed = spec.speed;
      m.damage = spec.damage;
      m.splash = spec.splash;
      m.life = 2.4;
      m.target = t;
    }
  }

  _updateMissiles(dt, targets, combat) {
    this.missilePool.forEachActive((m) => {
      m.life -= dt;
      if (m.life <= 0) {
        this.missilePool.release(m);
        return;
      }

      // 如果原目标已死亡，重新寻找最近目标
      if (!m.target || !m.target.active) {
        let best = null;
        let bestD = Infinity;
        for (let i = 0; i < targets.length; i++) {
          const t = targets[i];
          if (!t.active) continue;
          const d = dist(m.x, m.y, t.x, t.y);
          if (d < bestD) {
            bestD = d;
            best = t;
          }
        }
        m.target = best;
      }

      if (m.target && m.target.active) {
        const desired = angleBetween(m.x, m.y, m.target.x, m.target.y);
        const curr = Math.atan2(m.vy, m.vx);
        let diff = desired - curr;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const turnRate = 6.2 * dt;
        const nextAng = curr + Math.max(-turnRate, Math.min(turnRate, diff));
        m.vx = Math.cos(nextAng) * m.speed;
        m.vy = Math.sin(nextAng) * m.speed;
      }

      m.x += m.vx * dt;
      m.y += m.vy * dt;

      // 命中检测
      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        if (!t.active) continue;
        const hitR = (t.radius || 14) + 9;
        if (dist(m.x, m.y, t.x, t.y) <= hitR) {
          combat.spawnBurst(m.x, m.y, '#a855f7', 6);
          // 范围溅射
          for (let j = 0; j < targets.length; j++) {
            const other = targets[j];
            if (!other.active) continue;
            if (dist(m.x, m.y, other.x, other.y) <= m.splash + (other.radius || 14)) {
              const ang = angleBetween(m.x, m.y, other.x, other.y);
              combat.applyPlayerDamage(other, m.damage, 'homing', {
                knockbackX: Math.cos(ang) * 70,
                knockbackY: Math.sin(ang) * 70,
              });
            }
          }
          this.missilePool.release(m);
          break;
        }
      }
    });
  }

  _updateOrbitalBlades(player, targets, spec, combat) {
    for (let b = 0; b < spec.count; b++) {
      const ang = this.orbitAngle + (b * Math.PI * 2) / spec.count;
      const bx = player.x + Math.cos(ang) * spec.orbitRadius;
      const by = player.y + Math.sin(ang) * spec.orbitRadius;

      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        if (!t.active) continue;
        const hitR = spec.bladeRadius + (t.radius || 14);
        if (dist(bx, by, t.x, t.y) <= hitR) {
          const key = `${t.uid}`;
          if (!this.bladeCooldowns.has(key)) {
            this.bladeCooldowns.set(key, spec.cooldown);
            const pushAng = angleBetween(player.x, player.y, t.x, t.y);
            combat.applyPlayerDamage(t, spec.damage, 'orbital', {
              knockbackX: Math.cos(pushAng) * spec.knockback,
              knockbackY: Math.sin(pushAng) * spec.knockback,
            });
          }
        }
      }
    }
  }

  render(ctx, player, highQuality) {
    // 1. 脉冲激光束
    for (let i = 0; i < this.beams.length; i++) {
      const b = this.beams[i];
      const alpha = Math.max(0, b.life / b.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (highQuality) {
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 14;
      }
      ctx.strokeStyle = b.color;
      ctx.lineWidth = b.width * (0.6 + 0.6 * alpha);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();

      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = Math.max(1.5, b.width * 0.35);
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. 追踪导弹
    this.missilePool.forEachActive((m) => {
      const ang = Math.atan2(m.vy, m.vx);
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(ang);
      if (highQuality) {
        ctx.shadowColor = '#a855f7';
        ctx.shadowBlur = 10;
      }
      ctx.fillStyle = '#c084fc';
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(-7, -4.5);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-7, 4.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });

    // 3. 环绕飞刃
    const orbitalLv = player.weapons.orbital || 0;
    if (orbitalLv > 0) {
      const spec = WEAPONS_DATA.orbital.levels[orbitalLv - 1];
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(player.x, player.y, spec.orbitRadius, 0, Math.PI * 2);
      ctx.stroke();

      for (let b = 0; b < spec.count; b++) {
        const ang = this.orbitAngle + (b * Math.PI * 2) / spec.count;
        const bx = player.x + Math.cos(ang) * spec.orbitRadius;
        const by = player.y + Math.sin(ang) * spec.orbitRadius;
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(ang + Math.PI / 2);
        if (highQuality) {
          ctx.shadowColor = '#38bdf8';
          ctx.shadowBlur = 12;
        }
        ctx.fillStyle = '#0c4a6e';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -spec.bladeRadius);
        ctx.lineTo(spec.bladeRadius * 0.65, 0);
        ctx.lineTo(0, spec.bladeRadius);
        ctx.lineTo(-spec.bladeRadius * 0.65, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }
  }
}
