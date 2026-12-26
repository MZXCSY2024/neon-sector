import { ENEMIES_DATA } from '../data/enemiesData.js';
import { GAME_CONFIG } from '../data/config.js';
import { angleBetween, clamp, dist, randRange, resolveCircleRect } from '../utils/math.js';
import { SpatialHash } from '../utils/spatialHash.js';

let nextUid = 1;
const ELITE_AFFIXES = ['狂暴', '装甲', '再生', '分裂', '吸血', '追猎', '能量护盾', '反射', '召唤', '不稳定'];

/**
 * 敌人 AI 系统：追踪体、冲锋体、压制体、重装体 + 裂变核心精英
 */
export class EnemySystem {
  constructor() {
    this.enemies = [];
    this.spatial = new SpatialHash(88);
    this.neighborScratch = [];
    this.telegraphs = []; // 冲锋/新星预警
  }

  clear() {
    this.enemies.length = 0;
    this.telegraphs.length = 0;
    this.spatial.clear();
  }

  spawn(type, x, y, hpScale = 1, speedMult = 1, dmgMult = 1, affixCount = 0) {
    if (this.enemies.length >= GAME_CONFIG.maxActiveEnemies) return null;
    const def = ENEMIES_DATA[type];
    if (!def) return null;
    const e = {
      uid: nextUid++,
      active: true,
      type,
      name: def.name,
      shape: def.shape,
      color: def.color,
      radius: def.radius,
      maxHp: Math.round(def.hp * hpScale),
      hp: Math.round(def.hp * hpScale),
      maxShield: def.shield ? Math.round(def.shield * hpScale) : 0,
      shield: def.shield ? Math.round(def.shield * hpScale) : 0,
      speed: Math.round(def.speed * speedMult),
      damage: Math.round(def.damage * (0.9 + hpScale * 0.12) * dmgMult),
      affixes: [],
      xp: def.xp,
      gold: def.gold,
      energy: def.energy || 0,
      threat: def.threat,
      isElite: !!def.isElite,
      x,
      y,
      vx: 0,
      vy: 0,
      angle: 0,
      hitFlash: 0,
      state: 'chase',
      stateTimer: randRange(0.4, 1.4),
      fireTimer: def.fireCooldown ? randRange(0.8, def.fireCooldown) : 0,
      dashDirX: 0,
      dashDirY: 0,
      novaTimer: def.novaCooldown || 0,
      summonTimer: def.summonCooldown || 0,
    };
    if (e.isElite && affixCount > 0) {
      const pool = ELITE_AFFIXES.slice();
      for (let i = 0; i < Math.min(affixCount, pool.length); i++) {
        const idx = Math.floor(Math.random() * pool.length);
        const af = pool.splice(idx, 1)[0];
        e.affixes.push(af);
        if (af === '狂暴') e.speed = Math.round(e.speed * 1.22);
        if (af === '追猎') e.speed = Math.round(e.speed * 1.32);
        if (af === '能量护盾') { e.maxShield += 160; e.shield = e.maxShield; }
        if (af === '装甲') e.maxHp = Math.round(e.maxHp * 1.35);
        if (af === '装甲') e.hp = e.maxHp;
      }
    }
    this.enemies.push(e);
    return e;
  }

