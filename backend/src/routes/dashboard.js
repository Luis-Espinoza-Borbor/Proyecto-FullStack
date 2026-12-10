'use strict';

const { Router } = require('express');
const servicio = require('../services/dashboard');

module.exports = (db) => {
  const router = Router();

  // GET /api/dashboard/resumen?fecha=AAAA-MM-DD   (por defecto, hoy)
  router.get('/resumen', (req, res) => res.json(servicio.resumen(db, req.query)));

  return router;
};
