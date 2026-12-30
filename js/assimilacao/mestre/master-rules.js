const RULES_SECTIONS = [
  {
    id: 'rolagens',
    category: 'Testes & Dados',
    title: 'Testes, Rolagens e Símbolos',
    summary: 'Como montar a pilha de dados, manter resultados e interpretar Sucesso, Adaptação e Pressão.',
    points: [
      'Pilha padrão: 1 d6 por ponto no Instinto escolhido + 1 d10 por ponto no Conhecimento ou Prática aprovado pela narrativa.',
      'Roll and Keep: por padrão, mantém-se apenas 1 dado após rolar, contabilizando todos os símbolos daquela face.',
      'Sucesso: garante o êxito/eficácia da ação, controle narrativo dos Infectados ou pontos para Objetivos em Conflito.',
      'Adaptação: contorna dificuldades, evita consequências negativas, muda ação em Conflito, ajuda/apoia aliados, transfere pontos entre objetivos ou ignora penalidades.',
      'Pressão: consequência negativa definida pelo(a) Assimilador(a) conforme a quantidade mantida; cada Pressão também pode abater 1 Ponto de Determinação ou reduzir 1 nível de Qualidade de um item usado.',
      'Ação Simples vs. Conflito: em Ação Simples (narrativa fluida), só há teste se houver chance de falha ou variação relevante; em Conflito (turnos), toda ação exige rolagem.',
      'Acumulando resultados: ações contínuas (como cultivo ou construção) podem acumular Sucessos ao longo do tempo; ações pontuais exigem o total na própria rolagem.'
    ]
  },
  {
    id: 'cabo-de-guerra',
    category: 'Psique & Evolução',
    title: 'Cabo de Guerra, Instintos e Assimilação',
    summary: 'Equilíbrio entre Determinação e Assimilação, Rolagem Assimilada e mutações.',
    points: [
      'Cabo de Guerra: Nível de Determinação + Nível de Assimilação é sempre igual a 10 (padrão inicial: Determinação 9 / Assimilação 1).',
      'Reserva de Pontos: Pontos de Assimilação recarregam ao fim de cada cena; Pontos de Determinação retornam em repouso completo ideal (1 + Resolução), recompensa/alívio ou Clareza de Propósito.',
      'Estado Suscetível: ao gastar ou perder o último Ponto de Determinação, o Infectado não pode gastar Determinação até concluir sua Assimilação no próximo repouso; perder pontos com a reserva zerada reduz 1 Nível de Determinação e sobe 1 de Assimilação.',
      'Pagando Assimilação sem pontos: pode gastar 2 Pontos de Determinação para cobrir 1 Ponto de Assimilação.',
      'Agir por Instinto (Rolagem Assimilada): gasta 1 Ponto de Assimilação (ou 2 de Determinação se zerado), substitui Conhecimento/Prática por um Instinto, troca os d10 por d12 e mantém 1 dado adicional — com maior risco de Pressão e sem apoio de aliados nem anulação por Adaptação em Ação Simples.',
      'Dados adicionais: além de Agir por Instinto, pode manter 1 dado extra ativando uma Origem (1x por sessão cada, podendo descartar se não ajudar) ou gastando 1 Ponto de Determinação (1x por rodada).',
      'Teste de Assimilação: ao subir o Nível de Assimilação por perda no Cabo de Guerra, rola 1 d10 + (1 d12 por Nível de Assimilação, incluindo o novo). Se Pressões acumuladas em Inoportunas + teste chegarem a 10, o personagem é perdido para a Assimilação.',
      'Clareza de Propósito: ao cumprir um Propósito ativo ou marco importante, escolhe entre recuperar 1 Nível completo de Determinação ou anular 1 Pressão de uma Assimilação Inoportuna.'
    ]
  },
  {
    id: 'saude',
    category: 'Saúde & Dano',
    title: 'Níveis de Saúde, Penalidades e Recuperação',
    summary: 'Cálculo de Pontos de Saúde por nível, efeitos de ferimentos e tempos de recuperação.',
    points: [
      'Pontos de Saúde por Nível: 1 + Potência + Resolução em cada um dos 6 Níveis de Saúde (marcados da direita para a esquerda; zerar o último nível significa morte).',
      'Níveis 6 e 5 (Saudável / Escoriação): sem penalidades; recuperam após repouso completo (8h em boas condições).',
      'Níveis 4 e 3 (Laceração / Ferimentos): penalidade de -1 Sucesso nos testes; recuperam após 1 semana em boas condições.',
      'Nível 2 (Debilitação): penalidade de -2 Sucessos e exige gastar 1 Ponto de Determinação para agir; não recupera naturalmente (exige Medicina).',
      'Nível 1 (Incapacitação): inconsciente; exige 1 Ponto de Determinação por rodada apenas para manter consciência/falar e não recupera naturalmente (exige Medicina).',
      'Quantidade recuperada: ao completar o Tempo de Recuperação, recupera Potência + 1 Pontos de Saúde (ou Potência + Resolução com tratamento médico eficaz).',
      'Dano: cada símbolo em rolagem de dano causa 1 ponto de dano; ameaças menores podem usar dano fixo.'
    ]
  },
  {
    id: 'conflitos',
    category: 'Conflitos',
    title: 'Estrutura e Turnos de Conflito',
    summary: 'Ordem de ação, Objetivos, Ameaças, Condicionantes e investimento de pontos.',
    points: [
      'Início: anunciado pelo(a) Assimilador(a) quando há disputa relevante, urgência ou ameaça concreta; quem desencadeia o Conflito age primeiro.',
      'Objetivos: todo Conflito tem Objetivos Principais (podem encerrar a cena) e pode ter Objetivos Secundários (vantagens ou recompensas).',
      'Ameaças: têm autonomia e rolagens/ativações próprias; neutralizar uma Ameaça pode ser Objetivo Principal ou Secundário.',
      'Condicionantes: regras temporárias da cena que restringem ações, alteram custos, adicionam efeitos ou trazem novas Ameaças.',
      'Turno do(a) Assimilador(a): rola dados do Conflito e de cada Ameaça separadamente, mantendo todos os dados rolados e investindo todos os pontos obtidos (sem sobra na reserva; Adaptação permite transferir entre ativações).'
    ]
  },
  {
    id: 'sobrevivencia',
    category: 'Sobrevivência & Mundo',
    title: 'Regiões, Refúgios, Crises e Equipamentos',
    summary: 'Características regionais, gestão comunitária, gatilhos de Crise e qualidade de itens.',
    points: [
      'Regiões: possuem Bioma (16 tipos) e níveis (0–6) de Tamanho, Perigo, Habitação, Recursos Naturais, Contaminação e Deslocamento, além de marcos geográficos.',
      'Refúgios: têm População (atual/máx, ~10 hab./nível; ~1 a cada 6 níveis não trabalha), Reservas (atual/máx + estoque especificado), Mobilidade (~10 pessoas/nível), Defesa, Moral e Beligerância.',
      'Crises: disparadas se População exceder o teto, Defesa for menor que Perigo/Beligerância ou faltar recurso no consumo (água, alimento e madeira semanalmente; medicamentos anualmente; vestuário a cada 2 anos).',
      'Inventário e Qualidade: 3 espaços no corpo + 6 na mochila por padrão; itens têm Escassez (0–6) e Qualidade (0 Quebrado a 6 Obra-Prima, padrão 3), podendo cair de nível quando o(a) Assimilador(a) gasta Pressões.'
    ]
  }
];

