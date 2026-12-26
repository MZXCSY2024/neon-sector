import { UPGRADE_LIMITS } from '../data/config.js';

/**
 * 当前对局统计与元状态容器
 */
export function createRunStats(seed = 1337) {
  return {
    seed,
    elapsed: 0,
    kills: 0,
    eliteKills: 0,
    bossKills: 0,
    damageDealt: 0,
    statusDamage: 0,
    damageTaken: 0,
    goldEarned: 0,
    energyEarned: 0,
    souls: 0,
    roomsCleared: 0,
    weaponDamage: {},
    damageBySource: {},
    lastHitSource: '未知能量',
    rerollsLeft: UPGRADE_LIMITS.rerolls,
    skipsLeft: UPGRADE_LIMITS.skips,
    locksLeft: UPGRADE_LIMITS.locks,
  };
}

export function recordDamageDealt(stats, weaponId, amount) {
  stats.damageDealt += amount;
  stats.weaponDamage[weaponId] = (stats.weaponDamage[weaponId] || 0) + amount;
}

export function recordDamageTaken(stats, sourceName, amount) {
  stats.damageTaken += amount;
  stats.damageBySource[sourceName] = (stats.damageBySource[sourceName] || 0) + amount;
  stats.lastHitSource = sourceName;
}
