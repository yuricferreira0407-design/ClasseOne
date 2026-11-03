-- ==========================================================
-- GESTÃO ADM REFORÇO — ESQUEMA DO BANCO (SQLite)
-- Executado automaticamente ao iniciar o sistema (idempotente).
-- Datas: texto ISO "AAAA-MM-DD". Competência: "AAAA-MM".
-- ==========================================================

CREATE TABLE IF NOT EXISTS usuarios (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario       TEXT NOT NULL UNIQUE,
  nome          TEXT NOT NULL,
  senha_hash    TEXT NOT NULL,
  senha_padrao  INTEGER NOT NULL DEFAULT 0,
  criado_em     TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS configuracoes (
  chave TEXT PRIMARY KEY,
  valor TEXT
);

CREATE TABLE IF NOT EXISTS alunos (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  nome_completo         TEXT NOT NULL,
  data_nascimento       TEXT,
  telefone              TEXT,
  serie                 TEXT,
  disciplinas           TEXT,
  responsavel_nome      TEXT NOT NULL,
  responsavel_telefone  TEXT NOT NULL,
  responsavel_email     TEXT,
  responsavel_cpf       TEXT,
  valor_mensalidade     REAL NOT NULL CHECK (valor_mensalidade >= 0),
  dia_vencimento        INTEGER NOT NULL CHECK (dia_vencimento BETWEEN 1 AND 31),
  dias_semana           TEXT NOT NULL DEFAULT '',          -- ex.: "seg,qua,qui"
  periodo               TEXT CHECK (periodo IS NULL OR periodo IN ('manha','tarde','noite')),
  horario_inicio        TEXT,
  horario_fim           TEXT,
  status                TEXT NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo','inativo')),
  observacoes           TEXT,
  criado_em             TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_alunos_status ON alunos(status);

CREATE TABLE IF NOT EXISTS contratos (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  numero         TEXT NOT NULL UNIQUE,                      -- ex.: 2026-0001
  aluno_id       INTEGER NOT NULL REFERENCES alunos(id) ON DELETE CASCADE,
  data_inicio    TEXT NOT NULL,
  data_fim       TEXT,
  valor_mensal   REAL NOT NULL CHECK (valor_mensal >= 0),
  dia_vencimento INTEGER NOT NULL CHECK (dia_vencimento BETWEEN 1 AND 31),
  status         TEXT NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo','encerrado','cancelado')),
  observacoes    TEXT,
  criado_em      TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_contratos_aluno ON contratos(aluno_id);

-- Mensalidades e pagamentos ficam na MESMA tabela (status "pago" = pagamento).
-- "Atrasado" não é gravado: é calculado (pendente + vencimento anterior a hoje).
CREATE TABLE IF NOT EXISTS mensalidades (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  aluno_id         INTEGER NOT NULL REFERENCES alunos(id) ON DELETE CASCADE,
  contrato_id      INTEGER REFERENCES contratos(id) ON DELETE SET NULL,
  competencia      TEXT NOT NULL,
  descricao        TEXT NOT NULL DEFAULT 'Mensalidade',
  valor            REAL NOT NULL CHECK (valor >= 0),
  vencimento       TEXT NOT NULL,
  status           TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','pago','cancelado')),
  data_pagamento   TEXT,
  valor_pago       REAL,
  forma_pagamento  TEXT,
  observacao       TEXT,
  criado_em        TEXT NOT NULL DEFAULT (datetime('now','localtime')),
  UNIQUE (aluno_id, competencia, descricao)
);
CREATE INDEX IF NOT EXISTS idx_mens_competencia ON mensalidades(competencia);
CREATE INDEX IF NOT EXISTS idx_mens_status_venc ON mensalidades(status, vencimento);

CREATE TABLE IF NOT EXISTS agendamentos (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  aluno_id       INTEGER NOT NULL REFERENCES alunos(id) ON DELETE CASCADE,
  data_aula      TEXT NOT NULL,
  horario_inicio TEXT NOT NULL,
  horario_fim    TEXT NOT NULL,
  tipo_aula      TEXT,
  status         TEXT NOT NULL DEFAULT 'agendada' CHECK (status IN ('agendada','realizada','cancelada','faltou')),
  observacao     TEXT,
  criado_em      TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS idx_agenda_data ON agendamentos(data_aula);
