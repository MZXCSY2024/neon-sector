/**
 * 60 分钟长局战役结构：4 个大关 × 每大关 5 个区域 = 20 个独立区域
 * 每个区域具备独立敌人组合、波次节奏、环境危险与大关专属 BOSS
 */
export const CHAPTERS_DATA = [
  {
    id: 1,
    name: '第一大关：外围废墟',
    theme: '废弃工业区',
    color: '#22d3ee',
    boss: {
      id: 'ruin_01',
      name: '废墟巨像 · RUIN-01',
      radius: 44,
      hp: 1900,
      speed: 80,
      damage: 26,
      color: '#f43f5e',
      xp: 260,
      gold: 120,
      energy: 25,
    },
    zones: [
      { id: 1, name: '废弃城区', enemies: ['chaser', 'shooter', 'dasher'], waves: 3, eliteChance: 0.2, hazard: null, desc: '基础近战与远程火力组合。' },
      { id: 2, name: '工业废料场', enemies: ['chaser', 'heavy', 'dasher'], waves: 3, eliteChance: 0.35, hazard: 'bomb', desc: '重装敌人与周期地面爆震。' },
      { id: 3, name: '能源输送站', enemies: ['shooter', 'dasher', 'heavy'], waves: 4, eliteChance: 0.45, hazard: 'laser', desc: '密集远程压制与能量激光带。' },
      { id: 4, name: '失控实验区', enemies: ['chaser', 'shooter', 'dasher', 'heavy'], waves: 4, eliteChance: 0.65, hazard: 'toxic', desc: '高危精英与不稳定毒雾区。' },
      { id: 5, name: '废墟核心', enemies: ['chaser', 'shooter'], waves: 1, eliteChance: 0, hazard: 'bomb', isBoss: true, desc: '第一大关 BOSS 决战。' },
    ],
  },
  {
    id: 2,
    name: '第二大关：机械深渊',
    theme: '地下机械设施',
    color: '#3b82f6',
    boss: {
      id: 'overmind_02',
      name: '主控中枢 · OVERMIND-02',
      radius: 48,
      hp: 3400,
      speed: 88,
      damage: 32,
      color: '#38bdf8',
      xp: 380,
      gold: 180,
      energy: 35,
    },
    zones: [
      { id: 1, name: '机械通道', enemies: ['dasher', 'shooter'], waves: 4, eliteChance: 0.4, hazard: 'laser', desc: '高速机械单位与通道激光。' },
      { id: 2, name: '装配工厂', enemies: ['chaser', 'heavy', 'shooter'], waves: 4, eliteChance: 0.55, hazard: 'bomb', desc: '持续涌出的重装与生产单位。' },
      { id: 3, name: '能源核心', enemies: ['dasher', 'heavy', 'shooter'], waves: 4, eliteChance: 0.65, hazard: 'bomb', desc: '高频能源爆炸与高伤精英。' },
      { id: 4, name: '机械实验室', enemies: ['chaser', 'dasher', 'heavy', 'shooter'], waves: 5, eliteChance: 0.8, hazard: 'laser', desc: '高强度复合机械编队压制。' },
      { id: 5, name: '机械主机', enemies: ['dasher', 'shooter'], waves: 1, eliteChance: 0, hazard: 'laser', isBoss: true, desc: '第二大关 BOSS 决战。' },
    ],
  },
  {
    id: 3,
    name: '第三大关：异变禁区',
    theme: '生物变异与空间异常',
    color: '#a855f7',
    boss: {
      id: 'hivemind_03',
      name: '母巢原体 · HIVEMIND-03',
      radius: 52,
      hp: 5600,
      speed: 94,
      damage: 38,
      color: '#c084fc',
      xp: 520,
      gold: 250,
      energy: 45,
    },
    zones: [
      { id: 1, name: '感染森林', enemies: ['chaser', 'dasher'], waves: 4, eliteChance: 0.6, hazard: 'toxic', desc: '极速敌潮与大范围毒雾扩散。' },
      { id: 2, name: '变异巢穴', enemies: ['chaser', 'heavy', 'shooter'], waves: 5, eliteChance: 0.72, hazard: 'toxic', desc: '高密度异变增殖与腐蚀地带。' },
      { id: 3, name: '空间裂缝', enemies: ['dasher', 'shooter', 'heavy'], waves: 5, eliteChance: 0.82, hazard: 'rift', desc: '不稳定空间裂隙与高速突袭。' },
      { id: 4, name: '异变核心', enemies: ['chaser', 'dasher', 'heavy', 'shooter'], waves: 5, eliteChance: 0.92, hazard: 'toxic', desc: '高压协同精英集群围攻。' },
      { id: 5, name: '异变之源', enemies: ['chaser', 'dasher'], waves: 1, eliteChance: 0, hazard: 'rift', isBoss: true, desc: '第三大关 BOSS 决战。' },
    ],
  },
  {
    id: 4,
    name: '第四大关：终焉领域',
    theme: '末日军事与未知科技',
    color: '#f43f5e',
    boss: {
      id: 'omega_04',
      name: '虚无裁决 · OMEGA-04',
      radius: 56,
      hp: 8600,
      speed: 102,
      damage: 45,
      color: '#fb7185',
      xp: 800,
      gold: 400,
      energy: 80,
    },
    zones: [
      { id: 1, name: '最终防线', enemies: ['heavy', 'shooter'], waves: 5, eliteChance: 0.85, hazard: 'laser', desc: '重装防线与密集交叉火力。' },
      { id: 2, name: '毁灭战场', enemies: ['chaser', 'dasher', 'heavy', 'shooter'], waves: 5, eliteChance: 0.9, hazard: 'bomb', desc: '全兵种高密度轰炸战场。' },
      { id: 3, name: '虚空实验室', enemies: ['dasher', 'shooter', 'heavy'], waves: 5, eliteChance: 0.95, hazard: 'rift', desc: '空间扭曲与高频危险事件。' },
      { id: 4, name: '终焉核心', enemies: ['chaser', 'dasher', 'heavy', 'shooter'], waves: 6, eliteChance: 1.0, hazard: 'rift', desc: '最终构筑检验：多词缀精英狂潮。' },
      { id: 5, name: '最终决战', enemies: ['dasher', 'heavy', 'shooter'], waves: 1, eliteChance: 0, hazard: 'bomb', isBoss: true, isFinal: true, desc: '最终 BOSS 决战，击败方可通关。' },
    ],
  },
];

export function getZoneInfo(chapterIdx, zoneIdx) {
  const ch = CHAPTERS_DATA[Math.max(0, Math.min(CHAPTERS_DATA.length - 1, chapterIdx))];
  const z = ch.zones[Math.max(0, Math.min(ch.zones.length - 1, zoneIdx))];
  return {
    chapter: ch,
    zone: z,
    globalZoneIndex: chapterIdx * 5 + zoneIdx,
    totalZones: 20,
  };
}
