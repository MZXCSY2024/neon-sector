import { COLORS, GAME_CONFIG } from '../data/config.js';
import { WEAPONS_MAP } from '../data/weapons100.js';
import { angleBetween, dist, randRange } from '../utils/math.js';
import { ObjectPool } from '../utils/pool.js';
import { recordDamageDealt, recordDamageTaken } from '../core/gameState.js';
import { StatusSystem } from './statusSystem.js';

/**
 * 战斗结算系统：伤害计算、暴击、异常状态、元素反应、跨流派联动、吸血、反伤与池化特效
 */
export class CombatSystem {
  constructor(game) {
    this.game = game;
    this.statusSystem = new StatusSystem();

    this.enemyBullets = new ObjectPool(() => ({
      active: false, x: 0, y: 0, vx: 0, vy: 0, damage: 10, radius: 6, color: '#f43f5e', life: 0, source: '敌方弹幕',
    }), 160);

    this.pickups = new ObjectPool(() => ({
      active: false, x: 0, y: 0, vx: 0, vy: 0, type: 'xp', value: 5, life: 0,
    }), 180);

    this.particles = new ObjectPool(() => ({
      active: false, x: 0, y: 0, vx: 0, vy: 0, size: 3, color: '#22d3ee', life: 0, maxLife: 0.3,
    }), 140);

    this.dmgNumbers = new ObjectPool(() => ({
      active: false, x: 0, y: 0, vy: -40, text: '', color: '#fff', life: 0, maxLife: 0.55, isCrit: false,
    }), 90);
  }

  clearAll() {
    this.enemyBullets.clear();
    this.pickups.clear();
    this.particles.clear();
    this.dmgNumbers.clear();
  }

  clearRoomProjectiles() {
    this.enemyBullets.clear();
  }

  clearEnemyBulletsInRadius(cx, cy, radius) {
    this.enemyBullets.forEachActive((b) => {
      if (dist(cx, cy, b.x, b.y) <= radius) {
        this.enemyBullets.release(b);
      }
    });
  }

