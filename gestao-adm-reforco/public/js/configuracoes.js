G.iniciar(async (usuario) => {
  const { api, toast } = G;
  const $ = (id) => document.getElementById(id);
  const CAMPOS = ['escola_nome', 'escola_documento', 'escola_representante', 'escola_telefone', 'escola_email', 'escola_endereco', 'escola_cidade', 'valor_padrao', 'dia_vencimento_padrao', 'contrato_clausulas'];

  const cfg = await api('/configuracoes');
  for (const c of CAMPOS) $(c).value = cfg[c] ?? '';
  $('nome').value = usuario.nome; $('usuario').value = usuario.usuario;

  const enviar = (formId, erroId, fn) => $(formId).addEventListener('submit', async (e) => {
    e.preventDefault(); $(erroId).hidden = true;
    const b = e.target.querySelector('button[type=submit]'); b.disabled = true;
    try { await fn(); } catch (err) { $(erroId).textContent = err.message; $(erroId).hidden = false; } finally { b.disabled = false; }
  });

  enviar('formEscola', 'erroEscola', async () => {
    const corpo = {}; for (const c of CAMPOS) corpo[c] = $(c).value;
    const r = await api('/configuracoes', { method: 'PUT', body: corpo });
    G.config = r.configuracoes;
    const n = document.getElementById('nomeEscola'); if (n) n.textContent = r.configuracoes.escola_nome;
    toast(r.mensagem);
  });
  enviar('formPerfil', 'erroPerfil', async () => {
    await api('/auth/perfil', { method: 'PUT', body: { nome: $('nome').value, usuario: $('usuario').value } });
    toast('Conta atualizada.'); setTimeout(() => location.reload(), 600);
  });
  enviar('formSenha', 'erroSenha', async () => {
    if ($('nova_senha').value !== $('confirma').value) throw new Error('As senhas novas não conferem.');
    await api('/auth/senha', { method: 'PUT', body: { senha_atual: $('senha_atual').value, nova_senha: $('nova_senha').value } });
    toast('Senha alterada com sucesso.'); $('formSenha').reset(); setTimeout(() => location.reload(), 800);
  });

  $('btnBackup').addEventListener('click', (e) => G.executar(e.currentTarget, async () => {
    const res = await fetch('/api/configuracoes/backup', { headers: { Authorization: 'Bearer ' + G.token() } });
    if (!res.ok) throw new Error('Não foi possível gerar o backup.');
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `backup-gestao-${G.hoje()}.db`;
    document.body.appendChild(a); a.click(); a.remove();
    toast('Backup baixado.');
  }));
});
