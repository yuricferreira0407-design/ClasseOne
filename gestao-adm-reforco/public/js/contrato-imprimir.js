(function () {
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const moeda = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const data = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const DIAS = { seg: 'segunda-feira', ter: 'terça-feira', qua: 'quarta-feira', qui: 'quinta-feira', sex: 'sexta-feira', sab: 'sábado', dom: 'domingo' };
  const token = localStorage.getItem('gestao_token');
  const doc = document.getElementById('doc');
  if (!token) { location.href = 'login.html'; return; }

  const id = new URLSearchParams(location.search).get('id');
  fetch(`/api/contratos/${encodeURIComponent(id)}`, { headers: { Authorization: 'Bearer ' + token } })
    .then(async (r) => {
      if (r.status === 401) { localStorage.removeItem('gestao_token'); location.href = 'login.html'; return; }
      const c = await r.json();
      if (!r.ok) throw new Error(c.erro || 'Erro ao carregar o contrato.');
      const a = c.aluno; const e = c.escola;
      const hoje = new Date();
      const dias = a.dias_semana ? a.dias_semana.split(',').map((d) => DIAS[d]).join(', ') : '';
      const horario = a.horario_inicio && a.horario_fim ? `, das ${a.horario_inicio} às ${a.horario_fim}` : '';
      const cidade = e.escola_cidade || '____________';
      document.title = `Contrato ${c.numero}`;
      doc.innerHTML = `
        <h1>Contrato de Prestação de Serviços de Reforço Escolar</h1>
        <div class="numero">Contrato nº ${esc(c.numero)}</div>

        <h2>Das partes</h2>
        <p><b>CONTRATADA:</b> ${esc(e.escola_nome)}${e.escola_documento ? `, inscrita sob o CPF/CNPJ nº ${esc(e.escola_documento)}` : ''}${e.escola_endereco ? `, com sede em ${esc(e.escola_endereco)}` : ''}${e.escola_representante ? `, representada por ${esc(e.escola_representante)}` : ''}.</p>
        <p><b>CONTRATANTE:</b> ${esc(a.responsavel_nome)}${a.responsavel_cpf ? `, CPF nº ${esc(a.responsavel_cpf)}` : ''}, responsável legal pelo(a) aluno(a) <b>${esc(a.nome_completo)}</b>${a.serie ? `, ${esc(a.serie)}` : ''}${a.responsavel_telefone ? `. Contato: ${esc(a.responsavel_telefone)}` : ''}.</p>

        <h2>Cláusula 1ª — Do objeto</h2>
        <p>O presente contrato tem por objeto a prestação de serviços de aulas de reforço escolar ao(à) aluno(a) acima identificado(a)${a.disciplinas ? `, nas disciplinas: ${esc(a.disciplinas)}` : ''}${dias ? `, às ${esc(dias)}${esc(horario)}` : ''}.</p>

        <h2>Cláusula 2ª — Do valor e do pagamento</h2>
        <p>Pelos serviços, o CONTRATANTE pagará à CONTRATADA a mensalidade de <b>${moeda(c.valor_mensal)}</b>, com vencimento todo dia <b>${c.dia_vencimento}</b> de cada mês.</p>

        <h2>Cláusula 3ª — Da vigência</h2>
        <p>Este contrato vigora a partir de <b>${data(c.data_inicio)}</b>${c.data_fim ? ` até <b>${data(c.data_fim)}</b>` : ', por prazo indeterminado'}, podendo ser rescindido por qualquer das partes mediante comunicação prévia por escrito.</p>
        ${c.observacoes ? `<h2>Condições especiais</h2><p>${esc(c.observacoes)}</p>` : ''}
        ${e.contrato_clausulas ? `<h2>Cláusulas adicionais</h2>${esc(e.contrato_clausulas).split('\n').map((l) => `<p>${l}</p>`).join('')}` : ''}

        <p style="margin-top:26px">${esc(cidade)}, ${hoje.getDate()} de ${MESES[hoje.getMonth()]} de ${hoje.getFullYear()}.</p>
        <div class="assinaturas"><div>${esc(e.escola_nome)}<br>CONTRATADA</div><div>${esc(a.responsavel_nome)}<br>CONTRATANTE</div></div>`;
    })
    .catch((err) => { doc.innerHTML = `<p style="text-align:center;color:#b91c1c">${esc(err.message)}</p>`; });
})();
