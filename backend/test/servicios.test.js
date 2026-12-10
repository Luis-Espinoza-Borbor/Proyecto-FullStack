'use strict';

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { openDb } = require('../src/db');
const auth = require('../src/services/auth');
const canchas = require('../src/services/canchas');
const clientes = require('../src/services/clientes');
const reservas = require('../src/services/reservas');
const pagos = require('../src/services/pagos');
const dashboard = require('../src/services/dashboard');
const configuracion = require('../src/services/configuracion');
const { hoy } = require('../src/util');

const DIA = '2026-10-22';
let db;

beforeEach(() => {
  db = openDb(':memory:');
  canchas.crear(db, { nombre: 'Cancha 1' });
  canchas.crear(db, { nombre: 'Cancha 2' });
  clientes.crear(db, { nombre: 'Carlos Zambrano', telefono: '099 123 4567' });
});

const reservar = (extra = {}) =>
  reservas.crear(db, {
    clienteId: 1,
    canchaId: 1,
    fecha: DIA,
    horaInicio: '18:00',
    abono: 10,
    metodoAbono: 'transferencia',
    ...extra,
  });

const rechaza = (fn, status) =>
  assert.throws(fn, (e) => {
    assert.equal(e.status, status, `se esperaba ${status} pero fue ${e.status}: ${e.message}`);
    return true;
  });

test('crea una reserva con abono y calcula el saldo', () => {
  const r = reservar();
  assert.equal(r.horaInicio, '18:00');
  assert.equal(r.valorTotal, 30); // tarifa por defecto
  assert.equal(r.abonado, 10);
  assert.equal(r.saldo, 20);
  assert.equal(r.estado, 'reservado');
});

test('BLOQUEA la doble reserva: misma cancha, fecha y hora', () => {
  reservar();
  rechaza(() => reservar(), 409);
  assert.equal(reservas.listar(db, { fecha: DIA }).length, 1);
});

test('permite otra cancha a la misma hora, y la misma cancha a otra hora', () => {
  reservar();
  reservar({ canchaId: 2 });
  reservar({ horaInicio: '19:00' });
  assert.equal(reservas.listar(db, { fecha: DIA }).length, 3);
});

test('una reserva cancelada libera el turno', () => {
  const r = reservar();
  reservas.cancelar(db, r.id);
  assert.doesNotThrow(() => reservar());
});

test('el índice único de la base de datos impide el cruce aunque se salte la validación', () => {
  reservar();
  assert.throws(
    () =>
      db
        .prepare("INSERT INTO reservas (cliente_id, cancha_id, fecha, hora_inicio, valor_total) VALUES (1, 1, ?, 18, 30)")
        .run(DIA),
    /UNIQUE/
  );
});

test('rechaza horas fuera del horario de atención (08:00 a 23:00)', () => {
  rechaza(() => reservar({ horaInicio: '07:00' }), 400);
  rechaza(() => reservar({ horaInicio: '23:00' }), 400);
  assert.doesNotThrow(() => reservar({ horaInicio: '08:00' }));
  assert.doesNotThrow(() => reservar({ horaInicio: '22:00' }));
});

test('valida formato de hora y fecha', () => {
  rechaza(() => reservar({ horaInicio: '18:30' }), 400);
  rechaza(() => reservar({ horaInicio: 'tarde' }), 400);
  rechaza(() => reservar({ fecha: '22/10/2026' }), 400);
  rechaza(() => reservar({ fecha: '2026-02-30' }), 400);
});

test('exige abono mínimo y no permite abonar más que el total', () => {
  rechaza(() => reservar({ abono: 5 }), 400);
  rechaza(() => reservar({ abono: 0 }), 400);
  rechaza(() => reservar({ abono: 31 }), 400);
  rechaza(() => reservar({ abono: 10, metodoAbono: undefined }), 400);
});

test('abono igual al total deja la reserva pagada', () => {
  const r = reservar({ abono: 30 });
  assert.equal(r.estado, 'pagado');
  assert.equal(r.saldo, 0);
});

