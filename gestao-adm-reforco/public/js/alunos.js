G.iniciar(async () => {
  const { esc, moeda, dataBR, api, toast } = G;
  const $ = (id) => document.getElementById(id);
  let alunos = [];
  let fichaId = null;

  const CAMPOS = ['nome_completo', 'data_nascimento', 'telefone', 'serie', 'disciplinas', 'responsavel_nome', 'responsavel_telefone',
    'responsavel_email', 'responsavel_cpf', 'valor_mensalidade', 'dia_vencimento', 'periodo', 'horario_inicio', 'horario_fim', 'observacoes'];

  G.telefoneMascara($('telefone'));
  G.telefoneMascara($('responsavel_telefone'));

  async function carregar() {
    try {
      alunos = await api('/alunos' + ($('filtroStatus').value ? `?status=${$('filtroStatus').value}` : ''));
      desenhar();
    } catch (e) {
      $('corpo').innerHTML = `<tr><td colspan="7" class="erro-box">${esc(e.message)}</td></tr>`;
    }
  }

  function desenhar() {
    const q = G.norm($('busca').value);
    const lista = alunos.filter((a) => !q || G.norm(`${a.nome_completo} ${a.responsavel_nome} ${a.serie || ''}`).includes(q));
    $('contagem').textContent = `${lista.length} aluno(s)`;
    if (!lista.length) {
      $('corpo').innerHTML = `<tr><td colspan="7"><div class="vazio"><b>${alunos.length ? 'Nada encontrado' : 'Nenhum aluno cadastrado ainda'}</b>${alunos.length ? 'Tente outra busca.' : 'Clique em “+ Novo aluno” para começar.'}</div></td></tr>`;
      return;
    }
    $('corpo').innerHTML = lista.map((a) => `
      <tr>
        <td class="clicavel" data-ficha="${a.id}"><div class="pessoa"><strong>${esc(a.nome_completo)}</strong><small>${esc(a.serie || 'Série não informada')}</small></div></td>
        <td><div class="pessoa"><strong>${esc(a.responsavel_nome)}</strong><small>${esc(a.responsavel_telefone)}</small></div></td>
        <td><div class="pessoa"><strong>${esc(G.diasTexto(a.dias_semana))}</strong><small>${a.horario_inicio ? `${esc(a.horario_inicio)} – ${esc(a.horario_fim || '')}` : '—'}</small></div></td>
        <td class="num">${moeda(a.valor_mensalidade)}</td>
        <td>Dia ${a.dia_vencimento}</td>
        <td>${G.badge(a.status)}${a.atrasadas ? ` <span class="badge b-vermelho" title="${a.atrasadas} mensalidade(s) em atraso">${a.atrasadas} em atraso</span>` : ''}</td>
        <td><div class="acoes">
          <button class="btn btn-claro btn-pequeno" data-ficha="${a.id}">Ver</button>
          <button class="btn btn-claro btn-pequeno" data-editar="${a.id}">Editar</button>
          <button class="btn btn-claro btn-pequeno" data-status="${a.id}">${a.status === 'ativo' ? 'Inativar' : 'Reativar'}</button>
          <button class="btn btn-claro btn-pequeno" data-excluir="${a.id}" style="color:var(--vermelho)">Excluir</button>
        </div></td>
      </tr>`).join('');
  }

  // ---------- formulário ----------
  function abrirForm(aluno) {
    $('formAluno').reset();
    $('erroForm').hidden = true;
    $('formAluno').dataset.id = aluno ? aluno.id : '';
    $('tituloForm').textContent = aluno ? 'Editar aluno' : 'Novo aluno';
    for (const c of CAMPOS) $(c).value = aluno ? (aluno[c] ?? '') : '';
    const dias = aluno ? aluno.dias_semana.split(',') : [];
    document.querySelectorAll('#dias input').forEach((i) => { i.checked = dias.includes(i.value); });
    if (!aluno) {
      $('valor_mensalidade').value = G.config.valor_padrao || '';
      $('dia_vencimento').value = G.config.dia_vencimento_padrao || '';
    }
    G.abrirModal('mAluno');
    $('nome_completo').focus();
  }

  $('formAluno').addEventListener('submit', async (e) => {
    e.preventDefault();
    const dados = {};
    for (const c of CAMPOS) dados[c] = $(c).value;
    dados.dias_semana = [...document.querySelectorAll('#dias input:checked')].map((i) => i.value);
    const id = $('formAluno').dataset.id;
    $('erroForm').hidden = true;
    $('btnSalvar').disabled = true;
    try {
      const r = await api(id ? `/alunos/${id}` : '/alunos', { method: id ? 'PUT' : 'POST', body: dados });
      G.fecharModal('mAluno');
      toast(r.mensagem);
      await carregar();
      if (id && fichaId === Number(id)) abrirFicha(fichaId);
    } catch (err) {
      $('erroForm').textContent = err.message; $('erroForm').hidden = false;
      $('erroForm').scrollIntoView({ block: 'nearest' });
    } finally { $('btnSalvar').disabled = false; }
  });

  // ---------- ficha ----------
  async function abrirFicha(id) {
    fichaId = id;
    try {
      const a = await api(`/alunos/${id}`);
      $('fichaTitulo').textContent = a.nome_completo;
      const item = (r, v) => `<div><small>${r}</small><strong>${v || '—'}</strong></div>`;
      $('fichaCorpo').innerHTML = `
        <div style="margin-bottom:14px">${G.badge(a.status)}</div>
        <div class="detalhes">
          ${item('Nascimento', a.data_nascimento ? `${dataBR(a.data_nascimento)} (${G.idade(a.data_nascimento)})` : '')}
          ${item('Telefone do aluno', esc(a.telefone))}
          ${item('Série / ano', esc(a.serie))}${item('Disciplinas', esc(a.disciplinas))}
          ${item('Responsável', esc(a.responsavel_nome))}${item('Telefone do responsável', esc(a.responsavel_telefone))}
          ${item('E-mail', esc(a.responsavel_email))}${item('CPF do responsável', esc(a.responsavel_cpf))}
          ${item('Mensalidade', moeda(a.valor_mensalidade))}${item('Vencimento', `Todo dia ${a.dia_vencimento}`)}
          ${item('Dias de aula', esc(G.diasTexto(a.dias_semana)))}
          ${item('Horário', a.horario_inicio ? `${esc(a.horario_inicio)} às ${esc(a.horario_fim || '')}${a.periodo ? ' · ' + G.PERIODOS[a.periodo] : ''}` : '')}
          ${item('Cadastrado em', dataBR(a.criado_em.slice(0, 10)))}
          ${a.observacoes ? `<div style="grid-column:1/-1"><small>Observações</small><strong>${esc(a.observacoes)}</strong></div>` : ''}
        </div>
        <h3 class="sub-titulo">Últimas mensalidades</h3>
        ${a.mensalidades.length ? `<div class="tabela-wrap"><table><thead><tr><th>Competência</th><th>Descrição</th><th>Vencimento</th><th class="num">Valor</th><th>Situação</th></tr></thead><tbody>
          ${a.mensalidades.map((m) => `<tr><td>${esc(G.mesCurto(m.competencia))}</td><td>${esc(m.descricao)}</td><td>${dataBR(m.vencimento)}</td><td class="num">${moeda(m.valor)}</td><td>${G.badge(m.status_exibicao)}</td></tr>`).join('')}
          </tbody></table></div>` : '<p class="vazio" style="padding:10px">Nenhuma mensalidade lançada ainda.</p>'}
        <h3 class="sub-titulo">Contratos</h3>
        ${a.contratos.length ? a.contratos.map((c) => `<p>Nº ${esc(c.numero)} · ${dataBR(c.data_inicio)} ${c.data_fim ? 'até ' + dataBR(c.data_fim) : '(sem término)'} · ${moeda(c.valor_mensal)} ${G.badge(c.status)}</p>`).join('') : '<p class="vazio" style="padding:10px">Nenhum contrato.</p>'}
        <h3 class="sub-titulo">Próximas aulas</h3>
        ${a.proximas_aulas.length ? a.proximas_aulas.map((g) => `<p>${dataBR(g.data_aula)} · ${esc(g.horario_inicio)}–${esc(g.horario_fim)}${g.tipo_aula ? ' · ' + esc(g.tipo_aula) : ''}</p>`).join('') : '<p class="vazio" style="padding:10px">Nenhuma aula agendada.</p>'}`;
      G.abrirModal('mFicha');
    } catch (e) { toast(e.message, 'erro'); }
  }
  $('fichaEditar').addEventListener('click', async () => {
    try { const a = await api(`/alunos/${fichaId}`); G.fecharModal('mFicha'); abrirForm(a); } catch (e) { toast(e.message, 'erro'); }
  });

  // ---------- eventos ----------
  $('btnNovo').addEventListener('click', () => abrirForm(null));
  $('busca').addEventListener('input', G.debounce(desenhar, 120));
  $('filtroStatus').addEventListener('change', carregar);

  $('corpo').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-ficha],[data-editar],[data-status],[data-excluir]');
    if (!b) return;
    if (b.dataset.ficha) return abrirFicha(Number(b.dataset.ficha));
    if (b.dataset.editar) {
      return G.executar(b, async () => abrirForm(await api(`/alunos/${b.dataset.editar}`)));
    }
    const id = Number(b.dataset.status || b.dataset.excluir);
    const aluno = alunos.find((x) => x.id === id);
    if (b.dataset.status) {
      const novo = aluno.status === 'ativo' ? 'inativo' : 'ativo';
      if (novo === 'inativo' && !(await G.confirmar(`Inativar ${aluno.nome_completo}? Ele deixa de receber mensalidades e aulas automáticas, mas o histórico é mantido.`, { ok: 'Inativar' }))) return;
      return G.executar(b, async () => { toast((await api(`/alunos/${id}/status`, { method: 'PUT', body: { status: novo } })).mensagem); await carregar(); });
    }
    if (!(await G.confirmar(`Excluir ${aluno.nome_completo} definitivamente? Mensalidades, contratos e aulas dele também serão apagados.`, { titulo: 'Excluir aluno', ok: 'Excluir', perigo: true }))) return;
    G.executar(b, async () => { toast((await api(`/alunos/${id}`, { method: 'DELETE' })).mensagem); await carregar(); });
  });

  await carregar();
  // permite abrir direto o cadastro: alunos.html?novo=1
  if (new URLSearchParams(location.search).get('novo')) setTimeout(() => abrirForm(null), 300);
});
