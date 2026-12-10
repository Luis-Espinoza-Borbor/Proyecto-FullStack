'use strict';

const { Router } = require('express');
const servicio = require('../services/canchas');
const { parseId } = require('../util');
const { requerirRol } = require('../middleware/auth');

module.exports = (db) => {
  const router = Router();

  // DELETE /api/bloqueos/{id}
  router.delete('/:id', requerirRol('admin'), (req, res) => {
    res.json(servicio.eliminarBloqueo(db, parseId(req.params.id)));
  });

  return router;
};