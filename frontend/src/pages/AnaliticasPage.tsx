import { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import { Download, TrendingUp, Clock, Calendar } from 'lucide-react';
import { api, hoyGuayaquil } from '../services/api';

export function AnaliticasPage() {
  const hoy = hoyGuayaquil();
  const [desde, setDesde] = useState(`${hoy.slice(0, 7)}-01`);
  const [hasta, setHasta] = useState(hoy);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  const cargar = async () => {
    try {
      setCargando(true);
      setError('');
      setData(await api.analiticasDetalladas(desde, hasta));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargar();
  }, [desde, hasta]);

  const exportarExcel = () => {
    if (!data) return;

    const wb = XLSX.utils.book_new();

    // Hoja 1: Resumen Ejecutivo
    const resumenRows = [
      ['REPORTE DE ANALÍTICAS - CANCHAPRO GUAYAQUIL'],
      ['Periodo analizado:', `${data.rango.desde} al ${data.rango.hasta}`],
      ['Generado el:', new Date().toLocaleString('es-EC', { timeZone: 'America/Guayaquil' })],
      [],
      ['INDICADOR', 'VALOR'],
      ['Total de reservas activas', data.kpis.totalReservas],
      ['Total facturado ($)', data.kpis.totalFacturado],
      ['Total recaudado ($)', data.kpis.totalRecaudado],
      ['Saldo pendiente por cobrar ($)', data.kpis.totalPendiente],
      ['Ingresos en Efectivo ($)', data.kpis.totalEfectivo],
      ['Ingresos por Transferencia ($)', data.kpis.totalTransferencia],
      ['Día con más movimiento', data.kpis.diaPico ? `${data.kpis.diaPico.dia} (${data.kpis.diaPico.reservas} reservas)` : 'Sin datos'],
      ['Hora pico', data.kpis.horaPico ? `${data.kpis.horaPico.hora} (${data.kpis.horaPico.reservas} reservas)` : 'Sin datos'],
    ];
    const wsResumen = XLSX.utils.aoa_to_sheet(resumenRows);
    wsResumen['!cols'] = [{ wch: 32 }, { wch: 28 }];
    XLSX.utils.book_append_sheet(wb, wsResumen, 'Resumen Ejecutivo');

    // Hoja 2: Días con más movimiento
    const diasHeader = [['Día de la semana', 'Cantidad de Reservas', 'Participación (%)', 'Total Facturado ($)', 'Total Recaudado ($)']];
    const diasBody = data.porDia.map((d: any) => [
      d.dia,
      d.reservas,
      data.kpis.totalReservas > 0 ? Number(((d.reservas / data.kpis.totalReservas) * 100).toFixed(1)) : 0,
      d.facturado,
      d.ingresos,
    ]);
    const wsDias = XLSX.utils.aoa_to_sheet([...diasHeader, ...diasBody]);
    wsDias['!cols'] = [{ wch: 20 }, { wch: 22 }, { wch: 18 }, { wch: 20 }, { wch: 20 }];
    XLSX.utils.book_append_sheet(wb, wsDias, 'Por Día');

    // Hoja 3: Horas Pico
    const horasHeader = [['Franja Horaria', 'Cantidad de Reservas', 'Participación (%)', 'Total Facturado ($)', 'Total Recaudado ($)']];
    const horasBody = data.porHora.map((h: any) => [
      h.hora,
      h.reservas,
      data.kpis.totalReservas > 0 ? Number(((h.reservas / data.kpis.totalReservas) * 100).toFixed(1)) : 0,
      h.facturado,
      h.ingresos,
    ]);
    const wsHoras = XLSX.utils.aoa_to_sheet([...horasHeader, ...horasBody]);
    wsHoras['!cols'] = [{ wch: 16 }, { wch: 22 }, { wch: 18 }, { wch: 20 }, { wch: 20 }];
    XLSX.utils.book_append_sheet(wb, wsHoras, 'Por Hora');

    // Hoja 4: Rendimiento por Cancha
    const canchasHeader = [['Cancha', 'Reservas', 'Ingresos Recaudados ($)', 'Saldo Por Cobrar ($)']];
    const canchasBody = data.porCancha.map((c: any) => [c.cancha, c.reservas, c.ingresos, c.porCobrar]);
    const wsCanchas = XLSX.utils.aoa_to_sheet([...canchasHeader, ...canchasBody]);
    wsCanchas['!cols'] = [{ wch: 24 }, { wch: 14 }, { wch: 24 }, { wch: 22 }];
    XLSX.utils.book_append_sheet(wb, wsCanchas, 'Por Cancha');

    // Hoja 5: Detalle de Reservas
    const detHeader = [['ID', 'Fecha', 'Hora', 'Cancha', 'Cliente', 'Teléfono', 'Valor Total ($)', 'Abonado ($)', 'Saldo ($)', 'Estado']];
    const detBody = data.detalleReservas.map((r: any) => [
      r.id,
      r.fecha,
      r.hora,
      r.cancha,
      r.cliente,
      r.telefono,
      r.valorTotal,
      r.abonado,
      r.saldo,
      r.estado.toUpperCase(),
    ]);
    const wsDetalle = XLSX.utils.aoa_to_sheet([...detHeader, ...detBody]);
    wsDetalle['!cols'] = [
      { wch: 8 },
      { wch: 13 },
      { wch: 10 },
      { wch: 18 },
      { wch: 25 },
      { wch: 15 },
      { wch: 16 },
      { wch: 15 },
      { wch: 14 },
      { wch: 14 },
    ];
    XLSX.utils.book_append_sheet(wb, wsDetalle, 'Detalle Reservas');

    XLSX.writeFile(wb, `Analiticas_CanchaPro_${desde}_a_${hasta}.xlsx`);
  };

  const maxDia = data ? Math.max(1, ...data.porDia.map((d: any) => d.reservas)) : 1;
  const maxHora = data ? Math.max(1, ...data.porHora.map((h: any) => h.reservas)) : 1;

  return (
    <div>
      <div className="d-flex flex-wrap justify-content-between align-items-start mb-4 gap-3">
        <div>
          <div className="cp-kicker mb-1">Inteligencia de negocio · Solo Administrador</div>
          <h2 className="fw-bold mb-1">Analíticas detalladas</h2>
          <p className="text-muted small mb-0">
            Identifica los días y franjas horarias de mayor demanda y exporta el reporte en Excel.
          </p>
        </div>

        <div className="d-flex flex-wrap align-items-center gap-2">
          <div className="bg-white border rounded-3 px-3 py-1 d-flex align-items-center gap-2 small">
            <span className="text-muted">Desde:</span>
            <input
              type="date"
              value={desde}
              onChange={(e) => setDesde(e.target.value)}
              className="border-0 bg-transparent fw-semibold"
              style={{ outline: 'none' }}
            />
          </div>
          <div className="bg-white border rounded-3 px-3 py-1 d-flex align-items-center gap-2 small">
            <span className="text-muted">Hasta:</span>
            <input
              type="date"
              value={hasta}
              onChange={(e) => setHasta(e.target.value)}
              className="border-0 bg-transparent fw-semibold"
              style={{ outline: 'none' }}
            />
          </div>
          <button
            type="button"
            onClick={exportarExcel}
            disabled={!data || cargando}
            className="btn cp-btn-primary d-flex align-items-center gap-2"
          >
            <Download size={16} /> Descargar Excel (.xlsx)
          </button>
        </div>
      </div>

      {error && <div className="alert alert-danger py-2">{error}</div>}
      {cargando && !data && <div className="text-muted">Calculando métricas del periodo...</div>}

      {data && (
        <>
          {/* 4 KPIs principales */}
          <div className="row g-3 mb-4">
            <div className="col-sm-6 col-xl-3">
              <div className="cp-kpi cp-kpi-green">
                <div className="text-muted small d-flex align-items-center gap-1">
                  <Calendar size={14} /> Día con más movimiento
                </div>
                <div className="fs-3 fw-bold my-1">
                  {data.kpis.diaPico ? data.kpis.diaPico.dia : 'Sin datos'}
                </div>
                <div className="text-muted" style={{ fontSize: '0.78rem' }}>
                  {data.kpis.diaPico
                    ? `${data.kpis.diaPico.reservas} reservas · $${data.kpis.diaPico.ingresos.toFixed(2)}`
                    : 'No hay reservas en el rango'}
                </div>
              </div>
            </div>

            <div className="col-sm-6 col-xl-3">
              <div className="cp-kpi cp-kpi-lime">
                <div className="text-muted small d-flex align-items-center gap-1">
                  <Clock size={14} /> Hora pico
                </div>
                <div className="fs-3 fw-bold my-1">
                  {data.kpis.horaPico ? data.kpis.horaPico.hora : 'Sin datos'}
                </div>
                <div className="text-muted" style={{ fontSize: '0.78rem' }}>
                  {data.kpis.horaPico
                    ? `${data.kpis.horaPico.reservas} turnos ocupados`
                    : 'No hay reservas en el rango'}
                </div>
              </div>
            </div>

            <div className="col-sm-6 col-xl-3">
              <div className="cp-kpi cp-kpi-blue">
                <div className="text-muted small d-flex align-items-center gap-1">
                  <TrendingUp size={14} /> Recaudación del periodo
                </div>
                <div className="fs-3 fw-bold my-1">${data.kpis.totalRecaudado.toFixed(2).replace('.', ',')}</div>
                <div className="text-muted" style={{ fontSize: '0.78rem' }}>
                  Efectivo: ${data.kpis.totalEfectivo.toFixed(2)} · Transf: ${data.kpis.totalTransferencia.toFixed(2)}
                </div>
              </div>
            </div>

            <div className="col-sm-6 col-xl-3">
              <div className="cp-kpi cp-kpi-amber">
                <div className="text-muted small">Reservas / Por cobrar</div>
                <div className="fs-3 fw-bold my-1">{data.kpis.totalReservas} turnos</div>
                <div className="text-muted" style={{ fontSize: '0.78rem' }}>
                  Saldo pendiente: ${data.kpis.totalPendiente.toFixed(2)}
                </div>
              </div>
            </div>
          </div>

          <div className="row g-4 mb-4">
            {/* Días con más movimiento */}
            <div className="col-lg-6">
              <div className="cp-card h-100">
                <h5 className="fw-bold mb-1">Movimiento por día de la semana</h5>
                <p className="text-muted small mb-4">Comparativa de turnos e ingresos de lunes a domingo</p>

                <div className="d-grid gap-3">
                  {data.porDia.map((d: any) => {
                    const pct = Math.round((d.reservas / maxDia) * 100);
                    const esTop = data.kpis.diaPico && data.kpis.diaPico.dia === d.dia && d.reservas > 0;
                    return (
                      <div key={d.dia}>
                        <div className="d-flex justify-content-between small mb-1">
                          <span className="fw-semibold">
                            {d.dia} {esTop && <span className="cp-badge-pagado ms-1">Mayor demanda</span>}
                          </span>
                          <span className="text-muted">
                            <strong>{d.reservas}</strong> reservas · ${d.ingresos.toFixed(2)}
                          </span>
                        </div>
                        <div className="progress" style={{ height: 10, backgroundColor: '#eef2f0' }}>
                          <div
                            className="progress-bar"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: esTop ? '#1b653d' : '#65a30d',
                              borderRadius: 6,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Horas con más movimiento */}
            <div className="col-lg-6">
              <div className="cp-card h-100">
                <h5 className="fw-bold mb-1">Franjas horarias con más movimiento</h5>
                <p className="text-muted small mb-3">Demanda por hora desde apertura (08:00) hasta cierre (22:00)</p>

                <div className="table-responsive" style={{ maxHeight: 330 }}>
                  <table className="table table-borderless align-middle mb-0">
                    <thead>
                      <tr className="text-muted" style={{ fontSize: '0.72rem', letterSpacing: '0.05em' }}>
                        <th>HORA</th>
                        <th>DEMANDA</th>
                        <th className="text-end">TURNOS</th>
                        <th className="text-end">RECAUDADO</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.porHora.map((h: any) => {
                        const pct = Math.round((h.reservas / maxHora) * 100);
                        const esHoraTop = data.kpis.horaPico && data.kpis.horaPico.hora === h.hora && h.reservas > 0;
                        return (
                          <tr key={h.hora} className="border-top">
                            <td className="fw-semibold small py-2">{h.hora}</td>
                            <td style={{ width: '42%' }}>
                              <div className="progress" style={{ height: 8, backgroundColor: '#eef2f0' }}>
                                <div
                                  className="progress-bar"
                                  style={{
                                    width: `${pct}%`,
                                    backgroundColor: esHoraTop ? '#1b653d' : '#84cc16',
                                  }}
                                />
                              </div>
                            </td>
                            <td className="text-end small fw-semibold">{h.reservas}</td>
                            <td className="text-end small text-muted">${h.ingresos.toFixed(2)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>

          {/* Rendimiento por cancha */}
          <div className="cp-card">
            <h5 className="fw-bold mb-3">Rendimiento por cancha en el periodo</h5>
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
                  {data.porCancha.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="text-center text-muted py-3 small">
                        Sin movimientos registrados en las fechas seleccionadas.
                      </td>
                    </tr>
                  ) : (
                    data.porCancha.map((c: any) => (
                      <tr key={c.canchaId} className="border-top">
                        <td className="fw-semibold small py-3">{c.cancha}</td>
                        <td className="small">{c.reservas}</td>
                        <td className="small fw-semibold" style={{ color: '#1b653d' }}>
                          ${c.ingresos.toFixed(2)}
                        </td>
                        <td className="small text-danger fw-semibold">${c.porCobrar.toFixed(2)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}