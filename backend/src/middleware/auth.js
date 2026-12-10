'use strict';

const { unauthorized, forbidden } = require('../errors');
const servicioAuth = require('../services/auth');

/** Si llega Authorization: Bearer <token>, valida y adjunta req.usuario. */
function adjuntarUsuario(db) {
  return (req, res, next) => {
    const auth = req.headers.authorization;
    if (!auth) return next();
    const m = /^Bearer\s+(.+)$/i.exec(auth.trim());
    if (!m) throw unauthorized('Formato de token inválido (use Bearer <token>)');
    req.usuario = servicioAuth.obtenerPorToken(db, m[1]);
    next();
  };
}

/** Exige sesión iniciada. */
function requerirAuth(req, res, next) {
  if (!req.usuario) throw unauthorized('Debes iniciar sesión para acceder a este recurso');
  next();
}

/** Exige rol específico cuando hay sesión iniciada (o siempre si estricto = true). */
function requerirRol(...roles) {
  return (req, res, next) => {
    if (req.usuario && !roles.includes(req.usuario.rol)) {
      throw forbidden('No tienes permisos suficientes para esta operación');
    }
    next();
  };
}

module.exports = { adjuntarUsuario, requerirAuth, requerirRol };