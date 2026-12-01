import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const DEFAULT_SUPABASE_URL = 'https://yoxgtbbnudmotwxowijd.supabase.co';
const DEFAULT_SUPABASE_KEY = 'sb_publishable_v_GgIhCrQKM_xkwFkKbX9w_M3mqQwjn';
const MAX_MESA_BYTES = 60000;

function sanitizeRoomKey(roomId = 'mesa-01') {
  const clean = String(roomId || 'mesa-01')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-');
  return clean || 'mesa-01';
}

function compactMesaPayload(payload = {}) {
  const cleanMaps = (Array.isArray(payload.mesaMaps) ? payload.mesaMaps : []).map(m => ({
    uid: m.uid,
    mediaId: m.mediaId || '',
    title: m.title || 'Mapa',
    src: typeof m.src === 'string' && m.src.length <= 24000 ? m.src : '',
    x: Number(m.x) || 0,
    y: Number(m.y) || 0,
    scale: Number(m.scale) || 100,
    pinned: Boolean(m.pinned)
  }));

  const cleanTokens = (Array.isArray(payload.tokens) ? payload.tokens : []).map(t => ({
    id: t.id,
    ownerId: t.ownerId || '',
    ownerName: t.ownerName || '',
    title: t.title || 'Token',
    src: typeof t.src === 'string' && t.src.length <= 16000 ? t.src : '',
    kind: t.kind || 'ally',
    color: t.color || '#4cd964',
    scale: Number(t.scale) || 100,
    x: Number(t.x) || 0,
    y: Number(t.y) || 0
  }));

  const cleanDrawings = (Array.isArray(payload.drawings) ? payload.drawings : [])
    .slice(-80)
    .map(d => ({
      id: d.id,
      ownerId: d.ownerId || '',
      mapId: d.mapId || '',
      color: d.color || '#facc15',
      width: Number(d.width) || 4,
      points: Array.isArray(d.points)
        ? d.points.slice(-120).map(p => ({ x: Math.round(Number(p.x) || 0), y: Math.round(Number(p.y) || 0) }))
        : []
    }));

  const cleanSecretRooms = (Array.isArray(payload.secretRooms) ? payload.secretRooms : []).map(r => ({
    id: r.id,
    mapId: r.mapId || '',
    x: Number(r.x) || 0,
    y: Number(r.y) || 0,
    w: Number(r.w) || 150,
    h: Number(r.h) || 105,
    hidden: r.hidden !== false,
    pinned: Boolean(r.pinned)
  }));

  const cleanCoverShapes = (Array.isArray(payload.coverShapes) ? payload.coverShapes : []).map(s => ({
    id: s.id,
    mapId: s.mapId || '',
    kind: s.kind || 'rect',
    x: Number(s.x) || 0,
    y: Number(s.y) || 0,
    w: Number(s.w) || 120,
    h: Number(s.h) || 95,
    color: s.color || '#14110e',
    pinned: Boolean(s.pinned)
  }));

  return {
    roomId: payload.roomId || 'mesa-01',
    activeMapId: payload.activeMapId || '',
    mesaMaps: cleanMaps,
    tokens: cleanTokens,
    drawings: cleanDrawings,
    secretRooms: cleanSecretRooms,
    coverShapes: cleanCoverShapes
  };
}

