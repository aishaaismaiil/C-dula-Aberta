'use strict';
// Funções dependency-free para o login seguro do Rumo Júnior.
// Os tokens de sessão ficam em cookies HttpOnly: o JavaScript da página nunca os vê.
const crypto = require('crypto');

const SB_URL = process.env.SUPABASE_URL || 'https://zdochnihovnbfivylutv.supabase.co';
// Chave pública (anon). A segurança está nas regras RLS da base de dados.
const SB_KEY = process.env.SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inpkb2Nobmlob3ZuYmZpdnlsdXR2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYwNzYzMDcsImV4cCI6MjExMTY1MjMwN30.E-VzkDzbSxMf16V_8zS3E0ZijAnONaV_o8vhtAcwCYA';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function cookies(req) {
  const out = {};
  String(req.headers.cookie || '').split(';').forEach(p => {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}

function cookie(name, value, maxAge) {
  return `${name}=${encodeURIComponent(value)}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${maxAge}`;
}

function setSession(res, s) {
  const at = Math.max(60, Math.min(Number(s.expires_in) || 3600, 86400));
  res.setHeader('Set-Cookie', [cookie('rj_at', s.access_token, at), cookie('rj_rt', s.refresh_token, 60 * 60 * 24 * 30)]);
}

function clearSession(res) {
  res.setHeader('Set-Cookie', [cookie('rj_at', '', 0), cookie('rj_rt', '', 0)]);
}

// Defesa CSRF: SameSite=Strict + cabeçalho próprio + JSON + origem igual ao site.
function guard(req, res, methods) {
  if (!methods.includes(req.method)) { send(res, 405, { erro: 'Método não permitido.' }); return false; }
  if (req.headers['x-rj'] !== '1') { send(res, 403, { erro: 'Pedido inválido.' }); return false; }
  const origin = req.headers.origin;
  if (origin) {
    let host = '';
    try { host = new URL(origin).host; } catch (_) {}
    if (host !== req.headers.host) { send(res, 403, { erro: 'Pedido inválido.' }); return false; }
  }
  if (req.method !== 'GET' && !String(req.headers['content-type'] || '').startsWith('application/json')) {
    send(res, 415, { erro: 'Pedido inválido.' }); return false;
  }
  return true;
}

function body(req) {
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (_) { b = null; } }
  return b && typeof b === 'object' ? b : {};
}

async function sb(path, { method = 'GET', token, json, headers } = {}) {
  const r = await fetch(SB_URL + path, {
    method,
    headers: { apikey: SB_KEY, Authorization: 'Bearer ' + (token || SB_KEY), 'Content-Type': 'application/json', ...headers },
    body: json === undefined ? undefined : JSON.stringify(json)
  });
  let data = null;
  const txt = await r.text();
  if (txt) { try { data = JSON.parse(txt); } catch (_) { data = txt; } }
  return { ok: r.ok, status: r.status, data };
}

function jwtPayload(t) {
  try { return JSON.parse(Buffer.from(String(t).split('.')[1], 'base64url').toString('utf8')); } catch (_) { return null; }
}

// Devolve { token, uid } ou null; renova a sessão com o refresh token quando preciso.
async function session(req, res) {
  const c = cookies(req);
  let p = c.rj_at ? jwtPayload(c.rj_at) : null;
  if (p && p.sub && p.exp * 1000 > Date.now() + 5000) return { token: c.rj_at, uid: p.sub };
  if (!c.rj_rt) return null;
  const r = await sb('/auth/v1/token?grant_type=refresh_token', { method: 'POST', json: { refresh_token: c.rj_rt } });
  if (!r.ok || !r.data || !r.data.access_token) { clearSession(res); return null; }
  setSession(res, r.data);
  p = jwtPayload(r.data.access_token);
  return p && p.sub ? { token: r.data.access_token, uid: p.sub } : null;
}

function ip(req) {
  return String(req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || '').split(',')[0].trim() || 'x';
}

function hash(s) { return crypto.createHash('sha256').update(String(s)).digest('hex').slice(0, 32); }

// Limite de tentativas na base de dados (8 por 15 min por chave). Se falhar, bloqueia.
async function allow(key) {
  try {
    const r = await sb('/rest/v1/rpc/registar_tentativa', { method: 'POST', json: { p_chave: key } });
    return r.ok && r.data === true;
  } catch (_) { return false; }
}

function passwordOk(p) {
  return typeof p === 'string' && p.length >= 10 && p.length <= 72 && /[A-Za-z]/.test(p) && /\d/.test(p);
}

const PASS_MSG = 'A palavra-passe precisa de pelo menos 10 caracteres, com letras e números.';
const ERRO = 'Não foi possível concluir agora. Tenta de novo daqui a pouco.';

// Testes Stripe só podem correr contra uma base de dados que não seja a de produção.
const baseIsolada = () => !SB_URL.includes('zdochnihovnbfivylutv');

module.exports = { baseIsolada, SB_URL, SB_KEY, jwtPayload, send, cookies, setSession, clearSession, guard, body, sb, session, ip, hash, allow, passwordOk, PASS_MSG, ERRO, UUID, EMAIL };
