import { RARITIES, WEAPONS_MAP } from '../data/weapons100.js';
import { SCHOOLS_DATA } from '../data/schoolsData.js';
import { PASSIVES_DATA } from '../data/passivesData.js';
import { GAME_CONFIG } from '../data/config.js';
import { SaveManager } from '../storage/saveManager.js';
import { renderRoomMap } from '../systems/renderer.js';
import { formatTime } from '../utils/math.js';

export class UIManager {
  constructor() {
    this.game = null;
    this.currentChoices = [];
    this.toastTimer = null;
    this.prevOverlayBeforeSettings = 'menu';

    this.el = {
      hud: document.getElementById('hud'),
      menu: document.getElementById('menu-screen'),
      upgrade: document.getElementById('upgrade-screen'),
      pause: document.getElementById('pause-screen'),
      map: document.getElementById('map-screen'),
      settings: document.getElementById('settings-screen'),
      history: document.getElementById('history-screen'),
      result: document.getElementById('result-screen'),
      toast: document.getElementById('toast'),
      btnContinue: document.getElementById('btn-continue'),
      hpFill: document.getElementById('hud-hp-fill'),
      hpText: document.getElementById('hud-hp-text'),
      xpFill: document.getElementById('hud-xp-fill'),
      xpText: document.getElementById('hud-xp-text'),
      gold: document.getElementById('hud-gold'),
      energy: document.getElementById('hud-energy'),
      time: document.getElementById('hud-time'),
      kills: document.getElementById('hud-kills'),
      room: document.getElementById('hud-room'),
      area: document.getElementById('hud-area'),
      loadout: document.getElementById('hud-loadout'),
      statusPill: document.getElementById('hud-status-pill'),
      bossHud: document.getElementById('boss-hud'),
      bossFill: document.getElementById('boss-hp-fill'),
      bossPhase: document.getElementById('boss-phase'),
    };
  }

  attachGame(game) {
    this.game = game;
    this._bindButtons();
  }

  _bindButtons() {
    document.getElementById('btn-start').addEventListener('click', () => this.game.startNewRun());
    document.getElementById('btn-continue').addEventListener('click', () => this.game.continueRun());
    document.getElementById('btn-history').addEventListener('click', () => this.showHistory());
    document.getElementById('btn-settings').addEventListener('click', () => {
      this.prevOverlayBeforeSettings = 'menu';
      this.showSettings();
    });
    document.getElementById('btn-pause-settings').addEventListener('click', () => {
      this.prevOverlayBeforeSettings = 'pause';
      this.showSettings();
    });
    document.getElementById('btn-close-settings').addEventListener('click', () => {
      this.el.settings.classList.add('hidden');
      if (this.prevOverlayBeforeSettings === 'pause') this.el.pause.classList.remove('hidden');
      else this.el.menu.classList.remove('hidden');
    });
    document.getElementById('btn-close-history').addEventListener('click', () => {
      this.el.history.classList.add('hidden');
      this.el.menu.classList.remove('hidden');
    });

    document.getElementById('btn-pause').addEventListener('click', () => this.game.togglePause());
    document.getElementById('btn-map').addEventListener('click', () => this.game.toggleMap());
    document.getElementById('hud-minimap-btn').addEventListener('click', () => this.game.toggleMap());
    document.getElementById('btn-close-map').addEventListener('click', () => this.game.resumeGame());
    document.getElementById('btn-resume').addEventListener('click', () => this.game.resumeGame());
    document.getElementById('btn-abandon').addEventListener('click', () => this.game.abandonRun());

    document.getElementById('btn-reroll').addEventListener('click', () => {
      const next = this.game.rerollUpgrades();
      if (next) this.showUpgradeChoices(next, this.game.stats);
    });
    document.getElementById('btn-skip').addEventListener('click', () => this.game.skipUpgrade());

    document.getElementById('btn-retry').addEventListener('click', () => this.game.startNewRun());
    document.getElementById('btn-back-menu').addEventListener('click', () => {
      this.game.mode = 'menu';
      this.showMenu();
    });

    document.getElementById('set-quality').addEventListener('change', (e) => {
      this.game.updateSettings({ quality: e.target.value });
    });
    document.getElementById('set-dmg-nums').addEventListener('change', (e) => {
      this.game.updateSettings({ showDamageNumbers: e.target.checked });
    });
    document.getElementById('set-joystick').addEventListener('change', (e) => {
      this.game.updateSettings({ joystickMode: e.target.value });
    });
    document.getElementById('set-shake').addEventListener('change', (e) => {
      this.game.updateSettings({ screenShake: e.target.checked });
    });
  }