  applyPlayerDamage(target, baseDamage, weaponId, opts = {}) {
    if (!target || !target.active || target.hp <= 0) return;
    const player = this.game.player;
    const schoolSys = this.game.schoolSystem;
    const mods = this.game.schoolMods || {};
    const wDef = WEAPONS_MAP[weaponId];

    // 计算暴击率与倍率（含流派共鸣）
    const critChance =
      opts.critOverride !== null && opts.critOverride !== undefined
        ? opts.critOverride
        : player.critRate + (mods.critRate || 0) + (wDef?.criticalChance || 0);
    const isCrit = Math.random() < Math.min(0.95, critChance);
    const critMult = player.critMult + (mods.critMult || 0);

    // 基础 + 流派 + 低血增伤 + 精英增伤 + 异常易伤
    let dmgMult = player.damageMult + (mods.damageMult || 0);
    if (player.hp / Math.max(1, player.maxHp) < 0.45 && mods.lowHpDmgBonus) {
      dmgMult += mods.lowHpDmgBonus;
    }
    if ((target.isElite || target.isBoss) && mods.eliteDmgBonus) {
      dmgMult += mods.eliteDmgBonus;
    }
    const statusTakenMult = this.statusSystem.getDamageTakenMultiplier(target);

    // 跨流派联动实战触发
    if (schoolSys && wDef) {
      if (wDef.school === 'gun' && this.statusSystem.has(target, 'freeze') && schoolSys.hasSynergy('frost_pierce_bonus')) {
        dmgMult *= 1.45;
      }
      if (wDef.school === 'elemental' && schoolSys.hasSynergy('elem_shock_proc') && Math.random() < 0.28) {
        this.applyBonusDamage(target, Math.round(baseDamage * 0.45), '#c084fc', 'synergy');
      }
      if (wDef.school === 'gun' && isCrit && schoolSys.hasSynergy('gun_crit_blast') && Math.random() < 0.35) {
        this.spawnBurst(target.x, target.y, '#fb923c', 5);
        this.applyBonusDamage(target, Math.round(baseDamage * 0.5), '#fb923c', 'synergy');
      }
      if (wDef.school === 'sword' && isCrit && schoolSys.hasSynergy('sword_shadow_mark')) {
        this.statusSystem.apply(target, 'mark', player.statusDurMult + (mods.statusDurMult || 0), 1, null);
      }
      if (wDef.school === 'sword' && schoolSys.hasSynergy('lightning_sword_arc') && Math.random() < 0.25) {
        this.applyBonusDamage(target, Math.round(baseDamage * 0.4), '#c084fc', 'synergy');
      }
      if (isCrit && schoolSys.hasSynergy('chaos_time_crit') && Math.random() < 0.2) {
        dmgMult *= 2;
      }
    }

    const dmg = Math.max(1, Math.round(baseDamage * dmgMult * statusTakenMult * (isCrit ? critMult : 1)));

    // 精英优先扣除护盾
    let rem = dmg;
    if (target.shield && target.shield > 0) {
      const absorbed = Math.min(target.shield, rem);
      target.shield -= absorbed;
      rem -= absorbed;
    }
    target.hp -= rem;
    target.hitFlash = 0.1;

    // 施加异常状态
    if (opts.status) {
      this.statusSystem.apply(
        target,
        opts.status,
        player.statusDurMult + (mods.statusDurMult || 0),
        player.statusDmgMult + (mods.statusDmgMult || 0),
        this
      );
    }

    // 吸血（武器 / 召唤物 / 流派共鸣）
    let steal = (opts.lifesteal || 0) + (mods.lifesteal || 0) + player.lifesteal;
    if (opts.isSummon && schoolSys?.hasSynergy('summon_lifesteal')) steal += 0.03;
    if (steal > 0) {
      const heal = dmg * steal;
      if (heal >= 0.4 && Math.random() < Math.min(1, heal)) {
        player.heal(Math.max(1, Math.round(heal)));
      }
    }

    if (!target.isBoss && opts.knockbackX) {
      target.x += opts.knockbackX * 0.08;
      target.y += opts.knockbackY * 0.08;
    }

    recordDamageDealt(this.game.stats, weaponId, dmg);
    this._spawnDmgNumber(target.x, target.y - (target.radius || 14) - 4, dmg, isCrit);

    // 暗影/诅咒处决阈值判定
    const execPct = schoolSys?.hasSynergy('curse_execute') ? 0.24 : (mods.executeBonus ? 0.14 : 0);
    if (execPct > 0 && !target.isBoss && target.hp > 0 && target.hp / Math.max(1, target.maxHp) <= execPct) {
      target.hp = 0;
    }

    if (target.hp <= 0) {
      this._handleKill(target, opts.soulGain);
    }
  }

  applyBonusDamage(target, dmg, color = '#fbbf24', tag = 'status') {
    if (!target || !target.active || target.hp <= 0) return;
    target.hp -= dmg;
    this.game.stats.damageDealt += dmg;
    if (tag !== 'synergy') {
      this.game.stats.statusDamage = (this.game.stats.statusDamage || 0) + dmg;
    }
    this._spawnDmgNumber(target.x, target.y - (target.radius || 14) - 10, dmg, false, color);
    if (target.hp <= 0) {
      this._handleKill(target, false);
    }
  }

  _spawnDmgNumber(x, y, dmg, isCrit, colorOverride = null) {
    if (!this.game.settings.showDamageNumbers) return;
    const dn = this.dmgNumbers.acquire();
    dn.x = x + randRange(-8, 8);
    dn.y = y;
    dn.vy = isCrit ? -68 : -46;
    dn.text = isCrit ? `${dmg}!` : `${dmg}`;
    dn.color = colorOverride || (isCrit ? '#fbbf24' : '#e0f2fe');
    dn.life = isCrit ? 0.65 : 0.45;
    dn.maxLife = dn.life;
    dn.isCrit = isCrit;
  }

