// Dependencias, enrutamiento, iconos y servicios
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Plus, Calendar } from 'lucide-react';
import { api, hoyGuayaquil } from '../services/api';

// Vista principal del panel operativo diario
export function DashboardPage() {
  // Estados de fecha seleccionada, datos del resumen y errores
  const [fecha, setFecha] = useState(hoyGuayaquil());
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');

  // Consulta de métricas y agenda al cambiar la fecha
  useEffect(() => {
    setError('');
    api
      .resumenDashboard(fecha)
      .then(setData)
      .catch((e: any) => setError(e.message));
  }, [fecha]);

  // Formateo legible de fecha seleccionada
  const fechaLegible = new Date(`${fecha}T12:00:00`).toLocaleDateString('es-EC', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  if (error) return <div className="alert alert-danger">{error}</div>;
  if (!data) return <div className="text-muted">Cargando resumen operativo...</div>;

  const esHoy = fecha === hoyGuayaquil();

  return (
    <div>
      {/* Encabezado y selector de fecha */}
      <div className="d-flex flex-wrap justify-content-between align-items-start mb-4 gap-3">
        <div>
          <div className="cp-kicker mb-1">{fechaLegible} · Resumen operativo</div>
          <h2 className="fw-bold mb-1">Panel operativo</h2>
          <p className="text-muted small mb-0">
            {esHoy ? 'Estado actual de las canchas para hoy.' : 'Consulta operativa de la fecha seleccionada.'}
          </p>
        </div>

        <label
          className="bg-white border rounded-3 px-3 py-2 d-flex align-items-center gap-2 small shadow-xs"
          style={{ cursor: 'pointer' }}
        >
          <Clock size={15} className="text-muted" />
          <span className="fw-medium">{esHoy ? 'Hoy ·' : 'Fecha ·'}</span>
          <input
            type="date"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            className="border-0 bg-transparent fw-semibold p-0"
            style={{ outline: 'none' }}
          />
        </label>
      </div>

      {/* Tarjetas de indicadores operativos (KPIs) */}
      <div className="row g-3 mb-4">
        <div className="col-sm-6 col-xl-3">
          <div className="cp-kpi cp-kpi-green">
            <div className="text-muted small">{esHoy ? 'Reservas de hoy' : 'Reservas del día'}</div>
            <div className="fs-2 fw-bold my-1">{data.reservas.total}</div>
            <div className="text-muted" style={{ fontSize: '0.78rem' }}>
              {data.reservas.confirmadas} pagadas · {data.reservas.pendientes} con abono
            </div>
          </div>
        </div>

        <div className="col-sm-6 col-xl-3">
          <div className="cp-kpi cp-kpi-lime">
            <div className="text-muted small">Canchas disponibles</div>
            <div className="fs-2 fw-bold my-1">
              {data.canchas.disponibles} de {data.canchas.activas}
            </div>
            <div className="text-muted" style={{ fontSize: '0.78rem' }}>
              Próximo turno libre {data.canchas.proximoTurnoLibre || '—'}
            </div>
          </div>
        </div>

        <div className="col-sm-6 col-xl-3">
          <div className="cp-kpi cp-kpi-blue">
            <div className="text-muted small">Ingresos del día</div>
            <div className="fs-2 fw-bold my-1">${data.ingresosDia.toFixed(2)}</div>
            <div className="text-muted" style={{ fontSize: '0.78rem' }}>Abonos y pagos registrados</div>
          </div>
        </div>

        <div className="col-sm-6 col-xl-3">
          <div className="cp-kpi cp-kpi-amber">
            <div className="text-muted small">Saldos pendientes</div>
            <div className="fs-2 fw-bold my-1">${data.saldosPendientes.monto.toFixed(2)}</div>
            <div className="text-muted" style={{ fontSize: '0.78rem' }}>
              {data.saldosPendientes.cantidad} reservas por completar
            </div>
          </div>
        </div>
      </div>

      {/* Agenda del día y accesos directos */}
      <div className="row g-4">
        {/* Tabla de turnos programados */}
        <div className="col-lg-8">
          <div className="cp-card h-100">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h5 className="fw-bold mb-0">{esHoy ? 'Agenda de hoy' : 'Agenda del día'}</h5>
              <Link to="/calendario" className="text-decoration-none small fw-semibold" style={{ color: '#1b653d' }}>
                Ver calendario →
              </Link>
            </div>

            <div className="table-responsive">
              <table className="table table-borderless align-middle mb-0">
                <thead>
                  <tr className="text-muted" style={{ fontSize: '0.72rem', letterSpacing: '0.05em' }}>
                    <th>HORA</th>
                    <th>CANCHA</th>
                    <th>CLIENTE</th>
                    <th>ESTADO</th>
                  </tr>
                </thead>
                <tbody>
                  {data.agenda.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="text-center text-muted py-4 small">
                        No hay reservas registradas para este día.
                      </td>
                    </tr>
                  ) : (
                    data.agenda.map((item: any) => (
                      <tr key={item.reservaId} className="border-top">
                        <td className="fw-semibold small py-3">{item.hora}</td>
                        <td className="small">{item.cancha}</td>
                        <td className="small">{item.cliente}</td>
                        <td>
                          {item.estado === 'pagado' ? (
                            <span className="cp-badge-pagado">Pagado</span>
                          ) : item.estado === 'no_asistio' ? (
                            <span className="badge bg-secondary-subtle text-secondary">No asistió</span>
                          ) : (
                            <span className="cp-badge-abono">Con abono</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Panel lateral de acciones rápidas y alertas */}
        <div className="col-lg-4 d-flex flex-column gap-3">
          <div className="cp-card">
            <h5 className="fw-bold mb-3">Acciones rápidas</h5>
            <div className="d-grid gap-2">
              <Link to="/reservas" className="btn cp-btn-primary d-flex align-items-center gap-2">
                <Plus size={17} /> Registrar nueva reserva
              </Link>
              <Link to="/calendario" className="btn cp-btn-soft d-flex align-items-center gap-2">
                <Calendar size={17} /> Consultar horarios
              </Link>
            </div>
          </div>

          {data.alerta && (
            <div className="rounded-4 p-3" style={{ backgroundColor: '#fef3c7', border: '1px solid #fde68a' }}>
              <div className="fw-bold small mb-1" style={{ color: '#78350f' }}>
                Atención
              </div>
              <div className="small mb-2" style={{ color: '#78350f' }}>
                {data.alerta}.
              </div>
              <Link to="/pagos" className="small fw-bold text-decoration-none" style={{ color: '#1b653d' }}>
                Ver pagos pendientes →
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Pie de página operativo */}
      <footer className="text-muted mt-4" style={{ fontSize: '0.72rem' }}>
        CanchaPro · Sistema administrativo de reservas
      </footer>
    </div>
  );
}