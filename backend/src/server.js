'use strict';

const { createApp } = require('./app');

const PUERTO = process.env.PORT || 3000;

createApp().listen(PUERTO, () => {
  console.log(`CanchaPro API escuchando en http://localhost:${PUERTO}`);
});
