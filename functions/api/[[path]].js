// Cloudflare Pages Functions: единая точка входа для /api/*
import { neon } from '@neondatabase/serverless';
import core from '../../lib/core.js';
import createSqlStore from '../../lib/store-sql.js';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', ...cors } });

export async function onRequest({ request, env }) {
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (!env.DATABASE_URL) return json({ error: 'Не задана переменная DATABASE_URL' }, 500);

  // Один экземпляр хранилища на изолят: схема БД проверяется один раз, кэш из core.js живёт между запросами.
  if (!globalThis.__smhStore || globalThis.__smhUrl !== env.DATABASE_URL) {
    const db = neon(env.DATABASE_URL);
    globalThis.__smhStore = createSqlStore((sql, params = []) => db(sql, params));
    globalThis.__smhUrl = env.DATABASE_URL;
  }
  core.configure({ cacheSeconds: Number(env.CACHE_SECONDS) });   // необязательная переменная (по умолчанию 1200 с)

  // Необязательно: привязка KV с именем SMH_KV — тогда правки из админки доходят до всех посетителей почти сразу,
  // не будя базу данных. Без неё работает кэш по слотам (до 20 минут между разными серверами Cloudflare).
  const kv = env.SMH_KV;
  const version = kv ? {
    get: () => kv.get('ver', { cacheTtl: 60 }),
    bump: async () => { const v = String(Date.now()); await kv.put('ver', v); return v; },
  } : null;

  const url = new URL(request.url);
  let body = {};
  if (request.method === 'POST' || request.method === 'PUT') {
    try { body = await request.json(); } catch (e) { body = {}; }
  }
  const r = await core.route({
    method: request.method, path: url.pathname,
    query: Object.fromEntries(url.searchParams), body,
  }, globalThis.__smhStore, { version });
  if (r.status === 204) return new Response(null, { status: 204, headers: cors });
  return json(r.body, r.status);
}
