import { WEAPONS_MAP } from '../data/weapons100.js';
import { angleBetween, clamp, dist, pointToSegmentDistSq } from '../utils/math.js';
import { ObjectPool } from '../utils/pool.js';

const MAX_BEAMS = 40;
const MAX_SLASHES = 24;
const MAX_NOVAS = 20;
const MAX_DELAYED = 32;

/**
 * 通用 100 武器行为引擎
 * 通过原型（archetype）+ 武器配置（specialEffect）驱动全部 100 把独立武器
 * 支持：projectile, burst, homing, beam, prismBeam, orbit, arcSlash, chain, zone, mine,
 *       summon, gravity, nova, execute, meteor, chaos, timeCopy, shield, swordRain, satSweep
 */
export class WeaponSystem {
  constructor() {
    this.timers = {};
    this.orbitAngle = 0;
    this.satAngle = 0;
    this.orbitCooldowns = new Map();
    this.beams = [];
    this.slashes = [];
    this.novas = [];
    this.delayedActions = [];

    this.projPool = new ObjectPool(() => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      speed: 400,
      damage: 16,
      radius: 5,
      color: '#22d3ee',
      weaponId: 'las_pointer',
      life: 0,
      pierceLeft: 1,
      hitIds: new Set(),
      homing: false,
      target: null,
      splash: 0,
      status: null,
      leaveZone: null,
      zoneDur: 2.5,
      chainBlast: false,
      lifesteal: 0,
      critOverride: null,
    }), 240);
  }

  reset() {
    this.timers = {};
    this.orbitAngle = 0;
    this.satAngle = 0;
    this.orbitCooldowns.clear();
    this.beams.length = 0;
    this.slashes.length = 0;
    this.novas.length = 0;
    this.delayedActions.length = 0;
    this.projPool.clear();
  }

  update(dt, player, targets, combat, zoneSystem, summonSystem, schoolMods = null) {
    this.orbitAngle += dt * 3.1 * (0.85 + 0.15 * player.fireRateMult);
    this.satAngle += dt * 2.2;

    // 特效衰减
    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].life -= dt;
      if (this.beams[i].life <= 0) this.beams.splice(i, 1);
    }
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].life -= dt;
      if (this.slashes[i].life <= 0) this.slashes.splice(i, 1);
    }
    for (let i = this.novas.length - 1; i >= 0; i--) {
      this.novas[i].life -= dt;
      if (this.novas[i].life <= 0) this.novas.splice(i, 1);
    }
    for (let i = this.delayedActions.length - 1; i >= 0; i--) {
      this.delayedActions[i].delay -= dt;
      if (this.delayedActions[i].delay <= 0) {
        const fn = this.delayedActions.splice(i, 1)[0].fn;
        fn();
      }
    }
    for (const [k, cd] of this.orbitCooldowns.entries()) {
      const n = cd - dt;
      if (n <= 0) this.orbitCooldowns.delete(k);
      else this.orbitCooldowns.set(k, n);
    }

    const effCdr = clamp(player.cdr + (schoolMods?.cdr || 0), 0, 0.65);
    const effRate = player.fireRateMult + (schoolMods?.fireRateMult || 0);

    // 驱动玩家持有的所有武器
    for (const [weaponId, lv] of Object.entries(player.weapons || {})) {
      if (lv <= 0) continue;
      const def = WEAPONS_MAP[weaponId];
      if (!def) continue;
      const spec = this._resolveSpec(def, lv, player, schoolMods);

      if (def.archetype === 'orbit') {
        this._updateOrbit(def, spec, player, targets, combat);
        continue;
      }

      this.timers[weaponId] = (this.timers[weaponId] ?? 0) - dt;
      if (this.timers[weaponId] <= 0) {
        const canFireNoTarget =
          def.archetype === 'mine' ||
          def.archetype === 'shield' ||
          def.archetype === 'summon' ||
          def.archetype === 'zone';
        if (targets.length > 0 || canFireNoTarget) {
          this.fireWeapon(def, spec, player, targets, combat, zoneSystem, summonSystem, schoolMods);
          const cd = Math.max(0.12, (spec.cooldown / Math.max(0.4, effRate)) * (1 - effCdr));
          this.timers[weaponId] = cd;
        } else {
          this.timers[weaponId] = 0.08;
        }
      }
    }

    this._updateProjectiles(dt, targets, combat, zoneSystem);
  }

  _resolveSpec(def, lv, player, schoolMods) {
    const base = def.upgradeLevels[Math.min(def.upgradeLevels.length - 1, Math.max(0, lv - 1))];
    const evolved = player.isWeaponEvolved(def.id);
    const evo = def.evolution || {};
    const areaMult = player.areaMult + (schoolMods?.areaMult || 0) + (evolved ? evo.extraArea || 0.25 : 0);
    const rangeMult = player.rangeMult + (schoolMods?.rangeMult || 0);
    return {
      ...base,
      damage: Math.round(base.damage * (evolved ? evo.bonusMult || 1.48 : 1)),
      count: base.count + (schoolMods?.projCountBonus || 0) + (evolved ? evo.extraCount || 1 : 0),
      pierce: base.pierce + (schoolMods?.pierceBonus || 0),
      range: Math.round(base.range * rangeMult),
      speed: Math.round(base.speed * (player.projSpeedMult + (schoolMods?.projSpeedMult || 0))),
      area: base.area * areaMult,
      evolved,
    };
  }

  /**
   * 对外公开的武器触发入口（供主循环及自动化测试套件直接调用）
   */
  fireWeapon(def, spec, player, targets, combat, zoneSystem, summonSystem, schoolMods = null) {
    const sp = def.specialEffect || {};
    if (sp.hpCost && player.hp > sp.hpCost + 8) {
      player.hp -= sp.hpCost;
    }

    const pickTarget = (lowHp = false) => {
      if (targets.length === 0) return null;
      let best = null;
      let bestScore = -Infinity;
      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        if (!t.active) continue;
        const d = dist(player.x, player.y, t.x, t.y);
        if (d > spec.range * 1.15) continue;
        const score = lowHp
          ? (1 - t.hp / Math.max(1, t.maxHp)) * 400 - d * 0.25
          : (t.threat || 1) * 90 - d * 0.45;
        if (score > bestScore) {
          bestScore = score;
          best = t;
        }
      }
      return best;
    };

    switch (def.archetype) {
      case 'projectile':
      case 'burst':
      case 'homing': {
        const t = pickTarget(!!sp.targetLowHp);
        const baseAng = t ? angleBetween(player.x, player.y, t.x, t.y) : player.facing;
        const cnt = Math.min(10, Math.max(1, spec.count));
        const spread = def.archetype === 'burst' ? (sp.spread || 0.65) : cnt > 1 ? 0.22 * (cnt - 1) : 0;
        for (let i = 0; i < cnt; i++) {
          const offset = cnt > 1 ? -spread / 2 + (spread * i) / (cnt - 1) : 0;
          const p = this.projPool.acquire();
          p.x = player.x + Math.cos(baseAng + offset) * 14;
          p.y = player.y + Math.sin(baseAng + offset) * 14;
          p.vx = Math.cos(baseAng + offset) * spec.speed;
          p.vy = Math.sin(baseAng + offset) * spec.speed;
          p.speed = spec.speed;
          p.damage = spec.damage;
          p.radius = sp.splash ? 7 : 5;
          p.color = def.color;
          p.weaponId = def.id;
          p.life = Math.max(0.7, spec.range / Math.max(120, spec.speed) + 0.3);
          p.pierceLeft = spec.pierce;
          p.hitIds.clear();
          p.homing = def.archetype === 'homing';
          p.target = t;
          p.splash = (sp.splash || 0) * spec.area;
          p.status = def.statusEffect;
          p.leaveZone = sp.leaveZone || null;
          p.zoneDur = sp.zoneDur || 2.8;
          p.chainBlast = !!sp.chainBlast;
          p.lifesteal = sp.lifesteal || 0;
          p.critOverride = null;
        }
        break;
      }

      case 'beam':
      case 'prismBeam':
      case 'satSweep': {
        const cnt = Math.min(5, Math.max(1, def.archetype === 'satSweep' ? spec.count : Math.ceil(spec.count * 0.6)));
        for (let i = 0; i < cnt; i++) {
          const t = targets.length > 0 ? pickTarget(false) : null;
          const ang =
            def.archetype === 'satSweep'
              ? this.satAngle + (i * Math.PI * 2) / cnt
              : t
              ? angleBetween(player.x, player.y, t.x, t.y) + (i - (cnt - 1) / 2) * 0.14
              : player.facing;
          this._emitBeam(def, spec, player.x, player.y, ang, targets, combat, schoolMods, true);
        }
        break;
      }

      case 'arcSlash': {
        const t = pickTarget(false);
        const ang = t ? angleBetween(player.x, player.y, t.x, t.y) : player.facing;
        const r = (sp.radius || 150) * spec.area;
        const arc = sp.arc || 1.8;
        if (this.slashes.length < MAX_SLASHES) {
          this.slashes.push({ x: player.x, y: player.y, angle: ang, arc, radius: r, color: def.color, life: 0.2, maxLife: 0.2 });
        }
        for (let i = 0; i < targets.length; i++) {
          const e = targets[i];
          if (!e.active) continue;
          const d = dist(player.x, player.y, e.x, e.y);
          if (d <= r + (e.radius || 14)) {
            let diff = angleBetween(player.x, player.y, e.x, e.y) - ang;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            if (Math.abs(diff) <= arc / 2 + 0.15) {
              combat.applyPlayerDamage(e, spec.damage, def.id, {
                status: def.statusEffect,
                lifesteal: sp.lifesteal || 0,
                critOverride: sp.randomCrit ? Math.random() : null,
                soulGain: !!sp.soulGain,
                knockbackX: Math.cos(ang) * 90,
                knockbackY: Math.sin(ang) * 90,
              });
            }
          }
        }
        break;
      }

      case 'chain': {
        const first = pickTarget(false);
        if (!first) return;
        const jumps = Math.min(10, (sp.chains || 4) + Math.floor(spec.count * 0.5));
        this._emitChain(def, spec, player.x, player.y, first, jumps, targets, combat);
        break;
      }

      case 'nova':
      case 'shield': {
        const r = (sp.radius || 175) * spec.area;
        if (def.archetype === 'shield' && sp.shieldRestore) {
          player.restoreShield(sp.shieldRestore, schoolMods);
        }
        if (sp.clearBullets) {
          combat.clearEnemyBulletsInRadius(player.x, player.y, r);
        }
        const status = sp.randomElement
          ? ['burn', 'freeze', 'shock', 'poison'][Math.floor(Math.random() * 4)]
          : def.statusEffect;
        if (this.novas.length < MAX_NOVAS) {
          this.novas.push({ x: player.x, y: player.y, radius: r, color: def.color, life: 0.28, maxLife: 0.28 });
        }
        for (let i = 0; i < targets.length; i++) {
          const e = targets[i];
          if (!e.active) continue;
          if (dist(player.x, player.y, e.x, e.y) <= r + (e.radius || 14)) {
            const ang = angleBetween(player.x, player.y, e.x, e.y);
            combat.applyPlayerDamage(e, spec.damage, def.id, {
              status,
              knockbackX: Math.cos(ang) * (sp.knockback || 70),
              knockbackY: Math.sin(ang) * (sp.knockback || 70),
            });
          }
        }
        break;
      }

      case 'zone':
      case 'gravity':
      case 'mine': {
        const t = pickTarget(false);
        const tx = def.archetype === 'mine' ? player.x + (Math.random() - 0.5) * 44 : t ? t.x : player.x;
        const ty = def.archetype === 'mine' ? player.y + (Math.random() - 0.5) * 44 : t ? t.y : player.y;
        zoneSystem.spawnZone({
          zoneType: sp.zoneType || (def.archetype === 'gravity' ? 'gravity' : 'fire'),
          weaponId: def.id,
          x: tx,
          y: ty,
          radius: (sp.radius || 95) * spec.area,
          triggerRadius: sp.triggerRadius || 46,
          damage: spec.damage,
          duration: spec.duration || def.duration || 4.0,
          status: def.statusEffect,
          pull: sp.pull || 0,
          lifesteal: sp.lifesteal || 0,
          healTick: sp.healTick || 0,
          isMine: def.archetype === 'mine' && sp.zoneType !== 'timeBomb' && sp.zoneType !== 'timeRift',
          detonateOnEnd: sp.zoneType === 'timeBomb' || sp.zoneType === 'timeRift',
        });
        break;
      }

      case 'summon': {
        const cnt = Math.min(3, Math.max(1, spec.count));
        for (let i = 0; i < cnt; i++) {
          const ang = Math.random() * Math.PI * 2;
          summonSystem.spawnSummon({
            weaponId: def.id,
            summonType: sp.summonType || 'wolf',
            maxSummons: (sp.maxSummons || 4) + (spec.evolved ? 2 : 0),
            x: player.x + Math.cos(ang) * 42,
            y: player.y + Math.sin(ang) * 42,
            damage: spec.damage,
            duration: spec.duration || 10,
            status: def.statusEffect,
          });
        }
        break;
      }

      case 'execute': {
        const cnt = Math.min(6, Math.max(1, spec.count));
        const sorted = targets
          .filter((e) => e.active && dist(player.x, player.y, e.x, e.y) <= spec.range)
          .sort((a, b) => a.hp / Math.max(1, a.maxHp) - b.hp / Math.max(1, b.maxHp))
          .slice(0, cnt);
        for (const t of sorted) {
          const low = t.hp / Math.max(1, t.maxHp) < 0.45;
          const mult = low ? sp.executeMult || 1.75 : 1;
          combat.spawnBurst(t.x, t.y, def.color, 10);
          combat.applyPlayerDamage(t, Math.round(spec.damage * mult), def.id, {
            status: def.statusEffect,
            critOverride: low ? 1 : null,
          });
        }
        break;
      }

      case 'meteor':
      case 'swordRain': {
        const cnt = Math.min(10, def.archetype === 'swordRain' ? spec.count : Math.max(1, Math.ceil(spec.count * 0.5)));
        const r = (sp.radius || (def.archetype === 'swordRain' ? 68 : 135)) * spec.area;
        for (let i = 0; i < cnt; i++) {
          const t = targets.length > 0 ? targets[Math.floor(Math.random() * targets.length)] : null;
          if (!t) break;
          const x = t.x + (Math.random() - 0.5) * 40;
          const y = t.y + (Math.random() - 0.5) * 40;
          if (sp.pullFirst) {
            for (let j = 0; j < targets.length; j++) {
              const e = targets[j];
              if (e.active && dist(x, y, e.x, e.y) < r * 1.4 && !e.isBoss) {
                const a = angleBetween(e.x, e.y, x, y);
                e.x += Math.cos(a) * 32;
                e.y += Math.sin(a) * 32;
              }
            }
          }
          if (this.novas.length < MAX_NOVAS) {
            this.novas.push({ x, y, radius: r, color: def.color, life: 0.3, maxLife: 0.3 });
          }
          const soulBonus = sp.soulScale ? 1 + Math.min(1.5, player.souls * 0.04) : 1;
          for (let j = 0; j < targets.length; j++) {
            const e = targets[j];
            if (!e.active) continue;
            if (dist(x, y, e.x, e.y) <= r + (e.radius || 14)) {
              const eliteMult = sp.eliteBonus && (e.isElite || e.isBoss) ? sp.eliteBonus : 1;
              combat.applyPlayerDamage(e, Math.round(spec.damage * soulBonus * eliteMult), def.id, {
                status: def.statusEffect,
              });
            }
          }
        }
        break;
      }

      case 'timeCopy': {
        const t = pickTarget(false);
        const r = 175 * spec.area;
        const cx = t ? t.x : player.x;
        const cy = t ? t.y : player.y;
        const trigger = () => {
          if (this.novas.length < MAX_NOVAS) {
            this.novas.push({ x: cx, y: cy, radius: r, color: def.color, life: 0.25, maxLife: 0.25 });
          }
          for (let j = 0; j < targets.length; j++) {
            const e = targets[j];
            if (e.active && dist(cx, cy, e.x, e.y) <= r + (e.radius || 14)) {
              combat.applyPlayerDamage(e, spec.damage, def.id, { status: def.statusEffect });
            }
          }
        };
        trigger();
        if (this.delayedActions.length < MAX_DELAYED) {
          this.delayedActions.push({ delay: sp.echoDelay || 0.4, fn: trigger });
        }
        break;
      }

      case 'chaos': {
        if (sp.copyOwned) {
          const ownedIds = Object.keys(player.weapons).filter((id) => id !== def.id);
          if (ownedIds.length > 0) {
            const rid = ownedIds[Math.floor(Math.random() * ownedIds.length)];
            const other = WEAPONS_MAP[rid];
            if (other && other.archetype !== 'orbit') {
              const otherSpec = this._resolveSpec(other, player.weapons[rid], player, schoolMods);
              this.fireWeapon(other, otherSpec, player, targets, combat, zoneSystem, summonSystem, schoolMods);
              break;
            }
          }
        }
        // 随机触发：新星 / 连锁 / 射线
        const roll = Math.random();
        if (roll < 0.34) {
          const t = pickTarget(false);
          if (t) this._emitChain(def, spec, player.x, player.y, t, 4, targets, combat);
        } else if (roll < 0.67) {
          const ang = targets[0] ? angleBetween(player.x, player.y, targets[0].x, targets[0].y) : player.facing;
          this._emitBeam(def, spec, player.x, player.y, ang, targets, combat, schoolMods, false);
        } else {
          if (this.novas.length < MAX_NOVAS) {
            this.novas.push({ x: player.x, y: player.y, radius: 175 * spec.area, color: def.color, life: 0.25, maxLife: 0.25 });
          }
          for (const e of targets) {
            if (e.active && dist(player.x, player.y, e.x, e.y) <= 175 * spec.area) {
              combat.applyPlayerDamage(e, spec.damage, def.id, { status: 'burn' });
            }
          }
        }
        break;
      }

      default:
        break;
    }
  }

  _emitBeam(def, spec, sx, sy, ang, targets, combat, schoolMods, allowEcho = false) {
    const sp = def.specialEffect || {};
    const ex = sx + Math.cos(ang) * spec.range;
    const ey = sy + Math.sin(ang) * spec.range;
    const width = (sp.beamWidth || 5) + (spec.evolved ? 2 : 0);

    if (this.beams.length < MAX_BEAMS) {
      this.beams.push({ x1: sx, y1: sy, x2: ex, y2: ey, width, color: def.color, life: 0.14, maxLife: 0.14 });
    }

    const hits = [];
    for (let i = 0; i < targets.length; i++) {
      const e = targets[i];
      if (!e.active) continue;
      const r = (e.radius || 14) + width + 4;
      if (pointToSegmentDistSq(e.x, e.y, sx, sy, ex, ey) <= r * r) {
        hits.push({ e, d: dist(sx, sy, e.x, e.y) });
      }
    }
    hits.sort((a, b) => a.d - b.d);

    const maxH = Math.min(spec.pierce, hits.length);
    for (let i = 0; i < maxH; i++) {
      const e = hits[i].e;
      const eliteMult = sp.eliteBonus && (e.isElite || e.isBoss) ? sp.eliteBonus : 1;
      combat.applyPlayerDamage(e, Math.round(spec.damage * eliteMult), def.id, {
        status: def.statusEffect,
      });
      // 棱镜反射分裂
      if (def.archetype === 'prismBeam' && i === 0 && sp.splitCount) {
        for (let s = 0; s < sp.splitCount; s++) {
          const splitAng = ang + (s % 2 === 0 ? 0.55 : -0.55);
          this._emitBeam({ ...def, archetype: 'beam' }, { ...spec, range: spec.range * 0.55, damage: Math.round(spec.damage * 0.65) }, e.x, e.y, splitAng, targets, combat, schoolMods, false);
        }
      }
    }

    // 跨流派联动：时间操控 + 激光科技 = 延迟二次回响激光
    if (allowEcho && combat.game.schoolSystem?.hasSynergy('time_laser_echo') && Math.random() < 0.3 && this.delayedActions.length < MAX_DELAYED) {
      this.delayedActions.push({
        delay: 0.35,
        fn: () => this._emitBeam(def, { ...spec, damage: Math.round(spec.damage * 0.72) }, sx, sy, ang, targets, combat, schoolMods, false),
      });
    }
  }

  _emitChain(def, spec, sx, sy, startTarget, jumps, targets, combat) {
    const visited = new Set();
    let curr = startTarget;
    let px = sx;
    let py = sy;
    for (let step = 0; step < jumps && curr; step++) {
      visited.add(curr);
      if (this.beams.length < MAX_BEAMS) {
        this.beams.push({ x1: px, y1: py, x2: curr.x, y2: curr.y, width: 3.5, color: def.color, life: 0.14, maxLife: 0.14 });
      }
      combat.applyPlayerDamage(curr, spec.damage, def.id, {
        status: def.statusEffect,
        lifesteal: def.specialEffect?.lifesteal || 0,
      });
      px = curr.x;
      py = curr.y;

      let next = null;
      let bestD = 240;
      for (let i = 0; i < targets.length; i++) {
        const cand = targets[i];
        if (!cand.active || visited.has(cand)) continue;
        const d = dist(px, py, cand.x, cand.y);
        if (d < bestD) {
          bestD = d;
          next = cand;
        }
      }
      curr = next;
    }
  }

  _updateOrbit(def, spec, player, targets, combat) {
    const sp = def.specialEffect || {};
    const cnt = Math.min(8, Math.max(1, spec.count));
    const orbitR = (sp.orbitRadius || 84) * Math.min(1.5, spec.area);
    const elems = ['burn', 'freeze', 'shock'];
    for (let i = 0; i < cnt; i++) {
      const ang = this.orbitAngle * (sp.spinSpeed ? sp.spinSpeed / 3 : 1) + (i * Math.PI * 2) / cnt;
      const bx = player.x + Math.cos(ang) * orbitR;
      const by = player.y + Math.sin(ang) * orbitR;
      for (let j = 0; j < targets.length; j++) {
        const t = targets[j];
        if (!t.active) continue;
        if (dist(bx, by, t.x, t.y) <= (t.radius || 14) + 15) {
          const key = `${def.id}:${t.uid}`;
          if (!this.orbitCooldowns.has(key)) {
            this.orbitCooldowns.set(key, Math.max(0.18, spec.cooldown));
            const push = angleBetween(player.x, player.y, t.x, t.y);
            combat.applyPlayerDamage(t, spec.damage, def.id, {
              status: sp.multiElement ? elems[i % 3] : def.statusEffect,
              knockbackX: Math.cos(push) * (sp.knockback || 95),
              knockbackY: Math.sin(push) * (sp.knockback || 95),
            });
          }
        }
      }
    }
  }

  _updateProjectiles(dt, targets, combat, zoneSystem) {
    this.projPool.forEachActive((p) => {
      p.life -= dt;
      if (p.life <= 0) {
        this.projPool.release(p);
        return;
      }

      if (p.homing) {
        if (!p.target || !p.target.active) {
          let best = null;
          let bestD = Infinity;
          for (let i = 0; i < targets.length; i++) {
            const t = targets[i];
            if (!t.active) continue;
            const d = dist(p.x, p.y, t.x, t.y);
            if (d < bestD) { bestD = d; best = t; }
          }
          p.target = best;
        }
        if (p.target && p.target.active) {
          const desired = angleBetween(p.x, p.y, p.target.x, p.target.y);
          const curr = Math.atan2(p.vy, p.vx);
          let diff = desired - curr;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const next = curr + clamp(diff, -6.5 * dt, 6.5 * dt);
          p.vx = Math.cos(next) * p.speed;
          p.vy = Math.sin(next) * p.speed;
        }
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        if (!t.active || p.hitIds.has(t.uid)) continue;
        if (dist(p.x, p.y, t.x, t.y) <= (t.radius || 14) + p.radius + 3) {
          p.hitIds.add(t.uid);
          if (p.splash > 0) {
            combat.spawnBurst(p.x, p.y, p.color, 6);
            for (let j = 0; j < targets.length; j++) {
              const o = targets[j];
              if (o.active && dist(p.x, p.y, o.x, o.y) <= p.splash + (o.radius || 14)) {
                combat.applyPlayerDamage(o, p.damage, p.weaponId, { status: p.status, lifesteal: p.lifesteal });
              }
            }
            if (p.leaveZone) {
              zoneSystem.spawnZone({
                zoneType: p.leaveZone,
                weaponId: p.weaponId,
                x: p.x,
                y: p.y,
                radius: Math.max(58, p.splash * 0.9),
                damage: Math.max(6, Math.round(p.damage * 0.45)),
                duration: p.zoneDur,
                status: p.status,
              });
            }
            if (p.chainBlast && this.novas.length < MAX_NOVAS) {
              this.novas.push({ x: p.x, y: p.y, radius: p.splash * 0.9, color: p.color, life: 0.2, maxLife: 0.2 });
            }
          } else {
            combat.applyPlayerDamage(t, p.damage, p.weaponId, { status: p.status, lifesteal: p.lifesteal });
          }

          p.pierceLeft--;
          if (p.pierceLeft <= 0) {
            this.projPool.release(p);
            break;
          }
        }
      }
    });
  }

  render(ctx, player, highQuality, schoolMods = null) {
    // 1. 新星冲击环
    for (let i = 0; i < this.novas.length; i++) {
      const n = this.novas[i];
      const prog = 1 - Math.max(0, n.life / n.maxLife);
      ctx.save();
      ctx.globalAlpha = 1 - prog;
      ctx.strokeStyle = n.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(n.x, n.y, Math.max(6, n.radius * prog), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. 弧形斩击
    for (let i = 0; i < this.slashes.length; i++) {
      const s = this.slashes[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, s.life / s.maxLife);
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius * 0.82, s.angle - s.arc / 2, s.angle + s.arc / 2);
      ctx.stroke();
      ctx.restore();
    }

    // 3. 光束 / 连锁闪电
    for (let i = 0; i < this.beams.length; i++) {
      const b = this.beams[i];
      const alpha = Math.max(0, b.life / b.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (highQuality) {
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 10;
      }
      ctx.strokeStyle = b.color;
      ctx.lineWidth = b.width * (0.6 + 0.5 * alpha);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
      ctx.restore();
    }

    // 4. 投射物
    this.projPool.forEachActive((p) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.vy, p.vx));
      ctx.fillStyle = p.color;
      if (p.homing) {
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(-6, -4);
        ctx.lineTo(-6, 4);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });

    // 5. 环绕武器视觉
    for (const [weaponId, lv] of Object.entries(player.weapons || {})) {
      if (lv <= 0) continue;
      const def = WEAPONS_MAP[weaponId];
      if (!def || def.archetype !== 'orbit') continue;
      const spec = this._resolveSpec(def, lv, player, schoolMods);
      const sp = def.specialEffect || {};
      const cnt = Math.min(8, Math.max(1, spec.count));
      const orbitR = (sp.orbitRadius || 84) * Math.min(1.5, spec.area);
      const colors = ['#f97316', '#38bdf8', '#c084fc'];
      for (let i = 0; i < cnt; i++) {
        const ang = this.orbitAngle * (sp.spinSpeed ? sp.spinSpeed / 3 : 1) + (i * Math.PI * 2) / cnt;
        const bx = player.x + Math.cos(ang) * orbitR;
        const by = player.y + Math.sin(ang) * orbitR;
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(ang + Math.PI / 2);
        ctx.fillStyle = '#0c1322';
        ctx.strokeStyle = sp.multiElement ? colors[i % 3] : def.color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(0, -12);
        ctx.lineTo(8, 0);
        ctx.lineTo(0, 12);
        ctx.lineTo(-8, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  }
}
