import { GAME_CONFIG } from '../data/config.js';
import { WEAPONS_100, WEAPONS_MAP } from '../data/weapons100.js';
import { DIFFICULTY_CONFIG, resolveDifficulty, computeDynamicScale } from '../data/difficultyData.js';
import { CHAPTERS_DATA, getZoneInfo } from '../data/campaignData.js';
import { rollZoneEvent } from '../data/eventsData.js';
import { CHARACTERS_MAP } from '../data/charactersData.js';
import { InputManager } from './input.js';
import { createRunStats } from './gameState.js';
import { Player } from '../entities/player.js';
import { generateAreaMap } from '../maps/mapGenerator.js';
import { getDoorRect, getRoomSpawnPoint } from '../maps/room.js';
import { WeaponSystem } from '../weapons/weaponSystem.js';
import { EnemySystem } from '../enemies/enemySystem.js';
import { BossSystem } from '../bosses/bossSystem.js';
import { CombatSystem } from '../systems/combatSystem.js';
import { UpgradeSystem } from '../systems/upgradeSystem.js';
import { ZoneSystem } from '../systems/zoneSystem.js';
import { SummonSystem } from '../systems/summonSystem.js';
import { SchoolSystem } from '../systems/schoolSystem.js';
import { renderRoomBackground, renderRoomMap } from '../systems/renderer.js';
import { SaveManager } from '../storage/saveManager.js';
import { SeededRNG, generateRunSeed } from '../utils/rng.js';
import { circleIntersectsRect, clamp } from '../utils/math.js';

const OPP_DIR = { N: 'S', S: 'N', E: 'W', W: 'E' };

export class Game {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ui = ui;

    this.settings = SaveManager.loadSettings();
    this.input = new InputManager(
      document.getElementById('joystick-zone'),
      document.getElementById('joystick-base'),
      document.getElementById('joystick-thumb')
    );
    this.input.setMode(this.settings.joystickMode);
    this.input.onPauseShortcut = () => this.togglePause();
    this.input.onMapShortcut = () => this.toggleMap();
    this.input.onNumberShortcut = (idx) => this.ui.pickUpgradeByIndex(idx);

    this.rng = new SeededRNG(generateRunSeed());
    this.player = new Player();
    this.weaponSystem = new WeaponSystem();
    this.zoneSystem = new ZoneSystem();
    this.summonSystem = new SummonSystem();
    this.schoolSystem = new SchoolSystem();
    this.schoolMods = this.schoolSystem.recalculate(this.player.weapons);
    this.enemySystem = new EnemySystem();
    this.bossSystem = new BossSystem();
    this.combat = new CombatSystem(this);
    this.upgradeSystem = new UpgradeSystem();

    this.selectedDifficulty = 'seeker';
    this.chapterIdx = 0;
    this.zoneIdx = 0;
    this.lastEventId = null;
    this.activeEventName = '';
    this.hazardTimer = 3.5;
    this.pendingHazards = [];
    this.selectedCharacter = 'elementalist';
    this.mapData = null;
    this.stats = createRunStats(this.rng.getSeed());
    this.mode = 'menu';
    this.doorCooldown = 0;
    this.shakeTimer = 0;
    this.shakeIntensity = 0;
    this.rafId = null;
    this.lastTime = 0;
    this.saveThrottle = 0;
    this.viewW = 1280;
    this.viewH = 720;
    this.camX = 0;
    this.camY = 0;
    this.scale = 1;

