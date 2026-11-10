/* Utilitários compartilhados por todas as telas: API, login, menu, formatação, modais, avisos */
(function () {
  const TOKEN = 'gestao_token';
  const MENU = [
    ['index', 'Dashboard', '📊'], ['alunos', 'Alunos', '🧑‍🎓'], ['contratos', 'Contratos', '📄'],
    ['financeiro', 'Financeiro', '💰'], ['agenda', 'Agenda', '📅'], ['relatorios', 'Relatórios', '📑'],
    ['configuracoes', 'Configurações', '⚙️'],
  ];

  // ---------- API ----------
  const token = () => localStorage.getItem(TOKEN);
  function sair() { localStorage.removeItem(TOKEN); location.href = 'login.html'; }

  async function api(url, { method = 'GET', body } = {}) {
    let res;
    try {
      res = await fetch('/api' + url, {
        method,
        headers: { 'Content-Type': 'application/json', ...(token() ? { Authorization: 'Bearer ' + token() } : {}) },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new Error('Não foi possível falar com o servidor. Ele está ligado?');
    }
    if (res.status === 401 && !url.startsWith('/auth/login')) { sair(); throw new Error('Sessão expirada.'); }
    let dados = null;
    try { dados = await res.json(); } catch { /* sem corpo */ }
    if (!res.ok) throw new Error((dados && dados.erro) || `Erro inesperado (${res.status}).`);
    return dados;
  }

  // ---------- formatação ----------
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const moeda = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const dataBR = (iso) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '—');
  const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const mesBR = (c) => (c ? `${MESES[Number(c.slice(5, 7)) - 1]} de ${c.slice(0, 4)}` : '');
  const mesCurto = (c) => `${MESES[Number(c.slice(5, 7)) - 1].slice(0, 3)}/${c.slice(2, 4)}`;
  const pad = (n) => String(n).padStart(2, '0');
  const isoDe = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const hoje = () => isoDe(new Date());
  const somarMeses = (c, n) => { const [a, m] = c.split('-').map(Number); const t = a * 12 + m - 1 + n; return `${Math.floor(t / 12)}-${pad((t % 12) + 1)}`; };
  const somarDias = (iso, n) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return isoDe(d); };
  const segunda = (iso) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return isoDe(d); };
  const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const iniciais = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
  const idade = (nasc) => {
    if (!nasc) return '—';
    const n = new Date(nasc + 'T00:00:00'); const h = new Date();
    let a = h.getFullYear() - n.getFullYear();
    if (h.getMonth() < n.getMonth() || (h.getMonth() === n.getMonth() && h.getDate() < n.getDate())) a -= 1;
    return `${a} anos`;
  };
  const DIAS_NOMES = { seg: 'Seg', ter: 'Ter', qua: 'Qua', qui: 'Qui', sex: 'Sex', sab: 'Sáb', dom: 'Dom' };
  const diasTexto = (csv) => (csv ? csv.split(',').map((d) => DIAS_NOMES[d]).join(', ') : '—');
  const PERIODOS = { manha: 'Manhã', tarde: 'Tarde', noite: 'Noite' };
  const FORMAS = { pix: 'Pix', dinheiro: 'Dinheiro', cartao_debito: 'Cartão de débito', cartao_credito: 'Cartão de crédito', transferencia: 'Transferência', boleto: 'Boleto', outro: 'Outro' };

  const BADGES = {
    pago: ['verde', 'Pago'], pendente: ['amarelo', 'A receber'], atrasado: ['vermelho', 'Atrasado'], cancelado: ['cinza', 'Cancelado'],
    ativo: ['verde', 'Ativo'], inativo: ['cinza', 'Inativo'], encerrado: ['cinza', 'Encerrado'],
    agendada: ['azul', 'Agendada'], realizada: ['verde', 'Realizada'], cancelada: ['cinza', 'Cancelada'], faltou: ['amarelo', 'Faltou'],
  };
  const badge = (s) => { const [c, t] = BADGES[s] || ['cinza', s]; return `<span class="badge b-${c}">${esc(t)}</span>`; };

  function telefoneMascara(el) {
    el.addEventListener('input', () => {
      const d = el.value.replace(/\D/g, '').slice(0, 11);
      el.value = d.length > 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
        : d.length > 6 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
          : d.length > 2 ? `(${d.slice(0, 2)}) ${d.slice(2)}` : d;
    });
  }
  function whatsapp(telefone, mensagem) {
    let d = String(telefone || '').replace(/\D/g, '');
    if (d.length <= 11) d = '55' + d;
    return `https://wa.me/${d}?text=${encodeURIComponent(mensagem)}`;
  }
  const debounce = (fn, ms = 200) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  // ---------- avisos e modais ----------
  function toast(msg, tipo = '') {
    let box = document.getElementById('toasts');
    if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.appendChild(box); }
    const el = document.createElement('div');
    el.className = 'toast ' + tipo; el.textContent = msg; box.appendChild(el);
    setTimeout(() => el.remove(), tipo === 'erro' ? 6000 : 3500);
  }
  const abrirModal = (id) => { document.getElementById(id).classList.add('aberto'); };
  const fecharModal = (id) => { document.getElementById(id).classList.remove('aberto'); };
  document.addEventListener('click', (e) => {
    const f = e.target.closest('[data-fechar]');
    if (f) { const m = f.closest('.modal'); if (m) m.classList.remove('aberto'); }
    else if (e.target.classList && e.target.classList.contains('modal')) e.target.classList.remove('aberto');
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') document.querySelectorAll('.modal.aberto').forEach((m) => m.classList.remove('aberto'));
  });

  function confirmar(mensagem, { titulo = 'Confirmar', ok = 'Confirmar', perigo = false } = {}) {
    return new Promise((resolve) => {
      const m = document.createElement('div');
      m.className = 'modal aberto';
      m.style.zIndex = 200;
      m.innerHTML = `<div class="modal-card estreito"><div class="modal-topo"><h2>${esc(titulo)}</h2></div>
        <div class="modal-corpo"><p>${esc(mensagem)}</p></div>
        <div class="modal-rodape"><button class="btn btn-claro" data-r="0">Cancelar</button>
        <button class="btn ${perigo ? 'btn-perigo' : 'btn-primario'}" data-r="1">${esc(ok)}</button></div></div>`;
      const fim = (v) => { m.remove(); resolve(v); };
      m.addEventListener('click', (e) => {
        const b = e.target.closest('[data-r]');
        if (b) fim(b.dataset.r === '1'); else if (e.target === m) fim(false);
      });
      document.body.appendChild(m);
      m.querySelector('[data-r="1"]').focus();
    });
  }

  /** Roda uma ação mostrando erro em toast e desabilitando o botão enquanto executa */
  async function executar(botao, fn) {
    if (botao) botao.disabled = true;
    try { return await fn(); } catch (e) { toast(e.message, 'erro'); return undefined; } finally { if (botao) botao.disabled = false; }
  }

  // ---------- tema (modo escuro/claro) ----------
  const THEME_KEY = 'gestao_theme';
  function atualizarIconeTema(tema) {
    const btn = document.getElementById('btnTema');
    if (btn) btn.textContent = tema === 'dark' ? '☀️' : '🌙';
  }
  function aplicarTema(tema) {
    document.documentElement.setAttribute('data-theme', tema);
    localStorage.setItem(THEME_KEY, tema);
    atualizarIconeTema(tema);
  }
  function initTema() {
    const salvo = localStorage.getItem(THEME_KEY);
    if (salvo) return aplicarTema(salvo);
    const pref = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    aplicarTema(pref);
  }
  function toggleTema() {
    const atual = document.documentElement.getAttribute('data-theme') || 'light';
    aplicarTema(atual === 'dark' ? 'light' : 'dark');
  }

  // ---------- estrutura da página (menu lateral + cabeçalho) ----------
  function montarEstrutura(usuario) {
    const pagina = document.body.dataset.page;
    const conteudo = document.getElementById('conteudo');
    const layout = document.createElement('div');
    layout.className = 'layout';
    layout.innerHTML = `
      <aside class="sidebar" id="sidebar">
        <div class="brand"><div class="brand-logo">$</div><div><strong>Gestão ADM</strong><small>Reforço</small></div></div>
        <nav class="menu">${MENU.map(([k, t, i]) => `<a href="${k === 'index' ? 'index.html' : k + '.html'}" class="${k === pagina ? 'ativo' : ''}"><span>${i}</span>${t}</a>`).join('')}</nav>
        <div class="sidebar-foot"><div class="versao"><b id="nomeEscola">Gestão ADM Reforço</b>v2.0.0</div><button class="btn-sair" id="btnSair">🚪 Sair</button></div>
      </aside>
      <div class="overlay" id="overlay"></div>
      <div class="main-area">
        <header class="topbar">
          <button class="hamb" id="hamb" aria-label="Abrir menu">☰</button>
          <div><h1>${esc(document.body.dataset.title)}</h1><p>${esc(document.body.dataset.subtitle || '')}</p></div>
          <div class="user-chip"><span class="avatar">${esc(iniciais(usuario.nome))}</span><div><strong>${esc(usuario.nome)}</strong><small>@${esc(usuario.usuario)}</small></div></div>
            <button class="btn-tema" id="btnTema" aria-label="Alternar tema" title="Alternar modo escuro/claro">🌙</button>
          </header>
          <div class="content" id="slot"></div>
      </div>`;
    document.body.prepend(layout);
    layout.querySelector('#slot').appendChild(conteudo);
    if (usuario.senha_padrao && pagina !== 'configuracoes') {
      conteudo.insertAdjacentHTML('afterbegin', '<div class="alerta">⚠️ <span>Você ainda está usando a senha padrão. <a href="configuracoes.html">Altere agora em Configurações</a>.</span></div>');
    }
    document.getElementById('btnSair').addEventListener('click', sair);
    document.getElementById('btnTema').addEventListener('click', toggleTema);
    const alternar = () => document.body.classList.toggle('menu-aberto');
    document.getElementById('hamb').addEventListener('click', alternar);
    document.getElementById('overlay').addEventListener('click', alternar);
  }

  /** Toda tela interna chama G.iniciar(async (usuario) => { ... }) */
  async function iniciar(fn) {
    initTema();
    if (!token()) { location.href = 'login.html'; return; }
    let usuario;
    try { usuario = await api('/auth/me'); } catch { return; }
    montarEstrutura(usuario);
    atualizarIconeTema(document.documentElement.getAttribute('data-theme') || 'light');
    api('/configuracoes').then((c) => { G.config = c; const n = document.getElementById('nomeEscola'); if (n) n.textContent = c.escola_nome; }).catch(() => {});
    try { await fn(usuario); } catch (e) { toast(e.message, 'erro'); console.error(e); }
  }

  const G = {
    api, token, sair, iniciar, esc, moeda, dataBR, mesBR, mesCurto, hoje, isoDe, somarMeses, somarDias, segunda, norm, iniciais, idade,
    diasTexto, PERIODOS, FORMAS, DIAS_NOMES, badge, telefoneMascara, whatsapp, debounce, toast, abrirModal, fecharModal, confirmar,
    executar, config: {},
    TOKEN_KEY: TOKEN,
    aplicarTema, initTema, toggleTema,
  };
  window.G = G;
})();
