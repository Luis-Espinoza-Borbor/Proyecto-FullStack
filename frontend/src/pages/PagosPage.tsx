// Dependencias, servicios y tipos
import { useEffect, useState, type FormEvent } from 'react';
import { api, hoyGuayaquil } from '../services/api';
import type { MetodoPago, Reserva } from '../types/models';

// Vista de control de pagos, abonos y saldos pendientes
export function PagosPage() {
  // Estados de métricas mensuales, reservas y notificaciones
  const [mes] = useState(hoyGuayaquil().slice(0, 7));
  const [resumen, setResumen] = useState<any>(null);
  const [reservas, setReservas] = useState<Reserva[]>([]);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');

  // Estados del modal de registro de cobro
  const [cobroModal, setCobroModal] = useState<Reserva | null>(null);
  const [monto, setMonto] = useState('');
  const [metodo, setMetodo] = useState<MetodoPago>('efectivo');
  const [referencia, setReferencia] = useState('');

  // Carga de resumen financiero del mes y listado de reservas
  const cargar = async () => {
    try {
      setError('');
      const [pMes, listaRes] = await Promise.all([api.listarPagos(mes), api.listarReservas()]);
      setResumen(pMes.resumen);
      setReservas(listaRes);
    } catch (err: any) {
      setError(err.message);
    }
  };

  useEffect(() => {
    cargar();
  }, [mes]);

  // Apertura del modal precargando el saldo pendiente de la reserva
  const abrirCobro = (r: Reserva) => {
    setError('');
    setCobroModal(r);
    setMonto(String(r.saldo));
    setMetodo('efectivo');
    setReferencia('');
  };

  // Envío y registro de pago o abono en la API
  const registrarCobro = async (e: FormEvent) => {
    e.preventDefault();
    if (!cobroModal) return;
    try {
      setError('');
      await api.registrarPago({
        reservaId: cobroModal.id,
        monto: Number(monto),
        metodo,
        referencia: referencia || undefined,
      });
      setCobroModal(null);
      setMensaje('Cobro registrado correctamente');
      cargar();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div>
      {/* Encabezado de página */}
      <div className="cp-kicker mb-1">Control financiero</div>
      <h2 className="fw-bold mb-1">Pagos y saldos</h2>
      <p className="text-muted small mb-4">Registra abonos, completa cobros y revisa los movimientos de caja.</p>

      {error && <div className="alert alert-danger py-2">{error}</div>}
      {mensaje && <div className="alert alert-success py-2">{mensaje}</div>}

      {/* Tarjetas de indicadores financieros del mes */}
      {resumen && (
        <div className="row g-3 mb-4">
          <div className="col-sm-6 col-xl-3">
            <div className="cp-kpi cp-kpi-green">
              <div className="text-muted small">Ingresos registrados</div>
              <div className="fs-2 fw-bold my-1">${resumen.ingresosRegistrados.toFixed(2)}</div>
              <div className="text-muted" style={{ fontSize: '0.78rem' }}>Este mes</div>
            </div>
          </div>

          <div className="col-sm-6 col-xl-3">
            <div className="cp-kpi cp-kpi-lime">
              <div className="text-muted small">Abonos recibidos</div>
              <div className="fs-2 fw-bold my-1">${resumen.abonosRecibidos.toFixed(2)}</div>
              <div className="text-muted" style={{ fontSize: '0.78rem' }}>Separaciones confirmadas</div>
            </div>
          </div>

          <div className="col-sm-6 col-xl-3">
            <div className="cp-kpi cp-kpi-amber">
              <div className="text-muted small">Por cobrar</div>
              <div className="fs-2 fw-bold my-1">${resumen.porCobrar.toFixed(2)}</div>
              <div className="text-muted" style={{ fontSize: '0.78rem' }}>
                {resumen.reservasPendientes} reservas pendientes
              </div>
            </div>
          </div>

          <div className="col-sm-6 col-xl-3">
            <div className="cp-kpi cp-kpi-blue">
              <div className="text-muted small">Pagos completos</div>
              <div className="fs-2 fw-bold my-1">{resumen.pagosCompletos}</div>
              <div className="text-muted" style={{ fontSize: '0.78rem' }}>Turnos liquidados</div>
            </div>
          </div>
        </div>
      )}

      {/* Tabla de reservas y estado de cobro */}
      <div className="cp-card">
        <div className="table-responsive">
          <table className="table table-borderless align-middle mb-0">
            <thead>
              <tr className="text-muted" style={{ fontSize: '0.72rem', letterSpacing: '0.05em' }}>
                <th>CLIENTE / RESERVA</th>
                <th>TOTAL</th>
                <th>ABONADO</th>
                <th>SALDO</th>
                <th>ESTADO</th>
                <th>ACCIÓN</th>
              </tr>
            </thead>
            <tbody>
              {reservas.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center text-muted py-4 small">
                    No hay reservas registradas.
                  </td>
                </tr>
              ) : (
                reservas.map((r) => (
                  <tr key={r.id} className="border-top">
                    <td className="fw-semibold small py-3">
                      {r.cliente.nombre} · {r.cancha.nombre}
                      <div className="text-muted fw-normal" style={{ fontSize: '0.75rem' }}>
                        {r.fecha} · {r.horaInicio}
                      </div>
                    </td>
                    <td className="small">${r.valorTotal.toFixed(2)}</td>
                    <td className="small">${r.abonado.toFixed(2)}</td>
                    <td className="small fw-bold" style={{ color: r.saldo > 0 ? '#dc2626' : '#1b653d' }}>
                      ${r.saldo.toFixed(2)}
                    </td>
                    <td>
                      {r.estado === 'no_asistio' ? (
                        <span className="badge bg-secondary-subtle text-secondary">No asistió</span>
                      ) : r.saldo === 0 ? (
                        <span className="cp-badge-pagado">Pagado</span>
                      ) : (
                        <span className="cp-badge-abono">Pendiente</span>
                      )}
                    </td>
                    <td>
                      {r.estado === 'no_asistio' ? (
                        <span className="small text-muted">—</span>
                      ) : r.saldo > 0 ? (
                        <button className="btn cp-btn-primary btn-sm" onClick={() => abrirCobro(r)}>
                          Registrar cobro
                        </button>
                      ) : (
                        <span className="small fw-semibold" style={{ color: '#1b653d' }}>
                          ✓ Completo
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal de registro de cobro */}
      {cobroModal && (
        <div className="modal d-block" style={{ backgroundColor: 'rgba(0,0,0,0.45)' }}>
          <div className="modal-dialog">
            <form className="modal-content rounded-4 border-0" onSubmit={registrarCobro}>
              <div className="modal-header">
                <h5 className="modal-title fw-bold">Registrar cobro · {cobroModal.cliente.nombre}</h5>
                <button type="button" className="btn-close" onClick={() => setCobroModal(null)} />
              </div>
              <div className="modal-body">
                {error && <div className="alert alert-danger py-2">{error}</div>}
                <div className="mb-3">
                  <label className="form-label small fw-semibold">Monto a cobrar ($)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={cobroModal.saldo}
                    className="form-control"
                    value={monto}
                    onChange={(e) => setMonto(e.target.value)}
                    required
                  />
                </div>
                <div className="mb-3">
                  <label className="form-label small fw-semibold">Método de pago</label>
                  <select
                    className="form-select"
                    value={metodo}
                    onChange={(e) => setMetodo(e.target.value as MetodoPago)}
                  >
                    <option value="efectivo">Efectivo</option>
                    <option value="transferencia">Transferencia</option>
                  </select>
                </div>
                <div>
                  <label className="form-label small fw-semibold">Referencia (opcional)</label>
                  <input
                    className="form-control"
                    placeholder="Ej. Comprobante #12345"
                    value={referencia}
                    onChange={(e) => setReferencia(e.target.value)}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn cp-btn-soft" onClick={() => setCobroModal(null)}>Cancelar</button>
                <button type="submit" className="btn cp-btn-primary">Confirmar cobro</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}