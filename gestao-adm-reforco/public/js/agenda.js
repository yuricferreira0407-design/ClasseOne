G.iniciar(async () => {
  const { esc, api, toast, dataBR } = G;
  const $ = (id) => document.getElementById(id);
  const NOMES = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
  let inicio = G.segunda(G.hoje());
  let aulas = [];
  let alunos = [];
  let editando = null;

  async function carregar() {
    const fim = G.somarDias(inicio, 6);
    $('semTitulo').textContent = `${dataBR(inicio).slice(0, 5)} a ${dataBR(fim).slice(0, 5)}`;
    try { aulas = await api(`/agenda?inicio=${inicio}&fim=${fim}`); desenhar(); }
    catch (e) { $('semana').innerHTML = `<div class="card erro-box" style="grid-column:1/-1">${esc(e.message)}</div>`; }
  }

  function desenhar() {
    $('semana').innerHTML = NOMES.map((nome, i) => {
      const dia = G.somarDias(inicio, i);
      const doDia = aulas.filter((a) => a.data_aula === dia);
      return `<div class="dia-col ${dia === G.hoje() ? 'hoje' : ''}">
        <div class="dia-topo"><strong>${nome}</strong><span>${dataBR(dia).slice(0, 5)}</span></div>
        <div class="dia-aulas">${doDia.length ? doDia.map((a) => `
          <button class="aula ${esc(a.status)}" data-id="${a.id}"><b>${esc(a.horario_inicio)} – ${esc(a.horario_fim)}</b>${esc(a.aluno_nome)}<small>${esc(a.tipo_aula || '')}${a.status !== 'agendada' ? ' · ' + esc(G.badge(a.status).replace(/<[^>]+>/g, '')) : ''}</small></button>`).join('')
          : '<div class="dia-vazio">Sem aulas</div>'}</div></div>`;
    }).join('');
  }

  async function garantirAlunos() {
    if (alunos.length) return;
    alunos = await api('/alunos?status=ativo');
  }
  function montarSelect(selecionado) {
    let opcoes = alunos.map((a) => `<option value="${a.id}">${esc(a.nome_completo)}</option>`).join('');
    if (selecionado && !alunos.some((a) => a.id === selecionado.aluno_id)) opcoes += `<option value="${selecionado.aluno_id}">${esc(selecionado.aluno_nome)}</option>`;
    $('aluno_id').innerHTML = '<option value="">Selecione...</option>' + opcoes;
  }

  async function abrir(aula, dataPadrao) {
    await garantirAlunos();
    editando = aula;
    $('erroAula').hidden = true;
    $('tituloAula').textContent = aula ? 'Editar aula' : 'Nova aula';
    montarSelect(aula);
    $('aluno_id').value = aula ? aula.aluno_id : '';
    $('data_aula').value = aula ? aula.data_aula : (dataPadrao || G.hoje());
    $('horario_inicio').value = aula ? aula.horario_inicio : '14:00';
    $('horario_fim').value = aula ? aula.horario_fim : '15:00';
    $('tipo_aula').value = aula ? (aula.tipo_aula || '') : '';
    $('observacao').value = aula ? (aula.observacao || '') : '';
    $('btnExcluir').hidden = !aula;
    $('blocoStatus').hidden = !aula;
    if (aula) {
      $('botoesStatus').innerHTML = [['agendada', 'Agendada'], ['realizada', '✅ Realizada'], ['faltou', 'Faltou'], ['cancelada', 'Cancelada']]
        .map(([s, t]) => `<button type="button" class="btn btn-pequeno ${aula.status === s ? 'btn-primario' : 'btn-claro'}" data-status="${s}">${t}</button>`).join('');
    }
    G.abrirModal('mAula');
  }

  $('aluno_id').addEventListener('change', () => {
    const a = alunos.find((x) => x.id === Number($('aluno_id').value));
    if (a && !editando) {
      if (a.horario_inicio) $('horario_inicio').value = a.horario_inicio;
      if (a.horario_fim) $('horario_fim').value = a.horario_fim;
      if (a.disciplinas) $('tipo_aula').value = a.disciplinas;
    }
  });

  $('semana').addEventListener('click', (e) => {
    const b = e.target.closest('.aula');
    if (b) abrir(aulas.find((a) => a.id === Number(b.dataset.id)));
  });

  $('botoesStatus').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-status]');
    if (!b) return;
    G.executar(b, async () => {
      await api(`/agenda/${editando.id}/status`, { method: 'PUT', body: { status: b.dataset.status } });
      G.fecharModal('mAula'); toast('Situação da aula atualizada.'); await carregar();
    });
  });

  $('formAula').addEventListener('submit', async (e) => {
    e.preventDefault();
    const corpo = { aluno_id: $('aluno_id').value, data_aula: $('data_aula').value, horario_inicio: $('horario_inicio').value, horario_fim: $('horario_fim').value, tipo_aula: $('tipo_aula').value, observacao: $('observacao').value };
    try {
      const r = await api(editando ? `/agenda/${editando.id}` : '/agenda', { method: editando ? 'PUT' : 'POST', body: corpo });
      G.fecharModal('mAula'); toast(r.mensagem);
      if (corpo.data_aula < inicio || corpo.data_aula > G.somarDias(inicio, 6)) inicio = G.segunda(corpo.data_aula);
      await carregar();
    } catch (err) { $('erroAula').textContent = err.message; $('erroAula').hidden = false; }
  });

  $('btnExcluir').addEventListener('click', async (e) => {
    if (!(await G.confirmar('Excluir esta aula da agenda?', { ok: 'Excluir', perigo: true }))) return;
    G.executar(e.currentTarget, async () => { await api(`/agenda/${editando.id}`, { method: 'DELETE' }); G.fecharModal('mAula'); toast('Aula excluída.'); await carregar(); });
  });

  $('semAnt').addEventListener('click', () => { inicio = G.somarDias(inicio, -7); carregar(); });
  $('semProx').addEventListener('click', () => { inicio = G.somarDias(inicio, 7); carregar(); });
  $('btnHoje').addEventListener('click', () => { inicio = G.segunda(G.hoje()); carregar(); });
  $('btnNova').addEventListener('click', (e) => G.executar(e.currentTarget, () => abrir(null, G.hoje() >= inicio && G.hoje() <= G.somarDias(inicio, 6) ? G.hoje() : inicio)));
  $('btnGerar').addEventListener('click', async (e) => {
    if (!(await G.confirmar('Criar as aulas desta semana a partir dos dias e horários cadastrados nos alunos ativos? Alunos que já têm aula no dia são ignorados.', { ok: 'Gerar aulas' }))) return;
    G.executar(e.currentTarget, async () => { toast((await api('/agenda/gerar-semana', { method: 'POST', body: { inicio } })).mensagem); await carregar(); });
  });

  await carregar();
});
