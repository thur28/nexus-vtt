// Ponte de tempo real via Firebase Realtime Database (REST + SSE / polling leve)
// sem exigir bundler ou dependências extras no navegador.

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
  pollIntervalMs = 900
} = {}) {
  const baseUrl = normalizeDbUrl(dbUrl);
  let currentRoomId = String(roomId || 'mesa-01').trim() || 'mesa-01';
  const handlers = new Map();
  const seenEventIds = new Set();
  let eventSource = null;
  let pollTimer = null;
  let startedAt = Date.now();
  let stopped = false;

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

  const handleIncomingRecord = (record) => {
    if (!record || typeof record !== 'object') return;
    if (clientId && record.senderId && record.senderId === clientId) return;
    if (record.id && seenEventIds.has(record.id)) return;
    if (record.ts && record.ts < startedAt - 2000) return;

    if (record.id) {
      seenEventIds.add(record.id);
      if (seenEventIds.size > 400) {
        const first = seenEventIds.values().next().value;
        seenEventIds.delete(first);
      }
    }

    if (record.type) {
      dispatch(record.type, record.payload);
    }
  };

  const processEventsMap = (data) => {
    if (!data || typeof data !== 'object') return;
    const list = Object.values(data)
      .filter(item => item && typeof item === 'object')
      .sort((a, b) => (a.ts || 0) - (b.ts || 0));

    list.forEach(handleIncomingRecord);
  };

  const fetchOnce = async () => {
    if (stopped) return;
    try {
      const res = await fetch(roomPath('events'), { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      processEventsMap(json);
    } catch (_) {}
  };

  const startStream = () => {
    stopStream();
    if (stopped) return;

    try {
      const streamUrl = `${roomPath('events')}?orderBy="$key"&limitToLast=40`;
      if (typeof EventSource !== 'undefined') {
        eventSource = new EventSource(streamUrl);
        eventSource.addEventListener('put', (e) => {
          try {
            const parsed = JSON.parse(e.data || '{}');
            if (!parsed.data) return;
            if (parsed.path === '/') {
              processEventsMap(parsed.data);
            } else if (typeof parsed.data === 'object') {
              handleIncomingRecord(parsed.data);
            }
          } catch (_) {}
        });
        eventSource.addEventListener('patch', (e) => {
          try {
            const parsed = JSON.parse(e.data || '{}');
            if (parsed.data && typeof parsed.data === 'object') {
              Object.values(parsed.data).forEach(handleIncomingRecord);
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
    const id = `evt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const ts = Date.now();
    seenEventIds.add(id);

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