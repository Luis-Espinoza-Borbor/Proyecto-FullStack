'use strict';

const { Router } = require('express');
const servicio = require('../services/pagos');
const { parseId } = require('../util');

module.exports = (db) => {
  const router = Router();

  // GET /api/pagos?mes=AAAA-MM&reservaId=1
  router.get('/', (req, res) => res.json(servicio.listar(db, req.query)));

  // GET /api/pagos/pendientes
  router.get('/pendientes', (req, res) => res.json(servicio.pendientes(db)));

  // GET /api/pagos/{id}
  router.get('/:id', (req, res) => res.json(servicio.obtener(db, parseId(req.params.id))));

  // POST /api/pagos
  router.post('/', (req, res) => {
    const resultado = servicio.registrar(db, req.body);
    res.status(201).location(`/api/pagos/${resultado.pago.id}`).json(resultado);
  });

  return router;
};