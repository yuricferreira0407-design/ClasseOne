const express = require('express');
const { consultar } = require('../db');
const U = require('../utils');

const router = express.Router();

const FORMAS_ROTULO = {
  pix: 'Pix', dinheiro: 'Dinheiro', cartao_debito: 'Cartão de débito', cartao_credito: 'Cartão de crédito',
  transferencia: 'Transferência', boleto: 'Boleto', outro: 'Outro',
};
const DIAS_ROTULO = { seg: 'Seg', ter: 'Ter', qua: 'Qua', qui: 'Qui', sex: 'Sex', sab: 'Sáb', dom: 'Dom' };
const PERIODOS = { manha: 'Manhã', tarde: 'Tarde', noite: 'Noite' };
const STATUS_ROTULO = { pendente: 'A receber', pago: 'Pago', atrasado: 'Atrasado', cancelado: 'Cancelado' };

const soma = (linhas, chave) => U.arred(linhas.reduce((s, l) => s + (Number(l[chave]) || 0), 0));

const GERADORES = {
  // Resumo por competência
  financeiro({ inicio, fim, hoje }) {
    const linhas = consultar(
      `SELECT competencia,
         COALESCE(SUM(CASE WHEN status <> 'cancelado' THEN valor END), 0)                    AS previsto,
         COALESCE(SUM(CASE WHEN status = 'pago' THEN valor_pago END), 0)                      AS recebido,
         COALESCE(SUM(CASE WHEN status = 'pendente' AND vencimento >= ? THEN valor END), 0)   AS a_receber,
         COALESCE(SUM(CASE WHEN status = 'pendente' AND vencimento <  ? THEN valor END), 0)   AS em_atraso
       FROM mensalidades WHERE vencimento BETWEEN ? AND ? GROUP BY competencia ORDER BY competencia`,
      hoje, hoje, inicio, fim,
    ).map((l) => ({ ...l, taxa: l.previsto ? U.arred((l.recebido / l.previsto) * 100) : 0 }));
    const totais = { previsto: soma(linhas, 'previsto'), recebido: soma(linhas, 'recebido'), a_receber: soma(linhas, 'a_receber'), em_atraso: soma(linhas, 'em_atraso') };
    totais.taxa = totais.previsto ? U.arred((totais.recebido / totais.previsto) * 100) : 0;
    return {
      titulo: 'Relatório financeiro',
      colunas: [
        { chave: 'competencia', titulo: 'Competência', tipo: 'competencia' },
        { chave: 'previsto', titulo: 'Previsto', tipo: 'moeda' },
        { chave: 'recebido', titulo: 'Recebido', tipo: 'moeda' },
        { chave: 'a_receber', titulo: 'A receber', tipo: 'moeda' },
        { chave: 'em_atraso', titulo: 'Em atraso', tipo: 'moeda' },
        { chave: 'taxa', titulo: 'Taxa de recebimento', tipo: 'percentual' },
      ],
      linhas, totais,
      resumo: [
        { rotulo: 'Previsto', valor: totais.previsto, tipo: 'moeda' },
        { rotulo: 'Recebido', valor: totais.recebido, tipo: 'moeda', cor: 'verde' },
        { rotulo: 'A receber', valor: totais.a_receber, tipo: 'moeda', cor: 'amarelo' },
        { rotulo: 'Em atraso', valor: totais.em_atraso, tipo: 'moeda', cor: 'vermelho' },
      ],
    };
  },

  // Todas as mensalidades do período (opcionalmente por status)
  mensalidades({ inicio, fim, hoje, status }) {
    let linhas = consultar(
      `SELECT m.*, a.nome_completo AS aluno_nome,
              CASE WHEN m.status = 'pendente' AND m.vencimento < ? THEN 'atrasado' ELSE m.status END AS status_exibicao
       FROM mensalidades m JOIN alunos a ON a.id = m.aluno_id
       WHERE m.vencimento BETWEEN ? AND ? ORDER BY m.vencimento, a.nome_completo COLLATE NOCASE`,
      hoje, inicio, fim,
    );
    if (status) linhas = linhas.filter((l) => l.status_exibicao === status);
    linhas = linhas.map((l) => ({ ...l, status_rotulo: STATUS_ROTULO[l.status_exibicao], forma_rotulo: FORMAS_ROTULO[l.forma_pagamento] || '' }));
    const total = soma(linhas.filter((l) => l.status !== 'cancelado'), 'valor');
    return {
      titulo: 'Relatório de mensalidades',
      colunas: [
        { chave: 'aluno_nome', titulo: 'Aluno', tipo: 'texto' },
        { chave: 'competencia', titulo: 'Competência', tipo: 'competencia' },
        { chave: 'descricao', titulo: 'Descrição', tipo: 'texto' },
        { chave: 'vencimento', titulo: 'Vencimento', tipo: 'data' },
        { chave: 'valor', titulo: 'Valor', tipo: 'moeda' },
        { chave: 'status_rotulo', titulo: 'Situação', tipo: 'texto' },
        { chave: 'data_pagamento', titulo: 'Pago em', tipo: 'data' },
      ],
      linhas, totais: { valor: total },
      resumo: [
        { rotulo: 'Cobranças listadas', valor: linhas.length, tipo: 'numero' },
        { rotulo: 'Valor total (sem canceladas)', valor: total, tipo: 'moeda' },
      ],
    };
  },

  // Pagamentos recebidos no período (por data de pagamento)
  pagamentos({ inicio, fim }) {
    const linhas = consultar(
      `SELECT m.*, a.nome_completo AS aluno_nome FROM mensalidades m JOIN alunos a ON a.id = m.aluno_id
       WHERE m.status = 'pago' AND m.data_pagamento BETWEEN ? AND ? ORDER BY m.data_pagamento, a.nome_completo COLLATE NOCASE`,
      inicio, fim,
    ).map((l) => ({ ...l, forma_rotulo: FORMAS_ROTULO[l.forma_pagamento] || '' }));
    const total = soma(linhas, 'valor_pago');
    const porForma = {};
    for (const l of linhas) porForma[l.forma_rotulo || 'Outro'] = U.arred((porForma[l.forma_rotulo || 'Outro'] || 0) + l.valor_pago);
    return {
      titulo: 'Relatório de pagamentos recebidos',
      colunas: [
        { chave: 'data_pagamento', titulo: 'Data do pagamento', tipo: 'data' },
        { chave: 'aluno_nome', titulo: 'Aluno', tipo: 'texto' },
        { chave: 'competencia', titulo: 'Competência', tipo: 'competencia' },
        { chave: 'descricao', titulo: 'Descrição', tipo: 'texto' },
        { chave: 'forma_rotulo', titulo: 'Forma', tipo: 'texto' },
        { chave: 'valor_pago', titulo: 'Valor recebido', tipo: 'moeda' },
      ],
      linhas, totais: { valor_pago: total },
      resumo: [
        { rotulo: 'Pagamentos', valor: linhas.length, tipo: 'numero' },
        { rotulo: 'Total recebido', valor: total, tipo: 'moeda', cor: 'verde' },
        ...Object.entries(porForma).map(([rotulo, valor]) => ({ rotulo, valor, tipo: 'moeda' })),
      ],
    };
  },

  // Cadastro de alunos
  alunos({ status }) {
    const linhas = consultar(
      'SELECT * FROM alunos WHERE (? IS NULL OR status = ?) ORDER BY nome_completo COLLATE NOCASE', status, status,
    ).map((a) => ({
      ...a,
      dias_rotulo: a.dias_semana.split(',').filter(Boolean).map((d) => DIAS_ROTULO[d]).join(', '),
      horario_rotulo: a.horario_inicio && a.horario_fim ? `${a.horario_inicio} às ${a.horario_fim}` : '',
      periodo_rotulo: PERIODOS[a.periodo] || '',
      status_rotulo: a.status === 'ativo' ? 'Ativo' : 'Inativo',
    }));
    const ativos = linhas.filter((l) => l.status === 'ativo');
    return {
      titulo: 'Relatório de alunos',
      colunas: [
        { chave: 'nome_completo', titulo: 'Aluno', tipo: 'texto' },
        { chave: 'serie', titulo: 'Série/ano', tipo: 'texto' },
        { chave: 'responsavel_nome', titulo: 'Responsável', tipo: 'texto' },
        { chave: 'responsavel_telefone', titulo: 'Telefone', tipo: 'texto' },
        { chave: 'valor_mensalidade', titulo: 'Mensalidade', tipo: 'moeda' },
        { chave: 'dia_vencimento', titulo: 'Venc. (dia)', tipo: 'numero' },
        { chave: 'dias_rotulo', titulo: 'Dias', tipo: 'texto' },
        { chave: 'horario_rotulo', titulo: 'Horário', tipo: 'texto' },
        { chave: 'status_rotulo', titulo: 'Situação', tipo: 'texto' },
      ],
      linhas, totais: { valor_mensalidade: soma(ativos, 'valor_mensalidade') },
      resumo: [
        { rotulo: 'Alunos listados', valor: linhas.length, tipo: 'numero' },
        { rotulo: 'Ativos', valor: ativos.length, tipo: 'numero', cor: 'verde' },
        { rotulo: 'Mensalidades (ativos)', valor: soma(ativos, 'valor_mensalidade'), tipo: 'moeda' },
      ],
    };
  },

  // Inadimplência: alunos com mensalidades vencidas e não pagas (posição de hoje)
  inadimplencia({ hoje }) {
    const linhas = consultar(
      `SELECT a.id, a.nome_completo AS aluno_nome, a.responsavel_nome, a.responsavel_telefone,
              COUNT(*) AS qtd, SUM(m.valor) AS valor, MIN(m.vencimento) AS desde
       FROM mensalidades m JOIN alunos a ON a.id = m.aluno_id
       WHERE m.status = 'pendente' AND m.vencimento < ? GROUP BY a.id ORDER BY desde`, hoje,
    ).map((l) => ({ ...l, valor: U.arred(l.valor), dias_atraso: U.diasEntre(l.desde, hoje) }));
    const total = soma(linhas, 'valor');
    return {
      titulo: 'Relatório de inadimplência',
      colunas: [
        { chave: 'aluno_nome', titulo: 'Aluno', tipo: 'texto' },
        { chave: 'responsavel_nome', titulo: 'Responsável', tipo: 'texto' },
        { chave: 'responsavel_telefone', titulo: 'Telefone', tipo: 'texto' },
        { chave: 'qtd', titulo: 'Mensalidades em atraso', tipo: 'numero' },
        { chave: 'valor', titulo: 'Valor em atraso', tipo: 'moeda' },
        { chave: 'desde', titulo: 'Mais antiga desde', tipo: 'data' },
        { chave: 'dias_atraso', titulo: 'Dias de atraso', tipo: 'numero' },
      ],
      linhas, totais: { qtd: linhas.reduce((s, l) => s + l.qtd, 0), valor: total },
      resumo: [
        { rotulo: 'Alunos inadimplentes', valor: linhas.length, tipo: 'numero', cor: 'vermelho' },
        { rotulo: 'Total em atraso', valor: total, tipo: 'moeda', cor: 'vermelho' },
      ],
    };
  },
};

router.get('/:tipo', (req, res) => {
  const gerar = GERADORES[req.params.tipo];
  if (!gerar) throw U.erro(404, 'Tipo de relatório inexistente.');
  const hoje = U.hojeISO();
  const mes = hoje.slice(0, 7);
  const inicio = U.dataISO(req.query.inicio, { campo: 'Data inicial' }) || U.primeiroDiaMes(U.somarMeses(mes, -5));
  const fim = U.dataISO(req.query.fim, { campo: 'Data final' }) || U.ultimoDiaMes(mes);
  if (fim < inicio) throw U.erro(400, 'A data final deve ser depois da inicial.');
  const status = req.query.status || null;
  res.json({ tipo: req.params.tipo, periodo: { inicio, fim }, emitido_em: hoje, ...gerar({ inicio, fim, hoje, status }) });
});

module.exports = router;
