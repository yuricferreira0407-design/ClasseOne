const express = require('express');
const { consultar, buscarUm, executar, transacao } = require('../db');
const U = require('../utils');

const router = express.Router();

const FORMAS = ['pix', 'dinheiro', 'cartao_debito', 'cartao_credito', 'transferencia', 'boleto', 'outro'];

const SELECT_BASE = `
  SELECT m.*, a.nome_completo AS aluno_nome, a.responsavel_nome, a.responsavel_telefone,
         CASE WHEN m.status = 'pendente' AND m.vencimento < ? THEN 'atrasado' ELSE m.status END AS status_exibicao
  FROM mensalidades m
  JOIN alunos a ON a.id = m.aluno_id`;

const buscar = (id) => buscarUm(`${SELECT_BASE} WHERE m.id = ?`, U.hojeISO(), id);

function obter(req) {
  const m = buscarUm('SELECT * FROM mensalidades WHERE id = ?', U.idParam(req));
  if (!m) throw U.erro(404, 'Mensalidade não encontrada.');
  return m;
}

// Lista (filtros: mes=AAAA-MM, aluno_id, status=pendente|pago|atrasado|cancelado)
router.get('/', (req, res) => {
  const hoje = U.hojeISO();
  const cond = [];
  const params = [hoje];
  if (req.query.mes) { cond.push('m.competencia = ?'); params.push(U.competencia(req.query.mes)); }
  if (req.query.aluno_id) { cond.push('m.aluno_id = ?'); params.push(Number(req.query.aluno_id)); }
  let linhas = consultar(
    `${SELECT_BASE} ${cond.length ? 'WHERE ' + cond.join(' AND ') : ''} ORDER BY m.vencimento, a.nome_completo COLLATE NOCASE`,
    ...params,
  );
  if (req.query.status) linhas = linhas.filter((l) => l.status_exibicao === req.query.status);
  res.json(linhas);
});

// Totais de uma competência
router.get('/resumo', (req, res) => {
  const hoje = U.hojeISO();
  const mes = req.query.mes ? U.competencia(req.query.mes) : hoje.slice(0, 7);
  const r = buscarUm(
    `SELECT
       COALESCE(SUM(CASE WHEN status <> 'cancelado' THEN valor END), 0)                       AS previsto,
       COALESCE(SUM(CASE WHEN status = 'pago' THEN valor_pago END), 0)                         AS recebido,
       COALESCE(SUM(CASE WHEN status = 'pendente' AND vencimento >= ? THEN valor END), 0)      AS a_receber,
       COALESCE(SUM(CASE WHEN status = 'pendente' AND vencimento <  ? THEN valor END), 0)      AS em_atraso,
       COALESCE(SUM(CASE WHEN status = 'pago' THEN 1 END), 0)                                  AS qtd_pagas,
       COALESCE(SUM(CASE WHEN status = 'pendente' AND vencimento >= ? THEN 1 END), 0)          AS qtd_a_receber,
       COALESCE(SUM(CASE WHEN status = 'pendente' AND vencimento <  ? THEN 1 END), 0)          AS qtd_atrasadas
     FROM mensalidades WHERE competencia = ?`,
    hoje, hoje, hoje, hoje, mes,
  );
  res.json({ mes, ...r });
});

// Gera as mensalidades de todos os alunos ativos para uma competência
router.post('/gerar', (req, res) => {
  const mes = U.competencia(req.body?.mes, { campo: 'Mês' });
  const inicioMes = U.primeiroDiaMes(mes);
  const fimMes = U.ultimoDiaMes(mes);
  const alunos = consultar("SELECT * FROM alunos WHERE status = 'ativo' ORDER BY nome_completo COLLATE NOCASE");
  let criadas = 0;
  let ignoradas = 0;
  transacao(() => {
    for (const a of alunos) {
      const contrato = buscarUm(
        `SELECT * FROM contratos WHERE aluno_id = ? AND status = 'ativo'
           AND data_inicio <= ? AND (data_fim IS NULL OR data_fim >= ?) ORDER BY data_inicio DESC LIMIT 1`,
        a.id, fimMes, inicioMes,
      );
      const valor = contrato ? contrato.valor_mensal : a.valor_mensalidade;
      const dia = contrato ? contrato.dia_vencimento : a.dia_vencimento;
      const r = executar(
        `INSERT OR IGNORE INTO mensalidades (aluno_id, contrato_id, competencia, descricao, valor, vencimento)
         VALUES (?, ?, ?, 'Mensalidade', ?, ?)`,
        a.id, contrato ? contrato.id : null, mes, valor, U.vencimentoDoMes(mes, dia),
      );
      if (r.changes) criadas += 1; else ignoradas += 1;
    }
  });
  res.json({
    mes, criadas, ignoradas,
    mensagem: criadas
      ? `${criadas} mensalidade(s) gerada(s)${ignoradas ? ` (${ignoradas} já existiam)` : ''}.`
      : 'Nenhuma mensalidade nova: todos os alunos ativos já têm cobrança neste mês.',
  });
});

