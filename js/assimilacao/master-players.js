let cachedItemsData = null;

const FALLBACK_DATA = {
  pacotesIniciais: [],
  equipamentos: [],
  artefatos: []
};

const WATER_QUICK_ITEM = {
  name: 'Água',
  type: 'Recurso',
  slot: 'Corpo',
  slots: 1,
  scarcity: 1,
  quality: 3,
  quantity: 1,
  notes: 'Recurso essencial de hidratação e sobrevivência; a falta semanal em consumo ativa Crise.'
};

const FOOD_QUICK_ITEM = {
  name: 'Comida',
  type: 'Recurso',
  slot: 'Mochila',
  slots: 1,
  scarcity: 1,
  quality: 3,
  quantity: 1,
  notes: 'Recurso essencial de alimentação e sobrevivência; a falta semanal em consumo ativa Crise.'
};

const QUALITY_LABELS = {
  0: '0 - Quebrado',
  1: '1 - Defeituoso',
  2: '2 - Comprometido',
  3: '3 - Padrão',
  4: '4 - Reforçado',
  5: '5 - Superior',
  6: '6 - Obra-Prima'
};

function isWaterOrFood(name = '') {
  return /^(água|agua|comida)$/i.test(String(name).trim());
}

async function getItemsData() {
  if (cachedItemsData) return cachedItemsData;
  try {
    const url = new URL('../../data/itens.json', import.meta.url);
    const res = await fetch(url);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const json = await res.json();
    cachedItemsData = {
      pacotesIniciais: Array.isArray(json?.pacotesIniciais) ? json.pacotesIniciais : [],
      equipamentos: Array.isArray(json?.equipamentos)
        ? json.equipamentos.filter(it => !isWaterOrFood(it?.name))
        : [],
      artefatos: Array.isArray(json?.artefatos)
        ? json.artefatos.filter(it => !isWaterOrFood(it?.name))
        : []
    };
  } catch (_) {
    cachedItemsData = FALLBACK_DATA;
  }
  return cachedItemsData;
}

function registerImageInMedia(core, entry) {
  core.state.media = Array.isArray(core.state.media) ? core.state.media : [];
  if (!entry?.src) return;
  if (core.state.media.some(m => m.id === entry.id)) return;

  core.state.media.unshift({
    id: entry.id,
    title: entry.title,
    type: 'image',
    src: entry.src,
    sentTo: entry.recipientLabel || ''
  });
}

