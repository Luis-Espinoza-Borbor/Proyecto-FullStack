# CanchaPro API

API REST del **sistema web para la gestión de reservas horarias y control de cobros en complejos de canchas sintéticas** de la ciudad de Guayaquil.

**Autor:** Luis Alberto Espinoza Borbor — Instituto Superior Tecnológico Liceo Cristiano

---

## 1. Descripción del proyecto

### Problema
Los administradores de canchas sintéticas de alquiler suelen anotar las separaciones de horarios en agendas de papel, a medida que reciben mensajes o llamadas. Este método manual provoca la **doble reserva**, discusiones con los clientes, confusión con los abonos transferidos y pérdidas por horas vacías tras cancelaciones no registradas a tiempo.

### Solución
CanchaPro centraliza el horario de las canchas en un sistema web administrativo. Esta API es el backend que usa el frontend (Angular + Bootstrap) y ofrece:

- **Tablero de horarios por día:** bloques de 1 hora (de 08:00 a 23:00) por cancha, con los estados *disponible*, *reservado* (con abono) y *pagado*.
- **Bloqueo automático de cruces:** no permite guardar una reserva si la cancha ya está ocupada en esa fecha y hora. La regla se valida en el servicio y además la garantiza un índice único en la base de datos.
- **Control de abonos y saldos:** registra los datos del cliente, el abono que separa la cancha y el cobro del saldo restante antes del partido.

### Módulos
| Módulo | Qué gestiona |
|---|---|
| Canchas | Canchas del complejo, su tarifa por hora y si están activas |
| Clientes | Datos de contacto, historial de reservas y saldo adeudado |
| Reservas | Turnos por fecha, hora y cancha; tablero de disponibilidad |
| Pagos | Abonos, cobro de saldos, movimientos de caja y pendientes |

Además: **Panel principal** (resumen del día) y **Configuración** (horario, tarifa y anticipo).

---

## 2. Perfiles de usuario y responsabilidades

El sistema es de uso interno del complejo deportivo. Los clientes **no** ingresan al sistema: sus datos los registra el personal.

### Administrador (propietario o gerente del complejo)
Tiene acceso total.
- Configurar el complejo: datos del negocio, horario de atención, tarifa por hora y anticipo mínimo.
- Crear, editar, activar y desactivar canchas, y definir sus tarifas.
- Consultar el panel principal: reservas del día, ingresos, saldos pendientes y canchas disponibles.
- Revisar los pagos y movimientos de caja de cualquier fecha o mes.
- Cancelar o reprogramar reservas (por ejemplo, de forma masiva ante lluvia) y bloquear canchas por mantenimiento.
- Gestionar los usuarios del sistema y sus perfiles.

### Encargado / Recepcionista (personal que atiende las reservas)
Tiene acceso operativo del día a día, sin acceso a la configuración.
- Consultar el tablero de disponibilidad y atender las solicitudes recibidas por llamada o mensaje.
- Registrar reservas verificando que no haya cruces y exigiendo el abono mínimo.
- Registrar clientes y consultar su historial y saldo.
- Registrar el cobro del saldo antes de iniciar el partido, indicando método de pago y referencia de la transferencia.
- Cancelar reservas y marcar inasistencias.

### Cliente (externo, sin acceso al sistema)
Persona o equipo que alquila la cancha. No tiene usuario: el personal registra sus datos, su abono y su reserva. Es responsable de entregar el abono para separar el turno y de pagar el saldo antes de jugar.

> **Nota:** el control de acceso por perfil se aplicará con los endpoints de autenticación (`POST /api/auth/login`, listados como pendientes). En esta entrega la API todavía no pide inicio de sesión.

---

## 3. Tecnologías

- **Node.js 22.13 o superior**
- **Express 4** (API REST, respuestas en JSON)
- **SQLite** mediante el módulo integrado `node:sqlite` (no requiere instalar un motor de base de datos)
- Pruebas con el ejecutor integrado de Node (`node --test`)

## 4. Instalación y ejecución

```bash
npm install          # instala Express
npm run seed         # (opcional) carga 6 canchas, 6 clientes y 6 reservas de ejemplo para hoy
npm start            # inicia la API en http://localhost:3000
npm test             # ejecuta las pruebas
```

Variables de entorno opcionales:

| Variable | Valor por defecto | Descripción |
|---|---|---|
| `PORT` | `3000` | Puerto de la API |
| `DB_FILE` | `data/canchapro.db` | Archivo de la base de datos SQLite |
| `CORS_ORIGIN` | `http://localhost:4200` | Origen del frontend Angular permitido |

Para empezar de cero, borra `data/canchapro.db` y vuelve a iniciar.

## 5. Estructura del proyecto

```
src/
  server.js          punto de entrada
  app.js             configura Express, rutas y manejo de errores
  db.js              esquema de la base de datos
  routes/            rutas HTTP (delgadas)
  services/          lógica de negocio y validaciones
  util.js, errors.js utilidades de validación y errores HTTP
scripts/seed.js      datos de ejemplo
test/                pruebas automáticas
```

## 6. Reglas de negocio

- Turnos de **1 hora**, entre la hora de apertura (08:00) y la de cierre (23:00). El último turno inicia a las 22:00.
- Una cancha **no puede tener dos reservas activas** en la misma fecha y hora (error `409`). Una reserva cancelada libera el turno.
- Para separar la cancha se exige un **abono mínimo** (por defecto $10, o el valor total si es menor). El abono no puede superar el total.
- El **valor total** es la tarifa por hora de la cancha, salvo que se indique otro valor.
- Estados de una reserva: `reservado` (con abono y saldo pendiente), `pagado` y `cancelado`.
- Un cobro no puede superar el saldo pendiente. Al cubrir el saldo, la reserva pasa a `pagado`.
- Las fechas usan el formato `AAAA-MM-DD` y las horas `HH:00`. Se usa la zona horaria de Guayaquil.

