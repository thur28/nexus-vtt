import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const DEFAULT_SUPABASE_URL = 'https://yoxgtbbnudmotwxowijd.supabase.co';
const DEFAULT_SUPABASE_KEY = 'sb_publishable_v_GgIhCrQKM_xkwFkKbX9w_M3mqQwjn';
const MAX_MESA_BYTES = 240000;
const MESA_DEBOUNCE_MS = 60;

const sanitizeRoomKey = (roomId = 'mesa-01') =>
  String(roomId || 'mesa-01').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-') || 'mesa-01';

const num = (v, fb = 0) => (Number.isFinite(Number(v)) ? Number(v) : fb);

function compactMesaPayload(payload = {}) {
  const mesaMaps = (Array.isArray(payload.mesaMaps) ? payload.mesaMaps : []).map(m => ({
    uid: m.uid,
    mediaId: m.mediaId || '',
    title: m.title || 'Mapa',
    src: typeof m.src === 'string' && m.src.length <= 180000 ? m.src : '',
    x: num(m.x),
    y: num(m.y),
    scale: num(m.scale, 100),
    pinned: Boolean(m.pinned)
  }));

  const tokens = (Array.isArray(payload.tokens) ? payload.tokens : []).map(t => ({
    id: t.id,
    ownerId: t.ownerId || '',
    ownerName: t.ownerName || '',
    title: t.title || 'Token',
    src: typeof t.src === 'string' && t.src.length <= 120000 ? t.src : '',
    kind: t.kind || 'ally',
    color: t.color || '#4cd964',
    scale: num(t.scale, 100),
    x: num(t.x),
    y: num(t.y)
  }));

  const drawings = (Array.isArray(payload.drawings) ? payload.drawings : [])
    .slice(-80)
    .map(d => ({
      id: d.id,
      ownerId: d.ownerId || '',
      mapId: d.mapId || '',
      color: d.color || '#facc15',
      width: num(d.width, 4),
      points: Array.isArray(d.points)
        ? d.points.slice(-120).map(p => ({ x: Math.round(num(p.x)), y: Math.round(num(p.y)) }))
        : []
    }));

  const secretRooms = (Array.isArray(payload.secretRooms) ? payload.secretRooms : []).map(r => ({
    id: r.id,
    mapId: r.mapId || '',
    x: num(r.x),
    y: num(r.y),
    w: num(r.w, 150),
    h: num(r.h, 105),
    hidden: r.hidden !== false,
    pinned: Boolean(r.pinned)
  }));

  const coverShapes = (Array.isArray(payload.coverShapes) ? payload.coverShapes : []).map(s => ({
    id: s.id,
    mapId: s.mapId || '',
    kind: s.kind || 'rect',
    x: num(s.x),
    y: num(s.y),
    w: num(s.w, 120),
    h: num(s.h, 95),
    color: s.color || '#14110e',
    pinned: Boolean(s.pinned)
  }));

  return {
    roomId: payload.roomId || 'mesa-01',
    activeMapId: payload.activeMapId || '',
    mesaMaps,
    tokens,
    drawings,
    secretRooms,
    coverShapes,
    kickedPlayerIds: Array.isArray(payload.kickedPlayerIds) ? payload.kickedPlayerIds : [],
    kickedPlayerNames: Array.isArray(payload.kickedPlayerNames) ? payload.kickedPlayerNames : []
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
    ? createClient(supabaseUrl, supabaseKey, { realtime: { params: { eventsPerSecond: 12 } } })
    : null;

  let currentRoomId = String(roomId || 'mesa-01').trim() || 'mesa-01';
  let channel = null;
  let isSubscribed = false;
  let pendingQueue = [];
  let lastMesaSig = '';
  let lastRemoteMesaSig = '';
  let mesaTimer = null;
  let queuedMesaPayload = null;
  let activeLocalBc = null;

  const handlers = new Map();
  const seenIds = new Set();

  const getHandlers = (eventName) => {
    if (!handlers.has(eventName)) handlers.set(eventName, new Set());
    return handlers.get(eventName);
  };

  const dispatch = (eventName, payload) => {
    if (eventName === 'mesa:update' || eventName === 'mesa:sync') {
      const sig = JSON.stringify(payload || {});
      if (sig === lastRemoteMesaSig) return;
      lastRemoteMesaSig = sig;
    }
    getHandlers(eventName).forEach(fn => {
      try {
        fn(payload);
      } catch (err) {
        console.error(`Erro no listener "${eventName}":`, err);
      }
    });
  };

  const rememberId = (id) => {
    if (!id || seenIds.has(id)) return false;
    seenIds.add(id);
    if (seenIds.size > 500) seenIds.delete(seenIds.values().next().value);
    return true;
  };

  const handleEnvelope = (envelope) => {
    if (!envelope || typeof envelope !== 'object') return;
    if (envelope.roomId && envelope.roomId !== currentRoomId) return;
    if (clientId && envelope.senderId && envelope.senderId === clientId) return;
    if (envelope.id && !rememberId(envelope.id)) return;
    if (envelope.type) dispatch(envelope.type, envelope.payload);
  };

  const bindLocalChannel = (targetRoom) => {
    if (activeLocalBc) {
      try { activeLocalBc.close(); } catch (_) {}
      activeLocalBc = null;
    }
    if (typeof BroadcastChannel !== 'undefined') {
      activeLocalBc = new BroadcastChannel(`nexus-local-${sanitizeRoomKey(targetRoom)}`);
      activeLocalBc.onmessage = (ev) => handleEnvelope(ev.data);
    }
  };

  const sendEnvelope = async (envelope) => {
    try { activeLocalBc?.postMessage(envelope); } catch (_) {}
    if (!client) return;
    if (!channel) subscribeRoom(currentRoomId);
    if (!isSubscribed) {
      pendingQueue.push(envelope);
      return;
    }
    try {
      await channel.send({ type: 'broadcast', event: 'ev', payload: envelope });
    } catch (_) {
      pendingQueue.push(envelope);
    }
  };

  const flushQueue = async () => {
    if (!channel || !isSubscribed || !pendingQueue.length) return;
    const batch = pendingQueue.splice(0, pendingQueue.length);
    for (const env of batch) {
      try {
        await channel.send({ type: 'broadcast', event: 'ev', payload: env });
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

    channel = client.channel(`vtt:${sanitizeRoomKey(targetRoom)}`, {
      config: { broadcast: { self: false } }
    });

    channel.on('broadcast', { event: 'ev' }, ({ payload }) => handleEnvelope(payload));
    channel.subscribe((status) => {
      isSubscribed = status === 'SUBSCRIBED';
      if (isSubscribed) flushQueue();
    });
  };

  const emitMesaNow = async (eventName, compacted, sig) => {
    lastMesaSig = sig;
    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    rememberId(id);
    await sendEnvelope({
      id,
      type: eventName,
      roomId: currentRoomId,
      senderId: clientId || '',
      ts: Date.now(),
      payload: compacted
    });
  };

  const publish = async (eventName, payload) => {
    if (eventName === 'mesa:update' || eventName === 'mesa:sync') {
      const compacted = compactMesaPayload(payload || {});
      const sig = JSON.stringify(compacted);
      if (sig.length > MAX_MESA_BYTES) return;
      if (eventName === 'mesa:update' && sig === lastMesaSig) return;

      if (eventName === 'mesa:update') {
        queuedMesaPayload = { eventName, compacted, sig };
        clearTimeout(mesaTimer);
        mesaTimer = setTimeout(() => {
          const next = queuedMesaPayload;
          queuedMesaPayload = null;
          mesaTimer = null;
          if (next) emitMesaNow(next.eventName, next.compacted, next.sig);
        }, MESA_DEBOUNCE_MS);
        return;
      }

      clearTimeout(mesaTimer);
      queuedMesaPayload = null;
      await emitMesaNow(eventName, compacted, sig);
      return;
    }

    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    rememberId(id);
    await sendEnvelope({
      id,
      type: eventName,
      roomId: currentRoomId,
      senderId: clientId || '',
      ts: Date.now(),
      payload
    });
  };

  const on = (eventName, callback) => {
    getHandlers(eventName).add(callback);
  };

  const setRoom = (nextRoomId) => {
    const clean = String(nextRoomId || 'mesa-01').trim() || 'mesa-01';
    if (clean === currentRoomId && channel) return;
    clearTimeout(mesaTimer);
    queuedMesaPayload = null;
    currentRoomId = clean;
    seenIds.clear();
    pendingQueue = [];
    lastMesaSig = '';
    lastRemoteMesaSig = '';
    subscribeRoom(currentRoomId);
  };

  const destroy = () => {
    clearTimeout(mesaTimer);
    queuedMesaPayload = null;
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
    get roomId() { return currentRoomId; },
    get connected() { return isSubscribed; },
    publish,
    on,
    setRoom,
    destroy
  };
}