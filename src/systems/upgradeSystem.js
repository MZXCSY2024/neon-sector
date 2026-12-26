import { RARITIES, WEAPONS_100, WEAPONS_MAP } from '../data/weapons100.js';
import { SCHOOLS_DATA } from '../data/schoolsData.js';
import { PASSIVES_DATA, PASSIVE_IDS } from '../data/passivesData.js';

/**
 * 随机构筑升级系统：
 * - 使用可复现 SeededRNG
 * - 100 把武器池 + 稀有度权重 + 流派共鸣加权
 * - 武器槽位上限（初期 3，可扩展至 6）
 * - Lv.8 武器满足条件自动出现「武器进化」卡
 * - 防重复 & 锁定保留
 */
export class UpgradeSystem {
  constructor() {
    this.lockedCard = null;
  }

  reset() {
    this.lockedCard = null;
  }

  generateChoices(player, count = 3, schoolSystem = null, rng = null) {
    const randPick = (arr) =>
      rng
        ? rng.weightedPick(arr, (x) => x.weight)
        : arr[Math.floor(Math.random() * arr.length)];

    const pool = [];
    const ownedIds = Object.keys(player.weapons || {}).filter((id) => player.weapons[id] > 0);
    const hasOpenSlot = ownedIds.length < (player.maxWeaponSlots || 3);
    const schoolCounts = schoolSystem?.schoolCounts || {};

    // 1. 武器进化卡（最高优先级）
    for (const id of ownedIds) {
      const def = WEAPONS_MAP[id];
      if (!def || player.isWeaponEvolved(id)) continue;
      const lv = player.weapons[id] || 0;
      const req = def.evolutionRequirements;
      if (lv >= req.level && (schoolCounts[def.school] || 0) >= req.minSchoolCount) {
        pool.push({
          uid: `evo:${id}`,
          kind: 'evolution',
          id,
          school: def.school,
          schoolName: SCHOOLS_DATA[def.school]?.name || def.school,
          rarity: 'mythic',
          name: `进化 · ${def.evolution.name}`,
          curLevel: lv,
          nextLevel: lv,
          desc: `${def.name} → ${def.evolution.name}：${def.evolution.desc}`,
          weight: 8.5,
        });
      }
    }

    // 2. 已拥有武器升级（最多 8 级）
    for (const id of ownedIds) {
      const def = WEAPONS_MAP[id];
      if (!def) continue;
      const curLv = player.weapons[id] || 0;
      if (curLv >= def.maxLevel) continue;
      const next = def.upgradeLevels[curLv];
      pool.push({
        uid: `weapon:${id}`,
        kind: 'weapon',
        id,
        school: def.school,
        schoolName: SCHOOLS_DATA[def.school]?.name || def.school,
        rarity: def.rarity,
        name: def.name,
        curLevel: curLv,
        nextLevel: curLv + 1,
        desc: `Lv.${curLv} → Lv.${curLv + 1}：${next.note}`,
        weight: 2.35,
      });
    }

    // 3. 新武器解锁（仅当有空槽位时出现）
    if (hasOpenSlot) {
      for (const def of WEAPONS_100) {
        if ((player.weapons[def.id] || 0) > 0) continue;
        const rMeta = RARITIES[def.rarity] || RARITIES.common;
        // 已有同流派武器适度提高权重，保留随机探索空间
        const schoolBias = (schoolCounts[def.school] || 0) > 0 ? 1.55 : 0.85;
        pool.push({
          uid: `weapon:${def.id}`,
          kind: 'weapon',
          id: def.id,
          school: def.school,
          schoolName: SCHOOLS_DATA[def.school]?.name || def.school,
          rarity: def.rarity,
          name: def.name,
          curLevel: 0,
          nextLevel: 1,
          desc: `${def.description}`,
          weight: rMeta.weight * schoolBias,
        });
      }
    } else if ((player.maxWeaponSlots || 3) < 6) {
      // 槽位扩容卡
      pool.push({
        uid: 'slot:expand',
        kind: 'slot',
        id: 'slot_expand',
        rarity: 'rare',
        name: '武器槽位扩容',
        curLevel: player.maxWeaponSlots,
        nextLevel: player.maxWeaponSlots + 1,
        desc: `武器携带上限 ${player.maxWeaponSlots} → ${player.maxWeaponSlots + 1}，可携带更多流派武器。`,
        weight: 1.9,
      });
    }

    // 4. 被动强化
    for (const id of PASSIVE_IDS) {
      const def = PASSIVES_DATA[id];
      const curLv = player.passives[id] || 0;
      if (curLv >= def.maxLevel) continue;
      pool.push({
        uid: `passive:${id}`,
        kind: 'passive',
        id,
        rarity: 'common',
        name: def.name,
        curLevel: curLv,
        nextLevel: curLv + 1,
        desc: def.desc,
        weight: 1.25,
      });
    }

    const result = [];
    if (this.lockedCard) {
      const match = pool.find((c) => c.uid === this.lockedCard.uid);
      if (match) result.push({ ...match, locked: true });
      this.lockedCard = null;
    }

    while (result.length < count && pool.length > 0) {
      const candidates = pool.filter((p) => !result.some((r) => r.uid === p.uid));
      if (candidates.length === 0) break;
      const picked = randPick(candidates);
      result.push({ ...picked, locked: false });
    }
    return result;
  }

  applyChoice(player, card) {
    if (card.kind === 'evolution') {
      if (!player.evolvedWeapons.includes(card.id)) {
        player.evolvedWeapons.push(card.id);
      }
    } else if (card.kind === 'slot') {
      player.maxWeaponSlots = Math.min(6, (player.maxWeaponSlots || 3) + 1);
    } else if (card.kind === 'weapon') {
      player.weapons[card.id] = (player.weapons[card.id] || 0) + 1;
    } else if (card.kind === 'passive') {
      player.passives[card.id] = (player.passives[card.id] || 0) + 1;
      const def = PASSIVES_DATA[card.id];
      if (def) def.apply(player);
    }
  }
}
