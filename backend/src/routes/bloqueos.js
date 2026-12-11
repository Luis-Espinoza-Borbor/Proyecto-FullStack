'use strict';

// Dependencias y middleware
const { Router } = require('express');
const servicio = require('../services/canchas');
const { parseId } = require('../util');
const { requerirRol } = require('../middleware/auth');

// Definición de rutas de bloqueos
module.exports = (db) => {
  const router = Router();

  // Eliminación de bloqueo por ID
  router.delete('/:id', requerirRol('admin'), (req, res) => {
    res.json(servicio.eliminarBloqueo(db, parseId(req.params.id)));
  });

  return router;
};