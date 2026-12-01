function escapeHtml(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function createThreatId(prefix = 'thr') {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function getThreatDiceSummary(threat) {
  const parts = [];
  if (threat.d6 > 0) parts.push(`${threat.d6}d6`);
  if (threat.d10 > 0) parts.push(`${threat.d10}d10`);
  if (threat.d12 > 0) parts.push(`${threat.d12}d12`);
  return parts.length ? parts.join(' + ') : 'Sem dados';
}

export function renderThreatsTab(core, container) {
  core.state.threats = Array.isArray(core.state.threats) ? core.state.threats : [];
  const threats = core.state.threats;
  const mediaTokens = (core.state.media || []).filter(m => m.type === 'token' || m.type === 'image');

  container.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:8px; margin-bottom:12px;">
      <div>
        <h2 style="margin:0; font-family:'Cinzel', serif;">Ameaças em Conflito</h2>
        <p class="gm-muted" style="margin:4px 0 0;">
          Agentes, criaturas ou tensões com interesses próprios, pool de dados próprio, ativações e acumulação de Neutralização.
        </p>
      </div>
    </div>

    <form id="frmCreateThreat" style="background:#fffdf8; border:1px solid #d5c5a8; border-radius:6px; padding:10px; margin-bottom:14px; display:flex; flex-direction:column; gap:8px;">
      <div style="display:flex; flex-wrap:wrap; gap:8px;">
        <input
          type="text"
          id="thrName"
          placeholder="Nome da Ameaça (ex: Javalobo Alfa ou Bando Condores)"
          required
          style="flex:2; min-width:180px; padding:6px 8px; border-radius:5px; border:1px solid #9c8665;"
        />
        <select
          id="thrCategory"
          style="flex:1; min-width:140px; padding:6px 8px; border-radius:5px; border:1px solid #9c8665; background:#fffdf9;"
        >
          <option value="Criatura Assimilada">Criatura Assimilada</option>
          <option value="Facção / Grupo">Facção / Grupo</option>
          <option value="Perigo / Ambiente">Perigo / Ambiente</option>
          <option value="Indivíduo Hostil">Indivíduo Hostil</option>
        </select>
        <select
          id="thrObjectiveRole"
          title="Papel da Neutralização no Conflito"
          style="padding:6px 8px; border-radius:5px; border:1px solid #9c8665; background:#fffdf9;"
        >
          <option value="principal">Neutralizar = Obj. Principal</option>
          <option value="secundario">Neutralizar = Obj. Secundário</option>
        </select>
      </div>

      <input
        type="text"
        id="thrIntent"
        placeholder="Interesse / Intenção na cena (ex: encurralar os Infectados, saquear suprimentos...)"
        style="width:100%; box-sizing:border-box; padding:6px 8px; border-radius:5px; border:1px solid #9c8665;"
      />

      <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center; font-size:0.78rem;">
        <label class="gm-muted">d6:
          <input type="number" id="thrD6" min="0" max="12" value="2" style="width:46px; padding:3px 5px; border-radius:4px; border:1px solid #9c8665;" />
        </label>
        <label class="gm-muted">d10:
          <input type="number" id="thrD10" min="0" max="12" value="1" style="width:46px; padding:3px 5px; border-radius:4px; border:1px solid #9c8665;" />
        </label>
        <label class="gm-muted">d12:
          <input type="number" id="thrD12" min="0" max="12" value="0" style="width:46px; padding:3px 5px; border-radius:4px; border:1px solid #9c8665;" />
        </label>
        <label class="gm-muted">Meta Neutralização:
          <input type="number" id="thrNeutralTarget" min="1" max="30" value="4" style="width:52px; padding:3px 5px; border-radius:4px; border:1px solid #9c8665;" />
        </label>
        <select
          id="thrMediaId"
          style="flex:1; min-width:150px; padding:5px 7px; border-radius:5px; border:1px solid #9c8665; background:#fffdf9;"
        >
          <option value="">Token / Imagem da Mídia (opcional)</option>
          ${mediaTokens.map(m => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.title)}</option>`).join('')}
        </select>
        <button type="submit" class="gm-btn gm-btn-gold">+ Adicionar Ameaça</button>
      </div>
    </form>

    <div id="threatsList" style="display:flex; flex-direction:column; gap:10px;">
      ${threats.length ? threats.map(th => {
        const neutralCurrent = Number(th.neutralCurrent) || 0;
        const neutralTarget = Math.max(1, Number(th.neutralTarget) || 4);
        const neutralizada = Boolean(th.neutralized) || neutralCurrent >= neutralTarget;
        const pct = Math.min(100, Math.round((neutralCurrent / neutralTarget) * 100));
        const activations = Array.isArray(th.activations) ? th.activations : [];

        return `
          <div
            class="gm-threat-card"
            data-tid="${escapeHtml(th.id)}"
            style="background:#fffdf8; border:1px solid ${neutralizada ? '#9ca3af' : '#c69c53'}; border-radius:6px; padding:10px; opacity:${neutralizada ? '0.78' : '1'};"
          >
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap;">
              <div>
                <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                  <strong style="font-size:0.95rem; font-family:'Cinzel', serif;">${escapeHtml(th.name)}</strong>
                  <span class="gm-muted" style="font-size:0.74rem;">[${escapeHtml(th.category || 'Ameaça')}]</span>
                  <span style="font-size:0.72rem; padding:2px 6px; border-radius:4px; font-weight:700; background:${neutralizada ? '#e5e7eb' : '#fee2e2'}; color:${neutralizada ? '#374151' : '#991b1b'};">
                    ${neutralizada ? 'NEUTRALIZADA' : 'ATIVA'}
                  </span>
                  <span class="gm-muted" style="font-size:0.72rem;">
                    ${th.objectiveRole === 'secundario' ? 'Obj. Secundário' : 'Obj. Principal'}
                  </span>
                </div>
                ${th.intent ? `<p style="margin:4px 0 0; font-size:0.8rem; color:#4a3d2c;"><strong>Interesse:</strong> ${escapeHtml(th.intent)}</p>` : ''}
                <div class="gm-muted" style="font-size:0.75rem; margin-top:3px;">
                  <strong>Dados no turno do Assimilador:</strong> ${escapeHtml(getThreatDiceSummary(th))}
                </div>
              </div>

              <div style="display:flex; gap:5px; flex-wrap:wrap; align-items:center;">
                ${th.mediaId ? `
                  <button type="button" class="gm-btn gm-btn-gold btn-thr-token" data-tid="${escapeHtml(th.id)}" style="padding:4px 8px; font-size:0.74rem;">
                    Soltar Token
                  </button>
                ` : ''}
                <button type="button" class="gm-btn btn-thr-toggle-neutral" data-tid="${escapeHtml(th.id)}" style="padding:4px 8px; font-size:0.74rem;">
                  ${neutralizada ? 'Reativar' : 'Marcar Neutralizada'}
                </button>
                <button type="button" class="gm-btn gm-btn-red btn-thr-delete" data-tid="${escapeHtml(th.id)}" style="padding:4px 8px; font-size:0.74rem;" title="Excluir ameaça">
                  ×
                </button>
              </div>
            </div>

            <div style="margin-top:8px;">
              <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.76rem; margin-bottom:4px;">
                <span><strong>Neutralização:</strong> ${neutralCurrent} / ${neutralTarget}</span>
                <div style="display:flex; gap:4px;">
                  <button type="button" class="gm-btn btn-thr-neut-dec" data-tid="${escapeHtml(th.id)}" style="padding:2px 7px; font-size:0.74rem;">-1</button>
                  <button type="button" class="gm-btn gm-btn-gold btn-thr-neut-inc" data-tid="${escapeHtml(th.id)}" style="padding:2px 7px; font-size:0.74rem;">+1</button>
                </div>
              </div>
              <div style="height:6px; background:#ede4d3; border-radius:999px; overflow:hidden;">
                <div style="height:100%; width:${pct}%; background:${neutralizada ? '#6b7280' : '#b3392b'}; transition:width 0.15s ease;"></div>
              </div>
            </div>

            <div style="margin-top:9px; border-top:1px dashed #d5c5a8; padding-top:7px;">
              <div style="font-size:0.75rem; font-weight:700; margin-bottom:5px;">Ativações</div>
              <div style="display:flex; flex-direction:column; gap:4px; margin-bottom:6px;">
                ${activations.length ? activations.map(act => `
                  <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; background:#f9f4e8; border:1px solid #e2d5bc; border-radius:4px; padding:4px 7px; font-size:0.75rem;">
                    <span>
                      <strong>[${escapeHtml(act.cost || 'C')}]</strong> ${escapeHtml(act.description)}
                    </span>
                    <div style="display:flex; gap:4px; flex-shrink:0;">
                      <button
                        type="button"
                        class="gm-btn btn-thr-act-log"
                        data-tid="${escapeHtml(th.id)}"
                        data-aid="${escapeHtml(act.id)}"
                        style="padding:2px 6px; font-size:0.7rem;"
                        title="Registrar ativação na mesa"
                      >Registrar</button>
                      <button
                        type="button"
                        class="gm-btn gm-btn-red btn-thr-act-del"
                        data-tid="${escapeHtml(th.id)}"
                        data-aid="${escapeHtml(act.id)}"
                        style="padding:2px 6px; font-size:0.7rem;"
                        title="Remover ativação"
                      >×</button>
                    </div>
                  </div>
                `).join('') : '<span class="gm-muted" style="font-size:0.73rem;">Nenhuma ativação cadastrada ainda.</span>'}
              </div>

              <div style="display:flex; gap:5px; flex-wrap:wrap; align-items:center;">
                <input
                  type="text"
                  class="inp-act-cost"
                  data-tid="${escapeHtml(th.id)}"
                  placeholder="Custo (ex: CC)"
                  style="width:82px; padding:4px 6px; font-size:0.74rem; border-radius:4px; border:1px solid #9c8665;"
                />
                <input
                  type="text"
                  class="inp-act-desc"
                  data-tid="${escapeHtml(th.id)}"
                  placeholder="Efeito da ativação (ex: avança sobre o alvo e causa dano)"
                  style="flex:1; min-width:160px; padding:4px 6px; font-size:0.74rem; border-radius:4px; border:1px solid #9c8665;"
                />
                <button type="button" class="gm-btn btn-thr-act-add" data-tid="${escapeHtml(th.id)}" style="padding:4px 8px; font-size:0.74rem;">
                  + Ativação
                </button>
              </div>
            </div>
          </div>
        `;
      }).join('') : '<p class="gm-muted">Nenhuma ameaça cadastrada para este Conflito ainda.</p>'}
    </div>
  `;

  const saveAndRerender = () => {
    core.save();
    renderThreatsTab(core, container);
  };

  container.querySelector('#frmCreateThreat')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = (container.querySelector('#thrName')?.value || '').trim();
    if (!name) return;

    const category = container.querySelector('#thrCategory')?.value || 'Criatura Assimilada';
    const objectiveRole = container.querySelector('#thrObjectiveRole')?.value || 'principal';
    const intent = (container.querySelector('#thrIntent')?.value || '').trim();
    const d6 = Math.max(0, Number(container.querySelector('#thrD6')?.value) || 0);
    const d10 = Math.max(0, Number(container.querySelector('#thrD10')?.value) || 0);
    const d12 = Math.max(0, Number(container.querySelector('#thrD12')?.value) || 0);
    const neutralTarget = Math.max(1, Number(container.querySelector('#thrNeutralTarget')?.value) || 4);
    const mediaId = container.querySelector('#thrMediaId')?.value || '';

    const newThreat = {
      id: createThreatId('thr'),
      name,
      category,
      objectiveRole,
      intent,
      d6,
      d10,
      d12,
      neutralCurrent: 0,
      neutralTarget,
      neutralized: false,
      mediaId,
      activations: []
    };

    core.state.threats.unshift(newThreat);
    core.addLog(`Ameaça criada: "${name}" (${getThreatDiceSummary(newThreat)}).`);
    saveAndRerender();
  });

  container.querySelectorAll('.btn-thr-neut-inc').forEach(btn => {
    btn.addEventListener('click', () => {
      const th = threats.find(t => t.id === btn.dataset.tid);
      if (!th) return;
      const target = Math.max(1, Number(th.neutralTarget) || 4);
      th.neutralCurrent = Math.min(target, (Number(th.neutralCurrent) || 0) + 1);
      if (th.neutralCurrent >= target) {
        th.neutralized = true;
        core.addLog(`Ameaça "${th.name}" atingiu a Neutralização (${th.neutralCurrent}/${target}).`, { toTableFeed: true });
      }
      saveAndRerender();
    });
  });

  container.querySelectorAll('.btn-thr-neut-dec').forEach(btn => {
    btn.addEventListener('click', () => {
      const th = threats.find(t => t.id === btn.dataset.tid);
      if (!th) return;
      th.neutralCurrent = Math.max(0, (Number(th.neutralCurrent) || 0) - 1);
      if (th.neutralCurrent < Math.max(1, Number(th.neutralTarget) || 4)) {
        th.neutralized = false;
      }
      saveAndRerender();
    });
  });

  container.querySelectorAll('.btn-thr-toggle-neutral').forEach(btn => {
    btn.addEventListener('click', () => {
      const th = threats.find(t => t.id === btn.dataset.tid);
      if (!th) return;
      th.neutralized = !Boolean(th.neutralized);
      core.addLog(
        th.neutralized
          ? `Ameaça "${th.name}" marcada como neutralizada.`
          : `Ameaça "${th.name}" reativada no Conflito.`,
        { toTableFeed: true }
      );
      saveAndRerender();
    });
  });

  container.querySelectorAll('.btn-thr-token').forEach(btn => {
    btn.addEventListener('click', () => {
      const th = threats.find(t => t.id === btn.dataset.tid);
      if (!th?.mediaId) return;
      core.spawnTokenFromMedia?.(th.mediaId, 'enemy', '#ff4d41');
    });
  });

  container.querySelectorAll('.btn-thr-delete').forEach(btn => {
    btn.addEventListener('click', () => {
      const tid = btn.dataset.tid;
      const th = threats.find(t => t.id === tid);
      core.state.threats = threats.filter(t => t.id !== tid);
      if (th) core.addLog(`Ameaça removida: "${th.name}".`);
      saveAndRerender();
    });
  });

  container.querySelectorAll('.btn-thr-act-add').forEach(btn => {
    btn.addEventListener('click', () => {
      const tid = btn.dataset.tid;
      const th = threats.find(t => t.id === tid);
      if (!th) return;

      const costInput = container.querySelector(`.inp-act-cost[data-tid="${tid}"]`);
      const descInput = container.querySelector(`.inp-act-desc[data-tid="${tid}"]`);
      const description = (descInput?.value || '').trim();
      if (!description) return descInput?.focus();

      const cost = (costInput?.value || '').trim() || 'C';
      th.activations = Array.isArray(th.activations) ? th.activations : [];
      th.activations.push({
        id: createThreatId('act'),
        cost,
        description
      });
      saveAndRerender();
    });
  });

  container.querySelectorAll('.btn-thr-act-log').forEach(btn => {
    btn.addEventListener('click', () => {
      const th = threats.find(t => t.id === btn.dataset.tid);
      const act = (th?.activations || []).find(a => a.id === btn.dataset.aid);
      if (!th || !act) return;
      core.addLog(`Ativação de ${th.name} [${act.cost}]: ${act.description}`, { toTableFeed: true });
      core.setTab?.('ameacas');
    });
  });

  container.querySelectorAll('.btn-thr-act-del').forEach(btn => {
    btn.addEventListener('click', () => {
      const th = threats.find(t => t.id === btn.dataset.tid);
      if (!th) return;
      th.activations = (th.activations || []).filter(a => a.id !== btn.dataset.aid);
      saveAndRerender();
    });
  });
}