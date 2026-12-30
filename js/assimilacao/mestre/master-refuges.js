let cachedRegionsData = null;
let cachedNpcNames = null;

const esc = (v = '') => String(v).replace(/[&<"]/g, m => ({ '&': '&amp;', '<': '&lt;', '"': '&quot;' }[m]));
const uid = (p) => `${p}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const numOr = (v, fb) => (v === '' || v === null || v === undefined ? fb : (Number(v) || 0));

async function loadJson(relPath) {
  const res = await fetch(new URL(relPath, import.meta.url));
  if (!res.ok) throw new Error(`Falha ao carregar ${relPath}`);
  return res.json();
}

async function getRefugeData() {
  const [regionsData, npcNames] = await Promise.all([
    cachedRegionsData ? Promise.resolve(cachedRegionsData) : loadJson('../../../data/regioes.json'),
    cachedNpcNames ? Promise.resolve(cachedNpcNames) : loadJson('../../../data/nomes_npc.json')
  ]);
  cachedRegionsData = regionsData;
  cachedNpcNames = npcNames;
  return { regionsData, npcNames };
}

function drawRandomName(npcNames) {
  const firstList = npcNames?.first || ['Sobrevivente'];
  const lastList = npcNames?.last || ['Sem Nome'];
  return `${firstList[Math.floor(Math.random() * firstList.length)]} ${lastList[Math.floor(Math.random() * lastList.length)]}`;
}

function placeholderOptions(placeholder, labels = [], defaultIdx = null) {
  const head = `<option value="" disabled ${defaultIdx === null ? 'selected' : ''}>${esc(placeholder)}</option>`;
  const body = labels.map((label, i) => `<option value="${i}" ${defaultIdx === i ? 'selected' : ''}>${esc(label)}</option>`).join('');
  return head + body;
}

function valuePlaceholderOptions(placeholder, values = []) {
  const head = `<option value="" disabled selected>${esc(placeholder)}</option>`;
  const body = values.map(val => `<option value="${esc(val)}">${esc(val)}</option>`).join('');
  return head + body;
}

export async function renderRefugesTab(core, host) {
  const state = core.state;
  const regions = state.regions ??= [];
  const refuges = state.refuges ??= [];
  const npcs = state.npcs ??= [];

  let loaded;
  try {
    loaded = await getRefugeData();
  } catch (err) {
    host.innerHTML = `<div class="gm-card"><p class="gm-muted">Erro ao carregar dados em <code>data/</code>: ${esc(err.message)}</p></div>`;
    return;
  }

  const { biomes, levels } = loaded.regionsData;
  const { npcNames } = loaded;
  const rerender = () => renderRefugesTab(core, host);

  host.innerHTML = `
    <div class="gm-card" style="margin-bottom:14px">
      <h2>Regiões</h2>
      <div class="gm-form-row">
        <input type="text" id="inpRegName" placeholder="Nome da região" style="flex:2;min-width:160px"/>
        <select id="selRegBiome">${valuePlaceholderOptions('Bioma...', biomes)}</select>
        <select id="selRegSize">${placeholderOptions('Tamanho...', levels.size)}</select>
        <select id="selRegDanger">${placeholderOptions('Perigo...', levels.danger)}</select>
      </div>
      <div class="gm-form-row">
        <select id="selRegHabitation">${placeholderOptions('Habitação...', levels.habitation)}</select>
        <input type="number" id="inpRegNatRes" min="0" max="6" placeholder="Rec. Naturais (0-6)" style="width:145px"/>
        <input type="text" id="inpRegNatList" placeholder="Recursos fartos (ex: Água, Madeira)" style="flex:1;min-width:150px"/>
        <select id="selRegContam">${placeholderOptions('Contaminação...', levels.contamination)}</select>
        <select id="selRegTravel">${placeholderOptions('Deslocamento...', levels.travel)}</select>
      </div>
      <div class="gm-form-row">
        <input type="text" id="inpRegLandmarks" placeholder="Marcos geográficos (pontos de interesse / ruínas / rotas)" style="flex:1;min-width:220px"/>
        <button type="button" id="btnCreateRegion" class="gm-btn gm-btn-gold">+ Região</button>
      </div>
      <div class="gm-grid-2" id="gmRegionsGrid">
        ${regions.length ? regions.map((reg, idx) => {
          const linkedRefs = refuges.filter(r => r.regionId === reg.id);
          return `
            <div class="gm-subcard">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
                <strong>${esc(reg.name)} <span class="gm-muted">(${esc(reg.biome)})</span></strong>
                <button type="button" class="gm-btn gm-btn-red btn-rm-region" data-idx="${idx}">×</button>
              </div>
              <div class="gm-muted" style="margin-top:6px;line-height:1.45">
                <strong>Tamanho:</strong> ${esc(levels.size[reg.size] ?? reg.size)}<br/>
                <strong>Perigo:</strong> ${esc(levels.danger[reg.danger] ?? reg.danger)} • <strong>Habitação:</strong> ${esc(levels.habitation[reg.habitation] ?? reg.habitation)}<br/>
                <strong>Rec. Naturais (${reg.natResLvl ?? 0}):</strong> ${esc(reg.natResources || '—')}<br/>
                <strong>Contaminação:</strong> ${esc(levels.contamination[reg.contamination] ?? reg.contamination)} • <strong>Deslocamento:</strong> ${esc(levels.travel[reg.travel] ?? reg.travel)}<br/>
                <strong>Marcos:</strong> ${esc(reg.landmarks || '—')}
              </div>
              <div style="margin-top:8px;font-size:.8rem">
                <strong>Refúgios na região (${linkedRefs.length}):</strong>
                ${linkedRefs.length ? linkedRefs.map(r => esc(r.name)).join(', ') : 'Nenhum'}
              </div>
            </div>`;
        }).join('') : '<p class="gm-muted">Nenhuma região cadastrada ainda.</p>'}
      </div>
    </div>

    <div class="gm-card" style="margin-bottom:14px">
      <h2>Refúgios</h2>
      <div class="gm-form-row">
        <input type="text" id="inpRefName" placeholder="Nome do refúgio" style="flex:2;min-width:160px"/>
        <select id="selRefRegion" style="min-width:155px"><option value="">Região (opcional)...</option>${regions.map(reg => `<option value="${esc(reg.id)}">${esc(reg.name)} (${esc(reg.biome)})</option>`).join('')}</select>
        <input type="number" id="inpRefPopCur" min="0" placeholder="Pop. atual" style="width:105px"/><span class="gm-muted">/</span>
        <input type="number" id="inpRefPopMax" min="0" placeholder="Pop. máx" style="width:105px"/>
      </div>
      <div class="gm-form-row">
        <input type="number" id="inpRefResCur" min="0" placeholder="Res. atual" style="width:105px"/><span class="gm-muted">/</span>
        <input type="number" id="inpRefResMax" min="0" placeholder="Res. máx" style="width:105px"/>
        <input type="text" id="inpRefStock" placeholder="Estoque especificado (ex: Água 3, Alimento 2, Munição 2)" style="flex:2;min-width:190px"/>
        <input type="number" id="inpRefMob" min="0" placeholder="Mobilidade" style="width:105px"/>
        <input type="number" id="inpRefDef" min="0" placeholder="Defesa" style="width:95px"/>
      </div>
      <div class="gm-form-row">
        <select id="selRefMorale">${placeholderOptions('Moral...', levels.morale)}</select>
        <select id="selRefBelligerence">${placeholderOptions('Beligerância...', levels.belligerence)}</select>
        <input type="text" id="inpRefTransportNotes" placeholder="Transporte / estruturas (ex: 2 cavalos, muro de madeira)" style="flex:1;min-width:180px"/>
        <button type="button" id="btnCreateRefuge" class="gm-btn gm-btn-gold">+ Refúgio</button>
      </div>
      <div class="gm-grid-2" id="gmRefugesGrid">
        ${refuges.length ? refuges.map((ref, idx) => {
          const reg = regions.find(rg => rg.id === ref.regionId);
          const linkedNpcs = npcs.filter(n => n.refugeId === ref.id);
          return `
            <div class="gm-subcard">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
                <strong>${esc(ref.name)}</strong>
                <button type="button" class="gm-btn gm-btn-red btn-rm-refuge" data-idx="${idx}">×</button>
              </div>
              <div class="gm-muted" style="margin-top:6px;line-height:1.45">
                <strong>Região:</strong> ${reg ? `${esc(reg.name)} (${esc(reg.biome)})` : 'Sem região'}<br/>
                <strong>População:</strong> ${ref.popCur ?? 0}/${ref.popMax ?? 0} (~${(ref.popCur || 0) * 10} hab.)<br/>
                <strong>Reservas:</strong> ${ref.resCur ?? 0}/${ref.resMax ?? 0} — <em>${esc(ref.stock || 'Não especificado')}</em><br/>
                <strong>Mobilidade:</strong> Nv ${ref.mobility ?? 0} (~${(ref.mobility || 0) * 10} transp.) • <strong>Defesa:</strong> Nv ${ref.defense ?? 0}<br/>
                <strong>Moral:</strong> ${esc(levels.morale[ref.morale] ?? ref.morale)} • <strong>Beligerância:</strong> ${esc(levels.belligerence[ref.belligerence] ?? ref.belligerence)}<br/>
                <strong>Notas/Transporte:</strong> ${esc(ref.transportNotes || '—')}
              </div>
              <div style="margin-top:8px;font-size:.8rem">
                <strong>NPCs associados (${linkedNpcs.length}):</strong>
                ${linkedNpcs.length ? linkedNpcs.map(n => esc(n.name)).join(', ') : 'Nenhum'}
              </div>
            </div>`;
        }).join('') : '<p class="gm-muted">Nenhum refúgio cadastrado ainda.</p>'}
      </div>
    </div>

    <div class="gm-card">
      <h2>NPCs & Gerador de Nomes</h2>
      <div class="gm-form-row">
        <input type="text" id="inpNpcName" placeholder="Nome do NPC" style="flex:2;min-width:160px"/>
        <button type="button" id="btnGenNpcName" class="gm-btn">Gerar Nome</button>
        <input type="text" id="inpNpcRole" placeholder="Papel / observação" style="flex:1;min-width:140px"/>
        <select id="selNpcRefuge" style="min-width:160px"><option value="">Refúgio (opcional)...</option>${refuges.map(r => `<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('')}</select>
        <button type="button" id="btnCreateNpc" class="gm-btn gm-btn-gold">+ NPC</button>
      </div>
      <div class="gm-form-row">
        <textarea id="txtImportNpcs" rows="2" placeholder="Escreva ou cole nomes de NPCs (um por linha ou separados por vírgula) para importar no refúgio selecionado..." style="flex:1;min-width:220px"></textarea>
        <button type="button" id="btnImportNpcs" class="gm-btn">Importar Nomes</button>
      </div>
      <div class="gm-grid-2" id="gmNpcsGrid">
        ${npcs.length ? npcs.map((npc, idx) => {
          const ref = refuges.find(r => r.id === npc.refugeId);
          return `
            <div class="gm-subcard">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
                <strong>${esc(npc.name)}</strong>
                <button type="button" class="gm-btn gm-btn-red btn-rm-npc" data-idx="${idx}">×</button>
              </div>
              ${npc.role ? `<div class="gm-muted" style="margin-top:4px"><strong>Papel:</strong> ${esc(npc.role)}</div>` : ''}
              <div style="margin-top:6px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:.8rem">
                <span><strong>Refúgio:</strong></span>
                <select class="sel-reassign-npc" data-idx="${idx}">
                  <option value="">Sem refúgio</option>
                  ${refuges.map(r => `<option value="${esc(r.id)}" ${r.id === npc.refugeId ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}
                </select>
                ${ref ? `<span class="gm-muted">(${esc(ref.name)})</span>` : ''}
              </div>
            </div>`;
        }).join('') : '<p class="gm-muted">Nenhum NPC cadastrado ainda.</p>'}
      </div>
    </div>`;

  const saveAndRender = (msg) => {
    core.save();
    if (msg) core.addLog(msg);
    rerender();
  };

  host.querySelector('#btnCreateRegion')?.addEventListener('click', () => {
    const nameEl = host.querySelector('#inpRegName');
    const name = nameEl.value.trim();
    if (!name) return nameEl.focus();

    regions.push({
      id: uid('reg'),
      name,
      biome: host.querySelector('#selRegBiome').value || biomes[0] || 'Urbano',
      size: numOr(host.querySelector('#selRegSize').value, 2),
      danger: numOr(host.querySelector('#selRegDanger').value, 1),
      habitation: numOr(host.querySelector('#selRegHabitation').value, 1),
      natResLvl: Number(host.querySelector('#inpRegNatRes').value) || 0,
      natResources: host.querySelector('#inpRegNatList').value.trim(),
      contamination: numOr(host.querySelector('#selRegContam').value, 1),
      travel: numOr(host.querySelector('#selRegTravel').value, 3),
      landmarks: host.querySelector('#inpRegLandmarks').value.trim()
    });
    saveAndRender(`Região "${name}" criada.`);
  });

  host.querySelector('#gmRegionsGrid')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.btn-rm-region');
    if (!btn) return;
    const [removed] = regions.splice(Number(btn.dataset.idx), 1);
    if (removed) refuges.forEach(r => { if (r.regionId === removed.id) r.regionId = ''; });
    saveAndRender();
  });

  host.querySelector('#btnCreateRefuge')?.addEventListener('click', () => {
    const nameEl = host.querySelector('#inpRefName');
    const name = nameEl.value.trim();
    if (!name) return nameEl.focus();

    refuges.push({
      id: uid('ref'),
      name,
      regionId: host.querySelector('#selRefRegion').value,
      popCur: Number(host.querySelector('#inpRefPopCur').value) || 0,
      popMax: Number(host.querySelector('#inpRefPopMax').value) || 0,
      resCur: Number(host.querySelector('#inpRefResCur').value) || 0,
      resMax: Number(host.querySelector('#inpRefResMax').value) || 0,
      stock: host.querySelector('#inpRefStock').value.trim(),
      mobility: Number(host.querySelector('#inpRefMob').value) || 0,
      defense: Number(host.querySelector('#inpRefDef').value) || 0,
      morale: numOr(host.querySelector('#selRefMorale').value, 3),
      belligerence: numOr(host.querySelector('#selRefBelligerence').value, 0),
      transportNotes: host.querySelector('#inpRefTransportNotes').value.trim()
    });
    saveAndRender(`Refúgio "${name}" adicionado.`);
  });

  host.querySelector('#gmRefugesGrid')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.btn-rm-refuge');
    if (!btn) return;
    const [removed] = refuges.splice(Number(btn.dataset.idx), 1);
    if (removed) npcs.forEach(n => { if (r.refugeId === removed.id) n.refugeId = ''; });
    saveAndRender();
  });

  const pushNpcs = (names, role, refugeId) => {
    names.forEach(name => npcs.push({ id: uid('npc'), name, role, refugeId }));
  };

  host.querySelector('#btnGenNpcName')?.addEventListener('click', () => {
    host.querySelector('#inpNpcName').value = drawRandomName(npcNames);
  });

  host.querySelector('#btnCreateNpc')?.addEventListener('click', () => {
    const nameEl = host.querySelector('#inpNpcName');
    const name = nameEl.value.trim();
    if (!name) return nameEl.focus();
    pushNpcs([name], host.querySelector('#inpNpcRole').value.trim(), host.querySelector('#selNpcRefuge').value);
    saveAndRender(`NPC "${name}" criado.`);
  });

  host.querySelector('#btnImportNpcs')?.addEventListener('click', () => {
    const bulkEl = host.querySelector('#txtImportNpcs');
    const list = bulkEl.value.split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
    if (!list.length) return bulkEl.focus();
    pushNpcs(list, host.querySelector('#inpNpcRole').value.trim(), host.querySelector('#selNpcRefuge').value);
    saveAndRender(`${list.length} NPC(s) importado(s).`);
  });

  const npcsGrid = host.querySelector('#gmNpcsGrid');
  npcsGrid?.addEventListener('change', (e) => {
    const sel = e.target.closest('.sel-reassign-npc');
    if (!sel) return;
    const npc = npcs[Number(sel.dataset.idx)];
    if (!npc) return;
    npc.refugeId = sel.value;
    saveAndRender();
  });

  npcsGrid?.addEventListener('click', (e) => {
    const btn = e.target.closest('.btn-rm-npc');
    if (!btn) return;
    npcs.splice(Number(btn.dataset.idx), 1);
    saveAndRender();
  });
}