  spawnWave(room, player, elapsedMinutes, waveIndex, diffCfg = null, dynScale = null) {
    const wt = GAME_CONFIG.wallThickness + 52;
    const dHp = diffCfg?.enemyHealthMultiplier || 1;
    const dSpd = diffCfg?.enemySpeedMultiplier || 1;
    const dDmg = diffCfg?.enemyDamageMultiplier || 1;
    const dSpawn = diffCfg?.enemySpawnMultiplier || 1;
    const affixCnt = diffCfg?.eliteAffixCount ?? 1;
    const atkRate = diffCfg?.enemyAttackRateMultiplier || 1;
    const hpScale = (dynScale?.hpScale || (1 + elapsedMinutes * 0.16)) * dHp * (1 + waveIndex * 0.08);

    const pickEdgePos = () => {
      for (let attempt = 0; attempt < 20; attempt++) {
        const x = randRange(wt, room.width - wt);
        const y = randRange(wt, room.height - wt);
        if (dist(x, y, player.x, player.y) > 220) {
          return { x, y };
        }
      }
      return { x: room.width - wt, y: wt };
    };

    if (room.type === 'elite') {
      const p = pickEdgePos();
      this.spawn('elite', p.x, p.y, hpScale, dSpd, dDmg, affixCnt);
      for (let i = 0; i < 4; i++) {
        const ep = pickEdgePos();
        this.spawn(i % 2 === 0 ? 'chaser' : 'shooter', ep.x, ep.y, hpScale, dSpd, dDmg, 0);
      }
      return;
    }

    const baseCount = Math.round((7 + waveIndex * 3 + Math.min(6, Math.floor(elapsedMinutes * 1.4))) * dSpawn);
    for (let i = 0; i < baseCount; i++) {
      const pos = pickEdgePos();
      const r = Math.random();
      let type = 'chaser';
      if (r > 0.84) type = 'heavy';
      else if (r > 0.64) type = 'shooter';
      else if (r > 0.42) type = 'dasher';
      this.spawn(type, pos.x, pos.y, hpScale, dSpd, dDmg, 0);
    }
  }

  update(dt, player, room, combat) {
    // 清理预警
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      this.telegraphs[i].life -= dt;
      if (this.telegraphs[i].life <= 0) this.telegraphs.splice(i, 1);
    }

