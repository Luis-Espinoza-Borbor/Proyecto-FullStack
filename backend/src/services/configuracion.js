'use strict';

// Dependencias y utilidades
const { badRequest } = require('../errors');
const { cuerpo, texto, numero, hora, formatHora, transaccion } = require('../util');

// Lectura plana de parámetros
function leerPlano(db) {
  const m = {};
  for (const fila of db.prepare('SELECT clave, valor FROM configuracion').all()) m[fila.clave] = fila.valor;
  return {
    nombreComplejo: m.nombre_complejo,
    ciudad: m.ciudad,
    direccion: m.direccion,
    apertura: parseInt(m.hora_apertura, 10),
    cierre: parseInt(m.hora_cierre, 10),
    duracionTurnoMin: 60,
    tarifaHora: Number(m.tarifa_hora),
    anticipoMinimo: Number(m.anticipo_minimo),
    avisosReservas: m.avisos_reservas === 'true',
  };
}

// Consulta de configuración estructurada
function obtener(db) {
  const c = leerPlano(db);
  return {
    complejo: { nombre: c.nombreComplejo, ciudad: c.ciudad, direccion: c.direccion },
    horario: {
      apertura: formatHora(c.apertura),
      cierre: formatHora(c.cierre),
      duracionTurnoMin: c.duracionTurnoMin,
    },
    tarifas: {
      tarifaHora: c.tarifaHora,
      anticipoMinimo: c.anticipoMinimo,
      avisosReservas: c.avisosReservas,
    },
  };
}

// Actualización de parámetros del complejo
function actualizar(db, body) {
  body = cuerpo(body);
  const actual = leerPlano(db);

  const complejo = body.complejo ? cuerpo(body.complejo) : {};
  const horario = body.horario ? cuerpo(body.horario) : {};
  const tarifas = body.tarifas ? cuerpo(body.tarifas) : {};

  const nombre =
    (complejo.nombre ?? body.nombreComplejo) !== undefined
      ? texto(complejo.nombre ?? body.nombreComplejo, 'nombre', { requerido: true, max: 100 })
      : actual.nombreComplejo;

  const ciudad =
    (complejo.ciudad ?? body.ciudad) !== undefined
      ? texto(complejo.ciudad ?? body.ciudad, 'ciudad', { requerido: true, max: 80 })
      : actual.ciudad;

  const direccion =
    (complejo.direccion ?? body.direccion) !== undefined
      ? texto(complejo.direccion ?? body.direccion, 'direccion', { max: 180 }) ?? ''
      : actual.direccion;

  const apertura =
    (horario.apertura ?? body.horaApertura) !== undefined
      ? hora(horario.apertura ?? body.horaApertura, 'apertura')
      : actual.apertura;

  const cierre =
    (horario.cierre ?? body.horaCierre) !== undefined
      ? hora(horario.cierre ?? body.horaCierre, 'cierre')
      : actual.cierre;

  if (cierre <= apertura) {
    throw badRequest('La hora de cierre debe ser posterior a la hora de apertura');
  }

  const tarifaHora =
    (tarifas.tarifaHora ?? body.tarifaHora) !== undefined
      ? numero(tarifas.tarifaHora ?? body.tarifaHora, 'tarifaHora', { requerido: true, min: 0 })
      : actual.tarifaHora;

  const anticipoMinimo =
    (tarifas.anticipoMinimo ?? body.anticipoMinimo) !== undefined
      ? numero(tarifas.anticipoMinimo ?? body.anticipoMinimo, 'anticipoMinimo', { requerido: true, min: 0 })
      : actual.anticipoMinimo;

  if (anticipoMinimo > tarifaHora) {
    throw badRequest('El anticipo mínimo no puede ser mayor que la tarifa por hora');
  }

  const rawAvisos = tarifas.avisosReservas ?? body.avisosReservas;
  let avisosReservas = actual.avisosReservas;
  if (rawAvisos !== undefined) {
    if (typeof rawAvisos !== 'boolean') throw badRequest('El campo "avisosReservas" debe ser true o false');
    avisosReservas = rawAvisos;
  }

  transaccion(db, () => {
    const stmt = db.prepare('INSERT OR REPLACE INTO configuracion (clave, valor) VALUES (?, ?)');
    stmt.run('nombre_complejo', nombre);
    stmt.run('ciudad', ciudad);
    stmt.run('direccion', direccion);
    stmt.run('hora_apertura', formatHora(apertura));
    stmt.run('hora_cierre', formatHora(cierre));
    stmt.run('tarifa_hora', String(tarifaHora));
    stmt.run('anticipo_minimo', String(anticipoMinimo));
    stmt.run('avisos_reservas', String(avisosReservas));
  });

  return obtener(db);
}

// Exportaciones
module.exports = { leerPlano, obtener, actualizar };