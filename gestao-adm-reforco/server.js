// Ponto de entrada do sistema — rode com: npm start
const config = require('./src/config');
const app = require('./src/app');
const { garantirAdmin } = require('./src/auth');

const criouAdmin = garantirAdmin();

const servidor = app.listen(config.porta, config.host, () => {
  const endereco = `http://${config.host === '0.0.0.0' ? 'localhost' : config.host}:${config.porta}`;
  console.log('\n==============================================');
  console.log('  Gestão ADM Reforço — sistema no ar!');
  console.log(`  Acesse: ${endereco}`);
  if (criouAdmin) {
    console.log(`\n  Primeiro acesso -> usuário: ${config.adminUsuario}  senha: ${config.adminSenha}`);
    if (config.adminSenha === 'admin123') console.log('  (troque a senha em Configurações)');
  }
  console.log('  Para encerrar: Ctrl + C');
  console.log('==============================================\n');
});

servidor.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`\n❌ A porta ${config.porta} já está em uso. Feche o outro programa ou mude PORT no arquivo .env.\n`);
  } else {
    console.error(e);
  }
  process.exit(1);
});
