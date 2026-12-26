import { SCHOOLS_DATA } from './schoolsData.js';

/**
 * 稀有度定义：影响出现权重、成长潜力与视觉标识，不简单制造数值碾压
 */
export const RARITIES = {
  common: { id: 'common', name: '普通', color: '#cbd5e1', weight: 1.0, lvlGrowth: 0.22 },
  rare: { id: 'rare', name: '稀有', color: '#38bdf8', weight: 0.72, lvlGrowth: 0.24 },
  epic: { id: 'epic', name: '史诗', color: '#a855f7', weight: 0.45, lvlGrowth: 0.26 },
  legendary: { id: 'legendary', name: '传说', color: '#f59e0b', weight: 0.25, lvlGrowth: 0.28 },
  mythic: { id: 'mythic', name: '神话', color: '#fb7185', weight: 0.12, lvlGrowth: 0.30 },
};

/**
 * 统一构造武器对象与 8 级成长曲线（含 Lv.3 / Lv.5 / Lv.8 机制质变）
 */
function w(id, name, school, rarity, archetype, desc, cfg, evo) {
  const schoolColor = SCHOOLS_DATA[school]?.color || '#22d3ee';
  const rMeta = RARITIES[rarity] || RARITIES.common;
  const baseDamage = cfg.dmg;
  const attackInterval = cfg.cd;
  const range = cfg.range || 440;
  const projectileSpeed = cfg.spd || 380;
  const projectileCount = cfg.cnt || 1;
  const penetration = cfg.pierce || 1;
  const criticalChance = cfg.crit || 0.05;
  const areaMultiplier = cfg.area || 1;
  const duration = cfg.dur || 0;

  // 8 级真实成长表
  const upgradeLevels = [];
  for (let lv = 1; lv <= 8; lv++) {
    const dmgScale = 1 + (lv - 1) * rMeta.lvlGrowth;
    const cdScale = Math.pow(0.955, lv - 1);
    const cntBonus = lv >= 8 ? 2 : lv >= 5 ? 1 : lv >= 3 && projectileCount >= 1 && archetype !== 'zone' && archetype !== 'summon' ? 1 : 0;
    const pierceBonus = lv >= 6 ? 2 : lv >= 3 ? 1 : 0;
    const areaBonus = (lv - 1) * 0.06;
    let note = `伤害 ${Math.round(baseDamage * dmgScale)}，冷却 ${(attackInterval * cdScale).toFixed(2)}s`;
    if (lv === 3) note += '，机制增强（数量/穿透 +1）';
    else if (lv === 5) note += '，高阶质变（额外齐射/范围扩展）';
    else if (lv === 8) note += '，满级突破（解锁进化条件）';

    upgradeLevels.push({
      level: lv,
      damage: Math.round(baseDamage * dmgScale),
      cooldown: Number((attackInterval * cdScale).toFixed(2)),
      range: Math.round(range * (1 + (lv - 1) * 0.04)),
      speed: Math.round(projectileSpeed * (1 + (lv - 1) * 0.03)),
      count: projectileCount + cntBonus,
      pierce: penetration + pierceBonus,
      area: Number((areaMultiplier + areaBonus).toFixed(2)),
      duration: duration ? Number((duration * (1 + (lv - 1) * 0.08)).toFixed(2)) : 0,
      note,
    });
  }

  return {
    id,
    name,
    school,
    description: desc,
    rarity,
    damageType: cfg.dmgType || school,
    archetype,
    color: cfg.color || schoolColor,
    baseDamage,
    attackInterval,
    range,
    projectileSpeed,
    projectileCount,
    penetration,
    criticalChance,
    areaMultiplier,
    duration,
    statusEffect: cfg.status || null,
    specialEffect: cfg.special || {},
    upgradeLevels,
    maxLevel: 8,
    evolutionRequirements: {
      level: 8,
      minSchoolCount: evo.reqSchool || 2,
      passive: evo.reqPassive || null,
    },
    evolution: {
      name: evo.name,
      desc: evo.desc,
      bonusMult: evo.bonusMult || 1.48,
      extraCount: evo.extraCount || 1,
      extraArea: evo.extraArea || 0.25,
    },
  };
}

/**
 * 完整 20 流派 × 5 把专属武器 = 100 把独立可玩武器
 * 每一把都映射到 weaponSystem.js 的真实战斗原型并拥有独特参数、状态与进化形态
 */
