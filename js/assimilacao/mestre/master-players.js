let cachedItemsData = null;

const FALLBACK_DATA = { pacotesIniciais: [], equipamentos: [], artefatos: [] };
const WATER_QUICK_ITEM = { name: 'Água', type: 'Recurso', slot: 'Corpo', slots: 1, scarcity: 1, quality: 3, quantity: 1, notes: 'Água para 1 dia' };
const FOOD_QUICK_ITEM = { name: 'Comida', type: 'Recurso', slot: 'Mochila', slots: 1, scarcity: 1, quality: 3, quantity: 1, notes: 'Comida para 1 dia' };
const QUALITY_LABELS = {
  0: '0 - Quebrado', 1: '1 - Defeituoso', 2: '2 - Comprometido', 3: '3 - Padrão',
  4: '4 - Reforçado', 5: '5 - Superior', 6: '6 - Obra-Prima'
};

const esc = (v = '') => String(v).replace(/[&<"]/g, m => ({ '&': '&amp;', '<': '&lt;', '"': '&quot;' }[m]));
const isWaterOrFood = (name = '') => /^(água|agua|comida)$/i.test(String(name).trim());
const stripStackSuffix = (title = '') => String(title || '').trim().replace(/\s+\d+\s*x$/i, '').trim();
const qtyOrOne = (v) => Math.max(1, Number(v) || 1);
const clamp0to6 = (v, fb) => Math.max(0, Math.min(6, Number.isFinite(Number(v)) ? Number(v) : fb));
const formatStackedTitle = (title = '', qty = 1) => `${stripStackSuffix(title) || 'Item'} ${qtyOrOne(qty)}x`;

function formatShortDayNote(name, notes, qty) {
  const base = stripStackSuffix(name);
  const days = qtyOrOne(qty);
  if (/^(água|agua)$/i.test(base)) return `Água para ${days} ${days === 1 ? 'dia' : 'dias'}`;
  if (/^comida$/i.test(base)) return `Comida para ${days} ${days === 1 ? 'dia' : 'dias'}`;
  return String(notes || '').trim();
}

async function getItemsData() {
  if (cachedItemsData) return cachedItemsData;
  try {
    const res = await fetch(new URL('/Sistemas/Assimilacao/data/itens.json', import.meta.url));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const cleanList = (arr) => Array.isArray(arr) ? arr.filter(it => !isWaterOrFood(it?.name)) : [];
    cachedItemsData = {
      pacotesIniciais: Array.isArray(json?.pacotesIniciais) ? json.pacotesIniciais : [],
      equipamentos: cleanList(json?.equipamentos),
      artefatos: cleanList(json?.artefatos)
    };
  } catch {
    cachedItemsData = FALLBACK_DATA;
  }
  return cachedItemsData;
}

function registerImageInMedia(core, entry) {
  const media = core.state.media ??= [];
  if (!entry?.src || media.some(m => m.id === entry.id)) return;
  media.unshift({ id: entry.id, title: entry.title, type: 'image', src: entry.src, sentTo: entry.recipientLabel || '' });
}

function buildItemPayload(itemData, qty, shortNote, extra = {}) {
  return {
    ...extra,
    name: formatStackedTitle(itemData.name, qty),
    quantity: qty,
    type: itemData.type || 'Equipamento',
    slot: itemData.slot || 'Mochila',
    slots: Number(itemData.slots ?? 1),
    scarcity: clamp0to6(itemData.scarcity, 0),
    quality: clamp0to6(itemData.quality, 3),
    desc: shortNote || 'Enviado pelo Mestre',
    notes: shortNote
  };
}

export async function renderPlayersTab(core, host) {
  const state = core.state;
  const players = state.players ??= [];
  const sentItems = state.sentItems ??= [];

  const data = await getItemsData();
  const catalog = [
    ...data.equipamentos.map(it => ({ ...it, category: 'Equipamento' })),
    ...data.artefatos.map(it => ({ ...it, category: 'Artefato' }))
  ];
  const packages = data.pacotesIniciais;

  const targetPlayer = players.find(p => p.id === (state.selectedPlayerId || players[0]?.id || '')) || players[0] || null;
  const tid = String(targetPlayer?.id || '').trim();
  const tname = String(targetPlayer?.name || '').trim().toLowerCase();

  const itemsForTarget = sentItems.filter(it => {
    const pid = String(it.targetPlayerId || it.playerId || '').trim();
    const pname = String(it.targetPlayerName || it.playerName || '').trim().toLowerCase();
    return (pid && tid && pid === tid) || (pname && tname && pname === tname);
  });

  host.innerHTML = `
    <div class="gm-card" style="margin-bottom:14px">
      <h2>Jogadores — Envio Organizado de Itens</h2>
      <p class="gm-muted">Escolha o destino, puxe itens de <code>data/itens.json</code> ou pacotes iniciais, e use os botões rápidos para enviar Água e Comida.</p>
      <div class="gm-form-row" style="justify-content:space-between">
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;flex:1">
          <select id="selTargetPlayer" style="min-width:160px">${players.length ? players.map(p => `<option value="${p.id}" ${targetPlayer && p.id === targetPlayer.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('') : '<option value="">Nenhum jogador na mesa</option>'}</select>
          <select id="selCatalogItem" style="flex:1;min-width:210px"><option value="">Catálogo: escolher item ou artefato...</option>${catalog.map((it, i) => `<option value="${i}">${esc(it.name)} (${it.category})</option>`).join('')}</select>
        </div>
        <div style="display:flex;gap:6px">
          <button type="button" id="btnQuickWater" class="gm-btn">+ Água</button>
          <button type="button" id="btnQuickFood" class="gm-btn">+ Comida</button>
        </div>
      </div>
      ${packages.length ? `<div class="gm-form-row"><select id="selInitialPackage" style="flex:1;min-width:220px"><option value="">Pacote inicial: escolher conjunto...</option>${packages.map((pkg, i) => `<option value="${i}">${esc(pkg.name)} (${(pkg.items || []).length} itens)</option>`).join('')}</select><button type="button" id="btnSendPackage" class="gm-btn">Enviar Pacote</button></div>` : ''}
      <div style="border-top:1px solid #d5c5a8;margin:10px 0;padding-top:10px">
        <div class="gm-form-row">
          <input type="text" id="inpItemName" placeholder="Nome do item..." style="flex:2;min-width:170px"/>
          <input type="number" id="inpItemQty" min="1" placeholder="Qtd." style="width:74px"/>
          <select id="selItemType"><option value="" disabled selected>Tipo...</option><option value="Equipamento">Equipamento</option><option value="Artefato">Artefato</option><option value="Recurso">Recurso</option></select>
          <select id="selItemSlot"><option value="" disabled selected>Local...</option><option value="Corpo">No Corpo</option><option value="Mochila">Na Mochila</option><option value="Reserva">Reserva</option></select>
        </div>
        <div class="gm-form-row">
          <input type="number" id="inpItemScarcity" min="0" max="6" placeholder="Esc. 0–6" style="width:92px"/>
          <select id="selItemQuality" style="min-width:165px"><option value="" disabled selected>Qualidade...</option>${Object.entries(QUALITY_LABELS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
          <input type="text" id="inpItemNotes" placeholder="Descrição, características ou observação..." style="flex:2;min-width:200px"/>
          <button type="button" id="btnSendItemToPlayer" class="gm-btn gm-btn-gold">Enviar Item</button>
          ${players.length > 1 ? '<button type="button" id="btnSendItemToAll" class="gm-btn">Enviar a Todos</button>' : ''}
        </div>
      </div>
    </div>

    <div class="gm-card" style="margin-bottom:14px">
      <h2>Enviar Imagem Anexada</h2>
      <p class="gm-muted">A imagem enviada vai para o jogador selecionado e também fica salva na aba <strong>Mídia</strong>.</p>
      <div class="gm-form-row" style="margin-bottom:0">
        <input type="text" id="inpImgTitle" placeholder="Título da imagem (ex: Pista no Muro)..." style="flex:2;min-width:180px"/>
        <input type="file" id="inpAttachedImage" accept="image/*" style="font-size:.78rem;max-width:230px"/>
        <button type="button" id="btnSendImageToPlayer" class="gm-btn gm-btn-gold">Enviar Imagem</button>
        ${players.length > 1 ? '<button type="button" id="btnSendImageToAll" class="gm-btn">Enviar a Todos</button>' : ''}
      </div>
    </div>

    <div class="gm-card">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px">
        <h2 style="margin:0">Enviados para — ${esc(targetPlayer?.name || 'Jogador')}</h2>
        <span class="gm-muted">${itemsForTarget.length} item(ns)</span>
      </div>
      <div class="gm-grid-2">
        ${itemsForTarget.length ? itemsForTarget.map(record => {
          const globalIdx = sentItems.findIndex(x => x.id === record.id);
          const v = record.item || record;
          const imgSrc = v.src || record.src;
          const isImage = (v.entryKind === 'image' || record.entryKind === 'image') && imgSrc;
          const qty = qtyOrOne(v.quantity ?? record.quantity);
          const baseName = stripStackSuffix(v.name || record.name || 'Item');
          const title = isImage ? (v.name || record.name || 'Imagem') : formatStackedTitle(baseName, qty);
          const qualityNum = v.quality ?? record.quality ?? 3;
          const notes = formatShortDayNote(baseName, v.notes || v.desc || record.notes || '', qty);
          const timeText = record.sentAt
            ? (typeof record.sentAt === 'number' ? `Enviado às ${new Date(record.sentAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : record.sentAt)
            : '';

          return `
            <div class="gm-subcard">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
                <div>
                  <span class="gm-muted" style="font-size:.72rem;text-transform:uppercase">${isImage ? 'Imagem' : `${esc(v.type || record.type || 'Equipamento')} • ${esc(v.slot || record.slot || 'Mochila')}`}</span>
                  <div style="font-weight:700;font-size:.92rem">${esc(title)}</div>
                </div>
                <button type="button" class="gm-btn gm-btn-red btn-remove-sent-item" data-gidx="${globalIdx}" title="Remover">×</button>
              </div>
              ${isImage
                ? `<img src="${imgSrc}" alt="${esc(title)}" class="gm-media-thumb" style="margin-top:8px;max-height:150px;object-fit:cover"/>`
                : `<div class="gm-muted" style="margin-top:5px;font-size:.78rem"><strong>Escassez:</strong> ${v.scarcity ?? record.scarcity ?? 0} • <strong>Qualidade:</strong> ${QUALITY_LABELS[qualityNum] || qualityNum} • <strong>Espaços:</strong> ${v.slots ?? record.slots ?? 1}</div>`}
              ${notes ? `<p style="margin:6px 0 4px;font-size:.82rem;line-height:1.4">${esc(notes)}</p>` : ''}
              <div class="gm-muted" style="font-size:.72rem">${esc(timeText)}</div>
            </div>`;
        }).join('') : '<p class="gm-muted">Nada enviado para este jogador ainda.</p>'}
      </div>
    </div>`;

  host.querySelector('#selTargetPlayer')?.addEventListener('change', (e) => {
    core.selectPlayer(e.target.value);
    renderPlayersTab(core, host);
  });

  host.querySelector('#selCatalogItem')?.addEventListener('change', (e) => {
    const entry = catalog[Number(e.target.value)];
    if (!entry) return;
    const traits = Array.isArray(entry.traits) && entry.traits.length ? `[${entry.traits.join(', ')}] ` : '';
    host.querySelector('#inpItemName').value = entry.name;
    host.querySelector('#inpItemQty').value = 1;
    host.querySelector('#selItemType').value = entry.category || 'Equipamento';
    host.querySelector('#selItemSlot').value = (entry.slots ?? 1) === 0 ? 'Corpo' : 'Mochila';
    host.querySelector('#inpItemScarcity').value = entry.scarcity ?? 1;
    host.querySelector('#selItemQuality').value = '3';
    host.querySelector('#inpItemNotes').value = `${traits}${entry.desc || ''}`.trim();
  });

  const sendDirectItem = (itemData, toAll = false) => {
    if (!players.length) return;
    const recipients = toAll ? players : (targetPlayer ? [targetPlayer] : []);
    const baseName = stripStackSuffix(itemData.name) || 'Item';
    const qty = qtyOrOne(itemData.quantity);
    const shortNote = formatShortDayNote(baseName, itemData.notes, qty);

    recipients.forEach((p) => {
      const existing = sentItems.find(rec => {
        const pid = String(rec.targetPlayerId || rec.playerId || '');
        const rItem = rec.item || rec;
        return pid === String(p.id) && stripStackSuffix(rItem.name).toLowerCase() === baseName.toLowerCase() && (rItem.entryKind || rec.entryKind) !== 'image';
      });

      if (existing) {
        const targetObj = existing.item || existing;
        const nextQty = qtyOrOne(targetObj.quantity) + qty;
        targetObj.quantity = nextQty;
        targetObj.name = formatStackedTitle(baseName, nextQty);
        targetObj.notes = formatShortDayNote(baseName, shortNote, nextQty);
        targetObj.desc = targetObj.notes || 'Enviado pelo Mestre';
        existing.sentAt = Date.now();
        core.sendItemToPlayer(buildItemPayload(itemData, qty, shortNote, { _skipMasterHistory: true }), p.id);
        return;
      }

      core.sendItemToPlayer(buildItemPayload(itemData, qty, shortNote), p.id);
    });

    core.save(false);
    renderPlayersTab(core, host);
  };

  host.querySelector('#btnQuickWater')?.addEventListener('click', () => sendDirectItem(WATER_QUICK_ITEM, false));
  host.querySelector('#btnQuickFood')?.addEventListener('click', () => sendDirectItem(FOOD_QUICK_ITEM, false));

  host.querySelector('#btnSendPackage')?.addEventListener('click', () => {
    const pkg = packages[Number(host.querySelector('#selInitialPackage')?.value)];
    if (!pkg || !targetPlayer) return;
    (pkg.items || []).forEach((itemName) => {
      const baseName = stripStackSuffix(itemName) || itemName;
      const matched = catalog.find(c => c.name.toLowerCase() === String(baseName).toLowerCase());
      const shortNote = formatShortDayNote(baseName, matched?.desc || `Parte do ${pkg.name}.`, 1);
      core.sendItemToPlayer(buildItemPayload({
        name: baseName,
        type: matched?.category || 'Equipamento',
        slot: (matched?.slots ?? 1) === 0 ? 'Corpo' : 'Mochila',
        slots: matched?.slots ?? 1,
        scarcity: matched?.scarcity ?? 1,
        quality: 3
      }, 1, shortNote), targetPlayer.id);
    });
    renderPlayersTab(core, host);
  });

  const readFormItem = () => {
    const nameEl = host.querySelector('#inpItemName');
    const name = nameEl.value.trim();
    if (!name) return (nameEl.focus(), null);
    const slotVal = host.querySelector('#selItemSlot').value || 'Mochila';
    const qualRaw = host.querySelector('#selItemQuality').value;
    return {
      name,
      quantity: qtyOrOne(host.querySelector('#inpItemQty').value),
      type: host.querySelector('#selItemType').value || 'Equipamento',
      slot: slotVal,
      slots: slotVal === 'Corpo' ? 0 : 1,
      scarcity: clamp0to6(host.querySelector('#inpItemScarcity').value, 1),
      quality: qualRaw !== '' ? clamp0to6(qualRaw, 3) : 3,
      notes: host.querySelector('#inpItemNotes').value.trim()
    };
  };

  host.querySelector('#btnSendItemToPlayer')?.addEventListener('click', () => { const d = readFormItem(); if (d) sendDirectItem(d, false); });
  host.querySelector('#btnSendItemToAll')?.addEventListener('click', () => { const d = readFormItem(); if (d) sendDirectItem(d, true); });

  const handleSendAttachedImage = (toAll = false) => {
    if (!players.length) return;
    const titleEl = host.querySelector('#inpImgTitle');
    const fileEl = host.querySelector('#inpAttachedImage');
    const file = fileEl?.files?.[0];
    if (!file) return fileEl?.focus();

    const title = (titleEl?.value || '').trim() || file.name;
    const id = `img-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const recipients = toAll ? players : (targetPlayer ? [targetPlayer] : []);
    const recipientLabel = toAll ? 'Todos os jogadores' : (targetPlayer?.name || 'Jogador');

    const reader = new FileReader();
    reader.onload = () => {
      const src = String(reader.result || '');
      if (!src) return;
      recipients.forEach((p, i) => core.sendItemToPlayer({
        id: `${id}-p-${i}`, entryKind: 'image', name: title, quantity: 1,
        type: 'Imagem / Pista', slot: 'Reserva', slots: 0, src,
        desc: 'Imagem enviada pelo Mestre', notes: 'Imagem enviada pelo Mestre'
      }, p.id));
      registerImageInMedia(core, { id, title, src, recipientLabel });
      core.save(false);
      renderPlayersTab(core, host);
    };
    reader.readAsDataURL(file);
  };

  host.querySelector('#btnSendImageToPlayer')?.addEventListener('click', () => handleSendAttachedImage(false));
  host.querySelector('#btnSendImageToAll')?.addEventListener('click', () => handleSendAttachedImage(true));

  host.querySelectorAll('.btn-remove-sent-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.gidx);
      if (idx >= 0) { sentItems.splice(idx, 1); core.save(false); renderPlayersTab(core, host); }
    });
  });
}