const CATEGORIES = ['Todas', ...new Set(RULES_SECTIONS.map(s => s.category))];
const esc = (v = '') => String(v).replace(/[&<"]/g, m => ({ '&': '&amp;', '<': '&lt;', '"': '&quot;' }[m]));

export function renderRulesTab(core, host) {
  let activeCategory = 'Todas';
  let searchQuery = '';

  const renderCards = () => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = RULES_SECTIONS.filter(sec => {
      if (activeCategory !== 'Todas' && sec.category !== activeCategory) return false;
      if (!q) return true;
      return `${sec.title} ${sec.category} ${sec.summary} ${sec.points.join(' ')}`.toLowerCase().includes(q);
    });

    if (!filtered.length) return '<p class="gm-muted">Nenhuma regra encontrada para esse filtro.</p>';

    return filtered.map(sec => `
      <div class="gm-subcard">
        <div class="gm-muted" style="font-size:0.74rem;text-transform:uppercase;letter-spacing:0.04em;">${esc(sec.category)}</div>
        <h3 style="margin:2px 0 6px;font-size:1rem;font-family:'Cinzel',serif;">${esc(sec.title)}</h3>
        <p class="gm-muted" style="margin:0 0 8px;">${esc(sec.summary)}</p>
        <ul style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:5px;font-size:0.82rem;line-height:1.42;">
          ${sec.points.map(pt => `<li>${esc(pt)}</li>`).join('')}
        </ul>
      </div>
    `).join('');
  };

  const paint = () => {
    host.innerHTML = `
      <div class="gm-card">
        <h2>Regras — Consulta Rápida do(a) Assimilador(a)</h2>
        <p class="gm-muted">Resumo prático para mediar testes, Cabo de Guerra, Saúde, Conflitos e Sobrevivência durante a sessão.</p>
        <div class="gm-form-row">
          <input type="text" id="inpRuleSearch" value="${esc(searchQuery)}" placeholder="Buscar regra (ex: conflito, saúde, instinto, crise, assimilação)..." style="flex:1;min-width:220px;" />
          <div id="gmRuleCats" style="display:flex;flex-wrap:wrap;gap:6px;">
            ${CATEGORIES.map(cat => `
              <button type="button" class="gm-btn btn-rule-cat ${cat === activeCategory ? 'gm-btn-gold' : ''}" data-cat="${esc(cat)}">${esc(cat)}</button>
            `).join('')}
          </div>
        </div>
        <div class="gm-grid-2" id="gmRulesGrid">${renderCards()}</div>
      </div>
    `;

    const grid = host.querySelector('#gmRulesGrid');
    const catsEl = host.querySelector('#gmRuleCats');

    host.querySelector('#inpRuleSearch')?.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      if (grid) grid.innerHTML = renderCards();
    });

    catsEl?.addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-rule-cat');
      if (!btn) return;
      activeCategory = btn.dataset.cat;
      catsEl.querySelectorAll('.btn-rule-cat').forEach(b => b.classList.toggle('gm-btn-gold', b.dataset.cat === activeCategory));
      if (grid) grid.innerHTML = renderCards();
    });
  };

  paint();
}