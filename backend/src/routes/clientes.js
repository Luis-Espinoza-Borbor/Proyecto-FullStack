'use strict';

// Dependencias y utilidades
const { Router } = require('express');
const servicio = require('../services/clientes');
const { parseId } = require('../util');

// Definición de rutas de clientes
module.exports = (db) => {
  const router = Router();

  // Listado y búsqueda de clientes
  router.get('/', (req, res) => res.json(servicio.listar(db, req.query)));

  // Historial de reservas por cliente
  router.get('/:id/reservas', (req, res) => res.json(servicio.listarReservas(db, parseId(req.params.id))));

  // Consulta de cliente por ID
  router.get('/:id', (req, res) => res.json(servicio.obtener(db, parseId(req.params.id))));

  // Registro de nuevo cliente
  router.post('/', (req, res) => {
    const cliente = servicio.crear(db, req.body);
    res.status(201).location(`/api/clientes/${cliente.id}`).json(cliente);
  });

  // Actualización de datos del cliente
  router.put('/:id', (req, res) => {
    res.json(servicio.actualizar(db, parseId(req.params.id), req.body));
  });

  // Eliminación de cliente
  router.delete('/:id', (req, res) => {
    res.json(servicio.eliminar(db, parseId(req.params.id)));
  });

  return router;
};