test('un fallo no deja datos a medias (transacción)', () => {
  reservar();
  rechaza(() => reservar({ clienteId: undefined, cliente: { nombre: 'Nuevo', telefono: '0990000000' } }), 409);
  assert.equal(clientes.listar(db).length, 1);
});

test('permite reservar con nombre y teléfono y reutiliza el cliente si el teléfono ya existe', () => {
  const r = reservar({ clienteId: undefined, cliente: { nombre: 'Carlos Z.', telefono: '0991234567' }, horaInicio: '20:00' });
  assert.equal(r.cliente.id, 1);
  const r2 = reservar({ clienteId: undefined, cliente: { nombre: 'Ana Mora', telefono: '0988887777' }, horaInicio: '21:00' });
  assert.equal(r2.cliente.id, 2);
});

test('no permite reservar canchas inexistentes, desactivadas o con cliente inexistente', () => {
  rechaza(() => reservar({ canchaId: 99 }), 404);
  rechaza(() => reservar({ clienteId: 99 }), 404);
  db.prepare('UPDATE canchas SET activa = 0 WHERE id = 2').run();
  rechaza(() => reservar({ canchaId: 2 }), 409);
});

test('registrar el saldo completo marca la reserva como pagada', () => {
  const r = reservar();
  const { pago, reserva } = pagos.registrar(db, { reservaId: r.id, monto: 20, metodo: 'efectivo' });
  assert.equal(pago.tipo, 'saldo');
  assert.equal(reserva.estado, 'pagado');
  assert.equal(reserva.saldo, 0);
  assert.equal(pagos.obtener(db, pago.id).monto, 20);
});

test('un cobro parcial deja saldo pendiente; no se puede cobrar de más ni dos veces', () => {
  const r = reservar();
  const parcial = pagos.registrar(db, { reservaId: r.id, monto: 5, metodo: 'efectivo' });
  assert.equal(parcial.reserva.saldo, 15);
  assert.equal(parcial.reserva.estado, 'reservado');
  rechaza(() => pagos.registrar(db, { reservaId: r.id, monto: 20, metodo: 'efectivo' }), 409);
  pagos.registrar(db, { reservaId: r.id, monto: 15, metodo: 'efectivo' });
  rechaza(() => pagos.registrar(db, { reservaId: r.id, monto: 1, metodo: 'efectivo' }), 409);
});

test('valida los datos del cobro', () => {
  const r = reservar();
  rechaza(() => pagos.registrar(db, { reservaId: r.id, monto: 0, metodo: 'efectivo' }), 400);
  rechaza(() => pagos.registrar(db, { reservaId: r.id, monto: 5, metodo: 'tarjeta' }), 400);
  rechaza(() => pagos.registrar(db, { reservaId: 99, monto: 5, metodo: 'efectivo' }), 404);
});

test('pendientes lista solo las reservas con saldo y suma lo que falta por cobrar', () => {
  reservar();
  reservar({ canchaId: 2, valorTotal: 45, abono: 30 });
  reservar({ horaInicio: '19:00', abono: 30 }); // pagada
  const p = pagos.pendientes(db);
  assert.equal(p.cantidad, 2);
  assert.equal(p.montoPorCobrar, 35); // 20 + 15
});

test('listar pagos devuelve movimientos y resumen del mes', () => {
  // El abono inicial se registra con la fecha de hoy; el cobro del saldo, con una fecha de otro mes.
  const r = reservar();
  pagos.registrar(db, { reservaId: r.id, monto: 20, metodo: 'efectivo', fecha: '2026-10-02' });

  const mesActual = pagos.listar(db, { mes: hoy().slice(0, 7) });
  assert.equal(mesActual.movimientos.length, 1);
  assert.equal(mesActual.resumen.ingresosRegistrados, 10);
  assert.equal(mesActual.resumen.abonosRecibidos, 10);

  const octubre = pagos.listar(db, { mes: '2026-10' });
  assert.equal(octubre.movimientos.length, 1);
  assert.equal(octubre.movimientos[0].tipo, 'saldo');
  assert.equal(octubre.resumen.ingresosRegistrados, 20);
  assert.equal(octubre.resumen.abonosRecibidos, 0);
  assert.equal(octubre.resumen.porCobrar, 0);

  assert.equal(pagos.listar(db, { mes: hoy().slice(0, 7), reservaId: r.id }).movimientos.length, 1);
  rechaza(() => pagos.listar(db, { mes: '2026-13' }), 400);
});

