const express = require('express');
const { consultar, buscarUm } = require('../db');
const U = require('../utils');

const router = express.Router();

router.get('/', (req, res) => {
  const hoje = U.hojeISO();
  const mes = hoje.slice(0, 7);
  const segunda = U.segundaDaSemana(hoje);

  const alunosAtivos = buscarUm("SELECT COUNT(*) AS n FROM alunos WHERE status = 'ativo'").n;
  const novosNoMes = buscarUm("SELECT COUNT(*) AS n FROM alunos WHERE substr(criado_em, 1, 7) = ?", mes).n;

  const doMes = buscarUm(
    `SELECT
       COALESCE(SUM(CASE WHEN status <> 'cancelado' THEN valor END), 0)                    AS previsto,
       COALESCE(SUM(CASE WHEN status = 'pago' THEN valor_pago END), 0)                      AS recebido,
       COALESCE(SUM(CASE WHEN status = 'pendente' AND vencimento >= ? THEN valor END), 0)   AS a_receber,
       COALESCE(SUM(CASE WHEN status = 'pendente' AND vencimento >= ? THEN 1 END), 0)       AS qtd_a_receber
     FROM mensalidades WHERE competencia = ?`, hoje, hoje, mes);

  const atraso = buscarUm(
    `SELECT COALESCE(SUM(valor), 0) AS valor, COUNT(*) AS qtd
     FROM mensalidades WHERE status = 'pendente' AND vencimento < ?`, hoje);

  const proximos = consultar(
    `SELECT m.id, m.valor, m.vencimento, m.competencia, a.nome_completo AS aluno_nome
     FROM mensalidades m JOIN alunos a ON a.id = m.aluno_id
     WHERE m.status = 'pendente' AND m.vencimento >= ? ORDER BY m.vencimento, a.nome_completo LIMIT 6`, hoje);

  const inadimplentes = consultar(
    `SELECT a.id, a.nome_completo AS aluno_nome, a.responsavel_telefone, COUNT(*) AS qtd,
            SUM(m.valor) AS valor, MIN(m.vencimento) AS desde
     FROM mensalidades m JOIN alunos a ON a.id = m.aluno_id
     WHERE m.status = 'pendente' AND m.vencimento < ?
     GROUP BY a.id ORDER BY desde LIMIT 5`, hoje)
    .map((l) => ({ ...l, dias_atraso: U.diasEntre(l.desde, hoje) }));

  const aulasHoje = consultar(
    `SELECT g.id, g.horario_inicio, g.horario_fim, g.tipo_aula, g.status, a.nome_completo AS aluno_nome
     FROM agendamentos g JOIN alunos a ON a.id = g.aluno_id
     WHERE g.data_aula = ? AND g.status <> 'cancelada' ORDER BY g.horario_inicio`, hoje);

  const aulasSemana = buscarUm(
    "SELECT COUNT(*) AS n FROM agendamentos WHERE data_aula BETWEEN ? AND ? AND status <> 'cancelada'",
    segunda, U.somarDias(segunda, 6)).n;

  const meses = Array.from({ length: 6 }, (_, i) => U.somarMeses(mes, i - 5));
  const grupos = consultar(
    `SELECT competencia,
            COALESCE(SUM(CASE WHEN status <> 'cancelado' THEN valor END), 0) AS previsto,
            COALESCE(SUM(CASE WHEN status = 'pago' THEN valor_pago END), 0)   AS recebido
     FROM mensalidades WHERE competencia >= ? AND competencia <= ? GROUP BY competencia`, meses[0], meses[5]);
  const grafico = meses.map((m) => {
    const g = grupos.find((x) => x.competencia === m);
    return { mes: m, previsto: g ? g.previsto : 0, recebido: g ? g.recebido : 0 };
  });

  const aniversariantes = consultar(
    `SELECT id, nome_completo, data_nascimento FROM alunos
     WHERE status = 'ativo' AND data_nascimento IS NOT NULL AND substr(data_nascimento, 6, 2) = ?
     ORDER BY substr(data_nascimento, 9, 2)`, mes.slice(5));

  res.json({
    hoje, mes,
    alunos_ativos: alunosAtivos, alunos_novos_mes: novosNoMes,
    previsto_mes: doMes.previsto, recebido_mes: doMes.recebido,
    a_receber_mes: doMes.a_receber, qtd_a_receber_mes: doMes.qtd_a_receber,
    atraso_valor: atraso.valor, atraso_qtd: atraso.qtd,
    proximos_vencimentos: proximos, inadimplentes, aulas_hoje: aulasHoje, aulas_semana: aulasSemana,
    grafico, aniversariantes,
  });
});

module.exports = router;
