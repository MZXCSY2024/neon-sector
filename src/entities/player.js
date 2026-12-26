import { COLORS, GAME_CONFIG, PLAYER_BASE } from '../data/config.js';
import { clamp, resolveCircleRect } from '../utils/math.js';

export class Player {
  constructor(x = 600, y = 380) {
    this.reset(x, y);
  }

  reset(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.facing = 0;
    this.radius = PLAYER_BASE.radius;
    this.maxHp = PLAYER_BASE.maxHp;
    this.hp = PLAYER_BASE.maxHp;
    this.moveSpeed = PLAYER_BASE.moveSpeed;
    this.pickupRange = PLAYER_BASE.pickupRange;
    this.damageMult = PLAYER_BASE.damageMult;
    this.fireRateMult = PLAYER_BASE.fireRateMult;
    this.critRate = PLAYER_BASE.critRate;
    this.critMult = PLAYER_BASE.critMult;
    this.xpMult = PLAYER_BASE.xpMult;
    this.level = 1;
    this.xp = 0;
    this.xpToNext = PLAYER_BASE.baseXpReq;
    this.gold = 0;
    this.energy = 0;
    this.invulnTimer = 0;
    this.hitFlash = 0;
    this.pendingLevelUps = 0;

    // 已拥有武器与被动等级表
    this.weapons = { laser: 1 };
    this.passives = {};
  }

  serialize() {
    return {
      x: Math.round(this.x),
      y: Math.round(this.y),
      maxHp: this.maxHp,
      hp: Math.ceil(this.hp),
      moveSpeed: this.moveSpeed,
      pickupRange: this.pickupRange,
      damageMult: Number(this.damageMult.toFixed(3)),
      fireRateMult: Number(this.fireRateMult.toFixed(3)),
      critRate: Number(this.critRate.toFixed(3)),
      critMult: Number(this.critMult.toFixed(3)),
      xpMult: Number(this.xpMult.toFixed(3)),
      level: this.level,
      xp: Math.floor(this.xp),
      xpToNext: Math.floor(this.xpToNext),
      gold: this.gold,
      energy: this.energy,
      weapons: { ...this.weapons },
      passives: { ...this.passives },
    };
  }

  loadFrom(data) {
    Object.assign(this, {
      ...data,
      weapons: { ...(data.weapons || { laser: 1 }) },
      passives: { ...(data.passives || {}) },
      invulnTimer: 0.6,
      hitFlash: 0,
      pendingLevelUps: 0,
    });
  }

  update(dt, moveVec, room) {
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.hitFlash = Math.max(0, this.hitFlash - dt);

    this.vx = moveVec.x * this.moveSpeed;
    this.vy = moveVec.y * this.moveSpeed;
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    if (Math.hypot(moveVec.x, moveVec.y) > 0.1) {
      this.facing = Math.atan2(moveVec.y, moveVec.x);
    }

    // 房间墙体边界
    const wt = GAME_CONFIG.wallThickness + this.radius;
    this.x = clamp(this.x, wt, room.width - wt);
    this.y = clamp(this.y, wt, room.height - wt);

    // 障碍物碰撞推离
    for (let i = 0; i < room.obstacles.length; i++) {
      resolveCircleRect(this, this.radius, room.obstacles[i]);
    }
  }

  addXp(rawAmount) {
    const amount = Math.round(rawAmount * this.xpMult);
    this.xp += amount;
    let leveled = false;
    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level++;
      this.xpToNext = Math.round(PLAYER_BASE.baseXpReq * Math.pow(PLAYER_BASE.xpGrowth, this.level - 1));
      this.pendingLevelUps++;
      leveled = true;
    }
    return leveled;
  }

  takeDamage(amount) {
    if (this.invulnTimer > 0) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.invulnTimer = PLAYER_BASE.invulnDuration;
    this.hitFlash = 0.2;
    return true;
  }

  heal(amount) {
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  render(ctx, highQuality) {
    ctx.save();
    ctx.translate(this.x, this.y);

    // 无敌帧闪烁提示
    if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 18) % 2 === 0) {
      ctx.globalAlpha = 0.55;
    }

    // 拾取范围极淡提示圈
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, this.pickupRange, 0, Math.PI * 2);
    ctx.stroke();

    ctx.rotate(this.facing);
    if (highQuality) {
      ctx.shadowColor = this.hitFlash > 0 ? '#f43f5e' : COLORS.player;
      ctx.shadowBlur = 16;
    }

    // 极简科幻箭头战斗机几何体
    ctx.fillStyle = this.hitFlash > 0 ? '#fda4af' : '#082f49';
    ctx.strokeStyle = this.hitFlash > 0 ? '#f43f5e' : COLORS.player;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(this.radius + 5, 0);
    ctx.lineTo(-this.radius + 2, -this.radius * 0.85);
    ctx.lineTo(-this.radius * 0.55, 0);
    ctx.lineTo(-this.radius + 2, this.radius * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 核心亮点
    ctx.fillStyle = COLORS.playerCore;
    ctx.beginPath();
    ctx.arc(1, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
