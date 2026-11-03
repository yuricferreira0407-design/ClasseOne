G.iniciar(async () => {
  const { esc, moeda, dataBR, api, toast } = G;
  const $ = (id) => document.getElementById(id);
  let contratos = [];
  let alunos = [];

  async function carregar() {
    try {
      const st = $('filtroStatus').value;
      contratos = await api('/contratos' + (st ? `?status=${st}` : ''));
      desenhar();
    } catch (e) { $('corpo').innerHTML = `<tr><td colspan="7" class="erro-box">${esc(e.message)}</td></tr>`; }
  }

  function desenhar() {
    const q = G.norm($('busca').value);
    const itens = contratos.filter((c) => !q || G.norm(`${c.numero} ${c.aluno_nome} ${c.responsavel_nome}`).includes(q));
    if (!itens.length) {
      $('corpo').innerHTML = `<tr><td colspan="7"><div class="vazio"><b>${contratos.length ? 'Nada encontrado' : 'Nenhum contrato'}</b>${contratos.length ? 'Tente outra busca.' : 'Clique em “+ Novo contrato” para criar o primeiro.'}</div></td></tr>`;
      return;
    }
    $('corpo').innerHTML = itens.map((c) => `<tr>
      <td><strong>${esc(c.numero)}</strong></td>
      <td><div class="pessoa"><strong>${esc(c.aluno_nome)}</strong><small>${esc(c.responsavel_nome)}</small></div></td>
      <td>${dataBR(c.data_inicio)}${c.data_fim ? ' → ' + dataBR(c.data_fim) : ' → sem término'}</td>
      <td class="num">${moeda(c.valor_mensal)}</td><td>Dia ${c.dia_vencimento}</td><td>${G.badge(c.status)}</td>
      <td><div class="acoes">
        <a class="btn btn-claro btn-pequeno" href="contrato-imprimir.html?id=${c.id}" target="_blank">Imprimir</a>
        ${c.status === 'ativo' ? `<button class="btn btn-claro btn-pequeno" data-acao="gerar" data-id="${c.id}">Gerar mensalidades</button>
          <button class="btn btn-claro btn-pequeno" data-acao="editar" data-id="${c.id}">Editar</button>
          <button class="btn btn-claro btn-pequeno" data-acao="encerrar" data-id="${c.id}">Encerrar</button>`
          : `<button class="btn btn-claro btn-pequeno" data-acao="reativar" data-id="${c.id}">Reativar</button>`}
        <button class="btn btn-claro btn-pequeno" data-acao="excluir" data-id="${c.id}" style="color:var(--vermelho)">Excluir</button>
      </div></td></tr>`).join('');
  }

  async function abrirForm(c) {
    $('erroForm').hidden = true;
    $('formContrato').dataset.id = c ? c.id : '';
    $('tituloForm').textContent = c ? `Editar contrato ${c.numero}` : 'Novo contrato';
    alunos = await api('/alunos?status=ativo');
    $('aluno_id').innerHTML = '<option value="">Selecione...</option>' + alunos.map((a) => `<option value="${a.id}">${esc(a.nome_completo)}</option>`).join('');
    $('aluno_id').disabled = !!c;
    if (c && !alunos.some((a) => a.id === c.aluno_id)) $('aluno_id').innerHTML += `<option value="${c.aluno_id}">${esc(c.aluno_nome)}</option>`;
    $('aluno_id').value = c ? c.aluno_id : '';
    $('data_inicio').value = c ? c.data_inicio : G.hoje();
    $('data_fim').value = c ? (c.data_fim || '') : '';
    $('valor_mensal').value = c ? c.valor_mensal : '';
    $('dia_vencimento').value = c ? c.dia_vencimento : '';
    $('observacoes').value = c ? (c.observacoes || '') : '';
    G.abrirModal('mContrato');
  }

  $('aluno_id').addEventListener('change', () => {
    const a = alunos.find((x) => x.id === Number($('aluno_id').value));
    if (a && !$('formContrato').dataset.id) { $('valor_mensal').value = a.valor_mensalidade; $('dia_vencimento').value = a.dia_vencimento; }
  });

  $('formContrato').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = $('formContrato').dataset.id;
    const corpo = { aluno_id: $('aluno_id').value, data_inicio: $('data_inicio').value, data_fim: $('data_fim').value, valor_mensal: $('valor_mensal').value, dia_vencimento: $('dia_vencimento').value, observacoes: $('observacoes').value };
    $('btnSalvar').disabled = true;
    try {
      const r = await api(id ? `/contratos/${id}` : '/contratos', { method: id ? 'PUT' : 'POST', body: corpo });
      G.fecharModal('mContrato'); toast(r.mensagem); await carregar();
    } catch (err) { $('erroForm').textContent = err.message; $('erroForm').hidden = false; } finally { $('btnSalvar').disabled = false; }
  });

  $('corpo').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-acao]');
    if (!b) return;
    const id = Number(b.dataset.id);
    const c = contratos.find((x) => x.id === id);
    const status = (novo) => G.executar(b, async () => { toast((await api(`/contratos/${id}/status`, { method: 'PUT', body: { status: novo } })).mensagem); await carregar(); });
    switch (b.dataset.acao) {
      case 'editar': return abrirForm(c);
      case 'encerrar': if (await G.confirmar(`Encerrar o contrato ${c.numero} de ${c.aluno_nome}?`, { ok: 'Encerrar' })) status('encerrado'); return undefined;
      case 'reativar': return status('ativo');
      case 'gerar': {
        if (!(await G.confirmar(`Gerar as mensalidades do contrato ${c.numero} (até 12 meses a partir do início, respeitando a data de término)? Meses já lançados são mantidos.`, { ok: 'Gerar' }))) return undefined;
        return G.executar(b, async () => { toast((await api(`/contratos/${id}/gerar-mensalidades`, { method: 'POST', body: { meses: 12 } })).mensagem); });
      }
      case 'excluir':
        if (await G.confirmar(`Excluir o contrato ${c.numero}? As mensalidades já geradas são mantidas.`, { titulo: 'Excluir contrato', ok: 'Excluir', perigo: true })) {
          G.executar(b, async () => { toast((await api(`/contratos/${id}`, { method: 'DELETE' })).mensagem); await carregar(); });
        }
        return undefined;
      default: return undefined;
    }
  });

  $('btnNovo').addEventListener('click', (e) => G.executar(e.currentTarget, () => abrirForm(null)));
  $('busca').addEventListener('input', G.debounce(desenhar, 120));
  $('filtroStatus').addEventListener('change', carregar);
  await carregar();
});
