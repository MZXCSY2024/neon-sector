/**
 * 8 个差异化可选角色（独特初始武器、属性倾向、专属被动）
 * 第一版直接全部开放体验，后续可接入成就解锁条件
 */
export const CHARACTERS_DATA = [
  {
    id: 'elementalist',
    name: '元素学者',
    color: '#f97316',
    starterWeapon: 'elem_fireball',
    focus: '元素反应 / 异常伤害',
    desc: '异常持续 +25%，异常伤害 +20%，初始携带烈焰法球。',
    apply(p) { p.statusDurMult += 0.25; p.statusDmgMult += 0.2; },
  },
  {
    id: 'shadow_hunter',
    name: '暗影猎手',
    color: '#a855f7',
    starterWeapon: 'sha_dagger',
    focus: '高暴击 / 闪避处决',
    desc: '暴击率 +10%，暴击伤害 +25%，闪避 +8%，移速 +10%。',
    apply(p) { p.critRate += 0.1; p.critMult += 0.25; p.dodge += 0.08; p.moveSpeed = Math.round(p.moveSpeed * 1.1); },
  },
  {
    id: 'mechanic',
    name: '机械师',
    color: '#06b6d4',
    starterWeapon: 'drn_scout',
    focus: '无人机 / 炮台火力',
    desc: '召唤伤害 +30%，护盾上限 +35，初始携带侦察无人机。',
    apply(p) { p.summonMult += 0.3; p.maxShield += 35; p.shield = 35; },
  },
  {
    id: 'summon_priest',
    name: '召唤祭司',
    color: '#818cf8',
    starterWeapon: 'sum_wolf',
    focus: '召唤物海 / 续航',
    desc: '召唤伤害 +38%，武器槽位初始 +1（4格），携带幽灵狼。',
    apply(p) { p.summonMult += 0.38; p.maxWeaponSlots = 4; },
  },
  {
    id: 'berserker',
    name: '狂战士',
    color: '#f43f5e',
    starterWeapon: 'bld_blade',
    focus: '吸血 / 近战狂攻',
    desc: '伤害 +18%，吸血 +6%，最大生命 +30，携带嗜血之刃。',
    apply(p) { p.damageMult += 0.18; p.lifesteal += 0.06; p.maxHp += 30; p.hp += 30; },
  },
  {
    id: 'chrono_traveler',
    name: '时空旅者',
    color: '#fbbf24',
    starterWeapon: 'tim_blade',
    focus: '冷却缩减 / 极速施法',
    desc: '冷却缩减 +14%，移速 +12%，经验获取 +15%。',
    apply(p) { p.cdr += 0.14; p.moveSpeed = Math.round(p.moveSpeed * 1.12); p.xpMult += 0.15; },
  },
  {
    id: 'templar',
    name: '圣殿守卫',
    color: '#60a5fa',
    starterWeapon: 'def_shield',
    focus: '护盾 / 护甲反伤',
    desc: '护甲 +12%，护盾上限 +55，反伤 +30，携带能量护盾。',
    apply(p) { p.armor += 0.12; p.maxShield += 55; p.shield = 55; p.thorns += 30; },
  },
  {
    id: 'chaos_warlock',
    name: '混沌术士',
    color: '#f472b6',
    starterWeapon: 'chs_dice',
    focus: '随机效应 / 爆发',
    desc: '暴击率 +8%，伤害 +12%，范围 +15%，携带混沌骰子。',
    apply(p) { p.critRate += 0.08; p.damageMult += 0.12; p.areaMult += 0.15; },
  },
];

export const CHARACTERS_MAP = Object.fromEntries(CHARACTERS_DATA.map((c) => [c.id, c]));
