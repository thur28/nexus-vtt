import { renderRefugesTab } from './master-refuges.js';
import { renderRulesTab } from './master-rules.js';
import { renderNotesTab } from './master-notes.js';
import { renderPlayersTab } from './master-players.js';
import { renderThreatsTab } from './master-threats.js';
import { SYSTEM_DATA, countSymbol } from '../rules.js';

const TAB_TITLES = {
  mesa: 'Mesa',
  jogadores: 'Jogadores',
  refugios: 'Refúgios & NPCs',
  ameacas: 'Ameaças',
  midia: 'Mídia',
  anotacoes: 'Anotações',
  regras: 'Regras',
  historico: 'Histórico'
};

const TOKEN_COLOR_PRESETS = [
  { label: 'Verde (Aliado)', value: '#4cd964' },
  { label: 'Ciano (Aliado)', value: '#38bdf8' },
  { label: 'Azul (Aliado)', value: '#60a5fa' },
  { label: 'Ouro (Aliado)', value: '#facc15' },
  { label: 'Vermelho (Ameaça)', value: '#ff4d41' },
  { label: 'Laranja (Ameaça)', value: '#fb923c' },
  { label: 'Rosa Neon (Ameaça)', value: '#f43f5e' },
  { label: 'Roxo (Ameaça)', value: '#c084fc' },
  { label: 'Branco (Destaque)', value: '#f8fafc' }
];

const DRAW_COLOR_PRESETS = [
  { label: 'Amarelo', value: '#facc15' },
  { label: 'Ciano', value: '#22d3ee' },
  { label: 'Branco', value: '#ffffff' },
  { label: 'Verde', value: '#4ade80' },
  { label: 'Rosa', value: '#f472b6' },
  { label: 'Laranja', value: '#fb923c' },
  { label: 'Roxo', value: '#c084fc' },
  { label: 'Vermelho', value: '#ff4d41' }
];

const MINI_SVG_ICONS = {
  A: `<svg viewBox="0 0 64 64" width="13" height="13" fill="currentColor" aria-label="Sucesso / Joaninha"><path d="M25 14l-5-7m19 7l5-7" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><path d="M17 24L7 19m10 14H4m14 10L8 51m39-27l10-5m-10 14h13m-14 10l10 8" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><path d="M23 19c0-5 18-5 18 0v3H23v-3z"/><path d="M16 36c0-11 7-15 16-15s16 4 16 15c0 12-7 19-16 19s-16-7-16-19zm14.5-10v24h3V26h-3zm-7.5 2a3 2.2 0 1 0 0 4.4 3 2.2 0 1 0 0-4.4zm18 0a3 2.2 0 1 0 0 4.4 3 2.2 0 1 0 0-4.4zm-17 12a3.5 3.5 0 1 0 0 7 3.5 3.5 0 1 0 0-7zm16 0a3.5 3.5 0 1 0 0 7 3.5 3.5 0 1 0 0-7z" fill-rule="evenodd"/></svg>`,
  B: `<svg viewBox="0 0 64 64" width="13" height="13" fill="currentColor" aria-label="Adaptação / Cervo"><path d="M24 27c-8-4-14-12-13-21 3 5 7 8 11 9-1-4 0-8 2-11 1 5 3 9 5 12m11 11c8-4 14-12 13-21-3 5-7 8-11 9 1-4 0-8-2-11-1 5-3 9-5 12" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M22 28l-9-3 3 7 6 1zm20 0l9-3-3 7-6 1z"/><path d="M22 27h20l3 14-8 16H27l-8-16 3-14zm4 11l3 2-3 2-2-2zm12 0l-3 2 3 2 2-2zm-8 14h4l-2 3-2-3z" fill-rule="evenodd"/></svg>`,
  C: `<svg viewBox="0 0 64 64" width="13" height="13" fill="currentColor" aria-label="Pressão / Coruja"><path d="M12 11l11 7h18l11-7-2 15 6 5-6 5 4 9-9-1-5 9-7-5-7 5-5-9-9 1 4-9-6-5 6-5-2-15zm11 18c-4 0-7 3-7 6s3 5 7 5 6-2 6-5-2-6-6-6zm18 0c-4 0-6 3-6 6s2 5 6 5 7-2 7-5-3-6-7-6zm-9 11l-3 5h6l-3-5z" fill-rule="evenodd"/></svg>`
};

const SYMBOL_COLORS = {
  A: '#2e7d32',
  B: '#2b5b84',
  C: '#b3392b'
};

let lastSecretRoll = null;
let isToolPopoverOpen = false;
let activeMapUid = '';
let activeDrawColor = '#facc15';

function renderMiniSymbol(sym) {
  const icon = MINI_SVG_ICONS[sym];
  if (!icon) return '';
  return `<span style="color:${SYMBOL_COLORS[sym] || '#231d16'}; display:inline-flex; align-items:center; line-height:1;">${icon}</span>`;
}

function rollSystemDie(sides) {
  const faces = SYSTEM_DATA.dieFaces[sides] || SYSTEM_DATA.dieFaces[6];
  const symbols = faces[Math.floor(Math.random() * faces.length)] || '';
  return { sides, symbols };
}

function rankSystemDie(die) {
  return (
    countSymbol(die.symbols, 'A') * 100 +
    countSymbol(die.symbols, 'B') * 10 -
    countSymbol(die.symbols, 'C') * 30
  );
}

function executeSecretRoll({ d6Count, d10Count, d12Count, keepCount }) {
  const dice = [
    ...Array.from({ length: d6Count }, () => rollSystemDie(6)),
    ...Array.from({ length: d10Count }, () => rollSystemDie(10)),
    ...Array.from({ length: d12Count }, () => rollSystemDie(12))
  ];
  if (!dice.length) return null;

  const safeKeep = Math.max(1, Math.min(dice.length, keepCount));
  const bestIndices = dice
    .map((_, idx) => idx)
    .sort((a, b) => rankSystemDie(dice[b]) - rankSystemDie(dice[a]));

  return {
    dice,
    keepCount: safeKeep,
    selected: new Set(bestIndices.slice(0, safeKeep)),
    at: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  };
}

function getSecretRollTotals(roll) {
  if (!roll) return { A: 0, B: 0, C: 0 };
  const keptFaces = [...roll.selected].map(idx => roll.dice[idx]?.symbols || '').join('');
  return {
    A: countSymbol(keptFaces, 'A'),
    B: countSymbol(keptFaces, 'B'),
    C: countSymbol(keptFaces, 'C')
  };
}

function renderSecretDieButton(die, index, isKept) {
  const borderColor = isKept ? '#c69c53' : '#d5c5a8';
  const bgColor = isKept ? '#fff5dc' : '#f3ece0';
  const opacity = isKept ? '1' : '0.65';

  const facesHtml = die.symbols
    ? die.symbols.split('').map(ch => renderMiniSymbol(ch)).join('')
    : '<span style="color:#8b7b63; font-size:0.72rem; line-height:1;">—</span>';

  return `
    <button
      type="button"
      class="btn-sec-die ${isKept ? 'kept' : ''}"
      data-didx="${index}"
      title="${isKept ? 'Mantido (clique p/ alternar)' : 'Descartado (clique p/ alternar)'}"
      style="display:inline-flex; flex-direction:column; align-items:center; justify-content:center; gap:2px; padding:4px 6px; border-radius:6px; border:1px solid ${borderColor}; background:${bgColor}; opacity:${opacity}; cursor:pointer; min-width:38px;"
    >
      <span style="display:inline-flex; align-items:center; justify-content:center; gap:1px; min-height:14px;">${facesHtml}</span>
      <span style="font-size:0.65rem; font-weight:700; color:#5c4b32; line-height:1;">d${die.sides}</span>
    </button>
  `;
}

function renderHistoryTab(core, container) {
  const items = Array.isArray(core.state.historyLogs) ? core.state.historyLogs : [];
  container.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
      <div>
        <h2 style="margin:0; font-family:'Cinzel', serif;">Histórico da Sessão</h2>
        <p class="gm-muted" style="margin:4px 0 0;">Registros do que foi adicionado, criado ou enviado (itens, mapas, tokens, regiões, notas).</p>
      </div>
      ${items.length ? `<button type="button" id="btnClearHistoryTab" class="gm-btn gm-btn-red">Limpar Histórico</button>` : ''}
    </div>
    <ul style="list-style:none; padding:0; margin:0; display:flex; flex-direction:column; gap:6px; font-size:0.82rem;">
      ${items.length ? items.map(entry => `
        <li style="background:#fffdf8; border:1px solid #d5c5a8; border-radius:5px; padding:7px 10px;">${entry}</li>
      `).join('') : '<p class="gm-muted">Nenhum registro de ações no histórico ainda.</p>'}
    </ul>
  `;

  container.querySelector('#btnClearHistoryTab')?.addEventListener('click', () => {
    core.state.historyLogs = [];
    core.save();
    renderMasterView(core);
  });
}

function applyCameraTransform(cameraEl, state) {
  if (!cameraEl) return;
  const zoom = (state.mapZoom || 100) / 100;
  const x = state.panX || 0;
  const y = state.panY || 0;
  cameraEl.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(${zoom})`;
}

