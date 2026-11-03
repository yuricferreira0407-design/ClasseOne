// Conexão com o banco SQLite (módulo nativo do Node 22+: "node:sqlite")
const fs = require('fs');
const path = require('path');
const config = require('./config');

let DatabaseSync;
try {
  ({ DatabaseSync } = require('node:sqlite'));
} catch {
  console.error('\n❌ Este sistema precisa do Node.js 22.5 ou superior (versão atual: ' + process.version + ').');
  console.error('   Baixe a versão LTS em https://nodejs.org e tente novamente.\n');
  process.exit(1);
}

fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });

const db = new DatabaseSync(config.dbPath);
db.exec('PRAGMA foreign_keys = ON');
db.exec(fs.readFileSync(path.join(config.raiz, 'database', 'schema.sql'), 'utf8'));

// valores padrão das configurações (só entram se ainda não existirem)
const PADROES = {
  escola_nome: 'Gestão ADM Reforço',
  escola_documento: '',
  escola_telefone: '',
  escola_email: '',
  escola_endereco: '',
  escola_cidade: '',
  escola_representante: '',
  valor_padrao: '250',
  dia_vencimento_padrao: '10',
  contrato_clausulas: '',
};
for (const [chave, valor] of Object.entries(PADROES)) {
  db.prepare('INSERT OR IGNORE INTO configuracoes (chave, valor) VALUES (?, ?)').run(chave, valor);
}

// SQLite não aceita undefined/boolean: normaliza os parâmetros
const limpar = (params) => params.map((p) => (p === undefined ? null : typeof p === 'boolean' ? Number(p) : p));

const consultar = (sql, ...params) => db.prepare(sql).all(...limpar(params));
const buscarUm = (sql, ...params) => db.prepare(sql).get(...limpar(params)) || null;
const executar = (sql, ...params) => db.prepare(sql).run(...limpar(params));

/** Executa várias operações como uma só (tudo ou nada) */
function transacao(fn) {
  db.exec('BEGIN');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

function configuracoes() {
  const obj = {};
  for (const l of consultar("SELECT chave, valor FROM configuracoes WHERE chave NOT LIKE '\\_%' ESCAPE '\\'")) obj[l.chave] = l.valor;
  return obj;
}

module.exports = { db, consultar, buscarUm, executar, transacao, configuracoes, PADROES };
