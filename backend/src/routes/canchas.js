'use strict';

// Dependencias y middleware
const { Router } = require('express');
const servicio = require('../services/canchas');
const { parseId } = require('../util');
const { requerirRol } = require('../middleware/auth');

// Definición de rutas de canchas
module.exports = (db) => {
  const router = Router();

  // Listado de canchas
  router.get('/', (req, res) => res.json(servicio.listar(db, req.query)));

  // Consulta de cancha por ID
  router.get('/:id', (req, res) => res.json(servicio.obtener(db, parseId(req.params.id))));

  // Creación de cancha
  router.post('/', requerirRol('admin'), (req, res) => {
    const cancha = servicio.crear(db, req.body);
    res.status(201).location(`/api/canchas/${cancha.id}`).json(cancha);
  });

  // Actualización de cancha
  router.put('/:id', requerirRol('admin'), (req, res) => {
    res.json(servicio.actualizar(db, parseId(req.params.id), req.body));
  });

  // Eliminación de cancha
  router.delete('/:id', requerirRol('admin'), (req, res) => {
    res.json(servicio.eliminar(db, parseId(req.params.id)));
  });

  // Registro de bloqueo horario en cancha
  router.post('/:id/bloqueos', requerirRol('admin'), (req, res) => {
    const bloqueo = servicio.crearBloqueo(db, parseId(req.params.id), req.body);
    res.status(201).location(`/api/bloqueos/${bloqueo.id}`).json(bloqueo);
  });

  return router;
};