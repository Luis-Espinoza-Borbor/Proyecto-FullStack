'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS usuarios (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre        TEXT    NOT NULL,
  correo        TEXT    NOT NULL UNIQUE,
  password_hash TEXT    NOT NULL,
  rol           TEXT    NOT NULL CHECK (rol IN ('admin', 'recepcionista')),
  activo        INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0, 1)),
  creado_en     TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sesiones (
  token      TEXT    PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
  creado_en  TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS canchas (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre      TEXT    NOT NULL UNIQUE,
  descripcion TEXT,
  tarifa_hora REAL    NOT NULL CHECK (tarifa_hora >= 0),
  activa      INTEGER NOT NULL DEFAULT 1 CHECK (activa IN (0, 1))
);

CREATE TABLE IF NOT EXISTS bloqueos_cancha (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  cancha_id   INTEGER NOT NULL REFERENCES canchas (id) ON DELETE CASCADE,
  fecha       TEXT    NOT NULL,                       -- AAAA-MM-DD
  hora_inicio INTEGER NOT NULL CHECK (hora_inicio BETWEEN 0 AND 23),
  hora_fin    INTEGER NOT NULL CHECK (hora_fin BETWEEN 1 AND 24 AND hora_fin > hora_inicio),
  motivo      TEXT    NOT NULL,
  creado_en   TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS ix_bloqueos_cancha_fecha ON bloqueos_cancha (cancha_id, fecha);

CREATE TABLE IF NOT EXISTS clientes (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre        TEXT NOT NULL,
  telefono      TEXT NOT NULL UNIQUE,
  correo        TEXT,
  cedula        TEXT,
  direccion     TEXT,
  observaciones TEXT,
  creado_en     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS reservas (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  cliente_id  INTEGER NOT NULL REFERENCES clientes (id),
  cancha_id   INTEGER NOT NULL REFERENCES canchas (id),
  fecha       TEXT    NOT NULL,                       -- AAAA-MM-DD
  hora_inicio INTEGER NOT NULL CHECK (hora_inicio BETWEEN 0 AND 23),
  valor_total REAL    NOT NULL CHECK (valor_total >= 0),
  estado      TEXT    NOT NULL DEFAULT 'reservado' CHECK (estado IN ('reservado', 'pagado', 'cancelado', 'no_asistio')),
  creado_en   TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Garantía a nivel de base de datos contra la "doble reserva":
-- una cancha no puede tener dos reservas activas en la misma fecha y hora.
CREATE UNIQUE INDEX IF NOT EXISTS ux_reservas_turno
  ON reservas (cancha_id, fecha, hora_inicio)
  WHERE estado <> 'cancelado';

CREATE INDEX IF NOT EXISTS ix_reservas_fecha ON reservas (fecha);

CREATE TABLE IF NOT EXISTS pagos (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  reserva_id INTEGER NOT NULL REFERENCES reservas (id),
  monto      REAL    NOT NULL CHECK (monto > 0),
  tipo       TEXT    NOT NULL CHECK (tipo IN ('abono', 'saldo')),
  metodo     TEXT    NOT NULL CHECK (metodo IN ('efectivo', 'transferencia')),
  referencia TEXT,
  fecha_pago TEXT    NOT NULL                          -- AAAA-MM-DD
);

CREATE INDEX IF NOT EXISTS ix_pagos_reserva ON pagos (reserva_id);
CREATE INDEX IF NOT EXISTS ix_pagos_fecha ON pagos (fecha_pago);

CREATE TABLE IF NOT EXISTS configuracion (
  clave TEXT PRIMARY KEY,
  valor TEXT NOT NULL
);
`;

const CONFIG_POR_DEFECTO = {
  nombre_complejo: 'CanchaPro Guayaquil',
  ciudad: 'Guayaquil, Ecuador',
  direccion: '',
  hora_apertura: '08:00',
  hora_cierre: '23:00',
  tarifa_hora: '30',
  anticipo_minimo: '10',
  avisos_reservas: 'true',
};

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

/**
 * Abre (y si hace falta crea) la base de datos SQLite.
 * @param {string} archivo ruta del archivo o ':memory:' (útil en pruebas)
 */
function openDb(archivo = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'canchapro.db')) {
  if (archivo !== ':memory:') fs.mkdirSync(path.dirname(archivo), { recursive: true });
  const db = new DatabaseSync(archivo);
  db.exec('PRAGMA foreign_keys = ON;');
  if (archivo !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
  db.exec(SCHEMA);

  const insertarCfg = db.prepare('INSERT OR IGNORE INTO configuracion (clave, valor) VALUES (?, ?)');
  for (const [clave, valor] of Object.entries(CONFIG_POR_DEFECTO)) insertarCfg.run(clave, valor);

  const insertarUser = db.prepare(
    'INSERT OR IGNORE INTO usuarios (nombre, correo, password_hash, rol) VALUES (?, ?, ?, ?)'
  );
  insertarUser.run('Administrador CanchaPro', 'admin@canchapro.ec', hashPassword('admin123'), 'admin');
  insertarUser.run('Recepción CanchaPro', 'recepcion@canchapro.ec', hashPassword('recep123'), 'recepcionista');

  return db;
}

module.exports = { openDb, hashPassword };