(function () {
  const TOKEN = 'gestao_token';
  const form = document.getElementById('formLogin');
  const erro = document.getElementById('erro');
  const botao = document.getElementById('entrar');

  // já está logado? vai direto para o painel
  if (localStorage.getItem(TOKEN)) {
    fetch('/api/auth/me', { headers: { Authorization: 'Bearer ' + localStorage.getItem(TOKEN) } })
      .then((r) => { if (r.ok) location.href = 'index.html'; else localStorage.removeItem(TOKEN); })
      .catch(() => {});
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    erro.hidden = true;
    botao.disabled = true; botao.textContent = 'Entrando...';
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ usuario: form.usuario.value, senha: form.senha.value }),
      });
      const dados = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(dados.erro || 'Não foi possível entrar.');
      localStorage.setItem(TOKEN, dados.token);
      location.href = 'index.html';
    } catch (err) {
      erro.textContent = err.message === 'Failed to fetch' ? 'Não foi possível falar com o servidor. Ele está ligado?' : err.message;
      erro.hidden = false;
      botao.disabled = false; botao.textContent = 'Entrar';
    }
  });
})();