function resizeSelectedTokens(core, deltaOrReset) {
  const selectedIds = new Set(core.state.selectedTokenIds || []);
  if (!selectedIds.size) return;

  core.state.tokens = (core.state.tokens || []).map(tok => {
    if (!selectedIds.has(tok.id)) return tok;
    const current = tok.scale || 100;
    const next = deltaOrReset === 'reset'
      ? 100
      : Math.max(40, Math.min(250, current + deltaOrReset));
    return { ...tok, scale: next };
  });

  core.save();
  renderMasterView(core);
}

export function mountTopDownCamera(core, stageEl, toolbarParent = null) {
  if (!stageEl) return;
  const cameraEl = stageEl.querySelector('#gmCameraLayer');
  const hudEl = stageEl.querySelector('#gmCameraHud');
  const tokens = core.state.tokens || [];
  let interactionMode = 'pan';
  let selectionBoxEl = null;
  let activeShapeId = null;
  let activeRoomId = null;
  let rafId = null;

  core.state.drawings = Array.isArray(core.state.drawings) ? core.state.drawings : [];
  core.state.secretRooms = Array.isArray(core.state.secretRooms) ? core.state.secretRooms : [];
  core.state.coverShapes = Array.isArray(core.state.coverShapes) ? core.state.coverShapes : [];
  core.state.mesaMaps = Array.isArray(core.state.mesaMaps) ? core.state.mesaMaps : [];

  const getActivePenColor = () => {
    const customDrawInp = (toolbarParent || stageEl.parentElement)?.querySelector('#inpCustomDrawColor');
    const selDrawCol = (toolbarParent || stageEl.parentElement)?.querySelector('#selDrawColor');
    return customDrawInp?.value || selDrawCol?.value || activeDrawColor || '#facc15';
  };

  const renderDrawingsSvg = () => {
    if (!cameraEl) return;
    let svgEl = cameraEl.querySelector('#gmDrawingsLayer');
    if (!svgEl) {
      svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svgEl.setAttribute('id', 'gmDrawingsLayer');
      svgEl.style.position = 'absolute';
      svgEl.style.inset = '0';
      svgEl.style.width = '100%';
      svgEl.style.height = '100%';
      svgEl.style.overflow = 'visible';
      svgEl.style.pointerEvents = 'none';
      svgEl.style.zIndex = '8';
      cameraEl.appendChild(svgEl);
    }

    svgEl.innerHTML = core.state.drawings
      .filter(d => !d.mapId || d.mapId === core.state.activeMapId)
      .map(d => {
        const pts = (d.points || []).map(p => `${p.x},${p.y}`).join(' ');
        return `<polyline points="${pts}" fill="none" stroke="${d.color || '#facc15'}" stroke-width="${d.width || 4}" stroke-linecap="round" stroke-linejoin="round" />`;
      })
      .join('');
  };

  const renderSecretRoomsLayer = () => {
    if (!cameraEl) return;
    let roomsLayer = cameraEl.querySelector('#gmSecretRoomsLayer');
    if (!roomsLayer) {
      roomsLayer = document.createElement('div');
      roomsLayer.id = 'gmSecretRoomsLayer';
      roomsLayer.style.position = 'absolute';
      roomsLayer.style.inset = '0';
      roomsLayer.style.pointerEvents = 'none';
      roomsLayer.style.zIndex = '9';
      cameraEl.appendChild(roomsLayer);
    }

    const rooms = Array.isArray(core.state.secretRooms) ? core.state.secretRooms : [];
    roomsLayer.innerHTML = rooms.map((room, i) => {
      const x = room.x ?? (120 + i * 36);
      const y = room.y ?? (120 + i * 28);
      const w = room.w ?? 160;
      const h = room.h ?? 110;
      const hidden = room.hidden !== false;
      const pinned = Boolean(room.pinned);
      const isSelected = room.id === activeRoomId;

      return `
        <div
          data-room-id="${room.id}"
          style="position:absolute; left:${x}px; top:${y}px; width:${w}px; height:${h}px; border-radius:4px; pointer-events:auto; cursor:${pinned ? 'not-allowed' : 'move'}; overflow:visible; background:${hidden ? 'rgba(12,10,8,0.92)' : 'transparent'}; border:${isSelected ? (pinned ? '2px solid #f59e0b' : '2px solid #f5d48e') : hidden ? '1px solid rgba(198,156,83,0.45)' : '1px dashed rgba(245,212,142,0.28)'};"
          title="Botão direito: ocultar/revelar • 2 cliques: fixar/soltar • Canto ↘: moldar"
        >
          <span
            class="gm-pin-badge"
            style="position:absolute; left:4px; top:3px; font-size:0.7rem; line-height:1; pointer-events:none; display:${pinned ? 'block' : 'none'};"
          >📌</span>
          <span
            class="gm-resize-handle"
            data-resize-room="${room.id}"
            title="Arraste para moldar tamanho"
            style="position:absolute; right:-5px; bottom:-5px; width:12px; height:12px; border-radius:2px; background:#d4af6a; border:1px solid #1c1712; cursor:nwse-resize; display:${isSelected && !pinned ? 'block' : 'none'};"
          ></span>
        </div>
      `;
    }).join('');

    const syncRoomsVisuals = () => {
      roomsLayer.querySelectorAll('[data-room-id]').forEach(el => {
        const id = el.dataset.roomId;
        const rObj = (core.state.secretRooms || []).find(r => r.id === id);
        if (!rObj) return;
        const isHidden = rObj.hidden !== false;
        const isPinned = Boolean(rObj.pinned);
        const isSel = id === activeRoomId;

        el.style.background = isHidden ? 'rgba(12,10,8,0.92)' : 'transparent';
        el.style.cursor = isPinned ? 'not-allowed' : 'move';
        el.style.border = isSel
          ? (isPinned ? '2px solid #f59e0b' : '2px solid #f5d48e')
          : isHidden
            ? '1px solid rgba(198,156,83,0.45)'
            : '1px dashed rgba(245,212,142,0.28)';

        const badge = el.querySelector('.gm-pin-badge');
        if (badge) badge.style.display = isPinned ? 'block' : 'none';

        const handle = el.querySelector('.gm-resize-handle');
        if (handle) handle.style.display = isSel && !isPinned ? 'block' : 'none';
      });
    };

    roomsLayer.querySelectorAll('[data-room-id]').forEach(roomEl => {
      const rid = roomEl.dataset.roomId;

      roomEl.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        activeRoomId = rid;
        const target = (core.state.secretRooms || []).find(r => r.id === rid);
        if (!target) return;
        target.hidden = target.hidden === false ? true : false;
        core.save();
        syncRoomsVisuals();
      });

      roomEl.addEventListener('dblclick', (e) => {
        e.preventDefault();
        e.stopPropagation();
        activeRoomId = rid;
        const target = (core.state.secretRooms || []).find(r => r.id === rid);
        if (!target) return;
        target.pinned = !target.pinned;
        core.save();
        syncRoomsVisuals();
      });

      roomEl.querySelector('.gm-resize-handle')?.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || interactionMode === 'draw') return;
        e.stopPropagation();
        const roomObj = (core.state.secretRooms || []).find(r => r.id === rid);
        if (!roomObj || roomObj.pinned) return;

        const startX = e.clientX;
        const startY = e.clientY;
        const zoom = (core.state.mapZoom || 100) / 100;
        const origW = roomObj.w ?? 160;
        const origH = roomObj.h ?? 110;

        const onMove = (mv) => {
          roomObj.w = Math.max(24, Math.round(origW + (mv.clientX - startX) / zoom));
          roomObj.h = Math.max(24, Math.round(origH + (mv.clientY - startY) / zoom));
          roomEl.style.width = `${roomObj.w}px`;
          roomEl.style.height = `${roomObj.h}px`;
        };

        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          core.save();
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });

      roomEl.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || interactionMode === 'draw' || e.target.closest('.gm-resize-handle')) return;
        e.stopPropagation();
        activeRoomId = rid;
        syncRoomsVisuals();

        const roomObj = (core.state.secretRooms || []).find(r => r.id === rid);
        if (!roomObj || roomObj.pinned) return;

        const startX = e.clientX;
        const startY = e.clientY;
        const zoom = (core.state.mapZoom || 100) / 100;
        const origX = roomObj.x ?? 120;
        const origY = roomObj.y ?? 120;

        const onMove = (mv) => {
          roomObj.x = Math.round(origX + (mv.clientX - startX) / zoom);
          roomObj.y = Math.round(origY + (mv.clientY - startY) / zoom);
          roomEl.style.left = `${roomObj.x}px`;
          roomEl.style.top = `${roomObj.y}px`;
        };

        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          core.save();
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    });
  };

  const renderCoverShapesLayer = () => {
    if (!cameraEl) return;
    let shapesLayer = cameraEl.querySelector('#gmCoverShapesLayer');
    if (!shapesLayer) {
      shapesLayer = document.createElement('div');
      shapesLayer.id = 'gmCoverShapesLayer';
      shapesLayer.style.position = 'absolute';
      shapesLayer.style.inset = '0';
      shapesLayer.style.pointerEvents = 'none';
      shapesLayer.style.zIndex = '10';
      cameraEl.appendChild(shapesLayer);
    }

    const shapes = Array.isArray(core.state.coverShapes) ? core.state.coverShapes : [];
    shapesLayer.innerHTML = shapes.map(sh => {
      const isCircle = sh.kind === 'circle';
      const pinned = Boolean(sh.pinned);
      const isSelected = sh.id === activeShapeId;
      return `
        <div
          data-shape-id="${sh.id}"
          style="position:absolute; left:${sh.x}px; top:${sh.y}px; width:${sh.w}px; height:${sh.h}px; border-radius:${isCircle ? '50%' : '4px'}; background:${sh.color || '#14110e'}; cursor:${pinned ? 'not-allowed' : 'move'}; border:${isSelected ? (pinned ? '2px solid #f59e0b' : '2px solid #f5d48e') : '1px solid rgba(255,255,255,0.2)'}; pointer-events:auto;"
          title="${pinned ? 'Forma fixa' : 'Arraste para mover • Canto ↘ molda'} • 2 cliques: fixar/soltar"
        >
          <span
            class="gm-pin-badge"
            style="position:absolute; left:4px; top:3px; font-size:0.7rem; line-height:1; pointer-events:none; display:${pinned ? 'block' : 'none'};"
          >📌</span>
          <span
            class="gm-resize-handle"
            data-resize-shape="${sh.id}"
            title="Arraste para moldar tamanho"
            style="position:absolute; right:-5px; bottom:-5px; width:12px; height:12px; border-radius:2px; background:#d4af6a; border:1px solid #1c1712; cursor:nwse-resize; display:${isSelected && !pinned ? 'block' : 'none'};"
          ></span>
        </div>
      `;
    }).join('');

    const syncShapesVisuals = () => {
      shapesLayer.querySelectorAll('[data-shape-id]').forEach(el => {
        const id = el.dataset.shapeId;
        const sObj = (core.state.coverShapes || []).find(s => s.id === id);
        if (!sObj) return;
        const isPinned = Boolean(sObj.pinned);
        const isSel = id === activeShapeId;

        el.style.cursor = isPinned ? 'not-allowed' : 'move';
        el.style.border = isSel
          ? (isPinned ? '2px solid #f59e0b' : '2px solid #f5d48e')
          : '1px solid rgba(255,255,255,0.2)';

        const badge = el.querySelector('.gm-pin-badge');
        if (badge) badge.style.display = isPinned ? 'block' : 'none';

        const handle = el.querySelector('.gm-resize-handle');
        if (handle) handle.style.display = isSel && !isPinned ? 'block' : 'none';
      });
    };

    shapesLayer.querySelectorAll('[data-shape-id]').forEach(shEl => {
      const sid = shEl.dataset.shapeId;

      shEl.addEventListener('dblclick', (e) => {
        e.preventDefault();
        e.stopPropagation();
        activeShapeId = sid;
        const target = (core.state.coverShapes || []).find(s => s.id === sid);
        if (!target) return;
        target.pinned = !target.pinned;
        core.save();
        syncShapesVisuals();
      });

      shEl.querySelector('.gm-resize-handle')?.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || interactionMode === 'draw') return;
        e.stopPropagation();
        const shapeObj = (core.state.coverShapes || []).find(s => s.id === sid);
        if (!shapeObj || shapeObj.pinned) return;

        const startX = e.clientX;
        const startY = e.clientY;
        const zoom = (core.state.mapZoom || 100) / 100;
        const origW = shapeObj.w ?? 120;
        const origH = shapeObj.h ?? 95;

        const onMove = (mv) => {
          shapeObj.w = Math.max(24, Math.round(origW + (mv.clientX - startX) / zoom));
          shapeObj.h = Math.max(24, Math.round(origH + (mv.clientY - startY) / zoom));
          shEl.style.width = `${shapeObj.w}px`;
          shEl.style.height = `${shapeObj.h}px`;
        };

        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          core.save();
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });

      shEl.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || interactionMode === 'draw' || e.target.closest('.gm-resize-handle')) return;
        e.stopPropagation();
        activeShapeId = sid;
        syncShapesVisuals();

        const shapeObj = (core.state.coverShapes || []).find(s => s.id === sid);
        if (!shapeObj || shapeObj.pinned) return;

        const startX = e.clientX;
        const startY = e.clientY;
        const zoom = (core.state.mapZoom || 100) / 100;
        const origX = shapeObj.x;
        const origY = shapeObj.y;

        const onMove = (mv) => {
          shapeObj.x = Math.round(origX + (mv.clientX - startX) / zoom);
          shapeObj.y = Math.round(origY + (mv.clientY - startY) / zoom);
          shEl.style.left = `${shapeObj.x}px`;
          shEl.style.top = `${shapeObj.y}px`;
        };

        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          core.save();
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    });
  };

  const updateHud = (extra = '') => {
    const selCount = (core.state.selectedTokenIds || []).length;
    const modeLabel = interactionMode === 'draw' ? 'Riscar' : interactionMode === 'box' ? 'Caixa' : 'Câmera';
    const targetMap = core.state.mesaMaps?.find(m => m.uid === activeMapUid)
      || core.state.mesaMaps?.[core.state.mesaMaps.length - 1];
    const pinLabel = targetMap?.pinned ? 'Mapa Fixo' : 'Mapa Livre';

    if (hudEl) {
      hudEl.textContent = `Zoom ${core.state.mapZoom || 100}% • ${modeLabel} • ${pinLabel} • Tokens: ${selCount}${extra ? ` • ${extra}` : ''}`;
    }
  };

  applyCameraTransform(cameraEl, core.state);
  renderDrawingsSvg();
  renderSecretRoomsLayer();
  renderCoverShapesLayer();
  updateHud();

  cameraEl?.querySelectorAll('.gm-camera-map[data-muid]').forEach(mapEl => {
    mapEl.addEventListener('dblclick', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const muid = mapEl.dataset.muid;
      const mapObj = core.state.mesaMaps.find(m => m.uid === muid);
      if (!mapObj) return;
      activeMapUid = muid;
      mapObj.pinned = !mapObj.pinned;
      core.save();
      renderMasterView(core);
    });

    mapEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || interactionMode === 'draw') return;
      const muid = mapEl.dataset.muid;
      const mapObj = core.state.mesaMaps.find(m => m.uid === muid);
      if (!mapObj) return;

      activeMapUid = muid;
      cameraEl.querySelectorAll('.gm-camera-map[data-muid]').forEach(el => {
        el.style.outline = el.dataset.muid === muid ? '2px solid rgba(245, 212, 142, 0.75)' : 'none';
      });
      updateHud(mapObj.title || 'Mapa');

      if (mapObj.pinned) return;

      e.stopPropagation();
      mapEl.setPointerCapture?.(e.pointerId);

      const startX = e.clientX;
      const startY = e.clientY;
      const zoom = (core.state.mapZoom || 100) / 100;
      const origX = mapObj.x || 0;
      const origY = mapObj.y || 0;
      let nextX = origX;
      let nextY = origY;

      const flushPosition = () => {
        rafId = null;
        mapObj.x = nextX;
        mapObj.y = nextY;
        mapEl.style.left = `${nextX}px`;
        mapEl.style.top = `${nextY}px`;
      };

      const onMove = (mv) => {
        nextX = Math.round(origX + (mv.clientX - startX) / zoom);
        nextY = Math.round(origY + (mv.clientY - startY) / zoom);
        if (!rafId) {
          rafId = requestAnimationFrame(flushPosition);
        }
      };

      const onUp = () => {
        if (rafId) {
          cancelAnimationFrame(rafId);
          flushPosition();
        }
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        core.save();
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });
  });

  stageEl.addEventListener('wheel', (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 10 : -10;
    core.state.mapZoom = Math.max(40, Math.min(250, (core.state.mapZoom || 100) + delta));
    applyCameraTransform(cameraEl, core.state);
    updateHud();
    core.save();
  }, { passive: false });

  cameraEl?.querySelectorAll('.gm-map-token').forEach(tokEl => {
    tokEl.addEventListener('pointerdown', (e) => {
      if (interactionMode === 'draw') return;
      e.stopPropagation();
      const tid = tokEl.dataset.tid;
      const tokenObj = (core.state.tokens || []).find(t => t.id === tid);
      if (!tokenObj) return;

      const selected = new Set(core.state.selectedTokenIds || []);
      if (e.ctrlKey || e.metaKey) {
        if (selected.has(tid)) selected.delete(tid);
        else selected.add(tid);
      } else if (!selected.has(tid)) {
        selected.clear();
        selected.add(tid);
      }
      core.state.selectedTokenIds = [...selected];
      cameraEl.querySelectorAll('.gm-map-token').forEach(el => {
        el.classList.toggle('selected', core.state.selectedTokenIds.includes(el.dataset.tid));
      });
      updateHud(tokenObj.title || 'Token');

      const startX = e.clientX;
      const startY = e.clientY;
      const zoom = (core.state.mapZoom || 100) / 100;
      const origins = new Map();
      core.state.selectedTokenIds.forEach(id => {
        const t = (core.state.tokens || []).find(item => item.id === id);
        if (t) origins.set(id, { x: t.x, y: t.y });
      });

      const onMove = (mv) => {
        const dx = (mv.clientX - startX) / zoom;
        const dy = (mv.clientY - startY) / zoom;
        origins.forEach((orig, id) => {
          const t = (core.state.tokens || []).find(item => item.id === id);
          const el = cameraEl.querySelector(`.gm-map-token[data-tid="${id}"]`);
          if (t) {
            t.x = Math.round(orig.x + dx);
            t.y = Math.round(orig.y + dy);
            if (el) {
              el.style.left = `${t.x}px`;
              el.style.top = `${t.y}px`;
            }
          }
        });
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        core.save();
        renderMasterView(core);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });
  });

  stageEl.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;

    if ((interactionMode === 'draw' || e.shiftKey) && cameraEl) {
      const camRect = cameraEl.getBoundingClientRect();
      const zoom = (core.state.mapZoom || 100) / 100;
      const toLocal = (clientX, clientY) => ({
        x: Math.round((clientX - camRect.left) / zoom),
        y: Math.round((clientY - camRect.top) / zoom)
      });

      const stroke = {
        id: `stroke-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        ownerId: 'gm',
        mapId: core.state.activeMapId || '',
        color: getActivePenColor(),
        width: 4,
        points: [toLocal(e.clientX, e.clientY)]
      };
      core.state.drawings.push(stroke);
      renderDrawingsSvg();

      const onDrawMove = (mv) => {
        stroke.points.push(toLocal(mv.clientX, mv.clientY));
        renderDrawingsSvg();
      };

      const onDrawUp = () => {
        window.removeEventListener('pointermove', onDrawMove);
        window.removeEventListener('pointerup', onDrawUp);
        if (stroke.points.length < 2) {
          core.state.drawings = core.state.drawings.filter(d => d.id !== stroke.id);
        }
        core.save();
      };

      window.addEventListener('pointermove', onDrawMove);
      window.addEventListener('pointerup', onDrawUp);
      return;
    }

    const useBoxSelect = e.altKey || interactionMode === 'box';
    if (useBoxSelect && cameraEl) {
      const camRect = cameraEl.getBoundingClientRect();
      const zoom = (core.state.mapZoom || 100) / 100;
      const startLocalX = (e.clientX - camRect.left) / zoom;
      const startLocalY = (e.clientY - camRect.top) / zoom;

      selectionBoxEl = document.createElement('div');
      selectionBoxEl.className = 'gm-selection-box';
      selectionBoxEl.style.left = `${startLocalX}px`;
      selectionBoxEl.style.top = `${startLocalY}px`;
      selectionBoxEl.style.width = '0px';
      selectionBoxEl.style.height = '0px';
      cameraEl.appendChild(selectionBoxEl);

      const onBoxMove = (mv) => {
        const curX = (mv.clientX - camRect.left) / zoom;
        const curY = (mv.clientY - camRect.top) / zoom;
        const left = Math.min(startLocalX, curX);
        const top = Math.min(startLocalY, curY);
        const width = Math.abs(curX - startLocalX);
        const height = Math.abs(curY - startLocalY);
        selectionBoxEl.style.left = `${left}px`;
        selectionBoxEl.style.top = `${top}px`;
        selectionBoxEl.style.width = `${width}px`;
        selectionBoxEl.style.height = `${height}px`;
      };

      const onBoxUp = () => {
        window.removeEventListener('pointermove', onBoxMove);
        window.removeEventListener('pointerup', onBoxUp);
        if (!selectionBoxEl) return;

        const rLeft = parseFloat(selectionBoxEl.style.left);
        const rTop = parseFloat(selectionBoxEl.style.top);
        const rRight = rLeft + parseFloat(selectionBoxEl.style.width);
        const rBottom = rTop + parseFloat(selectionBoxEl.style.height);

        const picked = tokens
          .filter(t => t.x >= rLeft && t.x <= rRight && t.y >= rTop && t.y <= rBottom)
          .map(t => t.id);

        core.state.selectedTokenIds = picked;
        selectionBoxEl.remove();
        selectionBoxEl = null;
        core.save();
        renderMasterView(core);
      };

      window.addEventListener('pointermove', onBoxMove);
      window.addEventListener('pointerup', onBoxUp);
      return;
    }

    stageEl.classList.add('panning');
    const startX = e.clientX;
    const startY = e.clientY;
    const origPanX = core.state.panX || 0;
    const origPanY = core.state.panY || 0;
    let movedDistance = 0;

    const onPanMove = (mv) => {
      const dx = mv.clientX - startX;
      const dy = mv.clientY - startY;
      movedDistance = Math.hypot(dx, dy);
      core.state.panX = Math.round(origPanX + dx);
      core.state.panY = Math.round(origPanY + dy);
      applyCameraTransform(cameraEl, core.state);
    };

    const onPanUp = () => {
      stageEl.classList.remove('panning');
      window.removeEventListener('pointermove', onPanMove);
      window.removeEventListener('pointerup', onPanUp);

      if (movedDistance < 4 && !e.ctrlKey && !e.metaKey && (core.state.selectedTokenIds || []).length) {
        core.state.selectedTokenIds = [];
        core.save();
        renderMasterView(core);
        return;
      }

      core.save();
    };

    window.addEventListener('pointermove', onPanMove);
    window.addEventListener('pointerup', onPanUp);
  });

  const parent = toolbarParent || stageEl.parentElement;
  const fabBtn = parent?.querySelector('#btnMesaToolOrb');
  const popover = parent?.querySelector('#mesaToolPopover');
  const btnBoxMode = parent?.querySelector('#btnToggleSelectMode');
  const btnDrawMode = parent?.querySelector('#btnToggleDrawMode');
  const selDrawColor = parent?.querySelector('#selDrawColor');
  const inpCustomDrawColor = parent?.querySelector('#inpCustomDrawColor');
  const btnClearDrawings = parent?.querySelector('#btnClearDrawings');
  const btnAddSecretRoom = parent?.querySelector('#btnAddSecretRoom');
  const btnRemoveSecretRoom = parent?.querySelector('#btnRemoveSecretRoom');
  const btnAddRectCover = parent?.querySelector('#btnAddRectCover');
  const btnAddCircleCover = parent?.querySelector('#btnAddCircleCover');
  const btnRemoveShape = parent?.querySelector('#btnRemoveShape');
  const btnRemoveActiveMap = parent?.querySelector('#btnRemoveActiveMap');
  const btnRemoveSelectedToken = parent?.querySelector('#btnRemoveSelectedToken');

  const syncPopoverState = () => {
    if (!popover) return;
    popover.style.display = isToolPopoverOpen ? 'flex' : 'none';
  };

  const syncModeButtons = () => {
    btnBoxMode?.classList.toggle('gm-btn-gold', interactionMode === 'box');
    btnDrawMode?.classList.toggle('gm-btn-gold', interactionMode === 'draw');
    stageEl.style.cursor = interactionMode === 'draw' ? 'crosshair' : '';
    updateHud();
  };

  syncPopoverState();

  fabBtn?.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
  });

  fabBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    isToolPopoverOpen = !isToolPopoverOpen;
    syncPopoverState();
  });

  popover?.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
  });

  popover?.addEventListener('click', (e) => {
    e.stopPropagation();
  });

  selDrawColor?.addEventListener('change', () => {
    activeDrawColor = selDrawColor.value;
    if (inpCustomDrawColor) inpCustomDrawColor.value = selDrawColor.value;
  });

  inpCustomDrawColor?.addEventListener('input', () => {
    activeDrawColor = inpCustomDrawColor.value;
    if (selDrawColor) {
      const match = [...selDrawColor.options].find(opt => opt.value.toLowerCase() === activeDrawColor.toLowerCase());
      if (match) selDrawColor.value = match.value;
    }
  });

  btnRemoveActiveMap?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const uidToRemove = activeMapUid || '';
    activeMapUid = '';
    core.removeMesaMap?.(uidToRemove);
  });

  btnRemoveSelectedToken?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    core.removeSelectedTokens?.();
  });

  btnBoxMode?.addEventListener('click', () => {
    interactionMode = interactionMode === 'box' ? 'pan' : 'box';
    syncModeButtons();
  });

  btnDrawMode?.addEventListener('click', () => {
    interactionMode = interactionMode === 'draw' ? 'pan' : 'draw';
    syncModeButtons();
  });

  btnClearDrawings?.addEventListener('click', () => {
    core.state.drawings = (core.state.drawings || []).filter(
      d => d.mapId && d.mapId !== core.state.activeMapId
    );
    core.save();
    renderDrawingsSvg();
  });

  btnAddSecretRoom?.addEventListener('click', () => {
    const idx = (core.state.secretRooms || []).length + 1;
    const room = {
      id: `room-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      mapId: '',
      x: 110 + ((idx - 1) * 24),
      y: 110 + ((idx - 1) * 20),
      w: 150,
      h: 105,
      hidden: true,
      pinned: false
    };
    activeRoomId = room.id;
    core.state.secretRooms.push(room);
    core.save();
    renderSecretRoomsLayer();
  });

  btnRemoveSecretRoom?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!activeRoomId) return;
    core.state.secretRooms = (core.state.secretRooms || []).filter(r => r.id !== activeRoomId);
    activeRoomId = null;
    core.save();
    renderSecretRoomsLayer();
  });

  const addCoverShape = (kind) => {
    const count = (core.state.coverShapes || []).length;
    const shape = {
      id: `shape-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      mapId: '',
      kind,
      x: 150 + (count * 22),
      y: 150 + (count * 18),
      w: kind === 'circle' ? 110 : 140,
      h: kind === 'circle' ? 110 : 95,
      color: '#14110e',
      pinned: false
    };
    activeShapeId = shape.id;
    core.state.coverShapes.push(shape);
    core.save();
    renderCoverShapesLayer();
  };

  btnAddRectCover?.addEventListener('click', () => addCoverShape('rect'));
  btnAddCircleCover?.addEventListener('click', () => addCoverShape('circle'));

  btnRemoveShape?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!activeShapeId) return;
    core.state.coverShapes = (core.state.coverShapes || []).filter(s => s.id !== activeShapeId);
    activeShapeId = null;
    core.save();
    renderCoverShapesLayer();
  });
}

function renderMesaScene(core, container) {
  const mediaList = core.state.media || [];
  const maps = mediaList.filter(m => m.type === 'image');
  const savedTokens = mediaList.filter(m => m.type === 'token');
  const activeMap = maps.find(m => m.id === core.state.activeMapId) || null;
  const mesaMaps = Array.isArray(core.state.mesaMaps) && core.state.mesaMaps.length
    ? core.state.mesaMaps
    : (activeMap ? [{
        uid: `mmap-${activeMap.id}`,
        mediaId: activeMap.id,
        title: activeMap.title,
        src: activeMap.src,
        x: 0,
        y: 0,
        scale: 100,
        pinned: false
      }] : []);

  const hasAnyMap = mesaMaps.length > 0;
  const currentTargetMap = mesaMaps.find(m => m.uid === activeMapUid) || mesaMaps[mesaMaps.length - 1];
  const zoom = core.state.mapZoom || 100;
  const tokens = core.state.tokens || [];
  const selectedIds = new Set(core.state.selectedTokenIds || []);
  const openTabs = Array.isArray(core.state.openTabs) ? core.state.openTabs : [];
  const { activeInnerTab } = core.state;

  const selectedPlayer = core.state.players.find(p => p.id === core.state.selectedPlayerId) || core.state.players[0];
  const defaultAllyColor = selectedPlayer?.tokenColor || '#4cd964';

  const firstSelected = tokens.find(t => selectedIds.has(t.id));
  const selectedScaleLabel = firstSelected ? `${firstSelected.scale || 100}%` : '—';
  const activeTokenColor = firstSelected?.color || defaultAllyColor;

  container.innerHTML = `
    <div class="gm-vtt-board">
      <div class="gm-viewport-stage" id="gmViewportStage">
        ${openTabs.length ? `
          <div
            id="gmQuickTabsBar"
            style="position:absolute; left:10px; top:10px; right:10px; z-index:15; display:flex; align-items:center; gap:5px; flex-wrap:wrap; pointer-events:none;"
          >
            ${openTabs.map(tabKey => {
              const isCurrent = activeInnerTab === tabKey;
              return `
                <button
                  type="button"
                  class="gm-btn ${isCurrent ? 'gm-btn-gold' : ''}"
                  data-quick-tab="${tabKey}"
                  style="pointer-events:auto; padding:4px 9px; font-size:0.74rem; box-shadow:0 4px 12px rgba(0,0,0,0.55);"
                  title="Abrir ${TAB_TITLES[tabKey] || tabKey}"
                >
                  ${TAB_TITLES[tabKey] || tabKey}
                </button>
              `;
            }).join('')}
          </div>
        ` : ''}

        ${hasAnyMap ? `
          <div class="gm-camera-layer" id="gmCameraLayer">
            ${mesaMaps.map((mp, idx) => {
              const s = (mp.scale || 100) / 100;
              const isSelectedMap = currentTargetMap?.uid === mp.uid;
              return `
                <img
                  src="${mp.src}"
                  alt="${mp.title || 'Mapa'}"
                  class="gm-camera-map"
                  data-muid="${mp.uid}"
                  draggable="false"
                  style="position:absolute; left:${mp.x || 0}px; top:${mp.y || 0}px; transform:translate(-50%, -50%) scale(${s}); z-index:${idx + 1}; pointer-events:auto; cursor:${mp.pinned ? 'default' : 'grab'}; user-select:none; outline:${isSelectedMap ? '2px solid rgba(245, 212, 142, 0.75)' : 'none'};"
                  title="${mp.title || 'Mapa'} (${mp.pinned ? 'Fixo' : 'Livre'}) — clique seleciona, 2 cliques fixam/soltam"
                />
              `;
            }).join('')}
            ${core.state.showGrid ? '<div class="gm-camera-grid" style="z-index:6;"></div>' : ''}
            ${tokens.map(tok => {
              const tokScale = (tok.scale || 100) / 100;
              const glow = tok.color || (tok.kind === 'enemy' ? '#ff4d41' : '#4cd964');
              return `
                <div class="gm-map-token ${tok.kind} ${selectedIds.has(tok.id) ? 'selected' : ''}" data-tid="${tok.id}" style="left:${tok.x}px; top:${tok.y}px; transform:scale(${tokScale}); --token-glow:${glow}; z-index:7;" title="${tok.title || 'Token'} (${tok.scale || 100}%) — arraste para mover">
                  <img src="${tok.src}" alt="${tok.title || 'Token'}" class="gm-map-token-img" draggable="false" />
                </div>
              `;
            }).join('')}
          </div>
          <div class="gm-camera-hud" id="gmCameraHud"></div>
        ` : `
          <div class="gm-vtt-empty">
            <div>Nenhum mapa ativo na Mesa</div>
            <small>Abra <strong>Mídia</strong> na barra lateral ou use o botão <strong>✦</strong> para puxar um mapa.</small>
          </div>
        `}

        <button
          type="button"
          id="btnMesaToolOrb"
          title="Ferramentas da Mesa"
          style="position:absolute; right:14px; bottom:14px; z-index:16; width:42px; height:42px; border-radius:50%; border:1.5px solid #d4af6a; background:#231c15; color:#f5d48e; font-size:1.1rem; font-weight:700; cursor:pointer; box-shadow:0 6px 18px rgba(0,0,0,0.65); display:grid; place-items:center;"
        >✦</button>

        <div
          id="mesaToolPopover"
          style="position:absolute; right:14px; bottom:64px; z-index:17; display:${isToolPopoverOpen ? 'flex' : 'none'}; flex-direction:column; gap:6px; background:#1c1712; border:1px solid #8c6e42; border-radius:8px; padding:8px; box-shadow:0 10px 26px rgba(0,0,0,0.75); width:216px; max-height:75vh; overflow-y:auto;"
        >
          <div style="display:flex; gap:4px; align-items:center;">
            <select id="popSelMesaMap" style="flex:1; min-width:0; padding:5px 6px; border-radius:5px; border:1px solid #59472e; background:#14110e; color:#efe6d5; font-size:0.76rem;">
              <option value="">Adicionar Mapa...</option>
              ${maps.map(img => `<option value="${img.id}">${img.title}</option>`).join('')}
            </select>
            ${hasAnyMap ? `<button type="button" id="btnClearMesaMap" class="gm-btn gm-btn-red" style="padding:5px 7px; font-size:0.72rem;" title="Limpar todos os mapas">×</button>` : ''}
          </div>

          ${hasAnyMap ? `
            <button type="button" id="btnRemoveActiveMap" class="gm-btn gm-btn-red" style="justify-content:center;" title="Apagar mapa selecionado">
              Apagar Mapa
            </button>
          ` : ''}

          ${selectedIds.size ? `
            <button type="button" id="btnRemoveSelectedToken" class="gm-btn gm-btn-red" style="justify-content:center;">
              Apagar Token (${selectedIds.size})
            </button>
          ` : ''}

          <select id="popSelSpawnToken" style="width:100%; padding:5px 6px; border-radius:5px; border:1px solid #59472e; background:#14110e; color:#efe6d5; font-size:0.76rem;">
            <option value="">Escolher Token...</option>
            ${savedTokens.map(tk => `<option value="${tk.id}">${tk.title}</option>`).join('')}
          </select>

          <div style="display:flex; gap:4px; align-items:center;">
            <select id="popSelTokKind" style="flex:1; min-width:0; padding:5px 6px; border-radius:5px; border:1px solid #59472e; background:#14110e; color:#efe6d5; font-size:0.75rem;">
              <option value="ally">Aliado</option>
              <option value="enemy">Ameaça</option>
            </select>
            <select id="selTokColor" title="Cor da aura do token" style="flex:1; min-width:0; padding:5px 6px; border-radius:5px; border:1px solid #59472e; background:#14110e; color:#efe6d5; font-size:0.75rem;">
              ${TOKEN_COLOR_PRESETS.map(c => `<option value="${c.value}" ${c.value === activeTokenColor ? 'selected' : ''}>${c.label}</option>`).join('')}
            </select>
            <input type="color" id="inpCustomTokColor" value="${activeTokenColor}" title="Cor personalizada do token" style="width:26px; height:26px; padding:1px; border:1px solid #59472e; border-radius:4px; background:#14110e; cursor:pointer; flex-shrink:0;" />
          </div>

          <button type="button" id="btnSpawnToken" class="gm-btn gm-btn-gold" style="justify-content:center;">Soltar Token</button>

          <hr style="border:none; border-top:1px solid #3a2f22; margin:2px 0;" />

          <button type="button" id="btnToggleSelectMode" class="gm-btn">Selecionar</button>

          <div style="display:flex; gap:4px; align-items:center;">
            <button type="button" id="btnToggleDrawMode" class="gm-btn" style="flex:1; justify-content:center;">Riscar</button>
            <select id="selDrawColor" title="Cor do risco" style="flex:1; min-width:0; padding:5px 5px; border-radius:5px; border:1px solid #59472e; background:#14110e; color:#efe6d5; font-size:0.74rem;">
              ${DRAW_COLOR_PRESETS.map(c => `<option value="${c.value}" ${c.value.toLowerCase() === activeDrawColor.toLowerCase() ? 'selected' : ''}>${c.label}</option>`).join('')}
            </select>
            <input type="color" id="inpCustomDrawColor" value="${activeDrawColor}" title="Cor personalizada do risco" style="width:26px; height:26px; padding:1px; border:1px solid #59472e; border-radius:4px; background:#14110e; cursor:pointer; flex-shrink:0;" />
          </div>

          <button type="button" id="btnClearDrawings" class="gm-btn">Apagar Riscos</button>
          <button type="button" id="btnAddSecretRoom" class="gm-btn">Sala Oculta</button>
          <button type="button" id="btnRemoveSecretRoom" class="gm-btn">Apagar Sala Oculta</button>
          <button type="button" id="btnAddRectCover" class="gm-btn">+ Retângulo</button>
          <button type="button" id="btnAddCircleCover" class="gm-btn">+ Círculo</button>
          <button type="button" id="btnRemoveShape" class="gm-btn">Remover Forma</button>

          <label style="display:inline-flex; align-items:center; gap:5px; font-size:0.75rem; color:#dfd0b6; cursor:pointer; padding:2px 0;">
            <input type="checkbox" id="chkMapGrid" ${core.state.showGrid ? 'checked' : ''} /> Grade
          </label>

          <div style="display:flex; gap:4px; align-items:center; justify-content:space-between; padding-top:2px;">
            <span style="font-size:0.72rem; color:#d6c7ad;">Tam.: <strong>${selectedScaleLabel}</strong></span>
            <div style="display:flex; gap:3px;">
              <button type="button" id="btnTokScaleDown" class="gm-btn" style="padding:3px 7px;">-</button>
              <button type="button" id="btnTokScaleReset" class="gm-btn" style="padding:3px 7px;">100%</button>
              <button type="button" id="btnTokScaleUp" class="gm-btn" style="padding:3px 7px;">+</button>
            </div>
          </div>

          <div style="display:flex; gap:4px; align-items:center; justify-content:space-between; padding-top:2px;">
            <span style="font-size:0.72rem; color:#d6c7ad;">Zoom: <strong>${zoom}%</strong></span>
            <div style="display:flex; gap:3px;">
              <button type="button" id="btnMapZoomOut" class="gm-btn" style="padding:3px 7px;">-</button>
              <button type="button" id="btnMapZoomReset" class="gm-btn" style="padding:3px 7px;">0</button>
              <button type="button" id="btnMapZoomIn" class="gm-btn" style="padding:3px 7px;">+</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll('[data-quick-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      core.setTab(btn.dataset.quickTab);
    });
  });

  container.querySelector('#popSelMesaMap')?.addEventListener('change', (e) => {
    if (e.target.value) core.pullMapToMesa(e.target.value);
  });

  container.querySelector('#btnClearMesaMap')?.addEventListener('click', () => {
    core.pullMapToMesa('');
  });

  const selKind = container.querySelector('#popSelTokKind');
  const selColor = container.querySelector('#selTokColor');
  const inpCustomColor = container.querySelector('#inpCustomTokColor');

  selKind?.addEventListener('change', () => {
    const nextColor = selKind.value === 'enemy' ? '#ff4d41' : defaultAllyColor;
    if (selColor) selColor.value = nextColor;
    if (inpCustomColor) inpCustomColor.value = nextColor;
  });

  selColor?.addEventListener('change', () => {
    if (inpCustomColor) inpCustomColor.value = selColor.value;
    if (selectedIds.size) core.setSelectedTokensColor(selColor.value);
  });

  inpCustomColor?.addEventListener('input', () => {
    if (selectedIds.size) core.setSelectedTokensColor(inpCustomColor.value);
  });

  container.querySelector('#btnSpawnToken')?.addEventListener('click', () => {
    const mediaId = container.querySelector('#popSelSpawnToken')?.value;
    const kind = selKind?.value || 'ally';
    const color = inpCustomColor?.value || selColor?.value || '';
    if (mediaId) core.spawnTokenFromMedia(mediaId, kind, color);
  });

  container.querySelector('#btnTokScaleDown')?.addEventListener('click', () => {
    resizeSelectedTokens(core, -15);
  });

  container.querySelector('#btnTokScaleReset')?.addEventListener('click', () => {
    resizeSelectedTokens(core, 'reset');
  });

  container.querySelector('#btnTokScaleUp')?.addEventListener('click', () => {
    resizeSelectedTokens(core, 15);
  });

  container.querySelector('#chkMapGrid')?.addEventListener('change', (e) => {
    core.state.showGrid = e.target.checked;
    core.save();
    renderMasterView(core);
  });

  container.querySelector('#btnMapZoomOut')?.addEventListener('click', () => {
    core.state.mapZoom = Math.max(40, (core.state.mapZoom || 100) - 15);
    core.save();
    renderMasterView(core);
  });

  container.querySelector('#btnMapZoomReset')?.addEventListener('click', () => {
    core.state.mapZoom = 100;
    core.state.panX = 0;
    core.state.panY = 0;
    core.save();
    renderMasterView(core);
  });

  container.querySelector('#btnMapZoomIn')?.addEventListener('click', () => {
    core.state.mapZoom = Math.min(250, (core.state.mapZoom || 100) + 15);
    core.save();
    renderMasterView(core);
  });

  mountTopDownCamera(core, container.querySelector('#gmViewportStage'), container);
}

