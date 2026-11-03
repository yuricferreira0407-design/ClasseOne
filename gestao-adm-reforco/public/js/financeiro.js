G.iniciar(async () => {
  const { esc, moeda, dataBR, api, toast } = G;
  const $ = (id) => document.getElementById(id);
  let mes = G.hoje().slice(0, 7);
  let lista = [];
  let alunos = [];
  let editandoId = null;
  let recebendo = null;

  $('rForma').innerHTML = Object.entries(G.FORMAS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');

  async function carregar() {
    $('mesTitulo').textContent = G.mesBR(mes);
    try {
      const [resumo, itens] = await Promise.all([api(`/mensalidades/resumo?mes=${mes}`), api(`/mensalidades?mes=${mes}`)]);
      lista = itens;
      const stat = (cor, icone, r, v, extra) => `<div class="card stat ${cor}"><div class="stat-icone">${icone}</div><div><small>${r}</small><strong>${moeda(v)}</strong><em>${extra}</em></div></div>`;
      $('resumo').innerHTML =
        stat('', '📋', 'Previsto', resumo.previsto, 'Total do mês (sem canceladas)') +
        stat('verde', '✅', 'Recebido', resumo.recebido, `${resumo.qtd_pagas} pagamento(s)`) +
        stat('amarelo', '⏳', 'A receber', resumo.a_receber, `${resumo.qtd_a_receber} a vencer`) +
        stat('vermelho', '⚠️', 'Em atraso', resumo.em_atraso, `${resumo.qtd_atrasadas} vencida(s)`);
      desenhar();
    } catch (e) {
      $('corpo').innerHTML = `<tr><td colspan="7" class="erro-box">${esc(e.message)}</td></tr>`;
    }
  }

  function mensagemCobranca(m) {
    const escola = G.config.escola_nome || 'Reforço escolar';
    return `Olá, ${m.responsavel_nome}! Aqui é da ${escola}. Passando para lembrar da ${m.descricao.toLowerCase()} de ${m.aluno_nome} (${G.mesCurto(m.competencia)}), no valor de ${moeda(m.valor)}, com vencimento em ${dataBR(m.vencimento)}. Qualquer dúvida estou à disposição!`;
  }

  function desenhar() {
    const q = G.norm($('busca').value);
    const st = $('filtroStatus').value;
    const itens = lista.filter((m) => (!st || m.status_exibicao === st) && (!q || G.norm(`${m.aluno_nome} ${m.responsavel_nome}`).includes(q)));
    if (!itens.length) {
      $('corpo').innerHTML = `<tr><td colspan="7"><div class="vazio"><b>${lista.length ? 'Nada encontrado' : 'Nenhuma cobrança neste mês'}</b>${lista.length ? 'Mude os filtros.' : 'Use “Gerar mensalidades do mês” para criar as cobranças dos alunos ativos.'}</div></td></tr>`;
      return;
    }
    $('corpo').innerHTML = itens.map((m) => {
      const s = m.status_exibicao;
      const botoes = [];
      if (s === 'pendente' || s === 'atrasado') {
        botoes.push(`<button class="btn btn-verde btn-pequeno" data-acao="receber" data-id="${m.id}">Receber</button>`);
        if (s === 'atrasado') botoes.push(`<a class="btn btn-claro btn-pequeno" target="_blank" rel="noopener" href="${esc(G.whatsapp(m.responsavel_telefone, mensagemCobranca(m)))}">Cobrar</a>`);
        botoes.push(`<button class="btn btn-claro btn-pequeno" data-acao="editar" data-id="${m.id}">Editar</button>`);
        botoes.push(`<button class="btn btn-claro btn-pequeno" data-acao="cancelar" data-id="${m.id}">Cancelar</button>`);
      } else if (s === 'pago') {
        botoes.push(`<button class="btn btn-claro btn-pequeno" data-acao="desfazer" data-id="${m.id}">Desfazer</button>`);
      } else {
        botoes.push(`<button class="btn btn-claro btn-pequeno" data-acao="reabrir" data-id="${m.id}">Reabrir</button>`);
        botoes.push(`<button class="btn btn-claro btn-pequeno" data-acao="excluir" data-id="${m.id}" style="color:var(--vermelho)">Excluir</button>`);
      }
      const pagamento = m.status === 'pago' ? `${dataBR(m.data_pagamento)}<br><small style="color:var(--suave)">${esc(G.FORMAS[m.forma_pagamento] || '')} · ${moeda(m.valor_pago)}</small>` : '—';
      return `<tr>
        <td><div class="pessoa"><strong>${esc(m.aluno_nome)}</strong><small>${esc(m.responsavel_nome)}</small></div></td>
        <td>${esc(m.descricao)}</td><td>${dataBR(m.vencimento)}</td><td class="num">${moeda(m.valor)}</td>
        <td>${G.badge(s)}</td><td>${pagamento}</td><td><div class="acoes">${botoes.join('')}</div></td></tr>`;
    }).join('');
  }

  // ---------- navegação de mês ----------
  $('mesAnt').addEventListener('click', () => { mes = G.somarMeses(mes, -1); carregar(); });
  $('mesProx').addEventListener('click', () => { mes = G.somarMeses(mes, 1); carregar(); });
  $('btnHoje').addEventListener('click', () => { mes = G.hoje().slice(0, 7); carregar(); });
  $('busca').addEventListener('input', G.debounce(desenhar, 120));
  $('filtroStatus').addEventListener('change', desenhar);

  $('btnGerar').addEventListener('click', async (e) => {
    if (!(await G.confirmar(`Gerar as mensalidades de ${G.mesBR(mes)} para todos os alunos ativos que ainda não têm cobrança neste mês?`, { ok: 'Gerar' }))) return;
    G.executar(e.currentTarget, async () => { toast((await api('/mensalidades/gerar', { method: 'POST', body: { mes } })).mensagem); await carregar(); });
  });

  // ---------- ações da tabela ----------
  $('corpo').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-acao]');
    if (!b) return;
    const id = Number(b.dataset.id);
    const m = lista.find((x) => x.id === id);
    const chamar = (caminho, msg) => G.executar(b, async () => { toast((await api(`/mensalidades/${id}/${caminho}`, { method: 'PUT' })).mensagem); await carregar(); });
    switch (b.dataset.acao) {
      case 'receber': return abrirReceber(m);
      case 'editar': return abrirCobranca(m);
      case 'cancelar': if (await G.confirmar(`Cancelar a cobrança de ${m.aluno_nome} (${G.mesCurto(m.competencia)})?`, { ok: 'Cancelar cobrança', perigo: true })) chamar('cancelar'); return undefined;
      case 'desfazer': if (await G.confirmar(`Desfazer o pagamento de ${m.aluno_nome}? A cobrança volta para “a receber”.`, { ok: 'Desfazer' })) chamar('desfazer-pagamento'); return undefined;
      case 'reabrir': return chamar('reabrir');
      case 'excluir':
        if (await G.confirmar(`Excluir definitivamente esta cobrança de ${m.aluno_nome}?`, { ok: 'Excluir', perigo: true })) {
          G.executar(b, async () => { toast((await api(`/mensalidades/${id}`, { method: 'DELETE' })).mensagem); await carregar(); });
        }
        return undefined;
      default: return undefined;
    }
  });

  // ---------- receber ----------
  function abrirReceber(m) {
    recebendo = m;
    $('erroReceber').hidden = true;
    $('receberInfo').innerHTML = `<strong>${esc(m.aluno_nome)}</strong> · ${esc(m.descricao)} de ${esc(G.mesCurto(m.competencia))} · vence em ${dataBR(m.vencimento)}`;
    $('rData').value = G.hoje(); $('rValor').value = m.valor; $('rForma').value = 'pix'; $('rObs').value = m.observacao || '';
    G.abrirModal('mReceber');
  }
  $('formReceber').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const r = await api(`/mensalidades/${recebendo.id}/pagar`, { method: 'PUT', body: { data_pagamento: $('rData').value, valor_pago: $('rValor').value, forma_pagamento: $('rForma').value, observacao: $('rObs').value } });
      G.fecharModal('mReceber'); toast(r.mensagem); await carregar();
    } catch (err) { $('erroReceber').textContent = err.message; $('erroReceber').hidden = false; }
  });

  // ---------- nova cobrança / editar ----------
  async function abrirCobranca(m) {
    editandoId = m ? m.id : null;
    $('erroCobranca').hidden = true;
    $('cobrancaTitulo').textContent = m ? 'Editar cobrança' : 'Nova cobrança';
    $('campoAluno').hidden = !!m; $('cComp').disabled = !!m;
    if (!m) {
      alunos = await api('/alunos?status=ativo');
      $('cAluno').innerHTML = '<option value="">Selecione...</option>' + alunos.map((a) => `<option value="${a.id}">${esc(a.nome_completo)}</option>`).join('');
    }
    $('cComp').value = m ? m.competencia : mes;
    $('cDesc').value = m ? m.descricao : ''; $('cValor').value = m ? m.valor : ''; $('cVenc').value = m ? m.vencimento : '';
    $('cObs').value = m ? (m.observacao || '') : '';
    G.abrirModal('mCobranca');
  }
  $('btnNova').addEventListener('click', (e) => G.executar(e.currentTarget, () => abrirCobranca(null)));
  $('cAluno').addEventListener('change', () => {
    const a = alunos.find((x) => x.id === Number($('cAluno').value));
    if (a && !editandoId) { $('cValor').value = a.valor_mensalidade; if ($('cComp').value) $('cVenc').value = `${$('cComp').value}-${String(Math.min(a.dia_vencimento, 28)).padStart(2, '0')}`; }
  });
  $('formCobranca').addEventListener('submit', async (e) => {
    e.preventDefault();
    const corpo = { valor: $('cValor').value, vencimento: $('cVenc').value, descricao: $('cDesc').value, observacao: $('cObs').value };
    try {
      const r = editandoId
        ? await api(`/mensalidades/${editandoId}`, { method: 'PUT', body: corpo })
        : await api('/mensalidades', { method: 'POST', body: { ...corpo, aluno_id: $('cAluno').value, competencia: $('cComp').value } });
      G.fecharModal('mCobranca'); toast(r.mensagem);
      if (!editandoId) mes = $('cComp').value || mes;
      await carregar();
    } catch (err) { $('erroCobranca').textContent = err.message; $('erroCobranca').hidden = false; }
  });

  await carregar();
});
