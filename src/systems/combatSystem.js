import { COLORS, GAME_CONFIG } from '../data/config.js';
import { angleBetween, dist, randRange } from '../utils/math.js';
import { ObjectPool } from '../utils/pool.js';
import { recordDamageDealt, recordDamageTaken } from '../core/gameState.js';

/**
 * 战斗结算系统：伤害计算、暴击、击退、敌方弹幕、掉落物、粒子与伤害数字（对象池驱动）
 */
export class CombatSystem {
  constructor(game) {
    this.game = game;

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

  applyPlayerDamage(target, baseDamage, weaponId, opts = {}) {
    if (!target || !target.active || target.hp <= 0) return;
    const player = this.game.player;
    const isCrit = Math.random() < player.critRate;
    const dmg = Math.max(1, Math.round(baseDamage * player.damageMult * (isCrit ? player.critMult : 1)));

    // 精英优先扣除护盾
    let rem = dmg;
    if (target.shield && target.shield > 0) {
      const absorbed = Math.min(target.shield, rem);
      target.shield -= absorbed;
      rem -= absorbed;
    }
    target.hp -= rem;
    target.hitFlash = 0.1;

    if (!target.isBoss && opts.knockbackX) {
      target.x += opts.knockbackX * 0.08;
      target.y += opts.knockbackY * 0.08;
    }

    recordDamageDealt(this.game.stats, weaponId, dmg);

    if (this.game.settings.showDamageNumbers) {
      const dn = this.dmgNumbers.acquire();
      dn.x = target.x + randRange(-8, 8);
      dn.y = target.y - (target.radius || 14) - 4;
      dn.vy = isCrit ? -68 : -46;
      dn.text = isCrit ? `${dmg}!` : `${dmg}`;
      dn.color = isCrit ? '#fbbf24' : '#e0f2fe';
      dn.life = isCrit ? 0.65 : 0.45;
      dn.maxLife = dn.life;
      dn.isCrit = isCrit;
    }

    if (target.hp <= 0) {
      this._handleKill(target);
    }
  }

  _handleKill(target) {
    target.active = false;
    this.game.stats.kills++;
    this.spawnBurst(target.x, target.y, target.isBoss ? '#fb7185' : target.color || '#f43f5e', target.isBoss ? 26 : 8);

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
    const applied = this.game.player.takeDamage(amount);
    if (!applied) return;
    recordDamageTaken(this.game.stats, sourceName, amount);
    this.game.addShake(7);
    this.spawnBurst(this.game.player.x, this.game.player.y, '#f43f5e', 8);
    if (this.game.player.hp <= 0) {
      this.game.onPlayerDeath();
    }
  }

  spawnEnemyBullet(x, y, vx, vy, damage, radius, color, source) {
    const b = this.enemyBullets.acquire();
    b.x = x;
    b.y = y;
    b.vx = vx;
    b.vy = vy;
    b.damage = damage;
    b.radius = radius;
    b.color = color;
    b.life = 4.2;
    b.source = source || '敌方弹幕';
  }

  spawnPickup(x, y, type, value) {
    const p = this.pickups.acquire();
    p.x = x;
    p.y = y;
    p.vx = randRange(-40, 40);
    p.vy = randRange(-40, 40);
    p.type = type;
    p.value = value;
    p.life = 45;
  }

  spawnBurst(x, y, color, count = 8) {
    const mult = this.game.settings.quality === 'low' ? 0.5 : 1;
    const total = Math.max(2, Math.round(count * mult));
    for (let i = 0; i < total; i++) {
      const p = this.particles.acquire();
      const ang = Math.random() * Math.PI * 2;
      const spd = randRange(50, 190);
      p.x = x;
      p.y = y;
      p.vx = Math.cos(ang) * spd;
      p.vy = Math.sin(ang) * spd;
      p.size = randRange(2, 4.5);
      p.color = color;
      p.life = randRange(0.2, 0.45);
      p.maxLife = p.life;
    }
  }

  update(dt, player, room) {
    // 敌方弹幕
    this.enemyBullets.forEachActive((b) => {
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (
        b.life <= 0 ||
        b.x < GAME_CONFIG.wallThickness ||
        b.y < GAME_CONFIG.wallThickness ||
        b.x > room.width - GAME_CONFIG.wallThickness ||
        b.y > room.height - GAME_CONFIG.wallThickness
      ) {
        this.enemyBullets.release(b);
        return;
      }
      if (dist(b.x, b.y, player.x, player.y) <= b.radius + player.radius - 2) {
        this.damagePlayer(b.damage, b.source);
        this.enemyBullets.release(b);
      }
    });

    // 掉落物磁吸拾取
    this.pickups.forEachActive((p) => {
      p.life -= dt;
      if (p.life <= 0) {
        this.pickups.release(p);
        return;
      }
      p.vx *= 0.9;
      p.vy *= 0.9;
      const d = dist(p.x, p.y, player.x, player.y);
      if (d <= player.pickupRange) {
        const ang = angleBetween(p.x, p.y, player.x, player.y);
        const pull = 390 + (player.pickupRange - d) * 1.4;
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

    // 粒子
    this.particles.forEachActive((pt) => {
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.92;
      pt.vy *= 0.92;
      if (pt.life <= 0) this.particles.release(pt);
    });

    // 伤害数字
    this.dmgNumbers.forEachActive((dn) => {
      dn.life -= dt;
      dn.y += dn.vy * dt;
      dn.vy *= 0.92;
      if (dn.life <= 0) this.dmgNumbers.release(dn);
    });
  }

  render(ctx, highQuality) {
    // 掉落物
    this.pickups.forEachActive((p) => {
      ctx.save();
      ctx.translate(p.x, p.y);
      if (p.type === 'xp') {
        ctx.fillStyle = COLORS.xp;
        if (highQuality) { ctx.shadowColor = COLORS.xp; ctx.shadowBlur = 8; }
        ctx.beginPath();
        ctx.arc(0, 0, 4.8, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'gold') {
        ctx.fillStyle = COLORS.gold;
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-4.5, -4.5, 9, 9);
      } else if (p.type === 'energy') {
        ctx.fillStyle = COLORS.energy;
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(5, 0);
        ctx.lineTo(0, 6);
        ctx.lineTo(-5, 0);
        ctx.closePath();
        ctx.fill();
      } else if (p.type === 'heal') {
        ctx.fillStyle = COLORS.heal;
        ctx.fillRect(-2, -6, 4, 12);
        ctx.fillRect(-6, -2, 12, 4);
      }
      ctx.restore();
    });

    // 敌方弹幕
    this.enemyBullets.forEachActive((b) => {
      ctx.save();
      if (highQuality) {
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 10;
      }
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    // 简洁粒子
    this.particles.forEachActive((pt) => {
      const a = Math.max(0, pt.life / pt.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
      ctx.restore();
    });

    // 伤害数字
    this.dmgNumbers.forEachActive((dn) => {
      const a = Math.max(0, dn.life / dn.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = dn.isCrit ? 'bold 16px sans-serif' : 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = dn.color;
      ctx.fillText(dn.text, dn.x, dn.y);
      ctx.restore();
    });
  }
}
