import { BOSS_DATA } from '../data/enemiesData.js';
import { GAME_CONFIG } from '../data/config.js';
import { angleBetween, clamp, dist, pointToSegmentDistSq } from '../utils/math.js';

/**
 * 区域 1 BOSS：核心守卫 · APEX-01（3 阶段状态机 + 清晰攻击预警）
 */
export class BossSystem {
  constructor() {
    this.boss = null;
  }

  clear() {
    this.boss = null;
  }

  spawn(room, diffCfg = null, bossCfg = null) {
    this.boss = {
      uid: 999999,
      active: true,
      isBoss: true,
      name: bossCfg?.name || BOSS_DATA.name,
      color: bossCfg?.color || '#f43f5e',
      radius: bossCfg?.radius || BOSS_DATA.radius,
      maxHp: Math.round((bossCfg?.hp || BOSS_DATA.hp) * (diffCfg?.bossHealthMultiplier || 1)),
      hp: Math.round((bossCfg?.hp || BOSS_DATA.hp) * (diffCfg?.bossHealthMultiplier || 1)),
      speed: Math.round((bossCfg?.speed || BOSS_DATA.speed) * (diffCfg?.enemySpeedMultiplier || 1)),
      damage: Math.round((bossCfg?.damage || BOSS_DATA.damage) * (diffCfg?.bossDamageMultiplier || 1)),
      xp: bossCfg?.xp || BOSS_DATA.xp,
      gold: bossCfg?.gold || BOSS_DATA.gold,
      energy: bossCfg?.energy || BOSS_DATA.energy,
      extraCombo: !!diffCfg?.bossExtraCombo,
      threat: BOSS_DATA.threat,
      x: room.width / 2,
      y: room.height / 2,
      phase: 1,
      hitFlash: 0,
      rot: 0,
      actionTimer: 2.0,
      attackType: 'barrage',
      subTimer: 0,
      laserAngle: 0,
      laserActive: false,
      laserWindup: 0,
      dashDirX: 0,
      dashDirY: 0,
      dashWindup: 0,
      dashTimer: 0,
      slamTelegraph: 0,
      slamX: 0,
      slamY: 0,
      slamRadius: 150,
    };
    return this.boss;
  }

  update(dt, player, room, enemySystem, combat) {
    const b = this.boss;
    if (!b || !b.active) return;

    b.hitFlash = Math.max(0, b.hitFlash - dt);
    b.rot += dt * (b.phase === 3 ? 2.2 : b.phase === 2 ? 1.4 : 0.9);

    // 阶段切换判定
    const hpRatio = b.hp / b.maxHp;
    const prevPhase = b.phase;
    if (hpRatio <= 0.3) b.phase = 3;
    else if (hpRatio <= 0.65) b.phase = 2;
    else b.phase = 1;

    if (b.phase !== prevPhase) {
      combat.spawnBurst(b.x, b.y, '#fb7185', 18);
      // 阶段转换召唤支援小怪
      for (let i = 0; i < (b.phase === 3 ? 4 : 3); i++) {
        const a = (Math.PI * 2 * i) / 3;
        enemySystem.spawn(
          i % 2 === 0 ? 'chaser' : 'dasher',
          clamp(b.x + Math.cos(a) * 140, 60, room.width - 60),
          clamp(b.y + Math.sin(a) * 140, 60, room.height - 60),
          1.1
        );
      }
      b.actionTimer = 1.2;
      b.laserActive = false;
      b.laserWindup = 0;
    }

    const ang = angleBetween(b.x, b.y, player.x, player.y);

    // 激光蓄力与扫射
    if (b.laserWindup > 0) {
      b.laserWindup -= dt;
      if (b.laserWindup <= 0) {
        b.laserActive = true;
        b.subTimer = 1.85;
      }
    } else if (b.laserActive) {
      b.subTimer -= dt;
      b.laserAngle += dt * (b.phase === 3 ? 0.95 : 0.72);
      const ex = b.x + Math.cos(b.laserAngle) * 720;
      const ey = b.y + Math.sin(b.laserAngle) * 720;
      const d2 = pointToSegmentDistSq(player.x, player.y, b.x, b.y, ex, ey);
      if (d2 <= (player.radius + 9) * (player.radius + 9)) {
        combat.damagePlayer(Math.round(b.damage * 0.85), `${b.name} 扫射激光`);
      }
      if (b.subTimer <= 0) {
        b.laserActive = false;
        b.actionTimer = b.phase === 3 ? 1.5 : 2.1;
      }
    } else if (b.dashWindup > 0) {
      b.dashWindup -= dt;
      if (b.dashWindup <= 0) {
        b.dashTimer = 0.48;
      }
    } else if (b.dashTimer > 0) {
      b.dashTimer -= dt;
      b.x += b.dashDirX * 440 * dt;
      b.y += b.dashDirY * 440 * dt;
      if (b.dashTimer <= 0) {
        b.actionTimer = 1.2;
      }
    } else if (b.slamTelegraph > 0) {
      b.slamTelegraph -= dt;
      if (b.slamTelegraph <= 0) {
        combat.spawnBurst(b.slamX, b.slamY, '#f43f5e', 16);
        if (dist(player.x, player.y, b.slamX, b.slamY) <= b.slamRadius + player.radius) {
          combat.damagePlayer(b.damage, `${b.name} 震荡冲击`);
        }
        // 同时释放一圈弹幕
        const cnt = b.phase === 3 ? 14 : 10;
        for (let i = 0; i < cnt; i++) {
          const a = (Math.PI * 2 * i) / cnt;
          combat.spawnEnemyBullet(b.x, b.y, Math.cos(a) * 215, Math.sin(a) * 215, 16, 7, '#fb7185', b.name);
        }
        b.actionTimer = b.phase === 3 ? 1.5 : 2.0;
      }
    } else {
      // 常规追踪与技能选择
      const moveMult = b.phase === 3 ? 1.25 : 1;
      b.x += Math.cos(ang) * b.speed * moveMult * dt;
      b.y += Math.sin(ang) * b.speed * moveMult * dt;

      b.actionTimer -= dt;
      if (b.actionTimer <= 0) {
        this._triggerNextAttack(b, player, ang, combat);
      }
    }

    // 限制在房间内
    const pad = GAME_CONFIG.wallThickness + b.radius;
    b.x = clamp(b.x, pad, room.width - pad);
    b.y = clamp(b.y, pad, room.height - pad);

    // 接触伤害
    if (dist(b.x, b.y, player.x, player.y) <= b.radius + player.radius) {
      combat.damagePlayer(b.damage, b.name);
    }
  }

