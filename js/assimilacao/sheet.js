import {
  SYSTEM_DATA,
  SYMBOL_ICONS,
  countSymbol,
  getSymbolIcon,
  formatSymbolsHTML,
  renderDieFace,
  dieSymbolsHTML,
  calculateDerivedStats,
  getHealthPenalty,
  calculateRollTotals,
  getEquippedMutations,
  getEffectiveAptitudes
} from './rules.js';
import { openTraitModal, openAssimilationModal, openItemsModal } from './modals.js';
import { getEquippedItemModifiers, renderInventoryItemsBlock } from './items.js';

const STORAGE_KEY = 'nexus_assimilacao_v1';
const CUSTOM_TRAITS_KEY = 'nexus_custom_traits_v1';
const GM_STATE_KEY = 'nexus_assimilacao_gm_base_v1';

function getOrCreatePlayerClientId() {
  let id = localStorage.getItem('nexus_assimilacao_persistent_player_id') || sessionStorage.getItem('nexus_player_client_id');
  if (!id) {
    id = `plr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  }
  localStorage.setItem('nexus_assimilacao_persistent_player_id', id);
  sessionStorage.setItem('nexus_player_client_id', id);
  return id;
}

function stripStackSuffix(title = '') {
  return String(title || '').trim().replace(/\s+\d+\s*x$/i, '').trim();
}

function formatStackedTitle(title = '', qty = 1) {
  const base = stripStackSuffix(title) || 'Item do Mestre';
  const count = Math.max(1, Number(qty) || 1);
  return `${base} ${count}x`;
}

function createDefaultState() {
  return {
    playerId: getOrCreatePlayerClientId(),
    name: '',
    definingEvent: '',
    occupation: '',
    generation: 'Pós-Colapso',
    eventUsed: false,
    occupationUsed: false,
    personalPurpose1: '',
    personalPurpose2: '',
    collectivePurpose: '',
    instincts: [1, 1, 1, 1, 1, 1],
    knowledges: [0, 0, 0, 0, 0, 0],
    practices: [0, 0, 0, 0, 0, 0],
    determinationLevel: 9,
    determinationPoints: 9,
    assimilationPoints: 1,
    damageTaken: 0,
    traits: Array.from({ length: 6 }, () => ({ name: '', desc: '', effect: null })),
    assimilations: ['', '', '', ''],
    inventorySlots: Array(10).fill(false),
    inventoryText: '',
    items: [],
    savedTokens: [],
    tokenColor: '#4cd964',
    notes: ''
  };
}

export const AssimilacaoModule = {
  id: 'assimilacao',
  name: 'Assimilação RPG',
  activePage: 'frente',
  state: createDefaultState(),
  catalogs: { caracteristicas: [], itens: {}, assimilacoes: {} },
  customTraits: [],
  pendingRoll: null,
  mesaCamera: { zoom: 100, panX: 0, panY: 0 },
  _syncRemoteMesaFn: null,
  _seenDispatches: new Set(),

  async init() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) this.state = { ...createDefaultState(), ...JSON.parse(saved) };

      if (!this.state.playerId) {
        this.state.playerId = getOrCreatePlayerClientId();
      }
      if (!Array.isArray(this.state.savedTokens)) {
        this.state.savedTokens = [];
      }

      while (this.state.traits.length < 6) {
        this.state.traits.push({ name: '', desc: '', effect: null });
      }
      if (!Array.isArray(this.state.items)) {
        this.state.items = [];
      }

      const savedTraits = localStorage.getItem(CUSTOM_TRAITS_KEY);
      if (savedTraits) this.customTraits = JSON.parse(savedTraits);

      const [traitsRes, itemsRes, assimRes] = await Promise.all([
        fetch('./data/caracteristicas.json', { cache: 'no-store' }),
        fetch('./data/itens.json', { cache: 'no-store' }),
        fetch('./data/assimilacoes.json', { cache: 'no-store' })
      ]);

      if (!traitsRes.ok) throw new Error(`Falha ao carregar caracteristicas.json (${traitsRes.status})`);
      this.catalogs.caracteristicas = await traitsRes.json();
      if (itemsRes.ok) this.catalogs.itens = await itemsRes.json();
      if (assimRes.ok) this.catalogs.assimilacoes = await assimRes.json();
    } catch (error) {
      console.error('Erro ao inicializar Assimilação RPG:', error);
    }
  },

  saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
  },

  saveCustomTraits() {
    localStorage.setItem(CUSTOM_TRAITS_KEY, JSON.stringify(this.customTraits));
  },

  getAllTraits() {
    return [...this.customTraits, ...this.catalogs.caracteristicas];
  },

  receiveItemFromMaster(payload) {
    if (!payload) return;

    this._seenDispatches = this._seenDispatches || new Set();
    const dispatchKey = String(payload.dispatchId || payload.id || '').trim();
    if (dispatchKey) {
      if (this._seenDispatches.has(dispatchKey)) return;
      this._seenDispatches.add(dispatchKey);
      if (this._seenDispatches.size > 400) {
        const first = this._seenDispatches.values().next().value;
        this._seenDispatches.delete(first);
      }
    }

    const itemObj = payload.item || payload;
    if (!itemObj) return;

    const rawName = typeof itemObj === 'string'
      ? itemObj
      : (itemObj.name || itemObj.title || 'Item do Mestre');
    const baseName = stripStackSuffix(rawName) || 'Item do Mestre';
    const addQty = typeof itemObj === 'string'
      ? 1
      : Math.max(1, Number(itemObj.quantity) || 1);
    const isImage = Boolean(itemObj.src || itemObj.entryKind === 'image');

    if (!isImage) {
      const match = this.state.items.find(
        existing => !existing.src && stripStackSuffix(existing.name).toLowerCase() === baseName.toLowerCase()
      );
      if (match) {
        const currentQty = Math.max(1, Number(match.quantity) || 1);
        const nextQty = currentQty + addQty;
        match.quantity = nextQty;
        match.name = formatStackedTitle(baseName, nextQty);

        if (/^(água|agua)$/i.test(baseName)) {
          match.notes = `Água para ${nextQty} ${nextQty === 1 ? 'dia' : 'dias'}`;
          match.desc = match.notes;
        } else if (/^comida$/i.test(baseName)) {
          match.notes = `Comida para ${nextQty} ${nextQty === 1 ? 'dia' : 'dias'}`;
          match.desc = match.notes;
        } else if (itemObj.notes || itemObj.desc) {
          match.notes = itemObj.notes || itemObj.desc;
          match.desc = match.notes;
        }

        this.saveState();
        if (this.activePage === 'verso') {
          const host = document.getElementById('sheetPaperHost');
          if (host) this.renderBackPage(host);
        }
        const noteEl = document.getElementById('rollNote');
        if (noteEl) noteEl.textContent = `📦 Recebido: ${match.name}`;
        return;
      }
    }

    const normalized = typeof itemObj === 'string'
      ? {
          id: `item-gm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          name: formatStackedTitle(baseName, 1),
          quantity: 1,
          desc: 'Enviado pelo Mestre',
          notes: '',
          equipped: false,
          fromMaster: true
        }
      : {
          ...itemObj,
          id: `${itemObj.id || 'item'}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 4)}`,
          name: isImage ? (rawName || 'Imagem do Mestre') : formatStackedTitle(baseName, addQty),
          type: itemObj.type || 'Equipamento',
          slot: itemObj.slot || 'Mochila',
          slots: Number(itemObj.slots ?? 1),
          scarcity: Number(itemObj.scarcity ?? 1),
          quality: Number(itemObj.quality ?? 3),
          quantity: addQty,
          desc: itemObj.desc || itemObj.notes || itemObj.description || 'Enviado pelo Mestre',
          notes: itemObj.notes || '',
          equipped: Boolean(itemObj.equipped),
          fromMaster: true
        };

    this.state.items.unshift(normalized);
    this.saveState();

    if (this.activePage === 'verso') {
      const host = document.getElementById('sheetPaperHost');
      if (host) this.renderBackPage(host);
    }

    const noteEl = document.getElementById('rollNote');
    if (noteEl) {
      noteEl.textContent = `📦 Item recebido do Mestre: ${normalized.name}`;
    }
  },

  updateRemoteMesa(gmState) {
    if (typeof this._syncRemoteMesaFn === 'function') {
      this._syncRemoteMesaFn(gmState);
    } else {
      this.renderActiveSheetPage();
    }
  },

  render(container, transport) {
    this.transport = transport;
    const { instincts, knowledges, practices } = SYSTEM_DATA;

    container.innerHTML = `
      <div class="roller-card">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; border-bottom:1px solid var(--paper-line); padding-bottom:6px; margin-bottom:10px;">
          <h2 style="border:none; margin:0; padding:0;">Rolador de Testes</h2>
          <div style="display:flex; gap:12px; align-items:center; font-size:0.8rem;">
            <span class="sym-badge sym-A">${getSymbolIcon('A', true)} Sucesso</span>
            <span class="sym-badge sym-B">${getSymbolIcon('B', true)} Adaptação</span>
            <span class="sym-badge sym-C">${getSymbolIcon('C', true)} Pressão</span>
          </div>
        </div>
        <div class="roller-controls">
          <label><strong>Instinto:</strong> <select id="rollIns1">${instincts.map((name, idx) => `<option value="${idx}">${name}</option>`).join('')}</select></label>
          <label id="wrapSkill"><strong>Perícia:</strong>
            <select id="rollSkill">
              <optgroup label="Conhecimentos">${knowledges.map((name, idx) => `<option value="c-${idx}">${name}</option>`).join('')}</optgroup>
              <optgroup label="Práticas">${practices.map((name, idx) => `<option value="p-${idx}">${name}</option>`).join('')}</optgroup>
            </select>
          </label>
          <label id="wrapIns2" style="display:none;"><strong>2º Instinto:</strong> <select id="rollIns2">${instincts.map((name, idx) => `<option value="${idx}">${name}</option>`).join('')}</select></label>
          <label><input type="checkbox" id="chkInstinto" /> Agir por Instinto</label>
          <label><input type="checkbox" id="chkEmpenho" /> Empenho</label>
          <label><strong>Origem:</strong> <select id="rollOrigem"></select></label>
        </div>
        <div id="activeTraitsBar" class="roller-controls" style="gap:6px;"></div>
        <div id="healthPenaltyBar" style="font-size:0.8rem; color:#8c2318; font-weight:700; margin-bottom:6px;"></div>
        <div class="roller-controls">
          <button id="btnRoll" class="btn btn-primary">Rolar Dados</button>
          <button id="btnReroll" class="btn btn-ghost" style="display:none;">Rerrolar (-1 Assim.)</button>
          <button id="btnCancelRoll" class="btn btn-danger" style="display:none;">Cancelar & Reembolsar</button>
          <span id="rollNote" class="muted" style="color:var(--col-det); font-weight:600;"></span>
        </div>
        <div id="diceTray" class="dice-tray"></div>
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
          <div id="rollTotalPreview"></div>
          <button id="btnConfirmRoll" class="btn btn-primary" disabled>Confirmar & Enviar à Mesa</button>
        </div>
      </div>

      <div class="sheet-tabs">
        <button type="button" class="tab-btn ${this.activePage === 'frente' ? 'active' : ''}" data-page="frente">1. Frente (Aptidões & Saúde)</button>
        <button type="button" class="tab-btn ${this.activePage === 'verso' ? 'active' : ''}" data-page="verso">2. Verso (Características, Assimilações & Itens)</button>
        <button type="button" class="tab-btn ${this.activePage === 'mesa' ? 'active' : ''}" data-page="mesa">3. Mesa & Meus Tokens</button>
      </div>
      <div id="sheetPaperHost" class="sheet-paper"></div>
    `;

    this.bindRollerEvents(container);
    this.refreshOriginSelect();
    this.refreshApplicableTraits();
    this.refreshHealthPenaltyBanner();
    this.renderActiveSheetPage();
  },

  bindRollerEvents(container) {
    const instinctModeCheckbox = container.querySelector('#chkInstinto');
    instinctModeCheckbox.addEventListener('change', () => {
      const isInstinctAction = instinctModeCheckbox.checked;
      container.querySelector('#wrapSkill').style.display = isInstinctAction ? 'none' : 'inline-block';
      container.querySelector('#wrapIns2').style.display = isInstinctAction ? 'inline-block' : 'none';
      this.refreshApplicableTraits();
    });

    ['#rollIns1', '#rollIns2', '#rollSkill', '#rollOrigem', '#chkEmpenho'].forEach(selector => {
      container.querySelector(selector)?.addEventListener('change', () => this.refreshApplicableTraits());
    });

    container.querySelector('#btnRoll').addEventListener('click', () => this.executeRoll());
    container.querySelector('#btnReroll').addEventListener('click', () => this.rerollPendingDice());
    container.querySelector('#btnCancelRoll').addEventListener('click', () => this.cancelPendingRoll());
    container.querySelector('#btnConfirmRoll').addEventListener('click', () => this.confirmRoll());

    container.querySelectorAll('.tab-btn').forEach(button => {
      button.addEventListener('click', () => {
        this.activePage = button.dataset.page;
        container.querySelectorAll('.tab-btn').forEach(tab => {
          tab.classList.toggle('active', tab.dataset.page === this.activePage);
        });
        this.renderActiveSheetPage();
      });
    });
  },

  refreshHealthPenaltyBanner() {
    const banner = document.getElementById('healthPenaltyBar');
    if (!banner) return;
    const { warning } = getHealthPenalty(this.state, this.catalogs.assimilacoes);
    banner.textContent = warning ? `⚠️ ${warning}` : '';
  },

  renderActiveSheetPage() {
    const host = document.getElementById('sheetPaperHost');
    if (!host) return;
    if (this.activePage === 'frente') {
      this._syncRemoteMesaFn = null;
      this.renderFrontPage(host);
    } else if (this.activePage === 'verso') {
      this._syncRemoteMesaFn = null;
      this.renderBackPage(host);
    } else {
      this.renderPlayerMesaPage(host);
    }
  },

  renderFrontPage(host) {
    const char = this.state;
    host.innerHTML = `
      <div class="sheet-header">
        <div class="sheet-logo">
          <div class="logo-mark">A</div>
          <div class="logo-sub">ASSIMILAÇÃO</div>
          <button id="btnNewSession" class="btn btn-ghost btn-sm" style="margin-top:10px;">Nova Sessão</button>
        </div>
        <div class="lined-fields">
          <div class="lined-row"><label>Nome:</label><input type="text" id="inpNome" value="${char.name}" placeholder="Nome do Infectado(a)" /></div>
          <div class="section-tag">ORIGENS</div>
          <div class="lined-row"><label>Evento Marcante:</label><input type="text" id="inpEvento" value="${char.definingEvent}" /></div>
          <div class="lined-row"><label>Ocupação:</label><input type="text" id="inpOcupacao" value="${char.occupation}" /></div>
          <div class="lined-row"><label>Geração:</label><input type="text" id="inpGeracao" value="${char.generation}" /></div>
          <div class="lined-row"><label>Propósitos Pessoais:</label><input type="text" id="inpProp1" value="${char.personalPurpose1}" /></div>
          <div class="lined-row"><input type="text" id="inpProp2" value="${char.personalPurpose2}" placeholder="Segundo propósito..." /></div>
          <div class="lined-row"><label>Propósito Coletivo:</label><input type="text" id="inpPropCol" value="${char.collectivePurpose}" /></div>
        </div>
      </div>
      <div class="sheet-body">
        <div>
          <div class="big-section-title">APTIDÕES</div>
          <div class="sub-group-title" style="color:var(--col-instinto);">INSTINTOS ■</div><div class="apt-grid" id="gridInstintos"></div>
          <div class="sub-group-title" style="color:var(--col-pericia);">CONHECIMENTOS ♦</div><div class="apt-grid pericia" id="gridConhecimentos"></div>
          <div class="sub-group-title" style="color:var(--col-pericia);">PRÁTICAS ♦</div><div class="apt-grid pericia" id="gridPraticas"></div>
        </div>
        <div>
          <div class="health-header-bar">
            <div class="total-hp-drop" title="Saúde Atual / Máxima"><span id="valTotalHp">18</span></div>
            <div>
              <div class="big-section-title" style="margin:0;">SAÚDE</div>
              <div class="muted" style="font-size:0.72rem; text-align:center;">1 + Potência + Resolução (<strong id="valPvLvl">3</strong>/nível • Máx: <strong id="valMaxHp">18</strong>)</div>
            </div>
          </div>
          <div class="health-tier-note">Ativa Recuperação após repouso completo</div><div class="health-pair" id="healthPairTop"></div>
          <div class="health-tier-note">Ativa Recuperação após uma semana</div><div class="health-pair" id="healthPairMid"></div>
          <div class="health-tier-note">Não regenera naturalmente. Necessário tratamento médico.</div><div class="health-pair" id="healthPairBot"></div>
        </div>
      </div>
      <div class="tug-footer">
        <div class="tug-labels">
          <span style="color:var(--col-det);">Determinação <small class="muted">(Pts: <strong id="valDp">${char.determinationPoints}</strong>)</small></span>
          <span style="color:var(--col-ass);"><small class="muted">(Pts: <strong id="valAp">${char.assimilationPoints}</strong>)</small> Assimilação</span>
        </div>
        <div class="tug-track">
          <div class="tug-circle det" id="btnSpendDet">${char.determinationLevel}</div>
          <div class="tug-diamonds" id="tugDiamonds"></div>
          <div class="tug-circle ass" id="btnSpendAss">${10 - char.determinationLevel}</div>
        </div>
      </div>
    `;

    this.bindFrontInputs(host);
    this.refreshFrontUI();
  },

  bindFrontInputs(host) {
    const char = this.state;
    const textBindings = [
      ['#inpNome', 'name', false],
      ['#inpEvento', 'definingEvent', true],
      ['#inpOcupacao', 'occupation', true],
      ['#inpGeracao', 'generation', false],
      ['#inpProp1', 'personalPurpose1', false],
      ['#inpProp2', 'personalPurpose2', false],
      ['#inpPropCol', 'collectivePurpose', false]
    ];

    textBindings.forEach(([selector, field, updatesOrigin]) => {
      host.querySelector(selector)?.addEventListener('input', (event) => {
        char[field] = event.target.value;
        this.saveState();
        if (updatesOrigin) this.refreshOriginSelect();
      });
    });

    host.querySelector('#btnNewSession')?.addEventListener('click', () => {
      char.eventUsed = false;
      char.occupationUsed = false;
      this.saveState();
      this.refreshOriginSelect();
      this.refreshApplicableTraits();
    });

    const detCircle = host.querySelector('#btnSpendDet');
    detCircle.addEventListener('click', () => {
      char.determinationPoints = Math.max(0, char.determinationPoints - 1);
      this.saveState();
      this.refreshFrontUI();
    });
    detCircle.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      char.determinationPoints = Math.min(char.determinationLevel, char.determinationPoints + 1);
      this.saveState();
      this.refreshFrontUI();
    });

    const assCircle = host.querySelector('#btnSpendAss');
    assCircle.addEventListener('click', () => {
      char.assimilationPoints = Math.max(0, char.assimilationPoints - 1);
      this.saveState();
      this.refreshFrontUI();
    });
    assCircle.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      const maxAssim = 10 - char.determinationLevel;
      char.assimilationPoints = Math.min(maxAssim, char.assimilationPoints + 1);
      this.saveState();
      this.refreshFrontUI();
    });
  },

  refreshFrontUI() {
    if (this.activePage !== 'frente') return;
    const char = this.state;
    const {
      instincts: effInstincts,
      knowledges: effKnowledges,
      practices: effPractices,
      modifiers
    } = getEffectiveAptitudes(char, this.catalogs.assimilacoes);

    let stats = calculateDerivedStats(char, this.catalogs.assimilacoes);

    if (char.damageTaken > stats.maxHp) {
      char.damageTaken = stats.maxHp;
      stats = calculateDerivedStats(char, this.catalogs.assimilacoes);
    }

    this.renderAptitudeGrid('gridInstintos', SYSTEM_DATA.instincts, char.instincts, 1, false, modifiers.instincts, effInstincts);
    this.renderAptitudeGrid('gridConhecimentos', SYSTEM_DATA.knowledges, char.knowledges, 0, true, modifiers.knowledges, effKnowledges);
    this.renderAptitudeGrid('gridPraticas', SYSTEM_DATA.practices, char.practices, 0, true, modifiers.practices, effPractices);

    document.getElementById('valTotalHp').textContent = stats.currentHp;
    document.getElementById('valMaxHp').textContent = stats.maxHp;
    document.getElementById('valPvLvl').textContent = stats.hpPerLevel;

    this.renderHealthBoxes(stats);
    this.refreshHealthPenaltyBanner();
    this.renderTugOfWar(stats);
  },

  renderAptitudeGrid(containerId, labels, baseValues, minLevel, isDiamond, groupMods, displayValues) {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.innerHTML = '';

    labels.forEach((label, index) => {
      const maxForCell = groupMods.caps[index] || 5;
      const bonusForCell = groupMods.bonuses[index] || 0;
      const isZeroed = groupMods.zeroed[index];
      const shownValue = displayValues[index];

      const cell = document.createElement('div');
      cell.className = 'apt-cell';

      const pillStyle = 'background:#e8f4f8; color:#123845; padding:1px 6px; border-radius:99px; font-size:0.68rem; font-weight:700; margin-left:4px; vertical-align:middle;';
      const badge = isZeroed
        ? ` <span style="background:#f8d7da; color:#8c2318; padding:1px 6px; border-radius:99px; font-size:0.68rem; font-weight:700; margin-left:4px;">Zerado</span>`
        : bonusForCell !== 0
          ? ` <span style="${pillStyle}">${bonusForCell > 0 ? `+${bonusForCell}` : bonusForCell} Mutação</span>`
          : maxForCell > 5
            ? ` <span style="${pillStyle}">Máx 6</span>`
            : '';

      cell.innerHTML = `<div class="apt-cell-head">${label}${badge}</div>`;

      const pipsRow = document.createElement('div');
      pipsRow.className = 'pips-row';

      for (let level = 1; level <= maxForCell; level++) {
        const pip = document.createElement('button');
        pip.type = 'button';
        pip.className = `pip ${isDiamond ? 'diamond' : ''} ${shownValue >= level ? 'filled' : ''}`;

        if (level === 6) {
          pip.style.borderColor = '#1d4e5f';
          if (shownValue >= 6) pip.style.backgroundColor = '#1d4e5f';
        }

        pip.addEventListener('click', () => {
          if (isZeroed) return;
          const clickedBase = Math.max(minLevel, level - bonusForCell);
          baseValues[index] = shownValue === level ? Math.max(minLevel, clickedBase - 1) : clickedBase;
          this.saveState();
          this.refreshFrontUI();
        });
        pipsRow.appendChild(pip);
      }

      cell.appendChild(pipsRow);
      container.appendChild(cell);
    });
  },

  renderHealthBoxes(stats) {
    const char = this.state;
    const buildBox = (tierIndex, cssClass, footerNote = '') => {
      let dropsMarkup = '';
      for (let step = 1; step <= stats.hpPerLevel; step++) {
        const damageIfEmptied = tierIndex * stats.hpPerLevel + step;
        const isFull = char.damageTaken < damageIfEmptied ? 'filled' : '';
        dropsMarkup += `<button type="button" class="hp-drop ${isFull}" data-dmg="${damageIfEmptied}"></button>`;
      }

      const isCurrentTier = tierIndex === stats.currentLevelIndex ? 'current-tier' : '';
      const footerMarkup = footerNote ? `<div class="health-penalty-foot">${footerNote}</div>` : '';

      return `
        <div class="health-box ${cssClass} ${isCurrentTier}">
          <div class="health-box-head"><span class="tier-num">${6 - tierIndex}</span> ${SYSTEM_DATA.healthLevels[tierIndex]}</div>
          <div class="drops-row">${dropsMarkup}</div>
          ${footerMarkup}
        </div>
      `;
    };

    document.getElementById('healthPairTop').innerHTML = buildBox(0, 'tier-6') + buildBox(1, 'tier-6');
    document.getElementById('healthPairMid').innerHTML = buildBox(2, 'tier-4') + buildBox(3, 'tier-4', 'Menos 1 dado em todos os testes');
    document.getElementById('healthPairBot').innerHTML = buildBox(4, 'tier-2', 'Incapaz de agir. -2 dados.') + buildBox(5, 'tier-2', 'Inconsciente. Ação exige 2 Assimilação.');

    document.querySelectorAll('.hp-drop').forEach(dropBtn => {
      dropBtn.addEventListener('click', () => {
        const damageIfEmptied = Number(dropBtn.dataset.dmg);
        const isCurrentlyFull = char.damageTaken < damageIfEmptied;

        char.damageTaken = isCurrentlyFull ? damageIfEmptied : damageIfEmptied - 1;
        this.saveState();
        this.refreshFrontUI();
      });
    });
  },

  renderTugOfWar(stats) {
    const char = this.state;
    document.getElementById('valDp').textContent = char.determinationPoints;
    document.getElementById('valAp').textContent = char.assimilationPoints;
    document.getElementById('btnSpendDet').textContent = char.determinationLevel;
    document.getElementById('btnSpendAss').textContent = stats.assimilationLevel;

    const track = document.getElementById('tugDiamonds');
    track.innerHTML = '';

    for (let step = 1; step <= 10; step++) {
      const isDetermination = step <= char.determinationLevel;
      const strokeColor = isDetermination ? '#8c2318' : '#1d4e5f';
      const node = document.createElement('button');
      node.type = 'button';
      node.className = 'tug-node';
      node.innerHTML = `
        <svg viewBox="0 0 24 24">
          <polygon points="1,12 11,4 11,20" fill="${isDetermination ? strokeColor : 'none'}" stroke="${strokeColor}" stroke-width="2"/>
          <polygon points="23,12 13,4 13,20" fill="${!isDetermination ? strokeColor : 'none'}" stroke="${strokeColor}" stroke-width="2"/>
        </svg>
      `;
      node.addEventListener('click', () => {
        const newDetLevel = char.determinationLevel === step ? step - 1 : step;
        const newAssLevel = 10 - newDetLevel;

        char.determinationLevel = newDetLevel;
        char.determinationPoints = newDetLevel;
        char.assimilationPoints = newAssLevel;

        this.saveState();
        this.refreshFrontUI();
        this.refreshApplicableTraits();
      });
      track.appendChild(node);
    }
  },

  renderBackPage(host) {
    const char = this.state;
    const assimilationCategories = [
      { key: 'evolutivas', icon: getSymbolIcon('A', true), suit: '♥', label: 'Evolutivas' },
      { key: 'adaptativas', icon: getSymbolIcon('B', true), suit: '♦', label: 'Adaptativas' },
      { key: 'inoportunas', icon: getSymbolIcon('C', true), suit: '♠', label: 'Inoportunas' },
      { key: 'singulares', icon: SYMBOL_ICONS.TREE, suit: '♣', label: 'Singulares' }
    ];

    const equippedMuts = getEquippedMutations(char, this.catalogs.assimilacoes);
    const activeAbilities = equippedMuts.flatMap(mut =>
      mut.effects
        .filter(eff => eff.type === 'activeAction')
        .map(eff => ({ mutName: mut.name, ...eff }))
    );

    host.innerHTML = `
      <div style="text-align:center;"><div class="ribbon-title ribbon-red">CARACTERÍSTICAS</div></div>
      <div class="traits-grid">
        ${char.traits.map((trait, index) => `
          <div class="trait-slot">
            <div class="trait-head-row">
              <input type="text" class="trait-name-box" data-tidx="${index}" value="${trait.name}" placeholder="Nome da Característica..." />
              <button type="button" class="btn btn-ghost btn-sm btn-pick-trait" data-tidx="${index}">+ Catálogo</button>
              ${trait.name || trait.desc || index >= 6 ? `<button type="button" class="btn btn-danger btn-sm btn-clear-trait" data-tidx="${index}" title="${index >= 6 && !trait.name && !trait.desc ? 'Remover slot' : 'Limpar'}">×</button>` : ''}
            </div>
            <textarea class="trait-desc-lines auto-expand" data-tidx="${index}" placeholder="Descrição...">${trait.desc}</textarea>
          </div>
        `).join('')}
      </div>
      <div style="text-align:center; margin:8px 0 14px;">
        <button type="button" id="btnAddTraitSlot" class="btn btn-ghost btn-sm">+ Adicionar Característica</button>
      </div>
      <div class="verso-bottom-grid">
        <div>
          <div style="text-align:center;"><div class="ribbon-title ribbon-teal">ASSIMILAÇÕES</div></div>
          ${activeAbilities.length ? `
            <div style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:10px; padding:6px; background:#edf4f6; border:1px dashed var(--col-ass); border-radius:6px;">
              <span style="width:100%; font-size:0.75rem; font-weight:700; color:var(--col-ass);">Habilidades Ativáveis (${activeAbilities.length}):</span>
              ${activeAbilities.map((ab, idx) => `
                <button type="button" class="btn btn-ghost btn-sm btn-use-mutation" data-abidx="${idx}" style="border-color:var(--col-ass); color:var(--col-ass); background:#fff; font-weight:700;">
                  ⚡ ${ab.mutName}: ${ab.label}
                </button>
              `).join('')}
            </div>
          ` : ''}
          <div class="assim-stack">
            ${assimilationCategories.map((cat, index) => `
              <div class="assim-slot" style="align-items:stretch;">
                <div style="display:flex; flex-direction:column; flex:1;">
                  <textarea class="auto-expand" data-aidx="${index}" style="min-height:68px; resize:vertical; overflow-y:hidden;" placeholder="Mutações ${cat.label}...">${char.assimilations[index] || ''}</textarea>
                  <div style="padding:4px 8px 6px; display:flex; justify-content:flex-end; gap:6px;">
                    ${char.assimilations[index] ? `<button type="button" class="btn btn-danger btn-sm btn-clear-assim" data-aidx="${index}" title="Limpar ${cat.label}">×</button>` : ''}
                    <button type="button" class="btn btn-ghost btn-sm btn-pick-assim" data-aidx="${index}" data-cat="${cat.key}">+ ${cat.label}</button>
                  </div>
                </div>
                <div class="assim-badge-col"><span>${cat.icon}</span><span>${cat.suit}</span></div>
              </div>
            `).join('')}
          </div>
        </div>
        <div>
          <div style="text-align:center;"><div class="ribbon-title ribbon-ochre">ESPAÇOS DE INVENTÁRIO</div></div>
          <div class="inv-grid-boxes">
            ${char.inventorySlots.map((used, index) => `<button type="button" class="inv-box ${used ? 'used' : ''}" data-sidx="${index}">${used ? '✓' : ''}</button>`).join('')}
          </div>
          <div style="text-align:right; margin-bottom:6px;">
            <button type="button" class="btn btn-ghost btn-sm" id="btnPickItems">+ Pacotes / Itens</button>
          </div>
          <div id="equippedItemsHost"></div>
          <textarea id="inpInvText" class="inv-items-input auto-expand" placeholder="Outros equipamentos e suprimentos...">${char.inventoryText}</textarea>
          <div style="text-align:center;"><div class="ribbon-title ribbon-ochre">ANOTAÇÕES</div></div>
          <textarea id="inpAnotacoes" class="notes-paper-box auto-expand" placeholder="Anotações...">${char.notes}</textarea>
        </div>
      </div>
    `;

    this.bindBackInputs(host, activeAbilities);
  },

  bindBackInputs(host, activeAbilities = []) {
    const char = this.state;

    renderInventoryItemsBlock(this, host);

    const autoResize = (el) => {
      el.style.height = 'auto';
      el.style.height = `${Math.max(el.scrollHeight, 68)}px`;
    };
    host.querySelectorAll('textarea.auto-expand').forEach(textarea => {
      autoResize(textarea);
      textarea.addEventListener('input', () => autoResize(textarea));
    });

    host.querySelectorAll('.btn-use-mutation').forEach(btn => {
      btn.addEventListener('click', async () => {
        const ability = activeAbilities[Number(btn.dataset.abidx)];
        if (!ability) return;

        const equippedMuts = getEquippedMutations(char, this.catalogs.assimilacoes);
        const hasFreeAssimilation = equippedMuts.some(m => m.effects.some(e => e.type === 'freeAssimilation'));
        const apCost = hasFreeAssimilation ? 0 : (ability.costAp || 0);
        const dpCost = ability.costDp || 0;

        if (apCost > 0 && char.assimilationPoints < apCost) {
          alert(`Pontos de Assimilação insuficientes (exige ${apCost}).`);
          return;
        }
        if (dpCost > 0 && char.determinationPoints < dpCost) {
          alert(`Pontos de Determinação insuficientes (exige ${dpCost}).`);
          return;
        }

        char.assimilationPoints -= apCost;
        char.determinationPoints -= dpCost;

        if (ability.heal) {
          char.damageTaken = Math.max(0, char.damageTaken - ability.heal);
        } else if (ability.healFull) {
          char.damageTaken = 0;
        } else if (ability.healFormula === 'pot+res') {
          const { instincts } = getEffectiveAptitudes(char, this.catalogs.assimilacoes);
          char.damageTaken = Math.max(0, char.damageTaken - (instincts[2] + instincts[4]));
        }

        this.saveState();
        this.refreshApplicableTraits();
        this.renderBackPage(host);

        if (this.transport) {
          await this.transport.sendRoll({
            system: this.id,
            player: char.name || 'Infectado(a)',
            testLabel: `Mutação Ativada: ${ability.mutName} (${ability.label})`,
            dice: [],
            totals: { A: 0, B: 0, C: 0 }
          });
        }
      });
    });

    host.querySelectorAll('.trait-name-box').forEach(input => {
      input.addEventListener('input', () => {
        const index = Number(input.dataset.tidx);
        char.traits[index].name = input.value;
        char.traits[index].effect = null;
        this.saveState();
        this.refreshApplicableTraits();
      });
    });

    host.querySelectorAll('.trait-desc-lines').forEach(textarea => {
      textarea.addEventListener('input', () => {
        char.traits[Number(textarea.dataset.tidx)].desc = textarea.value;
        this.saveState();
        this.refreshApplicableTraits();
      });
    });

    host.querySelectorAll('.btn-pick-trait').forEach(button => {
      button.addEventListener('click', () => openTraitModal(this, Number(button.dataset.tidx)));
    });

    host.querySelectorAll('.btn-clear-trait').forEach(button => {
      button.addEventListener('click', () => {
        const index = Number(button.dataset.tidx);
        if (index >= 6 && !char.traits[index].name && !char.traits[index].desc) {
          char.traits.splice(index, 1);
        } else {
          char.traits[index] = { name: '', desc: '', effect: null };
        }
        this.saveState();
        this.renderBackPage(host);
        this.refreshApplicableTraits();
      });
    });

    host.querySelector('#btnAddTraitSlot')?.addEventListener('click', () => {
      char.traits.push({ name: '', desc: '', effect: null });
      this.saveState();
      this.renderBackPage(host);
    });

    host.querySelectorAll('.assim-slot textarea').forEach(textarea => {
      textarea.addEventListener('input', () => {
        char.assimilations[Number(textarea.dataset.aidx)] = textarea.value;
        this.saveState();
        this.refreshApplicableTraits();
      });
    });

    host.querySelectorAll('.btn-clear-assim').forEach(button => {
      button.addEventListener('click', () => {
        char.assimilations[Number(button.dataset.aidx)] = '';
        this.saveState();
        this.renderBackPage(host);
        this.refreshApplicableTraits();
      });
    });

    host.querySelectorAll('.btn-pick-assim').forEach(button => {
      button.addEventListener('click', () => openAssimilationModal(this, Number(button.dataset.aidx), button.dataset.cat));
    });

    host.querySelectorAll('.inv-box').forEach(box => {
      box.addEventListener('click', () => {
        const index = Number(box.dataset.sidx);
        char.inventorySlots[index] = !char.inventorySlots[index];
        this.saveState();
        this.renderBackPage(host);
      });
    });

    host.querySelector('#btnPickItems')?.addEventListener('click', () => openItemsModal(this));
    host.querySelector('#inpInvText')?.addEventListener('input', (event) => {
      char.inventoryText = event.target.value;
      this.saveState();
    });
    host.querySelector('#inpAnotacoes')?.addEventListener('input', (event) => {
      char.notes = event.target.value;
      this.saveState();
    });
  },

  renderPlayerMesaPage(host) {
    const char = this.state;
    const playerId = char.playerId || getOrCreatePlayerClientId();
    char.playerId = playerId;
    char.savedTokens = Array.isArray(char.savedTokens) ? char.savedTokens : [];

    const readGmState = () => {
      try {
        return JSON.parse(localStorage.getItem(GM_STATE_KEY) || '{}');
      } catch (_) {
        return {};
      }
    };

    const publishMesaChange = () => {
      this.transport?.scheduleMesaContribution?.() || this.transport?.pushMesaContribution?.();
    };

    const writeGmState = (updater) => {
      const latest = readGmState();
      updater(latest);
      try {
        localStorage.setItem(GM_STATE_KEY, JSON.stringify(latest));
      } catch (_) {}
      publishMesaChange();
    };

    const gmState = readGmState();
    const initialTokens = Array.isArray(gmState.tokens) ? gmState.tokens : [];
    const myInitialTokens = initialTokens.filter(t => t.ownerId === playerId);
    let activeTokenScale = myInitialTokens[myInitialTokens.length - 1]?.scale || 100;
    let penColor = char.tokenColor || '#4cd964';
    let isDrawingMode = false;
    let isMenuOpen = false;
    let showNewTokenForm = false;

    const darkBtnStyle = 'background:#282017; color:#efe6d5; border:1px solid #6e5534; border-radius:5px; padding:5px 8px; font-size:0.74rem; font-weight:600; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; gap:4px;';
    const miniDarkBtnStyle = 'background:#282017; color:#f5d48e; border:1px solid #6e5534; border-radius:4px; padding:2px 7px; font-size:0.72rem; font-weight:700; cursor:pointer; line-height:1.2;';
    const goldActionStyle = 'background:#5c4318; color:#f9dfa2; border:1px solid #c69c53; border-radius:5px; padding:6px 10px; font-size:0.76rem; font-weight:700; cursor:pointer; width:100%;';

    host.innerHTML = `
      <div
        id="plrMesaViewport"
        style="position:relative; width:100%; height:540px; background:#120f0c; border:1.5px solid #8c6e42; border-radius:8px; overflow:hidden; cursor:grab; user-select:none;"
      >
        <div
          id="plrCameraLayer"
          style="position:absolute; left:50%; top:50%; width:960px; height:640px; transform:translate(-50%, -50%) scale(1); transform-origin:center center;"
        ></div>

        <div
          id="plrMesaHud"
          style="position:absolute; left:12px; bottom:12px; z-index:15; background:rgba(20,17,14,0.85); color:#efe6d5; border:1px solid rgba(212,175,106,0.35); border-radius:6px; padding:4px 8px; font-size:0.72rem; pointer-events:none;"
        >
          Zoom ${this.mesaCamera.zoom}% • Câmera • Arraste o fundo para mover • Scroll para zoom
        </div>

        <button
          type="button"
          id="btnPlrToolOrb"
          title="Menu da Mesa"
          style="position:absolute; right:14px; bottom:14px; z-index:16; width:42px; height:42px; border-radius:50%; border:1.5px solid #d4af6a; background:#231c15; color:#f5d48e; font-size:1.1rem; font-weight:700; cursor:pointer; box-shadow:0 6px 18px rgba(0,0,0,0.65); display:grid; place-items:center;"
        >✦</button>

        <div
          id="plrToolPopover"
          style="position:absolute; right:14px; bottom:64px; z-index:17; display:none; flex-direction:column; gap:8px; background:#19140f; color:#efe6d5; border:1px solid #8c6e42; border-radius:8px; padding:10px; box-shadow:0 12px 28px rgba(0,0,0,0.8); width:246px; max-height:430px; overflow-y:auto;"
        >
          <div style="font-size:0.7rem; font-weight:700; color:#d4af6a; letter-spacing:0.06em;">MEUS TOKENS</div>

          <div style="display:flex; gap:5px; align-items:center;">
            <select id="selPlrSavedToken" style="flex:1; min-width:0; padding:5px 7px; border-radius:5px; border:1px solid #59472e; background:#120f0c; color:#efe6d5; font-size:0.75rem;">
              <option value="">Escolher meu token...</option>
              ${char.savedTokens.map((tk, idx) => `<option value="${idx}">${tk.title}</option>`).join('')}
            </select>
            <button type="button" id="btnToggleNewPlrToken" style="${miniDarkBtnStyle} padding:5px 8px;" title="Salvar novo token">+</button>
          </div>

          <button type="button" id="btnDropSelectedPlrToken" style="${goldActionStyle}">Soltar na Mesa</button>

          <div style="display:flex; gap:6px; align-items:center; justify-content:space-between;">
            <span style="font-size:0.72rem; color:#d6c7ad; white-space:nowrap;">Tam. Token: <strong id="plrTokScaleLabel" style="color:#f5d48e;">${activeTokenScale}%</strong></span>
            <div style="display:flex; gap:4px; flex-shrink:0;">
              <button type="button" id="btnPlrTokScaleDown" style="${miniDarkBtnStyle}" title="Diminuir meus tokens">-</button>
              <button type="button" id="btnPlrTokScaleReset" style="${miniDarkBtnStyle}" title="Tamanho padrão 100%">100%</button>
              <button type="button" id="btnPlrTokScaleUp" style="${miniDarkBtnStyle}" title="Aumentar meus tokens">+</button>
            </div>
          </div>

          <div id="plrNewTokenBox" style="display:none; flex-direction:column; gap:6px; background:#120f0c; border:1px solid #4a3a24; border-radius:6px; padding:8px;">
            <input type="text" id="inpPlrTokName" placeholder="Nome do token" style="padding:4px 6px; border-radius:4px; border:1px solid #59472e; background:#19140f; color:#efe6d5; font-size:0.74rem;" />
            <input type="text" id="inpPlrTokUrl" placeholder="URL da imagem" style="padding:4px 6px; border-radius:4px; border:1px solid #59472e; background:#19140f; color:#efe6d5; font-size:0.74rem;" />
            <input type="file" id="inpPlrTokFile" accept="image/*" style="font-size:0.7rem; color:#d2c5ae;" />
            <div style="display:flex; gap:6px; align-items:center; justify-content:space-between;">
              <label style="font-size:0.72rem; color:#d2c5ae; display:inline-flex; align-items:center; gap:5px;">
                Cor <input type="color" id="inpPlrTokColor" value="${char.tokenColor || '#4cd964'}" style="width:24px; height:22px; padding:0; border:1px solid #59472e; border-radius:3px; background:none; cursor:pointer;" />
              </label>
              <button type="button" id="btnSavePlrToken" style="${goldActionStyle} width:auto; padding:4px 10px; font-size:0.72rem;">Salvar</button>
            </div>
          </div>

          ${char.savedTokens.length ? `
            <div style="display:flex; flex-direction:column; gap:4px; max-height:96px; overflow-y:auto;">
              ${char.savedTokens.map((tk, idx) => `
                <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; padding:2px 2px; font-size:0.74rem;">
                  <span style="display:inline-flex; align-items:center; gap:7px; min-width:0;">
                    <img src="${tk.src}" alt="${tk.title}" style="width:26px; height:26px; object-fit:contain; background:#19140f; border-radius:4px; filter:drop-shadow(0 0 3px ${tk.color || '#4cd964'}); flex-shrink:0;" />
                    <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#efe6d5;">${tk.title}</span>
                  </span>
                  <button type="button" class="btn-del-plr-token" data-idx="${idx}" style="background:#3a1714; color:#fca5a5; border:1px solid #7f2d26; border-radius:4px; padding:1px 6px; font-size:0.72rem; font-weight:700; cursor:pointer;" title="Remover token">×</button>
                </div>
              `).join('')}
            </div>
          ` : ''}

          <hr style="border:none; border-top:1px solid #33291d; margin:0;" />

          <div style="display:flex; gap:5px; align-items:center;">
            <button type="button" id="btnPlrDrawMode" style="${darkBtnStyle} flex:1;">✏️ Riscar</button>
            <input type="color" id="inpPlrPenColor" value="${penColor}" title="Cor do risco" style="width:30px; height:28px; padding:1px; border:1px solid #6e5534; border-radius:5px; background:#282017; cursor:pointer; flex-shrink:0;" />
          </div>

          <button type="button" id="btnPlrClearOwnDrawings" style="background:#3a1714; color:#fecaca; border:1px solid #8a332b; border-radius:5px; padding:5px 8px; font-size:0.74rem; font-weight:600; cursor:pointer; width:100%;">
            Apagar Meus Riscos
          </button>

          <div style="display:flex; gap:6px; align-items:center; justify-content:space-between; padding-top:2px;">
            <span style="font-size:0.72rem; color:#d6c7ad; white-space:nowrap;">Zoom: <strong id="plrZoomLabel" style="color:#f5d48e;">${this.mesaCamera.zoom}%</strong></span>
            <div style="display:flex; gap:4px; flex-shrink:0;">
              <button type="button" id="btnPlrZoomOut" style="${miniDarkBtnStyle}">-</button>
              <button type="button" id="btnPlrZoomReset" style="${miniDarkBtnStyle}">0</button>
              <button type="button" id="btnPlrZoomIn" style="${miniDarkBtnStyle}">+</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const stage = host.querySelector('#plrMesaViewport');
    const camera = host.querySelector('#plrCameraLayer');
    const hudEl = host.querySelector('#plrMesaHud');
    const zoomLabelEl = host.querySelector('#plrZoomLabel');
    const tokScaleLabelEl = host.querySelector('#plrTokScaleLabel');
    const fabBtn = host.querySelector('#btnPlrToolOrb');
    const popover = host.querySelector('#plrToolPopover');
    const newTokenBox = host.querySelector('#plrNewTokenBox');
    const btnDraw = host.querySelector('#btnPlrDrawMode');
    const inpPen = host.querySelector('#inpPlrPenColor');

    const syncHud = () => {
      if (zoomLabelEl) zoomLabelEl.textContent = `${this.mesaCamera.zoom}%`;
      if (tokScaleLabelEl) tokScaleLabelEl.textContent = `${activeTokenScale}%`;
      if (hudEl) {
        const modeText = isDrawingMode ? 'Riscar' : 'Câmera';
        hudEl.textContent = `Zoom ${this.mesaCamera.zoom}% • ${modeText} • Arraste o fundo para mover • Scroll para zoom`;
      }
    };

    const applyTransform = () => {
      if (camera) {
        camera.style.transform = `translate(calc(-50% + ${this.mesaCamera.panX}px), calc(-50% + ${this.mesaCamera.panY}px)) scale(${this.mesaCamera.zoom / 100})`;
      }
      syncHud();
    };

    const bindTokenDragEvents = () => {
      camera?.querySelectorAll('.plr-mesa-token[data-mine="1"]').forEach(tokEl => {
        tokEl.addEventListener('pointerdown', (e) => {
          if (isDrawingMode || e.button !== 0) return;
          e.stopPropagation();
          const tid = tokEl.dataset.tid;
          const startX = e.clientX;
          const startY = e.clientY;
          const scale = this.mesaCamera.zoom / 100;
          const origX = parseFloat(tokEl.style.left) || 0;
          const origY = parseFloat(tokEl.style.top) || 0;
          let nextX = origX;
          let nextY = origY;

          const onMove = (mv) => {
            nextX = Math.round(origX + (mv.clientX - startX) / scale);
            nextY = Math.round(origY + (mv.clientY - startY) / scale);
            tokEl.style.left = `${nextX}px`;
            tokEl.style.top = `${nextY}px`;
          };

          const onUp = () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            writeGmState((st) => {
              const target = (st.tokens || []).find(t => t.id === tid && t.ownerId === playerId);
              if (target) {
                target.x = nextX;
                target.y = nextY;
              }
            });
          };

          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
        });
      });
    };

    const renderSceneObjects = (snapshot) => {
      if (!camera) return;
      const mesaMaps = Array.isArray(snapshot.mesaMaps) ? snapshot.mesaMaps : [];
      const tokens = Array.isArray(snapshot.tokens) ? snapshot.tokens : [];
      const drawings = Array.isArray(snapshot.drawings) ? snapshot.drawings : [];
      const secretRooms = Array.isArray(snapshot.secretRooms) ? snapshot.secretRooms : [];
      const coverShapes = Array.isArray(snapshot.coverShapes) ? snapshot.coverShapes : [];

      camera.innerHTML = `
        ${mesaMaps.length ? mesaMaps.map((mp, idx) => {
          const s = (mp.scale || 100) / 100;
          return `
            <img
              src="${mp.src}"
              alt="${mp.title || 'Mapa'}"
              draggable="false"
              style="position:absolute; left:${mp.x || 0}px; top:${mp.y || 0}px; transform:translate(-50%, -50%) scale(${s}); z-index:${idx + 1}; pointer-events:none; user-select:none;"
            />
          `;
        }).join('') : `
          <div style="position:absolute; inset:0; display:grid; place-items:center; color:#bfb199; font-size:0.9rem;">
            Aguardando o Mestre colocar um mapa na Mesa...
          </div>
        `}

        ${secretRooms.filter(r => r.hidden !== false).map((room, i) => `
          <div
            style="position:absolute; left:${room.x ?? (120 + i * 36)}px; top:${room.y ?? (120 + i * 28)}px; width:${room.w ?? 160}px; height:${room.h ?? 110}px; background:#090806; border-radius:4px; z-index:9; pointer-events:none;"
          ></div>
        `).join('')}

        ${coverShapes.map(sh => `
          <div
            style="position:absolute; left:${sh.x}px; top:${sh.y}px; width:${sh.w}px; height:${sh.h}px; border-radius:${sh.kind === 'circle' ? '50%' : '4px'}; background:${sh.color || '#14110e'}; z-index:10; pointer-events:none;"
          ></div>
        `).join('')}

        <svg
          id="plrDrawingsSvg"
          style="position:absolute; inset:0; width:100%; height:100%; overflow:visible; pointer-events:none; z-index:8;"
        >
          ${drawings.map(d => {
            const pts = (d.points || []).map(p => `${p.x},${p.y}`).join(' ');
            return `<polyline data-owner="${d.ownerId || ''}" points="${pts}" fill="none" stroke="${d.color || '#facc15'}" stroke-width="${d.width || 4}" stroke-linecap="round" stroke-linejoin="round" />`;
          }).join('')}
        </svg>

        ${tokens.map(tok => {
          const isMine = tok.ownerId === playerId;
          const tokScale = (tok.scale || 100) / 100;
          const glow = tok.color || (tok.kind === 'enemy' ? '#ff4d41' : '#4cd964');
          return `
            <div
              class="plr-mesa-token"
              data-tid="${tok.id}"
              data-mine="${isMine ? '1' : '0'}"
              title="${tok.title || 'Token'}${isMine ? ' (Seu token — arraste para mover)' : ''}"
              style="position:absolute; left:${tok.x}px; top:${tok.y}px; width:56px; height:56px; transform:scale(${tokScale}); transform-origin:center center; background:transparent; border:none; border-radius:0; overflow:visible; z-index:7; cursor:${isMine ? 'move' : 'default'}; pointer-events:${isMine ? 'auto' : 'none'}; display:grid; place-items:center; filter:drop-shadow(0 0 6px ${glow});"
            >
              <img src="${tok.src}" alt="${tok.title || 'Token'}" draggable="false" style="width:100%; height:100%; object-fit:contain; display:block; pointer-events:none;" />
            </div>
          `;
        }).join('')}
      `;

      bindTokenDragEvents();
      applyTransform();
    };

    this._syncRemoteMesaFn = (nextSnapshot) => {
      renderSceneObjects(nextSnapshot || readGmState());
    };

    renderSceneObjects(gmState);

    const resizeMyTokens = (deltaOrReset) => {
      let nextScaleValue = activeTokenScale;
      writeGmState((st) => {
        st.tokens = (st.tokens || []).map(tok => {
          if (tok.ownerId !== playerId) return tok;
          const current = tok.scale || 100;
          const next = deltaOrReset === 'reset'
            ? 100
            : Math.max(40, Math.min(250, current + deltaOrReset));
          nextScaleValue = next;
          return { ...tok, scale: next };
        });
      });

      activeTokenScale = nextScaleValue;
      camera?.querySelectorAll('.plr-mesa-token[data-mine="1"]').forEach(el => {
        el.style.transform = `scale(${activeTokenScale / 100})`;
      });
      syncHud();
    };

    fabBtn?.addEventListener('pointerdown', (e) => e.stopPropagation());
    fabBtn?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      isMenuOpen = !isMenuOpen;
      if (popover) popover.style.display = isMenuOpen ? 'flex' : 'none';
    });

    popover?.addEventListener('pointerdown', (e) => e.stopPropagation());
    popover?.addEventListener('click', (e) => e.stopPropagation());
    popover?.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });

    host.querySelector('#btnPlrTokScaleDown')?.addEventListener('click', () => resizeMyTokens(-15));
    host.querySelector('#btnPlrTokScaleReset')?.addEventListener('click', () => resizeMyTokens('reset'));
    host.querySelector('#btnPlrTokScaleUp')?.addEventListener('click', () => resizeMyTokens(15));

    host.querySelector('#btnToggleNewPlrToken')?.addEventListener('click', () => {
      showNewTokenForm = !showNewTokenForm;
      if (newTokenBox) newTokenBox.style.display = showNewTokenForm ? 'flex' : 'none';
    });

    inpPen?.addEventListener('input', () => {
      penColor = inpPen.value;
    });

    btnDraw?.addEventListener('click', () => {
      isDrawingMode = !isDrawingMode;
      if (btnDraw) {
        btnDraw.style.background = isDrawingMode ? '#5c4318' : '#282017';
        btnDraw.style.borderColor = isDrawingMode ? '#c69c53' : '#6e5534';
        btnDraw.style.color = isDrawingMode ? '#f9dfa2' : '#efe6d5';
      }
      if (stage) stage.style.cursor = isDrawingMode ? 'crosshair' : 'grab';
      syncHud();
    });

    host.querySelector('#btnPlrClearOwnDrawings')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();

      const svgEl = camera?.querySelector('#plrDrawingsSvg');
      svgEl?.querySelectorAll(`polyline[data-owner="${playerId}"]`).forEach(el => el.remove());

      writeGmState((st) => {
        st.drawings = (st.drawings || []).filter(d => d.ownerId !== playerId);
      });
    });

    const setZoom = (nextZoom) => {
      this.mesaCamera.zoom = Math.max(40, Math.min(250, nextZoom));
      applyTransform();
    };

    host.querySelector('#btnPlrZoomOut')?.addEventListener('click', () => setZoom(this.mesaCamera.zoom - 15));
    host.querySelector('#btnPlrZoomIn')?.addEventListener('click', () => setZoom(this.mesaCamera.zoom + 15));
    host.querySelector('#btnPlrZoomReset')?.addEventListener('click', () => {
      this.mesaCamera.zoom = 100;
      this.mesaCamera.panX = 0;
      this.mesaCamera.panY = 0;
      applyTransform();
    });

    stage?.addEventListener('wheel', (e) => {
      e.preventDefault();
      setZoom(this.mesaCamera.zoom + (e.deltaY < 0 ? 10 : -10));
    }, { passive: false });

    stage?.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !camera) return;

      if (isDrawingMode || e.shiftKey) {
        const rect = camera.getBoundingClientRect();
        const scale = this.mesaCamera.zoom / 100;
        const toLocal = (cx, cy) => ({
          x: Math.round((cx - rect.left) / scale),
          y: Math.round((cy - rect.top) / scale)
        });

        const latestGm = readGmState();
        const stroke = {
          id: `stroke-plr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          ownerId: playerId,
          mapId: latestGm.activeMapId || '',
          color: penColor,
          width: 4,
          points: [toLocal(e.clientX, e.clientY)]
        };

        const svgEl = camera.querySelector('#plrDrawingsSvg');
        const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
        poly.setAttribute('data-owner', playerId);
        poly.setAttribute('fill', 'none');
        poly.setAttribute('stroke', stroke.color);
        poly.setAttribute('stroke-width', '4');
        poly.setAttribute('stroke-linecap', 'round');
        poly.setAttribute('stroke-linejoin', 'round');
        svgEl?.appendChild(poly);

        const updatePoly = () => {
          poly.setAttribute('points', stroke.points.map(p => `${p.x},${p.y}`).join(' '));
        };
        updatePoly();

        const onDrawMove = (mv) => {
          stroke.points.push(toLocal(mv.clientX, mv.clientY));
          updatePoly();
        };

        const onDrawUp = () => {
          window.removeEventListener('pointermove', onDrawMove);
          window.removeEventListener('pointerup', onDrawUp);
          if (stroke.points.length >= 2) {
            writeGmState((st) => {
              st.drawings = Array.isArray(st.drawings) ? st.drawings : [];
              st.drawings.push(stroke);
            });
          } else {
            poly.remove();
          }
        };

        window.addEventListener('pointermove', onDrawMove);
        window.addEventListener('pointerup', onDrawUp);
        return;
      }

      const startX = e.clientX;
      const startY = e.clientY;
      const origPanX = this.mesaCamera.panX;
      const origPanY = this.mesaCamera.panY;

      const onPanMove = (mv) => {
        this.mesaCamera.panX = Math.round(origPanX + (mv.clientX - startX));
        this.mesaCamera.panY = Math.round(origPanY + (mv.clientY - startY));
        applyTransform();
      };

      const onPanUp = () => {
        window.removeEventListener('pointermove', onPanMove);
        window.removeEventListener('pointerup', onPanUp);
      };

      window.addEventListener('pointermove', onPanMove);
      window.addEventListener('pointerup', onPanUp);
    });

    host.querySelector('#btnSavePlrToken')?.addEventListener('click', () => {
      const nameInp = host.querySelector('#inpPlrTokName');
      const urlInp = host.querySelector('#inpPlrTokUrl');
      const fileInp = host.querySelector('#inpPlrTokFile');
      const colInp = host.querySelector('#inpPlrTokColor');

      const title = (nameInp?.value || '').trim() || char.name || 'Meu Token';
      const color = colInp?.value || '#4cd964';
      char.tokenColor = color;

      const commitToken = (src) => {
        char.savedTokens.unshift({
          id: `ptok-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          title,
          src,
          color
        });
        this.saveState();
        this.renderPlayerMesaPage(host);
      };

      const file = fileInp?.files?.[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = () => commitToken(reader.result);
        reader.readAsDataURL(file);
        return;
      }

      const url = (urlInp?.value || '').trim();
      if (!url) return urlInp?.focus();
      commitToken(url);
    });

    host.querySelector('#btnDropSelectedPlrToken')?.addEventListener('click', () => {
      const selIdx = host.querySelector('#selPlrSavedToken')?.value;
      if (selIdx === '' || selIdx == null) return;
      const tk = char.savedTokens[Number(selIdx)];
      if (!tk) return;

      writeGmState((st) => {
        st.tokens = Array.isArray(st.tokens) ? st.tokens : [];
        const count = st.tokens.length;
        st.tokens.push({
          id: `tok-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          ownerId: playerId,
          ownerName: char.name || 'Infectado(a)',
          title: tk.title,
          src: tk.src,
          kind: 'ally',
          color: tk.color || char.tokenColor || '#4cd964',
          scale: activeTokenScale,
          x: 160 + (count * 24),
          y: 160 + (count * 18)
        });
      });

      this.renderPlayerMesaPage(host);
    });

    host.querySelectorAll('.btn-del-plr-token').forEach(btn => {
      btn.addEventListener('click', () => {
        char.savedTokens.splice(Number(btn.dataset.idx), 1);
        this.saveState();
        this.renderPlayerMesaPage(host);
      });
    });
  },

  getApplicableTraits() {
    const primaryInstinct = SYSTEM_DATA.instincts[Number(document.getElementById('rollIns1')?.value || 0)];
    const isInstinctAction = document.getElementById('chkInstinto')?.checked;
    const useEffort = document.getElementById('chkEmpenho')?.checked;
    const selectedOrigin = document.getElementById('rollOrigem')?.value || '';

    const secondaryInstinct = isInstinctAction
      ? SYSTEM_DATA.instincts[Number(document.getElementById('rollIns2')?.value || 0)]
      : null;

    let selectedSkill = null;
    let skillGroup = null;
    if (!isInstinctAction) {
      const [group, idx] = (document.getElementById('rollSkill')?.value || 'c-0').split('-');
      skillGroup = group === 'c' ? 'knowledges' : 'practices';
      selectedSkill = group === 'c'
        ? SYSTEM_DATA.knowledges[Number(idx)]
        : SYSTEM_DATA.practices[Number(idx)];
    }

    const matchesCondition = (when, textHint = '') => {
      const hint = textHint.toLowerCase();

      if (when === 'origin:evento' || hint.includes('evento marcante')) {
        if (selectedOrigin !== 'evento') return false;
      }
      if (when === 'origin:ocupacao' || hint.includes('ocupação')) {
        if (selectedOrigin !== 'ocupacao') return false;
      }
      if (when === 'effort' && !useEffort) return false;
      if (when === 'instinctAction' && !isInstinctAction) return false;

      if (['origin:evento', 'origin:ocupacao', 'effort', 'instinctAction'].includes(when)) {
        return true;
      }

      return (
        when === 'always' ||
        when === `ins:${primaryInstinct}` ||
        (secondaryInstinct && when === `ins:${secondaryInstinct}`) ||
        (selectedSkill && when === `skill:${selectedSkill}`) ||
        (skillGroup && when === `group:${skillGroup}`)
      );
    };

    const inferTraitEffect = (descText) => {
      const lower = String(descText || '').toLowerCase();
      if (!lower) return null;

      const matchedInstinct = SYSTEM_DATA.instincts.find(i => lower.includes(i.toLowerCase()));
      const matchedSkill = [...SYSTEM_DATA.knowledges, ...SYSTEM_DATA.practices].find(s => lower.includes(s.toLowerCase()));
      const isCombatRangedOrMelee = lower.includes('pontaria') || lower.includes('distância') || lower.includes('corpo a corpo');

      const when = matchedSkill
        ? `skill:${matchedSkill}`
        : isCombatRangedOrMelee
          ? 'skill:Armas'
          : matchedInstinct
            ? `ins:${matchedInstinct}`
            : 'always';

      const dpMatch = lower.match(/gastar?\s*(\d+)\s*(?:pontos?\s*de\s*)?determina[çc][ãa]o/);
      const apMatch = lower.match(/gastar?\s*(\d+)\s*(?:pontos?\s*de\s*)?assimila[çc][ãa]o/);
      const costDp = dpMatch ? Number(dpMatch[1]) : 0;
      const costAp = apMatch ? Number(apMatch[1]) : 0;
      const isOptional = Boolean(
        costDp ||
        costAp ||
        lower.includes('pode ') ||
        lower.includes('quando ') ||
        lower.includes('em ataques') ||
        lower.includes('contra ')
      );

      const costTag = costDp ? ` (-${costDp} Det.)` : costAp ? ` (-${costAp} Assim.)` : '';

      if (/dobrar?\s*(?:os\s*)?(?:sucessos|joaninha)/.test(lower)) {
        return { when, type: 'doubleA', optional: isOptional, costDp, costAp, label: `Dobra Joaninhas${costTag}` };
      }
      if (/substitui|converte/.test(lower) && /cervos?\s*por\s*joaninha/.test(lower)) {
        const count = /qualquer|todos/.test(lower) ? 99 : 1;
        return { when, type: 'bToA', value: count, optional: isOptional, costDp, costAp, label: `${count === 99 ? 'Cervos' : '1 Cervo'} → Joaninha${costTag}` };
      }
      const addAMatch = lower.match(/\+(\d+)\s*(?:sucessos?|joaninha)/);
      if (addAMatch) {
        const val = Number(addAMatch[1]);
        return { when, type: 'addA', value: val, optional: isOptional, costDp, costAp, label: `+${val} Joaninha(s)${costTag}` };
      }
      const addBMatch = lower.match(/\+(\d+)\s*(?:adapta[çc][ãa]o|adapta[çc][õo]es|cervo)/);
      if (addBMatch) {
        const val = Number(addBMatch[1]);
        return { when, type: 'addB', value: val, optional: isOptional, costDp, costAp, label: `+${val} Cervo(s)${costTag}` };
      }
      const ignoreCMatch = lower.match(/(?:anula|ignora|remove)\s*(\d+)\s*(?:press[ãa]o|coruja)/);
      if (ignoreCMatch) {
        const val = Number(ignoreCMatch[1]);
        return { when, type: 'ignoreC', value: val, optional: isOptional, costDp, costAp, label: `Anula ${val} Coruja(s)${costTag}` };
      }
      if (/mant[eé]m\s*\+?1\s*dado/.test(lower)) {
        return { when, type: 'extraKeep', value: 1, optional: isOptional, costDp, costAp, label: `Mantém +1 dado${costTag}` };
      }
      if (/\+1\s*dado|\b1\s*dado\s*(?:extra|adicional)/.test(lower)) {
        return { when, type: 'extraDie', value: 1, optional: isOptional, costDp, costAp, label: `+1 dado${costTag}` };
      }

      return null;
    };

    const catalog = this.getAllTraits();
    const traitBonuses = this.state.traits
      .map((slot, slotIdx) => {
        if (!slot.name) return null;
        const matched = slot.effect
          ? slot
          : catalog.find(trait => trait.name.toLowerCase() === slot.name.trim().toLowerCase());

        const resolvedEffect = matched?.effect || inferTraitEffect(slot.desc || matched?.desc);
        const textHint = `${resolvedEffect?.label || ''} ${slot.desc || ''}`;
        if (!resolvedEffect || !matchesCondition(resolvedEffect.when, textHint)) return null;

        return {
          slotIdx: `trait-${slotIdx}`,
          source: 'trait',
          name: slot.name,
          optional: Boolean(resolvedEffect.optional),
          effect: resolvedEffect
        };
      })
      .filter(Boolean);

    const itemBonuses = getEquippedItemModifiers(this.state, matchesCondition);

    const skippedTypes = new Set(['aptitudeMod', 'aptitudeZero', 'healthMod', 'activeAction', 'freeInstinctAction', 'freeAssimilation', 'reroll']);
    const mutationBonuses = getEquippedMutations(this.state, this.catalogs.assimilacoes).flatMap(mut => {
      if (mut.locked) {
        return [{
          slotIdx: `${mut.id}-locked`,
          source: 'assimilation',
          name: mut.name,
          locked: true,
          effect: { label: `Requer Assimilação ${mut.minAssimilation}+` }
        }];
      }
      return mut.effects
        .filter(eff => !skippedTypes.has(eff.type) && matchesCondition(eff.when))
        .map((eff, effIdx) => ({
          slotIdx: `${mut.id}-${effIdx}`,
          source: 'assimilation',
          name: mut.name,
          optional: Boolean(eff.optional),
          effect: eff
        }));
    });

    return [...traitBonuses, ...itemBonuses, ...mutationBonuses];
  },

  refreshApplicableTraits() {
    const bar = document.getElementById('activeTraitsBar');
    if (!bar) return;

    const applicable = this.getApplicableTraits();
    if (!applicable.length) {
      bar.innerHTML = '';
      return;
    }

    const pills = applicable.map(item => {
      const isMutation = item.source === 'assimilation';
      const isItem = item.source === 'item';
      const bg = item.locked ? '#e5e5e5' : isMutation ? '#dce8ec' : isItem ? '#f3ead8' : '#ede6d6';
      const border = item.locked ? '#999' : isMutation ? 'var(--col-ass)' : isItem ? '#8a6220' : 'var(--col-instinto)';
      const checkedAttr = item.optional || item.locked ? '' : 'checked';
      const disabledAttr = item.locked ? 'disabled' : '';
      return `
        <label style="display:inline-flex; align-items:center; gap:5px; background:${bg}; border:1px solid ${border}; padding:2px 8px; border-radius:99px; font-size:0.8rem; opacity:${item.locked ? '0.65' : '1'}; cursor:${item.locked ? 'not-allowed' : 'pointer'};">
          <input type="checkbox" class="chk-trait-bonus" data-slot="${item.slotIdx}" ${checkedAttr} ${disabledAttr} />
          <strong>${item.name}</strong> <span class="muted">(${item.effect.label})</span>
        </label>
      `;
    }).join('');

    bar.innerHTML = `<span class="muted" style="font-weight:600;">Modificadores:</span>${pills}`;
  },

  refreshOriginSelect() {
    const char = this.state;
    const select = document.getElementById('rollOrigem');
    if (!select) return;

    const previousValue = select.value;
    select.innerHTML = `
      <option value="">Nenhuma</option>
      <option value="evento" ${char.eventUsed ? 'disabled' : ''}>Evento: ${char.definingEvent || '—'}</option>
      <option value="ocupacao" ${char.occupationUsed ? 'disabled' : ''}>Ocupação: ${char.occupation || '—'}</option>
    `;

    const stillAvailable = previousValue && !select.querySelector(`option[value="${previousValue}"]`)?.disabled;
    select.value = stillAvailable ? previousValue : '';
  },

  executeRoll() {
    if (this.pendingRoll) return;

    const char = this.state;
    const noteEl = document.getElementById('rollNote');
    noteEl.textContent = '';

    const equippedMuts = getEquippedMutations(char, this.catalogs.assimilacoes);
    const hasFreeAssimilation = equippedMuts.some(m => m.effects.some(e => e.type === 'freeAssimilation'));
    const hasFreeInstinct = equippedMuts.some(m => m.effects.some(e => e.type === 'freeInstinctAction'));

    const applicableTraits = this.getApplicableTraits();
    const activeTraits = [...document.querySelectorAll('.chk-trait-bonus:checked')]
      .map(checkbox => applicableTraits.find(item => String(item.slotIdx) === checkbox.dataset.slot))
      .filter(Boolean);

    const ignoreHealth = activeTraits.some(t => t.effect.type === 'ignoreHealthPenalty');
    const useAssimAsInstinct = activeTraits.some(t => t.effect.type === 'useAssimAsInstinct');

    const { instincts: effectiveInstincts, knowledges: effectiveKnowledges, practices: effectivePractices } = getEffectiveAptitudes(char, this.catalogs.assimilacoes);
    const healthStatus = getHealthPenalty(char, this.catalogs.assimilacoes, ignoreHealth);

    const primaryIdx = Number(document.getElementById('rollIns1').value);
    const isInstinctAction = document.getElementById('chkInstinto').checked;
    const useEffort = document.getElementById('chkEmpenho').checked;
    const selectedOrigin = document.getElementById('rollOrigem').value;

    const spentResources = { assimilation: 0, determination: 0, origin: '' };
    const dicePool = [];
    const dieReplacements = [];
    const extraTypedDice = [];
    let replaceBasePool = false;
    const modifiers = {
      A: 0, B: 0, C: 0, ignoreC: 0, bToA: 0, cToB: 0, extraDice: 0,
      perKeptDieA: 0, perKeptDieB: 0, discernimentoB: 0,
      doubleA: false, halveA: false, aToCIfTwo: false
    };
    let keepCount = 1;
    let testLabel = '';

    let extraApCost = healthStatus.extraAssimilationCost;
    let extraDpCost = 0;
    activeTraits.forEach(({ effect }) => {
      if (effect.costAp) extraApCost += effect.costAp;
      if (effect.costDp) extraDpCost += effect.costDp;
    });
    if (hasFreeAssimilation) extraApCost = 0;

    if (char.assimilationPoints < extraApCost) {
      noteEl.textContent = `Pontos de Assimilação insuficientes (exige ${extraApCost}).`;
      return;
    }
    if (char.determinationPoints < extraDpCost) {
      noteEl.textContent = `Pontos de Determinação insuficientes (exige ${extraDpCost}).`;
      return;
    }
    char.assimilationPoints -= extraApCost;
    char.determinationPoints -= extraDpCost;
    spentResources.assimilation += extraApCost;
    spentResources.determination += extraDpCost;

    activeTraits.forEach(({ effect }) => {
      if (effect.type === 'itemBundle' && effect.bundle) {
        const b = effect.bundle;
        modifiers.A += b.addA || 0;
        modifiers.B += b.addB || 0;
        modifiers.C += b.addC || 0;
        modifiers.ignoreC += b.ignoreC || 0;
        modifiers.bToA += b.bToA || 0;
        modifiers.extraDice += b.extraDice || 0;
        if (b.replacePool) replaceBasePool = true;
        (b.dice || []).forEach(d => extraTypedDice.push(d));
      }
      if (effect.type === 'addA') modifiers.A += effect.value;
      if (effect.type === 'addB') modifiers.B += effect.value;
      if (effect.type === 'addC') modifiers.C += effect.value;
      if (effect.type === 'bToA') modifiers.bToA += effect.value;
      if (effect.type === 'ignoreC') modifiers.ignoreC += effect.value;
      if (effect.type === 'cToB') modifiers.cToB += effect.value;
      if (effect.type === 'extraDie') modifiers.extraDice += effect.value;
      if (effect.type === 'extraKeep') keepCount += effect.value;
      if (effect.type === 'replaceDie') dieReplacements.push(effect);
      if (effect.type === 'perKeptDieA') modifiers.perKeptDieA += effect.value;
      if (effect.type === 'perKeptDieB') modifiers.perKeptDieB += effect.value;
      if (effect.type === 'discernimentoB') modifiers.discernimentoB += effect.value;
      if (effect.type === 'doubleA') modifiers.doubleA = true;
      if (effect.type === 'halveA') modifiers.halveA = true;
      if (effect.type === 'aToCIfTwo') modifiers.aToCIfTwo = true;
    });

    const assimilationLevel = 10 - char.determinationLevel;
    const primaryDiceCount = useAssimAsInstinct ? assimilationLevel : effectiveInstincts[primaryIdx];

    if (replaceBasePool) {
      testLabel = 'Teste de Item';
    } else if (isInstinctAction) {
      const secondaryIdx = Number(document.getElementById('rollIns2').value);
      if (!hasFreeInstinct && !hasFreeAssimilation) {
        if (char.assimilationPoints >= 1) {
          char.assimilationPoints -= 1;
          spentResources.assimilation += 1;
        } else if (char.determinationPoints >= 2) {
          char.determinationPoints -= 2;
          spentResources.determination += 2;
        } else {
          char.assimilationPoints += spentResources.assimilation;
          char.determinationPoints += spentResources.determination;
          noteEl.textContent = 'Sem pontos para Agir por Instinto.';
          return;
        }
      }

      const secondaryDiceCount = useAssimAsInstinct ? assimilationLevel : effectiveInstincts[secondaryIdx];
      const totalDice = primaryDiceCount + secondaryDiceCount + modifiers.extraDice;
      for (let count = 0; count < totalDice; count++) dicePool.push(12);
      keepCount += 1;
      testLabel = `${SYSTEM_DATA.instincts[primaryIdx]} + ${SYSTEM_DATA.instincts[secondaryIdx]} (Por Instinto)`;
    } else {
      const [group, skillIdx] = document.getElementById('rollSkill').value.split('-');
      const skillRank = group === 'c' ? effectiveKnowledges[Number(skillIdx)] : effectivePractices[Number(skillIdx)];
      const skillName = group === 'c' ? SYSTEM_DATA.knowledges[Number(skillIdx)] : SYSTEM_DATA.practices[Number(skillIdx)];

      for (let count = 0; count < primaryDiceCount; count++) dicePool.push(6);
      for (let count = 0; count < skillRank + modifiers.extraDice; count++) dicePool.push(10);
      testLabel = `${SYSTEM_DATA.instincts[primaryIdx]} + ${skillName}`;
    }

    extraTypedDice.forEach(({ sides, count }) => {
      for (let i = 0; i < count; i++) dicePool.push(sides);
    });

    if (useEffort) {
      if (char.determinationPoints < 1) {
        char.assimilationPoints += spentResources.assimilation;
        char.determinationPoints += spentResources.determination;
        noteEl.textContent = 'Sem Determinação.';
        return;
      }
      char.determinationPoints -= 1;
      spentResources.determination += 1;
      keepCount += 1;
      testLabel += ' • Empenho';
    }

    if (selectedOrigin === 'evento') {
      char.eventUsed = true;
      spentResources.origin = 'evento';
      keepCount += 1;
      testLabel += ' • Evento';
    } else if (selectedOrigin === 'ocupacao') {
      char.occupationUsed = true;
      spentResources.origin = 'ocupacao';
      keepCount += 1;
      testLabel += ' • Ocupação';
    }

    if (activeTraits.length) {
      testLabel += ` [${activeTraits.map(item => item.name).join(', ')}]`;
    }

    dieReplacements.forEach(({ from, to, all }) => {
      let replacedCount = 0;
      for (let idx = 0; idx < dicePool.length; idx++) {
        if (dicePool[idx] === from) {
          dicePool[idx] = to;
          replacedCount++;
          if (!all && replacedCount >= 1) break;
        }
      }
    });

    if (healthStatus.dicePenalty > 0) {
      dicePool.splice(0, healthStatus.dicePenalty);
      testLabel += ` • Saúde (-${healthStatus.dicePenalty}d)`;

      if (!dicePool.length) {
        char.assimilationPoints += spentResources.assimilation;
        char.determinationPoints += spentResources.determination;
        if (spentResources.origin === 'evento') char.eventUsed = false;
        if (spentResources.origin === 'ocupacao') char.occupationUsed = false;
        noteEl.textContent = 'Sem dados restantes após penalidade de Saúde.';
        return;
      }
    }

    const rolledDice = dicePool.map(sides => ({
      sides,
      symbols: SYSTEM_DATA.dieFaces[sides][Math.floor(Math.random() * sides)]
    }));

    const rankDie = die =>
      countSymbol(die.symbols, 'A') * 100 +
      countSymbol(die.symbols, 'B') * 10 -
      countSymbol(die.symbols, 'C') * 30;

    const bestIndices = rolledDice
      .map((_, index) => index)
      .sort((a, b) => rankDie(rolledDice[b]) - rankDie(rolledDice[a]));

    this.pendingRoll = {
      label: testLabel,
      dice: rolledDice,
      keepCount: Math.min(keepCount, rolledDice.length),
      selected: new Set(bestIndices.slice(0, keepCount)),
      modifiers,
      spentResources,
      rerolled: false,
      rolling: true
    };

    this.saveState();
    this.refreshFrontUI();
    this.refreshOriginSelect();
    this.refreshApplicableTraits();
    this.renderPendingDice();
  },

  rerollPendingDice() {
    if (!this.pendingRoll || this.pendingRoll.rerolled) return;
    const char = this.state;
    const equippedMuts = getEquippedMutations(char, this.catalogs.assimilacoes);
    const hasFreeAssimilation = equippedMuts.some(m => m.effects.some(e => e.type === 'freeAssimilation'));
    const cost = hasFreeAssimilation ? 0 : 1;

    if (char.assimilationPoints < cost) {
      document.getElementById('rollNote').textContent = 'Sem Assimilação para rerrolar.';
      return;
    }

    char.assimilationPoints -= cost;
    this.pendingRoll.spentResources.assimilation += cost;
    this.pendingRoll.rerolled = true;
    this.pendingRoll.label += ' • Rerrolado';
    this.pendingRoll.dice = this.pendingRoll.dice.map(die => ({
      sides: die.sides,
      symbols: SYSTEM_DATA.dieFaces[die.sides][Math.floor(Math.random() * die.sides)]
    }));
    this.pendingRoll.rolling = true;

    this.saveState();
    this.refreshFrontUI();
    this.renderPendingDice();
  },

  cancelPendingRoll() {
    if (!this.pendingRoll) return;
    const char = this.state;
    const spent = this.pendingRoll.spentResources || { assimilation: 0, determination: 0, origin: '' };

    const maxAssim = 10 - char.determinationLevel;
    char.assimilationPoints = Math.min(maxAssim, char.assimilationPoints + (spent.assimilation || 0));
    char.determinationPoints = Math.min(char.determinationLevel, char.determinationPoints + (spent.determination || 0));

    if (spent.origin === 'evento') char.eventUsed = false;
    if (spent.origin === 'ocupacao') char.occupationUsed = false;

    this.pendingRoll = null;
    this.saveState();
    this.refreshFrontUI();
    this.refreshOriginSelect();
    this.refreshApplicableTraits();
    this.renderPendingDice();

    const noteEl = document.getElementById('rollNote');
    if (noteEl) noteEl.textContent = 'Rolagem cancelada e pontos reembolsados.';
  },

  canRerollCurrentTest() {
    const isInstinctAction = document.getElementById('chkInstinto')?.checked;
    if (isInstinctAction) return false;
    const [group, idx] = (document.getElementById('rollSkill')?.value || 'c-0').split('-');
    const skillName = group === 'c' ? SYSTEM_DATA.knowledges[Number(idx)] : SYSTEM_DATA.practices[Number(idx)];
    const skillGroup = group === 'c' ? 'knowledges' : 'practices';

    return getEquippedMutations(this.state, this.catalogs.assimilacoes).some(mut =>
      mut.effects.some(eff =>
        eff.type === 'reroll' && (eff.when === `skill:${skillName}` || eff.when === `group:${skillGroup}`)
      )
    );
  },

  renderPendingDice() {
    const tray = document.getElementById('diceTray');
    const preview = document.getElementById('rollTotalPreview');
    const confirmBtn = document.getElementById('btnConfirmRoll');
    const rollBtn = document.getElementById('btnRoll');
    const rerollBtn = document.getElementById('btnReroll');
    const cancelBtn = document.getElementById('btnCancelRoll');
    tray.innerHTML = '';

    if (!this.pendingRoll) {
      preview.innerHTML = '';
      confirmBtn.disabled = true;
      rollBtn.disabled = false;
      rerollBtn.style.display = 'none';
      if (cancelBtn) cancelBtn.style.display = 'none';
      return;
    }

    const roll = this.pendingRoll;
    const { dice, keepCount, selected, rolling, landed } = roll;

    rollBtn.disabled = true;
    rerollBtn.style.display = !rolling && !roll.rerolled && this.canRerollCurrentTest() ? 'inline-block' : 'none';
    if (cancelBtn) cancelBtn.style.display = 'inline-block';

    dice.forEach((die, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      const isKept = !rolling && selected.has(index);
      button.className = `die-btn die-d${die.sides}${rolling ? ' rolling' : ''}${landed ? ' landed' : ''}${isKept ? ' kept' : ''}`;
      button.style.setProperty('--i', index);
      button.title = rolling ? 'Rolando…' : (isKept ? 'Mantido — clique para descartar' : 'Clique para manter');
      button.innerHTML = renderDieFace(die.sides, rolling ? '' : die.symbols);
      tray.appendChild(button);
      if (rolling) return;

      button.addEventListener('click', () => {
        if (selected.has(index)) {
          selected.delete(index);
        } else {
          selected.add(index);
          if (selected.size > keepCount) {
            const oldestSelection = selected.values().next().value;
            selected.delete(oldestSelection);
          }
        }
        this.renderPendingDice();
      });
    });
    roll.landed = false;

    if (rolling) {
      preview.innerHTML = '<em class="muted">Rolando os dados…</em>';
      confirmBtn.disabled = true;
      this.animateRoll(roll);
      return;
    }

    const totals = calculateRollTotals(this.pendingRoll);
    preview.innerHTML = `
      <span style="display:inline-flex; align-items:center; gap:10px;">
        <strong>Mantidos (${selected.size}/${keepCount}):</strong>
        <span class="sym-badge sym-A">${totals.A} ${getSymbolIcon('A', true)}</span>
        <span class="sym-badge sym-B">${totals.B} ${getSymbolIcon('B', true)}</span>
        <span class="sym-badge sym-C">${totals.C} ${getSymbolIcon('C', true)}</span>
      </span>
    `;
    confirmBtn.disabled = selected.size === 0;
  },

  animateRoll(roll) {
    const buttons = [...document.querySelectorAll('#diceTray .die-btn')];
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = reduceMotion ? 0 : 650 + Math.min(buttons.length, 10) * 45;

    const shuffle = setInterval(() => {
      buttons.forEach((button, index) => {
        const faces = SYSTEM_DATA.dieFaces[roll.dice[index].sides];
        const symbolsEl = button.querySelector('.die-symbols');
        if (symbolsEl) symbolsEl.outerHTML = dieSymbolsHTML(faces[Math.floor(Math.random() * faces.length)]);
      });
    }, 85);

    setTimeout(() => {
      clearInterval(shuffle);
      if (this.pendingRoll !== roll) return;
      roll.rolling = false;
      roll.landed = !reduceMotion;
      this.renderPendingDice();
    }, duration);
  },

  async confirmRoll() {
    if (!this.pendingRoll) return;
    const { label, dice, selected } = this.pendingRoll;

    await this.transport.sendRoll({
      system: this.id,
      playerId: this.state.playerId,
      player: this.state.name || 'Infectado(a)',
      testLabel: label,
      dice: dice.map((die, index) => ({
        sides: die.sides,
        symbols: die.symbols,
        kept: selected.has(index)
      })),
      totals: calculateRollTotals(this.pendingRoll)
    });

    this.pendingRoll = null;
    this.renderPendingDice();
  }
};