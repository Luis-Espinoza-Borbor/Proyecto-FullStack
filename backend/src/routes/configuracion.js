'use strict';

const { Router } = require('express');
const servicio = require('../services/configuracion');
const { requerirRol } = require('../middleware/auth');

module.exports = (db) => {
  const router = Router();

  // GET /api/configuracion
  router.get('/', (req, res) => res.json(servicio.obtener(db)));

  // PUT /api/configuracion
  router.put('/', requerirRol('admin'), (req, res) => res.json(servicio.actualizar(db, req.body)));

  return router;
};