  syncSettings(settings) {
    document.getElementById('set-quality').value = settings.quality;
    document.getElementById('set-dmg-nums').checked = !!settings.showDamageNumbers;
    document.getElementById('set-joystick').value = settings.joystickMode;
    document.getElementById('set-shake').checked = !!settings.screenShake;
  }

  hideOverlays() {
    this.el.menu.classList.add('hidden');
    this.el.upgrade.classList.add('hidden');
    this.el.pause.classList.add('hidden');
    this.el.map.classList.add('hidden');
    this.el.settings.classList.add('hidden');
    this.el.history.classList.add('hidden');
    this.el.result.classList.add('hidden');
  }

  refreshMenuState() {
    this.el.btnContinue.classList.toggle('hidden', !SaveManager.hasActiveRun());
  }

  showMenu() {
    this.hideOverlays();
    this.el.hud.classList.add('hidden');
    this.refreshMenuState();
    this.el.menu.classList.remove('hidden');
  }

  showPlaying() {
    this.hideOverlays();
    this.el.hud.classList.remove('hidden');
    this.el.area.textContent = GAME_CONFIG.areaName;
  }

  showSettings() {
    this.hideOverlays();
    this.el.settings.classList.remove('hidden');
  }

  showHistory() {
    this.hideOverlays();
    const list = SaveManager.loadHistory();
    const container = document.getElementById('history-list');
    if (list.length === 0) {
      container.innerHTML = '<div class="muted-text" style="text-align:center;padding:24px;">暂无战绩记录</div>';
    } else {
      container.innerHTML = list.map((r) => `
        <div class="history-item ${r.victory ? 'win' : 'loss'}">
          <strong>${r.victory ? '胜利' : '阵亡'} · ${r.rating}</strong>
          <span>种子 #${r.seed || '-'} · ${formatTime(r.elapsed)} · Lv.${r.level} · 击杀 ${r.kills}</span>
          <span style="color:#8494ad;">${r.score} 分</span>
        </div>
      `).join('');
    }
    this.el.history.classList.remove('hidden');
  }

  showPause(game) {
    this.hideOverlays();
    const p = game.player;
    const wText = Object.entries(p.weapons)
      .map(([id, lv]) => {
        const w = WEAPONS_MAP[id];
        const evo = p.isWeaponEvolved(id) ? '★' : '';
        return `${evo}${w?.name || id} Lv.${lv}`;
      })
      .join(' / ');
    const schoolText =
      Object.entries(game.schoolSystem.schoolCounts)
        .map(([sid, cnt]) => `${SCHOOLS_DATA[sid]?.name || sid}(${cnt})`)
        .join(' · ') || '无';
    const synText =
      game.schoolSystem.activeSynergies.map((s) => s.name).join('、') || '暂无';
    const passText =
      Object.entries(p.passives)
        .map(([id, lv]) => `${PASSIVES_DATA[id]?.name || id} Lv.${lv}`)
        .join(' / ') || '无';

    document.getElementById('pause-build-summary').innerHTML = `
      <div><b>本局种子：</b>#${game.rng.getSeed()} · 槽位 ${Object.keys(p.weapons).length}/${p.maxWeaponSlots}</div>
      <div><b>当前等级：</b>Lv.${p.level} · 生命 ${Math.ceil(p.hp)}/${p.maxHp} · 灵魂 ${p.souls}</div>
      <div><b>武器构筑：</b>${wText}</div>
      <div><b>激活流派：</b>${schoolText}</div>
      <div><b>跨流派联动：</b>${synText}</div>
      <div><b>被动强化：</b>${passText}</div>
    `;
    this.el.pause.classList.remove('hidden');
  }

  showMap(mapData) {
    this.hideOverlays();
    renderRoomMap(document.getElementById('fullmap-canvas'), mapData, true);
    this.el.map.classList.remove('hidden');
  }