export async function renderPlayersTab(core, host) {
  core.state.players = Array.isArray(core.state.players) ? core.state.players : [];
  core.state.sentItems = Array.isArray(core.state.sentItems) ? core.state.sentItems : [];

  const data = await getItemsData();
  const catalog = [
    ...data.equipamentos.map(it => ({ ...it, category: 'Equipamento' })),
    ...data.artefatos.map(it => ({ ...it, category: 'Artefato' }))
  ];
  const packages = data.pacotesIniciais || [];

  const players = core.state.players;
  const targetPlayerId = core.state.selectedPlayerId || players[0]?.id || '';
  const targetPlayer = players.find(p => p.id === targetPlayerId) || players[0] || null;
  const itemsForTarget = core.state.sentItems.filter(it => it.playerId === targetPlayer?.id);

  host.innerHTML = `
    <div class="gm-card" style="margin-bottom:14px;">
      <h2>Jogadores — Envio Organizado de Itens</h2>
      <p class="gm-muted">
        Escolha o destino, puxe itens de <code>data/itens-data.json</code> ou pacotes iniciais, e use os botões rápidos para enviar Água e Comida.
      </p>

      <div class="gm-form-row" style="justify-content:space-between;">
        <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center; flex:1;">
          <select id="selTargetPlayer" title="Jogador alvo" style="min-width:160px;">
            ${players.map(p => `<option value="${p.id}" ${targetPlayer && p.id === targetPlayer.id ? 'selected' : ''}>${p.name}</option>`).join('')}
          </select>

          <select id="selCatalogItem" title="Catálogo do sistema" style="flex:1; min-width:210px;">
            <option value="">Catálogo: escolher item ou artefato...</option>
            ${catalog.map((it, idx) => `<option value="${idx}">${it.name} (${it.category})</option>`).join('')}
          </select>
        </div>

        <div style="display:flex; gap:6px; align-items:center;">
          <button type="button" id="btnQuickWater" class="gm-btn">+ Água</button>
          <button type="button" id="btnQuickFood" class="gm-btn">+ Comida</button>
        </div>
      </div>

      ${packages.length ? `
        <div class="gm-form-row">
          <select id="selInitialPackage" title="Pacote inicial" style="flex:1; min-width:220px;">
            <option value="">Pacote inicial: escolher conjunto...</option>
            ${packages.map((pkg, idx) => `<option value="${idx}">${pkg.name} (${(pkg.items || []).length} itens)</option>`).join('')}
          </select>
          <button type="button" id="btnSendPackage" class="gm-btn">Enviar Pacote</button>
        </div>
      ` : ''}

      <div style="border-top:1px solid #d5c5a8; margin:10px 0; padding-top:10px;">
        <div class="gm-form-row">
          <input type="text" id="inpItemName" placeholder="Nome do item..." style="flex:2; min-width:170px;" />
          <input type="number" id="inpItemQty" min="1" placeholder="Qtd." title="Quantidade" style="width:74px;" />
          <select id="selItemType" title="Tipo do item">
            <option value="" disabled selected>Tipo...</option>
            <option value="Equipamento">Equipamento</option>
            <option value="Artefato">Artefato</option>
            <option value="Recurso">Recurso</option>
          </select>
          <select id="selItemSlot" title="Local de guarda">
            <option value="" disabled selected>Local...</option>
            <option value="Corpo">No Corpo</option>
            <option value="Mochila">Na Mochila</option>
            <option value="Reserva">Reserva</option>
          </select>
        </div>

        <div class="gm-form-row">
          <input type="number" id="inpItemScarcity" min="0" max="6" placeholder="Esc. 0–6" title="Escassez (0 a 6)" style="width:92px;" />
          <select id="selItemQuality" title="Qualidade (0 a 6)" style="min-width:165px;">
            <option value="" disabled selected>Qualidade...</option>
            ${Object.entries(QUALITY_LABELS).map(([lvl, lbl]) => (
              `<option value="${lvl}">${lbl}</option>`
            )).join('')}
          </select>
          <input type="text" id="inpItemNotes" placeholder="Descrição, características ou observação..." style="flex:2; min-width:200px;" />
          <button type="button" id="btnSendItemToPlayer" class="gm-btn gm-btn-gold">Enviar Item</button>
          ${players.length > 1 ? `<button type="button" id="btnSendItemToAll" class="gm-btn">Enviar a Todos</button>` : ''}
        </div>
      </div>
    </div>

    <div class="gm-card" style="margin-bottom:14px;">
      <h2>Enviar Imagem Anexada</h2>
      <p class="gm-muted">A imagem enviada vai para o jogador selecionado e também fica salva na aba <strong>Mídia</strong>.</p>
      <div class="gm-form-row" style="margin-bottom:0;">
        <input type="text" id="inpImgTitle" placeholder="Título da imagem (ex: Pista no Muro)..." style="flex:2; min-width:180px;" />
        <input type="file" id="inpAttachedImage" accept="image/*" style="font-size:0.78rem; max-width:230px;" />
        <button type="button" id="btnSendImageToPlayer" class="gm-btn gm-btn-gold">Enviar Imagem</button>
        ${players.length > 1 ? `<button type="button" id="btnSendImageToAll" class="gm-btn">Enviar a Todos</button>` : ''}
      </div>
    </div>

    <div class="gm-card">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
        <h2 style="margin:0;">Enviados para — ${targetPlayer ? targetPlayer.name : 'Jogador'}</h2>
        <span class="gm-muted">${itemsForTarget.length} item(ns)</span>
      </div>

      <div class="gm-grid-2">
        ${itemsForTarget.length ? itemsForTarget.map((item) => {
          const globalIdx = core.state.sentItems.findIndex(x => x.id === item.id);
          const isImage = item.entryKind === 'image' && item.src;

          return `
            <div class="gm-subcard">
              <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                <div>
                  <span class="gm-muted" style="font-size:0.72rem; text-transform:uppercase;">
                    ${isImage ? 'Imagem' : `${item.type} • ${item.slot}`}
                  </span>
                  <div style="font-weight:700; font-size:0.92rem;">
                    ${item.name} ${item.quantity > 1 ? `×${item.quantity}` : ''}
                  </div>
                </div>
                <button type="button" class="gm-btn gm-btn-red btn-remove-sent-item" data-gidx="${globalIdx}" title="Remover">×</button>
              </div>

              ${isImage ? `<img src="${item.src}" alt="${item.name}" class="gm-media-thumb" style="margin-top:8px; max-height:150px; object-fit:cover;" />` : `
                <div class="gm-muted" style="margin-top:5px; font-size:0.78rem;">
                  <strong>Escassez:</strong> ${item.scarcity ?? 0} • <strong>Qualidade:</strong> ${QUALITY_LABELS[item.quality ?? 3] || item.quality} • <strong>Espaços:</strong> ${item.slots ?? 1}
                </div>
              `}

              ${item.notes ? `<p style="margin:6px 0 4px; font-size:0.82rem; line-height:1.4;">${item.notes}</p>` : ''}
              <div class="gm-muted" style="font-size:0.72rem;">${item.sentAt || ''}</div>
            </div>
          `;
        }).join('') : '<p class="gm-muted">Nada enviado para este jogador ainda.</p>'}
      </div>
    </div>
  `;

  host.querySelector('#selTargetPlayer')?.addEventListener('change', (e) => {
    core.selectPlayer(e.target.value);
    renderPlayersTab(core, host);
  });

  host.querySelector('#selCatalogItem')?.addEventListener('change', (e) => {
    const entry = catalog[Number(e.target.value)];
    if (!entry) return;
    const traitText = Array.isArray(entry.traits) && entry.traits.length
      ? `[${entry.traits.join(', ')}] `
      : '';
    host.querySelector('#inpItemName').value = entry.name;
    host.querySelector('#inpItemQty').value = 1;
    host.querySelector('#selItemType').value = entry.category || 'Equipamento';
    host.querySelector('#selItemSlot').value = (entry.slots ?? 1) === 0 ? 'Corpo' : 'Mochila';
    host.querySelector('#inpItemScarcity').value = entry.scarcity ?? 1;
    host.querySelector('#selItemQuality').value = '3';
    host.querySelector('#inpItemNotes').value = `${traitText}${entry.desc || ''}`.trim();
  });

  const sendDirectItem = (itemData, toAll = false) => {
    if (!players.length) return;
    const now = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const baseId = `item-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const recipients = toAll ? players : (targetPlayer ? [targetPlayer] : []);

    recipients.forEach((p, idx) => {
      core.state.sentItems.unshift({
        id: `${baseId}-${idx}`,
        entryKind: 'item',
        playerId: p.id,
        playerName: p.name,
        name: itemData.name,
        quantity: Math.max(1, Number(itemData.quantity) || 1),
        type: itemData.type || 'Equipamento',
        slot: itemData.slot || 'Mochila',
        slots: Number(itemData.slots ?? 1),
        scarcity: Math.max(0, Math.min(6, Number(itemData.scarcity) || 0)),
        quality: Math.max(0, Math.min(6, Number(itemData.quality) ?? 3)),
        notes: itemData.notes || '',
        sentAt: `Enviado às ${now}`
      });
    });

    core.save();
    const label = toAll ? 'todos os jogadores' : (targetPlayer?.name || 'jogador');
    const qtySuffix = (Number(itemData.quantity) || 1) > 1 ? ` ×${itemData.quantity}` : '';
    core.addLog(`Item "${itemData.name}${qtySuffix}" enviado para ${label}.`);
    renderPlayersTab(core, host);
  };

  host.querySelector('#btnQuickWater')?.addEventListener('click', () => {
    sendDirectItem(WATER_QUICK_ITEM, false);
  });

  host.querySelector('#btnQuickFood')?.addEventListener('click', () => {
    sendDirectItem(FOOD_QUICK_ITEM, false);
  });

  host.querySelector('#btnSendPackage')?.addEventListener('click', () => {
    const pkg = packages[Number(host.querySelector('#selInitialPackage')?.value)];
    if (!pkg || !targetPlayer) return;
    const now = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

    (pkg.items || []).forEach((itemName, idx) => {
      const matched = catalog.find(c => c.name.toLowerCase() === String(itemName).toLowerCase());
      core.state.sentItems.unshift({
        id: `pkg-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        entryKind: 'item',
        playerId: targetPlayer.id,
        playerName: targetPlayer.name,
        name: itemName,
        quantity: 1,
        type: matched?.category || 'Equipamento',
        slot: (matched?.slots ?? 1) === 0 ? 'Corpo' : 'Mochila',
        slots: matched?.slots ?? 1,
        scarcity: matched?.scarcity ?? 1,
        quality: 3,
        notes: matched?.desc || `Parte do ${pkg.name}.`,
        sentAt: `Enviado (${pkg.name}) às ${now}`
      });
    });

    core.save();
    core.addLog(`Pacote "${pkg.name}" enviado para ${targetPlayer.name}.`);
    renderPlayersTab(core, host);
  });

  const readFormItem = () => {
    const nameEl = host.querySelector('#inpItemName');
    const name = nameEl.value.trim();
    if (!name) {
      nameEl.focus();
      return null;
    }
    const qtyVal = Number(host.querySelector('#inpItemQty').value);
    const typeVal = host.querySelector('#selItemType').value || 'Equipamento';
    const slotVal = host.querySelector('#selItemSlot').value || 'Mochila';
    const scarcityVal = Number(host.querySelector('#inpItemScarcity').value);
    const qualityVal = Number(host.querySelector('#selItemQuality').value);

    return {
      name,
      quantity: Math.max(1, Number.isFinite(qtyVal) && qtyVal > 0 ? qtyVal : 1),
      type: typeVal,
      slot: slotVal,
      slots: slotVal === 'Corpo' ? 0 : 1,
      scarcity: Math.max(0, Math.min(6, Number.isFinite(scarcityVal) ? scarcityVal : 1)),
      quality: Math.max(0, Math.min(6, Number.isFinite(qualityVal) && host.querySelector('#selItemQuality').value !== '' ? qualityVal : 3)),
      notes: host.querySelector('#inpItemNotes').value.trim()
    };
  };

  host.querySelector('#btnSendItemToPlayer')?.addEventListener('click', () => {
    const itemData = readFormItem();
    if (itemData) sendDirectItem(itemData, false);
  });

  host.querySelector('#btnSendItemToAll')?.addEventListener('click', () => {
    const itemData = readFormItem();
    if (itemData) sendDirectItem(itemData, true);
  });

  const handleSendAttachedImage = (toAll = false) => {
    if (!players.length) return;
    const titleEl = host.querySelector('#inpImgTitle');
    const fileEl = host.querySelector('#inpAttachedImage');
    const file = fileEl?.files?.[0];
    if (!file) {
      fileEl?.focus();
      return;
    }

    const title = (titleEl?.value || '').trim() || file.name;
    const id = `img-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const now = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const recipients = toAll ? players : (targetPlayer ? [targetPlayer] : []);
    const recipientLabel = toAll ? 'Todos os jogadores' : (targetPlayer?.name || 'Jogador');

    const reader = new FileReader();
    reader.onload = () => {
      const src = String(reader.result || '');
      if (!src) return;

      recipients.forEach((p, idx) => {
        core.state.sentItems.unshift({
          id: `${id}-p-${idx}`,
          entryKind: 'image',
          playerId: p.id,
          playerName: p.name,
          name: title,
          quantity: 1,
          src,
          sentAt: `Enviado às ${now}`
        });
      });

      registerImageInMedia(core, {
        id,
        title,
        src,
        recipientLabel
      });

      core.save();
      core.addLog(`Imagem "${title}" enviada para ${recipientLabel} e salva na Mídia.`);
      renderPlayersTab(core, host);
    };
    reader.readAsDataURL(file);
  };

  host.querySelector('#btnSendImageToPlayer')?.addEventListener('click', () => handleSendAttachedImage(false));
  host.querySelector('#btnSendImageToAll')?.addEventListener('click', () => handleSendAttachedImage(true));

  host.querySelectorAll('.btn-remove-sent-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.gidx);
      if (idx >= 0) {
        core.state.sentItems.splice(idx, 1);
        core.save();
        renderPlayersTab(core, host);
      }
    });
  });
}