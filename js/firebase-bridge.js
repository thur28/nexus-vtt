const DEFAULT_DB_URL = 'https://rpg-test-9fb27-default-rtdb.firebaseio.com/';

function normalizeDbUrl(url) {
  return String(url || DEFAULT_DB_URL).trim().replace(/\/+$/, '');
}

function encodeSegment(seg) {
  return encodeURIComponent(String(seg || 'default').trim());
}

export function createFirebaseRoomBridge({
  dbUrl = DEFAULT_DB_URL,
  roomId = 'mesa-01',
  clientId = '',
  pollIntervalMs = 2200
} = {}) {
  const baseUrl = normalizeDbUrl(dbUrl);
  let currentRoomId = String(roomId || 'mesa-01').trim() || 'mesa-01';
  const handlers = new Map();
  const seenEventIds = new Set();
  let eventSource = null;
  let pollTimer = null;
  let startedAt = Date.now();
  let stopped = false;
  let lastPublishedMesaSig = '';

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

  const roomPath = (subPath = '') => {
    const cleanSub = subPath ? `/${subPath.replace(/^\/+/, '')}` : '';
    return `${baseUrl}/rooms/${encodeSegment(currentRoomId)}${cleanSub}.json`;
  };

  const rememberId = (id) => {
    if (!id) return;
    seenEventIds.add(id);
    if (seenEventIds.size > 500) {
      const first = seenEventIds.values().next().value;
      seenEventIds.delete(first);
    }
  };

  const handleIncomingRecord = (record, pushKey = '') => {
    if (!record || typeof record !== 'object') return;
    const eventKey = record.id || pushKey;
    if (clientId && record.senderId && record.senderId === clientId) return;
    if (eventKey && seenEventIds.has(eventKey)) return;

    // Ignora eventos anteriores à abertura da sala (com folga de 5s)
    if (record.ts && record.ts < startedAt - 5000) return;

    rememberId(eventKey);

    if (record.type) {
      dispatch(record.type, record.payload);
    }
  };

  const processEventsMap = (data) => {
    if (!data || typeof data !== 'object') return;
    const entries = Object.entries(data)
      .filter(([, item]) => item && typeof item === 'object')
      .sort(([, a], [, b]) => (a.ts || 0) - (b.ts || 0));

    entries.forEach(([key, item]) => handleIncomingRecord(item, key));
  };

  const fetchOnce = async () => {
    if (stopped) return;
    try {
      const url = `${roomPath('events')}?orderBy=%22$key%22&limitToLast=25`;
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      processEventsMap(json);
    } catch (_) {}
  };

  const startStream = () => {
    stopStream();
    if (stopped) return;

    try {
      const streamUrl = `${roomPath('events')}?orderBy=%22$key%22&limitToLast=25`;
      if (typeof EventSource !== 'undefined') {
        eventSource = new EventSource(streamUrl);
        eventSource.addEventListener('put', (e) => {
          try {
            const parsed = JSON.parse(e.data || '{}');
            if (!parsed.data) return;
            if (parsed.path === '/') {
              processEventsMap(parsed.data);
            } else if (typeof parsed.data === 'object') {
              const seg = (parsed.path || '').replace(/^\/+/, '');
              handleIncomingRecord(parsed.data, seg);
            }
          } catch (_) {}
        });
        eventSource.addEventListener('patch', (e) => {
          try {
            const parsed = JSON.parse(e.data || '{}');
            if (parsed.data && typeof parsed.data === 'object') {
              Object.entries(parsed.data).forEach(([k, v]) => handleIncomingRecord(v, k));
            }
          } catch (_) {}
        });
      }
    } catch (_) {}

    fetchOnce();
    pollTimer = setInterval(fetchOnce, pollIntervalMs);
  };

  const stopStream = () => {
    if (eventSource) {
      try { eventSource.close(); } catch (_) {}
      eventSource = null;
    }
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  };

  const publish = async (eventName, payload) => {
    if (stopped) return;

    // Evita publicar o mesmo estado da mesa repetidamente sem mudança
    if (eventName === 'mesa:update' || eventName === 'mesa:sync') {
      const sig = JSON.stringify(payload || {});
      if (eventName === 'mesa:update' && sig === lastPublishedMesaSig) {
        return;
      }
      lastPublishedMesaSig = sig;
    }

    const id = `evt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const ts = Date.now();
    rememberId(id);

    const envelope = {
      id,
      type: eventName,
      roomId: currentRoomId,
      senderId: clientId || '',
      ts,
      payload
    };

    try {
      await fetch(roomPath('events'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(envelope)
      });
    } catch (err) {
      console.error('Falha ao publicar evento no Firebase:', err);
    }
  };

  const on = (eventName, callback) => {
    getHandlers(eventName).add(callback);
  };

  const setRoom = (nextRoomId) => {
    const clean = String(nextRoomId || 'mesa-01').trim() || 'mesa-01';
    if (clean === currentRoomId) return;
    currentRoomId = clean;
    seenEventIds.clear();
    lastPublishedMesaSig = '';
    startedAt = Date.now();
    startStream();
  };

  const destroy = () => {
    stopped = true;
    stopStream();
  };

  startStream();

  return {
    get roomId() {
      return currentRoomId;
    },
    publish,
    on,
    setRoom,
    destroy
  };
}