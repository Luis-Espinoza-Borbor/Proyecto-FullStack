'use strict';

const { Router } = require('express');
const servicio = require('../services/canchas');
const { parseId } = require('../util');
const { requerirRol } = require('../middleware/auth');

module.exports = (db) => {
  const router = Router();

  // GET /api/canchas?activa=true
  router.get('/', (req, res) => res.json(servicio.listar(db, req.query)));

  // GET /api/canchas/{id}
  router.get('/:id', (req, res) => res.json(servicio.obtener(db, parseId(req.params.id))));

  // POST /api/canchas
  router.post('/', requerirRol('admin'), (req, res) => {
    const cancha = servicio.crear(db, req.body);
    res.status(201).location(`/api/canchas/${cancha.id}`).json(cancha);
  });

  // PUT /api/canchas/{id}
  router.put('/:id', requerirRol('admin'), (req, res) => {
    res.json(servicio.actualizar(db, parseId(req.params.id), req.body));
  });

  // DELETE /api/canchas/{id}
  router.delete('/:id', requerirRol('admin'), (req, res) => {
    res.json(servicio.eliminar(db, parseId(req.params.id)));
  });

  // POST /api/canchas/{id}/bloqueos
  router.post('/:id/bloqueos', requerirRol('admin'), (req, res) => {
    const bloqueo = servicio.crearBloqueo(db, parseId(req.params.id), req.body);
    res.status(201).location(`/api/bloqueos/${bloqueo.id}`).json(bloqueo);
  });

  return router;
};