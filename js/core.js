import { AssimilacaoModule } from './assimilacao/sheet.js';
import { formatSymbolsHTML, getSymbolIcon } from './assimilacao/rules.js';
import { createFirebaseRoomBridge } from './firebase-bridge.js';

const GM_SYNC_KEY = 'nexus_assimilacao_gm_base_v1';
const PLAYER_STORAGE_KEY = 'nexus_assimilacao_v1';
const PLAYER_ROLL_BRIDGE_KEY = 'nexus_assimilacao_player_roll_v1';
const PLAYER_ITEM_BRIDGE_KEY = 'nexus_assimilacao_player_item_v1';
const ROOM_ID_KEY = 'nexus_assimilacao_room_id';
const STABLE_PLAYER_ID_KEY = 'nexus_assimilacao_persistent_player_id';

const SUPABASE_URL = 'https://yoxgtbbnudmotwxowijd.supabase.co';
const SUPABASE_KEY = 'sb_publishable_v_GgIhCrQKM_xkwFkKbX9w_M3mqQwjn';

const esc = (v = '') => String(v).replace(/[&<"]/g, m => ({ '&': '&amp;', '<': '&lt;', '"': '&quot;' }[m]));

function getStablePlayerId() {
  try {
    let id = localStorage.getItem(STABLE_PLAYER_ID_KEY);
    if (!id) {
      id = `plr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      localStorage.setItem(STABLE_PLAYER_ID_KEY, id);
    }
    return id;
  } catch (_) {
    return AssimilacaoModule.state?.playerId || `plr-${Date.now()}`;
  }
}

function hasValidCharacterName(name) {
  const clean = String(name || '').trim().toLowerCase();
  return Boolean(clean && clean !== 'infectado(a)' && clean !== 'infectado(a) 1');
}

function renderFeedEntry(message) {
  const feed = document.getElementById('rollFeed');
  if (!feed || !message) return;

  const dedupKey = message.rollId || `${message.player || ''}-${message.testLabel || ''}-${message.sentAt || ''}`;
  if (dedupKey && feed.querySelector(`[data-roll-key="${CSS.escape(String(dedupKey))}"]`)) {
    return;
  }

  const item = document.createElement('li');
  item.className = 'feed-item';
  if (dedupKey) item.dataset.rollKey = String(dedupKey);

  const diceMarkup = (message.dice || [])
    .map(die => `<span class="mini-die ${die.kept ? 'kept' : ''}">d${die.sides}: ${formatSymbolsHTML(die.symbols, true)}</span>`)
    .join('');

  const totals = message.totals || { A: 0, B: 0, C: 0 };

  item.innerHTML = `
    <div class="feed-item-head">
      <strong>${esc(message.player || 'Infectado(a)')}</strong>
      <span class="muted">${esc(message.timestamp || '')}</span>
    </div>
    <div class="muted">${esc(message.testLabel || 'Rolagem')}</div>
    ${diceMarkup ? `<div class="feed-dice-row">${diceMarkup}</div>` : ''}
    <div class="feed-totals" style="display:flex; gap:10px; margin-top:4px;">
      <span class="sym-badge sym-A">${totals.A ?? 0} ${getSymbolIcon('A', true)}</span>
      <span class="sym-badge sym-B">${totals.B ?? 0} ${getSymbolIcon('B', true)}</span>
      <span class="sym-badge sym-C">${totals.C ?? 0} ${getSymbolIcon('C', true)}</span>
    </div>
  `;

  feed.prepend(item);
}

const roomSession = {
  roomId: 'mesa-01',
  kickedFromRoom: false,
  rollListeners: new Set(),
  itemListeners: new Set(),
  bridge: null,
  syncTimer: null,
  mesaPushTimer: null,
  mesaUiTimer: null,
  pendingMesaState: null,
  lastSheetSig: '',
  lastMesaStateSig: '',

  matchesCurrentPlayer(targetId, targetName) {
    const myId = String(AssimilacaoModule.state?.playerId || '').trim();
    const myName = String(AssimilacaoModule.state?.name || '').trim().toLowerCase();
    const tid = String(targetId || '').trim();
    const tname = String(targetName || '').trim().toLowerCase();
    return Boolean((tid && myId && tid === myId) || (tname && myName && tname === myName));
  },

  revokeRoomAccess(reason = 'Você foi removido desta mesa pelo Mestre.') {
    this.kickedFromRoom = true;
    clearTimeout(this.syncTimer);
    clearTimeout(this.mesaPushTimer);
    clearTimeout(this.mesaUiTimer);
    this.pendingMesaState = null;

    try { localStorage.removeItem(GM_SYNC_KEY); } catch (_) {}
    this.bridge?.destroy?.();

    const statusEl = document.getElementById('roomStatusText');
    if (statusEl) {
      statusEl.textContent = `Acesso revogado na sala "${this.roomId}"`;
      statusEl.style.color = '#8c2318';
    }

    const noteEl = document.getElementById('rollNote');
    if (noteEl) noteEl.textContent = `⛔ ${reason}`;

    if (AssimilacaoModule.activePage === 'mesa') {
      const host = document.getElementById('sheetPaperHost');
      if (host) {
        host.innerHTML = `
          <div style="padding:32px 16px; text-align:center; color:#8c2318; font-weight:700;">
            ⛔ ${esc(reason)}<br/>
            <span class="muted" style="font-weight:400; font-size:0.85rem;">Você não tem mais acesso ao mapa, tokens ou rolagens desta sala.</span>
          </div>
        `;
      }
    }
  },

  scheduleMesaUiUpdate(mesaData) {
    if (this.kickedFromRoom || AssimilacaoModule.activePage !== 'mesa') return;
    this.pendingMesaState = mesaData;
    clearTimeout(this.mesaUiTimer);
    this.mesaUiTimer = setTimeout(() => {
      const next = this.pendingMesaState;
      this.pendingMesaState = null;
      this.mesaUiTimer = null;
      if (!next || this.kickedFromRoom || AssimilacaoModule.activePage !== 'mesa') return;

      if (typeof AssimilacaoModule.updateRemoteMesa === 'function') {
        AssimilacaoModule.updateRemoteMesa(next);
      } else {
        AssimilacaoModule.renderActiveSheetPage();
      }
    }, 50);
  },

  setBridge(bridge) {
    this.bridge = bridge;
    if (!this.bridge?.on) return;

    this.bridge.on('player:kicked', (payload) => {
      if (!payload) return;
      if (payload.roomId && payload.roomId !== this.roomId) return;
      if (this.matchesCurrentPlayer(payload.targetPlayerId, payload.targetPlayerName)) {
        this.revokeRoomAccess();
      }
    });

    this.bridge.on('player:roll', (rollPayload) => {
      if (this.kickedFromRoom || !rollPayload) return;
      if (rollPayload.roomId && rollPayload.roomId !== this.roomId) return;
      this.rollListeners.forEach(listener => listener(rollPayload));
    });

    this.bridge.on('gm:item', (payload) => {
      if (this.kickedFromRoom) return;
      this.emitIncomingItem(payload);
    });

    this.bridge.on('mesa:update', (external) => {
      if (this.kickedFromRoom) return;
      this.applyRemoteMesaState(external);
    });

    this.bridge.on('mesa:sync', (external) => {
      if (this.kickedFromRoom) return;
      this.applyRemoteMesaState(external);
    });
  },

  connect(roomId) {
    this.roomId = String(roomId || 'mesa-01').trim() || 'mesa-01';
    this.kickedFromRoom = false;

    const statusEl = document.getElementById('roomStatusText');
    if (statusEl) {
      statusEl.textContent = `Sala "${this.roomId}" ativa`;
      statusEl.style.color = '';
    }

    try { localStorage.setItem(ROOM_ID_KEY, this.roomId); } catch (_) {}
    this.bridge?.setRoom?.(this.roomId);

    this.lastSheetSig = '';
    this.lastMesaStateSig = '';
    const charName = AssimilacaoModule.state?.name || '';
    if (hasValidCharacterName(charName)) this.pushSheetSnapshot(true);

    this.bridge?.publish?.('room:hello', {
      roomId: this.roomId,
      playerId: AssimilacaoModule.state?.playerId || '',
      playerName: charName
    });
  },

  onRoll(callback) {
    if (typeof callback === 'function') this.rollListeners.add(callback);
  },

  onItem(callback) {
    if (typeof callback === 'function') this.itemListeners.add(callback);
  },

  async sendRoll(payload) {
    if (this.kickedFromRoom) return;
    const timestamp = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const entry = {
      ...payload,
      rollId: payload.rollId || `roll-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      roomId: this.roomId,
      timestamp,
      sentAt: Date.now()
    };
    this.rollListeners.forEach(listener => listener(entry));

    try {
      localStorage.setItem(PLAYER_ROLL_BRIDGE_KEY, JSON.stringify(entry));
    } catch (_) {}

    await this.bridge?.publish?.('player:roll', entry);
  },

  emitIncomingItem(itemPayload) {
    if (this.kickedFromRoom || !itemPayload) return;
    if (itemPayload.roomId && itemPayload.roomId !== this.roomId) return;
    this.itemListeners.forEach(listener => listener(itemPayload));
  },

  pushSheetSnapshot(force = false) {
    if (this.kickedFromRoom) return;
    const char = AssimilacaoModule.state;
    if (!char || !hasValidCharacterName(char.name)) return;
    if (!force && !this.bridge) return;

    const snapshot = {
      roomId: this.roomId,
      playerId: char.playerId,
      name: char.name.trim(),
      instincts: char.instincts,
      damageTaken: char.damageTaken,
      determinationLevel: char.determinationLevel,
      determinationPoints: char.determinationPoints,
      assimilationPoints: char.assimilationPoints,
      tokenColor: char.tokenColor
    };

    const sig = JSON.stringify(snapshot);
    if (!force && sig === this.lastSheetSig) return;
    this.lastSheetSig = sig;

    this.bridge?.publish?.('player:sheet', snapshot);
  },

  scheduleSheetSync() {
    if (this.kickedFromRoom) return;
    clearTimeout(this.syncTimer);
    this.syncTimer = setTimeout(() => this.pushSheetSnapshot(false), 450);
  },

  scheduleMesaContribution() {
    if (this.kickedFromRoom) return;
    clearTimeout(this.mesaPushTimer);
    this.mesaPushTimer = setTimeout(() => this.pushMesaContribution(), 250);
  },

  pushMesaContribution() {
    if (this.kickedFromRoom || !this.bridge?.publish) return;
    try {
      const rawGm = localStorage.getItem(GM_SYNC_KEY);
      if (!rawGm) return;
      const gm = JSON.parse(rawGm);
      this.bridge.publish('mesa:update', {
        roomId: this.roomId,
        senderPlayerId: AssimilacaoModule.state?.playerId || '',
        senderPlayerName: AssimilacaoModule.state?.name || '',
        activeMapId: gm.activeMapId || '',
        mesaMaps: Array.isArray(gm.mesaMaps) ? gm.mesaMaps : [],
        tokens: Array.isArray(gm.tokens) ? gm.tokens : [],
        drawings: Array.isArray(gm.drawings) ? gm.drawings : [],
        secretRooms: Array.isArray(gm.secretRooms) ? gm.secretRooms : [],
        coverShapes: Array.isArray(gm.coverShapes) ? gm.coverShapes : []
      });
    } catch (_) {}
  },

  applyRemoteMesaState(external) {
    if (this.kickedFromRoom || !external || typeof external !== 'object') return;
    if (external.roomId && external.roomId !== this.roomId) return;

    const myId = String(AssimilacaoModule.state?.playerId || '').trim();
    const myName = String(AssimilacaoModule.state?.name || '').trim().toLowerCase();
    const kickedIds = Array.isArray(external.kickedPlayerIds) ? external.kickedPlayerIds : [];
    const kickedNames = Array.isArray(external.kickedPlayerNames) ? external.kickedPlayerNames : [];

    if ((myId && kickedIds.includes(myId)) || (myName && kickedNames.includes(myName))) {
      this.revokeRoomAccess();
      return;
    }

    let merged = null;
    try {
      let current = {};
      const raw = localStorage.getItem(GM_SYNC_KEY);
      if (raw) current = JSON.parse(raw) || {};

      const incomingMaps = Array.isArray(external.mesaMaps) ? external.mesaMaps : [];
      const currentMaps = Array.isArray(current.mesaMaps) ? current.mesaMaps : [];
      const mergedMaps = incomingMaps.map((m, i) => ({
        ...(currentMaps[i] || {}),
        ...m,
        src: m.src || currentMaps.find(cm => cm.uid === m.uid || cm.mediaId === m.mediaId)?.src || ''
      }));

      const incomingTokens = Array.isArray(external.tokens) ? external.tokens : [];
      const currentTokens = Array.isArray(current.tokens) ? current.tokens : [];
      const mergedTokens = incomingTokens.map(t => ({
        ...(currentTokens.find(ct => ct.id === t.id) || {}),
        ...t,
        src: t.src || currentTokens.find(ct => ct.id === t.id)?.src || ''
      }));

      merged = {
        ...current,
        activeMapId: external.activeMapId ?? current.activeMapId ?? '',
        mesaMaps: mergedMaps.length ? mergedMaps : currentMaps,
        tokens: mergedTokens,
        drawings: Array.isArray(external.drawings) ? external.drawings : (current.drawings || []),
        secretRooms: Array.isArray(external.secretRooms) ? external.secretRooms : (current.secretRooms || []),
        coverShapes: Array.isArray(external.coverShapes) ? external.coverShapes : (current.coverShapes || [])
      };

      const sig = JSON.stringify(merged);
      if (sig === this.lastMesaStateSig) return;
      this.lastMesaStateSig = sig;
      localStorage.setItem(GM_SYNC_KEY, sig);
    } catch (_) {}

    this.scheduleMesaUiUpdate(merged || external);
  }
};

async function bootstrapApp() {
  await AssimilacaoModule.init();
  AssimilacaoModule.state.playerId = getStablePlayerId();
  AssimilacaoModule.saveState();

  const savedRoom = localStorage.getItem(ROOM_ID_KEY) || 'mesa-01';
  const bridge = createFirebaseRoomBridge({
    supabaseUrl: SUPABASE_URL,
    supabaseKey: SUPABASE_KEY,
    roomId: savedRoom,
    clientId: AssimilacaoModule.state.playerId
  });
  roomSession.setBridge(bridge);

  const viewport = document.getElementById('systemViewport');
  AssimilacaoModule.render(viewport, roomSession);
  roomSession.connect(savedRoom);

  roomSession.onRoll(renderFeedEntry);

  roomSession.onItem((itemPayload) => {
    if (!itemPayload) return;

    const targetPlayerId = String(itemPayload.targetPlayerId || '').trim();
    const targetPlayerName = String(itemPayload.targetPlayerName || '').trim().toLowerCase();
    const myId = String(AssimilacaoModule.state?.playerId || '').trim();
    const myName = String(AssimilacaoModule.state?.name || '').trim().toLowerCase();

    const matchesId = Boolean(targetPlayerId && myId && targetPlayerId === myId);
    const matchesName = Boolean(targetPlayerName && myName && targetPlayerName === myName);
    const playerHasNoNameYet = !myName || myName === 'infectado(a)' || myName === 'infectado(a) 1';
    const isBroadcast = !targetPlayerId && !targetPlayerName;

    if (matchesId || matchesName || isBroadcast || playerHasNoNameYet) {
      AssimilacaoModule.receiveItemFromMaster(itemPayload);
    }
  });

  const origSaveState = AssimilacaoModule.saveState.bind(AssimilacaoModule);
  AssimilacaoModule.saveState = () => {
    origSaveState();
    roomSession.scheduleSheetSync();
  };

  window.addEventListener('storage', (e) => {
    if (e.key === GM_SYNC_KEY && e.newValue && !roomSession.kickedFromRoom) {
      if (e.newValue === roomSession.lastMesaStateSig) return;
      roomSession.lastMesaStateSig = e.newValue;
      try {
        roomSession.scheduleMesaUiUpdate(JSON.parse(e.newValue || '{}'));
      } catch (_) {
        roomSession.scheduleMesaUiUpdate({});
      }
    } else if (e.key === PLAYER_STORAGE_KEY && e.newValue) {
      roomSession.scheduleSheetSync();
    } else if (e.key === PLAYER_ITEM_BRIDGE_KEY && e.newValue) {
      try { roomSession.emitIncomingItem(JSON.parse(e.newValue)); } catch (_) {}
    } else if (e.key === PLAYER_ROLL_BRIDGE_KEY && e.newValue && !roomSession.kickedFromRoom) {
      try {
        const parsed = JSON.parse(e.newValue);
        if (!parsed.roomId || parsed.roomId === roomSession.roomId) {
          roomSession.rollListeners.forEach(fn => fn(parsed));
        }
      } catch (_) {}
    }
  });

  document.getElementById('btnJoinRoom')?.addEventListener('click', () => {
    const input = document.getElementById('roomCode');
    roomSession.connect(input?.value.trim() || 'mesa-01');
  });

  document.getElementById('btnClearFeed')?.addEventListener('click', () => {
    const feed = document.getElementById('rollFeed');
    if (feed) feed.innerHTML = '';
  });
}

document.addEventListener('DOMContentLoaded', bootstrapApp);