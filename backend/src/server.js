'use strict';

// Carga de variables de entorno
const path = require('node:path');
if (typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile(path.join(__dirname, '..', '.env'));
  } catch {
  }
}

// Dependencias y servicios
const { openDb } = require('./db');
const { crearApp } = require('./app');
const { iniciarCronSemanal } = require('./services/backups');
const { iniciarCronWhatsApp } = require('./services/whatsapp');

// Inicialización de base de datos y aplicación
const PORT = Number(process.env.PORT) || 3000;
const db = openDb();
const app = crearApp(db);

// Inicio de tareas programadas
iniciarCronSemanal(db);
iniciarCronWhatsApp(db);

// Arranque del servidor HTTP
const server = app.listen(PORT, () => {
  console.log(`CanchaPro API escuchando en http://localhost:${PORT}`);
});

// Cierre controlado del servidor y base de datos
function cerrar() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

// Manejo de señales de terminación del proceso
process.on('SIGINT', cerrar);
process.on('SIGTERM', cerrar);