export const WEAPONS_100 = [
  // ================= 01. 元素法师 (elemental) =================
  w('elem_fireball', '烈焰法球', 'elemental', 'common', 'projectile', '命中爆炸并留下持续燃烧区域。',
    { dmg: 22, cd: 1.05, range: 480, spd: 340, cnt: 1, status: 'burn', special: { splash: 58, leaveZone: 'fire', zoneDur: 2.8 } },
    { name: '炼狱日冕', desc: '双倍火球爆炸并留下超大熔岩域。', reqSchool: 2, bonusMult: 1.5 }),
  w('elem_frost_nova', '寒冰新星', 'elemental', 'common', 'nova', '释放扩散冰环，冻结附近敌人。',
    { dmg: 24, cd: 1.65, range: 170, status: 'freeze', special: { radius: 155 } },
    { name: '极光冰环', desc: '双重冰环连发，冻结时间翻倍。', reqSchool: 2, extraArea: 0.4 }),
  w('elem_thunder_staff', '雷霆权杖', 'elemental', 'rare', 'chain', '锁定目标释放连锁闪电。',
    { dmg: 26, cd: 1.0, range: 450, status: 'shock', special: { chains: 4 } },
    { name: '九霄雷杖', desc: '连锁次数大幅增加并附加过载爆伤。', reqSchool: 2, extraCount: 2 }),
  w('elem_arcane_bolt', '奥术飞弹', 'elemental', 'common', 'homing', '连续发射自动追踪的奥术魔法弹。',
    { dmg: 16, cd: 0.72, range: 520, spd: 400, cnt: 2, status: 'shock', special: { splash: 26 } },
    { name: '星穹奥术', desc: '齐射多重奥术弹幕，命中附带元素感电。', reqSchool: 2, extraCount: 2 }),
  w('elem_storm', '元素风暴', 'elemental', 'mythic', 'orbit', '火、冰、雷三元素球环绕高速打击。',
    { dmg: 24, cd: 0.28, cnt: 3, range: 115, status: 'burn', special: { orbitRadius: 96, spinSpeed: 3.6, multiElement: true } },
    { name: '混沌元素环', desc: '元素风暴扩张并同时施加火冰雷反应。', reqSchool: 3, extraCount: 2, extraArea: 0.3 }),

  // ================= 02. 剑术宗师 (sword) =================
  w('sword_soul', '追魂剑', 'sword', 'common', 'homing', '御剑追踪最近敌人，穿透后继续索敌。',
    { dmg: 23, cd: 0.9, range: 470, spd: 440, cnt: 1, pierce: 2, special: { splash: 18 } },
    { name: '噬魂仙剑', desc: '多柄追魂剑同时游走收割。', reqSchool: 2, extraCount: 2 }),
  w('sword_whirl', '旋风剑', 'sword', 'common', 'orbit', '围绕玩家高速旋转并击退近敌。',
    { dmg: 18, cd: 0.3, cnt: 2, range: 90, special: { orbitRadius: 76, spinSpeed: 3.5, knockback: 110 } },
    { name: '剑刃风暴', desc: '扩大旋转半径并提升斩击频率。', reqSchool: 2, extraCount: 2 }),
  w('sword_array', '飞剑阵', 'sword', 'rare', 'orbit', '多把飞剑组成防御剑阵环绕切割。',
    { dmg: 21, cd: 0.26, cnt: 4, range: 120, special: { orbitRadius: 108, spinSpeed: 2.9, knockback: 95 } },
    { name: '诛仙剑阵', desc: '剑阵范围扩张并高频释放剑气。', reqSchool: 2, extraCount: 2 }),
  w('sword_moon', '斩月刀', 'sword', 'epic', 'arcSlash', '蓄力挥出大范围银白弧形剑气。',
    { dmg: 44, cd: 1.35, range: 190, crit: 0.14, special: { arc: 1.9, radius: 175 } },
    { name: '新月绝斩', desc: '斩击弧度覆盖前方大半场并大幅暴击。', reqSchool: 2, extraArea: 0.35 }),
  w('sword_rain', '万剑归宗', 'sword', 'mythic', 'swordRain', '从天召唤大量飞剑齐射范围内敌人。',
    { dmg: 25, cd: 1.85, range: 520, cnt: 6, pierce: 2 },
    { name: '天剑归墟', desc: '召唤双倍飞剑雨覆盖全屏。', reqSchool: 3, extraCount: 4 }),

  // ================= 03. 枪械专家 (gun) =================
  w('gun_pistol', '自动手枪', 'gun', 'common', 'projectile', '高频精准单体射击。',
    { dmg: 15, cd: 0.36, range: 500, spd: 580, cnt: 1, pierce: 1 },
    { name: '双持脉冲枪', desc: '高频双发点射并提升穿透。', reqSchool: 2, extraCount: 1 }),
  w('gun_shotgun', '散射霰弹枪', 'gun', 'common', 'burst', '扇形发射多枚金属弹丸压制近敌。',
    { dmg: 13, cd: 1.15, range: 320, spd: 520, cnt: 5, special: { spread: 0.65 } },
    { name: '重装裂片炮', desc: '大扇形弹幕附带强力击退。', reqSchool: 2, extraCount: 3 }),
  w('gun_rifle', '穿甲步枪', 'gun', 'rare', 'projectile', '高速穿甲弹贯穿一条直线上的多个敌人。',
    { dmg: 28, cd: 0.68, range: 580, spd: 720, cnt: 1, pierce: 4, crit: 0.1 },
    { name: '电磁穿透枪', desc: '穿透上限大幅提升并强化暴击。', reqSchool: 2, extraCount: 1 }),
  w('gun_sniper', '重型狙击枪', 'gun', 'epic', 'beam', '低频高伤害锁定狙击，必带穿透与高暴击。',
    { dmg: 76, cd: 1.8, range: 690, pierce: 5, crit: 0.28, special: { beamWidth: 5 } },
    { name: '轨道歼灭狙', desc: '毁灭级狙击光束穿透全场。', reqSchool: 2, bonusMult: 1.55 }),
  w('gun_missile', '智能导弹发射器', 'gun', 'legendary', 'homing', '多目标自动追踪高爆导弹齐射。',
    { dmg: 30, cd: 1.32, range: 590, spd: 400, cnt: 3, special: { splash: 58 } },
    { name: '星群制导阵列', desc: '导弹数量翻倍并扩大溅射半径。', reqSchool: 3, extraCount: 3 }),

  // ================= 04. 召唤师 (summon) =================
  w('sum_wolf', '幽灵狼', 'summon', 'common', 'summon', '召唤高速狼群主动追击咬杀敌人。',
    { dmg: 17, cd: 3.4, dur: 9, cnt: 2, special: { summonType: 'wolf', maxSummons: 4 } },
    { name: '苍穹狼王', desc: '狼群数量与移速显著强化。', reqSchool: 2, extraCount: 2 }),
  w('sum_skeleton', '骷髅战士', 'summon', 'common', 'summon', '召唤近战骷髅单位拦截敌人。',
    { dmg: 22, cd: 3.8, dur: 10, cnt: 2, special: { summonType: 'skeleton', maxSummons: 4 } },
    { name: '不死禁卫', desc: '重装骨卫造成高额范围顺劈。', reqSchool: 2, extraCount: 2 }),
  w('sum_turret', '魔法炮台', 'summon', 'rare', 'summon', '部署定点自动射击的奥术炮台。',
    { dmg: 20, cd: 4.5, dur: 12, cnt: 1, special: { summonType: 'turret', maxSummons: 3 } },
    { name: '虚空堡垒炮', desc: '炮台射速与弹幕数量大幅增加。', reqSchool: 2, extraCount: 1 }),
  w('sum_familiar', '虚空使魔', 'summon', 'epic', 'summon', '召唤悬浮使魔连续发射追踪弹。',
    { dmg: 23, cd: 4.2, dur: 11, cnt: 1, special: { summonType: 'familiar', maxSummons: 3 } },
    { name: '深渊大魔导', desc: '使魔齐射多重追踪能量弹。', reqSchool: 2, extraCount: 1 }),
  w('sum_golem', '远古巨像', 'summon', 'mythic', 'summon', '召唤大型巨像震荡碾压敌群。',
    { dmg: 46, cd: 6.5, dur: 14, cnt: 1, special: { summonType: 'golem', maxSummons: 2 } },
    { name: '泰坦战神像', desc: '巨像攻击释放震荡波横扫战场。', reqSchool: 3, bonusMult: 1.55 }),

  // ================= 05. 毒素瘟疫 (poison) =================
  w('poi_needle', '毒液飞针', 'poison', 'common', 'projectile', '高频射出毒针并叠加中毒层数。',
    { dmg: 14, cd: 0.48, range: 460, spd: 500, cnt: 2, status: 'poison' },
    { name: '剧毒针雨', desc: '扇形连射毒针快速叠满剧毒。', reqSchool: 2, extraCount: 2 }),
  w('poi_bomb', '瘟疫炸弹', 'poison', 'common', 'projectile', '爆炸并向周围扩散剧毒云雾。',
    { dmg: 22, cd: 1.35, range: 450, spd: 310, status: 'poison', special: { splash: 68, leaveZone: 'poison', zoneDur: 3.4 } },
    { name: '黑死灾厄弹', desc: '毒雾持续扩大并附加腐蚀破甲。', reqSchool: 2, extraArea: 0.35 }),
  w('poi_vine', '腐蚀藤蔓', 'poison', 'rare', 'zone', '在敌群生成腐蚀藤蔓持续缠绕毒伤。',
    { dmg: 14, cd: 2.3, range: 400, dur: 4.5, status: 'poison', special: { zoneType: 'vine', radius: 78 } },
    { name: '噬骨毒藤林', desc: '大幅扩展藤蔓区域并附带强力减速。', reqSchool: 2, extraArea: 0.4 }),
  w('poi_fountain', '毒雾喷泉', 'poison', 'epic', 'zone', '喷涌形成大范围持久毒雾区。',
    { dmg: 16, cd: 2.9, range: 360, dur: 5.5, status: 'poison', special: { zoneType: 'poison', radius: 105 } },
    { name: '剧毒沼泽', desc: '毒雾伤害暴增且覆盖面积巨大。', reqSchool: 2, extraArea: 0.45 }),
  w('poi_heart', '瘟疫之心', 'poison', 'legendary', 'nova', '脉动扩散剧毒新星，传染附近敌人。',
    { dmg: 30, cd: 1.9, range: 210, status: 'poison', special: { radius: 205 } },
    { name: '终焉疫核', desc: '脉动速度翻倍，感染目标持续爆炸。', reqSchool: 3, extraArea: 0.35 }),

  // ================= 06. 暗影刺客 (shadow) =================
  w('sha_dagger', '暗影匕首', 'shadow', 'common', 'projectile', '优先锁定低血量敌人快速收割。',
    { dmg: 22, cd: 0.52, range: 460, spd: 580, cnt: 1, crit: 0.16, status: 'mark', special: { targetLowHp: true } },
    { name: '绝命影刃', desc: '双发匕首精准狙杀残血目标。', reqSchool: 2, extraCount: 2 }),
  w('sha_clone', '影分身', 'shadow', 'rare', 'summon', '生成影分身协助复制远程攻击。',
    { dmg: 20, cd: 5.2, dur: 10, cnt: 1, status: 'mark', special: { summonType: 'shadowClone', maxSummons: 2 } },
    { name: '万象影傀', desc: '同时维持多名高伤害暗影分身。', reqSchool: 2, extraCount: 1 }),
  w('sha_scythe', '虚空镰刀', 'shadow', 'epic', 'arcSlash', '大弧度收割并附加暗影标记与处决加成。',
    { dmg: 38, cd: 1.2, range: 175, crit: 0.18, status: 'mark', special: { arc: 2.3, radius: 160 } },
    { name: '冥界死镰', desc: '双倍镰刀弧光收割大片敌人。', reqSchool: 2, extraArea: 0.35 }),
  w('sha_blink_mark', '瞬影标记', 'shadow', 'rare', 'execute', '锁定高危/低血目标执行瞬影重击。',
    { dmg: 52, cd: 1.55, range: 520, crit: 0.22, status: 'mark', special: { executeMult: 1.75 } },
    { name: '影杀连锁', desc: '连续瞬击多个标记目标。', reqSchool: 2, extraCount: 2 }),
  w('sha_reaper', '死神降临', 'shadow', 'mythic', 'execute', '周期性对全场多目标执行暗影处决。',
    { dmg: 68, cd: 2.1, range: 600, cnt: 3, crit: 0.25, status: 'mark', special: { executeMult: 2.0 } },
    { name: '永夜审判', desc: '处决数量翻倍，残血目标直接斩杀。', reqSchool: 3, extraCount: 3 }),

  // ================= 07. 激光科技 (laser) =================
  w('las_pointer', '激光指针', 'laser', 'common', 'beam', '高频精准照射锁定目标并穿透。',
    { dmg: 22, cd: 0.85, range: 470, pierce: 3, special: { beamWidth: 4 } },
    { name: '超频光束', desc: '双束同步照射并强化穿透。', reqSchool: 2, extraCount: 1 }),
  w('las_prism', '棱镜光束', 'laser', 'rare', 'prismBeam', '命中敌人后分裂折射出二级激光。',
    { dmg: 25, cd: 1.05, range: 480, pierce: 2, special: { beamWidth: 5, splitCount: 2 } },
    { name: '万象棱镜', desc: '分裂光束数量提升至四道。', reqSchool: 2, extraCount: 2 }),
  w('las_grid', '激光网格', 'laser', 'epic', 'zone', '生成交叉高温激光网持续切割敌人。',
    { dmg: 18, cd: 2.8, range: 400, dur: 4.5, special: { zoneType: 'laserGrid', radius: 92 } },
    { name: '光子禁区', desc: '扩大网格范围并显著提高切割频率。', reqSchool: 2, extraArea: 0.4 }),
  w('las_plasma', '等离子炮', 'laser', 'legendary', 'beam', '蓄力释放高能宽幅离子光束贯穿全线。',
    { dmg: 64, cd: 1.65, range: 640, pierce: 7, crit: 0.14, special: { beamWidth: 11 } },
    { name: '超新星离子炮', desc: '宽幅毁灭光束瞬间融化敌群。', reqSchool: 2, bonusMult: 1.55 }),
  w('las_satellite', '卫星光环', 'laser', 'mythic', 'satSweep', '轨道卫星持续旋转激光扫射战场。',
    { dmg: 28, cd: 0.42, range: 520, cnt: 2, pierce: 4, special: { beamWidth: 7 } },
    { name: '天基歼星阵', desc: '多道卫星光束同步扫射全场。', reqSchool: 3, extraCount: 2 }),

  // ================= 08. 爆炸工程 (explosive) =================
  w('exp_mine', '地雷', 'explosive', 'common', 'mine', '在身旁布设感应地雷，敌人靠近引爆。',
    { dmg: 38, cd: 1.6, dur: 14, special: { zoneType: 'mine', radius: 85, triggerRadius: 42 } },
    { name: '高爆感应雷', desc: '地雷范围大幅扩张并连环布设。', reqSchool: 2, extraArea: 0.35 }),
  w('exp_time_bomb', '定时炸弹', 'explosive', 'common', 'mine', '投放定时炸弹，延迟后产生巨型爆破。',
    { dmg: 56, cd: 2.0, dur: 1.8, special: { zoneType: 'timeBomb', radius: 115 } },
    { name: '裂变定时雷', desc: '爆炸伤害与半径大幅增强。', reqSchool: 2, extraArea: 0.4 }),
  w('exp_rocket', '火箭炮', 'explosive', 'rare', 'projectile', '发射重型火箭弹造成大范围爆炸。',
    { dmg: 36, cd: 1.25, range: 560, spd: 370, special: { splash: 82 } },
    { name: '双管重型火箭', desc: '双发高爆火箭覆盖广域。', reqSchool: 2, extraCount: 1, extraArea: 0.25 }),
  w('exp_chain', '连锁炸药', 'explosive', 'epic', 'projectile', '命中爆炸并在周围二次引爆连锁爆点。',
    { dmg: 30, cd: 1.35, range: 500, spd: 360, special: { splash: 68, chainBlast: true } },
    { name: '连环灾变弹', desc: '引发多重连锁震爆横扫敌阵。', reqSchool: 2, extraCount: 1 }),
  w('exp_reactor', '核心反应堆', 'explosive', 'legendary', 'nova', '周期性触发高能核心大爆炸。',
    { dmg: 78, cd: 2.8, range: 215, special: { radius: 210 } },
    { name: '超临界反应堆', desc: '核爆范围覆盖大半战场。', reqSchool: 3, extraArea: 0.45 }),

  // ================= 09. 生命吸取 (blood) =================
  w('bld_blade', '嗜血之刃', 'blood', 'common', 'arcSlash', '弧形挥砍并按命中伤害恢复生命。',
    { dmg: 26, cd: 1.05, range: 145, special: { arc: 1.8, radius: 138, lifesteal: 0.08 } },
    { name: '血饮魔刃', desc: '大幅提升吸血与斩击范围。', reqSchool: 2, extraArea: 0.3 }),
  w('bld_missile', '血液飞弹', 'blood', 'common', 'homing', '追踪敌军吸取生命能量返还玩家。',
    { dmg: 19, cd: 0.95, range: 490, spd: 380, cnt: 1, special: { splash: 22, lifesteal: 0.06 } },
    { name: '猩红噬魂弹', desc: '多重血弹持续续航输出。', reqSchool: 2, extraCount: 2 }),
  w('bld_pool', '血池', 'blood', 'rare', 'zone', '生成持续沸腾血池，伤敌并治疗玩家。',
    { dmg: 14, cd: 3.1, range: 300, dur: 4.8, special: { zoneType: 'blood', radius: 98, lifesteal: 0.1 } },
    { name: '无尽血海', desc: '血池范围大幅扩张并强效治疗。', reqSchool: 2, extraArea: 0.4 }),
  w('bld_tentacle', '猩红触手', 'blood', 'epic', 'chain', '同时穿刺多个目标并汲取生命。',
    { dmg: 28, cd: 1.12, range: 380, special: { chains: 5, lifesteal: 0.09 } },
    { name: '深渊血触', desc: '链接目标暴增形成吸血网。', reqSchool: 2, extraCount: 2 }),
  w('bld_altar', '血神祭坛', 'blood', 'mythic', 'nova', '消耗少量生命爆发毁灭血浪。',
    { dmg: 85, cd: 2.35, range: 230, special: { radius: 220, hpCost: 4 } },
    { name: '猩红神域', desc: '爆发极高伤害并附带强劲回血反馈。', reqSchool: 3, bonusMult: 1.55 }),

  // ================= 10. 冰霜控制 (frost) =================
  w('fro_icicle', '冰锥', 'frost', 'common', 'projectile', '高速穿透冰锥并使敌人减速。',
    { dmg: 20, cd: 0.72, range: 500, spd: 520, cnt: 1, pierce: 3, status: 'slow' },
    { name: '极光冰枪', desc: '多发穿透冰枪冰封直线敌群。', reqSchool: 2, extraCount: 2 }),
  w('fro_mine', '寒霜地雷', 'frost', 'common', 'mine', '触雷引爆并冻结周围敌人。',
    { dmg: 28, cd: 1.9, dur: 14, status: 'freeze', special: { zoneType: 'frostMine', radius: 105, triggerRadius: 48 } },
    { name: '冰晶陷阱', desc: '冰冻范围大幅提升并触发碎裂伤害。', reqSchool: 2, extraArea: 0.38 }),
  w('fro_ring', '冰晶环', 'frost', 'rare', 'orbit', '旋转冰晶切割近身敌人并持续减速。',
    { dmg: 19, cd: 0.32, cnt: 3, range: 98, status: 'slow', special: { orbitRadius: 88, spinSpeed: 2.8 } },
    { name: '永冻光环', desc: '更多冰晶环绕并附加冻结概率。', reqSchool: 2, extraCount: 2 }),
  w('fro_wall', '冰墙', 'frost', 'epic', 'zone', '生成低温冰障持续冻结减速路径敌人。',
    { dmg: 16, cd: 3.4, range: 360, dur: 5.2, status: 'freeze', special: { zoneType: 'iceWall', radius: 100 } },
    { name: '寒冰堡垒', desc: '大范围低温封锁带冻结敌群。', reqSchool: 2, extraArea: 0.4 }),
  w('fro_zero', '绝对零度', 'frost', 'mythic', 'nova', '超大范围瞬间冻结敌人并造成碎裂伤害。',
    { dmg: 60, cd: 2.75, range: 265, status: 'freeze', special: { radius: 260 } },
    { name: '终极冰河', desc: '全屏级霜爆并大幅放大碎裂伤害。', reqSchool: 3, extraArea: 0.35 }),

  // ================= 11. 雷电连锁 (lightning) =================
  w('lit_dagger', '电弧匕首', 'lightning', 'common', 'projectile', '高速飞刃命中附加感电层数。',
    { dmg: 18, cd: 0.56, range: 460, spd: 560, cnt: 1, pierce: 2, status: 'shock' },
    { name: '雷刃飞矢', desc: '高频多重电弧匕首撕裂敌群。', reqSchool: 2, extraCount: 2 }),
  w('lit_chain', '闪电链', 'lightning', 'common', 'chain', '在敌人之间高速跳跃电击。',
    { dmg: 22, cd: 0.92, range: 440, status: 'shock', special: { chains: 5 } },
    { name: '无限雷链', desc: '跳跃次数激增，暴击引爆感电。', reqSchool: 2, extraCount: 3 }),
  w('lit_emp', '电磁脉冲', 'lightning', 'rare', 'nova', '释放扩散电磁波击晕并感电附近敌人。',
    { dmg: 28, cd: 1.75, range: 190, status: 'shock', special: { radius: 185 } },
    { name: '超载电磁网', desc: '脉冲范围扩张并大幅缩短冷却。', reqSchool: 2, extraArea: 0.35 }),
  w('lit_cloud', '雷云', 'lightning', 'epic', 'zone', '随机区域召唤持续降雷轰击敌人。',
    { dmg: 22, cd: 2.8, range: 450, dur: 5.0, status: 'shock', special: { zoneType: 'thunderCloud', radius: 96 } },
    { name: '风暴眼', desc: '超大雷云持续高频劈下雷霆。', reqSchool: 2, extraArea: 0.4 }),
  w('lit_mjolnir', '雷神之锤', 'lightning', 'mythic', 'meteor', '巨型雷锤砸落触发大范围连锁雷暴。',
    { dmg: 76, cd: 2.25, range: 520, status: 'shock', special: { radius: 145, chainBonus: 3 } },
    { name: '神罚天锤', desc: '双锤连落触发灭世雷暴链。', reqSchool: 3, extraCount: 1, extraArea: 0.35 }),

  // ================= 12. 机械无人机 (drone) =================
  w('drn_scout', '侦察无人机', 'drone', 'common', 'summon', '自动索敌环绕射击的轻型无人机。',
    { dmg: 15, cd: 4.0, dur: 12, cnt: 1, special: { summonType: 'scoutDrone', maxSummons: 4 } },
    { name: '猎隼无人机', desc: '双机编队高频率激光点射。', reqSchool: 2, extraCount: 2 }),
  w('drn_defense', '防御无人机', 'drone', 'common', 'summon', '贴身拦截靠近玩家的近战敌人。',
    { dmg: 20, cd: 4.2, dur: 12, cnt: 1, special: { summonType: 'defenseDrone', maxSummons: 3 } },
    { name: '铁卫无人机', desc: '强化近距撞击并附带强击退。', reqSchool: 2, extraCount: 1 }),
  w('drn_repair', '修复无人机', 'drone', 'rare', 'summon', '持续为玩家恢复生命值并提供辅助火力。',
    { dmg: 10, cd: 5.5, dur: 13, cnt: 1, special: { summonType: 'repairDrone', maxSummons: 2 } },
    { name: '纳米医疗机', desc: '治疗效率翻倍并附带护盾补充。', reqSchool: 2, extraCount: 1 }),
  w('drn_swarm', '蜂群无人机', 'drone', 'epic', 'summon', '大量小型无人机协同围攻敌人。',
    { dmg: 12, cd: 3.8, dur: 10, cnt: 3, special: { summonType: 'swarmDrone', maxSummons: 7 } },
    { name: '灾厄蜂群', desc: '蜂群数量上限极大扩充。', reqSchool: 2, extraCount: 3 }),
  w('drn_mothership', '母舰核心', 'drone', 'mythic', 'summon', '部署生产型母舰持续放出追踪无人机弹。',
    { dmg: 32, cd: 6.2, dur: 15, cnt: 1, special: { summonType: 'mothership', maxSummons: 2 } },
    { name: '星际母舰', desc: '重型火力平台覆盖全屏支援。', reqSchool: 3, bonusMult: 1.5 }),

  // ================= 13. 重力空间 (gravity) =================
  w('grv_orb', '引力球', 'gravity', 'common', 'gravity', '释放引力球持续吸附并压伤附近敌人。',
    { dmg: 15, cd: 2.3, range: 430, dur: 3.2, special: { zoneType: 'gravity', radius: 105, pull: 120 } },
    { name: '超重引力核', desc: '吸附力与伤害半径大幅提升。', reqSchool: 2, extraArea: 0.35 }),
  w('grv_blackhole', '黑洞', 'gravity', 'legendary', 'gravity', '强力黑洞持续拉扯聚集并撕裂敌人。',
    { dmg: 22, cd: 3.6, range: 460, dur: 4.5, special: { zoneType: 'blackhole', radius: 145, pull: 195 } },
    { name: '事件视界', desc: '黑洞范围大幅扩张，逃逸不可能。', reqSchool: 2, extraArea: 0.4 }),
  w('grv_rift', '空间裂隙', 'gravity', 'rare', 'beam', '撕开空间裂隙对直线敌人造成穿透重击。',
    { dmg: 36, cd: 1.25, range: 520, pierce: 5, special: { beamWidth: 8 } },
    { name: '维度断层', desc: '多道空间裂隙交错撕裂敌群。', reqSchool: 2, extraCount: 2 }),
  w('grv_wave', '重力波', 'gravity', 'common', 'nova', '周期性释放强击退重力波保护自身。',
    { dmg: 22, cd: 1.75, range: 175, special: { radius: 170, knockback: 210 } },
    { name: '星震波纹', desc: '超大击退波震飞所有近身敌人。', reqSchool: 2, extraArea: 0.35 }),
  w('grv_singularity', '奇点坍缩', 'gravity', 'mythic', 'meteor', '先聚集敌人再执行高能空间湮灭。',
    { dmg: 88, cd: 2.85, range: 520, special: { radius: 165, pullFirst: true } },
    { name: '终焉奇点', desc: '毁灭级坍缩覆盖大半屏幕。', reqSchool: 3, extraArea: 0.4 }),

  // ================= 14. 圣光审判 (holy) =================
  w('hly_missile', '圣光飞弹', 'holy', 'common', 'homing', '追踪发射金白圣光弹并标记敌人。',
    { dmg: 20, cd: 0.88, range: 510, spd: 400, cnt: 1, status: 'holyMark', special: { splash: 24 } },
    { name: '晨星圣弹', desc: '多重追踪圣弹净化战场。', reqSchool: 2, extraCount: 2 }),
  w('hly_cross', '神圣十字', 'holy', 'rare', 'zone', '降下十字圣光区域持续灼烧净化敌人。',
    { dmg: 20, cd: 2.35, range: 430, dur: 3.6, status: 'holyMark', special: { zoneType: 'holyCross', radius: 95 } },
    { name: '圣耀十字域', desc: '十字圣域扩展并提升精英伤害。', reqSchool: 2, extraArea: 0.4 }),
  w('hly_wings', '天使之翼', 'holy', 'epic', 'orbit', '环绕玩家飞旋的圣光之刃。',
    { dmg: 24, cd: 0.28, cnt: 3, range: 105, status: 'holyMark', special: { orbitRadius: 94, spinSpeed: 3.3 } },
    { name: '炽天使光翼', desc: '多道圣刃护体斩灭来犯之敌。', reqSchool: 2, extraCount: 2 }),
  w('hly_spear', '审判之矛', 'holy', 'rare', 'beam', '穿透长矛对精英与 BOSS 造成额外高额伤害。',
    { dmg: 48, cd: 1.35, range: 600, pierce: 5, status: 'holyMark', special: { beamWidth: 6, eliteBonus: 1.55 } },
    { name: '朗基努斯之矛', desc: '对精英/BOSS 具备毁灭级审判威力。', reqSchool: 2, bonusMult: 1.5 }),
  w('hly_apocalypse', '天启圣光', 'holy', 'mythic', 'meteor', '召唤大范围神圣光柱降临审判。',
    { dmg: 82, cd: 2.45, range: 550, status: 'holyMark', special: { radius: 165, eliteBonus: 1.45 } },
    { name: '神罚天启', desc: '连续多道光柱洗涤整片战场。', reqSchool: 3, extraCount: 2 }),

  // ================= 15. 音波共振 (sound) =================
  w('snd_fork', '音叉', 'sound', 'common', 'arcSlash', '高频释放短距震荡音波扇面。',
    { dmg: 20, cd: 0.68, range: 165, special: { arc: 1.6, radius: 155 } },
    { name: '谐振音叉', desc: '音波扇面大幅扩大并高速连发。', reqSchool: 2, extraArea: 0.35 }),
  w('snd_cannon', '声波炮', 'sound', 'common', 'projectile', '直线穿透强力声波弹并轻微震退。',
    { dmg: 25, cd: 0.92, range: 560, spd: 520, pierce: 5 },
    { name: '超音速震波', desc: '穿透上限极大提高并双发齐射。', reqSchool: 2, extraCount: 1 }),
  w('snd_drum', '共振鼓', 'sound', 'rare', 'nova', '周期性敲击发出范围震荡波。',
    { dmg: 28, cd: 1.65, range: 190, special: { radius: 185, knockback: 140 } },
    { name: '战神轰鸣鼓', desc: '连环双波震荡横扫周边。', reqSchool: 2, extraArea: 0.35 }),
  w('snd_echo', '回声镜像', 'sound', 'epic', 'timeCopy', '复制并延迟释放一次额外音波脉冲。',
    { dmg: 28, cd: 1.9, range: 460, special: { echoDelay: 0.45 } },
    { name: '二重回响', desc: '多重回声连续叠加爆发。', reqSchool: 2, extraCount: 2 }),
  w('snd_symphony', '终焉交响曲', 'sound', 'mythic', 'nova', '多层高频音波覆盖战场造成连续震荡。',
    { dmg: 54, cd: 2.1, range: 255, special: { radius: 250, knockback: 160 } },
    { name: '宇宙安魂曲', desc: '极巨范围多重声波共振。', reqSchool: 3, extraArea: 0.38 }),

  // ================= 16. 植物自然 (nature) =================
  w('nat_seed', '荆棘种子', 'nature', 'common', 'homing', '追踪敌军发射并附带持续缠绕毒伤。',
    { dmg: 17, cd: 0.85, range: 480, spd: 370, cnt: 1, status: 'poison', special: { splash: 22 } },
    { name: '狂野荆棘种', desc: '多重种子齐射并扩散中毒。', reqSchool: 2, extraCount: 2 }),
  w('nat_flower', '捕食花', 'nature', 'rare', 'summon', '部署定点捕食花吞咬靠近的敌人。',
    { dmg: 30, cd: 4.3, dur: 12, cnt: 1, status: 'slow', special: { summonType: 'eatFlower', maxSummons: 3 } },
    { name: '食人魔花', desc: '范围撕咬并大幅提高吞噬伤害。', reqSchool: 2, extraCount: 1 }),
  w('nat_vine', '藤蔓阵', 'nature', 'common', 'zone', '生成持续穿刺与减速的自然藤蔓区。',
    { dmg: 13, cd: 2.5, range: 400, dur: 4.8, status: 'slow', special: { zoneType: 'vine', radius: 92 } },
    { name: '荆棘丛林', desc: '超大范围藤蔓持续束缚敌群。', reqSchool: 2, extraArea: 0.4 }),
  w('nat_spirit', '自然之灵', 'nature', 'epic', 'summon', '召唤自然精灵辅助攻击并轻微回血。',
    { dmg: 19, cd: 4.5, dur: 12, cnt: 1, special: { summonType: 'natureSpirit', maxSummons: 3 } },
    { name: '森林古灵', desc: '精灵数量与治疗/火力双重强化。', reqSchool: 2, extraCount: 1 }),
  w('nat_worldtree', '世界树', 'nature', 'mythic', 'zone', '生成大型生命领域，持续伤敌并治疗自身。',
    { dmg: 22, cd: 4.8, range: 260, dur: 6.5, status: 'slow', special: { zoneType: 'worldTree', radius: 155, healTick: 3 } },
    { name: '永恒神树', desc: '领域覆盖大半场地并大幅回血。', reqSchool: 3, extraArea: 0.38 }),

  // ================= 17. 诅咒献祭 (curse) =================
  w('cur_rune', '诅咒符文', 'curse', 'common', 'projectile', '射出暗红符文施加诅咒易伤与持续伤害。',
    { dmg: 18, cd: 0.78, range: 490, spd: 420, cnt: 1, status: 'curse' },
    { name: '灾厄咒印', desc: '多发符文迅速扩散诅咒。', reqSchool: 2, extraCount: 2 }),
  w('cur_reap', '灵魂收割', 'curse', 'rare', 'arcSlash', '收割前方敌人并额外积攒灵魂增强伤害。',
    { dmg: 30, cd: 1.15, range: 170, status: 'curse', special: { arc: 2.0, radius: 155, soulGain: true } },
    { name: '冥河镰阵', desc: '大幅提高灵魂收集与伤害范围。', reqSchool: 2, extraArea: 0.35 }),
  w('cur_sac_dagger', '献祭匕首', 'curse', 'epic', 'nova', '牺牲少量生命触发暗红诅咒爆发。',
    { dmg: 64, cd: 1.85, range: 195, status: 'curse', special: { radius: 190, hpCost: 3 } },
    { name: '血咒献刃', desc: '爆发极高暗影诅咒冲击。', reqSchool: 2, bonusMult: 1.5 }),
  w('cur_pact', '死亡契约', 'curse', 'rare', 'chain', '连锁汲取敌人意志并施加虚弱诅咒。',
    { dmg: 30, cd: 1.25, range: 430, status: 'curse', special: { chains: 4 } },
    { name: '深渊契约', desc: '诅咒连锁数大幅提升。', reqSchool: 2, extraCount: 2 }),
  w('cur_abyss', '深渊祭司', 'curse', 'mythic', 'meteor', '消耗灵魂召唤深渊陨落造成毁灭伤害。',
    { dmg: 92, cd: 2.6, range: 540, status: 'curse', special: { radius: 165, soulScale: true } },
    { name: '深渊降临', desc: '多点深渊爆裂毁灭整片敌阵。', reqSchool: 3, extraCount: 2 }),

  // ================= 18. 反击防御 (defense) =================
  w('def_shield', '能量护盾', 'defense', 'common', 'shield', '定期生成护盾脉冲抵挡并震开敌弹。',
    { dmg: 20, cd: 2.8, range: 155, special: { radius: 145, shieldRestore: 14 } },
    { name: '相位护盾', desc: '护盾回复翻倍并强烈反震。', reqSchool: 2, extraArea: 0.35 }),
  w('def_thorn', '荆棘护甲', 'defense', 'common', 'nova', '释放金属棘刺环击退并反伤周围敌人。',
    { dmg: 26, cd: 1.7, range: 150, special: { radius: 145, knockback: 140 } },
    { name: '重装棘刺', desc: '棘刺覆盖范围大幅扩展。', reqSchool: 2, extraArea: 0.35 }),
  w('def_spin_shield', '旋转盾牌', 'defense', 'rare', 'orbit', '厚重能量盾环绕玩家撞击击退敌人。',
    { dmg: 22, cd: 0.3, cnt: 2, range: 96, special: { orbitRadius: 82, spinSpeed: 2.9, knockback: 160 } },
    { name: '泰坦盾墙', desc: '多面重盾构筑铁壁防线。', reqSchool: 2, extraCount: 2 }),
  w('def_counter', '反击冲击波', 'defense', 'epic', 'nova', '释放强力防御冲击波清扫近身弹幕与敌人。',
    { dmg: 42, cd: 2.2, range: 205, special: { radius: 200, knockback: 220, clearBullets: true } },
    { name: '绝对反震', desc: '冲击波大幅扩张并清空周边弹幕。', reqSchool: 2, extraArea: 0.35 }),
  w('def_bastion', '不灭壁垒', 'defense', 'mythic', 'shield', '周期回复大量护盾并释放全向重震波。',
    { dmg: 52, cd: 2.9, range: 235, special: { radius: 230, shieldRestore: 32, clearBullets: true } },
    { name: '永恒壁垒', desc: '近乎无懈可击的护盾与反震领域。', reqSchool: 3, bonusMult: 1.5 }),

  // ================= 19. 混沌随机 (chaos) =================
  w('chs_dice', '混沌骰子', 'chaos', 'common', 'chaos', '随机触发火球、闪电、冰环或追踪弹效果。',
    { dmg: 28, cd: 1.05, range: 480, status: 'burn', special: { chaosPool: true } },
    { name: '命运魔方', desc: '一次投掷触发多重随机神技。', reqSchool: 2, extraCount: 1 }),
  w('chs_prob_blade', '概率之刃', 'chaos', 'rare', 'arcSlash', '每次斩击暴击率在 0%~100% 之间波动。',
    { dmg: 32, cd: 0.95, range: 170, crit: 0.4, special: { arc: 1.9, radius: 158, randomCrit: true } },
    { name: '量子命运刃', desc: '高倍率混沌暴击横扫全场。', reqSchool: 2, extraArea: 0.3 }),
  w('chs_roulette', '时空轮盘', 'chaos', 'epic', 'meteor', '随机在敌群中降下多彩能量轰炸。',
    { dmg: 58, cd: 1.95, range: 520, special: { radius: 125 } },
    { name: '终焉赌局', desc: '同时触发多处随机高能轰炸。', reqSchool: 2, extraCount: 2 }),
  w('chs_mutate', '变异核心', 'chaos', 'rare', 'nova', '周期性释放随机元素新星（火/冰/雷/毒）。',
    { dmg: 34, cd: 1.85, range: 190, status: 'shock', special: { radius: 185, randomElement: true } },
    { name: '超维变异', desc: '范围扩张并同时附带多种异常。', reqSchool: 2, extraArea: 0.35 }),
  w('chs_eye', '混沌之眼', 'chaos', 'mythic', 'chaos', '随机复制并释放玩家已拥有的其他武器攻击。',
    { dmg: 38, cd: 1.45, range: 540, special: { copyOwned: true } },
    { name: '全知魔眼', desc: '高频多重复制其他流派武器技能。', reqSchool: 3, extraCount: 2 }),

  // ================= 20. 时间操控 (time) =================
  w('tim_blade', '时钟飞刃', 'time', 'common', 'projectile', '高速发射金色时间飞刃穿透敌人。',
    { dmg: 22, cd: 0.65, range: 500, spd: 540, cnt: 1, pierce: 2, status: 'slow' },
    { name: '永恒分针', desc: '双发高速时刃撕裂时空。', reqSchool: 2, extraCount: 2 }),
  w('tim_slow', '时间减速场', 'time', 'common', 'zone', '展开金色时钟领域大幅降低区域内敌速。',
    { dmg: 12, cd: 3.1, range: 360, dur: 4.8, status: 'slow', special: { zoneType: 'slowTime', radius: 125 } },
    { name: '凝固力场', desc: '领域扩大并强力迟滞敌人行动。', reqSchool: 2, extraArea: 0.4 }),
  w('tim_rewind', '时光回溯', 'time', 'epic', 'timeCopy', '重放并复制最近一次攻击能量打击敌群。',
    { dmg: 36, cd: 1.85, range: 500, special: { echoDelay: 0.35 } },
    { name: '双轨回溯', desc: '连续回放多重攻击虚影。', reqSchool: 2, extraCount: 2 }),
  w('tim_rift', '时间裂缝', 'time', 'rare', 'mine', '撕开延迟裂缝，稍后产生高额时空爆伤。',
    { dmg: 64, cd: 2.05, dur: 1.5, status: 'slow', special: { zoneType: 'timeRift', radius: 118 } },
    { name: '时空崩塌', desc: '裂缝范围扩大并连续引爆。', reqSchool: 2, extraArea: 0.38 }),
  w('tim_hourglass', '永恒沙漏', 'time', 'mythic', 'nova', '冻结周边敌人并积累释放高额时间伤害。',
    { dmg: 74, cd: 2.75, range: 270, status: 'freeze', special: { radius: 265 } },
    { name: '无限时轮', desc: '极巨时间停滞场碾压一切。', reqSchool: 3, extraArea: 0.38 }),
];

export const WEAPONS_MAP = Object.fromEntries(WEAPONS_100.map((item) => [item.id, item]));
export const WEAPON_IDS_100 = WEAPONS_100.map((item) => item.id);
export const WEAPONS_BY_SCHOOL = WEAPONS_100.reduce((acc, item) => {
  if (!acc[item.school]) acc[item.school] = [];
  acc[item.school].push(item);
  return acc;
}, {});
