/* Общая логика сервера: время (Самара, UTC+4), статусы рейсов, периодические рейсы, API-маршруты.
   Не зависит от фреймворка: server.js (Express) и functions/api/[[path]].js (Cloudflare) вызывают route(). */
const Geo = require('../public/geo.js');
const SEED = require('./seed.js');

// ====================== ВРЕМЯ (Самара, UTC+4) ======================
const TZ_HOURS = 4;
const DAY = 86400000;

// «Сдвинутая» дата: её UTC-поля равны настоящему самарскому времени. Всегда читаем getUTC*.
function samaraNow() { return new Date(Date.now() + TZ_HOURS * 3600000); }
// Строки вида 2026-12-12T17:30(:00) — это самарское «настенное» время, без часового пояса.
function parseLocal(s) {
  if (!s) return null;
  const m = String(s).match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})/);
  if (!m) return null;
  return new Date(`${m[1]}T${m[2]}:${m[3]}:00Z`);
}
const p2 = n => String(n).padStart(2, '0');
function dateStr(d) { return d.toISOString().slice(0, 10); }
function hhmm(d) { return `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; }
function addDays(ds, n) { return dateStr(new Date(new Date(ds + 'T00:00:00Z').getTime() + n * DAY)); }
function weekday(ds) { const w = new Date(ds + 'T00:00:00Z').getUTCDay(); return w === 0 ? 7 : w; } // 1=Пн ... 7=Вс
const todayStr = () => dateStr(samaraNow());

// ====================== СТАТУСЫ ======================
const TERMINAL = ['departed', 'early_departed', 'arrived', 'cancelled'];

function effective(f) { return parseLocal(f.expectedDeparture) || parseLocal(f.scheduledDeparture); }

function computeStatus(f, now) {
  const st = f.status;
  if (['cancelled', 'departed', 'early_departed', 'suspended', 'feeding', 'arrived'].includes(st)) return st;
  const ci = parseLocal(f.checkInStart), ce = parseLocal(f.checkInEnd);
  const bs = parseLocal(f.boardingStart), be = parseLocal(f.boardingEnd);
  const sched = parseLocal(f.scheduledDeparture), exp = parseLocal(f.expectedDeparture);
  const eff = exp || sched;
  const early = exp && sched && exp < sched && now < sched;
  if (be && now > be) return 'boarding_completed';
  if (bs && be && now >= bs && now <= be) return 'boarding';
  if (ce && now > ce && (!bs || now < bs)) return 'checkin_completed';
  if (ci && ce && now >= ci && now <= ce) return 'checkin';
  if (early) return 'early';
  if (exp && sched && exp > sched && now < exp) return 'delayed';
  return 'scheduled';
}

// Возвращает { computedStatus, statusKind, statusText, statusSub, delayText }
function describeDeparture(f, now) {
  const cs = computeStatus(f, now);
  const sched = parseLocal(f.scheduledDeparture), exp = parseLocal(f.expectedDeparture);
  const eff = exp || sched;
  const effT = eff ? hhmm(eff) : '';
  const out = { computedStatus: cs, statusKind: 'ok', statusText: 'По расписанию', statusSub: '', delayText: '' };
  if (cs === 'cancelled') return { ...out, statusKind: 'cancel', statusText: 'Отменён' };
  if (cs === 'departed' || cs === 'early_departed')   // «Вылетел» ставит ТОЛЬКО администратор
    return { ...out, statusKind: 'departed', statusText: `Вылетел${effT ? ' в ' + effT : ''}` };
  if (cs === 'suspended') return { ...out, statusKind: 'suspended', statusText: 'Приостановлено' };
  if (cs === 'feeding') return { ...out, statusKind: 'feeding', statusText: 'Предоставление питания' };

  const delayed = exp && sched && exp > sched;
  const active = cs === 'checkin' || cs === 'boarding';   // во время регистрации/посадки показываем только её
  const parts = [];
  if (delayed) { out.delayText = `Задержан до ${hhmm(exp)}`; out.statusKind = 'delay'; if (!active) parts.push(out.delayText); }
  const bs = parseLocal(f.boardingStart);
  const kind = k => { if (!delayed || active) out.statusKind = k; };
  if (cs === 'boarding_completed') { parts.push('Посадка закончена'); kind('boarding_done'); }
  else if (cs === 'boarding') { parts.push('Идёт посадка'); kind('boarding'); }
  else if (cs === 'checkin_completed') {
    if (bs && bs > now) parts.push(`Посадка с ${hhmm(bs)}`); else parts.push('Регистрация закончена');
    kind('checkin_done');
  } else if (cs === 'checkin') {
    parts.push('Идёт регистрация'); kind('checkin');
    if (f.checkInCounters) out.statusSub = `Стойки ${f.checkInCounters}`;
  } else if (cs === 'early') { parts.push(`Вылет раньше (ожидается в ${hhmm(exp)})`); out.statusKind = 'early'; }
  if (!parts.length) parts.push('По расписанию');
  out.statusText = parts.join('. ');
  return out;
}

function describeArrival(f, now) {
  const st = f.status;
  const sched = parseLocal(f.scheduledDeparture), exp = parseLocal(f.expectedDeparture);
  const eff = exp || sched, effT = eff ? hhmm(eff) : '';
  const out = { computedStatus: 'scheduled', statusKind: 'ok', statusText: 'По расписанию', statusSub: '', delayText: '' };
  if (st === 'cancelled') return { ...out, computedStatus: 'cancelled', statusKind: 'cancel', statusText: 'Отменён' };
  if (st === 'suspended') return { ...out, computedStatus: 'suspended', statusKind: 'suspended', statusText: 'Приостановлено' };
  if (st === 'arrived') return { ...out, computedStatus: 'arrived', statusKind: 'landed', statusText: `Прилетел${effT ? ' в ' + effT : ''}` };   // только по решению администратора
  if (exp && sched && exp > sched) return { ...out, computedStatus: 'delayed', statusKind: 'delay', delayText: `Ожидается в ${hhmm(exp)}`, statusText: `Ожидается в ${hhmm(exp)}` };
  if (exp && sched && exp < sched) return { ...out, computedStatus: 'early', statusKind: 'early', statusText: `Ожидается в ${hhmm(exp)}` };
  return out;
}

function decorate(f, type, now) {
  const d = type === 'arrival' ? describeArrival(f, now) : describeDeparture(f, now);
  const eff = effective(f);
  const geo = (!f.country || !f.iataCode) ? Geo.detect(f.destination, f.iataCode) : null;
  const today = dateStr(now);
  const effDate = eff ? dateStr(eff) : today;
  return {
    ...f, ...d,
    country: f.country || (geo && geo.country) || '',
    countryFlag: Geo.flagFor(f.country || (geo && geo.country) || ''),
    airportName: (geo && geo.airport) || (Geo.detect(f.destination, f.iataCode) || {}).airport || '',
    flightDate: effDate,
    flightDay: effDate > addDays(today, 1) ? 'later' : effDate > today ? 'tomorrow' : 'today',   // для board.html
  };
}

// ====================== ПЕРИОДИЧЕСКИЕ РЕЙСЫ ======================
const GEN_DAYS_AHEAD = 2; // создаём рейсы на сегодня и 2 следующих дня

function routineFromRow(r) {
  return {
    id: r.id, type: r.type || 'departure', flightNumber: r.flight_number, destination: r.destination,
    iataCode: r.iata_code || '', country: r.country || '', airline: r.airline || '', time: r.flight_time,
    days: String(r.days || '1,2,3,4,5,6,7').split(',').map(Number).filter(n => n >= 1 && n <= 7),
    dateFrom: r.date_from || null, dateTo: r.date_to || null, active: r.active !== false,
  };
}

function routineRuns(r, ds) {
  if (!r.active) return false;
  if (r.dateFrom && ds < r.dateFrom) return false;
  if (r.dateTo && ds > r.dateTo) return false;
  return r.days.includes(weekday(ds));
}

function makeFlight(r, ds) {
  const geo = Geo.detect(r.destination, r.iataCode);
  return {
    id: `${r.flightNumber}-${ds}`, routineId: r.id,
    flightNumber: r.flightNumber, destination: r.destination,
    iataCode: r.iataCode || (geo ? geo.iata : ''), country: r.country || (geo ? geo.country : ''),
    airline: r.airline, scheduledTime: r.time, scheduledDeparture: `${ds}T${r.time}:00`,
    expectedDeparture: null, checkInStart: null, checkInEnd: null, checkInCounters: '',
    boardingStart: null, boardingEnd: null, boardingGate: '', baggageBelt: '', status: 'scheduled',
  };
}

async function ensureSeeded(store) {
  const st = stateOf(store);
  if (st.seeded) return;
  if (await store.getSetting('routines_seeded')) {
    // разовая чистка: рейс AS-9482 (Баку) по ошибке попал в ежедневные
    if (!(await store.getSetting('migr_no_baku'))) {
      await dropUntouchedGenerated(store, 'seed-AS-9482');
      await store.deleteRoutine('seed-AS-9482');
      await store.setSetting('migr_no_baku', '1');
    }
    st.seeded = true;
    return;
  }
  await store.setSetting('migr_no_baku', '1');
  const list = SEED.map(line => {
    const [flightNumber, destination, iataCode, airline, time] = line.split('|');
    const geo = Geo.detect(destination, iataCode);
    return { id: 'seed-' + flightNumber, type: 'departure', flightNumber, destination, iataCode,
      country: geo ? geo.country : '', airline, time, days: [1, 2, 3, 4, 5, 6, 7], dateFrom: null, dateTo: null, active: true };
  });
  if (store.insertRoutinesIgnore) await store.insertRoutinesIgnore(list);          // одной-двумя командами
  else for (const r of list) await store.insertRoutineIgnore(r);
  await store.setSetting('routines_seeded', '1');
  st.seeded = true;
}

async function ensureRoutineFlights(store, force) {
  const st = stateOf(store), day = todayStr();
  const due = st.slot !== Math.floor(Date.now() / READ_TTL);   // хозяйственные запросы делаем в момент общего обновления кэша
  if (!force && day === st.ensureDay && (Date.now() - st.ensureAt < ENSURE_EVERY || !due)) return;
  st.ensureAt = Date.now(); st.ensureDay = day;
  if (!force) {   // заодно чистим рейсы старше двух дней (один раз за период, а не на каждый запрос)
    for (const t of ['departure', 'arrival']) await store.deleteOlderThan(t, addDays(day, -2));
    bust(store);
  }
  await ensureSeeded(store);
  const routines = (await store.listRoutines()).filter(r => r.active);
  if (!routines.length) return;
  const today = todayStr();
  for (const type of ['departure', 'arrival']) {
    const mine = routines.filter(r => r.type === type);
    if (!mine.length) continue;
    const wanted = [];
    for (let i = 0; i <= GEN_DAYS_AHEAD; i++) {
      const ds = addDays(today, i);
      for (const r of mine) if (routineRuns(r, ds)) wanted.push(makeFlight(r, ds));
    }
    if (!wanted.length) continue;
    const have = new Set(await store.existingIds(type, wanted.map(f => f.id)));
    const toAdd = wanted.filter(f => !have.has(f.id));
    if (toAdd.length) { await store.insertFlightsIgnore(type, toAdd); bust(store); }
  }
}

// Удаляем будущие, ещё не тронутые вручную рейсы, созданные из этого шаблона (перед пересозданием/удалением)
async function dropUntouchedGenerated(store, routineId) {
  const today = todayStr();
  for (const type of ['departure', 'arrival']) {
    const fl = await store.listFlights(type, today);
    for (const f of fl) {
      const untouched = f.status === 'scheduled' && !f.expectedDeparture && !f.checkInStart && !f.boardingStart && !f.boardingGate && !f.checkInCounters;
      if (f.routineId === routineId && untouched) await store.deleteFlight(type, f.id);
    }
  }
}

function cleanRoutineInput(b, old) {
  const o = old || {};
  const pick = (k, d) => (b[k] !== undefined ? b[k] : (o[k] !== undefined ? o[k] : d));
  const destination = String(pick('destination', '')).trim();
  let iataCode = String(pick('iataCode', '')).trim().toUpperCase();
  let country = String(pick('country', '')).trim();
  const geo = Geo.detect(destination, iataCode);
  if (!country && geo) country = geo.country;
  if (!iataCode && geo) iataCode = geo.iata;
  let days = pick('days', [1, 2, 3, 4, 5, 6, 7]);
  if (typeof days === 'string') days = days.split(',').map(Number);
  days = [...new Set(days.map(Number).filter(n => n >= 1 && n <= 7))].sort();
  const time = String(pick('time', '')).slice(0, 5);
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  const df = String(pick('dateFrom', '') || ''), dt = String(pick('dateTo', '') || '');
  return {
    type: pick('type', 'departure') === 'arrival' ? 'arrival' : 'departure',
    flightNumber: String(pick('flightNumber', '')).trim(), destination, iataCode, country,
    airline: String(pick('airline', '')).trim(), time, days,
    dateFrom: dateRe.test(df) ? df : null, dateTo: dateRe.test(dt) ? dt : null,
    active: pick('active', true) !== false,
  };
}

function validateRoutine(r) {
  if (!r.flightNumber) return 'Укажите номер рейса';
  if (!r.destination) return 'Укажите направление';
  if (!/^\d{2}:\d{2}$/.test(r.time)) return 'Укажите время (ЧЧ:ММ)';
  if (!r.days.length) return 'Выберите хотя бы один день недели';
  if (r.dateFrom && r.dateTo && r.dateTo < r.dateFrom) return 'Дата «по» раньше даты «с»';
  return null;
}

// ====================== КЭШ ======================
// Каждый запрос к Neon «будит» базу, а бесплатный план даёт всего 100 CU-часов в месяц.
// Поэтому частые чтения (список рейсов, авиакомпании, статусы) отдаём из памяти; любая запись сбрасывает кэш.
// Neon усыпляет базу только после 5 минут без запросов, поэтому данные из БД читаем редко: раз в «слот» (по умолчанию 20 минут).
// Слоты привязаны к настенным часам (12:00, 12:20, 12:40…), поэтому ВСЕ экземпляры сервера (на Cloudflare их много) обновляются
// одновременно и будят базу одним «окном», а не каждый в своё время.
// Любая запись из админки сразу сбрасывает кэш; статусы «регистрация/посадка» считаются по времени на лету — кэш их не задерживает.
// Срок меняется переменной CACHE_SECONDS (меньше = свежее, но больше расход лимита базы).
const ENV = (typeof process !== 'undefined' && process.env) || {};
let READ_TTL = (Number(ENV.CACHE_SECONDS) || 1200) * 1000;
function configure(o) { if (o && Number(o.cacheSeconds) > 0) READ_TTL = Number(o.cacheSeconds) * 1000; }
const ENSURE_EVERY = 3600000;     // создание рейсов из шаблонов + чистка старых — раз в час и при смене даты
const VER_CHECK_EVERY = 20000;    // как часто сверять «версию данных» в KV (если подключён)
const states = new WeakMap();
function stateOf(store) { let s = states.get(store); if (!s) { s = { cache: new Map(), slot: -1, ensureAt: 0, ensureDay: '', ver: undefined, verAt: 0 }; states.set(store, s); } return s; }
async function cached(store, key, ttl, loader) {
  const st = stateOf(store), slot = Math.floor(Date.now() / READ_TTL);
  if (st.slot !== slot) { st.cache.clear(); st.slot = slot; }
  if (st.cache.has(key)) return st.cache.get(key);
  const v = await loader();
  st.cache.set(key, v);
  return v;
}
function bust(store) { const st = stateOf(store); st.cache.clear(); st.slot = -1; }

// ====================== API ======================
const J = (body, status = 200) => ({ status, body });
const tableType = q => (q.type === 'arrival' ? 'arrival' : 'departure');

async function handle(req, store) {
  const { method, query = {}, body = {} } = req;
  const parts = req.path.replace(/^\/+|\/+$/g, '').split('/'); // ['api','flights','123']
  const res = parts[1], id = parts[2] ? decodeURIComponent(parts[2]) : null;
  await store.init();
  if (method !== 'GET') bust(store);

  try {
    // ---- настройки ----
    if (res === 'airport-status') {
      if (method === 'POST') { await store.setSetting('airport_status', body.status); return J({ status: body.status }); }
      return J({ status: await cached(store, 'st', 0, async () => (await store.getSetting('airport_status')) || 'open') });
    }
    if (res === 'urgent') {
      if (method === 'POST') { await store.setSetting('urgent_info', body.text); return J({ text: body.text }); }
      if (method === 'DELETE') { await store.deleteSetting('urgent_info'); return J({ text: '' }); }
      return J({ text: await cached(store, 'urg', 0, async () => (await store.getSetting('urgent_info')) || '') });
    }

    // ---- авиакомпании ----
    if (res === 'airlines') {
      if (!id) {
        if (method === 'POST') {
          const a = { id: Date.now().toString(), name: body.name || '', logo: body.logo || '' };
          await store.upsertAirline(a); return J(a, 201);
        }
        return J(await cached(store, 'air', 0, () => store.listAirlines()));
      }
      if (method === 'PUT') {
        const old = await store.getAirline(id); if (!old) return J({ error: 'Не найдена' }, 404);
        const a = { ...old, ...body, id: old.id }; await store.upsertAirline(a); return J(a);
      }
      if (method === 'DELETE') { await store.deleteAirline(id); return J(null, 204); }
    }

    // ---- рейсы ----
    if (res === 'flights') {
      const type = tableType(query);
      if (!id) {
        if (method === 'GET') {
          const now = samaraNow(), today = dateStr(now);
          await ensureRoutineFlights(store);
          let flights = await cached(store, 'fl:' + type, 0, () => store.listFlights(type, addDays(today, -2)));
          if (query.showDeparted === 'false') {
            flights = flights.filter(f => !['departed', 'early_departed', 'arrived'].includes(f.status));
          }
          flights = flights.map(f => decorate(f, type, now));
          flights.sort((a, b) => (a.scheduledDeparture || '').localeCompare(b.scheduledDeparture || '') || (a.flightNumber || '').localeCompare(b.flightNumber || ''));
          return J(flights);
        }
        if (method === 'POST') {
          const geo = Geo.detect(body.destination, body.iataCode);
          const f = {
            id: Date.now().toString(), flightNumber: body.flightNumber || '', destination: body.destination || '',
            iataCode: body.iataCode || (geo ? geo.iata : ''), country: body.country || (geo ? geo.country : ''),
            airline: body.airline || '', scheduledTime: body.scheduledTime || '',
            scheduledDeparture: body.scheduledDeparture || null, expectedDeparture: body.expectedDeparture || null,
            checkInStart: body.checkInStart || null, checkInEnd: body.checkInEnd || null, checkInCounters: body.checkInCounters || '',
            boardingStart: body.boardingStart || null, boardingEnd: body.boardingEnd || null, boardingGate: body.boardingGate || '',
            baggageBelt: body.baggageBelt || '', status: body.status || 'scheduled',
          };
          await store.upsertFlight(type, f); return J(f, 201);
        }
      } else {
        if (method === 'GET') {
          const f = await store.getFlight(type, id);
          return f ? J(decorate(f, type, samaraNow())) : J({ error: 'Не найден' }, 404);
        }
        if (method === 'PUT') {
          const old = await store.getFlight(type, id); if (!old) return J({ error: 'Не найден' }, 404);
          const f = { ...old, ...body, id: old.id };
          if (body.destination !== undefined || body.iataCode !== undefined) {
            const geo = Geo.detect(f.destination, f.iataCode);
            if (!f.country && geo) f.country = geo.country;
          }
          await store.upsertFlight(type, f); return J(f);
        }
        if (method === 'DELETE') { await store.deleteFlight(type, id); return J(null, 204); }
      }
    }

    if (res === 'old-flights' && method === 'DELETE') {
      const today = todayStr();
      const all = await store.listFlights('departure', '0000-00-00');
      const del = all.filter(f => {
        if (f.scheduledDeparture && f.scheduledDeparture.slice(0, 10) >= today) return false;
        if (f.status === 'departed' || f.status === 'early_departed') return false;
        return true;
      });
      for (const f of del) await store.deleteFlight('departure', f.id);
      return J({ deleted: del.length, kept: all.length - del.length });
    }

    // ---- постоянные (периодические) рейсы ----
    if (res === 'routines') {
      if (!id) {
        if (method === 'GET') { await ensureSeeded(store); return J(await store.listRoutines()); }   // только админка, кэш не нужен
        if (method === 'POST') {
          const r = cleanRoutineInput(body); const err = validateRoutine(r);
          if (err) return J({ error: err }, 400);
          r.id = 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
          await store.upsertRoutine(r); await ensureRoutineFlights(store, true);
          return J(r, 201);
        }
      } else {
        if (method === 'PUT') {
          const old = await store.getRoutine(id); if (!old) return J({ error: 'Не найден' }, 404);
          const r = { ...cleanRoutineInput(body, old), id: old.id }; const err = validateRoutine(r);
          if (err) return J({ error: err }, 400);
          await dropUntouchedGenerated(store, id);
          await store.upsertRoutine(r); await ensureRoutineFlights(store, true);
          return J(r);
        }
        if (method === 'DELETE') {
          await dropUntouchedGenerated(store, id); await store.deleteRoutine(id); return J(null, 204);
        }
      }
    }
    return J({ error: 'Not found' }, 404);
  } catch (e) {
    console.error(e);
    return J({ error: 'Ошибка сервера' }, 500);
  }
}

// ====================== ПЕРЕНОС ДАННЫХ (Neon -> D1) ======================
const BAKU_ID = 'seed-AS-9482';   // этот шаблон по ошибке был в ежедневных — в новую базу не переносим
async function migrate(src, dst, opts = {}) {
  await src.init(); await dst.init();
  if (!opts.force) {
    const done = await dst.getSetting('migrated_from_neon');
    if (done) return { skipped: true, at: done };
  }
  await ensureSeeded(dst);   // сначала обычное заполнение, чтобы позже ничего не «досеялось» поверх перенесённого
  const out = { flights: 0, arrivals: 0, airlines: 0, routines: 0, routinesRemoved: 0, settings: 0 };

  // рейсы (со всеми статусами, выходами, временем регистрации и посадки)
  for (const [type, key] of [['departure', 'flights'], ['arrival', 'arrivals']]) {
    const list = (await src.listFlights(type, '0000-00-00')).filter(f => f.routineId !== BAKU_ID);
    if (list.length) await dst.upsertFlightsMany(type, list);
    out[key] = list.length;
  }
  // авиакомпании (с логотипами)
  const airlines = await src.listAirlines();
  if (airlines.length) await dst.upsertAirlinesMany(airlines);
  out.airlines = airlines.length;
  // постоянные рейсы: копируем и зеркалим (если в Neon что-то удалили — удаляем и тут). Если в Neon шаблонов нет вообще — ничего не трогаем.
  const routines = (await src.listRoutines()).filter(r => r.id !== BAKU_ID);
  if (routines.length) {
    await dst.upsertRoutinesMany(routines);
    const keep = new Set(routines.map(r => r.id));
    for (const r of await dst.listRoutines()) if (!keep.has(r.id)) { await dropUntouchedGenerated(dst, r.id); await dst.deleteRoutine(r.id); out.routinesRemoved++; }
  }
  out.routines = routines.length;
  // настройки
  for (const k of ['airport_status', 'urgent_info']) { const v = await src.getSetting(k); if (v !== null && v !== undefined) { await dst.setSetting(k, v); out.settings++; } }

  await dst.setSetting('migrated_from_neon', new Date().toISOString());
  bust(dst);
  return out;
}

// Необязательная общая «версия данных» (Cloudflare KV): после записи в админке остальные экземпляры сервера
// узнают об этом без обращения к БД и сбрасывают кэш. opts.version = { get(), bump() }.
async function route(req, store, opts) {
  const ver = opts && opts.version, st = stateOf(store);
  if (ver && Date.now() - st.verAt > VER_CHECK_EVERY) {
    st.verAt = Date.now();
    try { const v = await ver.get(); if (st.ver !== undefined && v !== st.ver) bust(store); st.ver = v; } catch (e) { /* без KV работаем по слотам */ }
  }
  const r = await handle(req, store);
  if (ver && req.method !== 'GET' && r.status < 400) { try { st.ver = await ver.bump(); st.verAt = Date.now(); } catch (e) {} }
  return r;
}

module.exports = { route, configure, migrate, bust, samaraNow, parseLocal, dateStr, hhmm, addDays, weekday, routineFromRow, routineRuns, makeFlight, computeStatus, decorate, ensureRoutineFlights, TZ_HOURS };
