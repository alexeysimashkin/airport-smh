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

  // Одноразовый перенос данных из Neon в D1: открыть в браузере /api/migrate-from-neon (нужны обе привязки: DB и DATABASE_URL).
  if (url.pathname === '/api/migrate-from-neon') {
    const page = (title, body) => new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="font-family:system-ui;max-width:560px;margin:40px auto;padding:0 16px;line-height:1.5"><h2>${title}</h2>${body}</body>`, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    if (!useD1 || !env.DATABASE_URL) return page('Перенос невозможен', '<p>Для переноса нужны <b>обе</b> настройки в Cloudflare: привязка D1 с именем <code>DB</code> и переменная <code>DATABASE_URL</code> (старая база Neon).</p>');
    try {
      const src = createSqlStore((sql, params = []) => neon(env.DATABASE_URL)(sql, params));
      const r = await core.migrate(src, globalThis.__smhStore, { force: url.searchParams.get('force') === '1' });
      if (version) { try { await version.bump(); } catch (e) {} }
      if (r.skipped) return page('Перенос уже был выполнен', `<p>Дата: ${r.at}. Повторный запуск не нужен. Если очень нужно перенести ещё раз (данные в D1 будут перезаписаны данными из Neon), откройте <code>/api/migrate-from-neon?force=1</code>.</p>`);
      return page('Перенос выполнен ✅', `<ul><li>Рейсы вылета: <b>${r.flights}</b></li><li>Рейсы прилёта: <b>${r.arrivals}</b></li><li>Авиакомпании (с логотипами): <b>${r.airlines}</b></li><li>Постоянные рейсы: <b>${r.routines}</b>${r.routinesRemoved ? ` (удалено лишних: ${r.routinesRemoved})` : ''}</li><li>Настройки: <b>${r.settings}</b></li></ul><p>Обновите сайт и админку — через пару минут данные появятся у пассажиров. После проверки переменную <code>DATABASE_URL</code> можно оставить как резерв или удалить.</p>`);
    } catch (e) {
      return page('Не удалось перенести', `<p>Ошибка: <code>${String(e && e.message || e).replace(/</g, '&lt;')}</code></p><p>Проверьте, что проект Neon не приостановлен и строка <code>DATABASE_URL</code> верная.</p>`);
    }
  }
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
