-- Схема для Cloudflare D1 (SQLite). Приложение создаёт её само при первом запросе; файл — для справки/ручного запуска.
CREATE TABLE IF NOT EXISTS departures (id TEXT PRIMARY KEY, d TEXT, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS arrivals (id TEXT PRIMARY KEY, d TEXT, data TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_departures_d ON departures(d);
CREATE INDEX IF NOT EXISTS idx_arrivals_d ON arrivals(d);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS airlines (id TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS routines (
  id TEXT PRIMARY KEY, type TEXT NOT NULL DEFAULT 'departure', flight_number TEXT NOT NULL,
  destination TEXT NOT NULL, iata_code TEXT NOT NULL DEFAULT '', country TEXT NOT NULL DEFAULT '',
  airline TEXT NOT NULL DEFAULT '', flight_time TEXT NOT NULL, days TEXT NOT NULL DEFAULT '1,2,3,4,5,6,7',
  date_from TEXT, date_to TEXT, active INTEGER NOT NULL DEFAULT 1, created_at TEXT DEFAULT (datetime('now')));
