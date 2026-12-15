/*
 * Test stand-in for Supabase, backed by a real Postgres.
 *  /rest/v1/*  — the PostgREST subset supabase-js uses (filters, order, limit,
 *                count, single-object Accept, insert/upsert/update/delete,
 *                Prefer return/resolution, on_conflict, columns)
 *  /auth/v1/*  — signup, password login, getUser, resend, recover, logout,
 *                admin delete; users live in auth.users so FKs work.
 * Test-only extra: POST /test/confirm { email } marks the email verified.
 * TEST/DEV ONLY — never deploy this. It listens on 127.0.0.1 only.
 */
const http = require('http');
const crypto = require('crypto');
const { types } = require('pg');

types.setTypeParser(1082, (v) => v); // dates stay 'YYYY-MM-DD', like real PostgREST

const IDENT = /^[a-z_][a-z0-9_]*$/i;
const q = (id) => {
  if (!IDENT.test(id)) throw Object.assign(new Error(`bad identifier ${id}`), { status: 400, code: 'PGRST100' });
  return `"${id}"`;
};
const RESERVED = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns']);

function splitList(s) {
  const out = []; let cur = ''; let inQ = false;
  for (const ch of s) {
    if (ch === '"') { inQ = !inQ; continue; }
    if (ch === ',' && !inQ) { out.push(cur); cur = ''; continue; }
    cur += ch;
  }
  out.push(cur);
  return out;
}

function whereClause(params, values) {
  const parts = [];
  for (const [key, raw] of params) {
    if (RESERVED.has(key)) continue;
    const col = q(key);
    const dot = raw.indexOf('.');
    let op = raw.slice(0, dot); let val = raw.slice(dot + 1);
    let not = false;
    if (op === 'not') { not = true; const d2 = val.indexOf('.'); op = val.slice(0, d2); val = val.slice(d2 + 1); }
    let sql;
    const p = (v) => { values.push(v); return `$${values.length}`; };
    switch (op) {
      case 'eq': sql = `${col} = ${p(val)}`; break;
      case 'neq': sql = `${col} <> ${p(val)}`; break;
      case 'gt': sql = `${col} > ${p(val)}`; break;
      case 'gte': sql = `${col} >= ${p(val)}`; break;
      case 'lt': sql = `${col} < ${p(val)}`; break;
      case 'lte': sql = `${col} <= ${p(val)}`; break;
      case 'like': sql = `${col}::text like ${p(val.replace(/\*/g, '%'))}`; break;
      case 'ilike': sql = `${col}::text ilike ${p(val.replace(/\*/g, '%'))}`; break;
      case 'is': sql = `${col} is ${({ null: 'null', true: 'true', false: 'false' })[val] || 'null'}`; break;
      case 'in': sql = `${col} = any(${p(splitList(val.replace(/^\(|\)$/g, '')))})`; break;
      default: throw Object.assign(new Error(`unsupported operator ${op}`), { status: 400, code: 'PGRST100' });
    }
    parts.push(not ? `not (${sql})` : sql);
  }
  return parts.length ? ` where ${parts.join(' and ')}` : '';
}

function selectList(sel) {
  if (!sel || sel.trim() === '*') return '*';
  return sel.split(',').map((c) => c.trim()).filter(Boolean).map((c) => {
    if (c === '*') return '*';
    if (c.includes('(')) throw Object.assign(new Error('embedding not supported by the test server'), { status: 400, code: 'PGRST100' });
    return q(c);
  }).join(', ');
}

function orderBy(order) {
  if (!order) return '';
  return ' order by ' + order.split(',').map((o) => {
    const [col, ...mods] = o.split('.');
    let s = q(col);
    if (mods.includes('desc')) s += ' desc'; else s += ' asc';
    if (mods.includes('nullsfirst')) s += ' nulls first';
    if (mods.includes('nullslast')) s += ' nulls last';
    return s;
  }).join(', ');
}

function pgErrorStatus(e) {
  if (e.code === '42P01') return 404;
  if (['23505', '23503'].includes(e.code)) return 409;
  return e.status || 400;
}

