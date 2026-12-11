'use strict';

// Dependencias y middleware
const { Router } = require('express');
const servicio = require('../services/configuracion');
const { requerirRol } = require('../middleware/auth');

// Definición de rutas de configuración
module.exports = (db) => {
  const router = Router();

  // Consulta de configuración del sistema
  router.get('/', (req, res) => res.json(servicio.obtener(db)));

  // Actualización de parámetros de configuración
  router.put('/', requerirRol('admin'), (req, res) => res.json(servicio.actualizar(db, req.body)));

  return router;
};