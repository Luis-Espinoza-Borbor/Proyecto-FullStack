'use strict';

const { Router } = require('express');
const servicio = require('../services/clientes');
const { parseId } = require('../util');

module.exports = (db) => {
  const router = Router();

  // GET /api/clientes?q=texto
  router.get('/', (req, res) => res.json(servicio.listar(db, req.query)));

  // GET /api/clientes/{id}/reservas
  router.get('/:id/reservas', (req, res) => res.json(servicio.listarReservas(db, parseId(req.params.id))));

  // GET /api/clientes/{id}
  router.get('/:id', (req, res) => res.json(servicio.obtener(db, parseId(req.params.id))));

  // POST /api/clientes
  router.post('/', (req, res) => {
    const cliente = servicio.crear(db, req.body);
    res.status(201).location(`/api/clientes/${cliente.id}`).json(cliente);
  });

  // PUT /api/clientes/{id}
  router.put('/:id', (req, res) => {
    res.json(servicio.actualizar(db, parseId(req.params.id), req.body));
  });

  // DELETE /api/clientes/{id}
  router.delete('/:id', (req, res) => {
    res.json(servicio.eliminar(db, parseId(req.params.id)));
  });

  return router;
};