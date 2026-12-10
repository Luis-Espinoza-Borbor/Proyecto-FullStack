'use strict';

const express = require('express');
const { openDb } = require('./db');
const { HttpError } = require('./errors');
const { adjuntarUsuario } = require('./middleware/auth');

/**
 * Crea la aplicación Express. Recibe la base de datos para poder usar una en memoria en las pruebas.
 */
function createApp(db = openDb()) {
  const app = express();
  const origenPermitido = process.env.CORS_ORIGIN || 'http://localhost:5173'; // frontend React (Vite)

  app.use(express.json());

  // CORS para que el frontend React pueda consumir la API.
  app.use((req, res, next) => {
    res.set({
      'Access-Control-Allow-Origin': origenPermitido,
      'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    });
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });

  app.use(adjuntarUsuario(db));

  app.use('/api/auth', require('./routes/auth')(db));
  app.use('/api/canchas', require('./routes/canchas')(db));
  app.use('/api/bloqueos', require('./routes/bloqueos')(db));
  app.use('/api/clientes', require('./routes/clientes')(db));
  app.use('/api/reservas', require('./routes/reservas')(db));
  app.use('/api/pagos', require('./routes/pagos')(db));
  app.use('/api/dashboard', require('./routes/dashboard')(db));
  app.use('/api/configuracion', require('./routes/configuracion')(db));

  app.use((req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.message, ...(err.detalles ? { detalles: err.detalles } : {}) });
    }
    if (err && err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'El cuerpo de la petición no es un JSON válido' });
    }
    console.error(err);
    return res.status(500).json({ error: 'Error interno del servidor' });
  });

  return app;
}

module.exports = { createApp };