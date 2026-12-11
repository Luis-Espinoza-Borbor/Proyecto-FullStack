// Dependencias, iconos y servicios
import { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import { FileSpreadsheet, TrendingUp, Clock, Calendar, DollarSign } from 'lucide-react';
import { api, hoyGuayaquil } from '../services/api';

// Definición de estructura de datos analíticos
interface DatosAnaliticas {
  rango: { desde: string; hasta: string };
  kpis: {
    totalReservas: number;
    totalFacturado: number;
    totalRecaudado: number;
    totalPendiente: number;
    totalEfectivo: number;
    totalTransferencia: number;
    diaPico: { dia: string; reservas: number; ingresos: number } | null;
    horaPico: { hora: string; reservas: number; ingresos: number } | null;
  };
  porDia: Array<{ dia: string; reservas: number; ingresos: number; facturado: number }>;
  porHora: Array<{ hora: string; reservas: number; ingresos: number; facturado: number }>;
  porCancha: Array<{ cancha: string; reservas: number; ingresos: number; porCobrar: number }>;
  detalleReservas: Array<{
    id: number;
    fecha: string;
    hora: string;
    cancha: string;
    cliente: string;
    telefono: string;
    valorTotal: number;
    abonado: number;
    saldo: number;
    estado: string;
  }>;
}

// Vista de analíticas y reportes del complejo
export function AnaliticasPage() {
  // Estados de filtros de fecha y consulta
  const hoy = hoyGuayaquil();
  const [anioStr, mesStr] = hoy.split('-');
  const ultimoDia = new Date(Number(anioStr), Number(mesStr), 0).getDate();
  const [desde, setDesde] = useState(`${anioStr}-${mesStr}-01`);
  const [hasta, setHasta] = useState(`${anioStr}-${mesStr}-${String(ultimoDia).padStart(2, '0')}`);
  const [datos, setDatos] = useState<DatosAnaliticas | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  // Carga inicial y filtrado de métricas desde la API
  const cargar = async (fDesde = desde, fHasta = hasta) => {
    try {
      setCargando(true);
      setError('');
      const res = await api.analiticasDetalladas(fDesde, fHasta);
      setDatos(res);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargar();
  }, []);

  // Generación y descarga de reporte multi-hoja en Excel
  const exportarExcel = () => {
    if (!datos) return;
    const wb = XLSX.utils.book_new();

    const hojaResumen = XLSX.utils.json_to_sheet([
      {
        Periodo: `${datos.rango.desde} al ${datos.rango.hasta}`,
        Total_Reservas: datos.kpis.totalReservas,
        Total_Facturado: datos.kpis.totalFacturado,
        Ingresos_Recaudados: datos.kpis.totalRecaudado,
        Saldo_Pendiente: datos.kpis.totalPendiente,
        Ingresos_Efectivo: datos.kpis.totalEfectivo,
        Ingresos_Transferencia: datos.kpis.totalTransferencia,
        Dia_Mayor_Demanda: datos.kpis.diaPico ? `${datos.kpis.diaPico.dia} (${datos.kpis.diaPico.reservas})` : 'N/A',
        Hora_Pico: datos.kpis.horaPico ? `${datos.kpis.horaPico.hora} (${datos.kpis.horaPico.reservas})` : 'N/A',
      },
    ]);
    XLSX.utils.book_append_sheet(wb, hojaResumen, 'Resumen KPIs');

    const hojaDias = XLSX.utils.json_to_sheet(
      datos.porDia.map((d) => ({
        Dia_Semana: d.dia,
        Reservas: d.reservas,
        Facturado_USD: d.facturado,
        Recaudado_USD: d.ingresos,
      }))
    );
    XLSX.utils.book_append_sheet(wb, hojaDias, 'Por Dia');

    const hojaHoras = XLSX.utils.json_to_sheet(
      datos.porHora.map((h) => ({
        Franja_Horaria: h.hora,
        Reservas: h.reservas,
        Facturado_USD: h.facturado,
        Recaudado_USD: h.ingresos,
      }))
    );
    XLSX.utils.book_append_sheet(wb, hojaHoras, 'Por Horario');

    const hojaCanchas = XLSX.utils.json_to_sheet(
      datos.porCancha.map((c) => ({
        Cancha: c.cancha,
        Reservas: c.reservas,
        Recaudado_USD: c.ingresos,
        Por_Cobrar_USD: c.porCobrar,
      }))
    );
    XLSX.utils.book_append_sheet(wb, hojaCanchas, 'Por Cancha');

    const hojaDetalle = XLSX.utils.json_to_sheet(
      datos.detalleReservas.map((r) => ({
        ID: r.id,
        Fecha: r.fecha,
        Hora: r.hora,
        Cancha: r.cancha,
        Cliente: r.cliente,
        Telefono: r.telefono,
        Valor_Total: r.valorTotal,
        Abonado: r.abonado,
        Saldo_Pendiente: r.saldo,
        Estado: r.estado,
      }))
    );
    XLSX.utils.book_append_sheet(wb, hojaDetalle, 'Detalle Reservas');

    XLSX.writeFile(wb, `Reporte_Analiticas_CanchaPro_${datos.rango.desde}_a_${datos.rango.hasta}.xlsx`);
  };

  // Cálculo de valores máximos para barras proporcionales
  const maxReservasDia = datos ? Math.max(...datos.porDia.map((d) => d.reservas), 1) : 1;
  const maxReservasHora = datos ? Math.max(...datos.porHora.map((h) => h.reservas), 1) : 1;

  return (
    <div>
      {/* Encabezado, filtros de rango y exportación */}
      <div className="d-flex flex-wrap justify-content-between align-items-end gap-3 mb-4">
        <div>
          <div className="cp-kicker mb-1">Inteligencia de negocio · Administrador</div>
          <h2 className="fw-bold mb-1">Analíticas del Complejo</h2>
          <p className="text-muted small mb-0">
            Demanda por días y horarios, rendimiento por cancha e ingresos recaudados.
          </p>
        </div>

        <div className="d-flex flex-wrap align-items-end gap-2">
          <div>
            <label className="form-label small text-muted mb-1">Desde</label>
            <input
              type="date"
              className="form-control form-control-sm"
              value={desde}
              onChange={(e) => setDesde(e.target.value)}
            />
          </div>
          <div>
            <label className="form-label small text-muted mb-1">Hasta</label>
            <input
              type="date"
              className="form-control form-control-sm"
              value={hasta}
              onChange={(e) => setHasta(e.target.value)}
            />
          </div>
          <button
            type="button"
            className="btn cp-btn-soft btn-sm px-3"
            onClick={() => cargar(desde, hasta)}
            disabled={cargando}
          >
            Filtrar
          </button>
          <button
            type="button"
            className="btn cp-btn-primary btn-sm d-flex align-items-center gap-2 px-3"
            onClick={exportarExcel}
            disabled={!datos || cargando}
          >
            <FileSpreadsheet size={16} /> Exportar Excel
          </button>
        </div>
      </div>

      {error && <div className="alert alert-danger py-2">{error}</div>}

      {cargando && !datos ? (
        <div className="text-muted py-5 text-center">Calculando métricas del complejo...</div>
      ) : (
        datos && (
          <>
            {/* Tarjetas de indicadores clave (KPIs) */}
            <div className="row g-3 mb-4">
              <div className="col-sm-6 col-xl-3">
                <div className="cp-card h-100">
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <span className="cp-kicker">Día mayor demanda</span>
                    <Calendar size={16} className="text-success" />
                  </div>
                  <div className="fs-4 fw-bold text-dark">
                    {datos.kpis.diaPico ? datos.kpis.diaPico.dia : 'Sin datos'}
                  </div>
                  <div className="small text-muted mt-1">
                    {datos.kpis.diaPico
                      ? `${datos.kpis.diaPico.reservas} reservas · $${datos.kpis.diaPico.ingresos.toFixed(2)}`
                      : '0 turnos registrados'}
                  </div>
                </div>
              </div>

              <div className="col-sm-6 col-xl-3">
                <div className="cp-card h-100">
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <span className="cp-kicker">Horario pico</span>
                    <Clock size={16} className="text-success" />
                  </div>
                  <div className="fs-4 fw-bold text-dark">
                    {datos.kpis.horaPico ? datos.kpis.horaPico.hora : 'Sin datos'}
                  </div>
                  <div className="small text-muted mt-1">
                    {datos.kpis.horaPico
                      ? `${datos.kpis.horaPico.reservas} turnos ocupados`
                      : 'Sin franja dominante'}
                  </div>
                </div>
              </div>

              <div className="col-sm-6 col-xl-3">
                <div className="cp-card h-100">
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <span className="cp-kicker">Ingresos recaudados</span>
                    <DollarSign size={16} className="text-success" />
                  </div>
                  <div className="fs-4 fw-bold" style={{ color: '#1b653d' }}>
                    ${datos.kpis.totalRecaudado.toFixed(2)}
                  </div>
                  <div className="small text-muted mt-1">
                    Efectivo: ${datos.kpis.totalEfectivo.toFixed(2)} · Transf: ${datos.kpis.totalTransferencia.toFixed(2)}
                  </div>
                </div>
              </div>

              <div className="col-sm-6 col-xl-3">
                <div className="cp-card h-100">
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <span className="cp-kicker">Total reservas</span>
                    <TrendingUp size={16} className="text-success" />
                  </div>
                  <div className="fs-4 fw-bold text-dark">{datos.kpis.totalReservas}</div>
                  <div className="small text-muted mt-1">
                    Saldo pendiente: ${datos.kpis.totalPendiente.toFixed(2)}
                  </div>
                </div>
              </div>
            </div>

            {/* Gráficos comparativos por día y franja horaria */}
            <div className="row g-4 mb-4">
              {/* Movimiento semanal */}
              <div className="col-lg-6">
                <div className="cp-card h-100">
                  <h5 className="fw-bold mb-1">Movimiento por día de la semana</h5>
                  <p className="text-muted small mb-4">Comparativa de turnos e ingresos de lunes a domingo</p>

                  <div className="d-grid gap-3">
                    {datos.porDia.map((d) => {
                      const pct = Math.round((d.reservas / maxReservasDia) * 100);
                      const esPico = datos.kpis.diaPico?.dia === d.dia && d.reservas > 0;
                      return (
                        <div key={d.dia}>
                          <div className="d-flex justify-content-between align-items-center small mb-1">
                            <span className="fw-semibold">
                              {d.dia}{' '}
                              {esPico && <span className="cp-badge-pagado ms-1">Mayor demanda</span>}
                            </span>
                            <span className="text-muted">
                              <strong className="text-dark">{d.reservas}</strong> reservas · ${d.ingresos.toFixed(2)}
                            </span>
                          </div>
                          <div className="progress" style={{ height: '9px', backgroundColor: '#eef3ef' }}>
                            <div
                              className="progress-bar"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: esPico ? '#165232' : '#40916c',
                                borderRadius: '999px',
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Demanda por franja horaria */}
              <div className="col-lg-6">
                <div className="cp-card h-100">
                  <h5 className="fw-bold mb-1">Franjas horarias con más movimiento</h5>
                  <p className="text-muted small mb-4">Demanda por hora desde apertura hasta cierre</p>

                  <div className="table-responsive" style={{ maxHeight: '340px' }}>
                    <table className="table table-borderless align-middle mb-0">
                      <thead>
                        <tr className="text-muted" style={{ fontSize: '0.72rem', letterSpacing: '0.05em' }}>
                          <th>HORA</th>
                          <th style={{ width: '45%' }}>DEMANDA</th>
                          <th className="text-end">TURNOS</th>
                          <th className="text-end">RECAUDADO</th>
                        </tr>
                      </thead>
                      <tbody>
                        {datos.porHora.map((h) => {
                          const pct = Math.round((h.reservas / maxReservasHora) * 100);
                          const esPico = datos.kpis.horaPico?.hora === h.hora && h.reservas > 0;
                          return (
                            <tr key={h.hora} className="border-top">
                              <td className="small fw-semibold py-2">{h.hora}</td>
                              <td className="py-2">
                                <div className="progress" style={{ height: '7px', backgroundColor: '#eef3ef' }}>
                                  <div
                                    className="progress-bar"
                                    style={{
                                      width: `${pct}%`,
                                      backgroundColor: esPico ? '#165232' : '#74c69d',
                                    }}
                                  />
                                </div>
                              </td>
                              <td className="small text-end fw-semibold py-2">{h.reservas}</td>
                              <td className="small text-end text-muted py-2">${h.ingresos.toFixed(2)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>

            {/* Tabla de rendimiento por cancha */}
            <div className="cp-card">
              <h5 className="fw-bold mb-1">Rendimiento por cancha en el periodo</h5>
              <p className="text-muted small mb-3">Turnos reservados, dinero cobrado y saldos pendientes por cancha</p>

              <div className="table-responsive">
                <table className="table table-borderless align-middle mb-0">
                  <thead>
                    <tr className="text-muted" style={{ fontSize: '0.72rem', letterSpacing: '0.05em' }}>
                      <th>CANCHA</th>
                      <th>RESERVAS</th>
                      <th>INGRESOS RECAUDADOS</th>
                      <th>SALDO POR COBRAR</th>
                    </tr>
                  </thead>
                  <tbody>
                    {datos.porCancha.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="text-center text-muted py-4 small">
                          No hay reservas registradas en el rango de fechas seleccionado.
                        </td>
                      </tr>
                    ) : (
                      datos.porCancha.map((c) => (
                        <tr key={c.cancha} className="border-top">
                          <td className="small fw-semibold py-3">{c.cancha}</td>
                          <td className="small py-3">{c.reservas} turnos</td>
                          <td className="small fw-semibold py-3" style={{ color: '#1b653d' }}>
                            ${c.ingresos.toFixed(2)}
                          </td>
                          <td className="small text-muted py-3">${c.porCobrar.toFixed(2)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )
      )}
    </div>
  );
}