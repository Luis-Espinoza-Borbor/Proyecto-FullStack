'use strict';

// Dependencias y utilidades
const { badRequest, notFound, conflict } = require('../errors');
const { cuerpo, texto, esViolacionUnica, redondear, formatHora } = require('../util');

// Consulta base y formateo de cliente
const SELECT_CLIENTE = `
  SELECT c.id, c.nombre, c.telefono, c.correo, c.cedula, c.direccion, c.observaciones,
    (SELECT COUNT(*) FROM reservas r
       WHERE r.cliente_id = c.id AND r.estado <> 'cancelado') AS reservas,
    (SELECT MAX(r.fecha) FROM reservas r
       WHERE r.cliente_id = c.id AND r.estado <> 'cancelado') AS ultima_reserva,
    (SELECT COALESCE(SUM(r.valor_total - COALESCE((SELECT SUM(p.monto) FROM pagos p WHERE p.reserva_id = r.id), 0)), 0)
       FROM reservas r WHERE r.cliente_id = c.id AND r.estado = 'reservado') AS saldo
  FROM clientes c`;

const mapear = (c) => ({
  id: c.id,
  nombre: c.nombre,
  telefono: c.telefono,
  correo: c.correo,
  cedula: c.cedula,
  direccion: c.direccion,
  observaciones: c.observaciones,
  reservas: c.reservas,
  ultimaReserva: c.ultima_reserva,
  saldo: redondear(c.saldo),
});

// Normalización y validación de teléfono
function normalizarTelefono(valor) {
  const limpio = String(valor ?? '').replace(/[\s\-()]/g, '');
  if (!/^\+?\d{7,15}$/.test(limpio)) {
    throw badRequest('El teléfono debe tener entre 7 y 15 dígitos (ej. 0991234567)');
  }
  return limpio;
}

// Listado y búsqueda de clientes
function listar(db, query = {}) {
  const q = texto(query.q, 'q', { max: 60 });
  if (!q) return db.prepare(`${SELECT_CLIENTE} ORDER BY c.nombre`).all().map(mapear);
  return db
    .prepare(`${SELECT_CLIENTE} WHERE c.nombre LIKE ? OR c.telefono LIKE ? ORDER BY c.nombre`)
    .all(`%${q}%`, `%${q.replace(/[\s\-()]/g, '')}%`)
    .map(mapear);
}

// Consulta de cliente por ID
function obtener(db, id) {
  const fila = db.prepare(`${SELECT_CLIENTE} WHERE c.id = ?`).get(id);
  if (!fila) throw notFound('Cliente no encontrado');
  return mapear(fila);
}

// Inserción y creación de cliente
function insertar(db, datos) {
  const nombre = texto(datos.nombre, 'nombre', { requerido: true, max: 80 });
  const telefono = normalizarTelefono(datos.telefono);
  const correo = texto(datos.correo, 'correo', { max: 80 });
  if (correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) throw badRequest('El correo electrónico no es válido');
  const cedula = texto(datos.cedula, 'cedula', { max: 20 });
  const direccion = texto(datos.direccion, 'direccion', { max: 150 });
  const observaciones = texto(datos.observaciones, 'observaciones', { max: 300 });

  try {
    const info = db
      .prepare(
        'INSERT INTO clientes (nombre, telefono, correo, cedula, direccion, observaciones) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(nombre, telefono, correo, cedula, direccion, observaciones);
    return Number(info.lastInsertRowid);
  } catch (e) {
    if (esViolacionUnica(e)) throw conflict(`Ya existe un cliente con el teléfono ${telefono}`);
    throw e;
  }
}

function crear(db, body) {
  return obtener(db, insertar(db, cuerpo(body)));
}

// Actualización de cliente
function actualizar(db, id, body) {
  body = cuerpo(body);
  const actual = db.prepare('SELECT * FROM clientes WHERE id = ?').get(id);
  if (!actual) throw notFound('Cliente no encontrado');

  const nombre = body.nombre !== undefined ? texto(body.nombre, 'nombre', { requerido: true, max: 80 }) : actual.nombre;
  const telefono = body.telefono !== undefined ? normalizarTelefono(body.telefono) : actual.telefono;
  const correo = body.correo !== undefined ? texto(body.correo, 'correo', { max: 80 }) : actual.correo;
  if (correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) throw badRequest('El correo electrónico no es válido');
  const cedula = body.cedula !== undefined ? texto(body.cedula, 'cedula', { max: 20 }) : actual.cedula;
  const direccion = body.direccion !== undefined ? texto(body.direccion, 'direccion', { max: 150 }) : actual.direccion;
  const observaciones =
    body.observaciones !== undefined ? texto(body.observaciones, 'observaciones', { max: 300 }) : actual.observaciones;

  try {
    db.prepare(
      'UPDATE clientes SET nombre = ?, telefono = ?, correo = ?, cedula = ?, direccion = ?, observaciones = ? WHERE id = ?'
    ).run(nombre, telefono, correo, cedula, direccion, observaciones, id);
    return obtener(db, id);
  } catch (e) {
    if (esViolacionUnica(e)) throw conflict(`Ya existe un cliente con el teléfono ${telefono}`);
    throw e;
  }
}

// Eliminación de cliente
function eliminar(db, id) {
  const actual = db.prepare('SELECT id FROM clientes WHERE id = ?').get(id);
  if (!actual) throw notFound('Cliente no encontrado');

  const tieneReservas = db.prepare('SELECT COUNT(*) AS n FROM reservas WHERE cliente_id = ?').get(id);
  if (tieneReservas.n > 0) {
    throw conflict('No se puede eliminar el cliente porque tiene reservas registradas en el historial');
  }

  db.prepare('DELETE FROM clientes WHERE id = ?').run(id);
  return { eliminado: true, id };
}

// Historial de reservas del cliente
function listarReservas(db, id) {
  const cliente = obtener(db, id);
  const filas = db
    .prepare(
      `SELECT r.id, r.fecha, r.hora_inicio, r.valor_total, r.estado,
              r.cancha_id, ca.nombre AS cancha_nombre,
              COALESCE((SELECT SUM(p.monto) FROM pagos p WHERE p.reserva_id = r.id), 0) AS abonado
       FROM reservas r
       JOIN canchas ca ON ca.id = r.cancha_id
       WHERE r.cliente_id = ?
       ORDER BY r.fecha DESC, r.hora_inicio DESC`
    )
    .all(id);

  return {
    cliente,
    reservas: filas.map((r) => {
      const valorTotal = redondear(r.valor_total);
      const abonado = redondear(r.abonado);
      return {
        id: r.id,
        fecha: r.fecha,
        horaInicio: formatHora(r.hora_inicio),
        horaFin: formatHora(r.hora_inicio + 1),
        cancha: { id: r.cancha_id, nombre: r.cancha_nombre },
        valorTotal,
        abonado,
        saldo: r.estado === 'cancelado' ? 0 : redondear(valorTotal - abonado),
        estado: r.estado,
      };
    }),
  };
}

// Exportaciones
module.exports = { listar, obtener, crear, actualizar, eliminar, listarReservas, insertar, normalizarTelefono };