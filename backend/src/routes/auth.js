'use strict';

// Dependencias y middleware
const { Router } = require('express');
const servicio = require('../services/auth');
const backups = require('../services/backups');
const { requerirAuth } = require('../middleware/auth');

// Definición de rutas de autenticación
module.exports = (db) => {
  const router = Router();

  // Inicio de sesión
  router.post('/login', (req, res) => res.json(servicio.login(db, req.body)));

  // Consulta de usuario autenticado
  router.get('/me', requerirAuth, (req, res) => res.json(req.usuario));

  // Cierre de sesión y respaldo local automático
  router.post('/logout', async (req, res, next) => {
    try {
      const auth = req.headers.authorization || '';
      const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : null;
      let usuario = null;

      if (token) {
        try {
          usuario = servicio.obtenerPorToken(db, token);
        } catch {
          usuario = null;
        }
      }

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

  return router;
};