// Cobrança avulsa (mensalidade manual, matrícula, material etc.)
router.post('/', (req, res) => {
  const b = req.body || {};
  const alunoId = U.inteiro(b.aluno_id, { campo: 'Aluno', min: 1 });
  const aluno = buscarUm('SELECT * FROM alunos WHERE id = ?', alunoId);
  if (!aluno) throw U.erro(404, 'Aluno não encontrado.');
  const comp = U.competencia(b.competencia);
  const descricao = U.texto(b.descricao, { campo: 'Descrição', max: 80 }) || 'Mensalidade';
  const valor = U.dinheiro(b.valor, { campo: 'Valor' });
  const venc = U.dataISO(b.vencimento, { campo: 'Vencimento' }) || U.vencimentoDoMes(comp, aluno.dia_vencimento);
  const obs = U.texto(b.observacao, { campo: 'Observação', max: 300 });
  if (buscarUm('SELECT id FROM mensalidades WHERE aluno_id = ? AND competencia = ? AND descricao = ?', alunoId, comp, descricao)) {
    throw U.erro(409, `Este aluno já tem "${descricao}" lançada em ${comp}.`);
  }
  const r = executar(
    'INSERT INTO mensalidades (aluno_id, competencia, descricao, valor, vencimento, observacao) VALUES (?, ?, ?, ?, ?, ?)',
    alunoId, comp, descricao, valor, venc, obs,
  );
  res.status(201).json({ mensagem: 'Cobrança lançada com sucesso!', id: r.lastInsertRowid });
});

router.get('/:id', (req, res) => {
  const m = buscar(U.idParam(req));
  if (!m) throw U.erro(404, 'Mensalidade não encontrada.');
  res.json(m);
});

router.put('/:id', (req, res) => {
  const m = obter(req);
  if (m.status === 'pago') throw U.erro(409, 'Desfaça o pagamento antes de editar esta mensalidade.');
  const b = req.body || {};
  const valor = U.dinheiro(b.valor, { campo: 'Valor' });
  const venc = U.dataISO(b.vencimento, { campo: 'Vencimento', obrigatorio: true });
  const descricao = U.texto(b.descricao, { campo: 'Descrição', max: 80 }) || m.descricao;
  const obs = U.texto(b.observacao, { campo: 'Observação', max: 300 });
  if (descricao !== m.descricao
    && buscarUm('SELECT id FROM mensalidades WHERE aluno_id = ? AND competencia = ? AND descricao = ? AND id <> ?', m.aluno_id, m.competencia, descricao, m.id)) {
    throw U.erro(409, 'Já existe outra cobrança com essa descrição nesta competência.');
  }
  executar('UPDATE mensalidades SET valor = ?, vencimento = ?, descricao = ?, observacao = ? WHERE id = ?', valor, venc, descricao, obs, m.id);
  res.json({ mensagem: 'Mensalidade atualizada.' });
});

router.put('/:id/pagar', (req, res) => {
  const m = obter(req);
  if (m.status !== 'pendente') throw U.erro(409, m.status === 'pago' ? 'Esta mensalidade já está paga.' : 'Reabra a mensalidade cancelada antes de registrar pagamento.');
  const b = req.body || {};
  const data = U.dataISO(b.data_pagamento, { campo: 'Data do pagamento' }) || U.hojeISO();
  const valorPago = U.dinheiro(b.valor_pago, { campo: 'Valor pago', obrigatorio: false }) ?? m.valor;
  const forma = U.opcao(b.forma_pagamento, FORMAS, 'Forma de pagamento', false) || 'pix';
  const obs = U.texto(b.observacao, { campo: 'Observação', max: 300 }) || m.observacao;
  executar(
    "UPDATE mensalidades SET status = 'pago', data_pagamento = ?, valor_pago = ?, forma_pagamento = ?, observacao = ? WHERE id = ?",
    data, valorPago, forma, obs, m.id,
  );
  res.json({ mensagem: 'Pagamento registrado!' });
});

router.put('/:id/desfazer-pagamento', (req, res) => {
  const m = obter(req);
  if (m.status !== 'pago') throw U.erro(409, 'Esta mensalidade não está paga.');
  executar("UPDATE mensalidades SET status = 'pendente', data_pagamento = NULL, valor_pago = NULL, forma_pagamento = NULL WHERE id = ?", m.id);
  res.json({ mensagem: 'Pagamento desfeito.' });
});

router.put('/:id/cancelar', (req, res) => {
  const m = obter(req);
  if (m.status === 'pago') throw U.erro(409, 'Desfaça o pagamento antes de cancelar.');
  executar("UPDATE mensalidades SET status = 'cancelado' WHERE id = ?", m.id);
  res.json({ mensagem: 'Mensalidade cancelada.' });
});

router.put('/:id/reabrir', (req, res) => {
  const m = obter(req);
  if (m.status !== 'cancelado') throw U.erro(409, 'Apenas mensalidades canceladas podem ser reabertas.');
  executar("UPDATE mensalidades SET status = 'pendente' WHERE id = ?", m.id);
  res.json({ mensagem: 'Mensalidade reaberta.' });
});

router.delete('/:id', (req, res) => {
  const m = obter(req);
  if (m.status === 'pago') throw U.erro(409, 'Desfaça o pagamento antes de excluir.');
  executar('DELETE FROM mensalidades WHERE id = ?', m.id);
  res.json({ mensagem: 'Mensalidade excluída.' });
});

module.exports = router;
