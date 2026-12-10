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

  // Cierre de sesión con respaldo local automático (Admin o Recepcionista)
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

  // Respaldo semanal manual en Firebase
  app.post('/api/backups/firebase-semanal', async (req, res, next) => {
    try {
      const resultado = await backups.respaldarSemanaEnFirebase(db, 'manual_admin');
      res.json(resultado);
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