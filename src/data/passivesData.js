/**
 * 被动强化定义：第一阶段实现 6 种被动升级
 */
export const PASSIVES_DATA = {
  power: {
    id: 'power',
    name: '高能扩容',
    maxLevel: 5,
    desc: '所有武器伤害 +18%。',
    apply(player) {
      player.damageMult += 0.18;
    },
  },
  haste: {
    id: 'haste',
    name: '超频核心',
    maxLevel: 5,
    desc: '所有武器攻击速度 +16%。',
    apply(player) {
      player.fireRateMult += 0.16;
    },
  },
  thruster: {
    id: 'thruster',
    name: '量子推进',
    maxLevel: 5,
    desc: '移动速度 +12%，更易规避弹幕与冲锋。',
    apply(player) {
      player.moveSpeed = Math.round(player.moveSpeed * 1.12);
    },
  },
  armor: {
    id: 'armor',
    name: '复合装甲',
    maxLevel: 5,
    desc: '最大生命值 +25，并立即恢复 30 生命值。',
    apply(player) {
      player.maxHp += 25;
      player.hp = Math.min(player.maxHp, player.hp + 30);
    },
  },
  crit: {
    id: 'crit',
    name: '精密锁定',
    maxLevel: 5,
    desc: '暴击率 +9%，暴击伤害 +20%。',
    apply(player) {
      player.critRate = Math.min(0.85, player.critRate + 0.09);
      player.critMult += 0.2;
    },
  },
  magnet: {
    id: 'magnet',
    name: '引力场域',
    maxLevel: 5,
    desc: '拾取范围 +38%，经验获取 +15%。',
    apply(player) {
      player.pickupRange = Math.round(player.pickupRange * 1.38);
      player.xpMult += 0.15;
    },
  },
};

export const PASSIVE_IDS = Object.keys(PASSIVES_DATA);