  showUpgradeChoices(choices, stats) {
    this.hideOverlays();
    this.currentChoices = choices;
    document.getElementById('upg-rerolls').textContent = stats.rerollsLeft;
    document.getElementById('upg-skips').textContent = stats.skipsLeft;
    document.getElementById('upg-locks').textContent = stats.locksLeft;
    document.getElementById('btn-reroll').disabled = stats.rerollsLeft <= 0;
    document.getElementById('btn-skip').disabled = stats.skipsLeft <= 0;

    const grid = document.getElementById('upgrade-cards');
    grid.innerHTML = '';
    choices.forEach((card, idx) => {
      const rMeta = RARITIES[card.rarity] || RARITIES.common;
      const div = document.createElement('div');
      div.className = `upgrade-card ${card.kind} ${card.locked ? 'locked' : ''}`;
      div.style.borderColor = rMeta.color;
      const kindLabel =
        card.kind === 'evolution' ? '神话进化' :
        card.kind === 'slot' ? '槽位扩容' :
        card.kind === 'weapon' ? `${card.schoolName || '武器'} · ${rMeta.name}` :
        '被动强化';

      div.innerHTML = `
        <div>
          <span class="card-badge ${card.kind}" style="color:${rMeta.color};border:1px solid ${rMeta.color}44;">${kindLabel}</span>
          <h3 class="card-title">${card.name}</h3>
          <div class="card-level">${card.kind === 'evolution' ? '突破进化形态' : card.curLevel === 0 ? '新解锁 Lv.1' : `Lv.${card.curLevel} → Lv.${card.nextLevel}`}</div>
          <div class="card-desc">${card.desc}</div>
        </div>
        <div class="card-footer">
          <span style="font-size:11px;color:#8494ad;">点击选择 [${idx + 1}]</span>
          <button class="lock-btn" type="button">${card.locked ? '已锁定' : '锁定保留'}</button>
        </div>
      `;
      div.addEventListener('click', (e) => {
        if (e.target.classList.contains('lock-btn')) {
          e.stopPropagation();
          if (!card.locked && this.game.lockUpgrade(card)) {
            card.locked = true;
            div.classList.add('locked');
            e.target.textContent = '已锁定';
            document.getElementById('upg-locks').textContent = this.game.stats.locksLeft;
            this.showToast(`已锁定「${card.name}」，下次升级保留`);
          }
          return;
        }
        this.game.applyUpgradeChoice(card);
      });
      grid.appendChild(div);
    });

    this.el.upgrade.classList.remove('hidden');
  }

  pickUpgradeByIndex(idx) {
    if (this.game.mode !== 'upgrade') return;
    const card = this.currentChoices[idx];
    if (card) this.game.applyUpgradeChoice(card);
  }

  updateHud(game) {
    const p = game.player;
    this.el.hpFill.style.width = `${Math.max(0, (p.hp / p.maxHp) * 100)}%`;
    this.el.hpText.textContent = `${Math.ceil(p.hp)} / ${p.maxHp}${p.shield > 0 ? ` (+${Math.ceil(p.shield)}盾)` : ''}`;
    this.el.xpFill.style.width = `${Math.min(100, (p.xp / p.xpToNext) * 100)}%`;
    this.el.xpText.textContent = `LV.${p.level} · ${Math.floor(p.xp)} / ${Math.floor(p.xpToNext)}`;
    this.el.gold.textContent = p.gold;
    this.el.energy.textContent = p.energy;
    this.el.time.textContent = formatTime(game.stats.elapsed);
    this.el.kills.textContent = game.stats.kills;

    const r = game.currentRoom;
    const visitedCount = game.mapData.rooms.filter((x) => x.visited).length;
    this.el.room.textContent = `${r.name} [${visitedCount}/${game.mapData.rooms.length}]`;
    this.el.statusPill.textContent = game.isDoorsUnlocked()
      ? '门禁开启 · 可前往下一房间'
      : `战斗中 · 剩余 ${game.enemySystem.enemies.length + (game.bossSystem.boss ? 1 : 0)}`;

    const tags = [];
    for (const [id, lv] of Object.entries(p.weapons)) {
      const w = WEAPONS_MAP[id];
      const color = w?.color || '#22d3ee';
      const star = p.isWeaponEvolved(id) ? '★' : '';
      tags.push(`<span class="loadout-tag weapon" style="border-color:${color}88;color:${color}">${star}${w?.name || id} Lv.${lv}</span>`);
    }
    for (const syn of game.schoolSystem.activeSynergies.slice(0, 3)) {
      tags.push(`<span class="loadout-tag passive">联动·${syn.name}</span>`);
    }
    this.el.loadout.innerHTML = tags.join('');

    const boss = game.bossSystem.boss;
    if (boss && boss.active) {
      this.el.bossHud.classList.add('active');
      this.el.bossFill.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
      this.el.bossPhase.textContent = `PHASE ${boss.phase}`;
    } else {
      this.el.bossHud.classList.remove('active');
    }
  }

