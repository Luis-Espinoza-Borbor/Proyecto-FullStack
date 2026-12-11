'use strict';

// Dependencias y librerías de WhatsApp
const path = require('node:path');
const cron = require('node-cron');
const pino = require('pino');
const qrcode = require('qrcode-terminal');
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} = require('@whiskeysockets/baileys');

// Estado de conexión del socket
let sock = null;
let conectado = false;

// Formateo de teléfono y fechas
function normalizarTelefonoEcuador(telefono) {
  const limpio = String(telefono || '').replace(/\D/g, '');
  if (!limpio) return '';
  if (limpio.startsWith('593')) return limpio;
  if (limpio.startsWith('0') && limpio.length === 10) return `593${limpio.slice(1)}`;
  if (limpio.length === 9) return `593${limpio}`;
  return limpio;
}

function mananaGuayaquil() {
  const d = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Guayaquil' }));
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatoHoraStr(h) {
  return `${String(Number(h)).padStart(2, '0')}:00`;
}

// Consolidación de bloques consecutivos por cliente
function obtenerGrupoReserva(db, reservaId) {
  const base = db
    .prepare(
      `SELECT r.*, ca.nombre AS cancha_nombre, cl.nombre AS cliente_nombre, cl.telefono AS cliente_telefono
       FROM reservas r
       JOIN canchas ca ON ca.id = r.cancha_id
       JOIN clientes cl ON cl.id = r.cliente_id
       WHERE r.id = ?`
    )
    .get(reservaId);

  if (!base) return null;

  const delDia = db
    .prepare(
      `SELECT r.*,
              COALESCE((SELECT SUM(p.monto) FROM pagos p WHERE p.reserva_id = r.id), 0) AS abonado
       FROM reservas r
       WHERE r.cliente_id = ?
         AND r.cancha_id = ?
         AND r.fecha = ?
         AND r.estado IN ('reservado', 'pagado')
       ORDER BY r.hora_inicio ASC`
    )
    .all(base.cliente_id, base.cancha_id, base.fecha);

  const bloques = [];
  let actual = [];

  for (const item of delDia) {
    if (actual.length === 0) {
      actual.push(item);
    } else {
      const anterior = actual[actual.length - 1];
      if (Number(item.hora_inicio) === Number(anterior.hora_inicio) + 1) {
        actual.push(item);
      } else {
        bloques.push(actual);
        actual = [item];
      }
    }
  }
  if (actual.length > 0) bloques.push(actual);

  const grupo = bloques.find((b) => b.some((x) => x.id === base.id)) || [base];

  const horaInicio = Number(grupo[0].hora_inicio);
  const horaFin = Number(grupo[grupo.length - 1].hora_inicio) + 1;
  const duracion = grupo.length;
  const valorTotal = grupo.reduce((acc, x) => acc + Number(x.valor_total || 0), 0);
  const abonado = grupo.reduce((acc, x) => acc + Number(x.abonado || 0), 0);
  const saldo = Math.max(0, valorTotal - abonado);

  return {
    ids: grupo.map((x) => x.id),
    cliente_nombre: base.cliente_nombre,
    cliente_telefono: base.cliente_telefono,
    cancha_nombre: base.cancha_nombre,
    fecha: base.fecha,
    rangoHorario: `De ${formatoHoraStr(horaInicio)} a ${formatoHoraStr(horaFin)} (${duracion} ${duracion === 1 ? 'hora' : 'horas'})`,
    valorTotal,
    abonado,
    saldo,
  };
}

// Plantillas de mensajes
function construirMensajeConfirmacion(g) {
  return (
    `*CanchaPro Guayaquil* - Reserva Confirmada\n\n` +
    `Hola *${g.cliente_nombre}*, tu reserva quedó agendada:\n` +
    `• *Cancha:* ${g.cancha_nombre}\n` +
    `• *Fecha:* ${g.fecha}\n` +
    `• *Horario:* ${g.rangoHorario}\n` +
    `• *Total:* $${g.valorTotal.toFixed(2)}\n` +
    `• *Abonado:* $${g.abonado.toFixed(2)}\n` +
    `• *Saldo pendiente:* $${g.saldo.toFixed(2)}\n\n` +
    `¡Te esperamos 10 minutos antes!`
  );
}

function construirMensajeRecordatorio(g) {
  return (
    `*CanchaPro Guayaquil* - Recordatorio de Reserva\n\n` +
    `Hola *${g.cliente_nombre}*, te recordamos tu reserva de mañana:\n` +
    `• *Cancha:* ${g.cancha_nombre}\n` +
    `• *Fecha:* ${g.fecha}\n` +
    `• *Horario:* ${g.rangoHorario}\n` +
    (g.saldo > 0 ? `• *Saldo pendiente en caja:* $${g.saldo.toFixed(2)}\n` : `• *Estado:* Pagado completo\n`) +
    `\nSi necesitas reprogramar, contáctanos con anticipación.`
  );
}

// Inicialización y conexión QR de WhatsApp
async function conectarWhatsApp() {
  try {
    const authDir = path.join(__dirname, '..', '..', 'whatsapp-auth');
    const { state, saveCreds } = await useMultiFileAuthState(authDir);
    const { version } = await fetchLatestBaileysVersion();

    sock = makeWASocket({
      version,
      auth: state,
      logger: pino({ level: 'silent' }),
      browser: ['CanchaPro', 'Chrome', '1.0.0'],
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', (update) => {
      const { connection, lastDisconnect, qr } = update;
      if (qr) {
        console.log('\n[WhatsApp] Escanea este código QR con tu WhatsApp:');
        qrcode.generate(qr, { small: true });
      }
      if (connection === 'open') {
        conectado = true;
        console.log('[WhatsApp] Conectado y listo para envíos automáticos.');
      }
      if (connection === 'close') {
        conectado = false;
        const code = lastDisconnect?.error?.output?.statusCode;
        if (code !== DisconnectReason.loggedOut) {
          setTimeout(conectarWhatsApp, 4000);
        }
      }
    });
  } catch (err) {
    console.error('[WhatsApp] Error al iniciar:', err.message);
  }
}

// Envío de mensaje directo
async function enviarMensajeWhatsApp(telefono, mensaje) {
  const numero = normalizarTelefonoEcuador(telefono);
  if (!numero) throw new Error('Número de teléfono inválido');

  const urlWeb = `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;

  if (!sock || !conectado) {
    return { enviado: false, modo: 'enlace_web', numero, urlWeb, detalleMeta: 'Escanea primero el QR en la terminal del backend' };
  }

  const jid = `${numero}@s.whatsapp.net`;
  await sock.sendMessage(jid, { text: mensaje });
  console.log(`[WhatsApp Enviado -> +${numero}]`);

  return { enviado: true, modo: 'baileys', numero, urlWeb };
}

// Notificaciones de confirmación y recordatorio
async function notificarConfirmacionReserva(db, reservaId) {
  const grupo = obtenerGrupoReserva(db, reservaId);
  if (!grupo) return null;
  const texto = construirMensajeConfirmacion(grupo);
  return enviarMensajeWhatsApp(grupo.cliente_telefono, texto);
}

async function notificarRecordatorioReserva(db, reservaId) {
  const grupo = obtenerGrupoReserva(db, reservaId);
  if (!grupo) throw new Error('Reserva no encontrada');
  const texto = construirMensajeRecordatorio(grupo);
  const resultado = await enviarMensajeWhatsApp(grupo.cliente_telefono, texto);

  if (resultado.enviado) {
    try {
      const stmt = db.prepare('UPDATE reservas SET recordatorio_enviado = 1 WHERE id = ?');
      for (const id of grupo.ids) {
        stmt.run(id);
      }
    } catch {
    }
  }

  return resultado;
}

// Procesamiento y cron diario de recordatorios
async function procesarRecordatoriosManana(db) {
  const fechaManana = mananaGuayaquil();
  const pendientes = db
    .prepare(
      `SELECT r.id
       FROM reservas r
       WHERE r.fecha = ?
         AND r.estado IN ('reservado', 'pagado')
         AND COALESCE(r.recordatorio_enviado, 0) = 0
       ORDER BY r.hora_inicio ASC`
    )
    .all(fechaManana);

  let enviados = 0;
  for (const row of pendientes) {
    const siguePendiente = db
      .prepare('SELECT COALESCE(recordatorio_enviado, 0) AS enviado FROM reservas WHERE id = ?')
      .get(row.id);

    if (siguePendiente && siguePendiente.enviado === 1) continue;

    try {
      const res = await notificarRecordatorioReserva(db, row.id);
      if (res?.enviado) enviados += 1;
    } catch (err) {
      console.error(`[WhatsApp Cron] Error reserva #${row.id}:`, err.message);
    }
  }
  return { fecha: fechaManana, procesados: enviados };
}

function iniciarCronWhatsApp(db) {
  try {
    db.exec('ALTER TABLE reservas ADD COLUMN recordatorio_enviado INTEGER NOT NULL DEFAULT 0');
  } catch {
  }

  conectarWhatsApp();

  cron.schedule(
    '0 10 * * *',
    async () => {
      const res = await procesarRecordatoriosManana(db);
      console.log(`[WhatsApp Cron] Recordatorios ${res.fecha}: ${res.procesados} enviados.`);
    },
    { timezone: 'America/Guayaquil' }
  );

  console.log('[WhatsApp Cron] Programado: Diario 10:00 AM (America/Guayaquil) -> Recordatorios +1 día.');
}

// Exportaciones
module.exports = {
  notificarConfirmacionReserva,
  notificarRecordatorioReserva,
  procesarRecordatoriosManana,
  iniciarCronWhatsApp,
};