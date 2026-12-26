/**
 * 五档难度参数化配置（NEON SECTOR Phase 3）
 * 基准倍率：
 * - 探索者(seeker): 入门体验
 * - 猎杀者(hunter): 中等压力
 * - 灭绝者(exterminator): 高难度，需明确流派核心
 * - 深渊(abyss): 极高难度，需优秀构筑+高水平操作
 * - 虚无(void): 近乎不可能通关的极限挑战
 */
export const DIFFICULTY_CONFIG = {
  seeker: {
    id: 'seeker',
    tier: 1,
    name: '探索者',
    color: '#38bdf8',
    challenge: '入门 · 容错较高',
    desc: '适合初次体验 4 大关 20 区域完整战役，保留全部 BOSS 机制但攻击节奏较为宽松。',
    reward: '基础通关记录',
    enemyHealthMultiplier: 1.0,
    enemyDamageMultiplier: 1.0,
    enemySpeedMultiplier: 1.0,
    enemySpawnMultiplier: 1.0,
    enemyAttackRateMultiplier: 1.0,
    eliteSpawnMultiplier: 1.0,
    eliteAffixCount: 1,
    bossHealthMultiplier: 1.0,
    bossDamageMultiplier: 1.0,
    bossExtraCombo: false,
    experienceMultiplier: 1.0,
    rewardMultiplier: 1.0,
    recoveryMultiplier: 1.0,
    shopPriceMultiplier: 1.0,
    hazardMultiplier: 1.0,
    dangerEventChance: 0.2,
    scoreMult: 1.0,
  },
  hunter: {
    id: 'hunter',
    tier: 2,
    name: '猎杀者',
    color: '#10b981',
    challenge: '中等 · 需武器协同',
    desc: '敌人血量与伤害明显提高，精英出现更频繁，无法无脑站桩输出。',
    reward: '「猎杀者」专属称号',
    enemyHealthMultiplier: 1.5,
    enemyDamageMultiplier: 1.25,
    enemySpeedMultiplier: 1.07,
    enemySpawnMultiplier: 1.15,
    enemyAttackRateMultiplier: 1.1,
    eliteSpawnMultiplier: 1.3,
    eliteAffixCount: 2,
    bossHealthMultiplier: 1.45,
    bossDamageMultiplier: 1.25,
    bossExtraCombo: false,
    experienceMultiplier: 1.05,
    rewardMultiplier: 1.15,
    recoveryMultiplier: 0.9,
    shopPriceMultiplier: 1.1,
    hazardMultiplier: 1.15,
    dangerEventChance: 0.3,
    scoreMult: 1.4,
  },
  exterminator: {
    id: 'exterminator',
    tier: 3,
    name: '灭绝者',
    color: '#f59e0b',
    challenge: '高难 · 需核心流派',
    desc: '敌人协同与弹幕节奏强化，资源恢复缩减，精英携带更危险词缀组合。',
    reward: '「灭绝者」武器幻彩',
    enemyHealthMultiplier: 2.2,
    enemyDamageMultiplier: 1.6,
    enemySpeedMultiplier: 1.14,
    enemySpawnMultiplier: 1.3,
    enemyAttackRateMultiplier: 1.2,
    eliteSpawnMultiplier: 1.7,
    eliteAffixCount: 2,
    bossHealthMultiplier: 2.0,
    bossDamageMultiplier: 1.55,
    bossExtraCombo: true,
    experienceMultiplier: 1.1,
    rewardMultiplier: 1.3,
    recoveryMultiplier: 0.8,
    shopPriceMultiplier: 1.22,
    hazardMultiplier: 1.35,
    dangerEventChance: 0.42,
    scoreMult: 1.9,
  },
  abyss: {
    id: 'abyss',
    tier: 4,
    name: '深渊',
    color: '#a855f7',
    challenge: '极高 · 核心挑战',
    desc: '必须建立高度协同的完整构筑并认真走位，资源管理极为关键，失误代价沉重。',
    reward: '「深渊行者」稀有称号',
    enemyHealthMultiplier: 3.0,
    enemyDamageMultiplier: 2.1,
    enemySpeedMultiplier: 1.2,
    enemySpawnMultiplier: 1.5,
    enemyAttackRateMultiplier: 1.35,
    eliteSpawnMultiplier: 2.2,
    eliteAffixCount: 3,
    bossHealthMultiplier: 2.75,
    bossDamageMultiplier: 2.0,
    bossExtraCombo: true,
    experienceMultiplier: 1.14,
    rewardMultiplier: 1.55,
    recoveryMultiplier: 0.65,
    shopPriceMultiplier: 1.38,
    hazardMultiplier: 1.65,
    dangerEventChance: 0.55,
    scoreMult: 2.6,
  },
  void: {
    id: 'void',
    tier: 5,
    name: '虚无',
    color: '#f43f5e',
    challenge: '极限 · 近乎不可能',
    desc: '极限压迫、多词缀精英组合、严苛资源恢复与高频危险机制，专为顶尖玩家准备。',
    reward: '「虚无征服者」终极称号',
    enemyHealthMultiplier: 4.0,
    enemyDamageMultiplier: 2.8,
    enemySpeedMultiplier: 1.26,
    enemySpawnMultiplier: 1.7,
    enemyAttackRateMultiplier: 1.5,
    eliteSpawnMultiplier: 3.0,
    eliteAffixCount: 4,
    bossHealthMultiplier: 3.6,
    bossDamageMultiplier: 2.55,
    bossExtraCombo: true,
    experienceMultiplier: 1.18,
    rewardMultiplier: 1.85,
    recoveryMultiplier: 0.5,
    shopPriceMultiplier: 1.55,
    hazardMultiplier: 2.0,
    dangerEventChance: 0.68,
    scoreMult: 3.8,
  },
};

export const DIFFICULTY_IDS = Object.keys(DIFFICULTY_CONFIG);

// 兼容旧版难度 ID 映射
export const LEGACY_DIFF_MAP = {
  normal: 'seeker',
  hard: 'hunter',
  nightmare: 'exterminator',
  hell: 'abyss',
};

export function resolveDifficulty(id) {
  const mapped = LEGACY_DIFF_MAP[id] || id;
  return DIFFICULTY_CONFIG[mapped] || DIFFICULTY_CONFIG.seeker;
}

/**
 * 受严格上限控制的局内动态难度（适应 60+ 分钟长局）
 */
export function computeDynamicScale(elapsedSeconds, playerLevel = 1, globalZoneIndex = 0) {
  const mins = Math.min(75, elapsedSeconds / 60);
  const zoneFactor = Math.min(1.5, globalZoneIndex * 0.075);
  const timeFactor = mins * 0.015;
  const levelFactor = Math.min(0.45, Math.max(0, playerLevel - 1) * 0.015);

  const hpScale = Math.min(3.4, 1 + zoneFactor + timeFactor * 0.6 + levelFactor * 0.5);
  const dmgScale = Math.min(2.1, 1 + zoneFactor * 0.45 + mins * 0.008);
  const spawnScale = Math.min(1.75, 1 + zoneFactor * 0.3 + mins * 0.008);

  return { hpScale, dmgScale, spawnScale };
}
