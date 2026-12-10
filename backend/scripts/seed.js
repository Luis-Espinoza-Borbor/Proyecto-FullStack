'use strict';

// Carga datos de ejemplo coherentes (usa los mismos servicios que la API, así respeta todas las reglas).
// Uso: npm run seed            -> reservas de ejemplo para HOY
//      npm run seed -- 2026-10-22  -> reservas de ejemplo para esa fecha

const { openDb } = require('../src/db');
const { hoy, fecha } = require('../src/util');
const canchas = require('../src/services/canchas');
const clientes = require('../src/services/clientes');
const reservas = require('../src/services/reservas');
const pagos = require('../src/services/pagos');

const dia = process.argv[2] ? fecha(process.argv[2]) : hoy();
const db = openDb();

if (db.prepare('SELECT COUNT(*) AS n FROM canchas').get().n > 0) {
  console.log('La base de datos ya tiene datos; no se hizo nada. Borra data/canchapro.db para empezar de cero.');
  process.exit(0);
}

for (let i = 1; i <= 6; i++) canchas.crear(db, { nombre: `Cancha ${i}`, descripcion: 'Cancha sintética de fútbol 5' });

const personas = [
  { nombre: 'Los Tigres', telefono: '0991110001' },
  { nombre: 'María López', telefono: '0985551212' },
  { nombre: 'Carlos Zambrano', telefono: '0991234567' },
  { nombre: 'Andrés Vera', telefono: '0971112233' },
  { nombre: 'Fútbol Club Sur', telefono: '0997773344' },
  { nombre: 'José Cedeño', telefono: '0962345678' },
];
const id = {};
for (const p of personas) id[p.nombre] = clientes.crear(db, p).id;

const base = { fecha: dia, metodoAbono: 'transferencia' };
const r1 = reservas.crear(db, { ...base, clienteId: id['Los Tigres'], canchaId: 1, horaInicio: '09:00', abono: 30 });
reservas.crear(db, { ...base, clienteId: id['María López'], canchaId: 2, horaInicio: '10:00', abono: 10 });
reservas.crear(db, { ...base, clienteId: id['Andrés Vera'], canchaId: 4, horaInicio: '11:00', abono: 10 });
reservas.crear(db, { ...base, clienteId: id['Carlos Zambrano'], canchaId: 3, horaInicio: '13:00', abono: 30 });
reservas.crear(db, { ...base, clienteId: id['Fútbol Club Sur'], canchaId: 1, horaInicio: '17:00', valorTotal: 45, abono: 30 });
reservas.crear(db, { ...base, clienteId: id['José Cedeño'], canchaId: 5, horaInicio: '19:00', abono: 10 });
// José Cedeño termina de pagar su saldo
pagos.registrar(db, { reservaId: 6, monto: 20, metodo: 'efectivo' });

console.log(`Datos de ejemplo cargados para ${dia}: 6 canchas, ${personas.length} clientes y 6 reservas (primera reserva #${r1.id}).`);
