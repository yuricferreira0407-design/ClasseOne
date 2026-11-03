const express = require('express');
const { consultar, buscarUm, executar } = require('../db');
const U = require('../utils');

const router = express.Router();

const COLUNAS = [
  'nome_completo', 'data_nascimento', 'telefone', 'serie', 'disciplinas',
  'responsavel_nome', 'responsavel_telefone', 'responsavel_email', 'responsavel_cpf',
  'valor_mensalidade', 'dia_vencimento', 'dias_semana', 'periodo', 'horario_inicio', 'horario_fim', 'observacoes',
];

function lerAluno(b = {}) {
  const d = {
    nome_completo: U.texto(b.nome_completo, { campo: 'Nome do aluno', obrigatorio: true, max: 120 }),
    data_nascimento: U.dataISO(b.data_nascimento, { campo: 'Data de nascimento' }),
    telefone: U.texto(b.telefone, { campo: 'Telefone do aluno', max: 30 }),
    serie: U.texto(b.serie, { campo: 'Série/ano', max: 60 }),
    disciplinas: U.texto(b.disciplinas, { campo: 'Disciplinas', max: 200 }),
    responsavel_nome: U.texto(b.responsavel_nome, { campo: 'Nome do responsável', obrigatorio: true, max: 120 }),
    responsavel_telefone: U.texto(b.responsavel_telefone, { campo: 'Telefone do responsável', obrigatorio: true, max: 30 }),
    responsavel_email: U.texto(b.responsavel_email, { campo: 'E-mail do responsável', max: 120 }),
    responsavel_cpf: U.texto(b.responsavel_cpf, { campo: 'CPF do responsável', max: 20 }),
    valor_mensalidade: U.dinheiro(b.valor_mensalidade, { campo: 'Valor da mensalidade' }),
    dia_vencimento: U.inteiro(b.dia_vencimento, { campo: 'Dia de vencimento', min: 1, max: 31 }),
    dias_semana: U.diasSemana(b.dias_semana),
    periodo: U.opcao(b.periodo, ['manha', 'tarde', 'noite'], 'Período', false),
    horario_inicio: U.hora(b.horario_inicio, { campo: 'Horário de início' }),
    horario_fim: U.hora(b.horario_fim, { campo: 'Horário de término' }),
    observacoes: U.texto(b.observacoes, { campo: 'Observações', max: 1000 }),
  };
  if (d.responsavel_email && !/^\S+@\S+\.\S+$/.test(d.responsavel_email)) throw U.erro(400, 'E-mail do responsável inválido.');
  U.validarIntervalo(d.horario_inicio, d.horario_fim);
  return d;
}

// Lista (com situação financeira resumida de cada aluno)
router.get('/', (req, res) => {
  const hoje = U.hojeISO();
  const status = req.query.status === 'ativo' || req.query.status === 'inativo' ? req.query.status : null;
  const linhas = consultar(
    `SELECT a.*,
       (SELECT COUNT(*) FROM mensalidades m WHERE m.aluno_id = a.id AND m.status = 'pendente' AND m.vencimento < ?) AS atrasadas,
       (SELECT COALESCE(SUM(m.valor), 0) FROM mensalidades m WHERE m.aluno_id = a.id AND m.status = 'pendente') AS em_aberto
     FROM alunos a
     WHERE (? IS NULL OR a.status = ?)
     ORDER BY a.nome_completo COLLATE NOCASE`,
    hoje, status, status,
  );
  res.json(linhas);
});

// Ficha completa do aluno
router.get('/:id', (req, res) => {
  const id = U.idParam(req);
  const aluno = buscarUm('SELECT * FROM alunos WHERE id = ?', id);
  if (!aluno) throw U.erro(404, 'Aluno não encontrado.');
  const hoje = U.hojeISO();
  res.json({
    ...aluno,
    mensalidades: consultar(
      `SELECT m.*, CASE WHEN m.status = 'pendente' AND m.vencimento < ? THEN 'atrasado' ELSE m.status END AS status_exibicao
       FROM mensalidades m WHERE m.aluno_id = ? ORDER BY m.competencia DESC, m.id DESC LIMIT 12`, hoje, id),
    contratos: consultar('SELECT * FROM contratos WHERE aluno_id = ? ORDER BY data_inicio DESC', id),
    proximas_aulas: consultar(
      "SELECT * FROM agendamentos WHERE aluno_id = ? AND data_aula >= ? AND status = 'agendada' ORDER BY data_aula, horario_inicio LIMIT 5", id, hoje),
  });
});

router.post('/', (req, res) => {
  const d = lerAluno(req.body);
  const r = executar(
    `INSERT INTO alunos (${COLUNAS.join(', ')}) VALUES (${COLUNAS.map(() => '?').join(', ')})`,
    ...COLUNAS.map((c) => d[c]),
  );
  res.status(201).json({ mensagem: 'Aluno cadastrado com sucesso!', id: r.lastInsertRowid });
});

router.put('/:id', (req, res) => {
  const id = U.idParam(req);
  if (!buscarUm('SELECT id FROM alunos WHERE id = ?', id)) throw U.erro(404, 'Aluno não encontrado.');
  const d = lerAluno(req.body);
  executar(`UPDATE alunos SET ${COLUNAS.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, ...COLUNAS.map((c) => d[c]), id);
  res.json({ mensagem: 'Aluno atualizado com sucesso!' });
});

router.put('/:id/status', (req, res) => {
  const id = U.idParam(req);
  const status = U.opcao(req.body?.status, ['ativo', 'inativo'], 'Status');
  const r = executar('UPDATE alunos SET status = ? WHERE id = ?', status, id);
  if (!r.changes) throw U.erro(404, 'Aluno não encontrado.');
  res.json({ mensagem: status === 'ativo' ? 'Aluno reativado.' : 'Aluno inativado.' });
});

router.delete('/:id', (req, res) => {
  const id = U.idParam(req);
  if (!buscarUm('SELECT id FROM alunos WHERE id = ?', id)) throw U.erro(404, 'Aluno não encontrado.');
  const pagos = buscarUm("SELECT COUNT(*) AS n FROM mensalidades WHERE aluno_id = ? AND status = 'pago'", id).n;
  if (pagos > 0) {
    throw U.erro(409, 'Este aluno tem pagamentos registrados e não pode ser excluído (isso apagaria o histórico financeiro). Inative o aluno em vez de excluir.');
  }
  executar('DELETE FROM alunos WHERE id = ?', id);
  res.json({ mensagem: 'Aluno excluído.' });
});

module.exports = router;
