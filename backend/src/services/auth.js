'use strict';

// Dependencias y utilidades
const crypto = require('node:crypto');
const { unauthorized } = require('../errors');
const { cuerpo, texto } = require('../util');

// Verificación de contraseña encriptada
function verificarPassword(password, stored) {
  const [salt, keyHex] = String(stored || '').split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  return keyBuf.length === derived.length && crypto.timingSafeEqual(keyBuf, derived);
}

// Formateo de datos públicos del usuario
const mapearUsuario = (u) => ({
  id: u.id,
  nombre: u.nombre,
  correo: u.correo,
  rol: u.rol,
});

// Inicio de sesión y generación de token
function login(db, body) {
  body = cuerpo(body);
  const correo = texto(body.correo, 'correo', { requerido: true, max: 120 }).toLowerCase();
  const password = texto(body.password, 'password', { requerido: true, max: 120 });

  const usuario = db.prepare('SELECT * FROM usuarios WHERE lower(correo) = ? AND activo = 1').get(correo);
  if (!usuario || !verificarPassword(password, usuario.password_hash)) {
    throw unauthorized('Credenciales incorrectas');
  }

  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sesiones (token, usuario_id) VALUES (?, ?)').run(token, usuario.id);

  return { token, usuario: mapearUsuario(usuario) };
}

// Validación de sesión mediante token
function obtenerPorToken(db, token) {
  if (!token) throw unauthorized('Token no proporcionado');
  const fila = db
    .prepare(
      `SELECT u.id, u.nombre, u.correo, u.rol
       FROM sesiones s
       JOIN usuarios u ON u.id = s.usuario_id
       WHERE s.token = ? AND u.activo = 1`
    )
    .get(token);
  if (!fila) throw unauthorized('Sesión inválida o expirada');
  return mapearUsuario(fila);
}

// Exportaciones
module.exports = { login, obtenerPorToken };