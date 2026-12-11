'use strict';

// Dependencias y utilidades
const { Router } = require('express');
const servicio = require('../services/reservas');
const { parseId } = require('../util');

// Definición de rutas de reservas
module.exports = (db) => {
  const router = Router();

  // Listado y filtrado de reservas
  router.get('/', (req, res) => res.json(servicio.listar(db, req.query)));

  // Consulta de disponibilidad horaria
  router.get('/disponibilidad', (req, res) => res.json(servicio.disponibilidad(db, req.query)));

  // Reprogramación de reserva
  router.post('/reprogramar', (req, res) => res.json(servicio.reprogramar(db, req.body)));

  // Consulta de reserva por ID
  router.get('/:id', (req, res) => res.json(servicio.obtener(db, parseId(req.params.id))));

  // Registro de nueva reserva
  router.post('/', (req, res) => {
    const reserva = servicio.crear(db, req.body);
    res.status(201).location(`/api/reservas/${reserva.id}`).json(reserva);
  });

  // Actualización de reserva
  router.put('/:id', (req, res) => res.json(servicio.actualizar(db, parseId(req.params.id), req.body)));

  // Cancelación de reserva
  router.patch('/:id/cancelar', (req, res) => res.json(servicio.cancelar(db, parseId(req.params.id))));

  // Marcado de inasistencia
  router.patch('/:id/no-asistio', (req, res) => res.json(servicio.marcarNoAsistio(db, parseId(req.params.id))));

  return router;
};