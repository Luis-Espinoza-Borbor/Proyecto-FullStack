'use strict';

const { openDb } = require('./db');
const { crearApp } = require('./app');
const { iniciarCronSemanal } = require('./services/backups');

const PORT = Number(process.env.PORT) || 3000;
const db = openDb();
const app = crearApp(db);

iniciarCronSemanal(db);

const server = app.listen(PORT, () => {
  console.log(`CanchaPro API escuchando en http://localhost:${PORT}`);
});

function cerrar() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', cerrar);
process.on('SIGTERM', cerrar);