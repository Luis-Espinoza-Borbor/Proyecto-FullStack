'use strict';

// Dependencias y utilidades
const { notFound, conflict, badRequest } = require('../errors');
const {
  cuerpo,
  texto,
  numero,
  fecha,
  hora,
  formatHora,
  booleanoQuery,
  esViolacionUnica,
  redondear,
  transaccion,
} = require('../util');
const configuracion = require('./configuracion');

// Formateo de datos de cancha y bloqueo
const mapear = (c) => ({
  id: c.id,
  nombre: c.nombre,
  descripcion: c.descripcion,
  tarifaHora: redondear(c.tarifa_hora),
  activa: c.activa === 1,
});

const mapearBloqueo = (b) => ({
  id: b.id,
  canchaId: b.cancha_id,
  fecha: b.fecha,
  horaInicio: formatHora(b.hora_inicio),
  horaFin: formatHora(b.hora_fin),
  motivo: b.motivo,
});

// Listado y consulta de canchas
function listar(db, query = {}) {
  const activa = booleanoQuery(query.activa, 'activa');
  const filas =
    activa === undefined
      ? db.prepare('SELECT * FROM canchas ORDER BY id').all()
      : db.prepare('SELECT * FROM canchas WHERE activa = ? ORDER BY id').all(activa ? 1 : 0);
  return filas.map(mapear);
}

function obtener(db, id) {
  const fila = db.prepare('SELECT * FROM canchas WHERE id = ?').get(id);
  if (!fila) throw notFound('Cancha no encontrada');
  return mapear(fila);
}

// Creación de cancha
function crear(db, body) {
  body = cuerpo(body);
  const nombre = texto(body.nombre, 'nombre', { requerido: true, max: 60 });
  const descripcion = texto(body.descripcion, 'descripcion', { max: 200 });
  const tarifa = numero(body.tarifaHora, 'tarifaHora', { min: 0 }) ?? configuracion.leerPlano(db).tarifaHora;
  if (body.activa !== undefined && typeof body.activa !== 'boolean') {
    throw badRequest('El campo "activa" debe ser true o false');
  }
  const activa = body.activa === false ? 0 : 1;

  try {
    const info = db
      .prepare('INSERT INTO canchas (nombre, descripcion, tarifa_hora, activa) VALUES (?, ?, ?, ?)')
      .run(nombre, descripcion, tarifa, activa);
    return obtener(db, Number(info.lastInsertRowid));
  } catch (e) {
    if (esViolacionUnica(e)) throw conflict(`Ya existe una cancha llamada "${nombre}"`);
    throw e;
  }
}

// Actualización de cancha
function actualizar(db, id, body) {
  body = cuerpo(body);
  const actual = db.prepare('SELECT * FROM canchas WHERE id = ?').get(id);
  if (!actual) throw notFound('Cancha no encontrada');

  const nombre = body.nombre !== undefined ? texto(body.nombre, 'nombre', { requerido: true, max: 60 }) : actual.nombre;
  const descripcion =
    body.descripcion !== undefined ? texto(body.descripcion, 'descripcion', { max: 200 }) : actual.descripcion;
  const tarifa =
    body.tarifaHora !== undefined ? numero(body.tarifaHora, 'tarifaHora', { requerido: true, min: 0 }) : actual.tarifa_hora;

  let activa = actual.activa;
  if (body.activa !== undefined) {
    if (typeof body.activa !== 'boolean') throw badRequest('El campo "activa" debe ser true o false');
    activa = body.activa ? 1 : 0;
  }

  try {
    db.prepare('UPDATE canchas SET nombre = ?, descripcion = ?, tarifa_hora = ?, activa = ? WHERE id = ?').run(
      nombre,
      descripcion,
      tarifa,
      activa,
      id
    );
    return obtener(db, id);
  } catch (e) {
    if (esViolacionUnica(e)) throw conflict(`Ya existe una cancha llamada "${nombre}"`);
    throw e;
  }
}

