/**
 * 武器定义：第一阶段实现 3 种机制截然不同的武器
 */
export const WEAPONS_DATA = {
  laser: {
    id: 'laser',
    name: '脉冲激光',
    maxLevel: 5,
    color: '#22d3ee',
    targetRule: 'threat', // 优先高威胁目标
    desc: '自动锁定高威胁敌人，发射瞬时穿透青色激光束。',
    levels: [
      { damage: 22, cooldown: 0.92, range: 430, pierce: 2, beamWidth: 4, count: 1, note: '基础穿透激光' },
      { damage: 28, cooldown: 0.84, range: 460, pierce: 3, beamWidth: 5, count: 1, note: '伤害 +6，穿透 +1' },
      { damage: 34, cooldown: 0.78, range: 500, pierce: 4, beamWidth: 6, count: 2, note: '双束同步锁定，射程 +40' },
      { damage: 42, cooldown: 0.70, range: 530, pierce: 5, beamWidth: 7, count: 2, note: '伤害 +8，冷却大幅缩短' },
      { damage: 54, cooldown: 0.62, range: 580, pierce: 7, beamWidth: 8, count: 3, note: '三束过载激光，穿透 7' },
    ],
  },
  homing: {
    id: 'homing',
    name: '追踪导弹',
    maxLevel: 5,
    color: '#a855f7',
    targetRule: 'nearest', // 优先最近目标
    desc: '发射自动拐弯追踪的紫能导弹，命中触发小范围溅射。',
    levels: [
      { damage: 20, cooldown: 1.35, range: 520, speed: 340, count: 1, splash: 42, note: '单发追踪爆裂弹' },
      { damage: 25, cooldown: 1.22, range: 540, speed: 365, count: 2, splash: 48, note: '弹道 +1，溅射扩大' },
      { damage: 31, cooldown: 1.12, range: 570, speed: 390, count: 2, splash: 58, note: '伤害 +6，弹速提升' },
      { damage: 38, cooldown: 1.00, range: 600, speed: 410, count: 3, splash: 66, note: '三联追踪齐射' },
      { damage: 48, cooldown: 0.88, range: 640, speed: 430, count: 4, splash: 78, note: '四联星簇导弹' },
    ],
  },
  orbital: {
    id: 'orbital',
    name: '环绕飞刃',
    maxLevel: 5,
    color: '#38bdf8',
    targetRule: 'aura',
    desc: '几何能量刃绕身高速旋转，切割近身敌人并附带击退。',
    levels: [
      { damage: 15, cooldown: 0.34, count: 2, orbitRadius: 72, spinSpeed: 2.9, bladeRadius: 12, knockback: 110, note: '2 把环绕飞刃' },
      { damage: 20, cooldown: 0.30, count: 3, orbitRadius: 80, spinSpeed: 3.2, bladeRadius: 13, knockback: 125, note: '飞刃 +1，半径扩大' },
      { damage: 26, cooldown: 0.27, count: 3, orbitRadius: 90, spinSpeed: 3.7, bladeRadius: 14, knockback: 140, note: '转速与伤害大幅提升' },
      { damage: 32, cooldown: 0.24, count: 4, orbitRadius: 98, spinSpeed: 4.1, bladeRadius: 15, knockback: 155, note: '4 把高速能量刃' },
      { damage: 40, cooldown: 0.21, count: 5, orbitRadius: 108, spinSpeed: 4.6, bladeRadius: 16, knockback: 175, note: '5 刃风暴防御圈' },
    ],
  },
};

export const WEAPON_IDS = Object.keys(WEAPONS_DATA);
