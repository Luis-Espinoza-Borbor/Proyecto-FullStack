'use strict';

// Dependencias y utilidades
const fs = require('node:fs');
const path = require('node:path');
const sqlite = require('node:sqlite');
const cron = require('node-cron');
const { initializeApp, getApps, cert } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { hoy, horaActual, formatHora, redondear } = require('../util');

// Configuración de rutas y estado Firebase
const DIR_LOCAL = path.join(__dirname, '..', '..', 'backups', 'local');
let firestoreDb = null;

// Inicialización de Cloud Firestore
function inicializarFirebase() {
  if (firestoreDb) return firestoreDb;

  try {
    const rutaCredenciales =
      process.env.FIREBASE_SERVICE_ACCOUNT_PATH ||
      path.join(__dirname, '..', '..', 'firebase-service-account.json');

    if (!fs.existsSync(rutaCredenciales)) {
      console.warn('[Backup Firebase] No se encontró firebase-service-account.json. Respaldo en nube en espera.');
      return null;
    }

    const serviceAccount = JSON.parse(fs.readFileSync(rutaCredenciales, 'utf8'));
    if (getApps().length === 0) {
      initializeApp({
        credential: cert(serviceAccount),
      });
    }
    firestoreDb = getFirestore();
    console.log('[Backup Firebase] Conectado a Cloud Firestore correctamente.');
    return firestoreDb;
  } catch (err) {
    console.error('[Backup Firebase] Error al inicializar:', err.message);
    return null;
  }
}

// Cálculo de fechas de la semana actual
function obtenerRangoSemanaActual() {
  const ahora = new Date();
  const local = new Date(ahora.toLocaleString('en-US', { timeZone: 'America/Guayaquil' }));
  const diaSemana = local.getDay();
  const diffLunes = diaSemana === 0 ? -6 : 1 - diaSemana;

  const lunes = new Date(local);
  lunes.setDate(local.getDate() + diffLunes);

  const domingo = new Date(lunes);
  domingo.setDate(lunes.getDate() + 6);

  const fmt = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  return { inicio: fmt(lunes), fin: fmt(domingo) };
}

// Respaldo local al cerrar sesión
async function respaldarLocalAlSalir(db, usuario) {
  fs.mkdirSync(DIR_LOCAL, { recursive: true });

  const fechaHoy = hoy();
  const marcaTiempo = new Date().toISOString().replace(/[:.]/g, '-');
  const rol = usuario?.rol || 'usuario';
  const nombreBase = `backup-logout-${rol}-${fechaHoy}_${marcaTiempo}`;

  const rutaSqlite = path.join(DIR_LOCAL, `${nombreBase}.sqlite`);
  await sqlite.backup(db, rutaSqlite);

  const snapshot = {
    meta: {
      tipo: 'cierre_sesion',
      fecha: fechaHoy,
      hora: formatHora(horaActual()),
      usuario: usuario ? { id: usuario.id, nombre: usuario.nombre, rol: usuario.rol } : null,
    },
    canchas: db.prepare('SELECT * FROM canchas').all(),
    clientes: db.prepare('SELECT * FROM clientes').all(),
    reservas: db.prepare('SELECT * FROM reservas').all(),
    pagos: db.prepare('SELECT * FROM pagos').all(),
    bloqueos: db.prepare('SELECT * FROM bloqueos_cancha').all(),
  };

  const rutaJson = path.join(DIR_LOCAL, `${nombreBase}.json`);
  fs.writeFileSync(rutaJson, JSON.stringify(snapshot, null, 2), 'utf8');

  const archivos = fs
    .readdirSync(DIR_LOCAL)
    .map((f) => ({ nombre: f, tiempo: fs.statSync(path.join(DIR_LOCAL, f)).mtimeMs }))
    .sort((a, b) => b.tiempo - a.tiempo);

  for (const viejo of archivos.slice(40)) {
    fs.unlinkSync(path.join(DIR_LOCAL, viejo.nombre));
  }

  return {
    archivoSqlite: `${nombreBase}.sqlite`,
    archivoJson: `${nombreBase}.json`,
    ruta: DIR_LOCAL,
    fecha: fechaHoy,
  };
}