test('el tablero de disponibilidad refleja libres, reservados y pagados', () => {
  reservar(); // Cancha 1 18:00 reservado
  reservar({ canchaId: 2, horaInicio: '09:00', abono: 30 }); // Cancha 2 09:00 pagado
  const t = reservas.disponibilidad(db, { fecha: DIA });
  assert.equal(t.canchas.length, 2);
  assert.equal(t.canchas[0].turnos.length, 15); // 08:00 ... 22:00
  assert.equal(t.canchas[0].turnos[0].hora, '08:00');
  assert.equal(t.canchas[0].turnos.find((x) => x.hora === '18:00').estado, 'reservado');
  assert.equal(t.canchas[1].turnos.find((x) => x.hora === '09:00').estado, 'pagado');
  assert.equal(t.canchas[1].turnos.find((x) => x.hora === '10:00').estado, 'disponible');
  rechaza(() => reservas.disponibilidad(db, {}), 400);
});

test('clientes: teléfono duplicado, búsqueda, actualización, historial y eliminación', () => {
  rechaza(() => clientes.crear(db, { nombre: 'Otro', telefono: '0991234567' }), 409);
  rechaza(() => clientes.crear(db, { nombre: 'Sin tel' }), 400);
  rechaza(() => clientes.crear(db, { telefono: '0991112222' }), 400);
  reservar();
  assert.equal(clientes.listar(db, { q: 'zambr' }).length, 1);
  assert.equal(clientes.listar(db, { q: '099 123' }).length, 1);
  assert.equal(clientes.listar(db, { q: 'nadie' }).length, 0);
  const c = clientes.obtener(db, 1);
  assert.equal(c.reservas, 1);
  assert.equal(c.saldo, 20);
  assert.equal(c.ultimaReserva, DIA);
  rechaza(() => clientes.obtener(db, 99), 404);

  const editado = clientes.actualizar(db, 1, { nombre: 'Carlos A. Zambrano', direccion: 'Alborada' });
  assert.equal(editado.nombre, 'Carlos A. Zambrano');
  assert.equal(editado.direccion, 'Alborada');

  const historial = clientes.listarReservas(db, 1);
  assert.equal(historial.reservas.length, 1);

  rechaza(() => clientes.eliminar(db, 1), 409); // tiene reservas
  const nuevo = clientes.crear(db, { nombre: 'Temporal', telefono: '0995554444' });
  assert.deepEqual(clientes.eliminar(db, nuevo.id), { eliminado: true, id: nuevo.id });
});

test('canchas: crear, editar, bloquear horario y eliminar', () => {
  const c = canchas.crear(db, { nombre: 'Cancha 3', tarifaHora: 35, activa: false });
  assert.equal(c.tarifaHora, 35);
  assert.equal(c.activa, false);
  rechaza(() => canchas.crear(db, { nombre: 'Cancha 3' }), 409);
  rechaza(() => canchas.crear(db, { nombre: '' }), 400);
  rechaza(() => canchas.crear(db, { nombre: 'X', tarifaHora: -1 }), 400);
  assert.equal(canchas.listar(db, { activa: 'true' }).length, 2);
  assert.equal(canchas.listar(db).length, 3);
  rechaza(() => canchas.obtener(db, 99), 404);

  const actualizada = canchas.actualizar(db, c.id, { tarifaHora: 40, activa: true });
  assert.equal(actualizada.tarifaHora, 40);
  assert.equal(actualizada.activa, true);

  const bloqueo = canchas.crearBloqueo(db, 1, {
    fecha: DIA,
    horaInicio: '14:00',
    horaFin: '16:00',
    motivo: 'Mantenimiento de césped',
  });
  rechaza(() => reservar({ canchaId: 1, horaInicio: '14:00' }), 409);
  const tablero = reservas.disponibilidad(db, { fecha: DIA, canchaId: 1 });
  assert.equal(tablero.canchas[0].turnos.find((t) => t.hora === '14:00').estado, 'bloqueado');

  canchas.eliminarBloqueo(db, bloqueo.id);
  assert.doesNotThrow(() => reservar({ canchaId: 1, horaInicio: '14:00' }));

  rechaza(() => canchas.eliminar(db, 1), 409); // tiene reservas
  assert.deepEqual(canchas.eliminar(db, c.id), { eliminada: true, id: c.id });
});

