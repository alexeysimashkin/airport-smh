// Локальный запуск БЕЗ базы данных и без зависимостей: node scripts/dev.js  (данные хранятся в памяти)
const http = require('http'), fs = require('fs'), path = require('path');
const { route } = require('../lib/core.js');
const store = require('../lib/store-memory.js')();
const PUB = path.join(__dirname, '..', 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.jpg': 'image/jpeg' };
const pages = { '/tablo': 'tablo.html', '/flight': 'flight.html' };

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname.startsWith('/api/')) {
    let raw = ''; for await (const c of req) raw += c;
    let body = {}; try { body = raw ? JSON.parse(raw) : {}; } catch (e) {}
    const r = await route({ method: req.method, path: u.pathname, query: Object.fromEntries(u.searchParams), body }, store);
    res.writeHead(r.status, { 'Content-Type': 'application/json' });
    return res.end(r.status === 204 ? '' : JSON.stringify(r.body));
  }
  let file = path.join(PUB, pages[u.pathname] || (u.pathname === '/' ? 'index.html' : u.pathname));
  if (!file.startsWith(PUB) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(PUB, 'index.html');
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}).listen(process.env.PORT || 3000, () => console.log('SMH dev: http://localhost:' + (process.env.PORT || 3000)));