  showResult(record) {
    this.hideOverlays();
    this.el.hud.classList.add('hidden');
    document.getElementById('result-eyebrow').textContent = record.victory ? 'SECTOR CLEARED' : 'SIGNAL LOST';
    document.getElementById('result-title').textContent = record.victory ? '区域攻略成功' : '战斗单元已失联';
    document.getElementById('result-rating').textContent = `评级 ${record.rating} · 得分 ${record.score} · 种子 #${record.seed || '-'}`;

    document.getElementById('result-stats').innerHTML = `
      <div class="result-stat"><div class="label">存活时间</div><div class="value">${formatTime(record.elapsed)}</div></div>
      <div class="result-stat"><div class="label">击杀 / 精英</div><div class="value">${record.kills} / ${record.eliteKills}</div></div>
      <div class="result-stat"><div class="label">总伤害（含异常）</div><div class="value">${record.damageDealt}</div></div>
      <div class="result-stat"><div class="label">清理房间</div><div class="value">${record.clearedRooms}/${record.totalRooms}</div></div>
    `;

    const totalW = Math.max(1, Object.values(record.weaponDamage).reduce((a, b) => a + b, 0));
    const wb = Object.entries(record.weaponDamage)
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([id, val]) => {
        const pct = Math.round((val / totalW) * 100);
        const w = WEAPONS_MAP[id];
        return `
          <div class="bar-row">
            <div class="bar-row-head"><span>${w?.name || id}</span><span>${val} (${pct}%)</span></div>
            <div class="bar-row-track"><div class="bar-row-fill" style="width:${pct}%;background:${w?.color || '#22d3ee'}"></div></div>
          </div>
        `;
      }).join('');
    document.getElementById('result-weapon-breakdown').innerHTML = wb || '<div class="muted-text">未造成有效武器伤害</div>';

    const sources = Object.entries(record.damageBySource).sort((a, b) => b[1] - a[1]);
    const topSource = sources[0];
    const synLine = record.activeSynergies?.length ? record.activeSynergies.join('、') : '无';
    document.getElementById('result-analysis-title').textContent = record.victory ? '战局评价' : '失败原因分析';
    if (record.victory) {
      document.getElementById('result-analysis').innerHTML = `
        <div>核心守卫已被摧毁，区域 1 通关完成。</div>
        <div>激活跨流派联动：<b>${synLine}</b></div>
        <div>进化武器数：<b>${record.evolvedWeapons?.length || 0}</b> · 异常状态伤害：<b>${record.statusDamage || 0}</b></div>
      `;
    } else {
      document.getElementById('result-analysis').innerHTML = `
        <div>致命伤害来源：<b>${record.lastHitSource}</b></div>
        <div>主要承伤来源：<b>${topSource ? `${topSource[0]}（${topSource[1]} 伤害）` : '无'}</b></div>
        <div>激活跨流派联动：<b>${synLine}</b></div>
        <div>累计承受伤害：<b>${record.damageTaken}</b> · 建议优先凑出 2 流派共鸣并注意预警走位。</div>
      `;
    }

    this.el.result.classList.remove('hidden');
  }

  showToast(msg) {
    if (!this.el.toast) return;
    this.el.toast.textContent = msg;
    this.el.toast.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.el.toast.classList.add('hidden');
    }, 2600);
  }
}