test('reservas: editar, reprogramar (individual y masiva) y marcar inasistencia', () => {
  const r1 = reservar({ horaInicio: '16:00' });
  const r2 = reservar({ horaInicio: '17:00' });

  const editada = reservas.actualizar(db, r1.id, { horaInicio: '15:00' });
  assert.equal(editada.horaInicio, '15:00');

  const masiva = reservas.reprogramar(db, {
    reservas: [
      { reservaId: r1.id, nuevaFecha: DIA, nuevaHoraInicio: '19:00', nuevaCanchaId: 2 },
      { reservaId: r2.id, nuevaFecha: DIA, nuevaHoraInicio: '20:00', nuevaCanchaId: 2 },
    ],
  });
  assert.equal(masiva.reprogramadas, 2);
  assert.equal(masiva.reservas[0].cancha.id, 2);
  assert.equal(masiva.reservas[0].abonado, 10);

  const noAsistio = reservas.marcarNoAsistio(db, r1.id);
  assert.equal(noAsistio.estado, 'no_asistio');
});

test('dashboard: resumen del día', () => {
  reservar(); // reservado, saldo 20
  reservar({ canchaId: 2, horaInicio: '09:00', abono: 30 }); // pagado
  const d = dashboard.resumen(db, { fecha: DIA });
  assert.equal(d.reservas.total, 2);
  assert.equal(d.reservas.confirmadas, 1);
  assert.equal(d.reservas.pendientes, 1);
  assert.equal(d.canchas.activas, 2);
  assert.equal(d.canchas.disponibles, 2);
  assert.equal(d.canchas.proximoTurnoLibre, '08:00');
  assert.equal(d.saldosPendientes.monto, 20);
  assert.equal(d.agenda.length, 2);
  assert.equal(d.agenda[0].hora, '09:00');
  assert.match(d.alerta, /1 reserva con saldo pendiente/);
});

test('configuración y autenticación: login, perfil y actualización', () => {
  const c = configuracion.obtener(db);
  assert.deepEqual(c.horario, { apertura: '08:00', cierre: '23:00', duracionTurnoMin: 60 });
  assert.equal(c.tarifas.tarifaHora, 30);
  assert.equal(c.tarifas.anticipoMinimo, 10);

  const actualizada = configuracion.actualizar(db, {
    complejo: { nombre: 'Complejo Norte Guayaquil' },
    tarifas: { tarifaHora: 35, anticipoMinimo: 15 },
  });
  assert.equal(actualizada.complejo.nombre, 'Complejo Norte Guayaquil');
  assert.equal(actualizada.tarifas.tarifaHora, 35);
  assert.equal(actualizada.tarifas.anticipoMinimo, 15);

  const sesion = auth.login(db, { correo: 'admin@canchapro.ec', password: 'admin123' });
  assert.equal(sesion.usuario.rol, 'admin');
  assert.equal(auth.obtenerPorToken(db, sesion.token).correo, 'admin@canchapro.ec');
  rechaza(() => auth.login(db, { correo: 'admin@canchapro.ec', password: 'mal' }), 401);
});