  _triggerNextAttack(b, player, ang, combat) {
    const r = Math.random();
    if (b.phase === 1) {
      if (r < 0.65) {
        // 环形 + 瞄准弹幕
        const cnt = 12;
        for (let i = 0; i < cnt; i++) {
          const a = ang + (Math.PI * 2 * i) / cnt;
          combat.spawnEnemyBullet(b.x, b.y, Math.cos(a) * 205, Math.sin(a) * 205, 15, 7, '#f43f5e', b.name);
        }
        b.actionTimer = 2.0;
      } else {
        b.dashDirX = Math.cos(ang);
        b.dashDirY = Math.sin(ang);
        b.dashWindup = 0.72;
      }
    } else if (b.phase === 2) {
      if (r < 0.45) {
        b.laserAngle = ang - 0.8;
        b.laserWindup = 0.9;
      } else if (r < 0.78) {
        const cnt = 16;
        for (let i = 0; i < cnt; i++) {
          const a = (Math.PI * 2 * i) / cnt + b.rot;
          combat.spawnEnemyBullet(b.x, b.y, Math.cos(a) * 230, Math.sin(a) * 230, 17, 7, '#fb923c', b.name);
        }
        b.actionTimer = 1.7;
      } else {
        b.slamX = player.x;
        b.slamY = player.y;
        b.slamRadius = 125;
        b.slamTelegraph = 0.95;
      }
    } else {
      // Phase 3 狂暴状态
      if (r < 0.36) {
        b.laserAngle = ang - 1.0;
        b.laserWindup = 0.75;
      } else if (r < 0.68) {
        b.slamX = player.x;
        b.slamY = player.y;
        b.slamRadius = 150;
        b.slamTelegraph = 0.8;
      } else {
        b.dashDirX = Math.cos(ang);
        b.dashDirY = Math.sin(ang);
        b.dashWindup = 0.58;
      }
    }
  }

  render(ctx, highQuality) {
    const b = this.boss;
    if (!b || !b.active) return;

    // 冲锋预警线
    if (b.dashWindup > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.75)';
      ctx.lineWidth = 4;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x + b.dashDirX * 260, b.y + b.dashDirY * 260);
      ctx.stroke();
      ctx.restore();
    }

    // 震荡冲击预警圈
    if (b.slamTelegraph > 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(244, 63, 94, 0.16)';
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(b.slamX, b.slamY, b.slamRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 激光蓄力预警线 / 激活光束
    if (b.laserWindup > 0 || b.laserActive) {
      const ex = b.x + Math.cos(b.laserAngle) * 720;
      const ey = b.y + Math.sin(b.laserAngle) * 720;
      ctx.save();
      if (b.laserWindup > 0) {
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.7)';
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 8]);
      } else {
        if (highQuality) {
          ctx.shadowColor = '#f43f5e';
          ctx.shadowBlur = 18;
        }
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 14;
      }
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      if (b.laserActive) {
        ctx.strokeStyle = '#fff1f2';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(ex, ey);
        ctx.stroke();
      }
      ctx.restore();
    }

    // BOSS 复杂几何组合体
    ctx.save();
    ctx.translate(b.x, b.y);
    const mainColor = b.phase === 3 ? '#fb7185' : b.phase === 2 ? '#f59e0b' : (b.color || '#f43f5e');
    if (highQuality) {
      ctx.shadowColor = mainColor;
      ctx.shadowBlur = 22;
    }

    // 外层旋转装甲环
    ctx.save();
    ctx.rotate(b.rot);
    ctx.fillStyle = b.hitFlash > 0 ? 'rgba(255,255,255,0.65)' : '#1a0a16';
    ctx.strokeStyle = mainColor;
    ctx.lineWidth = 3.5;
    this._drawPoly(ctx, 8, b.radius);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 内层反向旋转核心
    ctx.save();
    ctx.rotate(-b.rot * 1.4);
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2.5;
    this._drawPoly(ctx, 4, b.radius * 0.6);
    ctx.stroke();
    ctx.restore();

    // 能量核心眼
    ctx.fillStyle = b.hitFlash > 0 ? '#ffffff' : mainColor;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawPoly(ctx, sides, r) {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = (Math.PI * 2 * i) / sides;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }
}
