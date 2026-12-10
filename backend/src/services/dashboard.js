'use strict';

const { fecha, formatHora, redondear, hoy, horaActual } = require('../util');
const configuracion = require('./configuracion');
const reservas = require('./reservas');
const pagos = require('./pagos');

/** Datos del "Panel principal": tarjetas de resumen, agenda del día y alerta de saldos. */
function resumen(db, query = {}) {
  const f = query.fecha !== undefined ? fecha(query.fecha) : hoy();
  const cfg = configuracion.leerPlano(db);
  const delDia = reservas.listar(db, { fecha: f });

  const activas = db.prepare('SELECT id FROM canchas WHERE activa = 1 ORDER BY id').all();
  const ocupados = new Set(delDia.map((r) => `${r.cancha.id}|${r.horaInicio}`));
  const libre = (cancha, h) => !ocupados.has(`${cancha.id}|${formatHora(h)}`);

  // Si el día consultado es hoy, "disponible" se mide desde la hora actual; si no, desde la apertura.
  const base = f === hoy() ? Math.min(Math.max(horaActual(), cfg.apertura), cfg.cierre) : cfg.apertura;
  let disponibles = 0;
  let proximoTurnoLibre = null;
  if (base < cfg.cierre) {
    disponibles = activas.filter((c) => libre(c, base)).length;
    for (let h = base; h < cfg.cierre; h++) {
      if (activas.some((c) => libre(c, h))) {
        proximoTurnoLibre = formatHora(h);
        break;
      }
    }
  }

  const { ingresos } = db.prepare('SELECT COALESCE(SUM(monto), 0) AS ingresos FROM pagos WHERE fecha_pago = ?').get(f);
  const pendientes = pagos.pendientes(db);

  return {
    fecha: f,
    reservas: {
      total: delDia.length,
      confirmadas: delDia.filter((r) => r.estado === 'pagado').length,
      pendientes: delDia.filter((r) => r.estado === 'reservado').length,
    },
    canchas: { activas: activas.length, disponibles, proximoTurnoLibre },
    ingresosDia: redondear(ingresos),
    saldosPendientes: { monto: pendientes.montoPorCobrar, cantidad: pendientes.cantidad },
    agenda: delDia.map((r) => ({
      reservaId: r.id,
      hora: r.horaInicio,
      cancha: r.cancha.nombre,
      cliente: r.cliente.nombre,
      estado: r.estado,
      saldo: r.saldo,
    })),
    alerta:
      pendientes.cantidad > 0
        ? `${pendientes.cantidad} reserva${pendientes.cantidad === 1 ? '' : 's'} con saldo pendiente`
        : null,
  };
}

module.exports = { resumen };
