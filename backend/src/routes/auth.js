'use strict';

const { Router } = require('express');
const servicio = require('../services/auth');
const { requerirAuth } = require('../middleware/auth');

module.exports = (db) => {
  const router = Router();

  // POST /api/auth/login
  router.post('/login', (req, res) => res.json(servicio.login(db, req.body)));

  // GET /api/auth/me
  router.get('/me', requerirAuth, (req, res) => res.json(req.usuario));

  return router;
};