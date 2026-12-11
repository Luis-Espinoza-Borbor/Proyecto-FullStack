'use strict';

// Dependencias y utilidades
const { badRequest, notFound, conflict } = require('../errors');
const {
  cuerpo,
  parseId,
  numero,
  fecha,
  hora,
  enumerado,
  formatHora,
  redondear,
  centavos,
  transaccion,
  esViolacionUnica,
  hoy,
  horaActual,
} = require('../util');
const configuracion = require('./configuracion');
const clientes = require('./clientes');

// Constantes y consulta base de reservas
const ESTADOS = ['reservado', 'pagado', 'cancelado', 'no_asistio'];
const METODOS = ['efectivo', 'transferencia'];

const SELECT_RESERVA = `
  SELECT r.id, r.fecha, r.hora_inicio, r.valor_total, r.estado,
         r.cancha_id, ca.nombre AS cancha_nombre,
         r.cliente_id, cl.nombre AS cliente_nombre, cl.telefono AS cliente_telefono,
         COALESCE((SELECT SUM(p.monto) FROM pagos p WHERE p.reserva_id = r.id), 0) AS abonado
  FROM reservas r
  JOIN canchas ca ON ca.id = r.cancha_id
  JOIN clientes cl ON cl.id = r.cliente_id`;

// Formateo de objeto reserva
function mapear(r) {
  const valorTotal = redondear(r.valor_total);
  const abonado = redondear(r.abonado);
  return {
    id: r.id,
    fecha: r.fecha,
    horaInicio: formatHora(r.hora_inicio),
    horaFin: formatHora(r.hora_inicio + 1),
    cancha: { id: r.cancha_id, nombre: r.cancha_nombre },
    cliente: { id: r.cliente_id, nombre: r.cliente_nombre, telefono: r.cliente_telefono },
    valorTotal,
    abonado,
    saldo: r.estado === 'cancelado' ? 0 : redondear(valorTotal - abonado),
    estado: r.estado,
  };
}

// Listado y filtrado de reservas
function listar(db, query = {}) {
  const where = [];
  const params = [];
  if (query.fecha !== undefined) {
    where.push('r.fecha = ?');
    params.push(fecha(query.fecha));
  }
  if (query.canchaId !== undefined) {
    where.push('r.cancha_id = ?');
    params.push(parseId(query.canchaId, 'canchaId'));
  }
  if (query.clienteId !== undefined) {
    where.push('r.cliente_id = ?');
    params.push(parseId(query.clienteId, 'clienteId'));
  }
  if (query.estado !== undefined) {
    where.push('r.estado = ?');
    params.push(enumerado(query.estado, 'estado', ESTADOS));
  } else {
    where.push("r.estado <> 'cancelado'");
  }
  const sql = `${SELECT_RESERVA} WHERE ${where.join(' AND ')} ORDER BY r.fecha, r.hora_inicio, r.cancha_id`;
  return db.prepare(sql).all(...params).map(mapear);
}

// Consulta de reserva por ID
function obtener(db, id) {
  const fila = db.prepare(`${SELECT_RESERVA} WHERE r.id = ?`).get(id);
  if (!fila) throw notFound('Reserva no encontrada');
  return mapear(fila);
}

// Validaciones internas de cliente, fecha y disponibilidad
function resolverCliente(db, body) {
  if (body.clienteId !== undefined && body.clienteId !== null) {
    const id = parseId(body.clienteId, 'clienteId');
    if (!db.prepare('SELECT 1 FROM clientes WHERE id = ?').get(id)) throw notFound('Cliente no encontrado');
    return id;
  }
  if (body.cliente && typeof body.cliente === 'object' && !Array.isArray(body.cliente)) {
    const telefono = clientes.normalizarTelefono(body.cliente.telefono);
    const existente = db.prepare('SELECT id FROM clientes WHERE telefono = ?').get(telefono);
    if (existente) return existente.id;
    return clientes.insertar(db, { ...body.cliente, telefono });
  }
  throw badRequest('Indica "clienteId" o el objeto "cliente" con nombre y teléfono');
}

function validarNoPasado(f, h) {
  const fechaHoy = hoy();
  if (f < fechaHoy) {
    throw badRequest(`No se pueden registrar ni mover reservas a una fecha pasada (${f})`);
  }
  if (f === fechaHoy && h < horaActual()) {
    throw badRequest(`El turno de las ${formatHora(h)} ya pasó para el día de hoy`);
  }
}

