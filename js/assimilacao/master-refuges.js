let cachedRegionsData = null;
let cachedNpcNames = null;

async function loadJson(relPath) {
  const url = new URL(relPath, import.meta.url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Falha ao carregar ${relPath}`);
  return res.json();
}

async function getRefugeData() {
  if (!cachedRegionsData) {
    cachedRegionsData = await loadJson('../../data/regioes.json');
  }
  if (!cachedNpcNames) {
    cachedNpcNames = await loadJson('../../data/nomes_npc.json');
  }
  return {
    regionsData: cachedRegionsData,
    npcNames: cachedNpcNames
  };
}

function drawRandomName(npcNames) {
  const firstList = npcNames?.first || ['Sobrevivente'];
  const lastList = npcNames?.last || ['Sem Nome'];
  const first = firstList[Math.floor(Math.random() * firstList.length)];
  const last = lastList[Math.floor(Math.random() * lastList.length)];
  return `${first} ${last}`;
}

function placeholderOptions(placeholder, labels = [], defaultIdx = null) {
  const head = `<option value="" disabled ${defaultIdx === null ? 'selected' : ''}>${placeholder}</option>`;
  const body = labels.map((label, idx) => (
    `<option value="${idx}" ${defaultIdx === idx ? 'selected' : ''}>${label}</option>`
  )).join('');
  return head + body;
}

function valuePlaceholderOptions(placeholder, values = []) {
  const head = `<option value="" disabled selected>${placeholder}</option>`;
  const body = values.map(val => `<option value="${val}">${val}</option>`).join('');
  return head + body;
}

export async function renderRefugesTab(core, host) {
  core.state.regions = Array.isArray(core.state.regions) ? core.state.regions : [];
  core.state.refuges = Array.isArray(core.state.refuges) ? core.state.refuges : [];
  core.state.npcs = Array.isArray(core.state.npcs) ? core.state.npcs : [];

  let loaded;
  try {
    loaded = await getRefugeData();
  } catch (err) {
    host.innerHTML = `<div class="gm-card"><p class="gm-muted">Erro ao carregar dados em <code>data/</code>: ${err.message}</p></div>`;
    return;
  }

  const { biomes, levels } = loaded.regionsData;
  const { npcNames } = loaded;
  const { regions, refuges, npcs } = core.state;

  host.innerHTML = `
    <div class="gm-card" style="margin-bottom:14px;">
      <h2>Regiões</h2>
      <div class="gm-form-row">
        <input type="text" id="inpRegName" placeholder="Nome da região" style="flex:2; min-width:160px;" />
        <select id="selRegBiome" title="Bioma da região">
          ${valuePlaceholderOptions('Bioma...', biomes)}
        </select>
        <select id="selRegSize" title="Tamanho da região">
          ${placeholderOptions('Tamanho...', levels.size)}
        </select>
        <select id="selRegDanger" title="Nível de Perigo">
          ${placeholderOptions('Perigo...', levels.danger)}
        </select>
      </div>
      <div class="gm-form-row">
        <select id="selRegHabitation" title="Nível de Habitação">
          ${placeholderOptions('Habitação...', levels.habitation)}
        </select>
        <input type="number" id="inpRegNatRes" min="0" max="6" placeholder="Rec. Naturais (0-6)" title="Nível de Recursos Naturais (0 a 6)" style="width:145px;" />
        <input type="text" id="inpRegNatList" placeholder="Recursos fartos (ex: Água, Madeira)" style="flex:1; min-width:150px;" />
        <select id="selRegContam" title="Nível de Contaminação">
          ${placeholderOptions('Contaminação...', levels.contamination)}
        </select>
        <select id="selRegTravel" title="Nível de Deslocamento">
          ${placeholderOptions('Deslocamento...', levels.travel)}
        </select>
      </div>
      <div class="gm-form-row">
        <input type="text" id="inpRegLandmarks" placeholder="Marcos geográficos (pontos de interesse / ruínas / rotas)" style="flex:1; min-width:220px;" />
        <button type="button" id="btnCreateRegion" class="gm-btn gm-btn-gold">+ Região</button>
      </div>

      <div class="gm-grid-2">
        ${regions.length ? regions.map((reg, idx) => {
          const linkedRefs = refuges.filter(r => r.regionId === reg.id);
          return `
            <div class="gm-subcard">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                <strong>${reg.name} <span class="gm-muted">(${reg.biome})</span></strong>
                <button type="button" class="gm-btn gm-btn-red btn-rm-region" data-idx="${idx}">×</button>
              </div>
              <div class="gm-muted" style="margin-top:6px; line-height:1.45;">
                <strong>Tamanho:</strong> ${levels.size[reg.size] || reg.size}<br/>
                <strong>Perigo:</strong> ${levels.danger[reg.danger] || reg.danger} • <strong>Habitação:</strong> ${levels.habitation[reg.habitation] || reg.habitation}<br/>
                <strong>Rec. Naturais (${reg.natResLvl ?? 0}):</strong> ${reg.natResources || '—'}<br/>
                <strong>Contaminação:</strong> ${levels.contamination[reg.contamination] || reg.contamination} • <strong>Deslocamento:</strong> ${levels.travel[reg.travel] ?? reg.travel}<br/>
                <strong>Marcos:</strong> ${reg.landmarks || '—'}
              </div>
              <div style="margin-top:8px; font-size:0.8rem;">
                <strong>Refúgios na região (${linkedRefs.length}):</strong>
                ${linkedRefs.length ? linkedRefs.map(r => r.name).join(', ') : 'Nenhum'}
              </div>
            </div>
          `;
        }).join('') : '<p class="gm-muted">Nenhuma região cadastrada ainda.</p>'}
      </div>
    </div>

    <div class="gm-card" style="margin-bottom:14px;">
      <h2>Refúgios</h2>
      <div class="gm-form-row">
        <input type="text" id="inpRefName" placeholder="Nome do refúgio" style="flex:2; min-width:160px;" />
        <select id="selRefRegion" title="Região do refúgio" style="min-width:155px;">
          <option value="">Região (opcional)...</option>
          ${regions.map(reg => `<option value="${reg.id}">${reg.name} (${reg.biome})</option>`).join('')}
        </select>
        <input type="number" id="inpRefPopCur" min="0" placeholder="Pop. atual" title="População atual (níveis)" style="width:105px;" />
        <span class="gm-muted">/</span>
        <input type="number" id="inpRefPopMax" min="0" placeholder="Pop. máx" title="População máxima antes da Crise" style="width:105px;" />
      </div>
      <div class="gm-form-row">
        <input type="number" id="inpRefResCur" min="0" placeholder="Res. atual" title="Reservas atuais" style="width:105px;" />
        <span class="gm-muted">/</span>
        <input type="number" id="inpRefResMax" min="0" placeholder="Res. máx" title="Capacidade máxima de Reservas" style="width:105px;" />
        <input type="text" id="inpRefStock" placeholder="Estoque especificado (ex: Água 3, Alimento 2, Munição 2)" style="flex:2; min-width:190px;" />
        <input type="number" id="inpRefMob" min="0" placeholder="Mobilidade" title="Nível de Mobilidade" style="width:105px;" />
        <input type="number" id="inpRefDef" min="0" placeholder="Defesa" title="Nível de Defesa" style="width:95px;" />
      </div>
      <div class="gm-form-row">
        <select id="selRefMorale" title="Nível de Moral">
          ${placeholderOptions('Moral...', levels.morale)}
        </select>
        <select id="selRefBelligerence" title="Nível de Beligerância">
          ${placeholderOptions('Beligerância...', levels.belligerence)}
        </select>
        <input type="text" id="inpRefTransportNotes" placeholder="Transporte / estruturas (ex: 2 cavalos, muro de madeira)" style="flex:1; min-width:180px;" />
        <button type="button" id="btnCreateRefuge" class="gm-btn gm-btn-gold">+ Refúgio</button>
      </div>

      <div class="gm-grid-2">
        ${refuges.length ? refuges.map((ref, idx) => {
          const reg = regions.find(rg => rg.id === ref.regionId);
          const linkedNpcs = npcs.filter(n => n.refugeId === ref.id);
          return `
            <div class="gm-subcard">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                <strong>${ref.name}</strong>
                <button type="button" class="gm-btn gm-btn-red btn-rm-refuge" data-idx="${idx}">×</button>
              </div>
              <div class="gm-muted" style="margin-top:6px; line-height:1.45;">
                <strong>Região:</strong> ${reg ? `${reg.name} (${reg.biome})` : 'Sem região'}<br/>
                <strong>População:</strong> ${ref.popCur ?? 0}/${ref.popMax ?? 0} (~${(ref.popCur || 0) * 10} hab.)<br/>
                <strong>Reservas:</strong> ${ref.resCur ?? 0}/${ref.resMax ?? 0} — <em>${ref.stock || 'Não especificado'}</em><br/>
                <strong>Mobilidade:</strong> Nv ${ref.mobility ?? 0} (~${(ref.mobility || 0) * 10} transp.) • <strong>Defesa:</strong> Nv ${ref.defense ?? 0}<br/>
                <strong>Moral:</strong> ${levels.morale[ref.morale] ?? ref.morale} • <strong>Beligerância:</strong> ${levels.belligerence[ref.belligerence] ?? ref.belligerence}<br/>
                <strong>Notas/Transporte:</strong> ${ref.transportNotes || '—'}
              </div>
              <div style="margin-top:8px; font-size:0.8rem;">
                <strong>NPCs associados (${linkedNpcs.length}):</strong>
                ${linkedNpcs.length ? linkedNpcs.map(n => n.name).join(', ') : 'Nenhum'}
              </div>
            </div>
          `;
        }).join('') : '<p class="gm-muted">Nenhum refúgio cadastrado ainda.</p>'}
      </div>
    </div>

    <div class="gm-card">
      <h2>NPCs & Gerador de Nomes</h2>
      <div class="gm-form-row">
        <input type="text" id="inpNpcName" placeholder="Nome do NPC" style="flex:2; min-width:160px;" />
        <button type="button" id="btnGenNpcName" class="gm-btn">Gerar Nome</button>
        <input type="text" id="inpNpcRole" placeholder="Papel / observação" style="flex:1; min-width:140px;" />
        <select id="selNpcRefuge" title="Refúgio do NPC" style="min-width:160px;">
          <option value="">Refúgio (opcional)...</option>
          ${refuges.map(r => `<option value="${r.id}">${r.name}</option>`).join('')}
        </select>
        <button type="button" id="btnCreateNpc" class="gm-btn gm-btn-gold">+ NPC</button>
      </div>

      <div class="gm-form-row">
        <textarea id="txtImportNpcs" rows="2" placeholder="Escreva ou cole nomes de NPCs (um por linha ou separados por vírgula) para importar no refúgio selecionado..." style="flex:1; min-width:220px;"></textarea>
        <button type="button" id="btnImportNpcs" class="gm-btn">Importar Nomes</button>
      </div>

      <div class="gm-grid-2">
        ${npcs.length ? npcs.map((npc, idx) => {
          const ref = refuges.find(r => r.id === npc.refugeId);
          return `
            <div class="gm-subcard">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                <strong>${npc.name}</strong>
                <button type="button" class="gm-btn gm-btn-red btn-rm-npc" data-idx="${idx}">×</button>
              </div>
              ${npc.role ? `<div class="gm-muted" style="margin-top:4px;"><strong>Papel:</strong> ${npc.role}</div>` : ''}
              <div style="margin-top:6px; display:flex; align-items:center; gap:6px; flex-wrap:wrap; font-size:0.8rem;">
                <span><strong>Refúgio:</strong></span>
                <select class="sel-reassign-npc" data-idx="${idx}">
                  <option value="">Sem refúgio</option>
                  ${refuges.map(r => `<option value="${r.id}" ${r.id === npc.refugeId ? 'selected' : ''}>${r.name}</option>`).join('')}
                </select>
                ${ref ? `<span class="gm-muted">(${ref.name})</span>` : ''}
              </div>
            </div>
          `;
        }).join('') : '<p class="gm-muted">Nenhum NPC cadastrado ainda.</p>'}
      </div>
    </div>
  `;

  host.querySelector('#btnCreateRegion')?.addEventListener('click', () => {
    const nameEl = host.querySelector('#inpRegName');
    const name = nameEl.value.trim();
    if (!name) return nameEl.focus();

    const biomeVal = host.querySelector('#selRegBiome').value || biomes[0] || 'Urbano';
    const sizeVal = host.querySelector('#selRegSize').value;
    const dangerVal = host.querySelector('#selRegDanger').value;
    const habVal = host.querySelector('#selRegHabitation').value;
    const contamVal = host.querySelector('#selRegContam').value;
    const travelVal = host.querySelector('#selRegTravel').value;

    regions.push({
      id: `reg-${Date.now()}`,
      name,
      biome: biomeVal,
      size: sizeVal === '' ? 2 : Number(sizeVal),
      danger: dangerVal === '' ? 1 : Number(dangerVal),
      habitation: habVal === '' ? 1 : Number(habVal),
      natResLvl: Number(host.querySelector('#inpRegNatRes').value) || 0,
      natResources: host.querySelector('#inpRegNatList').value.trim(),
      contamination: contamVal === '' ? 1 : Number(contamVal),
      travel: travelVal === '' ? 3 : Number(travelVal),
      landmarks: host.querySelector('#inpRegLandmarks').value.trim()
    });

    core.save();
    core.addLog(`Região "${name}" criada.`);
    renderRefugesTab(core, host);
  });

  host.querySelectorAll('.btn-rm-region').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.idx);
      const removed = regions[idx];
      regions.splice(idx, 1);
      refuges.forEach(r => {
        if (removed && r.regionId === removed.id) r.regionId = '';
      });
      core.save();
      renderRefugesTab(core, host);
    });
  });

  host.querySelector('#btnCreateRefuge')?.addEventListener('click', () => {
    const nameEl = host.querySelector('#inpRefName');
    const name = nameEl.value.trim();
    if (!name) return nameEl.focus();

    const moraleVal = host.querySelector('#selRefMorale').value;
    const bellVal = host.querySelector('#selRefBelligerence').value;

    refuges.push({
      id: `ref-${Date.now()}`,
      name,
      regionId: host.querySelector('#selRefRegion').value,
      popCur: Number(host.querySelector('#inpRefPopCur').value) || 0,
      popMax: Number(host.querySelector('#inpRefPopMax').value) || 0,
      resCur: Number(host.querySelector('#inpRefResCur').value) || 0,
      resMax: Number(host.querySelector('#inpRefResMax').value) || 0,
      stock: host.querySelector('#inpRefStock').value.trim(),
      mobility: Number(host.querySelector('#inpRefMob').value) || 0,
      defense: Number(host.querySelector('#inpRefDef').value) || 0,
      morale: moraleVal === '' ? 3 : Number(moraleVal),
      belligerence: bellVal === '' ? 0 : Number(bellVal),
      transportNotes: host.querySelector('#inpRefTransportNotes').value.trim()
    });

    core.save();
    core.addLog(`Refúgio "${name}" adicionado.`);
    renderRefugesTab(core, host);
  });

  host.querySelectorAll('.btn-rm-refuge').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.idx);
      const removed = refuges[idx];
      refuges.splice(idx, 1);
      npcs.forEach(n => {
        if (removed && n.refugeId === removed.id) n.refugeId = '';
      });
      core.save();
      renderRefugesTab(core, host);
    });
  });

  host.querySelector('#btnGenNpcName')?.addEventListener('click', () => {
    host.querySelector('#inpNpcName').value = drawRandomName(npcNames);
  });

  host.querySelector('#btnCreateNpc')?.addEventListener('click', () => {
    const nameEl = host.querySelector('#inpNpcName');
    const name = nameEl.value.trim();
    if (!name) return nameEl.focus();

    const refugeId = host.querySelector('#selNpcRefuge').value;
    npcs.push({
      id: `npc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      role: host.querySelector('#inpNpcRole').value.trim(),
      refugeId
    });

    core.save();
    core.addLog(`NPC "${name}" criado.`);
    renderRefugesTab(core, host);
  });

  host.querySelector('#btnImportNpcs')?.addEventListener('click', () => {
    const bulkEl = host.querySelector('#txtImportNpcs');
    const refugeId = host.querySelector('#selNpcRefuge').value;
    const role = host.querySelector('#inpNpcRole').value.trim();
    const list = bulkEl.value
      .split(/[\n,]+/)
      .map(item => item.trim())
      .filter(Boolean);

    if (!list.length) return bulkEl.focus();

    list.forEach(name => {
      npcs.push({
        id: `npc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        role,
        refugeId
      });
    });

    core.save();
    core.addLog(`${list.length} NPC(s) importado(s).`);
    renderRefugesTab(core, host);
  });

  host.querySelectorAll('.sel-reassign-npc').forEach(sel => {
    sel.addEventListener('change', () => {
      const npc = npcs[Number(sel.dataset.idx)];
      if (!npc) return;
      npc.refugeId = sel.value;
      core.save();
      renderRefugesTab(core, host);
    });
  });

  host.querySelectorAll('.btn-rm-npc').forEach(btn => {
    btn.addEventListener('click', () => {
      npcs.splice(Number(btn.dataset.idx), 1);
      core.save();
      renderRefugesTab(core, host);
    });
  });
}