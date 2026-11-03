const express = require('express');
const { consultar, buscarUm, executar, transacao } = require('../db');
const U = require('../utils');

const router = express.Router();
const STATUS = ['agendada', 'realizada', 'cancelada', 'faltou'];

const SELECT_BASE = `
  SELECT g.*, a.nome_completo AS aluno_nome, a.serie AS aluno_serie
  FROM agendamentos g JOIN alunos a ON a.id = g.aluno_id`;

function lerAula(b = {}) {
  const alunoId = U.inteiro(b.aluno_id, { campo: 'Aluno', min: 1 });
  if (!buscarUm('SELECT id FROM alunos WHERE id = ?', alunoId)) throw U.erro(404, 'Aluno não encontrado.');
  const d = {
    aluno_id: alunoId,
    data_aula: U.dataISO(b.data_aula, { campo: 'Data da aula', obrigatorio: true }),
    horario_inicio: U.hora(b.horario_inicio, { campo: 'Horário de início', obrigatorio: true }),
    horario_fim: U.hora(b.horario_fim, { campo: 'Horário de término', obrigatorio: true }),
    tipo_aula: U.texto(b.tipo_aula, { campo: 'Disciplina/tipo de aula', max: 100 }),
    observacao: U.texto(b.observacao, { campo: 'Observação', max: 300 }),
  };
  U.validarIntervalo(d.horario_inicio, d.horario_fim);
  return d;
}

function obter(req) {
  const g = buscarUm('SELECT * FROM agendamentos WHERE id = ?', U.idParam(req));
  if (!g) throw U.erro(404, 'Aula não encontrada.');
  return g;
}

// Lista por período (inicio e fim em AAAA-MM-DD)
router.get('/', (req, res) => {
  const hoje = U.hojeISO();
  const inicio = U.dataISO(req.query.inicio, { campo: 'Início' }) || U.segundaDaSemana(hoje);
  const fim = U.dataISO(req.query.fim, { campo: 'Fim' }) || U.somarDias(inicio, 6);
  res.json(consultar(`${SELECT_BASE} WHERE g.data_aula BETWEEN ? AND ? ORDER BY g.data_aula, g.horario_inicio, a.nome_completo COLLATE NOCASE`, inicio, fim));
});

// Cria as aulas de uma semana a partir dos dias e horários cadastrados nos alunos ativos
router.post('/gerar-semana', (req, res) => {
  const base = U.dataISO(req.body?.inicio, { campo: 'Semana' }) || U.hojeISO();
  const segunda = U.segundaDaSemana(base);
  const alunos = consultar("SELECT * FROM alunos WHERE status = 'ativo' AND dias_semana <> '' AND horario_inicio IS NOT NULL AND horario_fim IS NOT NULL");
  let criadas = 0;
  let ignoradas = 0;
  transacao(() => {
    for (const a of alunos) {
      for (const dia of a.dias_semana.split(',')) {
        const data = U.somarDias(segunda, U.DIAS.indexOf(dia));
        const existe = buscarUm('SELECT id FROM agendamentos WHERE aluno_id = ? AND data_aula = ?', a.id, data);
        if (existe) { ignoradas += 1; continue; }
        executar(
          'INSERT INTO agendamentos (aluno_id, data_aula, horario_inicio, horario_fim, tipo_aula) VALUES (?, ?, ?, ?, ?)',
          a.id, data, a.horario_inicio, a.horario_fim, a.disciplinas || 'Reforço escolar',
        );
        criadas += 1;
      }
    }
  });
  res.json({
    criadas, ignoradas, inicio: segunda,
    mensagem: criadas
      ? `${criadas} aula(s) criada(s) para a semana${ignoradas ? ` (${ignoradas} já existiam)` : ''}.`
      : 'Nenhuma aula nova: confira se os alunos ativos têm dias e horários cadastrados.',
  });
});

router.post('/', (req, res) => {
  const d = lerAula(req.body);
  const r = executar(
    'INSERT INTO agendamentos (aluno_id, data_aula, horario_inicio, horario_fim, tipo_aula, observacao) VALUES (?, ?, ?, ?, ?, ?)',
    d.aluno_id, d.data_aula, d.horario_inicio, d.horario_fim, d.tipo_aula, d.observacao,
  );
  res.status(201).json({ mensagem: 'Aula agendada!', id: r.lastInsertRowid });
});

router.put('/:id', (req, res) => {
  const g = obter(req);
  const d = lerAula(req.body);
  executar(
    'UPDATE agendamentos SET aluno_id = ?, data_aula = ?, horario_inicio = ?, horario_fim = ?, tipo_aula = ?, observacao = ? WHERE id = ?',
    d.aluno_id, d.data_aula, d.horario_inicio, d.horario_fim, d.tipo_aula, d.observacao, g.id,
  );
  res.json({ mensagem: 'Aula atualizada.' });
});

router.put('/:id/status', (req, res) => {
  const g = obter(req);
  executar('UPDATE agendamentos SET status = ? WHERE id = ?', U.opcao(req.body?.status, STATUS, 'Status'), g.id);
  res.json({ mensagem: 'Status da aula atualizado.' });
});

router.delete('/:id', (req, res) => {
  const g = obter(req);
  executar('DELETE FROM agendamentos WHERE id = ?', g.id);
  res.json({ mensagem: 'Aula excluída.' });
});

module.exports = router;