    // 重建空间哈希用于快速分离
    this.spatial.clear();
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.active) this.spatial.insert(e);
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.active || e.hp <= 0) {
        if (e.isElite && e.affixes) {
          if (e.affixes.includes('分裂')) {
            this.spawn('chaser', e.x - 20, e.y, 1.1);
            this.spawn('chaser', e.x + 20, e.y, 1.1);
          }
          if (e.affixes.includes('不稳定') && combat.game?.zoneSystem) {
            combat.game.zoneSystem.spawnZone({
              zoneType: 'fire',
              weaponId: 'exp_mine',
              x: e.x,
              y: e.y,
              radius: 78,
              damage: 10,
              duration: 2.2,
            });
          }
        }
        this.enemies.splice(i, 1);
        continue;
      }

      e.hitFlash = Math.max(0, e.hitFlash - dt);
      const d = dist(e.x, e.y, player.x, player.y);
      const angToPlayer = angleBetween(e.x, e.y, player.x, player.y);
      e.angle = angToPlayer;

      // 行为状态机
      if (e.type === 'dasher') {
        this._updateDasher(e, dt, angToPlayer);
      } else if (e.type === 'shooter') {
        this._updateShooter(e, dt, d, angToPlayer, combat);
      } else if (e.type === 'elite') {
        this._updateElite(e, dt, angToPlayer, room, combat);
      } else {
        // 追踪体 & 重装体
        e.vx += (Math.cos(angToPlayer) * e.speed - e.vx) * Math.min(1, dt * 6);
        e.vy += (Math.sin(angToPlayer) * e.speed - e.vy) * Math.min(1, dt * 6);
      }

      // 局部邻近敌人轻微分离，避免完全重叠
      const near = this.spatial.queryRadius(e.x, e.y, e.radius * 2.2, this.neighborScratch);
      let sepX = 0;
      let sepY = 0;
      for (let j = 0; j < near.length; j++) {
        const o = near[j];
        if (o === e || !o.active) continue;
        const nd = dist(e.x, e.y, o.x, o.y);
        const minD = e.radius + o.radius;
        if (nd > 0.01 && nd < minD) {
          const push = (minD - nd) / minD;
          sepX += ((e.x - o.x) / nd) * push * 90;
          sepY += ((e.y - o.y) / nd) * push * 90;
        }
      }

      const spdMult = combat.statusSystem ? combat.statusSystem.getSpeedMultiplier(e) : 1;
      e.x += (e.vx * spdMult + sepX) * dt;
      e.y += (e.vy * spdMult + sepY) * dt;

      // 房间边界与障碍
      const wt = GAME_CONFIG.wallThickness + e.radius;
      e.x = clamp(e.x, wt, room.width - wt);
      e.y = clamp(e.y, wt, room.height - wt);
      for (let k = 0; k < room.obstacles.length; k++) {
        resolveCircleRect(e, e.radius, room.obstacles[k]);
      }

      // 接触伤害
      if (dist(e.x, e.y, player.x, player.y) <= e.radius + player.radius - 2) {
        combat.damagePlayer(e.damage, e.name);
      }
    }
  }

  _updateDasher(e, dt, ang) {
    const def = ENEMIES_DATA.dasher;
    e.stateTimer -= dt;
    if (e.state === 'chase') {
      e.vx = Math.cos(ang) * e.speed;
      e.vy = Math.sin(ang) * e.speed;
      if (e.stateTimer <= 0) {
        e.state = 'windup';
        e.stateTimer = def.dashWindup;
        e.dashDirX = Math.cos(ang);
        e.dashDirY = Math.sin(ang);
        e.vx = 0;
        e.vy = 0;
        this.telegraphs.push({
          type: 'line',
          x: e.x,
          y: e.y,
          angle: ang,
          length: 165,
          life: def.dashWindup,
        });
      }
    } else if (e.state === 'windup') {
      e.vx *= 0.85;
      e.vy *= 0.85;
      if (e.stateTimer <= 0) {
        e.state = 'dash';
        e.stateTimer = def.dashDuration;
        e.vx = e.dashDirX * def.dashSpeed;
        e.vy = e.dashDirY * def.dashSpeed;
      }
    } else if (e.state === 'dash') {
      if (e.stateTimer <= 0) {
        e.state = 'chase';
        e.stateTimer = def.dashCooldown;
      }
    }
  }

  _updateShooter(e, dt, d, ang, combat) {
    const def = ENEMIES_DATA.shooter;
    // 保持中距离压制
    if (d > def.preferredRange + 45) {
      e.vx = Math.cos(ang) * e.speed;
      e.vy = Math.sin(ang) * e.speed;
    } else if (d < def.preferredRange - 65) {
      e.vx = -Math.cos(ang) * e.speed * 0.8;
      e.vy = -Math.sin(ang) * e.speed * 0.8;
    } else {
      // 侧移走位
      e.vx = Math.cos(ang + Math.PI / 2) * e.speed * 0.55;
      e.vy = Math.sin(ang + Math.PI / 2) * e.speed * 0.55;
    }

    e.fireTimer -= dt;
    if (e.fireTimer <= 0) {
      e.fireTimer = Math.max(0.85, def.fireCooldown / (e.atkRate || 1));
      combat.spawnEnemyBullet(
        e.x + Math.cos(ang) * e.radius,
        e.y + Math.sin(ang) * e.radius,
        Math.cos(ang) * def.bulletSpeed,
        Math.sin(ang) * def.bulletSpeed,
        e.damage,
        6,
        '#f0abfc',
        e.name
      );
    }
  }

  _updateElite(e, dt, ang, room, combat) {
    e.vx += (Math.cos(ang) * e.speed - e.vx) * Math.min(1, dt * 4);
    e.vy += (Math.sin(ang) * e.speed - e.vy) * Math.min(1, dt * 4);

    // 缓慢护盾恢复
    if (e.affixes && e.affixes.includes('再生') && e.hp < e.maxHp) { e.hp = Math.min(e.maxHp, e.hp + 9 * dt); }
    if (e.shield < e.maxShield) {
      e.shield = Math.min(e.maxShield, e.shield + 5 * dt);
    }

    // 周期性 8 向脉冲弹幕
    e.novaTimer -= dt;
    if (e.novaTimer <= 0) {
      e.novaTimer = ENEMIES_DATA.elite.novaCooldown;
      const count = 8;
      for (let i = 0; i < count; i++) {
        const a = (Math.PI * 2 * i) / count + e.angle * 0.3;
        combat.spawnEnemyBullet(
          e.x,
          e.y,
          Math.cos(a) * 195,
          Math.sin(a) * 195,
          Math.round(e.damage * 0.7),
          7,
          '#fbbf24',
          e.name
        );
      }
      this.telegraphs.push({
        type: 'ring',
        x: e.x,
        y: e.y,
        radius: 68,
        life: 0.35,
      });
    }

    // 周期召唤追踪小怪
    e.summonTimer -= dt;
    if (e.summonTimer <= 0 && this.enemies.length < GAME_CONFIG.maxActiveEnemies - 3) {
      e.summonTimer = ENEMIES_DATA.elite.summonCooldown;
      for (let i = 0; i < 2; i++) {
        const a = Math.random() * Math.PI * 2;
        const sx = clamp(e.x + Math.cos(a) * 58, 50, room.width - 50);
        const sy = clamp(e.y + Math.sin(a) * 58, 50, room.height - 50);
        this.spawn('chaser', sx, sy, 0.85);
      }
    }
  }

  render(ctx, highQuality, statusSystem = null) {
    // 先绘制攻击预警
    for (let i = 0; i < this.telegraphs.length; i++) {
      const t = this.telegraphs[i];
      ctx.save();
      if (t.type === 'line') {
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.65)';
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(t.x, t.y);
        ctx.lineTo(t.x + Math.cos(t.angle) * t.length, t.y + Math.sin(t.angle) * t.length);
        ctx.stroke();
      } else if (t.type === 'ring') {
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.6)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(t.x, t.y, t.radius, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.active) continue;
      ctx.save();
      ctx.translate(e.x, e.y);

      const strokeColor = e.hitFlash > 0 ? '#ffffff' : e.color;
      if (highQuality) {
        ctx.shadowColor = e.color;
        ctx.shadowBlur = e.isElite ? 16 : 9;
      }

      ctx.fillStyle = e.hitFlash > 0 ? 'rgba(255,255,255,0.65)' : 'rgba(12, 14, 24, 0.88)';
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = e.isElite ? 3 : 2;

      if (e.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = e.color;
        ctx.beginPath();
        ctx.arc(0, 0, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.shape === 'triangle') {
        ctx.rotate(e.angle);
        ctx.beginPath();
        ctx.moveTo(e.radius + 3, 0);
        ctx.lineTo(-e.radius, -e.radius * 0.85);
        ctx.lineTo(-e.radius, e.radius * 0.85);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (e.shape === 'diamond') {
        ctx.rotate(e.angle);
        ctx.beginPath();
        ctx.moveTo(e.radius + 2, 0);
        ctx.lineTo(0, -e.radius * 0.82);
        ctx.lineTo(-e.radius - 2, 0);
        ctx.lineTo(0, e.radius * 0.82);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // 瞄准准星线
        ctx.strokeStyle = 'rgba(232, 121, 249, 0.5)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(e.radius, 0);
        ctx.lineTo(e.radius + 16, 0);
        ctx.stroke();
      } else if (e.shape === 'hexagon') {
        this._drawPolygon(ctx, 6, e.radius);
        ctx.fill();
        ctx.stroke();
      } else if (e.shape === 'octagon') {
        this._drawPolygon(ctx, 8, e.radius);
        ctx.fill();
        ctx.stroke();
        ctx.rotate(Date.now() * 0.002);
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 1.8;
        this._drawPolygon(ctx, 4, e.radius * 0.62);
        ctx.stroke();
      }
      ctx.restore();

      // 精英护盾环
      if (e.isElite && e.shield > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.65)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        const frac = e.shield / e.maxShield;
        ctx.arc(e.x, e.y, e.radius + 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
        ctx.stroke();
        ctx.restore();
      }

      if (statusSystem) statusSystem.renderIndicators(ctx, e);

      if (e.isElite && e.affixes && e.affixes.length > 0) {
        ctx.save();
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fde68a';
        ctx.fillText(e.affixes.join('·'), e.x, e.y - e.radius - 15);
        ctx.restore();
      }

      // 血条（仅受伤或精英显示）
      if (e.hp < e.maxHp || e.isElite) {
        const bw = e.radius * 2;
        const bx = e.x - bw / 2;
        const by = e.y - e.radius - 10;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(bx, by, bw, 4);
        ctx.fillStyle = e.isElite ? '#f59e0b' : '#f43f5e';
        ctx.fillRect(bx, by, bw * Math.max(0, e.hp / e.maxHp), 4);
      }
    }
  }

  _drawPolygon(ctx, sides, r) {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = (Math.PI * 2 * i) / sides - Math.PI / 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }
}
