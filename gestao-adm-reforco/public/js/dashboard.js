G.iniciar(async (usuario) => {
  const { esc, moeda, dataBR, mesBR, mesCurto, iniciais } = G;
  const d = await G.api('/dashboard');

  document.getElementById('saudacao').textContent = `Olá, ${usuario.nome.split(' ')[0]}! 👋`;
  document.getElementById('subSaudacao').textContent = `Resumo de ${mesBR(d.mes)}`;

  const stat = (cor, icone, rotulo, valor, extra) =>
    `<div class="card stat ${cor}"><div class="stat-icone">${icone}</div><div><small>${rotulo}</small><strong>${valor}</strong><em>${extra}</em></div></div>`;
  document.getElementById('stats').innerHTML =
    stat('', '🧑‍🎓', 'Alunos ativos', d.alunos_ativos, `${d.alunos_novos_mes} novo(s) neste mês`) +
    stat('verde', '💰', 'Recebido no mês', moeda(d.recebido_mes), `de ${moeda(d.previsto_mes)} previstos`) +
    stat('amarelo', '⏳', 'A receber no mês', moeda(d.a_receber_mes), `${d.qtd_a_receber_mes} cobrança(s) a vencer`) +
    stat('vermelho', '⚠️', 'Em atraso', moeda(d.atraso_valor), `${d.atraso_qtd} cobrança(s) vencida(s)`);

  // gráfico
  const maximo = Math.max(1, ...d.grafico.map((g) => Math.max(g.previsto, g.recebido)));
  document.getElementById('grafico').innerHTML = d.grafico.map((g) => `
    <div class="barra-col" title="${esc(mesBR(g.mes))}: recebido ${esc(moeda(g.recebido))} de ${esc(moeda(g.previsto))}">
      <div class="barras"><div class="barra prev" style="height:${(g.previsto / maximo) * 100}%"></div><div class="barra rec" style="height:${(g.recebido / maximo) * 100}%"></div></div>
      <small>${esc(mesCurto(g.mes))}</small></div>`).join('');

  const vazio = (t) => `<li><div class="vazio" style="width:100%;padding:18px 0">${t}</div></li>`;

  document.getElementById('aulasHoje').innerHTML = d.aulas_hoje.length
    ? d.aulas_hoje.map((a) => `<li><div class="iniciais">${esc(iniciais(a.aluno_nome))}</div>
        <div class="info"><strong>${esc(a.aluno_nome)}</strong><small>${esc(a.horario_inicio)} – ${esc(a.horario_fim)}${a.tipo_aula ? ' · ' + esc(a.tipo_aula) : ''}</small></div>${G.badge(a.status)}</li>`).join('')
    : vazio('Nenhuma aula agendada para hoje.');

  document.getElementById('proximos').innerHTML = d.proximos_vencimentos.length
    ? d.proximos_vencimentos.map((m) => `<li><div class="iniciais">${esc(iniciais(m.aluno_nome))}</div>
        <div class="info"><strong>${esc(m.aluno_nome)}</strong><small>Vence em ${dataBR(m.vencimento)}</small></div><span class="valor">${moeda(m.valor)}</span></li>`).join('')
    : vazio('Nenhuma cobrança a vencer. Gere as mensalidades em Financeiro.');

  document.getElementById('inadimplentes').innerHTML = d.inadimplentes.length
    ? d.inadimplentes.map((i) => `<li><div class="iniciais" style="background:var(--vermelho-bg);color:var(--vermelho)">${esc(iniciais(i.aluno_nome))}</div>
        <div class="info"><strong>${esc(i.aluno_nome)}</strong><small>${i.qtd} em atraso · há ${i.dias_atraso} dia(s)</small></div>
        <span class="valor" style="color:var(--vermelho)">${moeda(i.valor)}</span></li>`).join('')
    : vazio('🎉 Ninguém em atraso.');

  if (d.aniversariantes.length) {
    document.getElementById('cardAniversario').hidden = false;
    document.getElementById('aniversariantes').innerHTML = d.aniversariantes.map((a) =>
      `<li><div class="iniciais">${esc(iniciais(a.nome_completo))}</div><div class="info"><strong>${esc(a.nome_completo)}</strong><small>Dia ${a.data_nascimento.slice(8, 10)}</small></div></li>`).join('');
  }
});