export function createFirebaseRoomBridge({
  supabaseUrl = DEFAULT_SUPABASE_URL,
  supabaseKey = DEFAULT_SUPABASE_KEY,
  roomId = 'mesa-01',
  clientId = ''
} = {}) {
  const hasConfig =
    supabaseUrl &&
    supabaseKey &&
    !supabaseUrl.includes('SEU-PROJETO') &&
    !supabaseKey.includes('SUA-CHAVE-PUBLICA');

  const client = hasConfig
    ? createClient(supabaseUrl, supabaseKey, {
        realtime: { params: { eventsPerSecond: 12 } }
      })
    : null;

  let currentRoomId = String(roomId || 'mesa-01').trim() || 'mesa-01';
  let channel = null;
  let isSubscribed = false;
  let pendingQueue = [];
  let lastMesaSig = '';
  const handlers = new Map();
  const seenIds = new Set();

  const localBc = typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel(`nexus-local-${sanitizeRoomKey(currentRoomId)}`)
    : null;

  let activeLocalBc = localBc;

  const bindLocalChannel = (targetRoom) => {
    if (activeLocalBc) {
      try { activeLocalBc.close(); } catch (_) {}
      activeLocalBc = null;
    }
    if (typeof BroadcastChannel !== 'undefined') {
      activeLocalBc = new BroadcastChannel(`nexus-local-${sanitizeRoomKey(targetRoom)}`);
      activeLocalBc.onmessage = (ev) => {
        handleEnvelope(ev.data);
      };
    }
  };

  const getHandlers = (eventName) => {
    if (!handlers.has(eventName)) handlers.set(eventName, new Set());
    return handlers.get(eventName);
  };

  const dispatch = (eventName, payload) => {
    getHandlers(eventName).forEach(fn => {
      try {
        fn(payload);
      } catch (err) {
        console.error(`Erro no listener "${eventName}":`, err);
      }
    });
  };

  const rememberId = (id) => {
    if (!id) return false;
    if (seenIds.has(id)) return false;
    seenIds.add(id);
    if (seenIds.size > 400) {
      const first = seenIds.values().next().value;
      seenIds.delete(first);
    }
    return true;
  };

  const handleEnvelope = (envelope) => {
    if (!envelope || typeof envelope !== 'object') return;
    if (envelope.roomId && envelope.roomId !== currentRoomId) return;
    if (clientId && envelope.senderId && envelope.senderId === clientId) return;
    if (envelope.id && !rememberId(envelope.id)) return;
    if (envelope.type) {
      dispatch(envelope.type, envelope.payload);
    }
  };

  const flushQueue = async () => {
    if (!channel || !isSubscribed || !pendingQueue.length) return;
    const batch = [...pendingQueue];
    pendingQueue = [];
    for (const env of batch) {
      try {
        await channel.send({
          type: 'broadcast',
          event: 'ev',
          payload: env
        });
      } catch (_) {}
    }
  };

  const subscribeRoom = (targetRoom) => {
    bindLocalChannel(targetRoom);

    if (!client) return;

    if (channel) {
      client.removeChannel(channel);
      channel = null;
      isSubscribed = false;
    }

    const topic = `vtt:${sanitizeRoomKey(targetRoom)}`;
    channel = client.channel(topic, {
      config: { broadcast: { self: false } }
    });

    channel.on('broadcast', { event: 'ev' }, ({ payload }) => {
      handleEnvelope(payload);
    });

    channel.subscribe((status) => {
      isSubscribed = status === 'SUBSCRIBED';
      if (isSubscribed) {
        flushQueue();
      }
    });
  };

  const publish = async (eventName, payload) => {
    let finalPayload = payload;

    if (eventName === 'mesa:update' || eventName === 'mesa:sync') {
      finalPayload = compactMesaPayload(payload || {});
      const sig = JSON.stringify(finalPayload);
      if (sig.length > MAX_MESA_BYTES) return;
      if (eventName === 'mesa:update' && sig === lastMesaSig) return;
      lastMesaSig = sig;
    }

    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    rememberId(id);

    const envelope = {
      id,
      type: eventName,
      roomId: currentRoomId,
      senderId: clientId || '',
      ts: Date.now(),
      payload: finalPayload
    };

    // Entrega instantânea entre abas/contextos no mesmo localhost
    try {
      activeLocalBc?.postMessage(envelope);
    } catch (_) {}

    if (!client) return;
    if (!channel) subscribeRoom(currentRoomId);

    if (!isSubscribed) {
      pendingQueue.push(envelope);
      return;
    }

    try {
      await channel.send({
        type: 'broadcast',
        event: 'ev',
        payload: envelope
      });
    } catch (_) {
      pendingQueue.push(envelope);
    }
  };

  const on = (eventName, callback) => {
    getHandlers(eventName).add(callback);
  };

  const setRoom = (nextRoomId) => {
    const clean = String(nextRoomId || 'mesa-01').trim() || 'mesa-01';
    if (clean === currentRoomId && channel) return;
    currentRoomId = clean;
    seenIds.clear();
    pendingQueue = [];
    lastMesaSig = '';
    subscribeRoom(currentRoomId);
  };

  const destroy = () => {
    if (channel && client) {
      client.removeChannel(channel);
      channel = null;
    }
    if (activeLocalBc) {
      try { activeLocalBc.close(); } catch (_) {}
      activeLocalBc = null;
    }
    isSubscribed = false;
  };

  subscribeRoom(currentRoomId);

  return {
    get roomId() {
      return currentRoomId;
    },
    get connected() {
      return isSubscribed;
    },
    publish,
    on,
    setRoom,
    destroy
  };
}