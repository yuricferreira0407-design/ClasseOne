const express = require('express');
const path = require('path');
const config = require('./config');
const { exigirLogin } = require('./auth');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'same-origin' });
  next();
});

// ---- API ----
app.get('/api/saude', (req, res) => res.json({ sistema: 'Gestão ADM Reforço', status: 'online' }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api', exigirLogin); // tudo abaixo exige login
app.use('/api/alunos', require('./routes/alunos'));
app.use('/api/mensalidades', require('./routes/mensalidades'));
app.use('/api/contratos', require('./routes/contratos'));
app.use('/api/agenda', require('./routes/agenda'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/relatorios', require('./routes/relatorios'));
app.use('/api/configuracoes', require('./routes/configuracoes'));
app.use('/api', (req, res) => res.status(404).json({ erro: 'Rota não encontrada.' }));

// ---- Telas (HTML/CSS/JS) ----
app.use(express.static(path.join(config.raiz, 'public')));

// ---- Erros ----
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  if (err.type === 'entity.parse.failed') return res.status(400).json({ erro: 'Dados enviados em formato inválido.' });
  if (err.status && err.status < 500) return res.status(err.status).json({ erro: err.message });
  if (/UNIQUE constraint failed/.test(err.message || '')) return res.status(409).json({ erro: 'Já existe um registro igual a este.' });
  console.error('Erro interno:', err);
  res.status(500).json({ erro: 'Erro interno do servidor.' });
});

module.exports = app;
