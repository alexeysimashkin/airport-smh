// Cloudflare Pages Functions: единая точка входа для /api/*
import { neon } from '@neondatabase/serverless';
import core from '../../lib/core.js';
import createSqlStore from '../../lib/store-sql.js';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export async function onRequest({ request, env }) {
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
  const url = new URL(request.url);
  // один экземпляр хранилища на воркер: схема БД проверяется один раз, а кэш из core.js живёт между запросами
  if (!globalThis.__smhStore || globalThis.__smhUrl !== env.DATABASE_URL) {
    const db = neon(env.DATABASE_URL);
    globalThis.__smhStore = createSqlStore((sql, params = []) => db(sql, params));
    globalThis.__smhUrl = env.DATABASE_URL;
  }
  const store = globalThis.__smhStore;
  let body = {};
  if (request.method === 'POST' || request.method === 'PUT') {
    try { body = await request.json(); } catch (e) { body = {}; }
  }
  const r = await core.route({
    method: request.method, path: url.pathname,
    query: Object.fromEntries(url.searchParams), body,
  }, store);
  if (r.status === 204) return new Response(null, { status: 204, headers: cors });
  return new Response(JSON.stringify(r.body), { status: r.status, headers: { 'Content-Type': 'application/json', ...cors } });
}