    this._handleResize();
    this._bindLifecycle();
    this.ui.syncSettings(this.settings);
    this.ui.refreshMenuState();
    this._startLoop();
  }

  _bindLifecycle() {
    window.addEventListener('resize', () => this._handleResize());
    window.addEventListener('orientationchange', () => setTimeout(() => this._handleResize(), 120));

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.mode === 'playing') {
        this.saveCurrentRun();
        this.pauseGame();
      }
    });
    window.addEventListener('pagehide', () => {
      if (this.mode === 'playing' || this.mode === 'paused' || this.mode === 'upgrade') {
        this.saveCurrentRun();
      }
    });
  }

  _handleResize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewW = window.innerWidth;
    this.viewH = window.innerHeight;
    this.canvas.width = Math.floor(this.viewW * dpr);
    this.canvas.height = Math.floor(this.viewH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  get currentRoom() {
    return this.mapData ? this.mapData.rooms[this.mapData.currentRoomId] : null;
  }

  isDoorsUnlocked() {
    const r = this.currentRoom;
    if (!r) return false;
    if (r.type === 'boss') {
      return r.cleared && !this.bossSystem.boss;
    }
    return r.cleared;
  }

  recalcSchools() {
    this.schoolMods = this.schoolSystem.recalculate(this.player.weapons);
  }

  setDifficulty(diffId) {
    this.selectedDifficulty = resolveDifficulty(diffId).id;
  }

  setCharacter(charId) {
    if (CHARACTERS_MAP[charId]) this.selectedCharacter = charId;
  }

  getDiffConfig() {
    return resolveDifficulty(this.selectedDifficulty);
  }

  getCampaignInfo() {
    return getZoneInfo(this.chapterIdx, this.zoneIdx);
  }

  startNewRun(starterWeaponId = null) {
    SaveManager.clearRun();
    const seed = generateRunSeed();
    this.rng = new SeededRNG(seed);
    this.mapData = generateAreaMap(GAME_CONFIG.targetRooms);
    const room = this.currentRoom;
    this.player.reset(room.width / 2, room.height / 2);
    const charDef = CHARACTERS_MAP[this.selectedCharacter] || null;
    if (charDef) charDef.apply(this.player);
    const chosenId = (starterWeaponId && WEAPONS_MAP[starterWeaponId])
      ? starterWeaponId
      : (charDef?.starterWeapon && WEAPONS_MAP[charDef.starterWeapon])
        ? charDef.starterWeapon
        : this.rng.pick(WEAPONS_100).id;
    this.player.weapons = { [chosenId]: 1 };
    const starterName = WEAPONS_MAP[chosenId]?.name || chosenId;
    this.stats = createRunStats(seed);
    this.weaponSystem.reset();
    this.zoneSystem.clear();
    this.summonSystem.clear();
    this.enemySystem.clear();
    this.bossSystem.clear();
    this.combat.clearAll();
    this.upgradeSystem.reset();
    this.recalcSchools();
    this.chapterIdx = 0;
    this.zoneIdx = 0;
    this.lastEventId = null;
    this.activeEventName = '';
    this.pendingHazards = [];
    this.hazardTimer = 4.0;
    this.doorCooldown = 0.6;
    this.mode = 'playing';
    this.input.updateVisibility(true);
    this.ui.showPlaying();
    this.ui.showToast(`种子 #${seed} · 初始武器「${starterName}」`);
    this.saveCurrentRun();
  }

  continueRun() {
    const data = SaveManager.loadRun();
    if (!data) return this.startNewRun();
    this.mapData = data.map;
    this.player.loadFrom(data.player);
    const seed = data.seed || data.stats?.seed || generateRunSeed();
    this.rng = new SeededRNG(seed);
    if (data.difficulty) this.selectedDifficulty = resolveDifficulty(data.difficulty).id;
    this.chapterIdx = Number.isInteger(data.chapterIdx) ? data.chapterIdx : 0;
    this.zoneIdx = Number.isInteger(data.zoneIdx) ? data.zoneIdx : 0;
    if (data.character && CHARACTERS_MAP[data.character]) this.selectedCharacter = data.character;
    if (data.rngState) this.rng.setState(data.rngState);
    this.stats = { ...createRunStats(seed), ...(data.stats || {}) };
    this.weaponSystem.reset();
    this.zoneSystem.clear();
    this.summonSystem.clear();
    this.enemySystem.clear();
    this.bossSystem.clear();
    this.combat.clearAll();
    this.upgradeSystem.reset();
    this.recalcSchools();
    this.doorCooldown = 0.6;
    this.mode = 'playing';
    this.input.updateVisibility(true);
    this.ui.showPlaying();

    const room = this.currentRoom;
    if (room && !room.cleared) {
      this._enterRoomCombat(room);
    }
    this.ui.showToast(`已恢复存档（种子 #${seed}）`);
  }

  saveCurrentRun() {
    if (!this.mapData || this.mode === 'gameover' || this.mode === 'victory' || this.mode === 'menu') return;
    SaveManager.saveRun({
      seed: this.rng.getSeed(),
      difficulty: this.selectedDifficulty,
      character: this.selectedCharacter,
      chapterIdx: this.chapterIdx,
      zoneIdx: this.zoneIdx,
      rngState: this.rng.getState(),
      player: this.player.serialize(),
      map: this.mapData,
      stats: this.stats,
    });
  }

  pauseGame() {
    if (this.mode !== 'playing') return;
    this.mode = 'paused';
    this.input.resetJoystick();
    this.input.updateVisibility(false);
    this.saveCurrentRun();
    this.ui.showPause(this);
  }

  resumeGame() {
    if (this.mode !== 'paused' && this.mode !== 'map') return;
    this.mode = 'playing';
    this.input.updateVisibility(true);
    this.ui.hideOverlays();
  }

  togglePause() {
    if (this.mode === 'playing') this.pauseGame();
    else if (this.mode === 'paused' || this.mode === 'map') this.resumeGame();
  }

  toggleMap() {
    if (this.mode === 'playing') {
      this.mode = 'map';
      this.input.resetJoystick();
      this.input.updateVisibility(false);
      this.ui.showMap(this.mapData);
    } else if (this.mode === 'map') {
      this.resumeGame();
    }
  }

  abandonRun() {
    SaveManager.clearRun();
    this.mode = 'menu';
    this.input.updateVisibility(false);
    this.ui.showMenu();
  }

  updateSettings(partial) {
    this.settings = { ...this.settings, ...partial };
    SaveManager.saveSettings(this.settings);
    this.input.setMode(this.settings.joystickMode);
  }

  addShake(amount) {
    if (!this.settings.screenShake) return;
    this.shakeIntensity = Math.min(12, Math.max(this.shakeIntensity, amount));
    this.shakeTimer = 0.14;
  }

  checkLevelUpModal() {
    if (this.mode !== 'playing' || this.player.pendingLevelUps <= 0) return;
    this.player.pendingLevelUps--;
    const choices = this.upgradeSystem.generateChoices(this.player, 3, this.schoolSystem, this.rng);
    if (choices.length === 0) {
      this.player.heal(25);
      this.player.gold += 20;
      this.ui.showToast('强化已满：恢复 25 生命并获得 20 金币');
      return;
    }
    this.mode = 'upgrade';
    this.input.resetJoystick();
    this.input.updateVisibility(false);
    this.ui.showUpgradeChoices(choices, this.stats);
  }

  applyUpgradeChoice(card) {
    this.upgradeSystem.applyChoice(this.player, card);
    this.recalcSchools();
    if (card.kind === 'evolution') {
      this.ui.showToast(`武器进化完成：${card.name}！`);
    }
    this.mode = 'playing';
    this.ui.hideOverlays();
    this.input.updateVisibility(true);
    this.saveCurrentRun();
    if (this.player.pendingLevelUps > 0) {
      this.checkLevelUpModal();
    }
  }

  rerollUpgrades() {
    if (this.stats.rerollsLeft <= 0) return null;
    this.stats.rerollsLeft--;
    return this.upgradeSystem.generateChoices(this.player, 3, this.schoolSystem, this.rng);
  }

  skipUpgrade() {
    if (this.stats.skipsLeft <= 0) return;
    this.stats.skipsLeft--;
    this.player.gold += 15;
    this.stats.goldEarned += 15;
    this.mode = 'playing';
    this.ui.hideOverlays();
    this.input.updateVisibility(true);
    this.ui.showToast('已跳过升级，获得 15 金币');
    if (this.player.pendingLevelUps > 0) {
      this.checkLevelUpModal();
    }
  }

  lockUpgrade(card) {
    if (this.stats.locksLeft <= 0) return false;
    this.stats.locksLeft--;
    this.upgradeSystem.lockedCard = card;
    return true;
  }

  _enterRoomCombat(room) {
    const info = this.getCampaignInfo();
    const diff = this.getDiffConfig();
    const dyn = computeDynamicScale(this.stats.elapsed, this.player.level, info.globalZoneIndex);
    if (room.type === 'boss' || info.zone.isBoss) {
      this.bossSystem.spawn(room, diff, info.chapter.boss);
      this.ui.showToast(`警报：${info.chapter.boss.name} 降临！`);
      return;
    }
    // 触发区域随机事件（不连续重复）
    const ev = rollZoneEvent(diff, this.lastEventId, this.rng);
    this.lastEventId = ev.id;
    this.activeEventName = ev.name;
    this._applyZoneEvent(ev, room, dyn);

    room.totalWaves = Math.max(room.totalWaves || 2, Math.min(4, info.zone.waves));
    this.enemySystem.spawnWave(room, this.player, this.stats.elapsed / 60, room.waveIndex, diff, dyn);
    if (room.type === 'elite' || this.rng.chance(info.zone.eliteChance * Math.min(1.4, diff.eliteSpawnMultiplier))) {
      this.enemySystem.spawn('elite', room.width * 0.78, room.height * 0.5, dyn.hpScale * diff.enemyHealthMultiplier, diff.enemySpeedMultiplier, diff.enemyDamageMultiplier, diff.eliteAffixCount);
    }
  }

  _applyZoneEvent(ev, room, dyn) {
    const diff = this.getDiffConfig();
    if (ev.id === 'supply_drop') {
      this.player.gold += Math.round(35 * diff.rewardMultiplier);
      this.player.energy += 6;
    } else if (ev.id === 'weapon_forge') {
      this.player.pendingLevelUps++;
    } else if (ev.id === 'passive_trial') {
      this.player.damageMult += 0.06;
      this.player.restoreShield(35, this.schoolMods);
    } else if (ev.id === 'black_market') {
      this.player.heal(Math.round(this.player.maxHp * 0.2 * diff.recoveryMultiplier));
      this.player.energy += 4;
    } else if (ev.id === 'rare_cache') {
      this.player.souls += 8;
      this.player.addXp(30);
    } else if (ev.id === 'elite_ambush') {
      this.enemySystem.spawn('elite', room.width * 0.25, room.height * 0.25, dyn.hpScale * diff.enemyHealthMultiplier, diff.enemySpeedMultiplier, diff.enemyDamageMultiplier, diff.eliteAffixCount);
    } else if (ev.id === 'timed_blitz' || ev.id === 'reinforcement') {
      for (let i = 0; i < 3; i++) {
        this.enemySystem.spawn('dasher', room.width * (0.2 + i * 0.3), 90, dyn.hpScale * diff.enemyHealthMultiplier, diff.enemySpeedMultiplier * 1.1, diff.enemyDamageMultiplier, 0);
      }
    }
    this.ui.showToast(`随机事件 · ${ev.name}：${ev.desc}`);
  }

  _transitionToRoom(nextId, enteredFromDir) {
    const prev = this.currentRoom;
    this.mapData.currentRoomId = nextId;
    const room = this.currentRoom;
    room.visited = true;

    const spawn = getRoomSpawnPoint(room, OPP_DIR[enteredFromDir]);
    this.player.x = spawn.x;
    this.player.y = spawn.y;
    this.enemySystem.clear();
    this.bossSystem.clear();
    this.zoneSystem.clear();
    this.combat.clearRoomProjectiles();
    this.doorCooldown = 0.7;

    if (!room.cleared) {
      this._enterRoomCombat(room);
    } else if (room.type === 'reward' && !room.rewardClaimed) {
      room.rewardClaimed = true;
      this.combat.spawnPickup(room.width / 2 - 22, room.height / 2, 'gold', 35);
      this.combat.spawnPickup(room.width / 2 + 22, room.height / 2, 'energy', 8);
      this.player.pendingLevelUps++;
      this.ui.showToast('补给库房：获得免费强化与资源！');
      this.checkLevelUpModal();
    } else if (room.type === 'rest' && !room.restUsed) {
      room.restUsed = true;
      const healAmt = Math.round(this.player.maxHp * 0.45);
      this.player.heal(healAmt);
      this.combat.spawnBurst(this.player.x, this.player.y, '#2dd4bf', 14);
      this.ui.showToast(`冷却休整舱：恢复 ${healAmt} 生命值`);
    } else if (prev && prev.id !== room.id) {
      this.ui.showToast(`进入：${room.name}`);
    }
    this.saveCurrentRun();
  }

  onBossDefeated() {
    const room = this.currentRoom;
    if (room) room.cleared = true;
    this.bossSystem.clear();
    this.enemySystem.clear();
    this.zoneSystem.clear();
    this.pendingHazards = [];
    this.combat.clearRoomProjectiles();

    // 如果尚未完成第 4 大关，则推进到下一大关！
    if (this.chapterIdx < CHAPTERS_DATA.length - 1) {
      this.chapterIdx++;
      this.zoneIdx = 0;
      const nextInfo = this.getCampaignInfo();
      const diff = this.getDiffConfig();
      this.player.heal(Math.round(this.player.maxHp * 0.45 * diff.recoveryMultiplier));
      this.player.gold += Math.round(60 * diff.rewardMultiplier);
      this.player.pendingLevelUps++;
      // 为新大关生成全新连通地图
      this.mapData = generateAreaMap(GAME_CONFIG.targetRooms);
      const nr = this.currentRoom;
      this.player.x = nr.width / 2;
      this.player.y = nr.height / 2;
      this.doorCooldown = 0.8;
      this.saveCurrentRun();
      this.ui.showToast(`大关突破！进入 ${nextInfo.chapter.name} · 获得补给与免费强化`);
      this.checkLevelUpModal();
      return;
    }

    // 完成全部 4 大关 20 区域，真正通关并解锁难度称号！
    const diff = this.getDiffConfig();
    SaveManager.recordDifficultyClear(diff.id, diff.reward);
    this.mode = 'victory';
    this.input.updateVisibility(false);
    SaveManager.clearRun();
    const record = this._buildSummary(true);
    SaveManager.appendHistory(record);
    this.ui.showResult(record);
  }

  onPlayerDeath() {
    if (this.mode === 'gameover') return;
    this.mode = 'gameover';
    this.input.resetJoystick();
    this.input.updateVisibility(false);
    SaveManager.clearRun();
    const record = this._buildSummary(false);
    SaveManager.appendHistory(record);
    this.ui.showResult(record);
  }

  _buildSummary(victory) {
    const clearedRooms = this.mapData ? this.mapData.rooms.filter((r) => r.cleared).length : 0;
    const totalRooms = this.mapData ? this.mapData.rooms.length : 1;
    const diffCfg = this.getDiffConfig();
    const score = Math.round((
      this.stats.kills * 12 +
      this.stats.eliteKills * 120 +
      this.stats.bossKills * 600 +
      clearedRooms * 80 +
      this.player.evolvedWeapons.length * 180 +
      this.schoolSystem.activeSynergies.length * 60 +
      (victory ? 500 : 0)) * (diffCfg.scoreMult || 1));
    const rating = victory
      ? score > 2200 ? 'S' : 'A'
      : score > 1000 ? 'B' : 'C';
    return {
      victory,
      difficulty: this.getDiffConfig().name,
      character: CHARACTERS_MAP[this.selectedCharacter]?.name || '默认单位',
      relicsCount: this.player.relics?.length || 0,
      seed: this.rng.getSeed(),
      rating,
      score,
      elapsed: this.stats.elapsed,
      level: this.player.level,
      kills: this.stats.kills,
      eliteKills: this.stats.eliteKills,
      bossKills: this.stats.bossKills,
      damageDealt: this.stats.damageDealt,
      statusDamage: this.stats.statusDamage || 0,
      damageTaken: this.stats.damageTaken,
      goldEarned: this.stats.goldEarned,
      energyEarned: this.stats.energyEarned,
      souls: this.stats.souls || 0,
      clearedRooms,
      totalRooms,
      weaponDamage: { ...this.stats.weaponDamage },
      damageBySource: { ...this.stats.damageBySource },
      lastHitSource: this.stats.lastHitSource,
      weapons: { ...this.player.weapons },
      evolvedWeapons: [...this.player.evolvedWeapons],
      activeSynergies: this.schoolSystem.activeSynergies.map((s) => s.name),
      passives: { ...this.player.passives },
    };
  }

  _startLoop() {
    this.lastTime = performance.now();
    const tick = (now) => {
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(GAME_CONFIG.maxDelta, Math.max(0.001, rawDt));

      if (this.mode === 'playing') {
        this._update(dt);
      }
      this._render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  _update(dt) {
    const room = this.currentRoom;
    if (!room) return;

    this.stats.elapsed += dt;
    this.doorCooldown = Math.max(0, this.doorCooldown - dt);
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

    this.saveThrottle += dt;
    if (this.saveThrottle >= 12) {
      this.saveThrottle = 0;
      this.saveCurrentRun();
    }

    const moveVec = this.input.getMoveVector();
    this.player.update(dt, moveVec, room, this.schoolMods);

    const targets = this.enemySystem.enemies.slice();
    if (this.bossSystem.boss && this.bossSystem.boss.active) {
      targets.push(this.bossSystem.boss);
    }

    this.weaponSystem.update(dt, this.player, targets, this.combat, this.zoneSystem, this.summonSystem, this.schoolMods);
    this.zoneSystem.update(dt, this.player, targets, this.combat, (k) => this.schoolSystem.hasSynergy(k));
    this.summonSystem.update(
      dt,
      this.player,
      targets,
      this.combat,
      this.player.summonMult + (this.schoolMods.summonMult || 0),
      this.player.fireRateMult + (this.schoolMods.fireRateMult || 0)
    );

    // 环境危险预警（带清晰预警圈，可走位躲避）
    const infoHz = this.getCampaignInfo();
    const diffHz = this.getDiffConfig();
    if (infoHz.zone.hazard && !room.cleared) {
      this.hazardTimer -= dt;
      if (this.hazardTimer <= 0 && this.pendingHazards.length < 4) {
        this.hazardTimer = Math.max(1.8, 4.4 / diffHz.hazardMultiplier);
        this.pendingHazards.push({
          type: infoHz.zone.hazard,
          x: this.player.x + (Math.random() - 0.5) * 260,
          y: this.player.y + (Math.random() - 0.5) * 200,
          radius: infoHz.zone.hazard === 'toxic' ? 92 : 76,
          timer: 1.15,
          maxTimer: 1.15,
          dmg: Math.round(16 * diffHz.enemyDamageMultiplier * diffHz.hazardMultiplier),
        });
      }
    }
    for (let i = this.pendingHazards.length - 1; i >= 0; i--) {
      const hz = this.pendingHazards[i];
      hz.timer -= dt;
      if (hz.timer <= 0) {
        this.combat.spawnBurst(hz.x, hz.y, hz.type === 'toxic' ? '#22c55e' : '#f43f5e', 10);
        const dx = this.player.x - hz.x;
        const dy = this.player.y - hz.y;
        if (Math.hypot(dx, dy) <= hz.radius + this.player.radius) {
          this.combat.damagePlayer(hz.dmg, `环境危险·${infoHz.zone.name}`);
        }
        this.pendingHazards.splice(i, 1);
      }
    }

    this.enemySystem.update(dt, this.player, room, this.combat);
    this.bossSystem.update(dt, this.player, room, this.enemySystem, this.combat);
    this.combat.update(dt, this.player, room, targets);

    if (!room.cleared && room.type !== 'boss') {
      if (this.enemySystem.enemies.length === 0) {
        room.waveIndex++;
        if (room.waveIndex < room.totalWaves) {
          this.enemySystem.spawnWave(room, this.player, this.stats.elapsed / 60, room.waveIndex, this.getDiffConfig(), computeDynamicScale(this.stats.elapsed, this.player.level, this.stats.roomsCleared));
          this.ui.showToast(`第 ${room.waveIndex + 1} 波敌人逼近！`);
        } else {
          room.cleared = true;
          this.stats.roomsCleared++;
          this.combat.clearRoomProjectiles();
          if (this.zoneIdx < 3) this.zoneIdx++;
          this.ui.showToast(`区域清理完成 · 当前 ${this.getCampaignInfo().zone.name}（门禁开启）`);
          this.saveCurrentRun();
        }
      }
    }

    if (this.isDoorsUnlocked() && this.doorCooldown <= 0) {
      for (const dir of ['N', 'S', 'E', 'W']) {
        const nbId = room.neighbors[dir];
        if (nbId === null) continue;
        const rect = getDoorRect(room, dir);
        if (circleIntersectsRect(this.player.x, this.player.y, this.player.radius + 10, rect.x - 4, rect.y - 4, rect.w + 8, rect.h + 8)) {
          this._transitionToRoom(nbId, dir);
          break;
        }
      }
    }

    this.ui.updateHud(this);
    renderRoomMap(document.getElementById('minimap-canvas'), this.mapData, false);
  }

  _render() {
    const ctx = this.ctx;
    ctx.fillStyle = '#05070d';
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    const room = this.currentRoom;
    if (!room) {
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.06)';
      ctx.lineWidth = 1;
      const offset = (performance.now() * 0.02) % 60;
      ctx.beginPath();
      for (let x = offset; x < this.viewW; x += 60) { ctx.moveTo(x, 0); ctx.lineTo(x, this.viewH); }
      for (let y = offset; y < this.viewH; y += 60) { ctx.moveTo(0, y); ctx.lineTo(this.viewW, y); }
      ctx.stroke();
      return;
    }

    const fitX = this.viewW / room.width;
    const fitY = this.viewH / room.height;
    this.scale = clamp(Math.min(fitX, fitY) * 1.06, 0.62, 1.18);

    const worldViewW = this.viewW / this.scale;
    const worldViewH = this.viewH / this.scale;
    this.camX = room.width <= worldViewW ? (room.width - worldViewW) / 2 : clamp(this.player.x - worldViewW / 2, 0, room.width - worldViewW);
    this.camY = room.height <= worldViewH ? (room.height - worldViewH) / 2 : clamp(this.player.y - worldViewH / 2, 0, room.height - worldViewH);

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTimer > 0) {
      shakeX = (Math.random() - 0.5) * 2 * this.shakeIntensity;
      shakeY = (Math.random() - 0.5) * 2 * this.shakeIntensity;
    }

    const highQuality = this.settings.quality !== 'low';
    ctx.save();
    ctx.scale(this.scale, this.scale);
    ctx.translate(-this.camX + shakeX, -this.camY + shakeY);

    renderRoomBackground(ctx, room, this.mapData.rooms, this.isDoorsUnlocked(), highQuality);
    this.zoneSystem.render(ctx);
    this.combat.render(ctx, highQuality);
    this.enemySystem.render(ctx, highQuality, this.combat.statusSystem);
    this.bossSystem.render(ctx, highQuality);
    this.summonSystem.render(ctx);
    this.weaponSystem.render(ctx, this.player, highQuality, this.schoolMods);
    for (let i = 0; i < this.pendingHazards.length; i++) {
      const hz = this.pendingHazards[i];
      const prog = 1 - Math.max(0, hz.timer / hz.maxTimer);
      ctx.save();
      ctx.fillStyle = hz.type === 'toxic' ? 'rgba(34, 197, 94, 0.16)' : 'rgba(244, 63, 94, 0.18)';
      ctx.strokeStyle = hz.type === 'toxic' ? '#22c55e' : '#f43f5e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, hz.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, hz.radius * prog, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    this.player.render(ctx, highQuality);

    ctx.restore();
  }
}
