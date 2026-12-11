'use strict';

// Dependencias y utilidades
const { badRequest, notFound, conflict } = require('../errors');
const { cuerpo, parseId, numero, fecha, enumerado, texto, redondear, centavos, transaccion, hoy } = require('../util');
const reservas = require('./reservas');

// Consulta base y formateo de pagos
const mapear = (p) => ({
  id: p.id,
  reservaId: p.reserva_id,
  cliente: p.cliente_nombre,
  cancha: p.cancha_nombre,
  monto: redondear(p.monto),
  tipo: p.tipo,
  metodo: p.metodo,
  referencia: p.referencia,
  fecha: p.fecha_pago,
});

const SELECT_PAGO = `
  SELECT p.id, p.reserva_id, p.monto, p.tipo, p.metodo, p.referencia, p.fecha_pago,
         cl.nombre AS cliente_nombre, ca.nombre AS cancha_nombre
  FROM pagos p
  JOIN reservas r ON r.id = p.reserva_id
  JOIN clientes cl ON cl.id = r.cliente_id
  JOIN canchas ca ON ca.id = r.cancha_id`;

// Consulta de pago por ID
function obtener(db, id) {
  const fila = db.prepare(`${SELECT_PAGO} WHERE p.id = ?`).get(id);
  if (!fila) throw notFound('Pago no encontrado');
  return mapear(fila);
}

// Consulta de reservas con saldo pendiente
function pendientes(db) {
  const lista = reservas.listar(db, { estado: 'reservado' }).filter((r) => r.saldo > 0);
  return {
    cantidad: lista.length,
    montoPorCobrar: redondear(lista.reduce((suma, r) => suma + r.saldo, 0)),
    reservas: lista,
  };
}

// Listado de pagos y resumen financiero mensual
function listar(db, query = {}) {
  let mes = hoy().slice(0, 7);
  if (query.mes !== undefined) {
    if (typeof query.mes !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(query.mes)) {
      throw badRequest('El parámetro "mes" debe tener formato AAAA-MM');
    }
    mes = query.mes;
  }

  const where = ['p.fecha_pago LIKE ?'];
  const params = [`${mes}%`];
  if (query.reservaId !== undefined) {
    where.push('p.reserva_id = ?');
    params.push(parseId(query.reservaId, 'reservaId'));
  }
  const movimientos = db
    .prepare(`${SELECT_PAGO} WHERE ${where.join(' AND ')} ORDER BY p.fecha_pago DESC, p.id DESC`)
    .all(...params)
    .map(mapear);

  const totales = db
    .prepare(
      `SELECT COALESCE(SUM(monto), 0) AS ingresos,
              COALESCE(SUM(CASE WHEN tipo = 'abono' THEN monto END), 0) AS abonos
       FROM pagos WHERE fecha_pago LIKE ?`
    )
    .get(`${mes}%`);
  const completos = db.prepare("SELECT COUNT(*) AS n FROM reservas WHERE estado = 'pagado' AND fecha LIKE ?").get(`${mes}%`);
  const porCobrar = pendientes(db);

  return {
    mes,
    resumen: {
      ingresosRegistrados: redondear(totales.ingresos),
      abonosRecibidos: redondear(totales.abonos),
      porCobrar: porCobrar.montoPorCobrar,
      reservasPendientes: porCobrar.cantidad,
      pagosCompletos: completos.n,
    },
    movimientos,
  };
}

// Registro de nuevo pago o abono
function registrar(db, body) {
  body = cuerpo(body);
  const reservaId = parseId(body.reservaId, 'reservaId');
  const monto = numero(body.monto, 'monto', { requerido: true, min: 0.01 });
  const metodo = enumerado(body.metodo, 'metodo', reservas.METODOS);
  const referencia = texto(body.referencia, 'referencia', { max: 60 });
  const fechaPago = body.fecha !== undefined ? fecha(body.fecha) : hoy();

  return transaccion(db, () => {
    const r = db.prepare('SELECT id, valor_total, estado FROM reservas WHERE id = ?').get(reservaId);
    if (!r) throw notFound('Reserva no encontrada');
    if (r.estado === 'cancelado') throw conflict('No se puede cobrar una reserva cancelada');

    const { total } = db.prepare('SELECT COALESCE(SUM(monto), 0) AS total FROM pagos WHERE reserva_id = ?').get(reservaId);
    const saldo = centavos(r.valor_total) - centavos(total);
    if (saldo <= 0) throw conflict('La reserva ya está pagada por completo');
    if (centavos(monto) > saldo) {
      throw conflict(`El monto supera el saldo pendiente ($${(saldo / 100).toFixed(2)})`);
    }

    const tipo = centavos(monto) === saldo ? 'saldo' : 'abono';
    const info = db
      .prepare('INSERT INTO pagos (reserva_id, monto, tipo, metodo, referencia, fecha_pago) VALUES (?, ?, ?, ?, ?, ?)')
      .run(reservaId, monto, tipo, metodo, referencia, fechaPago);
    if (tipo === 'saldo') db.prepare("UPDATE reservas SET estado = 'pagado' WHERE id = ?").run(reservaId);

    const pago = db.prepare(`${SELECT_PAGO} WHERE p.id = ?`).get(Number(info.lastInsertRowid));
    return { pago: mapear(pago), reserva: reservas.obtener(db, reservaId) };
  });
}

// Exportaciones
module.exports = { listar, obtener, pendientes, registrar };