'use strict';

const { Router } = require('express');
const servicio = require('../services/reservas');
const { parseId } = require('../util');

module.exports = (db) => {
  const router = Router();

  // GET /api/reservas?fecha=AAAA-MM-DD&canchaId=1&clienteId=2&estado=reservado
  router.get('/', (req, res) => res.json(servicio.listar(db, req.query)));

  // GET /api/reservas/disponibilidad?fecha=AAAA-MM-DD&canchaId=1
  router.get('/disponibilidad', (req, res) => res.json(servicio.disponibilidad(db, req.query)));

  // POST /api/reservas/reprogramar
  router.post('/reprogramar', (req, res) => res.json(servicio.reprogramar(db, req.body)));

  // GET /api/reservas/{id}
  router.get('/:id', (req, res) => res.json(servicio.obtener(db, parseId(req.params.id))));

  // POST /api/reservas
  router.post('/', (req, res) => {
    const reserva = servicio.crear(db, req.body);
    res.status(201).location(`/api/reservas/${reserva.id}`).json(reserva);
  });

  // PUT /api/reservas/{id}
  router.put('/:id', (req, res) => res.json(servicio.actualizar(db, parseId(req.params.id), req.body)));

  // PATCH /api/reservas/{id}/cancelar
  router.patch('/:id/cancelar', (req, res) => res.json(servicio.cancelar(db, parseId(req.params.id))));

  // PATCH /api/reservas/{id}/no-asistio
  router.patch('/:id/no-asistio', (req, res) => res.json(servicio.marcarNoAsistio(db, parseId(req.params.id))));

  return router;
};