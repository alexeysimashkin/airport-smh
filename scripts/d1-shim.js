// Имитация привязки Cloudflare D1 на встроенном node:sqlite — чтобы проверять D1-хранилище без Cloudflare.
const { DatabaseSync } = require('node:sqlite');
function createFakeD1() {
  const sql = new DatabaseSync(':memory:');
  const db = {
    prepare(s) {
      let p = [];   // как в настоящей D1: запрос компилируется в момент выполнения
      return {
        bind(...a) { if (a.length > 100) throw new Error('D1: больше 100 параметров в запросе (' + a.length + ')'); p = a; return this; },
        async all() { return { results: sql.prepare(s).all(...p).map(r => ({ ...r })) }; },
        async run() { sql.prepare(s).run(...p); return {}; },
      };
    },
    async batch(list) { for (const s of list) await s.run(); return []; },
  };
  return db;
}
module.exports = () => require('../lib/store-d1.js')(createFakeD1());
module.exports.createFakeD1 = createFakeD1;
