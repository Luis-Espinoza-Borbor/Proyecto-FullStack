'use strict';

// Dependencias, servicios y enrutadores
const express = require('express');
const cors = require('cors');
const { HttpError, notFound } = require('./errors');
const whatsapp = require('./services/whatsapp');

const authRoutes = require('./routes/auth');
const canchasRoutes = require('./routes/canchas');
const bloqueosRoutes = require('./routes/bloqueos');
const clientesRoutes = require('./routes/clientes');
const reservasRoutes = require('./routes/reservas');
const pagosRoutes = require('./routes/pagos');
const configuracionRoutes = require('./routes/configuracion');
const dashboardRoutes = require('./routes/dashboard');
const backupsRoutes = require('./routes/backups');

// Configuración principal de la aplicación Express
function crearApp(db) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '256kb' }));

  // Verificación de estado del servicio
  app.get('/api/salud', (_req, res) => {
    res.json({ ok: true, servicio: 'canchapro-api' });
  });

  // Notificaciones automáticas y manuales por WhatsApp
  app.post('/api/reservas', (req, res, next) => {
    const originalJson = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode === 201 && body?.id && !req.body?.silenciarWhatsapp) {
        whatsapp.notificarConfirmacionReserva(db, body.id).catch((err) => {
          console.error('[WhatsApp Confirmación]:', err.message);
        });
      }
      return originalJson(body);
    };
    next();
  });

  app.post('/api/reservas/:id/recordatorio-whatsapp', async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const resultado = await whatsapp.notificarRecordatorioReserva(db, id);
      res.json(resultado);
    } catch (e) {
      next(e);
    }
  });

  // Registro de rutas modulares de la API
  app.use('/api/auth', authRoutes(db));
  app.use('/api/canchas', canchasRoutes(db));
  app.use('/api/bloqueos', bloqueosRoutes(db));
  app.use('/api/clientes', clientesRoutes(db));
  app.use('/api/reservas', reservasRoutes(db));
  app.use('/api/pagos', pagosRoutes(db));
  app.use('/api/configuracion', configuracionRoutes(db));
  app.use('/api/dashboard', dashboardRoutes(db));
  app.use('/api/backups', backupsRoutes(db));

  // Manejo de rutas no encontradas y errores globales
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

// Exportaciones
module.exports = { crearApp };