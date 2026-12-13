const express = require('express');
const cors = require('cors');
const path = require('path');
const { Pool } = require('@neondatabase/serverless');
const { route } = require('./lib/core.js');
const createSqlStore = require('./lib/store-sql.js');

const app = express();
const MAINTENANCE_MODE = false;

app.use((req, res, next) => {
  if (MAINTENANCE_MODE && !req.path.startsWith('/api/')) {
    return res.sendFile(path.join(__dirname, 'public', 'maintenance.html'));
  }
  next();
});

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public'), {
  etag: true,
  setHeaders: (res, file) => { if (/\.(html|js|css)$/.test(file)) res.setHeader('Cache-Control', 'no-cache'); }
}));

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const store = createSqlStore(async (sql, params = []) => (await pool.query(sql, params)).rows);

// Вся логика API (рейсы, постоянные рейсы, авиакомпании, настройки) — в lib/core.js
app.all('/api/*', async (req, res) => {
  const r = await route({ method: req.method, path: req.path, query: req.query, body: req.body || {} }, store);
  if (r.status === 204) return res.status(204).send();
  res.status(r.status).json(r.body);
});

// Страницы сайта
const pages = { '/tablo': 'tablo.html', '/flight': 'flight.html' };
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', pages[req.path] || 'index.html'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log('Симашкино OK'));
module.exports = app;
