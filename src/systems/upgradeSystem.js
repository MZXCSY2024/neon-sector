import { RARITIES, WEAPONS_100, WEAPONS_MAP } from '../data/weapons100.js';
import { SCHOOLS_DATA } from '../data/schoolsData.js';
import { PASSIVES_40, PASSIVES_MAP } from '../data/passives40.js';
import { RELICS_50, RELICS_MAP, RELIC_SYNERGIES_20 } from '../data/relics50.js';

/**
 * 随机构筑升级系统（阶段3版）：
 * - 100 把武器 + 40 种被动 + 50 种遗物（含 20 组遗物联动）+ 槽位扩容 + 神话进化
 * - SeededRNG 可复现抽卡 + 稀有度权重 + 流派偏置 + 防重复保底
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
    const ownedRelics = new Set(player.relics || []);

    // 1. 神话进化卡（满足条件最高权重）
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
          weight: 9.0,
        });
      }
    }

    // 2. 已拥有武器升级（最高 8 级）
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
        weight: 2.5,
      });
    }

    // 3. 新武器（有空槽时加入池）
    if (hasOpenSlot) {
      for (const def of WEAPONS_100) {
        if ((player.weapons[def.id] || 0) > 0) continue;
        const rMeta = RARITIES[def.rarity] || RARITIES.common;
        const schoolBias = (schoolCounts[def.school] || 0) > 0 ? 1.55 : 0.8;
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
          desc: def.description,
          weight: rMeta.weight * schoolBias,
        });
      }
    } else if ((player.maxWeaponSlots || 3) < 6) {
      pool.push({
        uid: 'slot:expand',
        kind: 'slot',
        id: 'slot_expand',
        rarity: 'rare',
        name: '武器槽位扩容',
        curLevel: player.maxWeaponSlots,
        nextLevel: player.maxWeaponSlots + 1,
        desc: `武器携带上限 ${player.maxWeaponSlots} → ${player.maxWeaponSlots + 1}。`,
        weight: 2.1,
      });
    }

    // 4. 40 种被动技能池（每次抽样部分候选以防稀释）
    for (const def of PASSIVES_40) {
      const curLv = player.passives[def.id] || 0;
      if (curLv >= def.maxLevel) continue;
      pool.push({
        uid: `passive:${def.id}`,
        kind: 'passive',
        id: def.id,
        rarity: curLv > 0 ? 'rare' : 'common',
        name: def.name,
        curLevel: curLv,
        nextLevel: curLv + 1,
        desc: def.desc,
        weight: curLv > 0 ? 0.55 : 0.34,
      });
    }

    // 5. 50 种独特遗物池（未持有时可抽取）
    for (const rel of RELICS_50) {
      if (ownedRelics.has(rel.id)) continue;
      const rMeta = RARITIES[rel.rarity] || RARITIES.rare;
      pool.push({
        uid: `relic:${rel.id}`,
        kind: 'relic',
        id: rel.id,
        rarity: rel.rarity,
        name: `遗物 · ${rel.name}`,
        curLevel: 0,
        nextLevel: 1,
        desc: rel.desc,
        weight: rMeta.weight * 0.42,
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
      const def = PASSIVES_MAP[card.id];
      if (def) def.apply(player);
    } else if (card.kind === 'relic') {
      if (!player.relics) player.relics = [];
      if (!player.relicSynergies) player.relicSynergies = [];
      if (!player.relics.includes(card.id)) {
        player.relics.push(card.id);
        const rel = RELICS_MAP[card.id];
        if (rel) rel.apply(player);
        // 自动检查 20 组遗物联动
        for (const syn of RELIC_SYNERGIES_20) {
          if (player.relicSynergies.includes(syn.id)) continue;
          if (syn.req.every((rid) => player.relics.includes(rid))) {
            player.relicSynergies.push(syn.id);
            syn.bonus(player);
          }
        }
      }
    }
  }
}
