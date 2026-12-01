const NOTE_CATEGORIES = [
  'Sessão',
  'Enredo & Mistérios',
  'Facções & Rumores',
  'Pistas & Segredos',
  'Ideias de Cena'
];

export function renderNotesTab(core, host) {
  core.state.scratchpad = typeof core.state.scratchpad === 'string' ? core.state.scratchpad : '';
  core.state.notes = Array.isArray(core.state.notes) ? core.state.notes : [];

  let activeCat = 'Todas';
  let searchQuery = '';

  function paint() {
    const notes = core.state.notes;
    const q = searchQuery.trim().toLowerCase();

    const filtered = notes
      .map((n, idx) => ({ ...n, _idx: idx }))
      .filter(n => {
        const matchCat = activeCat === 'Todas' || n.category === activeCat;
        if (!matchCat) return false;
        if (!q) return true;
        return `${n.title} ${n.category} ${n.content}`.toLowerCase().includes(q);
      })
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));

    host.innerHTML = `
      <div class="gm-card" style="margin-bottom:14px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
          <h2 style="margin:0;">Rascunho Rápido da Sessão</h2>
          <span class="gm-muted" id="lblScratchStatus">Salvo automaticamente</span>
        </div>
        <textarea id="txtGmScratchpad" rows="4" placeholder="Anote aqui acontecimentos da sessão atual, lembretes imediatos, nomes improvisados ou decisões do grupo..." style="width:100%; box-sizing:border-box; padding:8px 10px; border-radius:6px; border:1px solid #9c8665; background:#fffdf9; color:#1f1913; font-family:inherit; font-size:0.86rem; resize:vertical;">${core.state.scratchpad}</textarea>
      </div>

      <div class="gm-card">
        <h2>Notas Organizadas & Segredos</h2>
        <div class="gm-form-row">
          <input type="text" id="inpNoteTitle" placeholder="Título da anotação (ex: Pista do Laboratório)" style="flex:2; min-width:180px;" />
          <select id="selNoteCategory">
            ${NOTE_CATEGORIES.map(cat => `<option value="${cat}">${cat}</option>`).join('')}
          </select>
          <button type="button" id="btnAddNote" class="gm-btn gm-btn-gold">+ Salvar Nota</button>
        </div>
        <div class="gm-form-row">
          <textarea id="txtNoteContent" rows="3" placeholder="Detalhes, segredos, consequências ou ganchos..." style="flex:1; min-width:220px;"></textarea>
        </div>

        <div class="gm-form-row" style="margin-top:6px; padding-top:10px; border-top:1px solid #d5c5a8;">
          <input type="text" id="inpNoteSearch" value="${searchQuery}" placeholder="Filtrar notas por palavra-chave..." style="flex:1; min-width:180px;" />
          <div style="display:flex; flex-wrap:wrap; gap:5px;">
            ${['Todas', ...NOTE_CATEGORIES].map(cat => `
              <button type="button" class="gm-btn btn-note-cat ${cat === activeCat ? 'gm-btn-gold' : ''}" data-cat="${cat}">
                ${cat}
              </button>
            `).join('')}
          </div>
        </div>

        <div class="gm-grid-2">
          ${filtered.length ? filtered.map(note => `
            <div class="gm-subcard" style="${note.pinned ? 'border-color:#c69c53; box-shadow:0 0 0 1px rgba(198,156,83,0.35);' : ''}">
              <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                <div>
                  <span class="gm-muted" style="font-size:0.72rem; text-transform:uppercase;">${note.category}</span>
                  <div style="font-weight:700; font-size:0.92rem;">${note.pinned ? '★ ' : ''}${note.title}</div>
                </div>
                <div style="display:flex; gap:4px;">
                  <button type="button" class="gm-btn btn-pin-note ${note.pinned ? 'gm-btn-gold' : ''}" data-idx="${note._idx}" title="Fixar no topo">★</button>
                  <button type="button" class="gm-btn gm-btn-red btn-del-note" data-idx="${note._idx}" title="Excluir nota">×</button>
                </div>
              </div>
              <p style="margin:8px 0 6px; font-size:0.83rem; line-height:1.45; white-space:pre-wrap;">${note.content || '—'}</p>
              <div class="gm-muted" style="font-size:0.72rem;">${note.updatedAt || ''}</div>
            </div>
          `).join('') : '<p class="gm-muted">Nenhuma anotação encontrada.</p>'}
        </div>
      </div>
    `;

    const scratchEl = host.querySelector('#txtGmScratchpad');
    const statusEl = host.querySelector('#lblScratchStatus');
    scratchEl?.addEventListener('input', () => {
      core.state.scratchpad = scratchEl.value;
      core.save();
      if (statusEl) statusEl.textContent = 'Rascunho salvo';
    });

    host.querySelector('#btnAddNote')?.addEventListener('click', () => {
      const titleEl = host.querySelector('#inpNoteTitle');
      const contentEl = host.querySelector('#txtNoteContent');
      const catEl = host.querySelector('#selNoteCategory');

      const title = titleEl.value.trim();
      const content = contentEl.value.trim();
      if (!title && !content) return titleEl.focus();

      const now = new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
      core.state.notes.unshift({
        id: `note-${Date.now()}`,
        title: title || 'Nota sem título',
        category: catEl.value || 'Sessão',
        content,
        pinned: false,
        updatedAt: `Criada em ${now}`
      });

      core.save();
      core.addLog(`Anotação "${title || 'Nota sem título'}" salva.`);
      paint();
    });

    host.querySelectorAll('.btn-pin-note').forEach(btn => {
      btn.addEventListener('click', () => {
        const item = core.state.notes[Number(btn.dataset.idx)];
        if (!item) return;
        item.pinned = !item.pinned;
        core.save();
        paint();
      });
    });

    host.querySelectorAll('.btn-del-note').forEach(btn => {
      btn.addEventListener('click', () => {
        core.state.notes.splice(Number(btn.dataset.idx), 1);
        core.save();
        paint();
      });
    });

    const searchEl = host.querySelector('#inpNoteSearch');
    searchEl?.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      paint();
      const next = host.querySelector('#inpNoteSearch');
      if (next) {
        next.focus();
        next.setSelectionRange(next.value.length, next.value.length);
      }
    });

    host.querySelectorAll('.btn-note-cat').forEach(btn => {
      btn.addEventListener('click', () => {
        activeCat = btn.dataset.cat;
        paint();
      });
    });
  }

  paint();
}