  _handleKill(target, soulGain = false) {
    target.active = false;
    this.game.stats.kills++;

    // 跨流派联动：中毒死亡毒爆扩散 / 燃烧死亡爆炸
    const schoolSys = this.game.schoolSystem;
    if (schoolSys?.hasSynergy('poison_shadow_spread') && this.statusSystem.has(target, 'poison')) {
      this.game.zoneSystem.spawnZone({
        zoneType: 'poison',
        weaponId: 'poi_heart',
        x: target.x,
        y: target.y,
        radius: 82,
        damage: 12,
        duration: 2.6,
        status: 'poison',
      });
    }
    if (schoolSys?.hasSynergy('burn_death_blast') && this.statusSystem.has(target, 'burn')) {
      this.spawnBurst(target.x, target.y, '#f97316', 10);
    }

    if (soulGain || Math.random() < 0.25) {
      this.game.player.souls++;
      this.game.stats.souls = (this.game.stats.souls || 0) + 1;
    }

    this.spawnBurst(target.x, target.y, target.isBoss ? '#fb7185' : target.color || '#f43f5e', target.isBoss ? 24 : 7);

    if (target.isBoss) {
      this.game.stats.bossKills++;
      this.spawnPickup(target.x, target.y, 'xp', target.xp || 200);
      this.spawnPickup(target.x + 18, target.y, 'gold', target.gold || 100);
      this.spawnPickup(target.x - 18, target.y, 'energy', target.energy || 25);
      this.game.onBossDefeated();
      return;
    }

    if (target.isElite) {
      this.game.stats.eliteKills++;
      this.spawnPickup(target.x - 12, target.y, 'xp', target.xp);
      this.spawnPickup(target.x + 12, target.y, 'gold', target.gold);
      this.spawnPickup(target.x, target.y - 12, 'energy', target.energy || 8);
      this.spawnPickup(target.x, target.y + 12, 'heal', 28);
      this.game.addShake(6);
      return;
    }

    this.spawnPickup(target.x, target.y, 'xp', target.xp || 6);
    if (Math.random() < 0.42) {
      this.spawnPickup(target.x + randRange(-10, 10), target.y + randRange(-10, 10), 'gold', target.gold || 2);
    }
    if (Math.random() < 0.14) {
      this.spawnPickup(target.x, target.y, 'energy', 1);
    }
    if (Math.random() < 0.065) {
      this.spawnPickup(target.x, target.y, 'heal', 18);
    }
  }

  damagePlayer(amount, sourceName) {
    const res = this.game.player.takeDamage(amount, this.game.schoolMods);
    if (res.dodged) {
      this._spawnDmgNumber(this.game.player.x, this.game.player.y - 18, '闪避', false, '#67e8f9');
      return;
    }
    if (!res.hit) return;
    recordDamageTaken(this.game.stats, sourceName, res.finalDamage);
    this.game.addShake(7);
    this.spawnBurst(this.game.player.x, this.game.player.y, '#f43f5e', 8);

    // 反伤（防御流派 & 遗物预留）
    const totalThorns = this.game.player.thorns + (this.game.schoolMods?.thorns || 0);
    if (totalThorns > 0) {
      const enemies = this.game.enemySystem.enemies;
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (e.active && dist(e.x, e.y, this.game.player.x, this.game.player.y) <= 135) {
          this.applyBonusDamage(e, totalThorns, '#60a5fa', 'thorns');
        }
      }
      if (this.game.schoolSystem?.hasSynergy('defense_blood_thorn')) {
        this.game.player.heal(Math.max(1, Math.round(totalThorns * 0.25)));
      }
    }

