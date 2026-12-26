/**
 * 区域随机事件池（收益与风险权衡，避免连续重复）
 */
export const ZONE_EVENTS = [
  { id: 'elite_ambush', name: '精英突袭', type: 'danger', desc: '警报：额外精英单位强行切入战场，击败掉落大量资源。' },
  { id: 'supply_drop', name: '资源补给', type: 'reward', desc: '空投舱开启：获得 35 金币与 6 能量。' },
  { id: 'weapon_forge', name: '武器强化', type: 'reward', desc: '战术工坊激活：获得一次额外升级抽取机会。' },
  { id: 'passive_trial', name: '超载试炼', type: 'reward', desc: '芯片同步完成：全伤害临时增幅并补满护盾。' },
  { id: 'hazard_surge', name: '危险区域涌动', type: 'danger', desc: '地面能量失稳，注意躲避高频预警危险圈！' },
  { id: 'black_market', name: '神秘黑市', type: 'reward', desc: '随机商人留下一批补给：恢复 20% 生命并获得能量。' },
  { id: 'timed_blitz', name: '闪电突击', type: 'danger', desc: '高速敌人小队逼近，保持机动走位！' },
  { id: 'core_defense', name: '核心震荡', type: 'danger', desc: '环境脉冲激发，敌人移速短时提升。' },
  { id: 'reinforcement', name: '敌人增援', type: 'danger', desc: '区域增援已抵达，谨慎控制波次压力。' },
  { id: 'rare_cache', name: '稀有秘藏', type: 'reward', desc: '发现罕见能源箱：立即获得灵魂与升级经验。' },
];

export function rollZoneEvent(diffCfg, lastEventId = null, rng = null) {
  const rand = () => (rng ? rng.next() : Math.random());
  const wantDanger = rand() < (diffCfg?.dangerEventChance ?? 0.25);
  const pool = ZONE_EVENTS.filter((ev) => ev.type === (wantDanger ? 'danger' : 'reward') && ev.id !== lastEventId);
  const finalPool = pool.length > 0 ? pool : ZONE_EVENTS;
  return finalPool[Math.floor(rand() * finalPool.length)];
}
