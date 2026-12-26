import { SCHOOLS_DATA } from '../data/schoolsData.js';
import { SYNERGIES_DATA } from '../data/synergiesData.js';
import { WEAPONS_MAP } from '../data/weapons100.js';

/**
 * 流派识别、共鸣计算与跨流派联动系统
 */
export class SchoolSystem {
  constructor() {
    this.schoolCounts = {};
    this.activeResonances = [];
    this.activeSynergies = [];
    this.synergyKeys = new Set();
    this.mods = this._emptyMods();
  }

  _emptyMods() {
    return {
      damageMult: 0,
      fireRateMult: 0,
      critRate: 0,
      critMult: 0,
      moveSpeedMult: 0,
      rangeMult: 0,
      areaMult: 0,
      projCountBonus: 0,
      projSpeedMult: 0,
      pierceBonus: 0,
      cdr: 0,
      summonMult: 0,
      statusDmgMult: 0,
      statusDurMult: 0,
      reactionMult: 0,
      lifesteal: 0,
      regen: 0,
      armor: 0,
      dodge: 0,
      thorns: 0,
      pickupMult: 0,
      maxHpBonus: 0,
      maxShieldBonus: 0,
      eliteDmgBonus: 0,
      lowHpDmgBonus: 0,
      executeBonus: 0,
      ultimates: [],
    };
  }

  recalculate(playerWeapons) {
    this.schoolCounts = {};
    this.activeResonances = [];
    this.activeSynergies = [];
    this.synergyKeys.clear();
    this.mods = this._emptyMods();

    for (const [weaponId, lv] of Object.entries(playerWeapons || {})) {
      if (lv <= 0) continue;
      const w = WEAPONS_MAP[weaponId];
      if (!w) continue;
      this.schoolCounts[w.school] = (this.schoolCounts[w.school] || 0) + 1;
    }

    // 计算 20 流派共鸣层数
    for (const [schoolId, count] of Object.entries(this.schoolCounts)) {
      const def = SCHOOLS_DATA[schoolId];
      if (!def || !def.tiers) continue;
      for (const tier of [2, 3, 4, 5]) {
        if (count >= tier && def.tiers[tier]) {
          const t = def.tiers[tier];
          this.activeResonances.push({
            schoolId,
            schoolName: def.name,
            color: def.color,
            tier,
            name: t.name,
            desc: t.desc,
          });
          this._mergeMods(t.mods);
        }
      }
    }

    // 计算 32 组跨流派实战联动
    for (let i = 0; i < SYNERGIES_DATA.length; i++) {
      const syn = SYNERGIES_DATA[i];
      const [a, b] = syn.schools;
      if ((this.schoolCounts[a] || 0) >= 1 && (this.schoolCounts[b] || 0) >= 1) {
        this.activeSynergies.push(syn);
        this.synergyKeys.add(syn.effectKey);
        this._applySynergyStatMods(syn.effectKey);
      }
    }

    return this.mods;
  }

  _mergeMods(src) {
    if (!src) return;
    for (const [k, v] of Object.entries(src)) {
      if (k === 'ultimate') {
        this.mods.ultimates.push(v);
      } else if (typeof v === 'number' && k in this.mods) {
        this.mods[k] += v;
      }
    }
  }

  _applySynergyStatMods(key) {
    switch (key) {
      case 'summon_drone_boost': this.mods.summonMult += 0.32; this.mods.fireRateMult += 0.08; break;
      case 'sword_shadow_mark': this.mods.critRate += 0.1; break;
      case 'explosive_gravity_pull': this.mods.areaMult += 0.28; break;
      case 'holy_aegis': this.mods.maxShieldBonus += 45; break;
      case 'sound_laser_pierce': this.mods.pierceBonus += 2; break;
      case 'nature_poison_bloom': this.mods.statusDmgMult += 0.3; this.mods.regen += 1.5; break;
      case 'drone_laser_link': this.mods.rangeMult += 0.2; this.mods.damageMult += 0.2; break;
      case 'sword_holy_slayer': this.mods.eliteDmgBonus += 0.3; break;
      case 'chaos_time_crit': this.mods.cdr += 0.14; break;
      case 'sound_blast': this.mods.areaMult += 0.22; this.mods.damageMult += 0.18; break;
      case 'nature_holy_grace': this.mods.maxHpBonus += 50; this.mods.regen += 2.0; break;
      case 'defense_blood_thorn': this.mods.armor += 0.1; break;
      case 'gun_shadow_snipe': this.mods.critMult += 0.35; break;
      case 'lightning_sword_arc': this.mods.fireRateMult += 0.15; break;
      case 'poison_curse_dot': this.mods.statusDmgMult += 0.32; this.mods.statusDurMult += 0.22; break;
      case 'summon_nature_heal': this.mods.summonMult += 0.28; this.mods.regen += 1.5; break;
      case 'chaos_gun_volley': this.mods.projCountBonus += 1; this.mods.critRate += 0.08; break;
      case 'time_gravity_field': this.mods.cdr += 0.12; this.mods.areaMult += 0.2; break;
      case 'drone_defense_wall': this.mods.maxShieldBonus += 40; this.mods.armor += 0.08; break;
      case 'holy_lightning_smite': this.mods.eliteDmgBonus += 0.28; break;
      default: break;
    }
  }

  hasSynergy(effectKey) {
    return this.synergyKeys.has(effectKey);
  }
}
