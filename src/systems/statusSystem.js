/**
 * 异常状态与元素反应系统
 * 支持：burn(燃烧)、freeze(冻结)、shock(感电)、poison(中毒)、curse(诅咒)、holyMark(圣印)、slow(减速)、mark(暗影标记)
 */
const STATUS_COLOR = {
  burn: '#f97316',
  freeze: '#38bdf8',
  shock: '#c084fc',
  poison: '#22c55e',
  curse: '#be123c',
  holyMark: '#fde047',
  slow: '#60a5fa',
  mark: '#a855f7',
};

export class StatusSystem {
  constructor() {
    this.tickTimer = 0;
  }

  apply(target, statusType, durationMult = 1, dmgMult = 1, combat = null) {
    if (!target || !target.active || !statusType) return;
    if (!target.statuses) target.statuses = {};

    const dur =
      statusType === 'freeze' ? 1.4 :
      statusType === 'slow' ? 2.6 :
      statusType === 'poison' ? 4.2 :
      statusType === 'burn' ? 3.2 :
      3.5;

    const prev = target.statuses[statusType];
    if (prev) {
      prev.time = Math.max(prev.time, dur * durationMult);
      prev.stacks = Math.min(8, (prev.stacks || 1) + 1);
    } else {
      target.statuses[statusType] = {
        time: dur * durationMult,
        stacks: 1,
        dmgMult,
      };
    }

    // 检查元素反应（燃烧 + 冻结 = 热震融化；燃烧 + 感电 = 超载；冻结 + 感电 = 超导）
    if (combat) {
      const s = target.statuses;
      const reactionBonus = 1 + (combat.game.schoolMods?.reactionMult || 0);
      if (statusType === 'burn' && s.freeze) {
        delete s.freeze;
        combat.applyBonusDamage(target, Math.round(32 * dmgMult * reactionBonus), '#fb923c', 'reaction');
      } else if (statusType === 'freeze' && s.burn) {
        delete s.burn;
        combat.applyBonusDamage(target, Math.round(32 * dmgMult * reactionBonus), '#38bdf8', 'reaction');
      } else if ((statusType === 'shock' && s.burn) || (statusType === 'burn' && s.shock)) {
        if (s.shock && s.shock.time > 0.2) {
          s.shock.time *= 0.5;
          combat.applyBonusDamage(target, Math.round(24 * dmgMult * reactionBonus), '#e879f9', 'reaction');
        }
      } else if ((statusType === 'shock' && s.freeze) || (statusType === 'freeze' && s.shock)) {
        combat.applyBonusDamage(target, Math.round(20 * dmgMult * reactionBonus), '#67e8f9', 'reaction');
      }
    }
  }

  has(target, statusType) {
    return !!(target && target.statuses && target.statuses[statusType] && target.statuses[statusType].time > 0);
  }

  getSpeedMultiplier(target) {
    if (!target || !target.statuses) return 1;
    if (target.statuses.freeze && target.statuses.freeze.time > 0) return target.isBoss ? 0.55 : 0.08;
    if (target.statuses.slow && target.statuses.slow.time > 0) return 0.58;
    return 1;
  }

  getDamageTakenMultiplier(target) {
    if (!target || !target.statuses) return 1;
    let mult = 1;
    if (target.statuses.curse && target.statuses.curse.time > 0) mult += 0.2;
    if (target.statuses.mark && target.statuses.mark.time > 0) mult += 0.18;
    if (target.statuses.holyMark && target.statuses.holyMark.time > 0) mult += 0.16;
    if (target.statuses.poison && target.statuses.poison.time > 0) mult += 0.1;
    return mult;
  }

  update(dt, targets, combat) {
    this.tickTimer += dt;
    const doTick = this.tickTimer >= 0.45;
    if (doTick) this.tickTimer = 0;

    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      if (!t || !t.active || !t.statuses) continue;

      for (const [key, st] of Object.entries(t.statuses)) {
        st.time -= dt;
        if (st.time <= 0) {
          delete t.statuses[key];
          continue;
        }
        if (doTick && (key === 'burn' || key === 'poison' || key === 'curse')) {
          const base = key === 'poison' ? 4.5 : key === 'burn' ? 5.5 : 4.0;
          const stacks = Math.min(8, st.stacks || 1);
          const dmg = Math.max(1, Math.round(base * stacks * (st.dmgMult || 1)));
          combat.applyBonusDamage(t, dmg, STATUS_COLOR[key] || '#fff', key);
        }
      }
    }
  }

  renderIndicators(ctx, target) {
    if (!target || !target.statuses) return;
    const keys = Object.keys(target.statuses);
    if (keys.length === 0) return;
    const y = target.y - (target.radius || 14) - 16;
    const startX = target.x - ((keys.length - 1) * 8) / 2;
    for (let i = 0; i < keys.length; i++) {
      ctx.fillStyle = STATUS_COLOR[keys[i]] || '#fff';
      ctx.beginPath();
      ctx.arc(startX + i * 8, y, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
