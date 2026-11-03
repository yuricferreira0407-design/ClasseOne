const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { db, executar, transacao, configuracoes, PADROES } = require('../db');
const U = require('../utils');

const router = express.Router();

router.get('/', (req, res) => res.json(configuracoes()));

router.put('/', (req, res) => {
  const b = req.body || {};
  const dados = {
    escola_nome: U.texto(b.escola_nome, { campo: 'Nome da escola', obrigatorio: true, max: 120 }),
    escola_documento: U.texto(b.escola_documento, { campo: 'CNPJ/CPF', max: 30 }) || '',
    escola_telefone: U.texto(b.escola_telefone, { campo: 'Telefone', max: 30 }) || '',
    escola_email: U.texto(b.escola_email, { campo: 'E-mail', max: 120 }) || '',
    escola_endereco: U.texto(b.escola_endereco, { campo: 'Endereço', max: 200 }) || '',
    escola_cidade: U.texto(b.escola_cidade, { campo: 'Cidade', max: 80 }) || '',
    escola_representante: U.texto(b.escola_representante, { campo: 'Representante', max: 120 }) || '',
    valor_padrao: String(U.dinheiro(b.valor_padrao, { campo: 'Valor padrão', obrigatorio: false }) ?? PADROES.valor_padrao),
    dia_vencimento_padrao: String(U.inteiro(b.dia_vencimento_padrao, { campo: 'Dia de vencimento padrão', obrigatorio: false, min: 1, max: 31 }) ?? PADROES.dia_vencimento_padrao),
    contrato_clausulas: U.texto(b.contrato_clausulas, { campo: 'Cláusulas adicionais', max: 4000 }) || '',
  };
  transacao(() => {
    for (const [k, v] of Object.entries(dados)) executar('INSERT OR REPLACE INTO configuracoes (chave, valor) VALUES (?, ?)', k, v);
  });
  res.json({ mensagem: 'Configurações salvas.', configuracoes: configuracoes() });
});

// Baixa uma cópia (backup) do banco de dados
router.get('/backup', (req, res, next) => {
  const arquivo = path.join(os.tmpdir(), `gestao-backup-${Date.now()}.db`);
  try {
    db.exec(`VACUUM INTO '${arquivo.replace(/'/g, "''")}'`);
  } catch (e) {
    return next(e);
  }
  res.download(arquivo, `backup-gestao-${U.hojeISO()}.db`, () => fs.unlink(arquivo, () => {}));
});

module.exports = router;
