/* Хранилище в PostgreSQL (Neon). q(sql, params) -> Promise<rows[]> */
const { routineFromRow } = require('./core.js');

const T = type => (type === 'arrival' ? 'arrivals' : 'departures');

module.exports = function createSqlStore(q) {
  let ready = null;
  const dateOf = "left(data->>'scheduledDeparture', 10)";
  return {
    init() {
      if (!ready) ready = (async () => {
        await q(`CREATE TABLE IF NOT EXISTS departures (id TEXT PRIMARY KEY, data JSONB NOT NULL)`);
        await q(`CREATE TABLE IF NOT EXISTS arrivals (id TEXT PRIMARY KEY, data JSONB NOT NULL)`);
        await q(`CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)`);
        await q(`CREATE TABLE IF NOT EXISTS airlines (id TEXT PRIMARY KEY, data JSONB NOT NULL)`);
        await q(`CREATE TABLE IF NOT EXISTS routines (
          id TEXT PRIMARY KEY, type TEXT NOT NULL DEFAULT 'departure', flight_number TEXT NOT NULL,
          destination TEXT NOT NULL, iata_code TEXT NOT NULL DEFAULT '', country TEXT NOT NULL DEFAULT '',
          airline TEXT NOT NULL DEFAULT '', flight_time TEXT NOT NULL, days TEXT NOT NULL DEFAULT '1,2,3,4,5,6,7',
          date_from TEXT, date_to TEXT, active BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
      })().catch(e => { ready = null; throw e; });
      return ready;
    },
    // --- рейсы ---
    async listFlights(type, fromDate) {
      const r = await q(`SELECT data FROM ${T(type)} WHERE ${dateOf} >= $1 OR data->>'scheduledDeparture' IS NULL`, [fromDate]);
      return r.map(x => x.data);
    },
    async getFlight(type, id) { const r = await q(`SELECT data FROM ${T(type)} WHERE id = $1`, [id]); return r[0] ? r[0].data : null; },
    async upsertFlight(type, f) {
      await q(`INSERT INTO ${T(type)} (id, data) VALUES ($1, $2::jsonb) ON CONFLICT (id) DO UPDATE SET data = $2::jsonb`, [f.id, JSON.stringify(f)]);
    },
    async insertFlightsIgnore(type, flights) {
      for (let i = 0; i < flights.length; i += 40) {
        const chunk = flights.slice(i, i + 40), params = [];
        const values = chunk.map((f, k) => { params.push(f.id, JSON.stringify(f)); return `($${k * 2 + 1}, $${k * 2 + 2}::jsonb)`; });
        await q(`INSERT INTO ${T(type)} (id, data) VALUES ${values.join(',')} ON CONFLICT (id) DO NOTHING`, params);
      }
    },
    async existingIds(type, ids) {
      if (!ids.length) return [];
      const params = ids, ph = ids.map((_, i) => `$${i + 1}`).join(',');
      const r = await q(`SELECT id FROM ${T(type)} WHERE id IN (${ph})`, params);
      return r.map(x => x.id);
    },
    async deleteFlight(type, id) { await q(`DELETE FROM ${T(type)} WHERE id = $1`, [id]); },
    async deleteOlderThan(type, ds) { await q(`DELETE FROM ${T(type)} WHERE ${dateOf} < $1`, [ds]); },
    // --- настройки ---
    async getSetting(k) { const r = await q(`SELECT value FROM settings WHERE key = $1`, [k]); return r[0] ? r[0].value : null; },
    async setSetting(k, v) { await q(`INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = $2`, [k, v]); },
    async deleteSetting(k) { await q(`DELETE FROM settings WHERE key = $1`, [k]); },
    // --- авиакомпании ---
    async listAirlines() { return (await q(`SELECT data FROM airlines`)).map(x => x.data); },
    async getAirline(id) { const r = await q(`SELECT data FROM airlines WHERE id = $1`, [id]); return r[0] ? r[0].data : null; },
    async upsertAirline(a) { await q(`INSERT INTO airlines (id, data) VALUES ($1, $2::jsonb) ON CONFLICT (id) DO UPDATE SET data = $2::jsonb`, [a.id, JSON.stringify(a)]); },
    async deleteAirline(id) { await q(`DELETE FROM airlines WHERE id = $1`, [id]); },
    // --- постоянные рейсы ---
    async listRoutines() { return (await q(`SELECT * FROM routines ORDER BY flight_time, flight_number`)).map(routineFromRow); },
    async getRoutine(id) { const r = await q(`SELECT * FROM routines WHERE id = $1`, [id]); return r[0] ? routineFromRow(r[0]) : null; },
    async upsertRoutine(r) {
      await q(`INSERT INTO routines (id, type, flight_number, destination, iata_code, country, airline, flight_time, days, date_from, date_to, active)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
               ON CONFLICT (id) DO UPDATE SET type=$2, flight_number=$3, destination=$4, iata_code=$5, country=$6, airline=$7,
               flight_time=$8, days=$9, date_from=$10, date_to=$11, active=$12`,
        [r.id, r.type, r.flightNumber, r.destination, r.iataCode, r.country, r.airline, r.time, r.days.join(','), r.dateFrom, r.dateTo, r.active]);
    },
    async insertRoutineIgnore(r) {
      await q(`INSERT INTO routines (id, type, flight_number, destination, iata_code, country, airline, flight_time, days, date_from, date_to, active)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT (id) DO NOTHING`,
        [r.id, r.type, r.flightNumber, r.destination, r.iataCode, r.country, r.airline, r.time, r.days.join(','), r.dateFrom, r.dateTo, r.active]);
    },
    async insertRoutinesIgnore(list) {
      for (let i = 0; i < list.length; i += 20) {
        const part = list.slice(i, i + 20), params = [];
        const values = part.map((r, k) => { params.push(r.id, r.type, r.flightNumber, r.destination, r.iataCode, r.country, r.airline, r.time, r.days.join(','), r.dateFrom, r.dateTo, r.active); const b = k * 12; return '(' + Array.from({ length: 12 }, (_, j) => '$' + (b + j + 1)).join(',') + ')'; });
        await q(`INSERT INTO routines (id, type, flight_number, destination, iata_code, country, airline, flight_time, days, date_from, date_to, active) VALUES ${values.join(',')} ON CONFLICT (id) DO NOTHING`, params);
      }
    },
    async deleteRoutine(id) { await q(`DELETE FROM routines WHERE id = $1`, [id]); },
  };
};