module.exports = function startFake(pool, port, { autoConfirm = false } = {}) {
  const tokens = new Map(); // token → user id
  const pkCache = new Map();

  async function pkCols(table) {
    if (pkCache.has(table)) return pkCache.get(table);
    const r = await pool.query(
      `select a.attname from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
        where i.indrelid = $1::regclass and i.indisprimary`, [`public.${table}`]);
    const cols = r.rows.map((x) => x.attname);
    pkCache.set(table, cols);
    return cols;
  }

  async function userJson(id) {
    const r = await pool.query('select * from auth.users where id = $1', [id]);
    const u = r.rows[0];
    if (!u) return null;
    return {
      id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email,
      email_confirmed_at: u.email_confirmed_at, user_metadata: u.raw_user_meta_data || {},
      app_metadata: { provider: 'email' }, identities: [{ provider: 'email', id: u.id }],
      created_at: u.created_at
    };
  }

  async function rest(req, res, table, url, body) {
    const params = [...url.searchParams.entries()];
    const prefer = String(req.headers.prefer || '');
    const accept = String(req.headers.accept || '');
    const single = accept.includes('vnd.pgrst.object');
    const wantRows = prefer.includes('return=representation');
    const values = [];
    const t = `public.${q(table)}`;
    let sql; let isRead = false;

    if (req.method === 'GET' || req.method === 'HEAD') {
      isRead = true;
      sql = `select ${selectList(url.searchParams.get('select'))} from ${t}${whereClause(params, values)}${orderBy(url.searchParams.get('order'))}`;
      if (url.searchParams.get('limit')) sql += ` limit ${parseInt(url.searchParams.get('limit'), 10)}`;
      if (url.searchParams.get('offset')) sql += ` offset ${parseInt(url.searchParams.get('offset'), 10)}`;
    } else if (req.method === 'POST') {
      const rows = Array.isArray(body) ? body : [body];
      const cols = url.searchParams.get('columns')
        ? splitList(url.searchParams.get('columns')).map((c) => c.replace(/"/g, ''))
        : Object.keys(rows[0] || {});
      const tuples = rows.map((r) => '(' + cols.map((c) => {
        const v = r[c] === undefined ? null : r[c];
        values.push(v !== null && typeof v === 'object' ? JSON.stringify(v) : v);
        return `$${values.length}`;
      }).join(', ') + ')');
      sql = `insert into ${t} (${cols.map(q).join(', ')}) values ${tuples.join(', ')}`;
      const merge = prefer.includes('resolution=merge-duplicates');
      const ignore = prefer.includes('resolution=ignore-duplicates');
      if (merge || ignore) {
        const conflict = url.searchParams.get('on_conflict')
          ? url.searchParams.get('on_conflict').split(',').map((c) => c.trim())
          : await pkCols(table);
        const updatable = cols.filter((c) => !conflict.includes(c));
        sql += ` on conflict (${conflict.map(q).join(', ')}) `;
        sql += ignore || !updatable.length ? 'do nothing' : `do update set ${updatable.map((c) => `${q(c)} = excluded.${q(c)}`).join(', ')}`;
      }
      sql += ` returning ${selectList(url.searchParams.get('select'))}`;
    } else if (req.method === 'PATCH') {
      const sets = Object.entries(body).map(([c, v]) => {
        values.push(v !== null && typeof v === 'object' ? JSON.stringify(v) : v);
        return `${q(c)} = $${values.length}`;
      });
      sql = `update ${t} set ${sets.join(', ')}${whereClause(params, values)} returning ${selectList(url.searchParams.get('select'))}`;
    } else if (req.method === 'DELETE') {
      sql = `delete from ${t}${whereClause(params, values)} returning ${selectList(url.searchParams.get('select'))}`;
    } else {
      return send(res, 405, { message: 'method not allowed' });
    }

    const r = await pool.query(sql, values);
    const rows = r.rows;
    const headers = {};
    if (isRead) headers['Content-Range'] = `${rows.length ? `0-${rows.length - 1}` : '*'}/${rows.length}`;
    if (req.method === 'HEAD') { res.writeHead(200, headers); return res.end(); }
    if (!isRead && !wantRows) { res.writeHead(req.method === 'POST' ? 201 : 204, headers); return res.end(); }
    if (single) {
      if (rows.length !== 1) {
        return send(res, 406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: `The result contains ${rows.length} rows`, hint: null });
      }
      return send(res, isRead ? 200 : 201, rows[0], headers);
    }
    return send(res, isRead ? 200 : 201, rows, headers);
  }

  async function auth(req, res, path, url, body) {
    const bearer = String(req.headers.authorization || '').replace(/^Bearer /, '');
    if (path === '/signup' && req.method === 'POST') {
      const email = String(body.email).toLowerCase();
      const found = await pool.query('select id from auth.users where email = $1', [email]);
      if (found.rows.length) {
        const u = await userJson(found.rows[0].id);
        if (u.email_confirmed_at) return send(res, 200, { ...u, identities: [] }); // Supabase: already registered
        return send(res, 200, u);
      }
      const id = crypto.randomUUID();
      await pool.query('insert into auth.users (id, email, password, raw_user_meta_data, email_confirmed_at) values ($1, $2, $3, $4, $5)',
        [id, email, body.password, JSON.stringify(body.data || {}), autoConfirm ? new Date() : null]);
      return send(res, 200, await userJson(id));
    }
    if (path === '/token' && url.searchParams.get('grant_type') === 'password') {
      const r = await pool.query('select id, password, email_confirmed_at from auth.users where email = $1', [String(body.email).toLowerCase()]);
      const u = r.rows[0];
      if (!u || u.password !== body.password) return send(res, 400, { code: 'invalid_credentials', error_code: 'invalid_credentials', msg: 'Invalid login credentials', message: 'Invalid login credentials' });
      if (!u.email_confirmed_at) return send(res, 400, { code: 'email_not_confirmed', error_code: 'email_not_confirmed', msg: 'Email not confirmed', message: 'Email not confirmed' });
      const token = 'tok_' + crypto.randomBytes(12).toString('hex');
      tokens.set(token, u.id);
      return send(res, 200, {
        access_token: token, refresh_token: 'r_' + token, token_type: 'bearer',
        expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: await userJson(u.id)
      });
    }
    if (path === '/user' && req.method === 'GET') {
      const id = tokens.get(bearer);
      if (!id) return send(res, 401, { code: 'bad_jwt', error_code: 'bad_jwt', msg: 'invalid JWT', message: 'invalid JWT' });
      return send(res, 200, await userJson(id));
    }
    if (path === '/resend' || path === '/recover') return send(res, 200, {});
    if (path === '/logout') return send(res, 204, null);
    if (path === '/settings') return send(res, 200, { external: { google: false, email: true } });
    if (path.startsWith('/admin/users/') && req.method === 'DELETE') {
      await pool.query('delete from auth.users where id = $1', [path.split('/').pop()]);
      return send(res, 200, {});
    }
    return send(res, 404, { message: `auth path not implemented: ${req.method} ${path}` });
  }

  function send(res, status, json, headers = {}) {
    res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
    res.end(json === null ? '' : JSON.stringify(json));
  }

  const server = http.createServer(async (req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    await new Promise((r) => req.on('end', r));
    const url = new URL(req.url, 'http://localhost');
    let body = {};
    try { body = raw ? JSON.parse(raw) : {}; } catch { body = {}; }
    try {
      if (url.pathname.startsWith('/rest/v1/')) return await rest(req, res, decodeURIComponent(url.pathname.slice(9)), url, body);
      if (url.pathname.startsWith('/auth/v1')) return await auth(req, res, url.pathname.slice(8), url, body);
      if (url.pathname === '/test/confirm') {
        await pool.query('update auth.users set email_confirmed_at = now() where email = $1', [String(body.email).toLowerCase()]);
        return send(res, 200, {});
      }
      send(res, 404, { message: 'not found' });
    } catch (e) {
      const status = pgErrorStatus(e);
      if (e.code === '42P01') return send(res, 404, { code: 'PGRST205', message: e.message, details: null, hint: null });
      send(res, status, { code: e.code || 'PGRST000', message: e.message, details: e.detail || null, hint: e.hint || null });
    }
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
};
