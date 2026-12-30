import { renderMasterView } from './assimilacao/mestre/master.js';
import { createFirebaseRoomBridge } from './firebase-bridge.js';

const GM_UI_KEY = 'nexus_assimilacao_gm_base_v1';
const PLAYER_STORAGE_KEY = 'nexus_assimilacao_v1';
const PLAYER_ROLL_BRIDGE_KEY = 'nexus_assimilacao_player_roll_v1';
const PLAYER_ITEM_BRIDGE_KEY = 'nexus_assimilacao_player_item_v1';
const ROOM_ID_KEY = 'nexus_assimilacao_room_id';

const SUPABASE_URL = 'https://yoxgtbbnudmotwxowijd.supabase.co';
const SUPABASE_KEY = 'sb_publishable_v_GgIhCrQKM_xkwFkKbX9w_M3mqQwjn';

const defaultState = {
  roomId: 'mesa-01',
  openTabs: [],
  activeInnerTab: '',
  selectedPlayerId: '',
  playersCollapsed: false,
  removedPlayerIds: [],
  removedPlayerNames: [],
  players: [],
  sentItems: [],
  regions: [],
  refuges: [],
  npcs: [],
  threats: [],
  scratchpad: '',
  notes: [],
  media: [],
  activeMapId: '',
  mesaMaps: [],
  mapZoom: 100,
  panX: 0,
  panY: 0,
  showGrid: true,
  selectedTokenIds: [],
  tokens: [],
  drawings: [],
  secretRooms: [],
  coverShapes: [],
  logs: [],
  historyLogs: ['Sessão iniciada.']
};

function isDefaultBlankName(name) {
  const clean = String(name || '').trim().toLowerCase();
  return !clean || clean === 'infectado(a)' || clean === 'infectado(a) 1';
}

