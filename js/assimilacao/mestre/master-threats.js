const CATEGORIES = [
  'Criatura Assimilada',
  'Situação / Emergência',
  'Facção / Grupo',
  'Perigo / Ambiente',
  'Indivíduo Hostil'
];

const esc = (v = '') => String(v).replace(/[&<"]/g, m => ({ '&': '&amp;', '<': '&lt;', '"': '&quot;' }[m]));
const uid = (p = 'thr') => `${p}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
const clampInt = (v, min, max, fb) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fb;
};

function parseSecondaryList(raw = '') {
  return String(raw)
    .split(/[\n;]+/)
    .map(s => s.trim())
    .filter(Boolean)
    .map(text => ({ id: uid('obj'), text, done: false }));
}

function diceSummary(t) {
  const parts = [];
  if (t.d6 > 0) parts.push(`${t.d6}d6`);
  if (t.d10 > 0) parts.push(`${t.d10}d10`);
  if (t.d12 > 0) parts.push(`${t.d12}d12`);
  return parts.length ? parts.join(' + ') : 'Sem dados';
}

export function renderThreatsTab(core, container) {
  const state = core.state;
  const threats = state.threats ??= [];
  const mediaTokens = (state.media || []).filter(m => m.type === 'token' || m.type === 'image');

  container.innerHTML = `
    <div style="margin-bottom:10px;">
      <h2 style="margin:0;font-family:'Cinzel',serif;">Conflitos, Situações & Ameaças</h2>
      <p class="gm-muted" style="margin:4px 0 0;">Cada conflito ou situação tem seu próprio objetivo principal e seus próprios objetivos secundários.</p>
    </div>

    <form id="frmCreateThreat" style="background:#fffdf8;border:1px solid #d5c5a8;border-radius:6px;padding:10px;margin-bottom:14px;display:flex;flex-direction:column;gap:8px;">
      <div style="display:flex;flex-wrap:wrap;gap:8px;">
        <input type="text" id="thrName" placeholder="Nome (ex: Casa em Chamas, Javalobo Alfa)" required style="flex:2;min-width:180px;padding:6px 8px;border-radius:5px;border:1px solid #9c8665;"/>
        <select id="thrCategory" style="flex:1;min-width:150px;padding:6px 8px;border-radius:5px;border:1px solid #9c8665;background:#fffdf9;">
          ${CATEGORIES.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}
        </select>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;">
        <div>
          <label for="thrMainObj" style="display:block;font-size:.73rem;font-weight:700;margin-bottom:3px;">Objetivo Principal deste Conflito</label>
          <input type="text" id="thrMainObj" placeholder="Ex: Evacuar os civis antes do colapso..." style="width:100%;box-sizing:border-box;padding:6px 8px;border-radius:5px;border:1px solid #9c8665;"/>
        </div>
        <div>
          <label for="thrSecondaryDraft" style="display:block;font-size:.73rem;font-weight:700;margin-bottom:3px;">Objetivos Secundários (separe por ; ou linha)</label>
          <input type="text" id="thrSecondaryDraft" placeholder="Ex: Salvar criança no sótão; Abrir rota nos fundos" style="width:100%;box-sizing:border-box;padding:6px 8px;border-radius:5px;border:1px solid #9c8665;"/>
        </div>
      </div>

      <input type="text" id="thrIntent" placeholder="Pressão / Intenção da cena (ex: fogo se espalha, civis presos no 2º andar...)" style="width:100%;box-sizing:border-box;padding:6px 8px;border-radius:5px;border:1px solid #9c8665;"/>
      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:.78rem;">
        <label class="gm-muted">d6:<input type="number" id="thrD6" min="0" max="12" value="2" style="width:46px;padding:3px 5px;border-radius:4px;border:1px solid #9c8665;"/></label>
        <label class="gm-muted">d10:<input type="number" id="thrD10" min="0" max="12" value="1" style="width:46px;padding:3px 5px;border-radius:4px;border:1px solid #9c8665;"/></label>
        <label class="gm-muted">d12:<input type="number" id="thrD12" min="0" max="12" value="0" style="width:46px;padding:3px 5px;border-radius:4px;border:1px solid #9c8665;"/></label>
        <label class="gm-muted">Meta:<input type="number" id="thrNeutralTarget" min="1" max="30" value="4" style="width:52px;padding:3px 5px;border-radius:4px;border:1px solid #9c8665;"/></label>
        <select id="thrMediaId" style="flex:1;min-width:150px;padding:5px 7px;border-radius:5px;border:1px solid #9c8665;background:#fffdf9;">
          <option value="">Token / Imagem da Mídia (opcional)</option>
          ${mediaTokens.map(m => `<option value="${esc(m.id)}">${esc(m.title)}</option>`).join('')}
        </select>
        <button type="submit" class="gm-btn gm-btn-gold">+ Adicionar</button>
      </div>
    </form>

    <div id="threatsList" style="display:flex;flex-direction:column;gap:10px;">
      ${threats.length ? threats.map(th => {
        const cur = Number(th.neutralCurrent) || 0;
        const target = Math.max(1, Number(th.neutralTarget) || 4);
        const done = Boolean(th.neutralized) || cur >= target;
        const pct = Math.min(100, Math.round((cur / target) * 100));
        const acts = Array.isArray(th.activations) ? th.activations : [];
        const secs = Array.isArray(th.secondaryObjectives) ? th.secondaryObjectives : [];
        const secDone = secs.filter(o => o.done).length;
        const mainObjText = String(th.mainObjective || '').trim();
        const mainObjDone = Boolean(th.mainObjectiveDone);

        return `
          <div class="gm-threat-card" data-tid="${esc(th.id)}" style="background:#fffdf8;border:1px solid ${done ? '#9ca3af' : '#c69c53'};border-radius:6px;padding:10px;opacity:${done ? '.78' : '1'};">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">
              <div>
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  <strong style="font-size:.95rem;font-family:'Cinzel',serif;">${esc(th.name)}</strong>
                  <span class="gm-muted" style="font-size:.74rem;">[${esc(th.category || 'Ameaça')}]</span>
                  <span style="font-size:.72rem;padding:2px 6px;border-radius:4px;font-weight:700;background:${done ? '#e5e7eb' : '#fee2e2'};color:${done ? '#374151' : '#991b1b'};">${done ? 'RESOLVIDA' : 'ATIVA'}</span>
                </div>
                ${th.intent ? `<p style="margin:4px 0 0;font-size:.8rem;color:#4a3d2c;"><strong>Pressão/Intenção:</strong> ${esc(th.intent)}</p>` : ''}
                <div class="gm-muted" style="font-size:.75rem;margin-top:3px;"><strong>Dados:</strong> ${esc(diceSummary(th))}</div>
              </div>
              <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;">
                ${th.mediaId ? `<button type="button" class="gm-btn gm-btn-gold btn-thr-token" data-tid="${esc(th.id)}" style="padding:4px 8px;font-size:.74rem;">Soltar Token</button>` : ''}
                <button type="button" class="gm-btn btn-thr-toggle-neutral" data-tid="${esc(th.id)}" style="padding:4px 8px;font-size:.74rem;">${done ? 'Reativar' : 'Marcar Resolvida'}</button>
                <button type="button" class="gm-btn gm-btn-red btn-thr-delete" data-tid="${esc(th.id)}" style="padding:4px 8px;font-size:.74rem;">×</button>
              </div>
            </div>

            <div style="margin-top:8px;background:#fdf9f0;border:1px solid #e2d5bc;border-radius:5px;padding:7px 8px;">
              <div style="font-size:.74rem;font-weight:700;margin-bottom:4px;">Objetivo Principal</div>
              ${mainObjText ? `
                <label style="display:flex;align-items:center;gap:6px;font-size:.78rem;cursor:pointer;margin:0 0 6px;">
                  <input type="checkbox" class="chk-main-obj" data-tid="${esc(th.id)}" ${mainObjDone ? 'checked' : ''}/>
                  <span style="${mainObjDone ? 'text-decoration:line-through;opacity:.7;' : ''}">${esc(mainObjText)}</span>
                </label>
              ` : '<div class="gm-muted" style="font-size:.73rem;margin-bottom:6px;">Nenhum objetivo principal definido.</div>'}
              <div style="display:flex;gap:5px;flex-wrap:wrap;">
                <input type="text" class="inp-main-obj" data-tid="${esc(th.id)}" value="${esc(mainObjText)}" placeholder="Definir ou editar objetivo principal..." style="flex:1;min-width:170px;padding:4px 6px;font-size:.74rem;border-radius:4px;border:1px solid #9c8665;"/>
                <button type="button" class="gm-btn btn-main-obj-save" data-tid="${esc(th.id)}" style="padding:4px 8px;font-size:.74rem;">Salvar Principal</button>
              </div>
            </div>

            <div style="margin-top:8px;">
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:.76rem;margin-bottom:4px;">
                <span><strong>Progresso / Neutralização:</strong> ${cur} / ${target}</span>
                <div style="display:flex;gap:4px;">
                  <button type="button" class="gm-btn btn-thr-neut-dec" data-tid="${esc(th.id)}" style="padding:2px 7px;font-size:.74rem;">-1</button>
                  <button type="button" class="gm-btn gm-btn-gold btn-thr-neut-inc" data-tid="${esc(th.id)}" style="padding:2px 7px;font-size:.74rem;">+1</button>
                </div>
              </div>
              <div style="height:6px;background:#ede4d3;border-radius:999px;overflow:hidden;">
                <div style="height:100%;width:${pct}%;background:${done ? '#6b7280' : '#b3392b'};"></div>
              </div>
            </div>

            <div style="margin-top:9px;border-top:1px dashed #d5c5a8;padding-top:7px;">
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:.75rem;font-weight:700;margin-bottom:5px;">
                <span>Objetivos Secundários</span>
                <span class="gm-muted">${secDone}/${secs.length} concluídos</span>
              </div>
              <div style="display:flex;flex-direction:column;gap:4px;margin-bottom:6px;">
                ${secs.length ? secs.map(s => `
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;background:#fdf9f0;border:1px solid #e2d5bc;border-radius:4px;padding:4px 7px;font-size:.75rem;">
                    <label style="display:flex;align-items:center;gap:6px;cursor:pointer;margin:0;flex:1;">
                      <input type="checkbox" class="chk-sec-obj" data-tid="${esc(th.id)}" data-oid="${esc(s.id)}" ${s.done ? 'checked' : ''}/>
                      <span style="${s.done ? 'text-decoration:line-through;opacity:.7;' : ''}">${esc(s.text)}</span>
                    </label>
                    <button type="button" class="gm-btn gm-btn-red btn-sec-obj-del" data-tid="${esc(th.id)}" data-oid="${esc(s.id)}" style="padding:2px 6px;font-size:.7rem;">×</button>
                  </div>
                `).join('') : '<span class="gm-muted" style="font-size:.73rem;">Nenhum objetivo secundário definido.</span>'}
              </div>
              <div style="display:flex;gap:5px;flex-wrap:wrap;">
                <input type="text" class="inp-sec-obj" data-tid="${esc(th.id)}" placeholder="Adicionar objetivo secundário..." style="flex:1;min-width:170px;padding:4px 6px;font-size:.74rem;border-radius:4px;border:1px solid #9c8665;"/>
                <button type="button" class="gm-btn btn-sec-obj-add" data-tid="${esc(th.id)}" style="padding:4px 8px;font-size:.74rem;">+ Obj. Secundário</button>
              </div>
            </div>

            <div style="margin-top:9px;border-top:1px dashed #d5c5a8;padding-top:7px;">
              <div style="font-size:.75rem;font-weight:700;margin-bottom:5px;">Ativações</div>
              <div style="display:flex;flex-direction:column;gap:4px;margin-bottom:6px;">
                ${acts.length ? acts.map(act => `
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;background:#f9f4e8;border:1px solid #e2d5bc;border-radius:4px;padding:4px 7px;font-size:.75rem;">
                    <span><strong>[${esc(act.cost || 'C')}]</strong> ${esc(act.description)}</span>
                    <div style="display:flex;gap:4px;flex-shrink:0;">
                      <button type="button" class="gm-btn btn-thr-act-log" data-tid="${esc(th.id)}" data-aid="${esc(act.id)}" style="padding:2px 6px;font-size:.7rem;">Registrar</button>
                      <button type="button" class="gm-btn gm-btn-red btn-thr-act-del" data-tid="${esc(th.id)}" data-aid="${esc(act.id)}" style="padding:2px 6px;font-size:.7rem;">×</button>
                    </div>
                  </div>
                `).join('') : '<span class="gm-muted" style="font-size:.73rem;">Nenhuma ativação cadastrada ainda.</span>'}
              </div>
              <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;">
                <input type="text" class="inp-act-cost" data-tid="${esc(th.id)}" placeholder="Custo (ex: CC)" style="width:82px;padding:4px 6px;font-size:.74rem;border-radius:4px;border:1px solid #9c8665;"/>
                <input type="text" class="inp-act-desc" data-tid="${esc(th.id)}" placeholder="Efeito da ativação..." style="flex:1;min-width:160px;padding:4px 6px;font-size:.74rem;border-radius:4px;border:1px solid #9c8665;"/>
                <button type="button" class="gm-btn btn-thr-act-add" data-tid="${esc(th.id)}" style="padding:4px 8px;font-size:.74rem;">+ Ativação</button>
              </div>
            </div>
          </div>`;
      }).join('') : '<p class="gm-muted">Nenhuma ameaça ou situação cadastrada para este Conflito ainda.</p>'}
    </div>`;

  const saveAndRerender = () => {
    core.save();
    renderThreatsTab(core, container);
  };

  container.querySelector('#frmCreateThreat')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = (container.querySelector('#thrName')?.value || '').trim();
    if (!name) return;

    const mainObj = (container.querySelector('#thrMainObj')?.value || '').trim();
    const item = {
      id: uid('thr'),
      name,
      category: container.querySelector('#thrCategory')?.value || 'Criatura Assimilada',
      objectiveRole: 'principal',
      mainObjective: mainObj,
      mainObjectiveDone: false,
      intent: (container.querySelector('#thrIntent')?.value || '').trim(),
      d6: clampInt(container.querySelector('#thrD6')?.value, 0, 12, 0),
      d10: clampInt(container.querySelector('#thrD10')?.value, 0, 12, 0),
      d12: clampInt(container.querySelector('#thrD12')?.value, 0, 12, 0),
      neutralCurrent: 0,
      neutralTarget: clampInt(container.querySelector('#thrNeutralTarget')?.value, 1, 30, 4),
      neutralized: false,
      mediaId: container.querySelector('#thrMediaId')?.value || '',
      secondaryObjectives: parseSecondaryList(container.querySelector('#thrSecondaryDraft')?.value || ''),
      activations: []
    };

    threats.unshift(item);
    core.addLog(`Conflito/Ameaça criada: "${name}" (${diceSummary(item)}).`);
    saveAndRerender();
  });

  const listEl = container.querySelector('#threatsList');
  listEl?.addEventListener('change', (e) => {
    const mainChk = e.target.closest('.chk-main-obj');
    if (mainChk) {
      const th = threats.find(t => t.id === mainChk.dataset.tid);
      if (!th) return;
      th.mainObjectiveDone = mainChk.checked;
      core.addLog(`Objetivo principal de "${th.name}" ${th.mainObjectiveDone ? 'concluído' : 'reaberto'}.`, { toTableFeed: true });
      return saveAndRerender();
    }

    const secChk = e.target.closest('.chk-sec-obj');
    if (!secChk) return;
    const th = threats.find(t => t.id === secChk.dataset.tid);
    const obj = (th?.secondaryObjectives || []).find(o => o.id === secChk.dataset.oid);
    if (!obj) return;
    obj.done = secChk.checked;
    core.addLog(`Objetivo secundário "${obj.text}" (${th.name}) ${obj.done ? 'concluído' : 'reaberto'}.`, { toTableFeed: true });
    saveAndRerender();
  });

  listEl?.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const tid = btn.dataset.tid;
    const th = threats.find(t => t.id === tid);
    if (!th) return;
    const target = Math.max(1, Number(th.neutralTarget) || 4);

    if (btn.classList.contains('btn-main-obj-save')) {
      const inp = listEl.querySelector(`.inp-main-obj[data-tid="${tid}"]`);
      th.mainObjective = (inp?.value || '').trim();
      if (!th.mainObjective) th.mainObjectiveDone = false;
      core.addLog(`Objetivo principal de "${th.name}" atualizado: "${th.mainObjective || '—'}".`, { toTableFeed: true });
      return saveAndRerender();
    }
    if (btn.classList.contains('btn-thr-neut-inc')) {
      th.neutralCurrent = Math.min(target, (Number(th.neutralCurrent) || 0) + 1);
      if (th.neutralCurrent >= target) {
        th.neutralized = true;
        core.addLog(`"${th.name}" atingiu a Neutralização (${th.neutralCurrent}/${target}).`, { toTableFeed: true });
      }
      return saveAndRerender();
    }
    if (btn.classList.contains('btn-thr-neut-dec')) {
      th.neutralCurrent = Math.max(0, (Number(th.neutralCurrent) || 0) - 1);
      if (th.neutralCurrent < target) th.neutralized = false;
      return saveAndRerender();
    }
    if (btn.classList.contains('btn-thr-toggle-neutral')) {
      th.neutralized = !Boolean(th.neutralized);
      core.addLog(`"${th.name}" ${th.neutralized ? 'marcada como resolvida' : 'reativada no Conflito'}.`, { toTableFeed: true });
      return saveAndRerender();
    }
    if (btn.classList.contains('btn-thr-token')) {
      if (th.mediaId) core.spawnTokenFromMedia?.(th.mediaId, 'enemy', '#ff4d41');
      return;
    }
    if (btn.classList.contains('btn-thr-delete')) {
      state.threats = threats.filter(t => t.id !== tid);
      core.addLog(`Removida: "${th.name}".`);
      return saveAndRerender();
    }
    if (btn.classList.contains('btn-sec-obj-add')) {
      const inp = listEl.querySelector(`.inp-sec-obj[data-tid="${tid}"]`);
      const text = (inp?.value || '').trim();
      if (!text) return inp?.focus();
      th.secondaryObjectives = Array.isArray(th.secondaryObjectives) ? th.secondaryObjectives : [];
      th.secondaryObjectives.push({ id: uid('obj'), text, done: false });
      return saveAndRerender();
    }
    if (btn.classList.contains('btn-sec-obj-del')) {
      th.secondaryObjectives = (th.secondaryObjectives || []).filter(o => o.id !== btn.dataset.oid);
      return saveAndRerender();
    }
    if (btn.classList.contains('btn-thr-act-add')) {
      const costInp = listEl.querySelector(`.inp-act-cost[data-tid="${tid}"]`);
      const descInp = listEl.querySelector(`.inp-act-desc[data-tid="${tid}"]`);
      const description = (descInp?.value || '').trim();
      if (!description) return descInp?.focus();
      th.activations = Array.isArray(th.activations) ? th.activations : [];
      th.activations.push({ id: uid('act'), cost: (costInp?.value || '').trim() || 'C', description });
      return saveAndRerender();
    }
    if (btn.classList.contains('btn-thr-act-log')) {
      const act = (th.activations || []).find(a => a.id === btn.dataset.aid);
      if (!act) return;
      core.addLog(`Ativação de ${th.name} [${act.cost}]: ${act.description}`, { toTableFeed: true });
      core.setTab?.('ameacas');
      return;
    }
    if (btn.classList.contains('btn-thr-act-del')) {
      th.activations = (th.activations || []).filter(a => a.id !== btn.dataset.aid);
      saveAndRerender();
    }
  });
}