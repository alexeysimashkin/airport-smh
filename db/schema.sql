-- Схема БД (Neon / PostgreSQL). Приложение создаёт таблицы само (CREATE TABLE IF NOT EXISTS),
-- этот файл — для справки или ручного запуска в SQL Editor.

CREATE TABLE IF NOT EXISTS departures (id TEXT PRIMARY KEY, data JSONB NOT NULL);
CREATE TABLE IF NOT EXISTS arrivals   (id TEXT PRIMARY KEY, data JSONB NOT NULL);
CREATE TABLE IF NOT EXISTS settings   (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS airlines   (id TEXT PRIMARY KEY, data JSONB NOT NULL);

-- Постоянные (периодические) рейсы. Из них автоматически создаются рейсы на сегодня и 2 следующих дня.
CREATE TABLE IF NOT EXISTS routines (
  id            TEXT PRIMARY KEY,
  type          TEXT NOT NULL DEFAULT 'departure',   -- 'departure' | 'arrival'
  flight_number TEXT NOT NULL,
  destination   TEXT NOT NULL,                       -- город
  iata_code     TEXT NOT NULL DEFAULT '',
  country       TEXT NOT NULL DEFAULT '',
  airline       TEXT NOT NULL DEFAULT '',
  flight_time   TEXT NOT NULL,                       -- 'HH:MM' по Самаре (UTC+4)
  days          TEXT NOT NULL DEFAULT '1,2,3,4,5,6,7', -- дни недели: 1 = Пн ... 7 = Вс
  date_from     TEXT,                                -- 'YYYY-MM-DD' или NULL (с начала)
  date_to       TEXT,                                -- 'YYYY-MM-DD' или NULL (бессрочно)
  active        BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