function verificarTurnoDisponible(db, { canchaId, canchaNombre, f, h, excluirReservaId = null }) {
  const bloqueo = db
    .prepare(
      `SELECT motivo FROM bloqueos_cancha
       WHERE cancha_id = ? AND fecha = ? AND hora_inicio <= ? AND hora_fin > ?`
    )
    .get(canchaId, f, h, h);
  if (bloqueo) {
    throw conflict(`La ${canchaNombre} está bloqueada el ${f} a las ${formatHora(h)} (${bloqueo.motivo})`);
  }

  const ocupada = excluirReservaId
    ? db
        .prepare(
          "SELECT id FROM reservas WHERE cancha_id = ? AND fecha = ? AND hora_inicio = ? AND estado <> 'cancelado' AND id <> ?"
        )
        .get(canchaId, f, h, excluirReservaId)
    : db
        .prepare("SELECT id FROM reservas WHERE cancha_id = ? AND fecha = ? AND hora_inicio = ? AND estado <> 'cancelado'")
        .get(canchaId, f, h);

  if (ocupada) {
    throw conflict(`La ${canchaNombre} ya está ocupada el ${f} a las ${formatHora(h)}`);
  }
}

// Creación de nueva reserva y abono inicial
function crear(db, body) {
  body = cuerpo(body);
  const f = fecha(body.fecha);
  const h = hora(body.horaInicio);
  const canchaId = parseId(body.canchaId, 'canchaId');

  if (!body.permitirPasado) validarNoPasado(f, h);

  return transaccion(db, () => {
    const cfg = configuracion.leerPlano(db);
    if (h < cfg.apertura || h >= cfg.cierre) {
      throw badRequest(
        `El horario de atención es de ${formatHora(cfg.apertura)} a ${formatHora(cfg.cierre)}; ` +
          `el último turno inicia a las ${formatHora(cfg.cierre - 1)}`
      );
    }

    const cancha = db.prepare('SELECT * FROM canchas WHERE id = ?').get(canchaId);
    if (!cancha) throw notFound('Cancha no encontrada');
    if (!cancha.activa) throw conflict(`La ${cancha.nombre} está desactivada y no admite reservas`);

    const clienteId = resolverCliente(db, body);

    const valorTotal = numero(body.valorTotal, 'valorTotal', { min: 0 }) ?? cancha.tarifa_hora;
    const abono = numero(body.abono, 'abono', { min: 0 }) ?? 0;
    const abonoMinimo = Math.min(cfg.anticipoMinimo, valorTotal);

    if (centavos(abono) > centavos(valorTotal)) throw badRequest('El abono no puede superar el valor total');
    if (centavos(abono) < centavos(abonoMinimo)) {
      throw badRequest(`Se requiere un abono mínimo de $${abonoMinimo.toFixed(2)} para separar la cancha`);
    }
    const metodo = abono > 0 ? enumerado(body.metodoAbono, 'metodoAbono', METODOS) : null;

    verificarTurnoDisponible(db, { canchaId, canchaNombre: cancha.nombre, f, h });

    const estado = centavos(abono) >= centavos(valorTotal) ? 'pagado' : 'reservado';
    try {
      const info = db
        .prepare('INSERT INTO reservas (cliente_id, cancha_id, fecha, hora_inicio, valor_total, estado) VALUES (?, ?, ?, ?, ?, ?)')
        .run(clienteId, canchaId, f, h, valorTotal, estado);
      const reservaId = Number(info.lastInsertRowid);

      if (abono > 0) {
        db.prepare('INSERT INTO pagos (reserva_id, monto, tipo, metodo, referencia, fecha_pago) VALUES (?, ?, ?, ?, ?, ?)').run(
          reservaId,
          abono,
          'abono',
          metodo,
          typeof body.referencia === 'string' && body.referencia.trim() ? body.referencia.trim().slice(0, 60) : null,
          hoy()
        );
      }
      return obtener(db, reservaId);
    } catch (e) {
      if (esViolacionUnica(e)) throw conflict(`La ${cancha.nombre} ya está ocupada el ${f} a las ${formatHora(h)}`);
      throw e;
    }
  });
}

