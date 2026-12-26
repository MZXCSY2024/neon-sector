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
    this.maxShield = 0;
    this.shield = 0;
    this.shieldRegenDelay = 0;
    this.moveSpeed = PLAYER_BASE.moveSpeed;
    this.pickupRange = PLAYER_BASE.pickupRange;
    this.damageMult = PLAYER_BASE.damageMult;
    this.fireRateMult = PLAYER_BASE.fireRateMult;
    this.critRate = PLAYER_BASE.critRate;
    this.critMult = PLAYER_BASE.critMult;
    this.xpMult = PLAYER_BASE.xpMult;
    this.armor = 0;
    this.dodge = 0;
    this.cdr = 0;
    this.regen = 0;
    this.lifesteal = 0;
    this.thorns = 0;
    this.areaMult = 1;
    this.rangeMult = 1;
    this.projSpeedMult = 1;
    this.projCountBonus = 0;
    this.pierceBonus = 0;
    this.summonMult = 1;
    this.statusDmgMult = 1;
    this.statusDurMult = 1;

    this.level = 1;
    this.xp = 0;
    this.xpToNext = PLAYER_BASE.baseXpReq;
    this.gold = 0;
    this.energy = 0;
    this.souls = 0;
    this.invulnTimer = 0;
    this.hitFlash = 0;
    this.pendingLevelUps = 0;

    // 武器槽位上限（初期 3，可通过局内特殊强化扩展至 6）
    this.maxWeaponSlots = 3;
    this.weapons = { las_pointer: 1 };
    this.evolvedWeapons = [];
    this.passives = {};
    this.relics = [];
    this.relicSynergies = [];
  }

  serialize() {
    return {
      x: Math.round(this.x),
      y: Math.round(this.y),
      maxHp: this.maxHp,
      hp: Math.ceil(this.hp),
      maxShield: this.maxShield,
      shield: Math.ceil(this.shield),
      moveSpeed: this.moveSpeed,
      pickupRange: this.pickupRange,
      damageMult: Number(this.damageMult.toFixed(3)),
      fireRateMult: Number(this.fireRateMult.toFixed(3)),
      critRate: Number(this.critRate.toFixed(3)),
      critMult: Number(this.critMult.toFixed(3)),
      xpMult: Number(this.xpMult.toFixed(3)),
      armor: Number(this.armor.toFixed(3)),
      dodge: Number(this.dodge.toFixed(3)),
      cdr: Number(this.cdr.toFixed(3)),
      regen: Number(this.regen.toFixed(2)),
      lifesteal: Number(this.lifesteal.toFixed(3)),
      thorns: this.thorns,
      level: this.level,
      xp: Math.floor(this.xp),
      xpToNext: Math.floor(this.xpToNext),
      gold: this.gold,
      energy: this.energy,
      souls: this.souls,
      maxWeaponSlots: this.maxWeaponSlots,
      weapons: { ...this.weapons },
      evolvedWeapons: [...this.evolvedWeapons],
      passives: { ...this.passives },
      relics: [...this.relics],
      relicSynergies: [...this.relicSynergies],
    };
  }

  loadFrom(data) {
    // 兼容旧版 v1 存档武器 ID 映射
    const legacyMap = { laser: 'las_pointer', homing: 'gun_missile', orbital: 'sword_whirl' };
    const nextWeapons = {};
    for (const [id, lv] of Object.entries(data.weapons || { las_pointer: 1 })) {
      const mapped = legacyMap[id] || id;
      nextWeapons[mapped] = lv;
    }

    Object.assign(this, {
      ...data,
      maxShield: data.maxShield || 0,
      shield: data.shield || 0,
      armor: data.armor || 0,
      dodge: data.dodge || 0,
      cdr: data.cdr || 0,
      regen: data.regen || 0,
      lifesteal: data.lifesteal || 0,
      thorns: data.thorns || 0,
      souls: data.souls || 0,
      maxWeaponSlots: data.maxWeaponSlots || Math.max(3, Object.keys(nextWeapons).length),
      weapons: Object.keys(nextWeapons).length > 0 ? nextWeapons : { las_pointer: 1 },
      evolvedWeapons: Array.isArray(data.evolvedWeapons) ? [...data.evolvedWeapons] : [],
      passives: { ...(data.passives || {}) },
      relics: Array.isArray(data.relics) ? [...data.relics] : [],
      relicSynergies: Array.isArray(data.relicSynergies) ? [...data.relicSynergies] : [],
      invulnTimer: 0.6,
      hitFlash: 0,
      pendingLevelUps: 0,
    });
  }

  isWeaponEvolved(weaponId) {
    return this.evolvedWeapons.includes(weaponId);
  }

  update(dt, moveVec, room, schoolMods = null) {
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.hitFlash = Math.max(0, this.hitFlash - dt);

    // 生命再生（包含流派共鸣）
    const totalRegen = this.regen + (schoolMods?.regen || 0);
    if (totalRegen > 0 && this.hp < this.maxHp) {
      this.hp = Math.min(this.maxHp, this.hp + totalRegen * dt);
    }

    // 护盾缓慢回复
    const effMaxShield = this.maxShield + (schoolMods?.maxShieldBonus || 0);
    if (effMaxShield > 0) {
      if (this.shieldRegenDelay > 0) {
        this.shieldRegenDelay -= dt;
      } else if (this.shield < effMaxShield) {
        this.shield = Math.min(effMaxShield, this.shield + (6 + effMaxShield * 0.08) * dt);
      }
    }

    const speedMult = 1 + (schoolMods?.moveSpeedMult || 0);
    this.vx = moveVec.x * this.moveSpeed * speedMult;
    this.vy = moveVec.y * this.moveSpeed * speedMult;
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    if (Math.hypot(moveVec.x, moveVec.y) > 0.1) {
      this.facing = Math.atan2(moveVec.y, moveVec.x);
    }

    const wt = GAME_CONFIG.wallThickness + this.radius;
    this.x = clamp(this.x, wt, room.width - wt);
    this.y = clamp(this.y, wt, room.height - wt);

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

  takeDamage(rawAmount, schoolMods = null) {
    if (this.invulnTimer > 0) return { hit: false, dodged: false, absorbed: 0, finalDamage: 0 };

    const effDodge = Math.min(0.65, this.dodge + (schoolMods?.dodge || 0));
    if (effDodge > 0 && Math.random() < effDodge) {
      this.invulnTimer = 0.22;
      return { hit: false, dodged: true, absorbed: 0, finalDamage: 0 };
    }

    const effArmor = clamp(this.armor + (schoolMods?.armor || 0), -0.35, 0.72);
    let dmg = Math.max(1, Math.round(rawAmount * (1 - effArmor)));
    let absorbed = 0;
    if (this.shield > 0) {
      absorbed = Math.min(this.shield, dmg);
      this.shield -= absorbed;
      dmg -= absorbed;
    }
    this.shieldRegenDelay = 3.2;

    if (dmg > 0) {
      this.hp = Math.max(0, this.hp - dmg);
    }
    this.invulnTimer = PLAYER_BASE.invulnDuration;
    this.hitFlash = 0.2;
    return { hit: dmg > 0 || absorbed > 0, dodged: false, absorbed, finalDamage: dmg };
  }

  heal(amount) {
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  restoreShield(amount, schoolMods = null) {
    const effMax = this.maxShield + (schoolMods?.maxShieldBonus || 0);
    if (effMax <= 0) {
      this.maxShield += amount;
      this.shield = Math.min(this.maxShield, this.shield + amount);
    } else {
      this.shield = Math.min(effMax, this.shield + amount);
    }
  }

  render(ctx, highQuality) {
    ctx.save();
    ctx.translate(this.x, this.y);

    if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 18) % 2 === 0) {
      ctx.globalAlpha = 0.55;
    }

    // 护盾可视化光环
    if (this.shield > 0) {
      ctx.strokeStyle = 'rgba(96, 165, 250, 0.65)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, this.radius + 9, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(34, 211, 238, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, this.pickupRange, 0, Math.PI * 2);
    ctx.stroke();

    ctx.rotate(this.facing);
    if (highQuality) {
      ctx.shadowColor = this.hitFlash > 0 ? '#f43f5e' : COLORS.player;
      ctx.shadowBlur = 14;
    }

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

    ctx.fillStyle = COLORS.playerCore;
    ctx.beginPath();
    ctx.arc(1, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
