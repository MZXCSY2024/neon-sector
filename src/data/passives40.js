/**
 * 40 种独立被动技能（均含真实属性加成与 5 级成长上限）
 */
function p(id, name, desc, maxLevel, apply) {
  return { id, name, desc, maxLevel, apply };
}

export const PASSIVES_40 = [
  p('power', '高能扩容', '所有武器伤害 +16%。', 5, (pl) => { pl.damageMult += 0.16; }),
  p('haste', '超频核心', '所有武器攻击速度 +14%。', 5, (pl) => { pl.fireRateMult += 0.14; }),
  p('crit', '精密锁定', '暴击率 +7%。', 5, (pl) => { pl.critRate = Math.min(0.9, pl.critRate + 0.07); }),
  p('crit_dmg', '裂伤放大', '暴击伤害 +24%。', 5, (pl) => { pl.critMult += 0.24; }),
  p('thruster', '量子推进', '移动速度 +10%。', 5, (pl) => { pl.moveSpeed = Math.round(pl.moveSpeed * 1.1); }),
  p('armor_hp', '复合装甲', '最大生命值 +26，并立即恢复 28 生命。', 5, (pl) => { pl.maxHp += 26; pl.heal(28); }),
  p('plating', '合金镀层', '护甲减伤 +7%（上限 72%）。', 5, (pl) => { pl.armor = Math.min(0.72, pl.armor + 0.07); }),
  p('phase_dodge', '相位闪避', '闪避率 +6%（上限 65%）。', 5, (pl) => { pl.dodge = Math.min(0.65, pl.dodge + 0.06); }),
  p('xp_boost', '神经学习', '经验获取 +18%。', 5, (pl) => { pl.xpMult += 0.18; }),
  p('magnet', '引力场域', '拾取范围 +32%。', 5, (pl) => { pl.pickupRange = Math.round(pl.pickupRange * 1.32); }),
  p('cdr', '时隙压缩', '技能冷却缩减 +8%。', 5, (pl) => { pl.cdr = Math.min(0.65, pl.cdr + 0.08); }),
  p('proj_count', '多联发射器', '投射物/飞剑/弹道数量 +1。', 3, (pl) => { pl.projCountBonus += 1; }),
  p('proj_speed', '磁轨加速', '投射物飞行速度 +20%。', 5, (pl) => { pl.projSpeedMult += 0.2; }),
  p('range', '雷达扩距', '所有武器攻击射程 +16%。', 5, (pl) => { pl.rangeMult += 0.16; }),
  p('pierce', '钨芯穿甲', '投射物/光束穿透数 +1。', 4, (pl) => { pl.pierceBonus += 1; }),
  p('summon_cap', '灵能扩展', '召唤物与无人机伤害 +22%。', 5, (pl) => { pl.summonMult += 0.22; }),
  p('summon_dmg', '军团指令', '召唤物伤害 +18%，冷却缩减 +4%。', 5, (pl) => { pl.summonMult += 0.18; pl.cdr = Math.min(0.65, pl.cdr + 0.04); }),
  p('status_dur', '滞留催化剂', '异常状态持续时间 +22%。', 5, (pl) => { pl.statusDurMult += 0.22; }),
  p('status_dmg', '剧毒增幅', '异常持续伤害 +24%。', 5, (pl) => { pl.statusDmgMult += 0.24; }),
  p('elem_react', '反应炉心', '全伤害 +10%，异常伤害 +18%。', 5, (pl) => { pl.damageMult += 0.1; pl.statusDmgMult += 0.18; }),
  p('lifesteal', '嗜血回路', '命中吸血比例 +3%。', 5, (pl) => { pl.lifesteal = Math.min(0.35, pl.lifesteal + 0.03); }),
  p('regen', '纳米修复', '每秒自动恢复 +1.4 生命值。', 5, (pl) => { pl.regen += 1.4; }),
  p('shield_cap', '能量护盾容', '护盾上限 +32 并立即补满护盾。', 5, (pl) => { pl.maxShield += 32; pl.shield = pl.maxShield; }),
  p('gold_bonus', '悬赏协议', '击杀后立即额外获得 10 金币（每级提升）。', 5, (pl) => { pl.gold += 10; }),
  p('discount', '黑市会员', '商店折扣倾向 +10%（预留）与伤害 +8%。', 5, (pl) => { pl.damageMult += 0.08; }),
  p('luck', '概率透镜', '暴击率 +5%，冷却缩减 +4%。', 5, (pl) => { pl.critRate = Math.min(0.9, pl.critRate + 0.05); pl.cdr = Math.min(0.65, pl.cdr + 0.04); }),
  p('area', '广域辐射', '爆炸/新星/区域范围 +18%。', 5, (pl) => { pl.areaMult += 0.18; }),
  p('knockback', '冲击增压', '伤害 +10%，范围 +10%。', 5, (pl) => { pl.damageMult += 0.1; pl.areaMult += 0.1; }),
  p('fortress', '重装骨架', '护甲 +5%，最大生命 +20。', 5, (pl) => { pl.armor = Math.min(0.72, pl.armor + 0.05); pl.maxHp += 20; pl.heal(20); }),
  p('elite_bane', '猎手徽章', '全伤害 +12%，暴击伤害 +12%。', 5, (pl) => { pl.damageMult += 0.12; pl.critMult += 0.12; }),
  p('boss_slayer', '弑神协议', '伤害 +14%，射程 +10%。', 5, (pl) => { pl.damageMult += 0.14; pl.rangeMult += 0.1; }),
  p('cull', '终结算法', '暴击率 +6%，伤害 +10%。', 5, (pl) => { pl.critRate = Math.min(0.9, pl.critRate + 0.06); pl.damageMult += 0.1; }),
  p('alpha_strike', '先发制人', '投射速度 +15%，伤害 +12%。', 5, (pl) => { pl.projSpeedMult += 0.15; pl.damageMult += 0.12; }),
  p('thorns', '棘刺矩阵', '受击时对周围反伤 +24。', 5, (pl) => { pl.thorns += 24; }),
  p('scavenger', '资源回收', '拾取范围 +24%，经验 +10%。', 5, (pl) => { pl.pickupRange = Math.round(pl.pickupRange * 1.24); pl.xpMult += 0.1; }),
  p('evo_catalyst', '进化触媒', '全武器攻速 +8%，伤害 +10%。', 5, (pl) => { pl.fireRateMult += 0.08; pl.damageMult += 0.1; }),
  p('resonance', '流派谐振', '全伤害 +11%，冷却缩减 +5%。', 5, (pl) => { pl.damageMult += 0.11; pl.cdr = Math.min(0.65, pl.cdr + 0.05); }),
  p('hybrid_elem', '元素混频', '异常持续 +15%，范围 +12%。', 5, (pl) => { pl.statusDurMult += 0.15; pl.areaMult += 0.12; }),
  p('chrono_sync', '时间同步', '冷却缩减 +6%，移动速度 +6%。', 5, (pl) => { pl.cdr = Math.min(0.65, pl.cdr + 0.06); pl.moveSpeed = Math.round(pl.moveSpeed * 1.06); }),
  p('chaos_flux', '混沌波动', '暴击率 +5%，暴击伤害 +20%，伤害 +6%。', 5, (pl) => { pl.critRate = Math.min(0.9, pl.critRate + 0.05); pl.critMult += 0.2; pl.damageMult += 0.06; }),
];

export const PASSIVES_MAP = Object.fromEntries(PASSIVES_40.map((x) => [x.id, x]));
export const PASSIVE_IDS_40 = PASSIVES_40.map((x) => x.id);