// Eliminación de cancha
function eliminar(db, id) {
  const actual = db.prepare('SELECT * FROM canchas WHERE id = ?').get(id);
  if (!actual) throw notFound('Cancha no encontrada');

  const activas = db
    .prepare("SELECT COUNT(*) AS n FROM reservas WHERE cancha_id = ? AND estado IN ('reservado', 'pagado')")
    .get(id);
  if (activas.n > 0) {
    throw conflict('No se puede eliminar la cancha porque tiene reservas activas o pagadas; desactívala en su lugar');
  }

  const historial = db.prepare('SELECT COUNT(*) AS n FROM reservas WHERE cancha_id = ?').get(id);
  if (historial.n > 0) {
    throw conflict('No se puede eliminar la cancha porque tiene historial de reservas; desactívala en su lugar');
  }

  db.prepare('DELETE FROM canchas WHERE id = ?').run(id);
  return { eliminada: true, id };
}

// Gestión de bloqueos de horario
function crearBloqueo(db, canchaId, body) {
  body = cuerpo(body);
  const f = fecha(body.fecha);
  const hInicio = hora(body.horaInicio, 'horaInicio');
  const hFin = body.horaFin !== undefined ? hora(body.horaFin, 'horaFin') : hInicio + 1;
  const motivo = texto(body.motivo, 'motivo', { requerido: true, max: 160 });

  if (hFin <= hInicio) throw badRequest('La "horaFin" debe ser mayor a "horaInicio"');

  return transaccion(db, () => {
    const cancha = db.prepare('SELECT id, nombre FROM canchas WHERE id = ?').get(canchaId);
    if (!cancha) throw notFound('Cancha no encontrada');

    const cfg = configuracion.leerPlano(db);
    if (hInicio < cfg.apertura || hFin > cfg.cierre) {
      throw badRequest(`El bloqueo debe estar dentro del horario de atención (${formatHora(cfg.apertura)} a ${formatHora(cfg.cierre)})`);
    }

    const cruceReserva = db
      .prepare(
        `SELECT hora_inicio FROM reservas
         WHERE cancha_id = ? AND fecha = ? AND estado IN ('reservado', 'pagado')
           AND hora_inicio >= ? AND hora_inicio < ?`
      )
      .get(canchaId, f, hInicio, hFin);
    if (cruceReserva) {
      throw conflict(`Existe una reserva activa en ${cancha.nombre} el ${f} a las ${formatHora(cruceReserva.hora_inicio)}`);
    }

    const cruceBloqueo = db
      .prepare(
        `SELECT id FROM bloqueos_cancha
         WHERE cancha_id = ? AND fecha = ? AND hora_inicio < ? AND hora_fin > ?`
      )
      .get(canchaId, f, hFin, hInicio);
    if (cruceBloqueo) {
      throw conflict(`Ya existe un bloqueo que se cruza con ese horario en ${cancha.nombre}`);
    }

    const info = db
      .prepare('INSERT INTO bloqueos_cancha (cancha_id, fecha, hora_inicio, hora_fin, motivo) VALUES (?, ?, ?, ?, ?)')
      .run(canchaId, f, hInicio, hFin, motivo);

    const creado = db.prepare('SELECT * FROM bloqueos_cancha WHERE id = ?').get(Number(info.lastInsertRowid));
    return mapearBloqueo(creado);
  });
}

function eliminarBloqueo(db, bloqueoId) {
  const bloqueo = db.prepare('SELECT id FROM bloqueos_cancha WHERE id = ?').get(bloqueoId);
  if (!bloqueo) throw notFound('Bloqueo no encontrado');
  db.prepare('DELETE FROM bloqueos_cancha WHERE id = ?').run(bloqueoId);
  return { eliminado: true, id: bloqueoId };
}

// Exportaciones
module.exports = { listar, obtener, crear, actualizar, eliminar, crearBloqueo, eliminarBloqueo };