    if (this.game.player.hp <= 0) {
      this.game.onPlayerDeath();
    }
  }

  spawnEnemyBullet(x, y, vx, vy, damage, radius, color, source) {
    const b = this.enemyBullets.acquire();
    b.x = x; b.y = y; b.vx = vx; b.vy = vy; b.damage = damage; b.radius = radius; b.color = color; b.life = 4.2; b.source = source || '敌方弹幕';
  }

  spawnPickup(x, y, type, value) {
    const p = this.pickups.acquire();
    p.x = x; p.y = y; p.vx = randRange(-40, 40); p.vy = randRange(-40, 40); p.type = type; p.value = value; p.life = 45;
  }

  spawnBurst(x, y, color, count = 8) {
    const mult = this.game.settings.quality === 'low' ? 0.45 : 1;
    const total = Math.max(2, Math.round(count * mult));
    for (let i = 0; i < total; i++) {
      const p = this.particles.acquire();
      const ang = Math.random() * Math.PI * 2;
      const spd = randRange(50, 190);
      p.x = x; p.y = y; p.vx = Math.cos(ang) * spd; p.vy = Math.sin(ang) * spd; p.size = randRange(2, 4.5); p.color = color; p.life = randRange(0.2, 0.45); p.maxLife = p.life;
    }
  }

  update(dt, player, room, targets) {
    this.statusSystem.update(dt, targets, this);

    this.enemyBullets.forEachActive((b) => {
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.life <= 0 || b.x < GAME_CONFIG.wallThickness || b.y < GAME_CONFIG.wallThickness || b.x > room.width - GAME_CONFIG.wallThickness || b.y > room.height - GAME_CONFIG.wallThickness) {
        this.enemyBullets.release(b);
        return;
      }
      if (dist(b.x, b.y, player.x, player.y) <= b.radius + player.radius - 2) {
        this.damagePlayer(b.damage, b.source);
        this.enemyBullets.release(b);
      }
    });

    const pickupRange = player.pickupRange * (1 + (this.game.schoolMods?.pickupMult || 0));
    this.pickups.forEachActive((p) => {
      p.life -= dt;
      if (p.life <= 0) { this.pickups.release(p); return; }
      p.vx *= 0.9;
      p.vy *= 0.9;
      const d = dist(p.x, p.y, player.x, player.y);
      if (d <= pickupRange) {
        const ang = angleBetween(p.x, p.y, player.x, player.y);
        const pull = 390 + (pickupRange - d) * 1.4;
        p.vx = Math.cos(ang) * pull;
        p.vy = Math.sin(ang) * pull;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (d <= player.radius + 14) {
        if (p.type === 'xp') {
          if (player.addXp(p.value)) this.game.checkLevelUpModal();
        } else if (p.type === 'gold') {
          player.gold += p.value;
          this.game.stats.goldEarned += p.value;
        } else if (p.type === 'energy') {
          player.energy += p.value;
          this.game.stats.energyEarned += p.value;
        } else if (p.type === 'heal') {
          player.heal(p.value);
          this.spawnBurst(player.x, player.y, COLORS.heal, 5);
        }
        this.pickups.release(p);
      }
    });

    this.particles.forEachActive((pt) => {
      pt.life -= dt;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vx *= 0.92; pt.vy *= 0.92;
      if (pt.life <= 0) this.particles.release(pt);
    });

    this.dmgNumbers.forEachActive((dn) => {
      dn.life -= dt;
      dn.y += dn.vy * dt; dn.vy *= 0.92;
      if (dn.life <= 0) this.dmgNumbers.release(dn);
    });
  }

  render(ctx, highQuality) {
    this.pickups.forEachActive((p) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      if (p.type === 'xp') {
        ctx.fillStyle = COLORS.xp;
        if (highQuality) { ctx.shadowColor = COLORS.xp; ctx.shadowBlur = 6; }
        ctx.beginPath(); ctx.arc(0, 0, 4.8, 0, Math.PI * 2); ctx.fill();
      } else if (p.type === 'gold') {
        ctx.fillStyle = COLORS.gold; ctx.rotate(Math.PI / 4); ctx.fillRect(-4.5, -4.5, 9, 9);
      } else if (p.type === 'energy') {
        ctx.fillStyle = COLORS.energy;
        ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(5, 0); ctx.lineTo(0, 6); ctx.lineTo(-5, 0); ctx.closePath(); ctx.fill();
      } else if (p.type === 'heal') {
        ctx.fillStyle = COLORS.heal; ctx.fillRect(-2, -6, 4, 12); ctx.fillRect(-6, -2, 12, 4);
      }
      ctx.restore();
    });

    this.enemyBullets.forEachActive((b) => {
      ctx.save();
      ctx.fillStyle = b.color;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(b.x, b.y, b.radius * 0.42, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    });

    this.particles.forEachActive((pt) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
      ctx.restore();
    });

    this.dmgNumbers.forEachActive((dn) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, dn.life / dn.maxLife);
      ctx.font = dn.isCrit ? 'bold 16px sans-serif' : 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = dn.color;
      ctx.fillText(dn.text, dn.x, dn.y);
      ctx.restore();
    });
  }
}
