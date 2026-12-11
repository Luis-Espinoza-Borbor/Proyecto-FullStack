'use strict';

const express = require('express');
const cors = require('cors');
const { HttpError, notFound } = require('./errors');
const authService = require('./services/auth');
const backups = require('./services/backups');

const authRoutes = require('./routes/auth');
const canchasRoutes = require('./routes/canchas');
const bloqueosRoutes = require('./routes/bloqueos');
const clientesRoutes = require('./routes/clientes');
const reservasRoutes = require('./routes/reservas');
const pagosRoutes = require('./routes/pagos');
const configuracionRoutes = require('./routes/configuracion');
const dashboardRoutes = require('./routes/dashboard');

function crearApp(db) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/salud', (_req, res) => {
    res.json({ ok: true, servicio: 'canchapro-api' });
  });

  app.post('/api/auth/logout', async (req, res, next) => {
    try {
      const auth = req.headers.authorization || '';
      const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : null;
      const usuario = token && typeof authService.verificarToken === 'function'
        ? authService.verificarToken(db, token)
        : token
        ? db
            .prepare(
              `SELECT u.id, u.nombre, u.correo, u.rol
               FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
               WHERE s.token = ?`
            )
            .get(token)
        : null;

      const respaldo = await backups.respaldarLocalAlSalir(db, usuario);
      if (token) {
        db.prepare('DELETE FROM sesiones WHERE token = ?').run(token);
      }

      res.json({
        mensaje: 'Sesión cerrada y respaldo local guardado correctamente',
        respaldo,
      });
    } catch (e) {
      next(e);
    }
  });

  app.post('/api/backups/firebase-semanal', async (req, res, next) => {
    try {
      const resultado = await backups.respaldarSemanaEnFirebase(db, 'manual_admin');
      res.json(resultado);
    } catch (e) {
      next(e);
    }
  });

  app.get('/api/dashboard/analiticas', (req, res, next) => {
    try {
      const auth = req.headers.authorization || '';
      const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
      const usuario = token
        ? db
            .prepare(
              `SELECT u.id, u.rol FROM sesiones s
               JOIN usuarios u ON u.id = s.usuario_id
               WHERE s.token = ? AND u.activo = 1`
            )
            .get(token)
        : null;

      if (!usuario || usuario.rol !== 'admin') {
        return res.status(403).json({ error: 'Acceso exclusivo para el administrador' });
      }

      const hoyStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' }).format(new Date());
      const inicioMes = `${hoyStr.slice(0, 7)}-01`;
      const desde = /^\d{4}-\d{2}-\d{2}$/.test(req.query.desde) ? req.query.desde : inicioMes;
      const hasta = /^\d{4}-\d{2}-\d{2}$/.test(req.query.hasta) ? req.query.hasta : hoyStr;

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

      const mapaHoras = new Map();
      for (let h = 8; h <= 22; h++) {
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

  app.use('/api/auth', authRoutes(db));
  app.use('/api/canchas', canchasRoutes(db));
  app.use('/api/bloqueos', bloqueosRoutes(db));
  app.use('/api/clientes', clientesRoutes(db));
  app.use('/api/reservas', reservasRoutes(db));
  app.use('/api/pagos', pagosRoutes(db));
  app.use('/api/configuracion', configuracionRoutes(db));
  app.use('/api/dashboard', dashboardRoutes(db));

  app.use((req, _res, next) => {
    next(notFound(`Ruta no encontrada: ${req.method} ${req.originalUrl}`));
  });

  app.use((err, _req, res, _next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      return res.status(400).json({ error: 'El cuerpo de la petición no es JSON válido' });
    }
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.message });
    }
    console.error(err);
    res.status(500).json({ error: 'Error interno del servidor' });
  });

  return app;
}

module.exports = { crearApp };