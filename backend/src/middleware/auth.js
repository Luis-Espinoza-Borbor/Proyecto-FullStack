'use strict';

// Dependencias y errores
const { unauthorized, forbidden } = require('../errors');
const servicioAuth = require('../services/auth');

// Validación de token Bearer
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

// Verificación de sesión activa
function requerirAuth(req, res, next) {
  if (!req.usuario) throw unauthorized('Debes iniciar sesión para acceder a este recurso');
  next();
}

// Control de permisos por rol
function requerirRol(...roles) {
  return (req, res, next) => {
    if (req.usuario && !roles.includes(req.usuario.rol)) {
      throw forbidden('No tienes permisos suficientes para esta operación');
    }
    next();
  };
}

// Exportaciones
module.exports = { adjuntarUsuario, requerirAuth, requerirRol };