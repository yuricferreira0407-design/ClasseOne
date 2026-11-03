G.iniciar(async () => {
  const { esc, moeda, dataBR, api } = G;
  const $ = (id) => document.getElementById(id);
  let atual = null;

  const STATUS = {
    mensalidades: [['', 'Todas'], ['pendente', 'A receber'], ['atrasado', 'Atrasadas'], ['pago', 'Pagas'], ['cancelado', 'Canceladas']],
    alunos: [['', 'Todos'], ['ativo', 'Ativos'], ['inativo', 'Inativos']],
  };
  const SEM_PERIODO = ['alunos', 'inadimplencia'];

  const mes = G.hoje().slice(0, 7);
  $('inicio').value = `${G.somarMeses(mes, -5)}-01`;
  const [ano, m] = mes.split('-').map(Number);
  $('fim').value = `${mes}-${String(new Date(ano, m, 0).getDate()).padStart(2, '0')}`;

  function ajustarFiltros() {
    const t = $('tipo').value;
    $('blocoInicio').hidden = $('blocoFim').hidden = SEM_PERIODO.includes(t);
    $('blocoStatus').hidden = !STATUS[t];
    if (STATUS[t]) $('status').innerHTML = STATUS[t].map(([v, r]) => `<option value="${v}">${r}</option>`).join('');
  }
  $('tipo').addEventListener('change', () => { ajustarFiltros(); });
  ajustarFiltros();

  function formatar(valor, tipo) {
    if (valor === null || valor === undefined || valor === '') return '—';
    switch (tipo) {
      case 'moeda': return moeda(valor);
      case 'data': return dataBR(valor);
      case 'competencia': return G.mesCurto(valor);
      case 'percentual': return `${Number(valor).toFixed(1).replace('.', ',')}%`;
      default: return esc(valor);
    }
  }

  function desenhar(r) {
    const t = r.tipo;
    const periodo = SEM_PERIODO.includes(t) ? `Posição em ${dataBR(r.emitido_em)}` : `Período: ${dataBR(r.periodo.inicio)} a ${dataBR(r.periodo.fim)}`;
    const numerico = (c) => ['moeda', 'numero', 'percentual'].includes(c.tipo);
    $('resultado').innerHTML = `
      <div class="cabecalho-impressao"><h1>${esc(G.config.escola_nome || 'Gestão ADM Reforço')}</h1><p>${esc(r.titulo)} · ${esc(periodo)} · Emitido em ${dataBR(r.emitido_em)}</p></div>
      <div class="card-titulo"><div><h2>${esc(r.titulo)}</h2><small>${esc(periodo)}</small></div></div>
      <div class="resumo-rel">${r.resumo.map((s) => `<div class="${s.cor || ''}"><small>${esc(s.rotulo)}</small><strong>${formatar(s.valor, s.tipo)}</strong></div>`).join('')}</div>
      ${r.linhas.length ? `<div class="tabela-wrap"><table>
        <thead><tr>${r.colunas.map((c) => `<th class="${numerico(c) ? 'num' : ''}">${esc(c.titulo)}</th>`).join('')}</tr></thead>
        <tbody>${r.linhas.map((l) => `<tr>${r.colunas.map((c) => `<td class="${numerico(c) ? 'num' : ''}">${formatar(l[c.chave], c.tipo)}</td>`).join('')}</tr>`).join('')}</tbody>
        ${r.totais ? `<tfoot><tr>${r.colunas.map((c, i) => `<td class="${numerico(c) ? 'num' : ''}">${i === 0 ? 'TOTAL' : (r.totais[c.chave] !== undefined ? formatar(r.totais[c.chave], c.tipo) : '')}</td>`).join('')}</tr></tfoot>` : ''}
      </table></div>` : '<div class="vazio"><b>Nenhum registro encontrado</b>Ajuste o período ou os filtros.</div>'}`;
    $('btnExcel').disabled = $('btnPdf').disabled = !r.linhas.length;
  }

  $('btnGerar').addEventListener('click', (e) => G.executar(e.currentTarget, async () => {
    const t = $('tipo').value;
    const p = new URLSearchParams();
    if (!SEM_PERIODO.includes(t)) { p.set('inicio', $('inicio').value); p.set('fim', $('fim').value); }
    if (STATUS[t] && $('status').value) p.set('status', $('status').value);
    atual = await api(`/relatorios/${t}?${p}`);
    desenhar(atual);
  }));

  $('btnExcel').addEventListener('click', () => {
    if (!atual) return;
    XLSXMini.baixar(`${atual.tipo}-${atual.emitido_em}.xlsx`, {
      planilha: atual.titulo.replace('Relatório de ', '').replace('Relatório ', ''), titulo: `${G.config.escola_nome || ''} — ${atual.titulo}`,
      colunas: atual.colunas, linhas: atual.linhas, totais: atual.totais,
    });
  });
  $('btnPdf').addEventListener('click', () => window.print());

  $('btnGerar').click();
});
