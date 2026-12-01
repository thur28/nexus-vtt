import { AssimilacaoModule } from './assimilacao/sheet.js';
import { formatSymbolsHTML, getSymbolIcon } from './assimilacao/rules.js';
import { createFirebaseRoomBridge } from './firebase-bridge.js';

const GM_SYNC_KEY = 'nexus_assimilacao_gm_base_v1';
const PLAYER_STORAGE_KEY = 'nexus_assimilacao_v1';
const PLAYER_ROLL_BRIDGE_KEY = 'nexus_assimilacao_player_roll_v1';
const PLAYER_ITEM_BRIDGE_KEY = 'nexus_assimilacao_player_item_v1';
const ROOM_ID_KEY = 'nexus_assimilacao_room_id';

const FIREBASE_DB_URL = 'https://rpg-test-9fb27-default-rtdb.firebaseio.com/';

const roomSession = {
  roomId: 'mesa-01',
  rollListeners: [],
  itemListeners: [],
  bridge: null,
  syncTimer: null,

  setBridge(bridge) {
    this.bridge = bridge;
    if (!this.bridge?.on) return;

    this.bridge.on('gm:item', (payload) => {
      this.emitIncomingItem(payload);
    });

    this.bridge.on('mesa:update', (external) => {
      this.applyRemoteMesaState(external);
    });

    this.bridge.on('mesa:sync', (external) => {
      this.applyRemoteMesaState(external);
    });
  },

  connect(roomId) {
    this.roomId = String(roomId || 'mesa-01').trim() || 'mesa-01';
    const statusEl = document.getElementById('roomStatusText');
    if (statusEl) statusEl.textContent = `Sala "${this.roomId}" ativa (Firebase Online)`;

    try {
      localStorage.setItem(ROOM_ID_KEY, this.roomId);
    } catch (_) {}

    if (this.bridge?.setRoom) {
      this.bridge.setRoom(this.roomId);
    }

    this.pushSheetSnapshot(true);
    this.bridge?.publish?.('room:hello', {
      roomId: this.roomId,
      playerId: AssimilacaoModule.state?.playerId || '',
      playerName: AssimilacaoModule.state?.name || ''
    });
  },

  onRoll(callback) {
    this.rollListeners.push(callback);
  },

  onItem(callback) {
    this.itemListeners.push(callback);
  },

  async sendRoll(payload) {
    const timestamp = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const entry = {
      ...payload,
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
    if (!itemPayload) return;
    if (itemPayload.roomId && itemPayload.roomId !== this.roomId) return;
    this.itemListeners.forEach(listener => listener(itemPayload));
  },

  pushSheetSnapshot(force = false) {
    const char = AssimilacaoModule.state;
    if (!char) return;
    if (!force && !this.bridge) return;

    this.bridge?.publish?.('player:sheet', {
      roomId: this.roomId,
      playerId: char.playerId,
      name: char.name,
      instincts: char.instincts,
      damageTaken: char.damageTaken,
      determinationLevel: char.determinationLevel,
      determinationPoints: char.determinationPoints,
      assimilationPoints: char.assimilationPoints,
      tokenColor: char.tokenColor,
      savedTokens: char.savedTokens
    });
  },

  scheduleSheetSync() {
    clearTimeout(this.syncTimer);
    this.syncTimer = setTimeout(() => {
      this.pushSheetSnapshot(false);
    }, 180);
  },

  pushMesaContribution() {
    if (!this.bridge?.publish) return;
    try {
      const rawGm = localStorage.getItem(GM_SYNC_KEY);
      if (!rawGm) return;
      const gm = JSON.parse(rawGm);
      this.bridge.publish('mesa:update', {
        roomId: this.roomId,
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
    if (!external || typeof external !== 'object') return;
    if (external.roomId && external.roomId !== this.roomId) return;

    try {
      let current = {};
      const raw = localStorage.getItem(GM_SYNC_KEY);
      if (raw) current = JSON.parse(raw) || {};

      const merged = {
        ...current,
        activeMapId: external.activeMapId ?? current.activeMapId ?? '',
        mesaMaps: Array.isArray(external.mesaMaps) ? external.mesaMaps : (current.mesaMaps || []),
        tokens: Array.isArray(external.tokens) ? external.tokens : (current.tokens || []),
        drawings: Array.isArray(external.drawings) ? external.drawings : (current.drawings || []),
        secretRooms: Array.isArray(external.secretRooms) ? external.secretRooms : (current.secretRooms || []),
        coverShapes: Array.isArray(external.coverShapes) ? external.coverShapes : (current.coverShapes || [])
      };

      localStorage.setItem(GM_SYNC_KEY, JSON.stringify(merged));
    } catch (_) {}

    if (AssimilacaoModule.activePage === 'mesa') {
      AssimilacaoModule.renderActiveSheetPage();
    }
  }
};

function renderFeedEntry(message) {
  const feed = document.getElementById('rollFeed');
  if (!feed) return;

  const item = document.createElement('li');
  item.className = 'feed-item';

  const diceMarkup = (message.dice || [])
    .map(die => `<span class="mini-die ${die.kept ? 'kept' : ''}">d${die.sides}: ${formatSymbolsHTML(die.symbols, true)}</span>`)
    .join('');

  const totals = message.totals || { A: 0, B: 0, C: 0 };

  item.innerHTML = `
    <div class="feed-item-head">
      <strong>${message.player}</strong>
      <span class="muted">${message.timestamp || ''}</span>
    </div>
    <div class="muted">${message.testLabel}</div>
    ${diceMarkup ? `<div class="feed-dice-row">${diceMarkup}</div>` : ''}
    <div class="feed-totals" style="display:flex; gap:10px; margin-top:4px;">
      <span class="sym-badge sym-A">${totals.A} ${getSymbolIcon('A', true)}</span>
      <span class="sym-badge sym-B">${totals.B} ${getSymbolIcon('B', true)}</span>
      <span class="sym-badge sym-C">${totals.C} ${getSymbolIcon('C', true)}</span>
    </div>
  `;

  feed.prepend(item);
}

async function bootstrapApp() {
  await AssimilacaoModule.init();

  const savedRoom = localStorage.getItem(ROOM_ID_KEY) || 'mesa-01';
  const bridge = createFirebaseRoomBridge({
    dbUrl: FIREBASE_DB_URL,
    roomId: savedRoom,
    clientId: AssimilacaoModule.state?.playerId || ''
  });
  roomSession.setBridge(bridge);

  const viewport = document.getElementById('systemViewport');
  AssimilacaoModule.render(viewport, roomSession);
  roomSession.connect(savedRoom);

  roomSession.onRoll(renderFeedEntry);

  roomSession.onItem((itemPayload) => {
    const targetPlayerId = itemPayload.targetPlayerId;
    const targetPlayerName = String(itemPayload.targetPlayerName || '').trim().toLowerCase();
    const myId = AssimilacaoModule.state.playerId;
    const myName = String(AssimilacaoModule.state.name || '').trim().toLowerCase();

    const matchesId = targetPlayerId && targetPlayerId === myId;
    const matchesName = targetPlayerName && myName && targetPlayerName === myName;
    const isBroadcast = !targetPlayerId && !targetPlayerName;

    if (matchesId || matchesName || isBroadcast) {
      AssimilacaoModule.receiveItemFromMaster(itemPayload);
    }
  });

  // Espelha alterações locais do jogador (ficha e mesa) para a sala online
  const origSaveState = AssimilacaoModule.saveState.bind(AssimilacaoModule);
  AssimilacaoModule.saveState = () => {
    origSaveState();
    roomSession.scheduleSheetSync();
  };

  window.addEventListener('storage', (e) => {
    if (e.key === GM_SYNC_KEY) {
      if (AssimilacaoModule.activePage === 'mesa') {
        AssimilacaoModule.renderActiveSheetPage();
      }
      roomSession.pushMesaContribution();
    } else if (e.key === PLAYER_STORAGE_KEY && e.newValue) {
      roomSession.scheduleSheetSync();
    } else if (e.key === PLAYER_ITEM_BRIDGE_KEY && e.newValue) {
      try {
        const parsed = JSON.parse(e.newValue);
        roomSession.emitIncomingItem(parsed);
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