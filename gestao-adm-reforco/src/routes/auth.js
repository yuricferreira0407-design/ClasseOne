const express = require('express');
const { buscarUm, executar } = require('../db');
const A = require('../auth');
const U = require('../utils');

const router = express.Router();

const publico = (u) => ({ id: u.id, usuario: u.usuario, nome: u.nome, senha_padrao: !!u.senha_padrao });

router.post('/login', (req, res) => {
  const usuario = String(req.body?.usuario || '').trim().toLowerCase();
  const senha = String(req.body?.senha || '');
  if (!usuario || !senha) throw U.erro(400, 'Informe usuário e senha.');

  const chave = `${req.ip}|${usuario}`;
  const minutos = A.bloqueado(chave);
  if (minutos) throw U.erro(429, `Muitas tentativas. Tente novamente em ${minutos} minuto(s).`);

  const u = buscarUm('SELECT * FROM usuarios WHERE usuario = ?', usuario);
  if (!u || !A.conferirSenha(senha, u.senha_hash)) {
    A.registrarFalha(chave);
    throw U.erro(401, 'Usuário ou senha incorretos.');
  }
  A.limparFalhas(chave);
  res.json({ token: A.gerarToken(u), usuario: publico(u) });
});

router.get('/me', A.exigirLogin, (req, res) => res.json(publico(req.usuario)));

router.put('/perfil', A.exigirLogin, (req, res) => {
  const nome = U.texto(req.body?.nome, { campo: 'Nome', obrigatorio: true, max: 80 });
  const usuario = U.texto(req.body?.usuario, { campo: 'Usuário', obrigatorio: true, max: 40 }).toLowerCase();
  if (!/^[a-z0-9._-]{3,}$/.test(usuario)) throw U.erro(400, 'O usuário deve ter ao menos 3 caracteres (letras, números, ponto, hífen ou _).');
  const outro = buscarUm('SELECT id FROM usuarios WHERE usuario = ? AND id <> ?', usuario, req.usuario.id);
  if (outro) throw U.erro(409, 'Já existe um usuário com esse login.');
  executar('UPDATE usuarios SET nome = ?, usuario = ? WHERE id = ?', nome, usuario, req.usuario.id);
  res.json(publico(buscarUm('SELECT * FROM usuarios WHERE id = ?', req.usuario.id)));
});

router.put('/senha', A.exigirLogin, (req, res) => {
  const atual = String(req.body?.senha_atual || '');
  const nova = String(req.body?.nova_senha || '');
  const u = buscarUm('SELECT * FROM usuarios WHERE id = ?', req.usuario.id);
  if (!A.conferirSenha(atual, u.senha_hash)) throw U.erro(400, 'A senha atual está incorreta.');
  if (nova.length < 6) throw U.erro(400, 'A nova senha deve ter pelo menos 6 caracteres.');
  if (nova === atual) throw U.erro(400, 'A nova senha deve ser diferente da atual.');
  executar('UPDATE usuarios SET senha_hash = ?, senha_padrao = 0 WHERE id = ?', A.hashSenha(nova), u.id);
  res.json({ mensagem: 'Senha alterada com sucesso.' });
});

module.exports = router;
