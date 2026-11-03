// Configurações do sistema (lidas do arquivo .env, se existir)
const fs = require('fs');
const path = require('path');

const raiz = path.join(__dirname, '..');
const arquivoEnv = path.join(raiz, '.env');

if (fs.existsSync(arquivoEnv) && typeof process.loadEnvFile === 'function') {
  try { process.loadEnvFile(arquivoEnv); } catch { /* .env inválido: usa os padrões */ }
}

module.exports = {
  raiz,
  porta: Number(process.env.PORT) || 3000,
  host: process.env.HOST || '127.0.0.1',
  dbPath: process.env.DB_PATH
    ? path.resolve(raiz, process.env.DB_PATH)
    : path.join(raiz, 'database', 'gestao.db'),
  jwtSecret: process.env.JWT_SECRET || null,
  adminUsuario: (process.env.ADMIN_USER || 'admin').trim().toLowerCase(),
  adminSenha: process.env.ADMIN_PASSWORD || 'admin123',
  tokenHoras: Number(process.env.TOKEN_HORAS) || 12,
};