// Respaldo semanal en Firebase Firestore
async function respaldarSemanaEnFirebase(db, origen = 'cron_domingo_23h') {
  const firestore = inicializarFirebase();
  if (!firestore) {
    throw new Error('Firebase no está configurado. Verifica firebase-service-account.json');
  }

  const { inicio, fin } = obtenerRangoSemanaActual();

  const reservasSemana = db
    .prepare(
      `SELECT r.*, ca.nombre AS cancha_nombre, cl.nombre AS cliente_nombre, cl.telefono AS cliente_telefono
       FROM reservas r
       JOIN canchas ca ON ca.id = r.cancha_id
       JOIN clientes cl ON cl.id = r.cliente_id
       WHERE r.fecha BETWEEN ? AND ?
       ORDER BY r.fecha, r.hora_inicio`
    )
    .all(inicio, fin);

  const pagosSemana = db
    .prepare(
      `SELECT p.*, r.fecha AS fecha_reserva, cl.nombre AS cliente_nombre
       FROM pagos p
       JOIN reservas r ON r.id = p.reserva_id
       JOIN clientes cl ON cl.id = r.cliente_id
       WHERE p.fecha_pago BETWEEN ? AND ?
       ORDER BY p.fecha_pago, p.id`
    )
    .all(inicio, fin);

  const totalIngresosSemana = redondear(pagosSemana.reduce((acc, p) => acc + Number(p.monto || 0), 0));

  const payload = {
    complejo: 'CanchaPro Guayaquil',
    origen,
    creadoEn: FieldValue.serverTimestamp(),
    fechaEjecucionLocal: new Date().toLocaleString('es-EC', { timeZone: 'America/Guayaquil' }),
    semana: { inicio, fin },
    resumenSemanal: {
      totalReservas: reservasSemana.length,
      totalPagos: pagosSemana.length,
      ingresosRecaudados: totalIngresosSemana,
    },
    datosSemana: {
      reservas: reservasSemana,
      pagos: pagosSemana,
    },
    respaldoCompletoBD: {
      canchas: db.prepare('SELECT * FROM canchas').all(),
      clientes: db.prepare('SELECT * FROM clientes').all(),
      reservas: db.prepare('SELECT * FROM reservas').all(),
      pagos: db.prepare('SELECT * FROM pagos').all(),
      bloqueos: db.prepare('SELECT * FROM bloqueos_cancha').all(),
    },
  };

  const docId = `semana_${inicio}_al_${fin}`;
  await firestore.collection('respaldos_semanales').doc(docId).set(payload, { merge: true });

  return {
    coleccion: 'respaldos_semanales',
    documentoId: docId,
    semana: { inicio, fin },
    resumen: payload.resumenSemanal,
  };
}

// Programación de respaldo automático semanal
function iniciarCronSemanal(db) {
  inicializarFirebase();

  cron.schedule(
    '0 23 * * 0',
    async () => {
      try {
        console.log('[Cron Semanal] Iniciando respaldo semanal en Firebase (Domingo 23:00)...');
        const res = await respaldarSemanaEnFirebase(db, 'cron_domingo_23h');
        console.log('[Cron Semanal] Respaldo completado:', res.documentoId);
      } catch (err) {
        console.error('[Cron Semanal] Error al respaldar en Firebase:', err.message);
      }
    },
    { timezone: 'America/Guayaquil' }
  );

  console.log('[Cron Semanal] Programado: Domingos a las 23:00 (America/Guayaquil) -> Firebase.');
}

// Exportaciones
module.exports = {
  respaldarLocalAlSalir,
  respaldarSemanaEnFirebase,
  iniciarCronSemanal,
};