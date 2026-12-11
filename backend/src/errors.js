'use strict';

// Clase base para errores HTTP personalizados
class HttpError extends Error {
  constructor(status, message, detalles) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.detalles = detalles;
  }
}

// Constructores de respuestas de error estándar
const badRequest = (mensaje, detalles) => new HttpError(400, mensaje, detalles);
const unauthorized = (mensaje = 'No autorizado') => new HttpError(401, mensaje);
const forbidden = (mensaje = 'No tienes permisos para realizar esta acción') => new HttpError(403, mensaje);
const notFound = (mensaje) => new HttpError(404, mensaje);
const conflict = (mensaje) => new HttpError(409, mensaje);

// Exportaciones
module.exports = { HttpError, badRequest, unauthorized, forbidden, notFound, conflict };