// Autenticação: senha com scrypt + token JWT (HS256) feitos com o módulo "crypto" do Node
const crypto = require('crypto');
const config = require('./config');
const { consultar, buscarUm, executar } = require('./db');

// ---------- senha ----------
function hashSenha(senha) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(senha, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

function conferirSenha(senha, armazenado) {
  const [alg, salt, hash] = String(armazenado).split('$');
  if (alg !== 'scrypt' || !salt || !hash) return false;
  const esperado = Buffer.from(hash, 'hex');
  const calculado = crypto.scryptSync(senha, Buffer.from(salt, 'hex'), esperado.length);
  return crypto.timingSafeEqual(calculado, esperado);
}

// ---------- JWT ----------
let segredoCache = null;
function segredo() {
  if (segredoCache) return segredoCache;
  if (config.jwtSecret) return (segredoCache = config.jwtSecret);
  const l = buscarUm("SELECT valor FROM configuracoes WHERE chave = '_jwt_secret'");
  if (l && l.valor) return (segredoCache = l.valor);
  const novo = crypto.randomBytes(48).toString('hex');
  executar("INSERT OR REPLACE INTO configuracoes (chave, valor) VALUES ('_jwt_secret', ?)", novo);
  return (segredoCache = novo);
}

const b64 = (v) => Buffer.from(v).toString('base64url');
const assinatura = (dados) => crypto.createHmac('sha256', segredo()).update(dados).digest('base64url');

function gerarToken(usuario) {
  const agora = Math.floor(Date.now() / 1000);
  const cabecalho = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const corpo = b64(JSON.stringify({ sub: usuario.id, iat: agora, exp: agora + config.tokenHoras * 3600 }));
  return `${cabecalho}.${corpo}.${assinatura(`${cabecalho}.${corpo}`)}`;
}

function verificarToken(token) {
  const partes = String(token || '').split('.');
  if (partes.length !== 3) return null;
  const esperada = Buffer.from(assinatura(`${partes[0]}.${partes[1]}`));
  const recebida = Buffer.from(partes[2]);
  if (esperada.length !== recebida.length || !crypto.timingSafeEqual(esperada, recebida)) return null;
  try {
    const dados = JSON.parse(Buffer.from(partes[1], 'base64url').toString('utf8'));
    return dados.exp > Math.floor(Date.now() / 1000) ? dados : null;
  } catch { return null; }
}

/** Middleware: exige login válido */
function exigirLogin(req, res, next) {
  const cab = req.headers.authorization || '';
  const dados = cab.startsWith('Bearer ') ? verificarToken(cab.slice(7)) : null;
  const usuario = dados && buscarUm('SELECT id, usuario, nome, senha_padrao FROM usuarios WHERE id = ?', dados.sub);
  if (!usuario) return res.status(401).json({ erro: 'Sessão expirada. Faça login novamente.' });
  req.usuario = usuario;
  next();
}

/** Cria o administrador na primeira execução */
function garantirAdmin() {
  const total = buscarUm('SELECT COUNT(*) AS n FROM usuarios').n;
  if (total > 0) return false;
  executar(
    'INSERT INTO usuarios (usuario, nome, senha_hash, senha_padrao) VALUES (?, ?, ?, ?)',
    config.adminUsuario, 'Administrador', hashSenha(config.adminSenha), config.adminSenha === 'admin123' ? 1 : 0,
  );
  return true;
}

// ---------- proteção simples contra tentativas repetidas de login ----------
const tentativas = new Map();
const MAX_TENTATIVAS = 6;
const BLOQUEIO_MS = 10 * 60 * 1000;

function bloqueado(chave) {
  const t = tentativas.get(chave);
  if (!t) return 0;
  if (t.ate && t.ate > Date.now()) return Math.ceil((t.ate - Date.now()) / 60000);
  if (t.ate && t.ate <= Date.now()) tentativas.delete(chave);
  return 0;
}
function registrarFalha(chave) {
  const t = tentativas.get(chave) || { n: 0, ate: 0 };
  t.n += 1;
  if (t.n >= MAX_TENTATIVAS) { t.ate = Date.now() + BLOQUEIO_MS; t.n = 0; }
  tentativas.set(chave, t);
}
const limparFalhas = (chave) => tentativas.delete(chave);

module.exports = {
  hashSenha, conferirSenha, gerarToken, verificarToken, exigirLogin, garantirAdmin,
  bloqueado, registrarFalha, limparFalhas, consultar,
};
