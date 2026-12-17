const assert = require('assert');
const core = require('../lib/core.js');
const mem = process.env.STORE === 'd1' ? require('./d1-shim.js') : require('../lib/store-memory.js');   // STORE=d1 — проверка D1-хранилища на SQLite
const call = (s, method, path, body, query) => core.route({ method, path, body: body || {}, query: query || {} }, s);

(async () => {
  // 1. Время: самарское = UTC+4, не зависит от пояса машины
  const real = Date.now;
  Date.now = () => Date.parse('2026-12-12T21:30:00Z');          // 01:30 13 декабря по Самаре
  assert.strictEqual(core.dateStr(core.samaraNow()), '2026-12-13');
  assert.strictEqual(core.hhmm(core.samaraNow()), '01:30');
  assert.strictEqual(core.weekday('2026-12-13'), 7);             // воскресенье
  assert.strictEqual(core.weekday('2026-12-14'), 1);             // понедельник

  // 2. Засев: ежедневные рейсы попали в БД из seed, генерация на 3 дня
  let s = mem(); await s.init();
  let r = await call(s, 'GET', '/api/flights');
  const routines = await s.listRoutines();
  assert.strictEqual(routines.length, 44, 'seed routines ' + routines.length);
  assert.ok(!routines.some(r => r.destination === 'Баку'), 'Баку не в ежедневных');
  assert.strictEqual(r.body.length, routines.length * 3);
  assert.ok(r.body.every(f => f.country), 'у всех есть страна');
  assert.strictEqual(r.body.find(f => f.destination === 'Сухум').country, 'Абхазия');

  // 3. Повторный засев не происходит, даже если удалить все шаблоны
  for (const x of routines) await call(s, 'DELETE', '/api/routines/' + x.id);
  assert.strictEqual((await s.listRoutines()).length, 0);
  await call(s, 'GET', '/api/routines');
  assert.strictEqual((await s.listRoutines()).length, 0, 'не пересевается');

  // 4. Периодичность: пн/ср/пт, с 14.12 по 16.12 -> на 13..15.12 (сегодня+2) попадут только 14 и 15?  14=пн, 15=вт, 16=ср
  Date.now = () => Date.parse('2026-12-13T08:00:00Z');            // 13.12 12:00 Самара
  core.ensureRoutineFlights && (await core.ensureRoutineFlights(s, true));
  let c = await call(s, 'POST', '/api/routines', { flightNumber: 'TS-1', destination: 'Казань', time: '10:15', days: [1, 3, 5], dateFrom: '2026-12-14', dateTo: '2026-12-16', airline: 'Test' });
  assert.strictEqual(c.status, 201); assert.strictEqual(c.body.country, 'Россия'); assert.strictEqual(c.body.iataCode, 'KZN');
  let fl = (await call(s, 'GET', '/api/flights')).body.filter(f => f.flightNumber === 'TS-1');
  assert.deepStrictEqual(fl.map(f => f.flightDate), ['2026-12-14', '2026-12-16'].filter(d => d <= '2026-12-15'));   // 14 (пн) да, 15 (вт) нет, 16 вне окна генерации
  // через сутки добавится среда 16.12
  Date.now = () => Date.parse('2026-12-14T08:00:00Z'); 
  await core.ensureRoutineFlights(s, true);
  fl = (await call(s, 'GET', '/api/flights')).body.filter(f => f.flightNumber === 'TS-1');
  assert.deepStrictEqual(fl.map(f => f.flightDate), ['2026-12-14', '2026-12-16']);
  assert.strictEqual(fl[0].scheduledDeparture, '2026-12-14T10:15:00');

  // 5. Редактирование шаблона пересоздаёт нетронутые рейсы, тронутые сохраняет
  await call(s, 'PUT', '/api/flights/' + fl[1].id, { boardingGate: '7' });
  await call(s, 'PUT', '/api/routines/' + c.body.id, { time: '11:00' });
  fl = (await call(s, 'GET', '/api/flights')).body.filter(f => f.flightNumber === 'TS-1');
  assert.strictEqual(fl.find(f => f.flightDate === '2026-12-14').scheduledTime, '11:00');
  assert.strictEqual(fl.find(f => f.flightDate === '2026-12-16').boardingGate, '7');

  // 6. Валидация
  assert.strictEqual((await call(s, 'POST', '/api/routines', { flightNumber: 'X', destination: 'Y', time: '10:00', days: [] })).status, 400);
  assert.strictEqual((await call(s, 'POST', '/api/routines', { flightNumber: 'X', destination: 'Y', time: '10:00', dateFrom: '2026-12-10', dateTo: '2026-12-01' })).status, 400);

  // 7. Статусы: задержка + посадка, автоматический вылет через час
  Date.now = () => Date.parse('2026-12-14T13:35:00Z');            // 17:35 Самара
  const mk = (o) => core.decorate({ status: 'scheduled', scheduledDeparture: '2026-12-14T17:00:00', ...o }, 'departure', core.samaraNow());
  assert.strictEqual(mk({ expectedDeparture: '2026-12-14T17:10:00', boardingEnd: '2026-12-14T17:00:00' }).statusText, 'Задержан до 17:10. Посадка закончена');
  assert.strictEqual(mk({ checkInStart: '2026-12-14T16:00:00', checkInEnd: '2026-12-14T18:00:00', checkInCounters: '79, 80' }).statusSub, 'Стойки 79, 80');
  assert.strictEqual(mk({ scheduledDeparture: '2026-12-14T16:00:00' }).statusText, 'По расписанию');   // сам НЕ становится «Вылетел»
  assert.strictEqual(mk({ scheduledDeparture: '2026-12-13T09:00:00' }).statusText, 'По расписанию');
  assert.strictEqual(mk({ status: 'departed', scheduledDeparture: '2026-12-14T16:00:00' }).statusText, 'Вылетел в 16:00');
  assert.strictEqual(mk({ status: 'cancelled' }).statusText, 'Отменён');
  const arr = core.decorate({ status: 'scheduled', scheduledDeparture: '2026-12-14T19:05:00', expectedDeparture: '2026-12-14T19:20:00' }, 'arrival', core.samaraNow());
  assert.strictEqual(arr.statusText, 'Ожидается в 19:20');
  const past = core.decorate({ status: 'scheduled', scheduledDeparture: '2026-12-14T10:00:00' }, 'arrival', core.samaraNow());
  assert.strictEqual(past.statusText, 'По расписанию');   // прилёт тоже не ставится автоматически

  // 9. Миграция: Баку, уже попавший в БД, удаляется один раз
  const s2 = mem(); await s2.init();
  await s2.setSetting('routines_seeded', '1');
  await s2.insertRoutineIgnore({ id: 'seed-AS-9482', type: 'departure', flightNumber: 'AS-9482', destination: 'Баку', iataCode: 'GYD', country: '', airline: 'ASO', time: '00:40', days: [1,2,3,4,5,6,7], dateFrom: null, dateTo: null, active: true });
  await call(s2, 'GET', '/api/routines');
  assert.strictEqual((await s2.listRoutines()).length, 0);

  // 8. Страны
  const Geo = require('../public/geo.js');
  assert.strictEqual(Geo.detect('стамбул').country, 'Турция');
  assert.strictEqual(Geo.detect('Ереван').country, 'Армения');
  assert.strictEqual(Geo.detect('Неизвестноград'), null);
  assert.strictEqual(Geo.detect('', 'DXB').country, 'ОАЭ');

  // 10. Нагрузка на БД: сутки, 3 «изолята» Cloudflare, посетители держат страницы открытыми (опрос раз в 3 минуты, у каждого своя фаза)
  const base = mem(); const stamps = [];
  const counted = new Proxy(base, { get(o, k) { const v = o[k]; return typeof v === 'function' && k !== 'init' ? (...a) => { stamps.push(Date.now()); return v.apply(o, a); } : v; } });
  const iso = [new Proxy(counted, {}), new Proxy(counted, {}), new Proxy(counted, {})];
  const t0 = Date.parse('2026-12-14T00:00:00Z');
  Date.now = () => t0; await counted.init();
  for (let m = 0; m < 24 * 60; m++) {
    Date.now = () => t0 + m * 60000;
    for (let i = 0; i < 3; i++) if ((m + i) % 3 === 0) for (const p of ['/api/flights', '/api/airport-status', '/api/urgent', '/api/airlines']) await call(iso[i], 'GET', p);
  }
  const awake = new Set(); stamps.forEach(ts => { for (let k = 0; k < 5; k++) awake.add(Math.floor(ts / 60000) + k); });
  const hours = awake.size / 60;
  console.log(`База бодрствует ~${hours.toFixed(1)} ч в сутки (3 сервера, круглосуточно) → ~${(hours * 30 * 0.25).toFixed(0)} CU-часов в месяц (лимит 100)`);
  assert.ok(hours * 30 * 0.25 < 75, 'слишком много CU-часов');

  // 11. Запись из админки видна сразу на том же сервере
  Date.now = () => t0 + 600 * 60000 + 7 * 1000;
  const first = (await call(iso[0], 'GET', '/api/flights')).body[0];
  await call(iso[0], 'PUT', '/api/flights/' + first.id, { status: 'cancelled' });
  assert.strictEqual((await call(iso[0], 'GET', '/api/flights')).body.find(f => f.id === first.id).statusText, 'Отменён');

  // 12. С KV-версией другой сервер узнаёт об изменении без ожидания слота; без KV — по слоту
  let kvVal = '0'; const ver = { get: async () => kvVal, bump: async () => (kvVal = String(Date.now())) };
  const shared = mem(); await shared.init();
  const A = new Proxy(shared, {}), Bz = new Proxy(shared, {});
  Date.now = () => t0 + 100 * 60000;
  await call(A, 'GET', '/api/flights', null, null); const kvFl = (await core.route({ method: 'GET', path: '/api/flights', query: {}, body: {} }, Bz, { version: ver })).body[0];
  await core.route({ method: 'PUT', path: '/api/flights/' + kvFl.id, query: {}, body: { status: 'cancelled' } }, A, { version: ver });
  Date.now = () => t0 + 100 * 60000 + 30000;   // через 30 с (< слота): сервер B должен уже видеть отмену
  const seen = (await core.route({ method: 'GET', path: '/api/flights', query: {}, body: {} }, Bz, { version: ver })).body.find(f => f.id === kvFl.id).statusText;
  assert.strictEqual(seen, 'Отменён', 'KV: другой сервер не увидел изменение');

  // 13. Перенос Neon -> D1 (src — «Neon», dst — D1 на SQLite): рейсы со статусами, логотипы, шаблоны, настройки; Баку не переносится
  {
    const D1 = require('./d1-shim.js'); const srcStore = mem(), dst = D1();
    Date.now = () => Date.parse('2026-12-14T08:00:00Z');
    await srcStore.init(); await dst.init();
    // «Neon»: стандартный засев, потом пользователь внёс свои данные
    await call(srcStore, 'GET', '/api/flights');
    const manual = (await call(srcStore, 'POST', '/api/flights', { flightNumber: 'MY-1', destination: 'Самара', iataCode: 'KUF', airline: 'MyAir', scheduledDeparture: '2026-12-14T15:00:00', boardingGate: '3' })).body;
    const gen = (await call(srcStore, 'GET', '/api/flights')).body.find(f => f.routineId);
    await call(srcStore, 'PUT', '/api/flights/' + gen.id, { status: 'cancelled', boardingGate: '9' });
    await call(srcStore, 'POST', '/api/airlines', { name: 'MyAir', logo: 'https://example.com/logo.png' });
    await call(srcStore, 'POST', '/api/airport-status', { status: 'closed' });
    await call(srcStore, 'POST', '/api/routines', { flightNumber: 'USR-1', destination: 'Казань', time: '09:00', days: [2, 4] });
    const gone = (await srcStore.listRoutines()).find(r => r.flightNumber === 'UT-478'); await call(srcStore, 'DELETE', '/api/routines/' + gone.id);
    await srcStore.insertRoutineIgnore({ id: 'seed-AS-9482', type: 'departure', flightNumber: 'AS-9482', destination: 'Баку', iataCode: 'GYD', country: '', airline: 'ASO', time: '00:40', days: [1,2,3,4,5,6,7], dateFrom: null, dateTo: null, active: true });
    // D1: пользователь уже открыл сайт — рейсы из шаблонов созданы
    await call(dst, 'GET', '/api/flights');
    const res = await core.migrate(srcStore, dst);
    assert.ok(res.flights > 100 && res.airlines === 1 && res.settings === 1, JSON.stringify(res));
    const got = (await call(dst, 'GET', '/api/flights')).body;
    assert.strictEqual(got.find(f => f.id === manual.id).boardingGate, '3', 'ручной рейс не перенёсся');
    assert.strictEqual(got.find(f => f.id === gen.id).statusText, 'Отменён', 'статус не перенёсся');
    assert.strictEqual(got.find(f => f.id === gen.id).boardingGate, '9');
    assert.strictEqual((await call(dst, 'GET', '/api/airlines')).body[0].logo, 'https://example.com/logo.png');
    assert.strictEqual((await call(dst, 'GET', '/api/airport-status')).body.status, 'closed');
    const rr = await dst.listRoutines();
    assert.ok(rr.some(r => r.flightNumber === 'USR-1' && r.days.join() === '2,4'), 'пользовательский шаблон не перенёсся');
    assert.ok(!rr.some(r => r.flightNumber === 'UT-478'), 'удалённый в Neon шаблон остался');
    assert.ok(!rr.some(r => r.destination === 'Баку') && !got.some(f => f.destination === 'Баку'), 'Баку попал в D1');
    // повторный запуск не выполняется без force
    assert.ok((await core.migrate(srcStore, dst)).skipped, 'повторный перенос выполнился');
    // если в «Neon» пусто — D1 не стирается
    const emptyD1 = D1(); await emptyD1.init(); await call(emptyD1, 'GET', '/api/flights'); const before = (await emptyD1.listRoutines()).length;
    await core.migrate(mem(), emptyD1); assert.strictEqual((await emptyD1.listRoutines()).length, before, 'пустой источник стёр шаблоны');
    console.log('Перенос Neon → D1 проверен:', JSON.stringify(res));
  }

  Date.now = real;
  console.log('Все проверки пройдены ✔  (шаблонов в seed: ' + routines.length + ')');
})().catch(e => { console.error('ПРОВАЛ:', e); process.exit(1); });