Códigos de respuesta: `200` correcto, `201` creado, `400` datos inválidos, `404` no encontrado, `409` conflicto (cruce de horario, saldo, duplicados), `500` error interno. Los errores devuelven `{ "error": "mensaje" }`.

---

## 7. Endpoints

Total previsto: **30 endpoints**. En esta entrega se desarrollaron 15 endpoints**.

### 7.1 Endpoints implementados (15 de 30)

**Canchas**
* GET    /api/canchas
* GET    /api/canchas/{id}
* POST   /api/canchas

**Clientes**
* GET    /api/clientes
* GET    /api/clientes/{id}
* POST   /api/clientes

**Reservas**
* GET    /api/reservas
* GET    /api/reservas/{id}
* POST   /api/reservas
* GET    /api/reservas/disponibilidad

**Pagos**
* GET    /api/pagos
* POST   /api/pagos
* GET    /api/pagos/pendientes

**Panel principal**
* GET    /api/dashboard/resumen

**Configuración**
* GET    /api/configuracion

### 7.2 Endpoints pendientes (15 de 30)

**Autenticación y perfiles**
* POST   /api/auth/login
* GET    /api/auth/me

**Canchas**
* PUT    /api/canchas/{id}
* DELETE /api/canchas/{id}
* POST   /api/canchas/{id}/bloqueos
* DELETE /api/bloqueos/{id}

**Clientes**
* PUT    /api/clientes/{id}
* DELETE /api/clientes/{id}
* GET    /api/clientes/{id}/reservas

**Reservas**
* PUT    /api/reservas/{id}
* PATCH  /api/reservas/{id}/cancelar
* PATCH  /api/reservas/{id}/no-asistio
* POST   /api/reservas/reprogramar

**Pagos**
* GET    /api/pagos/{id}

**Configuración**
* PUT    /api/configuracion

### 7.3 Detalle de los endpoints implementados

| Endpoint | Parámetros / cuerpo | Respuesta |
|---|---|---|
| `GET /api/canchas` | `?activa=true\|false` (opcional) | Lista de canchas |
| `GET /api/canchas/{id}` | — | Una cancha, o `404` |
| `POST /api/canchas` | `nombre` (obligatorio), `tarifaHora`, `descripcion`, `activa` | `201` con la cancha creada; `409` si el nombre ya existe |
| `GET /api/clientes` | `?q=` busca por nombre o teléfono | Lista con reservas, última reserva y saldo |
| `GET /api/clientes/{id}` | — | Un cliente, o `404` |
| `POST /api/clientes` | `nombre` y `telefono` (obligatorios); `correo`, `cedula`, `direccion`, `observaciones` | `201`; `409` si el teléfono ya existe |
| `GET /api/reservas` | `?fecha=`, `?canchaId=`, `?clienteId=`, `?estado=` (por defecto no incluye canceladas) | Lista ordenada por fecha y hora |
| `GET /api/reservas/{id}` | — | Una reserva con valor, abonado y saldo, o `404` |
| `POST /api/reservas` | `fecha`, `horaInicio`, `canchaId`, cliente (`clienteId` **o** `cliente: {nombre, telefono}`), `abono`, `metodoAbono`; opcionales `valorTotal`, `referencia` | `201` con la reserva; `409` si hay cruce; `400` si falta el abono mínimo u hora fuera de horario |
| `GET /api/reservas/disponibilidad` | `?fecha=` (obligatorio), `?canchaId=` | Tablero: por cada cancha, un turno por hora con su estado |
| `GET /api/pagos` | `?mes=AAAA-MM` (por defecto el actual), `?reservaId=` | Movimientos de caja y resumen del mes |
| `POST /api/pagos` | `reservaId`, `monto`, `metodo` (`efectivo` \| `transferencia`); opcionales `referencia`, `fecha` | `201` con el pago y la reserva actualizada; `409` si el monto supera el saldo |
| `GET /api/pagos/pendientes` | — | Reservas con saldo por cobrar, cantidad y monto total |
| `GET /api/dashboard/resumen` | `?fecha=` (por defecto hoy) | Tarjetas, agenda del día y alerta de saldos |
| `GET /api/configuracion` | — | Datos del complejo, horario y tarifas |

## 8. Modelo de datos

```
canchas(id, nombre*, descripcion, tarifa_hora, activa)
clientes(id, nombre, telefono*, correo, cedula, direccion, observaciones)
reservas(id, cliente_id→clientes, cancha_id→canchas, fecha, hora_inicio, valor_total, estado)
pagos(id, reserva_id→reservas, monto, tipo[abono|saldo], metodo, referencia, fecha_pago)
configuracion(clave, valor)

* único. Índice único parcial en reservas(cancha_id, fecha, hora_inicio) cuando estado <> 'cancelado'.
```

## 9. Pruebas

`npm test` ejecuta 25 pruebas: 22 sobre la lógica de negocio (cruces de horario, abonos, cobros, disponibilidad, validaciones) y 3 de extremo a extremo que levantan la API y recorren el flujo completo: cancha → cliente → reserva → cruce bloqueado → cobro del saldo.
