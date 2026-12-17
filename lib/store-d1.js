/* Хранилище в Cloudflare D1 (SQLite). db — привязка D1 (env.DB).
   Учтены лимиты D1: не более 100 параметров в запросе, поэтому вставки и IN (...) разбиты на части. */
const { routineFromRow } = require('./core.js');

const T = type => (type === 'arrival' ? 'arrivals' : 'departures');
const dateOf = f => (f && f.scheduledDeparture ? String(f.scheduledDeparture).slice(0, 10) : null);
const chunks = (arr, n) => { const out = []; for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n)); return out; };

const DDL = [
  `CREATE TABLE IF NOT EXISTS departures (id TEXT PRIMARY KEY, d TEXT, data TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS arrivals (id TEXT PRIMARY KEY, d TEXT, data TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_departures_d ON departures(d)`,
  `CREATE INDEX IF NOT EXISTS idx_arrivals_d ON arrivals(d)`,
  `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)`,
  `CREATE TABLE IF NOT EXISTS airlines (id TEXT PRIMARY KEY, data TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS routines (
    id TEXT PRIMARY KEY, type TEXT NOT NULL DEFAULT 'departure', flight_number TEXT NOT NULL,
    destination TEXT NOT NULL, iata_code TEXT NOT NULL DEFAULT '', country TEXT NOT NULL DEFAULT '',
    airline TEXT NOT NULL DEFAULT '', flight_time TEXT NOT NULL, days TEXT NOT NULL DEFAULT '1,2,3,4,5,6,7',
    date_from TEXT, date_to TEXT, active INTEGER NOT NULL DEFAULT 1, created_at TEXT DEFAULT (datetime('now')))`,
];

const ROUTINE_COLS = '(id, type, flight_number, destination, iata_code, country, airline, flight_time, days, date_from, date_to, active)';
const routineParams = r => [r.id, r.type, r.flightNumber, r.destination, r.iataCode || '', r.country || '', r.airline || '', r.time, r.days.join(','), r.dateFrom || null, r.dateTo || null, r.active ? 1 : 0];
const toRoutine = row => routineFromRow({ ...row, active: row.active !== 0 && row.active !== false });

