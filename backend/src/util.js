'use strict';

// Dependencias y configuración de zona horaria
const { badRequest } = require('./errors');

const ZONA = 'America/Guayaquil';

// Funciones de fecha y hora local
const hoy = () => new Date().toLocaleDateString('en-CA', { timeZone: ZONA });

const horaActual = () =>
  Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: ZONA, hour: '2-digit', hourCycle: 'h23' }).format(new Date())
  );

// Utilidades numéricas y de formato
const redondear = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

const centavos = (n) => Math.round(Number(n) * 100);

const formatHora = (h) => `${String(h).padStart(2, '0')}:00`;

// Validación y sanitización de entradas
function cuerpo(body) {
  if (body === undefined || body === null) return {};
  if (typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('El cuerpo de la petición debe ser un objeto JSON');
  }
  return body;
}

function parseId(valor, campo = 'id') {
  const n = Number(valor);
  if (!Number.isInteger(n) || n < 1) throw badRequest(`El campo "${campo}" debe ser un entero positivo`);
  return n;
}

function texto(valor, campo, { requerido = false, max = 120 } = {}) {
  if (valor === undefined || valor === null || (typeof valor === 'string' && valor.trim() === '')) {
    if (requerido) throw badRequest(`El campo "${campo}" es obligatorio`);
    return null;
  }
  if (typeof valor !== 'string') throw badRequest(`El campo "${campo}" debe ser texto`);
  const t = valor.trim();
  if (t.length > max) throw badRequest(`El campo "${campo}" no puede superar ${max} caracteres`);
  return t;
}

function numero(valor, campo, { requerido = false, min = -Infinity, max = Infinity } = {}) {
  if (valor === undefined || valor === null || valor === '') {
    if (requerido) throw badRequest(`El campo "${campo}" es obligatorio`);
    return undefined;
  }
  if (typeof valor !== 'number' && typeof valor !== 'string') {
    throw badRequest(`El campo "${campo}" debe ser un número`);
  }
  const n = Number(valor);
  if (!Number.isFinite(n)) throw badRequest(`El campo "${campo}" debe ser un número`);
  if (n < min) throw badRequest(`El campo "${campo}" no puede ser menor que ${min}`);
  if (n > max) throw badRequest(`El campo "${campo}" no puede ser mayor que ${max}`);
  return n;
}

function fecha(valor, campo = 'fecha') {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    throw badRequest(`El campo "${campo}" es obligatorio y debe tener formato AAAA-MM-DD`);
  }
  const d = new Date(`${valor}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== valor) {
    throw badRequest(`El campo "${campo}" no es una fecha válida`);
  }
  return valor;
}

function hora(valor, campo = 'horaInicio') {
  const m = typeof valor === 'string' ? /^(\d{1,2}):00$/.exec(valor.trim()) : null;
  if (!m || Number(m[1]) > 23) {
    throw badRequest(`El campo "${campo}" debe tener formato HH:00 (turnos de 1 hora), por ejemplo "18:00"`);
  }
  return Number(m[1]);
}

function enumerado(valor, campo, permitidos, { requerido = true } = {}) {
  if (valor === undefined || valor === null || valor === '') {
    if (requerido) throw badRequest(`El campo "${campo}" es obligatorio (${permitidos.join(' | ')})`);
    return undefined;
  }
  if (!permitidos.includes(valor)) {
    throw badRequest(`El campo "${campo}" debe ser uno de: ${permitidos.join(', ')}`);
  }
  return valor;
}

function booleanoQuery(valor, campo) {
  if (valor === undefined) return undefined;
  if (valor === 'true') return true;
  if (valor === 'false') return false;
  throw badRequest(`El parámetro "${campo}" debe ser true o false`);
}

// Control de transacciones y manejo de restricciones SQLite
function transaccion(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const resultado = fn();
    db.exec('COMMIT');
    return resultado;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

const esViolacionUnica = (e) => Boolean(e && /UNIQUE constraint failed/i.test(e.message || ''));

// Exportaciones
module.exports = {
  ZONA,
  hoy,
  horaActual,
  redondear,
  centavos,
  formatHora,
  cuerpo,
  parseId,
  texto,
  numero,
  fecha,
  hora,
  enumerado,
  booleanoQuery,
  transaccion,
  esViolacionUnica,
};