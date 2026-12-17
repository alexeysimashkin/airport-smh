// Cloudflare Pages Functions: единая точка входа для /api/*
import { neon } from '@neondatabase/serverless';
import core from '../../lib/core.js';
import createSqlStore from '../../lib/store-sql.js';
import createD1Store from '../../lib/store-d1.js';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', ...cors } });

export async function onRequest({ request, env }) {
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
  // Какая база: если к проекту привязана D1 (переменная DB) — работаем на ней, иначе на Neon (DATABASE_URL).
  // Чтобы вернуться на Neon, достаточно убрать привязку DB в настройках Pages.
  const useD1 = !!env.DB;
  if (!useD1 && !env.DATABASE_URL) return json({ error: 'Не подключена база: привяжите D1 как DB или задайте DATABASE_URL' }, 500);
  const backend = useD1 ? 'd1' : 'neon:' + env.DATABASE_URL;

  // Один экземпляр хранилища на изолят: схема БД проверяется один раз, кэш из core.js живёт между запросами.
  if (!globalThis.__smhStore || globalThis.__smhBackend !== backend) {
    if (useD1) globalThis.__smhStore = createD1Store(env.DB);
    else { const db = neon(env.DATABASE_URL); globalThis.__smhStore = createSqlStore((sql, params = []) => db(sql, params)); }
    globalThis.__smhBackend = backend;
  }
  // Период чтения БД: у D1 «будить» нечего, поэтому 3 минуты; у Neon 20 минут (экономия лимита). Можно задать CACHE_SECONDS.
  core.configure({ cacheSeconds: Number(env.CACHE_SECONDS) || (useD1 ? 180 : 1200) });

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
