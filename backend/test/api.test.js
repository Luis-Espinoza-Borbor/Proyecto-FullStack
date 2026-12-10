'use strict';

// Pruebas de extremo a extremo: levantan la API real (Express) en un puerto libre con una BD en memoria.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { openDb } = require('../src/db');
const { createApp } = require('../src/app');

let servidor;
let base;

before(async () => {
  const app = createApp(openDb(':memory:'));
  servidor = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  base = `http://127.0.0.1:${servidor.address().port}`;
});

after(() => {
  servidor.closeAllConnections?.();
  servidor.close();
});

async function api(metodo, ruta, cuerpo, crudo) {
  const res = await fetch(base + ruta, {
    method: metodo,
    headers: { 'Content-Type': 'application/json' },
    body: crudo ?? (cuerpo ? JSON.stringify(cuerpo) : undefined),
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    /* sin cuerpo */
  }
  return { status: res.status, body: json, headers: res.headers };
}

test('flujo completo: cancha -> cliente -> reserva -> cruce bloqueado -> cobro del saldo', async () => {
  let r = await api('POST', '/api/canchas', { nombre: 'Cancha 1', tarifaHora: 30 });
  assert.equal(r.status, 201);
  assert.equal(r.headers.get('location'), '/api/canchas/1');

  r = await api('POST', '/api/clientes', { nombre: 'Los Tigres', telefono: '0991110001' });
  assert.equal(r.status, 201);

  const reserva = { clienteId: 1, canchaId: 1, fecha: '2026-10-22', horaInicio: '18:00', abono: 10, metodoAbono: 'transferencia' };
  r = await api('POST', '/api/reservas', reserva);
  assert.equal(r.status, 201);
  assert.equal(r.body.saldo, 20);

  r = await api('POST', '/api/reservas', reserva);
  assert.equal(r.status, 409, 'la doble reserva debe responder 409');

  r = await api('GET', '/api/reservas/disponibilidad?fecha=2026-10-22');
  assert.equal(r.status, 200);
  assert.equal(r.body.canchas[0].turnos.find((t) => t.hora === '18:00').estado, 'reservado');

  r = await api('GET', '/api/pagos/pendientes');
  assert.equal(r.body.cantidad, 1);
  assert.equal(r.body.montoPorCobrar, 20);

  r = await api('POST', '/api/pagos', { reservaId: 1, monto: 20, metodo: 'efectivo' });
  assert.equal(r.status, 201);
  assert.equal(r.body.reserva.estado, 'pagado');

  r = await api('GET', '/api/pagos/pendientes');
  assert.equal(r.body.cantidad, 0);

  r = await api('GET', '/api/reservas/1');
  assert.equal(r.body.estado, 'pagado');

  r = await api('GET', '/api/dashboard/resumen?fecha=2026-10-22');
  assert.equal(r.status, 200);
  assert.equal(r.body.reservas.total, 1);

  r = await api('GET', '/api/configuracion');
  assert.equal(r.body.horario.apertura, '08:00');
});

test('errores: 400, 404 y JSON inválido', async () => {
  assert.equal((await api('GET', '/api/canchas/abc')).status, 400);
  assert.equal((await api('GET', '/api/canchas/999')).status, 404);
  assert.equal((await api('GET', '/api/no-existe')).status, 404);
  assert.equal((await api('POST', '/api/clientes', { nombre: 'Sin teléfono' })).status, 400);
  const malo = await api('POST', '/api/clientes', undefined, '{"nombre": ');
  assert.equal(malo.status, 400);
  assert.match(malo.body.error, /JSON/);
});

test('GET /api/clientes?q= busca por nombre o teléfono', async () => {
  const r = await api('GET', '/api/clientes?q=tigres');
  assert.equal(r.status, 200);
  assert.equal(r.body.length, 1);
});