// Actualización de reserva existente
function actualizar(db, id, body) {
  body = cuerpo(body);
  return transaccion(db, () => {
    const actual = db.prepare('SELECT * FROM reservas WHERE id = ?').get(id);
    if (!actual) throw notFound('Reserva no encontrada');
    if (actual.estado === 'cancelado' || actual.estado === 'no_asistio') {
      throw conflict(`No se puede modificar una reserva en estado "${actual.estado}"`);
    }

    const cfg = configuracion.leerPlano(db);
    const f = body.fecha !== undefined ? fecha(body.fecha) : actual.fecha;
    const h = body.horaInicio !== undefined ? hora(body.horaInicio) : actual.hora_inicio;
    const canchaId = body.canchaId !== undefined ? parseId(body.canchaId, 'canchaId') : actual.cancha_id;
    const clienteId =
      body.clienteId !== undefined || body.cliente !== undefined ? resolverCliente(db, body) : actual.cliente_id;

    if (!body.permitirPasado && (f !== actual.fecha || h !== actual.hora_inicio)) {
      validarNoPasado(f, h);
    }

    if (h < cfg.apertura || h >= cfg.cierre) {
      throw badRequest(`El horario de atención es de ${formatHora(cfg.apertura)} a ${formatHora(cfg.cierre)}`);
    }

    const cancha = db.prepare('SELECT * FROM canchas WHERE id = ?').get(canchaId);
    if (!cancha) throw notFound('Cancha no encontrada');
    if (!cancha.activa && canchaId !== actual.cancha_id) {
      throw conflict(`La ${cancha.nombre} está desactivada y no admite reservas`);
    }

    const { total: abonado } = db.prepare('SELECT COALESCE(SUM(monto), 0) AS total FROM pagos WHERE reserva_id = ?').get(id);
    const valorTotal = body.valorTotal !== undefined ? numero(body.valorTotal, 'valorTotal', { min: 0 }) : actual.valor_total;
    if (centavos(valorTotal) < centavos(abonado)) {
      throw badRequest(`El valor total no puede ser menor al monto ya abonado ($${redondear(abonado).toFixed(2)})`);
    }

    verificarTurnoDisponible(db, { canchaId, canchaNombre: cancha.nombre, f, h, excluirReservaId: id });
    const nuevoEstado = centavos(abonado) >= centavos(valorTotal) ? 'pagado' : 'reservado';

    try {
      db.prepare(
        'UPDATE reservas SET cliente_id = ?, cancha_id = ?, fecha = ?, hora_inicio = ?, valor_total = ?, estado = ? WHERE id = ?'
      ).run(clienteId, canchaId, f, h, valorTotal, nuevoEstado, id);
      return obtener(db, id);
    } catch (e) {
      if (esViolacionUnica(e)) throw conflict(`La ${cancha.nombre} ya está ocupada el ${f} a las ${formatHora(h)}`);
      throw e;
    }
  });
}

// Cancelación y registro de inasistencia
function cancelar(db, id) {
  return transaccion(db, () => {
    const actual = db.prepare('SELECT id, estado FROM reservas WHERE id = ?').get(id);
    if (!actual) throw notFound('Reserva no encontrada');
    if (actual.estado === 'cancelado') throw conflict('La reserva ya está cancelada');
    if (actual.estado === 'no_asistio') throw conflict('No se puede cancelar una reserva marcada como inasistencia');

    db.prepare("UPDATE reservas SET estado = 'cancelado' WHERE id = ?").run(id);
    return obtener(db, id);
  });
}

function marcarNoAsistio(db, id) {
  return transaccion(db, () => {
    const actual = db.prepare('SELECT id, estado FROM reservas WHERE id = ?').get(id);
    if (!actual) throw notFound('Reserva no encontrada');
    if (actual.estado === 'cancelado') throw conflict('No se puede marcar inasistencia sobre una reserva cancelada');
    if (actual.estado === 'no_asistio') throw conflict('La reserva ya está marcada como no asistió');

    db.prepare("UPDATE reservas SET estado = 'no_asistio' WHERE id = ?").run(id);
    return obtener(db, id);
  });
}

