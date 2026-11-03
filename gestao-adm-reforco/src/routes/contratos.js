const express = require('express');
const { consultar, buscarUm, executar, transacao, configuracoes } = require('../db');
const U = require('../utils');

const router = express.Router();

const SELECT_BASE = `
  SELECT c.*, a.nome_completo AS aluno_nome, a.responsavel_nome
  FROM contratos c JOIN alunos a ON a.id = c.aluno_id`;

function proximoNumero() {
  const ano = new Date().getFullYear();
  const r = buscarUm(
    'SELECT MAX(CAST(substr(numero, 6) AS INTEGER)) AS ultimo FROM contratos WHERE numero LIKE ?', `${ano}-%`);
  return `${ano}-${String((r.ultimo || 0) + 1).padStart(4, '0')}`;
}

function lerContrato(b = {}, aluno) {
  const d = {
    data_inicio: U.dataISO(b.data_inicio, { campo: 'Data de início', obrigatorio: true }),
    data_fim: U.dataISO(b.data_fim, { campo: 'Data de término' }),
    valor_mensal: U.dinheiro(b.valor_mensal, { campo: 'Valor mensal' }),
    dia_vencimento: U.inteiro(b.dia_vencimento, { campo: 'Dia de vencimento', min: 1, max: 31 }),
    observacoes: U.texto(b.observacoes, { campo: 'Observações', max: 1000 }),
  };
  if (d.data_fim && d.data_fim < d.data_inicio) throw U.erro(400, 'A data de término deve ser depois da data de início.');
  return d;
}

function obter(req) {
  const c = buscarUm('SELECT * FROM contratos WHERE id = ?', U.idParam(req));
  if (!c) throw U.erro(404, 'Contrato não encontrado.');
  return c;
}

router.get('/', (req, res) => {
  const status = ['ativo', 'encerrado', 'cancelado'].includes(req.query.status) ? req.query.status : null;
  res.json(consultar(`${SELECT_BASE} WHERE (? IS NULL OR c.status = ?) ORDER BY c.data_inicio DESC, c.id DESC`, status, status));
});

// Dados completos para impressão do contrato
router.get('/:id', (req, res) => {
  const c = obter(req);
  const aluno = buscarUm('SELECT * FROM alunos WHERE id = ?', c.aluno_id);
  res.json({ ...c, aluno, escola: configuracoes() });
});

router.post('/', (req, res) => {
  const alunoId = U.inteiro(req.body?.aluno_id, { campo: 'Aluno', min: 1 });
  const aluno = buscarUm('SELECT * FROM alunos WHERE id = ?', alunoId);
  if (!aluno) throw U.erro(404, 'Aluno não encontrado.');
  const d = lerContrato(req.body, aluno);
  if (buscarUm("SELECT id FROM contratos WHERE aluno_id = ? AND status = 'ativo'", alunoId)) {
    throw U.erro(409, 'Este aluno já tem um contrato ativo. Encerre o contrato atual antes de criar outro.');
  }
  const numero = proximoNumero();
  const r = executar(
    `INSERT INTO contratos (numero, aluno_id, data_inicio, data_fim, valor_mensal, dia_vencimento, observacoes)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    numero, alunoId, d.data_inicio, d.data_fim, d.valor_mensal, d.dia_vencimento, d.observacoes,
  );
  res.status(201).json({ mensagem: `Contrato ${numero} criado!`, id: r.lastInsertRowid, numero });
});

router.put('/:id', (req, res) => {
  const c = obter(req);
  const d = lerContrato(req.body);
  executar(
    'UPDATE contratos SET data_inicio = ?, data_fim = ?, valor_mensal = ?, dia_vencimento = ?, observacoes = ? WHERE id = ?',
    d.data_inicio, d.data_fim, d.valor_mensal, d.dia_vencimento, d.observacoes, c.id,
  );
  res.json({ mensagem: 'Contrato atualizado.' });
});

router.put('/:id/status', (req, res) => {
  const c = obter(req);
  const status = U.opcao(req.body?.status, ['ativo', 'encerrado', 'cancelado'], 'Status');
  if (status === 'ativo' && buscarUm("SELECT id FROM contratos WHERE aluno_id = ? AND status = 'ativo' AND id <> ?", c.aluno_id, c.id)) {
    throw U.erro(409, 'Este aluno já tem outro contrato ativo.');
  }
  executar('UPDATE contratos SET status = ? WHERE id = ?', status, c.id);
  res.json({ mensagem: 'Status do contrato atualizado.' });
});

// Gera as mensalidades do contrato (a partir do início, respeitando a data de término)
router.post('/:id/gerar-mensalidades', (req, res) => {
  const c = obter(req);
  if (c.status !== 'ativo') throw U.erro(409, 'Só é possível gerar mensalidades de contratos ativos.');
  const meses = U.inteiro(req.body?.meses ?? 12, { campo: 'Quantidade de meses', min: 1, max: 24 });
  const primeira = c.data_inicio.slice(0, 7);
  const ultimaPermitida = c.data_fim ? c.data_fim.slice(0, 7) : null;
  let criadas = 0;
  let ignoradas = 0;
  transacao(() => {
    for (let i = 0; i < meses; i += 1) {
      const comp = U.somarMeses(primeira, i);
      if (ultimaPermitida && comp > ultimaPermitida) break;
      const r = executar(
        `INSERT OR IGNORE INTO mensalidades (aluno_id, contrato_id, competencia, descricao, valor, vencimento)
         VALUES (?, ?, ?, 'Mensalidade', ?, ?)`,
        c.aluno_id, c.id, comp, c.valor_mensal, U.vencimentoDoMes(comp, c.dia_vencimento),
      );
      if (r.changes) criadas += 1; else ignoradas += 1;
    }
  });
  res.json({ criadas, ignoradas, mensagem: `${criadas} mensalidade(s) gerada(s)${ignoradas ? ` (${ignoradas} já existiam)` : ''}.` });
});

router.delete('/:id', (req, res) => {
  const c = obter(req);
  executar('DELETE FROM contratos WHERE id = ?', c.id);
  res.json({ mensagem: 'Contrato excluído. As mensalidades já geradas foram mantidas.' });
});

module.exports = router;
