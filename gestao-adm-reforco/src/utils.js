// Funções utilitárias: datas, validações e erros HTTP

const pad = (n) => String(n).padStart(2, '0');

/** Data local (não UTC) no formato AAAA-MM-DD */
const hojeISO = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const arred = (v) => Math.round((Number(v) + Number.EPSILON) * 100) / 100;

function erro(status, mensagem) {
  const e = new Error(mensagem);
  e.status = status;
  return e;
}

// ---------- datas ----------
const ultimoDiaDoMes = (ano, mes) => new Date(ano, mes, 0).getDate(); // mes: 1-12

function primeiroDiaMes(competencia) { return `${competencia}-01`; }
function ultimoDiaMes(competencia) {
  const [a, m] = competencia.split('-').map(Number);
  return `${a}-${pad(m)}-${pad(ultimoDiaDoMes(a, m))}`;
}
/** Vencimento de uma competência no dia informado (ajusta p/ meses curtos) */
function vencimentoDoMes(competencia, dia) {
  const [a, m] = competencia.split('-').map(Number);
  return `${a}-${pad(m)}-${pad(Math.min(Number(dia), ultimoDiaDoMes(a, m)))}`;
}
function somarMeses(competencia, n) {
  const [a, m] = competencia.split('-').map(Number);
  const t = a * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${pad((t % 12) + 1)}`;
}
function paraData(iso) { return new Date(`${iso}T00:00:00`); }
function somarDias(iso, n) { const d = paraData(iso); d.setDate(d.getDate() + n); return hojeISO(d); }
function segundaDaSemana(iso) {
  const d = paraData(iso);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return hojeISO(d);
}
function diasEntre(inicioISO, fimISO) {
  return Math.round((paraData(fimISO) - paraData(inicioISO)) / 86400000);
}

// ---------- validações ----------
function dataValida(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = paraData(s);
  return !Number.isNaN(d.getTime()) && hojeISO(d) === s;
}
const competenciaValida = (s) => /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
const horaValida = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

const vazio = (v) => v === undefined || v === null || String(v).trim() === '';

function texto(v, { campo = 'Campo', obrigatorio = false, max = 200 } = {}) {
  if (vazio(v)) {
    if (obrigatorio) throw erro(400, `${campo} é obrigatório.`);
    return null;
  }
  const s = String(v).trim();
  if (s.length > max) throw erro(400, `${campo} deve ter no máximo ${max} caracteres.`);
  return s;
}

function dinheiro(v, { campo = 'Valor', obrigatorio = true, min = 0 } = {}) {
  if (vazio(v)) {
    if (obrigatorio) throw erro(400, `${campo} é obrigatório.`);
    return null;
  }
  const n = typeof v === 'number'
    ? v
    : Number(String(v).trim().replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
  if (!Number.isFinite(n) || n < min) throw erro(400, `${campo} inválido.`);
  return arred(n);
}

function inteiro(v, { campo = 'Número', obrigatorio = true, min = 0, max = 1e9 } = {}) {
  if (vazio(v)) {
    if (obrigatorio) throw erro(400, `${campo} é obrigatório.`);
    return null;
  }
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw erro(400, `${campo} deve ser um número inteiro entre ${min} e ${max}.`);
  return n;
}

function dataISO(v, { campo = 'Data', obrigatorio = false } = {}) {
  if (vazio(v)) {
    if (obrigatorio) throw erro(400, `${campo} é obrigatória.`);
    return null;
  }
  const s = String(v).trim();
  if (!dataValida(s)) throw erro(400, `${campo} inválida.`);
  return s;
}

function competencia(v, { campo = 'Competência', obrigatorio = true } = {}) {
  if (vazio(v)) {
    if (obrigatorio) throw erro(400, `${campo} é obrigatória.`);
    return null;
  }
  const s = String(v).trim();
  if (!competenciaValida(s)) throw erro(400, `${campo} inválida (use AAAA-MM).`);
  return s;
}

function hora(v, { campo = 'Horário', obrigatorio = false } = {}) {
  if (vazio(v)) {
    if (obrigatorio) throw erro(400, `${campo} é obrigatório.`);
    return null;
  }
  const s = String(v).trim();
  if (!horaValida(s)) throw erro(400, `${campo} inválido (use HH:MM).`);
  return s;
}

function opcao(v, lista, campo, obrigatorio = true) {
  if (vazio(v)) {
    if (obrigatorio) throw erro(400, `${campo} é obrigatório.`);
    return null;
  }
  const s = String(v).trim();
  if (!lista.includes(s)) throw erro(400, `${campo} inválido.`);
  return s;
}

const DIAS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'];
function diasSemana(v) {
  const lista = Array.isArray(v) ? v : String(v || '').split(',');
  const limpos = lista.map((d) => String(d).trim().toLowerCase()).filter(Boolean);
  for (const d of limpos) if (!DIAS.includes(d)) throw erro(400, 'Dia da semana inválido.');
  return DIAS.filter((d) => limpos.includes(d)).join(',');
}

function validarIntervalo(inicio, fim, mensagem = 'O horário final deve ser depois do inicial.') {
  if (inicio && fim && fim <= inicio) throw erro(400, mensagem);
}

function idParam(req) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw erro(400, 'Identificador inválido.');
  return id;
}

module.exports = {
  pad, hojeISO, arred, erro, DIAS,
  primeiroDiaMes, ultimoDiaMes, vencimentoDoMes, somarMeses, somarDias, segundaDaSemana, diasEntre, paraData,
  dataValida, competenciaValida, horaValida,
  texto, dinheiro, inteiro, dataISO, competencia, hora, opcao, diasSemana, validarIntervalo, idParam,
};
