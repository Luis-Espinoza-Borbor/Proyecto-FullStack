// Dependencias, enrutamiento, servicios y tipos
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, hoyGuayaquil } from '../services/api';
import type { DisponibilidadDia, MetodoPago, Reserva } from '../types/models';

// Vista de calendario y disponibilidad diaria de canchas
export function CalendarioPage() {
  const navigate = useNavigate();

  // Estados de filtros, tablero y notificaciones
  const [fecha, setFecha] = useState(hoyGuayaquil());
  const [canchaFiltro, setCanchaFiltro] = useState<string>('');
  const [canchasLista, setCanchasLista] = useState<Array<{ id: number; nombre: string }>>([]);
  const [tablero, setTablero] = useState<DisponibilidadDia | null>(null);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');

  // Estados del modal de gestión rápida de reserva
  const [reservaActiva, setReservaActiva] = useState<Reserva | null>(null);
  const [montoCobro, setMontoCobro] = useState('');
  const [metodoCobro, setMetodoCobro] = useState<MetodoPago>('efectivo');
  const [nuevaFecha, setNuevaFecha] = useState('');
  const [nuevaHora, setNuevaHora] = useState('');

  // Carga inicial de lista completa de canchas activas para el selector
  useEffect(() => {
    api.listarCanchas(true).then(setCanchasLista).catch(() => {});
  }, []);

  // Consulta de disponibilidad por fecha y filtro de cancha
  const cargar = async () => {
    try {
      setError('');
      setTablero(await api.disponibilidad(fecha, canchaFiltro ? Number(canchaFiltro) : undefined));
    } catch (err: any) {
      setError(err.message);
    }
  };

  useEffect(() => {
    cargar();
  }, [fecha, canchaFiltro]);

  // Navegación entre días anteriores y siguientes
  const cambiarDia = (delta: number) => {
    const [y, m, d] = fecha.split('-').map(Number);
    const dt = new Date(y, m - 1, d + delta);
    const fmt = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    setFecha(fmt);
  };

  // Apertura del modal con detalles de una reserva ocupada
  const abrirDetalle = async (reservaId: number) => {
    try {
      const r = await api.obtenerReserva(reservaId);
      setReservaActiva(r);
      setMontoCobro(String(r.saldo));
      setNuevaFecha(r.fecha);
      setNuevaHora(r.horaInicio);
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Registro de abono o liquidación de saldo desde el modal
  const cobrarSaldo = async (e: FormEvent) => {
    e.preventDefault();
    if (!reservaActiva) return;
    try {
      await api.registrarPago({ reservaId: reservaActiva.id, monto: Number(montoCobro), metodo: metodoCobro });
      setReservaActiva(null);
      setMensaje('Cobro registrado correctamente');
      cargar();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Reprogramación de fecha y hora del turno
  const reprogramar = async () => {
    if (!reservaActiva) return;
    try {
      await api.reprogramarReservas({ reservaId: reservaActiva.id, nuevaFecha, nuevaHoraInicio: nuevaHora });
      setReservaActiva(null);
      setMensaje('Reserva reprogramada');
      cargar();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Cancelación de reserva y liberación del bloque horario
  const cancelar = async () => {
    if (!reservaActiva) return;
    try {
      await api.cancelarReserva(reservaActiva.id);
      setReservaActiva(null);
      setMensaje('Reserva cancelada y turno liberado');
      cargar();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Formateo legible de fecha y extracción de franjas horarias
  const fechaTexto = new Date(`${fecha}T12:00:00`).toLocaleDateString('es-EC', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const horas = tablero?.canchas[0]?.turnos.map((t) => t.hora) || [];

  return (
    <div>
      {/* Encabezado de página */}
      <div className="cp-kicker mb-1">Control de disponibilidad</div>
      <h2 className="fw-bold mb-1">Calendario de canchas</h2>
      <p className="text-muted small mb-4">
        Selecciona un bloque libre para crear una reserva. Los cruces de horario se bloquean automáticamente.
      </p>

      {error && <div className="alert alert-danger py-2">{error}</div>}
      {mensaje && <div className="alert alert-success py-2">{mensaje}</div>}

      {/* Barra de controles de fecha, filtro y leyenda de estados */}
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
        <div className="d-flex flex-wrap align-items-center gap-2">
          <div className="bg-white border rounded-3 px-2 py-1 d-flex align-items-center gap-2">
            <button type="button" className="btn btn-sm btn-light" onClick={() => cambiarDia(-1)}>‹</button>
            <span className="small fw-semibold text-capitalize px-1">{fechaTexto}</span>
            <input
              type="date"
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              className="border-0 bg-transparent small"
              style={{ width: 24 }}
            />
            <button type="button" className="btn btn-sm btn-light" onClick={() => cambiarDia(1)}>›</button>
          </div>

          <select
            className="form-select form-select-sm bg-white"
            style={{ width: 185, height: 38 }}
            value={canchaFiltro}
            onChange={(e) => setCanchaFiltro(e.target.value)}
          >
            <option value="">Todas las canchas</option>
            {(canchasLista.length > 0 ? canchasLista : tablero?.canchas || []).map((c) => (
              <option key={c.id} value={c.id}>{c.nombre}</option>
            ))}
          </select>
        </div>

        {/* Leyenda visual de estados */}
        <div className="d-flex flex-wrap gap-3 small text-muted">
          <span className="d-flex align-items-center gap-1">
            <span style={{ width: 11, height: 11, borderRadius: 3, background: '#e7f4ec', display: 'inline-block' }} />
            Disponible
          </span>
          <span className="d-flex align-items-center gap-1">
            <span style={{ width: 11, height: 11, borderRadius: 3, background: '#fde68a', display: 'inline-block' }} />
            Reservado · abono
          </span>
          <span className="d-flex align-items-center gap-1">
            <span style={{ width: 11, height: 11, borderRadius: 3, background: '#1b653d', display: 'inline-block' }} />
            Pagado
          </span>
          <span className="d-flex align-items-center gap-1">
            <span style={{ width: 11, height: 11, borderRadius: 3, background: '#fee2e2', display: 'inline-block' }} />
            Bloqueado
          </span>
        </div>
      </div>

      {/* Matriz horaria por cancha */}
      {tablero && (
        <div className="cp-card overflow-auto">
          <div style={{ minWidth: 980 }}>
            <div className="cp-cal-grid mb-2 text-muted" style={{ fontSize: '0.7rem', fontWeight: 700 }}>
              <div>CANCHA / HORA</div>
              {horas.map((h) => (
                <div key={h} className="text-center">{h}</div>
              ))}
            </div>

            {tablero.canchas.map((c) => (
              <div key={c.id} className="cp-cal-grid py-2 border-top">
                <div className="fw-bold small">{c.nombre}</div>
                {c.turnos.map((t) => {
                  if (t.estado === 'disponible') {
                    return (
                      <button
                        key={t.hora}
                        type="button"
                        className="cp-slot cp-slot-libre"
                        title={`Reservar ${c.nombre} a las ${t.hora}`}
                        onClick={() => navigate(`/reservas?fecha=${fecha}&canchaId=${c.id}&hora=${t.hora}`)}
                      >
                        Libre
                      </button>
                    );
                  }
                  if (t.estado === 'bloqueado') {
                    return (
                      <button
                        key={t.hora}
                        type="button"
                        className="cp-slot cp-slot-bloqueado"
                        title={`${t.motivo} (clic para desbloquear)`}
                        onClick={async () => {
                          if (t.bloqueoId && window.confirm(`¿Eliminar el bloqueo "${t.motivo}"?`)) {
                            try {
                              await api.eliminarBloqueo(t.bloqueoId);
                              setMensaje('Bloqueo eliminado');
                              cargar();
                            } catch (err: any) {
                              setError(err.message);
                            }
                          }
                        }}
                      >
                        Bloq.
                      </button>
                    );
                  }
                  return (
                    <button
                      key={t.hora}
                      type="button"
                      className={`cp-slot ${t.estado === 'pagado' ? 'cp-slot-pagado' : 'cp-slot-reservado'}`}
                      onClick={() => t.reservaId && abrirDetalle(t.reservaId)}
                      title={`${t.cliente} (${t.estado})`}
                    >
                      {t.cliente?.split(' ')[0]}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="text-muted mt-3" style={{ fontSize: '0.75rem' }}>
        Tip: los bloques en verde oscuro están pagados; amarillo indica que falta completar el saldo.
      </div>

      {/* Modal de gestión rápida de reserva */}
      {reservaActiva && (
        <div className="modal d-block" style={{ backgroundColor: 'rgba(0,0,0,0.45)' }}>
          <div className="modal-dialog">
            <div className="modal-content rounded-4 border-0">
              <div className="modal-header">
                <h5 className="modal-title fw-bold">
                  {reservaActiva.cancha.nombre} · {reservaActiva.horaInicio}
                </h5>
                <button type="button" className="btn-close" onClick={() => setReservaActiva(null)} />
              </div>
              <div className="modal-body">
                <p className="mb-1"><strong>Cliente:</strong> {reservaActiva.cliente.nombre} ({reservaActiva.cliente.telefono})</p>
                <p className="mb-3">
                  <strong>Total:</strong> ${reservaActiva.valorTotal.toFixed(2)} ·{' '}
                  <strong>Abonado:</strong> ${reservaActiva.abonado.toFixed(2)} ·{' '}
                  <strong className="text-danger">Saldo: ${reservaActiva.saldo.toFixed(2)}</strong>
                </p>

                {/* Formulario para completar pago */}
                {reservaActiva.saldo > 0 && (
                  <form onSubmit={cobrarSaldo} className="p-3 rounded-3 mb-3" style={{ backgroundColor: '#eaf5ee' }}>
                    <div className="fw-bold small mb-2">Completar pago del saldo</div>
                    <div className="row g-2 mb-2">
                      <div className="col-6">
                        <input
                          type="number"
                          step="0.01"
                          className="form-control"
                          value={montoCobro}
                          onChange={(e) => setMontoCobro(e.target.value)}
                          required
                        />
                      </div>
                      <div className="col-6">
                        <select
                          className="form-select"
                          value={metodoCobro}
                          onChange={(e) => setMetodoCobro(e.target.value as MetodoPago)}
                        >
                          <option value="efectivo">Efectivo</option>
                          <option value="transferencia">Transferencia</option>
                        </select>
                      </div>
                    </div>
                    <button type="submit" className="btn cp-btn-primary btn-sm w-100">Registrar cobro</button>
                  </form>
                )}

                {/* Formulario para reprogramar turno */}
                <div className="border rounded-3 p-3 mb-3">
                  <div className="fw-bold small mb-2">Reprogramar turno (ej. por lluvia)</div>
                  <div className="row g-2 mb-2">
                    <div className="col-6">
                      <input
                        type="date"
                        className="form-control form-control-sm"
                        value={nuevaFecha}
                        onChange={(e) => setNuevaFecha(e.target.value)}
                      />
                    </div>
                    <div className="col-6">
                      <select
                        className="form-select form-select-sm"
                        value={nuevaHora}
                        onChange={(e) => setNuevaHora(e.target.value)}
                      >
                        {horas.map((h) => (
                          <option key={h} value={h}>{h}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <button type="button" className="btn btn-outline-secondary btn-sm w-100" onClick={reprogramar}>
                    Mover turno
                  </button>
                </div>

                {/* Acción de cancelación */}
                <button type="button" className="btn btn-outline-danger btn-sm w-100" onClick={cancelar}>
                  Cancelar reserva y liberar turno
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}