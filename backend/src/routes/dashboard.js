'use strict';

// Dependencias y middleware
const { Router } = require('express');
const servicio = require('../services/dashboard');
const configuracion = require('../services/configuracion');
const { requerirRol } = require('../middleware/auth');

// Definición de rutas del panel principal
module.exports = (db) => {
  const router = Router();

  // Resumen diario del panel principal
  router.get('/resumen', (req, res) => res.json(servicio.resumen(db, req.query)));

  // Consulta de analíticas y métricas del administrador
  router.get('/analiticas', requerirRol('admin'), (req, res, next) => {
    try {
      const hoyStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' }).format(new Date());
      const [anioStr, mesStr] = hoyStr.split('-');
      const ultimoDia = new Date(Number(anioStr), Number(mesStr), 0).getDate();
      const inicioMes = `${anioStr}-${mesStr}-01`;
      const finMes = `${anioStr}-${mesStr}-${String(ultimoDia).padStart(2, '0')}`;

      const desde = /^\d{4}-\d{2}-\d{2}$/.test(req.query.desde) ? req.query.desde : inicioMes;
      const hasta = /^\d{4}-\d{2}-\d{2}$/.test(req.query.hasta) ? req.query.hasta : finMes;

      const reservas = db
        .prepare(
          `SELECT r.id, r.fecha, r.hora_inicio, r.valor_total, r.estado,
                  ca.id AS cancha_id, ca.nombre AS cancha_nombre,
                  cl.nombre AS cliente_nombre, cl.telefono AS cliente_telefono,
                  COALESCE((SELECT SUM(p.monto) FROM pagos p WHERE p.reserva_id = r.id), 0) AS abonado
           FROM reservas r
           JOIN canchas ca ON ca.id = r.cancha_id
           JOIN clientes cl ON cl.id = r.cliente_id
           WHERE r.fecha BETWEEN ? AND ? AND r.estado <> 'cancelado'
           ORDER BY r.fecha ASC, r.hora_inicio ASC`
        )
        .all(desde, hasta);

      const pagos = db
        .prepare(
          `SELECT p.id, p.monto, p.tipo, p.metodo, p.fecha_pago, p.referencia,
                  r.fecha AS fecha_reserva, ca.nombre AS cancha_nombre, cl.nombre AS cliente_nombre
           FROM pagos p
           JOIN reservas r ON r.id = p.reserva_id
           JOIN canchas ca ON ca.id = r.cancha_id
           JOIN clientes cl ON cl.id = r.cliente_id
           WHERE p.fecha_pago BETWEEN ? AND ?`
        )
        .all(desde, hasta);

      const diasNombres = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
      const ordenDias = [1, 2, 3, 4, 5, 6, 0];
      const mapaDias = new Map(
        ordenDias.map((d) => [d, { diaIndex: d, dia: diasNombres[d], reservas: 0, ingresos: 0, facturado: 0 }])
      );

      const cfg = configuracion.leerPlano(db);
      const mapaHoras = new Map();
      for (let h = cfg.apertura; h < cfg.cierre; h++) {
        const label = `${String(h).padStart(2, '0')}:00`;
        mapaHoras.set(h, { hora: label, reservas: 0, ingresos: 0, facturado: 0 });
      }

      const mapaCanchas = new Map();

      for (const r of reservas) {
        const dt = new Date(`${r.fecha}T12:00:00`);
        const dIdx = dt.getDay();
        const itemDia = mapaDias.get(dIdx);
        if (itemDia) {
          itemDia.reservas += 1;
          itemDia.ingresos = Number((itemDia.ingresos + Number(r.abonado)).toFixed(2));
          itemDia.facturado = Number((itemDia.facturado + Number(r.valor_total)).toFixed(2));
        }

        const itemHora = mapaHoras.get(r.hora_inicio);
        if (itemHora) {
          itemHora.reservas += 1;
          itemHora.ingresos = Number((itemHora.ingresos + Number(r.abonado)).toFixed(2));
          itemHora.facturado = Number((itemHora.facturado + Number(r.valor_total)).toFixed(2));
        }

        if (!mapaCanchas.has(r.cancha_id)) {
          mapaCanchas.set(r.cancha_id, {
            canchaId: r.cancha_id,
            cancha: r.cancha_nombre,
            reservas: 0,
            ingresos: 0,
            porCobrar: 0,
          });
        }
        const itemCancha = mapaCanchas.get(r.cancha_id);
        itemCancha.reservas += 1;
        itemCancha.ingresos = Number((itemCancha.ingresos + Number(r.abonado)).toFixed(2));
        itemCancha.porCobrar = Number(
          (itemCancha.porCobrar + Math.max(0, Number(r.valor_total) - Number(r.abonado))).toFixed(2)
        );
      }

      const porDia = ordenDias.map((d) => mapaDias.get(d));
      const porHora = Array.from(mapaHoras.values());
      const porCancha = Array.from(mapaCanchas.values()).sort((a, b) => b.reservas - a.reservas);

      const diaPico = [...porDia].sort((a, b) => b.reservas - a.reservas)[0] || null;
      const horaPico = [...porHora].sort((a, b) => b.reservas - a.reservas)[0] || null;

      const totalFacturado = Number(reservas.reduce((acc, r) => acc + Number(r.valor_total), 0).toFixed(2));
      const totalRecaudado = Number(reservas.reduce((acc, r) => acc + Number(r.abonado), 0).toFixed(2));
      const totalPendiente = Number(Math.max(0, totalFacturado - totalRecaudado).toFixed(2));
      const totalEfectivo = Number(
        pagos.filter((p) => p.metodo === 'efectivo').reduce((acc, p) => acc + Number(p.monto), 0).toFixed(2)
      );
      const totalTransferencia = Number(
        pagos.filter((p) => p.metodo === 'transferencia').reduce((acc, p) => acc + Number(p.monto), 0).toFixed(2)
      );

      res.json({
        rango: { desde, hasta },
        kpis: {
          totalReservas: reservas.length,
          totalFacturado,
          totalRecaudado,
          totalPendiente,
          totalEfectivo,
          totalTransferencia,
          diaPico: diaPico && diaPico.reservas > 0 ? diaPico : null,
          horaPico: horaPico && horaPico.reservas > 0 ? horaPico : null,
        },
        porDia,
        porHora,
        porCancha,
        detalleReservas: reservas.map((r) => ({
          id: r.id,
          fecha: r.fecha,
          hora: `${String(r.hora_inicio).padStart(2, '0')}:00`,
          cancha: r.cancha_nombre,
          cliente: r.cliente_nombre,
          telefono: r.cliente_telefono,
          valorTotal: Number(r.valor_total),
          abonado: Number(r.abonado),
          saldo: Number(Math.max(0, Number(r.valor_total) - Number(r.abonado)).toFixed(2)),
          estado: r.estado,
        })),
      });
    } catch (e) {
      next(e);
    }
  });

  return router;
};