// Reprogramación de una o varias reservas
function reprogramar(db, body) {
  body = cuerpo(body);
  const lista = Array.isArray(body.reservas) ? body.reservas : [body];
  if (lista.length === 0) throw badRequest('Debes enviar al menos una reserva para reprogramar');

  return transaccion(db, () => {
    const cfg = configuracion.leerPlano(db);
    const actualizadas = [];

    for (const item of lista) {
      const obj = cuerpo(item);
      const id = parseId(obj.reservaId, 'reservaId');
      const nuevaFecha = fecha(obj.nuevaFecha, 'nuevaFecha');
      const nuevaHora = hora(obj.nuevaHoraInicio, 'nuevaHoraInicio');

      if (!obj.permitirPasado) validarNoPasado(nuevaFecha, nuevaHora);

      const actual = db.prepare('SELECT * FROM reservas WHERE id = ?').get(id);
      if (!actual) throw notFound(`Reserva #${id} no encontrada`);
      if (actual.estado === 'cancelado' || actual.estado === 'no_asistio') {
        throw conflict(`La reserva #${id} no puede reprogramarse en estado "${actual.estado}"`);
      }

      if (nuevaHora < cfg.apertura || nuevaHora >= cfg.cierre) {
        throw badRequest(`El horario de atención es de ${formatHora(cfg.apertura)} a ${formatHora(cfg.cierre)}`);
      }

      const nuevaCanchaId = obj.nuevaCanchaId !== undefined ? parseId(obj.nuevaCanchaId, 'nuevaCanchaId') : actual.cancha_id;
      const cancha = db.prepare('SELECT * FROM canchas WHERE id = ?').get(nuevaCanchaId);
      if (!cancha) throw notFound('Cancha destino no encontrada');
      if (!cancha.activa) throw conflict(`La ${cancha.nombre} está desactivada y no admite reservas`);

      verificarTurnoDisponible(db, {
        canchaId: nuevaCanchaId,
        canchaNombre: cancha.nombre,
        f: nuevaFecha,
        h: nuevaHora,
        excluirReservaId: id,
      });

      try {
        db.prepare('UPDATE reservas SET cancha_id = ?, fecha = ?, hora_inicio = ? WHERE id = ?').run(
          nuevaCanchaId,
          nuevaFecha,
          nuevaHora,
          id
        );
        actualizadas.push(obtener(db, id));
      } catch (e) {
        if (esViolacionUnica(e)) {
          throw conflict(`La ${cancha.nombre} ya está ocupada el ${nuevaFecha} a las ${formatHora(nuevaHora)}`);
        }
        throw e;
      }
    }

    return Array.isArray(body.reservas)
      ? { reprogramadas: actualizadas.length, reservas: actualizadas }
      : actualizadas[0];
  });
}

// Consulta de disponibilidad horaria por fecha
function disponibilidad(db, query = {}) {
  const f = fecha(query.fecha);
  const cfg = configuracion.leerPlano(db);

  let canchas;
  if (query.canchaId !== undefined) {
    const cancha = db.prepare('SELECT id, nombre FROM canchas WHERE id = ? AND activa = 1').get(parseId(query.canchaId, 'canchaId'));
    if (!cancha) throw notFound('Cancha no encontrada o desactivada');
    canchas = [cancha];
  } else {
    canchas = db.prepare('SELECT id, nombre FROM canchas WHERE activa = 1 ORDER BY id').all();
  }

  const ocupados = new Map();
  for (const r of db.prepare(`${SELECT_RESERVA} WHERE r.fecha = ? AND r.estado <> 'cancelado'`).all(f)) {
    ocupados.set(`${r.cancha_id}|${r.hora_inicio}`, r);
  }

  const bloqueos = new Map();
  for (const b of db.prepare('SELECT * FROM bloqueos_cancha WHERE fecha = ?').all(f)) {
    for (let h = b.hora_inicio; h < b.hora_fin; h++) {
      bloqueos.set(`${b.cancha_id}|${h}`, b);
    }
  }

  return {
    fecha: f,
    horario: { apertura: formatHora(cfg.apertura), cierre: formatHora(cfg.cierre) },
    canchas: canchas.map((c) => ({
      id: c.id,
      nombre: c.nombre,
      turnos: Array.from({ length: cfg.cierre - cfg.apertura }, (_, i) => {
        const h = cfg.apertura + i;
        const r = ocupados.get(`${c.id}|${h}`);
        const b = bloqueos.get(`${c.id}|${h}`);
        if (r) {
          return {
            hora: formatHora(h),
            estado: r.estado,
            reservaId: r.id,
            cliente: r.cliente_nombre,
          };
        }
        if (b) {
          return {
            hora: formatHora(h),
            estado: 'bloqueado',
            bloqueoId: b.id,
            motivo: b.motivo,
          };
        }
        return {
          hora: formatHora(h),
          estado: 'disponible',
          reservaId: null,
          cliente: null,
        };
      }),
    })),
  };
}

// Exportaciones
module.exports = { listar, obtener, crear, actualizar, cancelar, marcarNoAsistio, reprogramar, disponibilidad, mapear, ESTADOS, METODOS, };