// Teste de ponta a ponta da API, usando um banco temporário.
// Rode com: npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('os');
const path = require('path');
const fs = require('fs');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gestao-teste-'));
process.env.DB_PATH = path.join(tmp, 'teste.db');
process.env.ADMIN_USER = 'admin';
process.env.ADMIN_PASSWORD = 'admin123';

const app = require('../src/app');
const { garantirAdmin } = require('../src/auth');
const U = require('../src/utils');

let servidor; let base; let token;
const chamar = async (metodo, url, corpo, semToken) => {
  const r = await fetch(base + url, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(token && !semToken ? { Authorization: `Bearer ${token}` } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  let dados = null;
  try { dados = await r.json(); } catch { /* sem corpo */ }
  return { status: r.status, dados };
};

test.before(async () => {
  garantirAdmin();
  await new Promise((ok) => { servidor = app.listen(0, '127.0.0.1', ok); });
  base = `http://127.0.0.1:${servidor.address().port}`;
});
test.after(() => { servidor.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

test('API exige login', async () => {
  assert.equal((await chamar('GET', '/api/alunos', null, true)).status, 401);
  assert.equal((await chamar('POST', '/api/auth/login', { usuario: 'admin', senha: 'errada' })).status, 401);
  const r = await chamar('POST', '/api/auth/login', { usuario: 'admin', senha: 'admin123' });
  assert.equal(r.status, 200);
  assert.equal(r.dados.usuario.senha_padrao, true);
  token = r.dados.token;
  assert.equal((await chamar('GET', '/api/auth/me')).status, 200);
});

let alunoId; let alunoId2;
const hoje = U.hojeISO();
const mes = hoje.slice(0, 7);

test('alunos: validação, cadastro, edição e status', async () => {
  assert.equal((await chamar('POST', '/api/alunos', { nome_completo: 'Sem dados' })).status, 400);
  const base = {
    nome_completo: 'Ana Souza', data_nascimento: '2014-05-10', serie: '5º ano', responsavel_nome: 'Maria Souza',
    responsavel_telefone: '(61) 99999-0001', valor_mensalidade: 250, dia_vencimento: 10,
    dias_semana: ['qua', 'seg'], horario_inicio: '14:00', horario_fim: '15:00', disciplinas: 'Matemática',
  };
  const r = await chamar('POST', '/api/alunos', base);
  assert.equal(r.status, 201);
  alunoId = r.dados.id;
  const r2 = await chamar('POST', '/api/alunos', { ...base, nome_completo: 'João Pedro', responsavel_nome: 'Carlos', valor_mensalidade: '200,50', dia_vencimento: 31, dias_semana: 'ter,qui' });
  assert.equal(r2.status, 201);
  alunoId2 = r2.dados.id;
  const ficha = await chamar('GET', `/api/alunos/${alunoId}`);
  assert.equal(ficha.dados.dias_semana, 'seg,qua');
  assert.equal((await chamar('GET', `/api/alunos/${alunoId2}`)).dados.valor_mensalidade, 200.5);
  assert.equal((await chamar('PUT', `/api/alunos/${alunoId}`, { ...base, serie: '6º ano' })).status, 200);
  assert.equal((await chamar('PUT', `/api/alunos/${alunoId}/status`, { status: 'xx' })).status, 400);
  assert.equal((await chamar('GET', '/api/alunos?status=ativo')).dados.length, 2);
  assert.equal((await chamar('GET', '/api/alunos/9999')).status, 404);
});

test('mensalidades: gerar, atraso automático, pagar, desfazer', async () => {
  const mesAnterior = U.somarMeses(mes, -2);
  const g = await chamar('POST', '/api/mensalidades/gerar', { mes: mesAnterior });
  assert.equal(g.dados.criadas, 2);
  assert.equal((await chamar('POST', '/api/mensalidades/gerar', { mes: mesAnterior })).dados.criadas, 0); // idempotente
  const lista = await chamar('GET', `/api/mensalidades?mes=${mesAnterior}`);
  assert.equal(lista.dados.length, 2);
  assert.ok(lista.dados.every((m) => m.status_exibicao === 'atrasado'), 'vencidas e não pagas = atrasado');
  const joao = lista.dados.find((m) => m.aluno_nome === 'João Pedro');
  const [ja, jm, jd] = joao.vencimento.split('-').map(Number);
  assert.equal(jd, new Date(ja, jm, 0).getDate()); // dia 31 é ajustado ao último dia do mês
  const ana = lista.dados.find((m) => m.aluno_nome === 'Ana Souza');

  assert.equal((await chamar('PUT', `/api/mensalidades/${ana.id}/pagar`, { forma_pagamento: 'xx' })).status, 400);
  const pg = await chamar('PUT', `/api/mensalidades/${ana.id}/pagar`, { forma_pagamento: 'pix', data_pagamento: hoje });
  assert.equal(pg.status, 200);
  assert.equal((await chamar('PUT', `/api/mensalidades/${ana.id}/pagar`, {})).status, 409);
  assert.equal((await chamar('PUT', `/api/mensalidades/${ana.id}`, { valor: 1, vencimento: hoje })).status, 409);
  assert.equal((await chamar('DELETE', `/api/alunos/${alunoId}`)).status, 409); // tem pagamento
  const resumo = (await chamar('GET', `/api/mensalidades/resumo?mes=${mesAnterior}`)).dados;
  assert.equal(resumo.recebido, 250);
  assert.equal(resumo.em_atraso, 200.5);
  assert.equal(resumo.previsto, 450.5);

  assert.equal((await chamar('PUT', `/api/mensalidades/${ana.id}/desfazer-pagamento`)).status, 200);
  assert.equal((await chamar('PUT', `/api/mensalidades/${joao.id}/cancelar`)).status, 200);
  assert.equal((await chamar('PUT', `/api/mensalidades/${joao.id}/reabrir`)).status, 200);

  const avulsa = await chamar('POST', '/api/mensalidades', { aluno_id: alunoId, competencia: mes, descricao: 'Material', valor: 80, vencimento: U.somarDias(hoje, 5) });
  assert.equal(avulsa.status, 201);
  assert.equal((await chamar('POST', '/api/mensalidades', { aluno_id: alunoId, competencia: mes, descricao: 'Material', valor: 80 })).status, 409);
  assert.equal((await chamar('GET', `/api/mensalidades/${avulsa.dados.id}`)).dados.status_exibicao, 'pendente');
  assert.equal((await chamar('DELETE', `/api/mensalidades/${avulsa.dados.id}`)).status, 200);
});

test('contratos: criar, gerar mensalidades, status e impressão', async () => {
  const r = await chamar('POST', '/api/contratos', { aluno_id: alunoId, data_inicio: `${mes}-01`, data_fim: `${U.somarMeses(mes, 2)}-28`, valor_mensal: 300, dia_vencimento: 5 });
  assert.equal(r.status, 201);
  assert.match(r.dados.numero, /^\d{4}-0001$/);
  assert.equal((await chamar('POST', '/api/contratos', { aluno_id: alunoId, data_inicio: `${mes}-01`, valor_mensal: 1, dia_vencimento: 5 })).status, 409);
  const gm = await chamar('POST', `/api/contratos/${r.dados.id}/gerar-mensalidades`, { meses: 12 });
  assert.equal(gm.dados.criadas, 3, 'respeita a data de término do contrato');
  const imp = await chamar('GET', `/api/contratos/${r.dados.id}`);
  assert.equal(imp.dados.aluno.nome_completo, 'Ana Souza');
  assert.ok(imp.dados.escola.escola_nome);
  assert.equal((await chamar('PUT', `/api/contratos/${r.dados.id}/status`, { status: 'encerrado' })).status, 200);
  assert.equal((await chamar('POST', `/api/contratos/${r.dados.id}/gerar-mensalidades`, {})).status, 409);
});

test('agenda: gerar semana, criar, status', async () => {
  const g = await chamar('POST', '/api/agenda/gerar-semana', { inicio: hoje });
  assert.equal(g.dados.criadas, 4); // Ana seg+qua, João ter+qui
  assert.equal((await chamar('POST', '/api/agenda/gerar-semana', { inicio: hoje })).dados.criadas, 0);
  const seg = U.segundaDaSemana(hoje);
  const aulas = (await chamar('GET', `/api/agenda?inicio=${seg}&fim=${U.somarDias(seg, 6)}`)).dados;
  assert.equal(aulas.length, 4);
  assert.equal((await chamar('PUT', `/api/agenda/${aulas[0].id}/status`, { status: 'realizada' })).status, 200);
  assert.equal((await chamar('POST', '/api/agenda', { aluno_id: alunoId, data_aula: hoje, horario_inicio: '16:00', horario_fim: '15:00' })).status, 400);
  const nova = await chamar('POST', '/api/agenda', { aluno_id: alunoId, data_aula: hoje, horario_inicio: '16:00', horario_fim: '17:00', tipo_aula: 'Reposição' });
  assert.equal(nova.status, 201);
  assert.equal((await chamar('DELETE', `/api/agenda/${nova.dados.id}`)).status, 200);
});

test('dashboard e relatórios', async () => {
  const d = (await chamar('GET', '/api/dashboard')).dados;
  assert.equal(d.alunos_ativos, 2);
  assert.equal(d.grafico.length, 6);
  assert.ok(d.atraso_qtd >= 1);
  for (const tipo of ['financeiro', 'mensalidades', 'pagamentos', 'alunos', 'inadimplencia']) {
    const r = await chamar('GET', `/api/relatorios/${tipo}`);
    assert.equal(r.status, 200, tipo);
    assert.ok(Array.isArray(r.dados.colunas) && Array.isArray(r.dados.linhas), tipo);
  }
  assert.equal((await chamar('GET', '/api/relatorios/inexistente')).status, 404);
  const inad = (await chamar('GET', '/api/relatorios/inadimplencia')).dados;
  assert.ok(inad.linhas.length >= 1 && inad.linhas[0].dias_atraso > 0);
});

test('configurações, senha, perfil e backup', async () => {
  const c = (await chamar('GET', '/api/configuracoes')).dados;
  assert.ok(!('_jwt_secret' in c), 'segredo nunca é exposto');
  assert.equal((await chamar('PUT', '/api/configuracoes', { escola_nome: '' })).status, 400);
  assert.equal((await chamar('PUT', '/api/configuracoes', { ...c, escola_nome: 'Reforço Teste' })).status, 200);
  const bk = await fetch(`${base}/api/configuracoes/backup`, { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(bk.status, 200);
  assert.equal(Buffer.from(await bk.arrayBuffer()).subarray(0, 15).toString(), 'SQLite format 3');

  assert.equal((await chamar('PUT', '/api/auth/senha', { senha_atual: 'x', nova_senha: 'novasenha' })).status, 400);
  assert.equal((await chamar('PUT', '/api/auth/senha', { senha_atual: 'admin123', nova_senha: '123' })).status, 400);
  assert.equal((await chamar('PUT', '/api/auth/senha', { senha_atual: 'admin123', nova_senha: 'novasenha' })).status, 200);
  assert.equal((await chamar('GET', '/api/auth/me')).dados.senha_padrao, false);
  assert.equal((await chamar('POST', '/api/auth/login', { usuario: 'admin', senha: 'novasenha' })).status, 200);
});

test('token adulterado é recusado', async () => {
  const falso = token.slice(0, -3) + 'abc';
  const r = await fetch(`${base}/api/alunos`, { headers: { Authorization: `Bearer ${falso}` } });
  assert.equal(r.status, 401);
});
