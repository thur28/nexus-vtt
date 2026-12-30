const NOTE_CATEGORIES = [
  'Sessão',
  'Enredo & Mistérios',
  'Facções & Rumores',
  'Pistas & Segredos',
  'Ideias de Cena'
];

const esc = (v = '') => String(v).replace(/[&<"]/g, m => ({ '&': '&amp;', '<': '&lt;', '"': '&quot;' }[m]));
const stamp = () => new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

export function renderNotesTab(core, host) {
  const state = core.state;
  state.scratchpad = typeof state.scratchpad === 'string' ? state.scratchpad : '';
  state.drafts = Array.isArray(state.drafts) ? state.drafts : [];
  state.notes = Array.isArray(state.notes) ? state.notes : [];

  let activeCat = 'Todas';
  let searchQuery = '';
  let editingDraftId = null;

  const renderDraftsHtml = () => {
    if (!state.drafts.length) return '<p class="gm-muted" style="margin:8px 0 0;">Nenhum rascunho salvo ainda.</p>';
    return `
      <div class="gm-grid-2" style="margin-top:10px;">
        ${state.drafts.map(d => `
          <div class="gm-subcard"${d.id === editingDraftId ? ' style="border-color:#c69c53;box-shadow:0 0 0 1px rgba(198,156,83,.35)"' : ''}>
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
              <div>
                <div style="font-weight:700;font-size:.88rem;">${esc(d.title || 'Rascunho')}</div>
                <div class="gm-muted" style="font-size:.7rem;">${esc(d.updatedAt || '')}</div>
              </div>
              <div style="display:flex;gap:4px;flex-wrap:wrap;">
                <button type="button" class="gm-btn gm-btn-gold btn-promote-draft" data-id="${esc(d.id)}" title="Promover para nota organizada">Virar Nota</button>
                <button type="button" class="gm-btn btn-edit-draft" data-id="${esc(d.id)}" title="Editar rascunho">Editar</button>
                <button type="button" class="gm-btn gm-btn-red btn-del-draft" data-id="${esc(d.id)}" title="Excluir rascunho">×</button>
              </div>
            </div>
            <p style="margin:8px 0 0;font-size:.82rem;line-height:1.45;white-space:pre-wrap;">${esc(d.content) || '—'}</p>
          </div>
        `).join('')}
      </div>`;
  };

  const renderCards = () => {
    const q = searchQuery.trim().toLowerCase();
    const list = state.notes
      .map((n, idx) => ({ ...n, _idx: idx }))
      .filter(n =>
        (activeCat === 'Todas' || n.category === activeCat) &&
        (!q || `${n.title} ${n.category} ${n.content}`.toLowerCase().includes(q))
      )
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));

    if (!list.length) return '<p class="gm-muted">Nenhuma anotação encontrada.</p>';

    return list.map(note => `
      <div class="gm-subcard"${note.pinned ? ' style="border-color:#c69c53;box-shadow:0 0 0 1px rgba(198,156,83,.35)"' : ''}>
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
          <div>
            <span class="gm-muted" style="font-size:.72rem;text-transform:uppercase">${esc(note.category)}</span>
            <div style="font-weight:700;font-size:.92rem">${note.pinned ? '★ ' : ''}${esc(note.title)}</div>
          </div>
          <div style="display:flex;gap:4px">
            <button type="button" class="gm-btn btn-pin-note ${note.pinned ? 'gm-btn-gold' : ''}" data-idx="${note._idx}" title="Fixar no topo">★</button>
            <button type="button" class="gm-btn gm-btn-red btn-del-note" data-idx="${note._idx}" title="Excluir nota">×</button>
          </div>
        </div>
        <p style="margin:8px 0 6px;font-size:.83rem;line-height:1.45;white-space:pre-wrap">${esc(note.content) || '—'}</p>
        <div class="gm-muted" style="font-size:.72rem">${esc(note.updatedAt)}</div>
      </div>`).join('');
  };

  const paint = () => {
    const editingDraft = editingDraftId ? state.drafts.find(d => d.id === editingDraftId) : null;

    host.innerHTML = `
      <div class="gm-card" style="margin-bottom:14px">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px">
          <h2 style="margin:0">Rascunho Rápido da Sessão</h2>
          <span class="gm-muted" id="lblScratchStatus">${editingDraft ? 'Editando rascunho salvo' : 'Salvo automaticamente'}</span>
        </div>
        <div class="gm-form-row" style="margin-bottom:8px;">
          <input type="text" id="inpDraftTitle" value="${esc(editingDraft?.title || '')}" placeholder="Título do rascunho (opcional)" style="flex:1;min-width:180px;"/>
          <button type="button" id="btnSaveDraft" class="gm-btn gm-btn-gold">${editingDraft ? 'Atualizar Rascunho' : '+ Salvar Rascunho'}</button>
          ${editingDraft ? '<button type="button" id="btnCancelDraftEdit" class="gm-btn">Cancelar</button>' : ''}
        </div>
        <textarea id="txtGmScratchpad" rows="4" placeholder="Anote aqui acontecimentos da sessão atual, lembretes imediatos, nomes improvisados ou decisões do grupo..." style="width:100%;box-sizing:border-box;padding:8px 10px;border-radius:6px;border:1px solid #9c8665;background:#fffdf9;color:#1f1913;font:inherit;font-size:.86rem;resize:vertical">${esc(state.scratchpad)}</textarea>
        <div id="gmDraftsList">${renderDraftsHtml()}</div>
      </div>
      <div class="gm-card">
        <h2>Notas Organizadas & Segredos</h2>
        <div class="gm-form-row">
          <input type="text" id="inpNoteTitle" placeholder="Título da anotação (ex: Pista do Laboratório)" style="flex:2;min-width:180px"/>
          <select id="selNoteCategory">${NOTE_CATEGORIES.map(c => `<option value="${c}">${c}</option>`).join('')}</select>
          <button type="button" id="btnAddNote" class="gm-btn gm-btn-gold">+ Salvar Nota</button>
        </div>
        <div class="gm-form-row">
          <textarea id="txtNoteContent" rows="3" placeholder="Detalhes, segredos, consequências ou ganchos..." style="flex:1;min-width:220px"></textarea>
        </div>
        <div class="gm-form-row" style="margin-top:6px;padding-top:10px;border-top:1px solid #d5c5a8">
          <input type="text" id="inpNoteSearch" value="${esc(searchQuery)}" placeholder="Filtrar notas por palavra-chave..." style="flex:1;min-width:180px"/>
          <div style="display:flex;flex-wrap:wrap;gap:5px">
            ${['Todas', ...NOTE_CATEGORIES].map(c => `<button type="button" class="gm-btn btn-note-cat ${c === activeCat ? 'gm-btn-gold' : ''}" data-cat="${c}">${c}</button>`).join('')}
          </div>
        </div>
        <div class="gm-grid-2" id="gmNotesGrid">${renderCards()}</div>
      </div>`;

    const grid = host.querySelector('#gmNotesGrid');
    const draftsList = host.querySelector('#gmDraftsList');
    const statusEl = host.querySelector('#lblScratchStatus');
    const scratchEl = host.querySelector('#txtGmScratchpad');
    const draftTitleEl = host.querySelector('#inpDraftTitle');

    scratchEl?.addEventListener('input', (e) => {
      state.scratchpad = e.target.value;
      core.save();
      if (statusEl && !editingDraftId) statusEl.textContent = 'Rascunho salvo';
    });

    host.querySelector('#btnSaveDraft')?.addEventListener('click', () => {
      const content = (scratchEl?.value || '').trim();
      const title = (draftTitleEl?.value || '').trim();
      if (!title && !content) return draftTitleEl?.focus();

      const finalTitle = title || `Rascunho ${state.drafts.length + 1}`;
      if (editingDraftId) {
        const target = state.drafts.find(d => d.id === editingDraftId);
        if (target) {
          target.title = finalTitle;
          target.content = content;
          target.updatedAt = `Editado em ${stamp()}`;
          core.addLog(`Rascunho "${finalTitle}" atualizado.`);
        }
        editingDraftId = null;
      } else {
        state.drafts.unshift({
          id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          title: finalTitle,
          content,
          updatedAt: `Salvo em ${stamp()}`
        });
        core.addLog(`Rascunho "${finalTitle}" salvo.`);
      }

      state.scratchpad = content;
      core.save();
      paint();
    });

    host.querySelector('#btnCancelDraftEdit')?.addEventListener('click', () => {
      editingDraftId = null;
      paint();
    });

    draftsList?.addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-promote-draft, .btn-edit-draft, .btn-del-draft');
      if (!btn) return;
      const id = btn.dataset.id;
      const idx = state.drafts.findIndex(d => d.id === id);
      if (idx === -1) return;

      if (btn.classList.contains('btn-promote-draft')) {
        const draft = state.drafts[idx];
        const category = activeCat !== 'Todas'
          ? activeCat
          : (host.querySelector('#selNoteCategory')?.value || 'Sessão');
        const noteTitle = (draft.title || 'Nota sem título').trim();
        state.notes.unshift({
          id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          title: noteTitle,
          category,
          content: draft.content || '',
          pinned: false,
          updatedAt: `Promovida de rascunho em ${stamp()}`
        });
        if (editingDraftId === id) editingDraftId = null;
        core.save();
        core.addLog(`Rascunho "${noteTitle}" promovido para nota (${category}).`);
        paint();
        return;
      }

      if (btn.classList.contains('btn-edit-draft')) {
        const target = state.drafts[idx];
        editingDraftId = target.id;
        state.scratchpad = target.content || '';
        core.save();
        paint();
      } else {
        const [removed] = state.drafts.splice(idx, 1);
        if (editingDraftId === id) editingDraftId = null;
        core.save();
        if (removed) core.addLog(`Rascunho "${removed.title}" excluído.`);
        paint();
      }
    });

    host.querySelector('#btnAddNote')?.addEventListener('click', () => {
      const titleEl = host.querySelector('#inpNoteTitle');
      const contentEl = host.querySelector('#txtNoteContent');
      const title = titleEl.value.trim();
      const content = contentEl.value.trim();
      if (!title && !content) return titleEl.focus();

      const finalTitle = title || 'Nota sem título';
      state.notes.unshift({
        id: `note-${Date.now()}`,
        title: finalTitle,
        category: host.querySelector('#selNoteCategory').value || 'Sessão',
        content,
        pinned: false,
        updatedAt: `Criada em ${stamp()}`
      });
      core.save();
      core.addLog(`Anotação "${finalTitle}" salva.`);
      paint();
    });

    grid?.addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-pin-note, .btn-del-note');
      if (!btn) return;
      const idx = Number(btn.dataset.idx);
      if (btn.classList.contains('btn-pin-note')) {
        if (!state.notes[idx]) return;
        state.notes[idx].pinned = !state.notes[idx].pinned;
      } else {
        state.notes.splice(idx, 1);
      }
      core.save();
      paint();
    });

    host.querySelector('#inpNoteSearch')?.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      if (grid) grid.innerHTML = renderCards();
    });

    host.querySelectorAll('.btn-note-cat').forEach(btn => {
      btn.addEventListener('click', () => {
        activeCat = btn.dataset.cat;
        paint();
      });
    });
  };

  paint();
}