function isUserTyping() {
  const el = document.activeElement;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

export const MasterCore = {
  state: structuredClone(defaultState),
  seconds: 0,
  running: true,
  onlineBridge: null,
  gmClientId: `gm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  _seenRollKeys: new Set(),
  _renderTimer: null,
  _pendingRender: false,
  _lastExternalMesaSig: '',

  init() {
    try {
      const savedRoom = localStorage.getItem(ROOM_ID_KEY);
      const saved = localStorage.getItem(GM_UI_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        const rawPlayers = Array.isArray(parsed.players) ? parsed.players : [];
        const cleanPlayers = rawPlayers.filter(p => !(p.id === 'p1' && isDefaultBlankName(p.name)));

        this.state = {
          ...structuredClone(defaultState),
          ...parsed,
          roomId: savedRoom || parsed.roomId || 'mesa-01',
          playersCollapsed: Boolean(parsed.playersCollapsed),
          removedPlayerIds: Array.isArray(parsed.removedPlayerIds) ? parsed.removedPlayerIds : [],
          removedPlayerNames: Array.isArray(parsed.removedPlayerNames) ? parsed.removedPlayerNames : [],
          players: cleanPlayers,
          openTabs: Array.isArray(parsed.openTabs) ? parsed.openTabs : [],
          sentItems: Array.isArray(parsed.sentItems) ? parsed.sentItems : [],
          regions: Array.isArray(parsed.regions) ? parsed.regions : [],
          refuges: Array.isArray(parsed.refuges) ? parsed.refuges : [],
          npcs: Array.isArray(parsed.npcs) ? parsed.npcs : [],
          threats: Array.isArray(parsed.threats) ? parsed.threats : [],
          scratchpad: typeof parsed.scratchpad === 'string' ? parsed.scratchpad : '',
          notes: Array.isArray(parsed.notes) ? parsed.notes : [],
          media: Array.isArray(parsed.media) ? parsed.media : [],
          mesaMaps: Array.isArray(parsed.mesaMaps) ? parsed.mesaMaps : [],
          selectedTokenIds: Array.isArray(parsed.selectedTokenIds) ? parsed.selectedTokenIds : [],
          tokens: Array.isArray(parsed.tokens) ? parsed.tokens : [],
          drawings: Array.isArray(parsed.drawings) ? parsed.drawings : [],
          secretRooms: Array.isArray(parsed.secretRooms) ? parsed.secretRooms : [],
          coverShapes: Array.isArray(parsed.coverShapes) ? parsed.coverShapes : [],
          logs: Array.isArray(parsed.logs) ? parsed.logs : [],
          historyLogs: Array.isArray(parsed.historyLogs)
            ? parsed.historyLogs
            : (Array.isArray(parsed.logs) ? [...parsed.logs] : ['Sessão iniciada.'])
        };
      }
    } catch (_) {}
    this.syncPlayerData();
    this.save(false);
  },

  initOnline() {
    const roomId = this.state.roomId || 'mesa-01';
    const bridge = createFirebaseRoomBridge({
      supabaseUrl: SUPABASE_URL,
      supabaseKey: SUPABASE_KEY,
      roomId,
      clientId: this.gmClientId
    });
    this.attachOnlineBridge(bridge);
  },

  scheduleRender(force = false) {
    if (force) {
      clearTimeout(this._renderTimer);
      this._renderTimer = null;
      this._pendingRender = false;
      renderMasterView(this);
      return;
    }

    if (isUserTyping()) {
      this._pendingRender = true;
      return;
    }

    clearTimeout(this._renderTimer);
    this._renderTimer = setTimeout(() => {
      this._renderTimer = null;
      if (isUserTyping()) {
        this._pendingRender = true;
        return;
      }
      this._pendingRender = false;
      renderMasterView(this);
    }, 60);
  },

  setRoomId(nextRoomId) {
    const clean = String(nextRoomId || 'mesa-01').trim() || 'mesa-01';
    this.state.roomId = clean;
    this._lastExternalMesaSig = '';
    try {
      localStorage.setItem(ROOM_ID_KEY, clean);
    } catch (_) {}
    if (this.onlineBridge?.setRoom) {
      this.onlineBridge.setRoom(clean);
    }
    this.save(true);
  },

  isPlayerBlocked(playerId, playerName = '') {
    const pid = String(playerId || '').trim();
    const normName = String(playerName || '').trim().toLowerCase();
    const blockedIds = Array.isArray(this.state.removedPlayerIds) ? this.state.removedPlayerIds : [];
    const blockedNames = Array.isArray(this.state.removedPlayerNames) ? this.state.removedPlayerNames : [];

    if (pid && blockedIds.includes(pid)) return true;
    if (normName && blockedNames.includes(normName)) return true;
    return false;
  },

  attachOnlineBridge(bridge) {
    this.onlineBridge = bridge || null;
    if (!this.onlineBridge?.on) return;

    this.onlineBridge.on('player:sheet', (char) => {
      if (this.isPlayerBlocked(char?.playerId, char?.name || char?.characterName)) {
        this.onlineBridge?.publish?.('player:kicked', {
          roomId: this.state.roomId || 'mesa-01',
          targetPlayerId: String(char?.playerId || ''),
          targetPlayerName: String(char?.name || char?.characterName || '')
        });
        return;
      }
      if (this.applyPlayerSheetSnapshot(char)) {
        this.save(false);
        this.scheduleRender(false);
      }
    });

    this.onlineBridge.on('player:roll', (roll) => {
      if (this.isPlayerBlocked(roll?.playerId, roll?.player)) return;
      this.applyPlayerRoll(roll);
    });

    this.onlineBridge.on('mesa:update', (external) => {
      if (external?.senderPlayerId && this.isPlayerBlocked(external.senderPlayerId, external.senderPlayerName)) {
        return;
      }
      this.applyExternalMesaUpdate(external);
    });

    this.onlineBridge.on('room:hello', (hello) => {
      if (this.isPlayerBlocked(hello?.playerId, hello?.playerName)) {
        this.onlineBridge?.publish?.('player:kicked', {
          roomId: this.state.roomId || 'mesa-01',
          targetPlayerId: String(hello?.playerId || ''),
          targetPlayerName: String(hello?.playerName || '')
        });
        return;
      }
      this.broadcastMesaSnapshot('mesa:sync');
    });
  },

  broadcastMesaSnapshot(eventName = 'mesa:update') {
    if (!this.onlineBridge?.publish) return;
    this.onlineBridge.publish(eventName, {
      roomId: this.state.roomId || 'mesa-01',
      activeMapId: this.state.activeMapId || '',
      mesaMaps: Array.isArray(this.state.mesaMaps) ? this.state.mesaMaps : [],
      tokens: Array.isArray(this.state.tokens) ? this.state.tokens : [],
      drawings: Array.isArray(this.state.drawings) ? this.state.drawings : [],
      secretRooms: Array.isArray(this.state.secretRooms) ? this.state.secretRooms : [],
      coverShapes: Array.isArray(this.state.coverShapes) ? this.state.coverShapes : [],
      kickedPlayerIds: Array.isArray(this.state.removedPlayerIds) ? this.state.removedPlayerIds : [],
      kickedPlayerNames: Array.isArray(this.state.removedPlayerNames) ? this.state.removedPlayerNames : []
    });
  },

  applyPlayerSheetSnapshot(char) {
    if (!char || typeof char !== 'object') return false;
    if (char.roomId && this.state.roomId && char.roomId !== this.state.roomId) return false;

    const pid = String(char.playerId || '').trim();
    const rawName = String(char.name || char.characterName || '').trim();

    if (!pid || isDefaultBlankName(rawName)) return false;
    if (this.isPlayerBlocked(pid, rawName)) return false;

    const inst = Array.isArray(char.instincts) ? char.instincts : [1, 1, 1, 1, 1, 1];
    const potencia = Number(inst[2]) || 1;
    const resolucao = Number(inst[4]) || 1;
    const hpPerLvl = 1 + potencia + resolucao;
    const maxHp = hpPerLvl * 6;
    const damageTaken = Math.min(maxHp, Math.max(0, Number(char.damageTaken) || 0));
    const currentHp = Math.max(0, maxHp - damageTaken);

    const dp = Number(char.determinationPoints ?? char.determinationLevel ?? 9);
    const ap = Number(char.assimilationPoints ?? (10 - (Number(char.determinationLevel) || 9)));
    const playerColor = char.tokenColor || char.color || '#4cd964';

    let local = this.state.players.find(
      p => p.id === pid || p.name.trim().toLowerCase() === rawName.toLowerCase()
    );

    let changed = false;
    if (!local) {
      local = { id: pid, name: rawName, hp: currentHp, maxHp, dp, ap, portrait: '', tokenColor: playerColor };
      this.state.players.unshift(local);
      changed = true;
    } else if (
      local.id !== pid ||
      local.name !== rawName ||
      local.hp !== currentHp ||
      local.maxHp !== maxHp ||
      local.dp !== dp ||
      local.ap !== ap ||
      (playerColor && local.tokenColor !== playerColor)
    ) {
      local.id = pid;
      local.name = rawName;
      local.hp = currentHp;
      local.maxHp = maxHp;
      local.dp = dp;
      local.ap = ap;
      if (playerColor) local.tokenColor = playerColor;
      changed = true;
    }

    if (!this.state.selectedPlayerId) {
      this.state.selectedPlayerId = local.id;
      changed = true;
    }

    return changed;
  },

  removePlayer(playerId) {
    if (!playerId) return;
    const idStr = String(playerId);
    const target = (this.state.players || []).find(p => String(p.id) === idStr);
    const targetName = String(target?.name || '').trim();
    const normName = targetName.toLowerCase();

    this.state.players = (this.state.players || []).filter(p => String(p.id) !== idStr);

    this.state.removedPlayerIds = Array.isArray(this.state.removedPlayerIds) ? this.state.removedPlayerIds : [];
    if (!this.state.removedPlayerIds.includes(idStr)) this.state.removedPlayerIds.push(idStr);

    this.state.removedPlayerNames = Array.isArray(this.state.removedPlayerNames) ? this.state.removedPlayerNames : [];
    if (normName && !isDefaultBlankName(normName) && !this.state.removedPlayerNames.includes(normName)) {
      this.state.removedPlayerNames.push(normName);
    }

    this.state.tokens = (this.state.tokens || []).filter(t => String(t.ownerId) !== idStr);
    this.state.drawings = (this.state.drawings || []).filter(d => String(d.ownerId) !== idStr);

    if (String(this.state.selectedPlayerId) === idStr) {
      this.state.selectedPlayerId = this.state.players[0]?.id || '';
    }

    this.onlineBridge?.publish?.('player:kicked', {
      roomId: this.state.roomId || 'mesa-01',
      targetPlayerId: idStr,
      targetPlayerName: targetName
    });

    this.save(true);
    if (targetName) {
      this.addLog(`Jogador "${targetName}" removido e desconectado da mesa.`, {}, false);
    }
    this.scheduleRender(true);
  },

  restoreRemovedPlayers() {
    this.state.removedPlayerIds = [];
    this.state.removedPlayerNames = [];
    this.save(true);
    this.syncPlayerData();
    this.addLog('Lista de jogadores removidos foi limpa.', {}, false);
    this.scheduleRender(true);
  },

  applyPlayerRoll(roll) {
    if (!roll || typeof roll !== 'object') return;
    if (roll.roomId && this.state.roomId && roll.roomId !== this.state.roomId) return;
    if (this.isPlayerBlocked(roll.playerId, roll.player)) return;

    const key = roll.rollId || `${roll.player || ''}-${roll.testLabel || ''}-${roll.sentAt || ''}`;
    if (key && this._seenRollKeys.has(key)) return;
    if (key) {
      this._seenRollKeys.add(key);
      if (this._seenRollKeys.size > 300) {
        this._seenRollKeys.delete(this._seenRollKeys.values().next().value);
      }
    }

    const a = roll?.totals?.A ?? 0;
    const b = roll?.totals?.B ?? 0;
    const c = roll?.totals?.C ?? 0;
    const player = roll.player || 'Jogador';
    const testLabel = roll.testLabel || 'Teste';

    this.addLog(`${player} rolou ${testLabel}: ${a} Suc, ${b} Adap, ${c} Press.`, { toTableFeed: true }, false);
    this.scheduleRender(false);
  },

  applyExternalMesaUpdate(external) {
    if (!external || typeof external !== 'object') return;
    if (external.roomId && this.state.roomId && external.roomId !== this.state.roomId) return;

    const sig = JSON.stringify({
      activeMapId: external.activeMapId ?? this.state.activeMapId,
      tokens: external.tokens,
      drawings: external.drawings,
      mesaMaps: external.mesaMaps
    });
    if (sig === this._lastExternalMesaSig) return;
    this._lastExternalMesaSig = sig;

    if (Array.isArray(external.tokens)) {
      const currentTokens = Array.isArray(this.state.tokens) ? this.state.tokens : [];
      this.state.tokens = external.tokens
        .filter(t => !this.isPlayerBlocked(t.ownerId, t.ownerName))
        .map(t => ({
          ...(currentTokens.find(ct => ct.id === t.id) || {}),
          ...t,
          src: t.src || currentTokens.find(ct => ct.id === t.id)?.src || ''
        }));
    }
    if (Array.isArray(external.drawings)) {
      this.state.drawings = external.drawings.filter(d => !this.isPlayerBlocked(d.ownerId, ''));
    }
    if (Array.isArray(external.mesaMaps)) {
      const currentMaps = Array.isArray(this.state.mesaMaps) ? this.state.mesaMaps : [];
      this.state.mesaMaps = external.mesaMaps.map((m, i) => ({
        ...(currentMaps[i] || {}),
        ...m,
        src: m.src || currentMaps.find(cm => cm.uid === m.uid || cm.mediaId === m.mediaId)?.src || ''
      }));
    }

    try {
      localStorage.setItem(GM_UI_KEY, JSON.stringify(this.state));
    } catch (_) {}
    this.scheduleRender(false);
  },

  syncPlayerData() {
    try {
      const raw = localStorage.getItem(PLAYER_STORAGE_KEY);
      if (!raw) return false;
      return this.applyPlayerSheetSnapshot(JSON.parse(raw));
    } catch (_) {
      return false;
    }
  },

  save(publishOnline = true) {
    try {
      let existing = {};
      const raw = localStorage.getItem(GM_UI_KEY);
      if (raw) existing = JSON.parse(raw) || {};

      const merged = {
        ...existing,
        ...this.state,
        tokens: Array.isArray(this.state.tokens) ? this.state.tokens : (existing.tokens || []),
        drawings: Array.isArray(this.state.drawings) ? this.state.drawings : (existing.drawings || []),
        mesaMaps: Array.isArray(this.state.mesaMaps) ? this.state.mesaMaps : (existing.mesaMaps || [])
      };

      localStorage.setItem(GM_UI_KEY, JSON.stringify(merged));
      if (this.state.roomId) {
        localStorage.setItem(ROOM_ID_KEY, this.state.roomId);
      }

      if (publishOnline) {
        this.broadcastMesaSnapshot('mesa:update');
      }
    } catch (_) {}
  },

  sendItemToPlayer(itemData, targetPlayerId = '') {
    const targetId = targetPlayerId || this.state.selectedPlayerId || '';
    const targetPlayer = (this.state.players || []).find(p => p.id === targetId) || null;
    const dispatchId = `gm-item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const normalizedItem = typeof itemData === 'string'
      ? {
          id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          name: itemData,
          desc: 'Enviado pelo Mestre',
          equipped: false
        }
      : {
          ...itemData,
          id: itemData?.id || `item-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          name: itemData?.name || itemData?.title || 'Item',
          desc: itemData?.desc || itemData?.description || 'Enviado pelo Mestre',
          equipped: Boolean(itemData?.equipped)
        };

    const dispatchRecord = {
      id: dispatchId,
      dispatchId,
      roomId: this.state.roomId || 'mesa-01',
      targetPlayerId: targetPlayer?.id || '',
      targetPlayerName: targetPlayer?.name || '',
      item: normalizedItem,
      sentAt: Date.now()
    };

    if (!itemData?._skipMasterHistory) {
      this.state.sentItems.unshift(dispatchRecord);
      this.state.sentItems = this.state.sentItems.slice(0, 60);
    }

    try {
      localStorage.setItem(PLAYER_ITEM_BRIDGE_KEY, JSON.stringify(dispatchRecord));
    } catch (_) {}

    if (this.onlineBridge?.publish) {
      this.onlineBridge.publish('gm:item', dispatchRecord);
    }

    const destLabel = targetPlayer?.name || 'todos os jogadores';
    this.addLog(`Item "${normalizedItem.name}" enviado para ${destLabel}.`, { toTableFeed: true }, false);
    this.scheduleRender(true);
  },

  addLog(text, options = {}, publishOnline = false) {
    const now = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const entry = `[${now}] ${text}`;
    this.state.historyLogs.unshift(entry);
    this.state.historyLogs = this.state.historyLogs.slice(0, 80);

    if (options.toTableFeed) {
      this.state.logs.unshift(entry);
      this.state.logs = this.state.logs.slice(0, 40);
    }
    this.save(publishOnline);
  },

  clearTableLogs() {
    this.state.logs = [];
    this.save(false);
    this.scheduleRender(true);
  },

  addMediaItem(item) {
    this.state.media.unshift(item);
    if (!this.state.activeMapId && item.type === 'image') {
      this.state.activeMapId = item.id;
    }
    this.save(false);
    this.addLog(`Mídia salva: "${item.title}".`, {}, false);
    this.scheduleRender(true);
  },

  pullMapToMesa(mediaId) {
    if (!mediaId) {
      this.state.activeMapId = '';
      this.state.mesaMaps = [];
      this.state.panX = 0;
      this.state.panY = 0;
      this.state.mapZoom = 100;
      this.state.activeInnerTab = '';
      this.save(true);
      this.syncSidebarHighlight();
      this.scheduleRender(true);
      return;
    }

    const found = (this.state.media || []).find(m => m.id === mediaId);
    if (!found) return;

    this.state.activeMapId = found.id;
    this.state.mesaMaps = Array.isArray(this.state.mesaMaps) ? this.state.mesaMaps : [];
    const offset = this.state.mesaMaps.length * 40;

    this.state.mesaMaps.push({
      uid: `mmap-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      mediaId: found.id,
      title: found.title,
      src: found.src,
      x: offset,
      y: offset,
      scale: 100,
      pinned: false
    });

    this.state.activeInnerTab = '';
    this.save(true);
    this.syncSidebarHighlight();
    this.addLog(`Mapa adicionado à Mesa: "${found.title}".`, {}, false);
    this.scheduleRender(true);
  },

  togglePinLastMap() {
    const maps = Array.isArray(this.state.mesaMaps) ? this.state.mesaMaps : [];
    if (!maps.length) return;
    const target = maps[maps.length - 1];
    target.pinned = !target.pinned;
    this.save(true);
    this.scheduleRender(true);
  },

  removeMesaMap(uid = '') {
    const currentMaps = Array.isArray(this.state.mesaMaps) ? [...this.state.mesaMaps] : [];
    if (!currentMaps.length) {
      this.state.activeMapId = '';
      this.save(true);
      this.scheduleRender(true);
      return;
    }

    const idx = uid ? currentMaps.findIndex(m => m.uid === uid) : currentMaps.length - 1;
    if (idx !== -1) currentMaps.splice(idx, 1);

    this.state.mesaMaps = currentMaps;
    this.state.activeMapId = currentMaps.length ? currentMaps[currentMaps.length - 1].mediaId : '';

    if (!currentMaps.length) {
      this.state.panX = 0;
      this.state.panY = 0;
      this.state.mapZoom = 100;
    }

    this.save(true);
    this.scheduleRender(true);
  },

  removeSelectedTokens() {
    const selectedSet = new Set(this.state.selectedTokenIds || []);
    if (!selectedSet.size) return;

    this.state.tokens = (this.state.tokens || []).filter(t => !selectedSet.has(t.id));
    this.state.selectedTokenIds = [];
    this.save(true);
    this.scheduleRender(true);
  },

  spawnTokenFromMedia(mediaId, kind = 'ally', color = '') {
    const item = this.state.media.find(m => m.id === mediaId);
    if (!item || !item.src) return;

    this.syncPlayerData();
    const selectedPlayer = this.state.players.find(p => p.id === this.state.selectedPlayerId) || this.state.players[0];
    const resolvedColor = color || (kind === 'ally' ? (selectedPlayer?.tokenColor || '#4cd964') : '#ff4d41');

    const index = this.state.tokens.length;
    const tok = {
      id: `tok-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      ownerId: kind === 'ally' ? (selectedPlayer?.id || 'gm') : 'gm',
      title: item.title,
      src: item.src,
      kind,
      color: resolvedColor,
      scale: 100,
      x: 160 + (index * 28),
      y: 160 + (index * 18)
    };

    this.state.tokens.push(tok);
    this.state.selectedTokenIds = [tok.id];
    this.state.activeInnerTab = '';
    this.save(true);
    this.syncSidebarHighlight();
    this.addLog(`Token "${item.title}" colocado na Mesa.`, {}, false);
    this.scheduleRender(true);
  },

  setSelectedTokensColor(color) {
    if (!color) return;
    const selectedIds = new Set(this.state.selectedTokenIds || []);
    if (!selectedIds.size) return;

    this.state.tokens = (this.state.tokens || []).map(tok => (
      selectedIds.has(tok.id) ? { ...tok, color } : tok
    ));
    this.save(true);
    this.scheduleRender(true);
  },

  setTab(tab) {
    if (tab === 'mesa') {
      this.state.activeInnerTab = '';
    } else {
      if (!this.state.openTabs.includes(tab)) this.state.openTabs.push(tab);
      this.state.activeInnerTab = tab;
    }
    this.save(false);
    this.syncSidebarHighlight();
    this.scheduleRender(true);
  },

  closeInnerTab(tab) {
    this.state.openTabs = this.state.openTabs.filter(t => t !== tab);
    if (this.state.activeInnerTab === tab) {
      this.state.activeInnerTab = this.state.openTabs[this.state.openTabs.length - 1] || '';
    }
    this.save(false);
    this.syncSidebarHighlight();
    this.scheduleRender(true);
  },

  syncSidebarHighlight() {
    const current = this.state.activeInnerTab || 'mesa';
    document.querySelectorAll('.gm-nav-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === current);
    });
  },

  selectPlayer(id) {
    this.state.selectedPlayerId = id;
    this.save(false);
    this.scheduleRender(true);
  },

  resetSession() {
    this.seconds = 0;
    this.state.players.forEach(p => {
      p.dp = 9;
      p.ap = 1;
    });
    this.addLog('Sessão reiniciada.', {}, false);
    this.scheduleRender(true);
  }
};

function formatTime(sec) {
  const h = String(Math.floor(sec / 3600)).padStart(2, '0');
  const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

window.addEventListener('storage', (e) => {
  if (!e || !e.key) return;

  if (e.key === PLAYER_STORAGE_KEY && e.newValue) {
    try {
      if (MasterCore.applyPlayerSheetSnapshot(JSON.parse(e.newValue))) {
        MasterCore.save(false);
        MasterCore.scheduleRender(false);
      }
    } catch (_) {}
  } else if (e.key === PLAYER_ROLL_BRIDGE_KEY && e.newValue) {
    try {
      MasterCore.applyPlayerRoll(JSON.parse(e.newValue));
    } catch (_) {}
  } else if (e.key === GM_UI_KEY && e.newValue) {
    try {
      MasterCore.applyExternalMesaUpdate(JSON.parse(e.newValue));
    } catch (_) {}
  }
});

document.addEventListener('focusout', () => {
  if (MasterCore._pendingRender && !isUserTyping()) {
    MasterCore.scheduleRender(false);
  }
});

document.addEventListener('DOMContentLoaded', () => {
  MasterCore.init();
  MasterCore.initOnline();
  MasterCore.syncSidebarHighlight();
  MasterCore.scheduleRender(true);

  document.querySelectorAll('.gm-nav-btn').forEach(btn => {
    btn.addEventListener('click', () => MasterCore.setTab(btn.dataset.tab));
  });

  document.getElementById('btnResetSession')?.addEventListener('click', () => {
    MasterCore.resetSession();
  });

  const timerEl = document.getElementById('gmSessionTimer');
  setInterval(() => {
    if (MasterCore.running) {
      MasterCore.seconds += 1;
      if (timerEl) timerEl.textContent = formatTime(MasterCore.seconds);
    }
  }, 1000);

  document.getElementById('btnTimerToggle')?.addEventListener('click', (e) => {
    MasterCore.running = !MasterCore.running;
    e.currentTarget.textContent = MasterCore.running ? '❚❚' : '▶';
  });

  document.getElementById('btnTimerReset')?.addEventListener('click', () => {
    MasterCore.seconds = 0;
    if (timerEl) timerEl.textContent = '00:00:00';
  });
});