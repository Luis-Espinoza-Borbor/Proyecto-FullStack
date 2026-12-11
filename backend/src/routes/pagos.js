'use strict';

// Dependencias y utilidades
const { Router } = require('express');
const servicio = require('../services/pagos');
const { parseId } = require('../util');

// Definición de rutas de pagos
module.exports = (db) => {
  const router = Router();

  // Listado y filtrado de pagos
  router.get('/', (req, res) => res.json(servicio.listar(db, req.query)));

  // Consulta de reservas con saldo pendiente
  router.get('/pendientes', (req, res) => res.json(servicio.pendientes(db)));

  // Consulta de pago por ID
  router.get('/:id', (req, res) => res.json(servicio.obtener(db, parseId(req.params.id))));

  // Registro de nuevo pago o abono
  router.post('/', (req, res) => {
    const resultado = servicio.registrar(db, req.body);
    res.status(201).location(`/api/pagos/${resultado.pago.id}`).json(resultado);
  });

  return router;
};