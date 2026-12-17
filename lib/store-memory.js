/* Хранилище в памяти — для локальной разработки без БД (npm run dev) и тестов. */
module.exports = function createMemoryStore() {
  const flights = { departure: new Map(), arrival: new Map() };
  const settings = new Map(), airlines = new Map(), routines = new Map();
  const dateOf = f => (f.scheduledDeparture || '').slice(0, 10);
  const clone = x => JSON.parse(JSON.stringify(x));
  return {
    async init() {},
    async listFlights(type, from) { return [...flights[type].values()].filter(f => !f.scheduledDeparture || dateOf(f) >= from).map(clone); },
    async getFlight(type, id) { const f = flights[type].get(id); return f ? clone(f) : null; },
    async upsertFlight(type, f) { flights[type].set(f.id, clone(f)); },
    async insertFlightsIgnore(type, list) { list.forEach(f => { if (!flights[type].has(f.id)) flights[type].set(f.id, clone(f)); }); },
    async upsertFlightsMany(type, list) { list.forEach(f => flights[type].set(f.id, clone(f))); },
    async upsertAirlinesMany(list) { list.forEach(a => airlines.set(a.id, clone(a))); },
    async upsertRoutinesMany(list) { list.forEach(r => routines.set(r.id, clone(r))); },
    async existingIds(type, ids) { return ids.filter(i => flights[type].has(i)); },
    async deleteFlight(type, id) { flights[type].delete(id); },
    async deleteOlderThan(type, ds) { for (const [k, f] of flights[type]) if (f.scheduledDeparture && dateOf(f) < ds) flights[type].delete(k); },
    async getSetting(k) { return settings.has(k) ? settings.get(k) : null; },
    async setSetting(k, v) { settings.set(k, v); },
    async deleteSetting(k) { settings.delete(k); },
    async listAirlines() { return [...airlines.values()].map(clone); },
    async getAirline(id) { return airlines.has(id) ? clone(airlines.get(id)) : null; },
    async upsertAirline(a) { airlines.set(a.id, clone(a)); },
    async deleteAirline(id) { airlines.delete(id); },
    async listRoutines() { return [...routines.values()].map(clone).sort((a, b) => (a.time + a.flightNumber).localeCompare(b.time + b.flightNumber)); },
    async getRoutine(id) { return routines.has(id) ? clone(routines.get(id)) : null; },
    async upsertRoutine(r) { routines.set(r.id, clone(r)); },
    async insertRoutineIgnore(r) { if (!routines.has(r.id)) routines.set(r.id, clone(r)); },
    async deleteRoutine(id) { routines.delete(id); },
  };
};
