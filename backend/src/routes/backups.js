'use strict';

// Dependencias y middleware
const { Router } = require('express');
const backups = require('../services/backups');
const { requerirRol } = require('../middleware/auth');

// Definición de rutas de respaldos
module.exports = (db) => {
  const router = Router();

  // Ejecución manual de respaldo semanal en Firebase
  router.post('/firebase-semanal', requerirRol('admin'), async (_req, res, next) => {
    try {
      const resultado = await backups.respaldarSemanaEnFirebase(db, 'manual_admin');
      res.json(resultado);
    } catch (e) {
      next(e);
    }
  });

  return router;
};