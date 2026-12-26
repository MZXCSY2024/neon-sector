import { WEAPONS_DATA, WEAPON_IDS } from '../data/weaponsData.js';
import { PASSIVES_DATA, PASSIVE_IDS } from '../data/passivesData.js';

/**
 * 升级候选卡牌生成与锁定/刷新管理
 */
export class UpgradeSystem {
  constructor() {
    this.lockedCard = null;
  }

  reset() {
    this.lockedCard = null;
  }

  generateChoices(player, count = 3) {
    const pool = [];

    for (const id of WEAPON_IDS) {
      const def = WEAPONS_DATA[id];
      const curLv = player.weapons[id] || 0;
      if (curLv >= def.maxLevel) continue;
      // 已拥有武器适度提高出现权重，仍保持随机性
      const weight = curLv > 0 ? 1.65 : 1.15;
      const nextSpec = def.levels[curLv];
      pool.push({
        uid: `weapon:${id}`,
        kind: 'weapon',
        id,
        name: def.name,
        curLevel: curLv,
        nextLevel: curLv + 1,
        desc: curLv === 0 ? `${def.desc}（解锁 Lv.1）` : `Lv.${curLv} → Lv.${curLv + 1}：${nextSpec.note}`,
        weight,
      });
    }

    for (const id of PASSIVE_IDS) {
      const def = PASSIVES_DATA[id];
      const curLv = player.passives[id] || 0;
      if (curLv >= def.maxLevel) continue;
      pool.push({
        uid: `passive:${id}`,
        kind: 'passive',
        id,
        name: def.name,
        curLevel: curLv,
        nextLevel: curLv + 1,
        desc: def.desc,
        weight: curLv > 0 ? 1.2 : 1.0,
      });
    }

    const result = [];
    if (this.lockedCard) {
      const stillValid = pool.find((c) => c.uid === this.lockedCard.uid);
      if (stillValid) {
        result.push({ ...stillValid, locked: true });
      }
      this.lockedCard = null;
    }

    while (result.length < count && pool.length > 0) {
      const candidates = pool.filter((p) => !result.some((r) => r.uid === p.uid));
      if (candidates.length === 0) break;
      const picked = this._weightedPick(candidates);
      result.push({ ...picked, locked: false });
    }
    return result;
  }

  _weightedPick(list) {
    let total = 0;
    for (let i = 0; i < list.length; i++) total += list[i].weight;
    let r = Math.random() * total;
    for (let i = 0; i < list.length; i++) {
      r -= list[i].weight;
      if (r <= 0) return list[i];
    }
    return list[list.length - 1];
  }

  applyChoice(player, card) {
    if (card.kind === 'weapon') {
      player.weapons[card.id] = (player.weapons[card.id] || 0) + 1;
    } else if (card.kind === 'passive') {
      player.passives[card.id] = (player.passives[card.id] || 0) + 1;
      const def = PASSIVES_DATA[card.id];
      if (def) def.apply(player);
    }
  }
}