module.exports = function createD1Store(db) {
  const all = async (sql, params = []) => (await db.prepare(sql).bind(...params).all()).results || [];
  const run = async (sql, params = []) => { await db.prepare(sql).bind(...params).run(); };
  let ready = null;

  return {
    init() {
      if (!ready) ready = db.batch(DDL.map(s => db.prepare(s))).catch(e => { ready = null; throw e; });
      return ready;
    },
    // --- рейсы ---
    async listFlights(type, fromDate) {
      return (await all(`SELECT data FROM ${T(type)} WHERE d IS NULL OR d >= ?`, [fromDate])).map(r => JSON.parse(r.data));
    },
    async getFlight(type, id) { const r = await all(`SELECT data FROM ${T(type)} WHERE id = ?`, [id]); return r[0] ? JSON.parse(r[0].data) : null; },
    async upsertFlight(type, f) {
      await run(`INSERT INTO ${T(type)} (id, d, data) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET d = excluded.d, data = excluded.data`, [f.id, dateOf(f), JSON.stringify(f)]);
    },
    async insertFlightsIgnore(type, flights) {
      for (const part of chunks(flights, 30)) {   // 3 параметра на рейс -> 90 (лимит D1: 100)
        const params = []; part.forEach(f => params.push(f.id, dateOf(f), JSON.stringify(f)));
        await run(`INSERT INTO ${T(type)} (id, d, data) VALUES ${part.map(() => '(?, ?, ?)').join(',')} ON CONFLICT(id) DO NOTHING`, params);
      }
    },
    async upsertFlightsMany(type, flights) {
      for (const part of chunks(flights, 30)) {
        const params = []; part.forEach(f => params.push(f.id, dateOf(f), JSON.stringify(f)));
        await run(`INSERT INTO ${T(type)} (id, d, data) VALUES ${part.map(() => '(?, ?, ?)').join(',')} ON CONFLICT(id) DO UPDATE SET d = excluded.d, data = excluded.data`, params);
      }
    },
    async existingIds(type, ids) {
      const out = [];
      for (const part of chunks(ids, 90)) out.push(...(await all(`SELECT id FROM ${T(type)} WHERE id IN (${part.map(() => '?').join(',')})`, part)).map(r => r.id));
      return out;
    },
    async deleteFlight(type, id) { await run(`DELETE FROM ${T(type)} WHERE id = ?`, [id]); },
    async deleteOlderThan(type, ds) { await run(`DELETE FROM ${T(type)} WHERE d < ?`, [ds]); },
    // --- настройки ---
    async getSetting(k) { const r = await all(`SELECT value FROM settings WHERE key = ?`, [k]); return r[0] ? r[0].value : null; },
    async setSetting(k, v) { await run(`INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, [k, v]); },
    async deleteSetting(k) { await run(`DELETE FROM settings WHERE key = ?`, [k]); },
    // --- авиакомпании ---
    async listAirlines() { return (await all(`SELECT data FROM airlines`)).map(r => JSON.parse(r.data)); },
    async getAirline(id) { const r = await all(`SELECT data FROM airlines WHERE id = ?`, [id]); return r[0] ? JSON.parse(r[0].data) : null; },
    async upsertAirline(a) { await run(`INSERT INTO airlines (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data`, [a.id, JSON.stringify(a)]); },
    async upsertAirlinesMany(list) {
      for (const part of chunks(list, 40)) {
        await run(`INSERT INTO airlines (id, data) VALUES ${part.map(() => '(?, ?)').join(',')} ON CONFLICT(id) DO UPDATE SET data = excluded.data`, part.flatMap(a => [a.id, JSON.stringify(a)]));
      }
    },
    async deleteAirline(id) { await run(`DELETE FROM airlines WHERE id = ?`, [id]); },
    // --- постоянные рейсы ---
    async listRoutines() { return (await all(`SELECT * FROM routines ORDER BY flight_time, flight_number`)).map(toRoutine); },
    async getRoutine(id) { const r = await all(`SELECT * FROM routines WHERE id = ?`, [id]); return r[0] ? toRoutine(r[0]) : null; },
    async upsertRoutine(r) {
      await run(`INSERT INTO routines ${ROUTINE_COLS} VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET type=excluded.type, flight_number=excluded.flight_number, destination=excluded.destination,
        iata_code=excluded.iata_code, country=excluded.country, airline=excluded.airline, flight_time=excluded.flight_time,
        days=excluded.days, date_from=excluded.date_from, date_to=excluded.date_to, active=excluded.active`, routineParams(r));
    },
    async insertRoutineIgnore(r) {
      await run(`INSERT INTO routines ${ROUTINE_COLS} VALUES (?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING`, routineParams(r));
    },
    async upsertRoutinesMany(list) {
      for (const part of chunks(list, 8)) {
        await run(`INSERT INTO routines ${ROUTINE_COLS} VALUES ${part.map(() => '(?,?,?,?,?,?,?,?,?,?,?,?)').join(',')}
          ON CONFLICT(id) DO UPDATE SET type=excluded.type, flight_number=excluded.flight_number, destination=excluded.destination,
          iata_code=excluded.iata_code, country=excluded.country, airline=excluded.airline, flight_time=excluded.flight_time,
          days=excluded.days, date_from=excluded.date_from, date_to=excluded.date_to, active=excluded.active`, part.flatMap(routineParams));
      }
    },
    async insertRoutinesIgnore(list) {
      for (const part of chunks(list, 8)) {   // 12 параметров на шаблон -> 96
        await run(`INSERT INTO routines ${ROUTINE_COLS} VALUES ${part.map(() => '(?,?,?,?,?,?,?,?,?,?,?,?)').join(',')} ON CONFLICT(id) DO NOTHING`, part.flatMap(routineParams));
      }
    },
    async deleteRoutine(id) { await run(`DELETE FROM routines WHERE id = ?`, [id]); },
  };
};