function renderMediaTab(core, container) {
  const mediaList = core.state.media || [];

  container.innerHTML = `
    <h2 style="margin-top:0; font-family:'Cinzel', serif;">Mídia — Mapas, Tokens & Áudios</h2>
    <p class="gm-muted">Salve mapas, imagens de tokens (personagens, NPCs, ameaças) e áudios aqui para puxar na Mesa quando precisar.</p>

    <div style="display:flex; flex-wrap:wrap; gap:8px; margin-bottom:12px; align-items:center;">
      <input type="text" id="inpMediaTitle" placeholder="Nome (ex: Mapa Ruínas ou Retrato do Léo)" style="flex:1; min-width:160px; padding:6px 8px; border-radius:5px; border:1px solid #9c8665;" />
      <select id="selMediaType" style="padding:6px 8px; border-radius:5px; border:1px solid #9c8665; background:#fffdf9;">
        <option value="image">Mapa / Imagem</option>
        <option value="token">Token (Imagem)</option>
        <option value="audio">Áudio</option>
      </select>
      <input type="text" id="inpMediaUrl" placeholder="URL (opcional)" style="flex:1; min-width:150px; padding:6px 8px; border-radius:5px; border:1px solid #9c8665;" />
      <input type="file" id="inpMediaFile" accept="image/*,audio/*" style="font-size:0.78rem; max-width:200px;" />
      <button type="button" id="btnSaveMedia" class="gm-btn gm-btn-gold">+ Salvar na Mídia</button>
    </div>

    <div class="gm-media-grid">
      ${mediaList.length ? mediaList.map((m, idx) => `
        <div class="gm-media-item">
          ${m.type === 'audio'
            ? `<audio controls src="${m.src}" style="width:100%;"></audio>`
            : `<img src="${m.src}" alt="${m.title}" class="gm-media-thumb" />`}
          <div style="font-size:0.82rem; font-weight:700;">${m.title} <span class="gm-muted">(${m.type === 'token' ? 'Token' : m.type === 'audio' ? 'Áudio' : 'Mapa'})</span></div>
          <div style="display:flex; gap:6px; justify-content:space-between; flex-wrap:wrap;">
            ${m.type === 'image'
              ? `<button type="button" class="gm-btn gm-btn-gold btn-pull-map" data-id="${m.id}" style="flex:1; justify-content:center;">Adicionar à Mesa</button>`
              : ''}
            ${m.type === 'token'
              ? `<button type="button" class="gm-btn gm-btn-gold btn-spawn-from-media" data-id="${m.id}" style="flex:1; justify-content:center;">Soltar Token</button>`
              : ''}
            <button type="button" class="gm-btn gm-btn-red btn-del-media" data-idx="${idx}">×</button>
          </div>
        </div>
      `).join('') : '<p class="gm-muted">Nenhuma mídia salva ainda.</p>'}
    </div>
  `;

  container.querySelector('#btnSaveMedia')?.addEventListener('click', () => {
    const titleEl = container.querySelector('#inpMediaTitle');
    const typeEl = container.querySelector('#selMediaType');
    const urlEl = container.querySelector('#inpMediaUrl');
    const fileEl = container.querySelector('#inpMediaFile');

    const title = (titleEl?.value || '').trim() || 'Mídia sem título';
    const type = typeEl?.value || 'image';
    const file = fileEl?.files?.[0];
    const id = `med-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;

    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        core.addMediaItem({ id, title: (titleEl?.value || '').trim() || file.name, type, src: reader.result });
      };
      reader.readAsDataURL(file);
      return;
    }

    const url = (urlEl?.value || '').trim();
    if (!url) return urlEl?.focus();
    core.addMediaItem({ id, title, type, src: url });
  });

  container.querySelectorAll('.btn-pull-map').forEach(btn => {
    btn.addEventListener('click', () => core.pullMapToMesa(btn.dataset.id));
  });

  container.querySelectorAll('.btn-spawn-from-media').forEach(btn => {
    btn.addEventListener('click', () => core.spawnTokenFromMedia(btn.dataset.id, 'ally'));
  });

  container.querySelectorAll('.btn-del-media').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.idx);
      const removed = mediaList[idx];
      mediaList.splice(idx, 1);
      if (removed) {
        core.state.mesaMaps = (core.state.mesaMaps || []).filter(m => m.mediaId !== removed.id);
        if (core.state.activeMapId === removed.id) {
          core.state.activeMapId = core.state.mesaMaps[0]?.mediaId || '';
        }
      }
      core.save();
      renderMasterView(core);
    });
  });
}

export function renderMasterView(core) {
  const centerHost = document.getElementById('gmCenterHost');
  const playersPanel = document.getElementById('gmPlayersPanel');
  const inspectorPanel = document.getElementById('gmInspectorPanel');
  const logPanel = document.getElementById('gmLogPanel');

  if (!centerHost || !playersPanel || !inspectorPanel || !logPanel) return;

  const { openTabs, activeInnerTab } = core.state;
  const isCollapsed = Boolean(core.state.playersCollapsed);

  centerHost.innerHTML = `<div id="gmMesaStage"></div>`;
  renderMesaScene(core, centerHost.querySelector('#gmMesaStage'));

  if (activeInnerTab) {
    const win = document.createElement('div');
    win.className = 'gm-inner-window';
    win.innerHTML = `
      <div class="gm-inner-tabs-bar">
        <div class="gm-inner-tabs-list">
          ${openTabs.map(tabKey => `
            <div class="gm-inner-tab ${tabKey === activeInnerTab ? 'active' : ''}" data-switch-tab="${tabKey}">
              <span>${TAB_TITLES[tabKey] || tabKey}</span>
              <button type="button" class="gm-inner-tab-close" data-close-tab="${tabKey}" title="Fechar aba">×</button>
            </div>
          `).join('')}
        </div>
        <button type="button" id="btnMinimizeInner" class="gm-btn" title="Ver a Mesa atrás">Ver Mesa</button>
      </div>
      <div class="gm-inner-body" id="gmInnerTabBody"></div>
    `;
    centerHost.appendChild(win);

    win.querySelector('#btnMinimizeInner')?.addEventListener('click', () => core.setTab('mesa'));
    win.querySelectorAll('[data-switch-tab]').forEach(el => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-close-tab]')) return;
        core.setTab(el.dataset.switchTab);
      });
    });
    win.querySelectorAll('[data-close-tab]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        core.closeInnerTab(btn.dataset.closeTab);
      });
    });

    const innerBody = win.querySelector('#gmInnerTabBody');
    if (innerBody) {
      if (activeInnerTab === 'jogadores') {
        renderPlayersTab(core, innerBody);
      } else if (activeInnerTab === 'refugios') {
        renderRefugesTab(core, innerBody);
      } else if (activeInnerTab === 'ameacas') {
        renderThreatsTab(core, innerBody);
      } else if (activeInnerTab === 'midia') {
        renderMediaTab(core, innerBody);
      } else if (activeInnerTab === 'regras') {
        renderRulesTab(core, innerBody);
      } else if (activeInnerTab === 'anotacoes') {
        renderNotesTab(core, innerBody);
      } else if (activeInnerTab === 'historico') {
        renderHistoryTab(core, innerBody);
      } else {
        const title = TAB_TITLES[activeInnerTab] || activeInnerTab;
        innerBody.innerHTML = `
          <h2 style="margin-top:0; font-family:'Cinzel', serif;">${title}</h2>
          <p class="gm-muted">Conteúdo de <strong>${title}</strong> será montado na próxima etapa.</p>
        `;
      }
    }
  }

  const currentRoom = core.state.roomId || 'mesa-01';
  const removedCount = Array.isArray(core.state.removedPlayerIds) ? core.state.removedPlayerIds.length : 0;

  playersPanel.innerHTML = `
    <div style="display:flex; gap:5px; align-items:center; margin-bottom:8px; padding-bottom:8px; border-bottom:1px solid #d5c5a8;">
      <label style="font-size:0.74rem; font-weight:700; color:#4a3b26; white-space:nowrap;">Sala:</label>
      <input
        type="text"
        id="inpGmRoomId"
        value="${currentRoom}"
        placeholder="Ex: mesa-01"
        style="flex:1; min-width:0; padding:4px 6px; border-radius:4px; border:1px solid #9c8665; background:#fffdf9; font-size:0.76rem; font-weight:600;"
      />
      <button type="button" id="btnGmJoinRoom" class="gm-btn gm-btn-gold" style="padding:4px 8px; font-size:0.74rem;">Conectar</button>
    </div>

    <div class="gm-panel-head" style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
      <h3 style="margin:0;">Jogadores (${core.state.players.length})</h3>
      <div style="display:flex; align-items:center; gap:4px;">
        ${removedCount ? `<button type="button" id="btnRestoreRemovedPlayers" class="gm-btn" style="padding:2px 6px; font-size:0.68rem;" title="Restaurar jogadores removidos (${removedCount})">↺ (${removedCount})</button>` : ''}
        <button type="button" id="btnTogglePlayersPanel" class="gm-btn" style="padding:2px 7px; font-size:0.75rem;" title="${isCollapsed ? 'Expandir jogadores' : 'Recolher jogadores'}">
          ${isCollapsed ? '▸' : '▾'}
        </button>
      </div>
    </div>
    ${isCollapsed ? '' : `
      <table class="gm-table">
        <thead>
          <tr><th>Nome</th><th>PV</th><th>Det.</th><th>Assim.</th><th></th></tr>
        </thead>
        <tbody>
          ${core.state.players.length ? core.state.players.map(p => `
            <tr class="gm-row ${p.id === core.state.selectedPlayerId ? 'active' : ''}" data-pid="${p.id}">
              <td><strong>${p.name}</strong></td>
              <td>${p.hp}/${p.maxHp}</td>
              <td>${p.dp}</td>
              <td>${p.ap}</td>
              <td style="text-align:right; width:26px;">
                <button
                  type="button"
                  class="gm-btn gm-btn-red btn-remove-player"
                  data-pid="${p.id}"
                  title="Remover jogador da mesa"
                  style="padding:1px 6px; font-size:0.72rem; line-height:1.2;"
                >×</button>
              </td>
            </tr>
          `).join('') : `
            <tr><td colspan="5" class="gm-muted" style="text-align:center; padding:8px;">Nenhum jogador ativo na mesa.</td></tr>
          `}
        </tbody>
      </table>
    `}
  `;

  const joinGmRoom = () => {
    const val = (playersPanel.querySelector('#inpGmRoomId')?.value || '').trim() || 'mesa-01';
    core.setRoomId(val);
    core.addLog(`Conectado à sala "${val}".`, { toTableFeed: true });
    renderMasterView(core);
  };

  playersPanel.querySelector('#btnGmJoinRoom')?.addEventListener('click', joinGmRoom);
  playersPanel.querySelector('#inpGmRoomId')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      joinGmRoom();
    }
  });

  playersPanel.querySelector('#btnRestoreRemovedPlayers')?.addEventListener('click', () => {
    core.restoreRemovedPlayers();
  });

  playersPanel.querySelector('#btnTogglePlayersPanel')?.addEventListener('click', () => {
    core.state.playersCollapsed = !core.state.playersCollapsed;
    core.save();
    renderMasterView(core);
  });

  playersPanel.querySelectorAll('.gm-row').forEach(row => {
    row.addEventListener('click', () => core.selectPlayer(row.dataset.pid));
  });

  playersPanel.querySelectorAll('.btn-remove-player').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const pid = btn.dataset.pid;
      const playerObj = (core.state.players || []).find(p => String(p.id) === String(pid));
      const label = playerObj?.name || 'este jogador';
      if (confirm(`Remover "${label}" da lista da mesa?`)) {
        core.removePlayer(pid);
      }
    });
  });

  const totals = getSecretRollTotals(lastSecretRoll);
  inspectorPanel.innerHTML = `
    <div class="gm-panel-head">
      <h3>Rolagem Secreta</h3>
    </div>
    <div style="display:flex; flex-wrap:wrap; gap:5px; margin-bottom:6px; align-items:center; font-size:0.75rem;">
      <label class="gm-muted">d6:
        <input type="number" id="secRollD6" min="0" max="12" value="2" style="width:42px; padding:2px 4px;" />
      </label>
      <label class="gm-muted">d10:
        <input type="number" id="secRollD10" min="0" max="12" value="2" style="width:42px; padding:2px 4px;" />
      </label>
      <label class="gm-muted">d12:
        <input type="number" id="secRollD12" min="0" max="12" value="0" style="width:42px; padding:2px 4px;" />
      </label>
      <label class="gm-muted">Manter:
        <input type="number" id="secRollKeep" min="1" max="12" value="1" style="width:42px; padding:2px 4px;" />
      </label>
      <button type="button" id="btnExecSecretRoll" class="gm-btn gm-btn-gold" style="padding:4px 8px; font-size:0.75rem;">Rolar</button>
    </div>
    <div id="secRollResultBox" style="background:#fffdf8; border:1px solid #d5c5a8; border-radius:5px; padding:6px 8px; font-size:0.75rem; line-height:1.4;">
      ${lastSecretRoll ? `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
          <strong style="font-size:0.72rem;">${lastSecretRoll.at}</strong>
          <span class="gm-muted" style="font-size:0.69rem;">Mantidos: ${lastSecretRoll.selected.size}/${lastSecretRoll.keepCount}</span>
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:4px; margin-bottom:5px;">
          ${lastSecretRoll.dice.map((die, idx) => renderSecretDieButton(die, idx, lastSecretRoll.selected.has(idx))).join('')}
        </div>
        <div style="border-top:1px dashed #d5c5a8; padding-top:4px; display:flex; align-items:center; gap:10px; font-size:0.76rem; font-weight:700;">
          <span style="display:inline-flex; align-items:center; gap:3px; color:#2e7d32;">${totals.A} ${renderMiniSymbol('A')}</span>
          <span style="display:inline-flex; align-items:center; gap:3px; color:#2b5b84;">${totals.B} ${renderMiniSymbol('B')}</span>
          <span style="display:inline-flex; align-items:center; gap:3px; color:#b3392b;">${totals.C} ${renderMiniSymbol('C')}</span>
        </div>
      ` : '<span class="gm-muted">Apenas você vê estas rolagens.</span>'}
    </div>
  `;

  inspectorPanel.querySelectorAll('.btn-sec-die').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!lastSecretRoll) return;
      const idx = Number(btn.dataset.didx);
      if (lastSecretRoll.selected.has(idx)) {
        lastSecretRoll.selected.delete(idx);
      } else {
        lastSecretRoll.selected.add(idx);
        if (lastSecretRoll.selected.size > lastSecretRoll.keepCount) {
          const oldest = lastSecretRoll.selected.values().next().value;
          lastSecretRoll.selected.delete(oldest);
        }
      }
      renderMasterView(core);
    });
  });

  inspectorPanel.querySelector('#btnExecSecretRoll')?.addEventListener('click', () => {
    const d6Count = Math.max(0, Number(inspectorPanel.querySelector('#secRollD6')?.value) || 0);
    const d10Count = Math.max(0, Number(inspectorPanel.querySelector('#secRollD10')?.value) || 0);
    const d12Count = Math.max(0, Number(inspectorPanel.querySelector('#secRollD12')?.value) || 0);
    const keepCount = Math.max(1, Number(inspectorPanel.querySelector('#secRollKeep')?.value) || 1);

    const res = executeSecretRoll({ d6Count, d10Count, d12Count, keepCount });
    if (!res) return;
    lastSecretRoll = res;
    renderMasterView(core);
  });

  logPanel.innerHTML = `
    <div class="gm-panel-head" style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
      <h3 style="margin:0;">Registro</h3>
      ${core.state.logs.length ? `<button type="button" id="btnClearTableLogs" class="gm-btn gm-btn-red" style="padding:2px 7px; font-size:0.72rem;">Limpar</button>` : ''}
    </div>
    <ul style="list-style:none; padding:0; margin:0; display:flex; flex-direction:column; gap:5px; font-size:0.78rem;">
      ${core.state.logs.length ? core.state.logs.map(entry => `
        <li style="background:#fffdf8; border:1px solid #d5c5a8; border-radius:5px; padding:5px 7px;">${entry}</li>
      `).join('') : '<li class="gm-muted" style="font-size:0.76rem;">Nenhuma rolagem ou registro na mesa ainda.</li>'}
    </ul>ç
  `;

  logPanel.querySelector('#btnClearTableLogs')?.addEventListener('click', () => {
    core.clearTableLogs();
  });
}