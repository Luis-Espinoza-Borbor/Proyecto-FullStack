// Dependencias, enrutamiento, iconos, servicios y tipos
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Check, MessageCircle, Trash2 } from 'lucide-react';
import { api, hoyGuayaquil } from '../services/api';
import type { Cancha, Cliente, MetodoPago } from '../types/models';

// Estructura de turnos agrupados consecutivos por cliente
interface ReservaAgrupada {
  clave: string;
  ids: number[];
  fecha: string;
  horaInicioNum: number;
  horaFinNum: number;
  duracion: number;
  canchaId: number;
  canchaNombre: string;
  clienteId: number;
  clienteNombre: string;
  clienteTelefono: string;
  saldoTotal: number;
  pagadoCompleto: boolean;
}

// Filtra reservas vigentes y agrupa bloques horarios contiguos
function agruparReservasVigentes(lista: any[]): ReservaAgrupada[] {
  const hoy = hoyGuayaquil();
  const horaActual = Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'America/Guayaquil',
      hour: '2-digit',
      hourCycle: 'h23',
    }).format(new Date())
  );

  // Filtrado de reservas activas no vencidas y ordenamiento cronológico
  const vigentes = lista
    .filter((r) => {
      if (r.estado !== 'reservado' && r.estado !== 'pagado') return false;
      const hInicio = Number(String(r.horaInicio || '00:00').slice(0, 2));
      if (r.fecha < hoy) return false;
      if (r.fecha === hoy && hInicio + 1 <= horaActual) return false;
      return true;
    })
    .sort((a, b) => {
      if (a.fecha !== b.fecha) return a.fecha.localeCompare(b.fecha);
      const cA = a.canchaId ?? a.cancha?.id ?? 0;
      const cB = b.canchaId ?? b.cancha?.id ?? 0;
      if (cA !== cB) return cA - cB;
      return Number(String(a.horaInicio).slice(0, 2)) - Number(String(b.horaInicio).slice(0, 2));
    });

  // Consolidación de horas consecutivas del mismo cliente y cancha
  const grupos: ReservaAgrupada[] = [];

  for (const r of vigentes) {
    const hNum = Number(String(r.horaInicio).slice(0, 2));
    const cId = r.canchaId ?? r.cancha?.id ?? 0;
    const clId = r.clienteId ?? r.cliente?.id ?? 0;
    const cNombre = r.cancha?.nombre || r.canchaNombre || '—';
    const clNombre = r.cliente?.nombre || r.clienteNombre || '—';
    const clTel = r.cliente?.telefono || r.clienteTelefono || '';
    const saldoItem = Number(r.saldo || 0);

    const anterior = grupos[grupos.length - 1];
    if (
      anterior &&
      anterior.fecha === r.fecha &&
      anterior.canchaId === cId &&
      anterior.clienteId === clId &&
      anterior.horaFinNum === hNum
    ) {
      anterior.ids.push(r.id);
      anterior.horaFinNum = hNum + 1;
      anterior.duracion += 1;
      anterior.saldoTotal = Number((anterior.saldoTotal + saldoItem).toFixed(2));
      anterior.pagadoCompleto = anterior.saldoTotal <= 0;
    } else {
      grupos.push({
        clave: `${r.id}`,
        ids: [r.id],
        fecha: r.fecha,
        horaInicioNum: hNum,
        horaFinNum: hNum + 1,
        duracion: 1,
        canchaId: cId,
        canchaNombre: cNombre,
        clienteId: clId,
        clienteNombre: clNombre,
        clienteTelefono: clTel,
        saldoTotal: saldoItem,
        pagadoCompleto: saldoItem <= 0,
      });
    }
  }

  return grupos.sort((a, b) =>
    a.fecha !== b.fecha ? a.fecha.localeCompare(b.fecha) : a.horaInicioNum - b.horaInicioNum
  );
}

// Vista de registro de reservas y gestión de recordatorios
export function ReservasPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();

  // Estados del formulario y horario configurado del complejo
  const [canchas, setCanchas] = useState<Cancha[]>([]);
  const [horaApertura, setHoraApertura] = useState(8);
  const [horaCierre, setHoraCierre] = useState(23);
  const [cliente, setCliente] = useState('');
  const [telefono, setTelefono] = useState('');
  const [sugerencias, setSugerencias] = useState<Cliente[]>([]);
  const [clienteSeleccionado, setClienteSeleccionado] = useState<Cliente | null>(null);

  const [fecha, setFecha] = useState(params.get('fecha') || hoyGuayaquil());
  const [canchaId, setCanchaId] = useState<number>(Number(params.get('canchaId')) || 1);
  const [horaInicio, setHoraInicio] = useState(params.get('hora') || '18:00');
  const [duracionHoras, setDuracionHoras] = useState<number>(1);
  const [valorTotal, setValorTotal] = useState('30');
  const [abono, setAbono] = useState('10');
  const [metodoAbono, setMetodoAbono] = useState<MetodoPago>('transferencia');
  const [ocupada, setOcupada] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  // Estados de listado vigente, selección múltiple y notificaciones WhatsApp
  const [reservasAgrupadas, setReservasAgrupadas] = useState<ReservaAgrupada[]>([]);
  const [seleccionadas, setSeleccionadas] = useState<string[]>([]);
  const [enviandoClave, setEnviandoClave] = useState<string | null>(null);
  const [eliminando, setEliminando] = useState(false);
  const [msgWhatsapp, setMsgWhatsapp] = useState('');

  // Carga de reservas activas agrupadas
  const cargarReservasActivas = async () => {
    try {
      const lista = await api.listarReservas();
      setReservasAgrupadas(agruparReservasVigentes(lista));
      setSeleccionadas([]);
    } catch {
      setReservasAgrupadas([]);
    }
  };

  // Carga inicial de canchas activas, horarios del complejo y reservas vigentes
  useEffect(() => {
    Promise.all([api.listarCanchas(true), api.obtenerConfiguracion()])
      .then(([lista, cfg]) => {
        setCanchas(lista);
        const ap = Number(String(cfg.horario?.apertura || '08:00').slice(0, 2));
        const ci = Number(String(cfg.horario?.cierre || '23:00').slice(0, 2));
        setHoraApertura(ap);
        setHoraCierre(ci);

        const paramCancha = Number(params.get('canchaId'));
        const canchaInicial = lista.find((c) => c.id === paramCancha) || lista[0];
        if (canchaInicial) {
          setCanchaId(canchaInicial.id);
          setValorTotal(String(canchaInicial.tarifaHora * duracionHoras));
        }
      })
      .catch((err: any) => setError(err.message));

    cargarReservasActivas();
  }, []);

  // Verificación de cruces de horario para bloques de 1 a 4 horas
  useEffect(() => {
    const horaBase = Number(horaInicio.slice(0, 2));
    if (horaBase + duracionHoras > horaCierre) {
      setOcupada(true);
      return;
    }

    api
      .disponibilidad(fecha, canchaId)
      .then((d) => {
        const turnos = d.canchas[0]?.turnos || [];
        let hayCruce = false;
        for (let i = 0; i < duracionHoras; i++) {
          const hStr = `${String(horaBase + i).padStart(2, '0')}:00`;
          const turno = turnos.find((t) => t.hora === hStr);
          if (turno && turno.estado !== 'disponible') {
            hayCruce = true;
            break;
          }
        }
        setOcupada(hayCruce);
      })
      .catch(() => setOcupada(false));
  }, [fecha, canchaId, horaInicio, duracionHoras, horaCierre]);

  // Búsqueda y autocompletado de clientes existentes
  const buscarClientes = async (texto: string) => {
    setClienteSeleccionado(null);
    if (texto.trim().length < 2) {
      setSugerencias([]);
      return;
    }
    try {
      const lista = await api.listarClientes(texto.trim());
      setSugerencias(lista.slice(0, 5));
    } catch {
      setSugerencias([]);
    }
  };

  const elegirCliente = (c: Cliente) => {
    setCliente(c.nombre);
    setTelefono(c.telefono);
    setClienteSeleccionado(c);
    setSugerencias([]);
  };

  // Recálculo de tarifa al cambiar de cancha o duración
  const handleCanchaChange = (id: number) => {
    setCanchaId(id);
    const c = canchas.find((x) => x.id === id);
    if (c) setValorTotal(String(c.tarifaHora * duracionHoras));
  };

  const handleDuracionChange = (horas: number) => {
    setDuracionHoras(horas);
    const c = canchas.find((x) => x.id === canchaId);
    if (c) setValorTotal(String(c.tarifaHora * horas));
  };

  // Generación dinámica de franjas horarias según configuración
  const horasDisponibles = Array.from(
    { length: Math.max(0, horaCierre - horaApertura) },
    (_, i) => `${String(horaApertura + i).padStart(2, '0')}:00`
  );

  // Validaciones de tiempo, cierre y saldo
  const horaActualGuayaquil = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Guayaquil', hour: '2-digit', hourCycle: 'h23' }).format(new Date())
  );
  const horaBaseNum = Number(horaInicio.slice(0, 2));
  const fueraDeHorario = horaBaseNum < horaApertura || horaBaseNum + duracionHoras > horaCierre;
  const esPasado =
    fecha < hoyGuayaquil() || (fecha === hoyGuayaquil() && horaBaseNum < horaActualGuayaquil);

  const saldoPendiente = Math.max(0, Number(valorTotal || 0) - Number(abono || 0));

  // Registro secuencial de turnos consecutivos y disparo de WhatsApp final
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (guardando) return;
    try {
      setGuardando(true);
      setError('');
      const totalNum = Number(valorTotal);
      const abonoNum = Number(abono);
      const valorPorHora = Number((totalNum / duracionHoras).toFixed(2));
      const abonoPorHora = Number((abonoNum / duracionHoras).toFixed(2));

      let clienteIdActual = clienteSeleccionado?.id;

      for (let i = 0; i < duracionHoras; i++) {
        const hStr = `${String(horaBaseNum + i).padStart(2, '0')}:00`;
        const valorTurno =
          i === duracionHoras - 1 ? Number((totalNum - valorPorHora * i).toFixed(2)) : valorPorHora;
        const abonoTurno =
          i === duracionHoras - 1 ? Number((abonoNum - abonoPorHora * i).toFixed(2)) : abonoPorHora;

        const creada: any = await api.crearReserva({
          fecha,
          horaInicio: hStr,
          canchaId,
          ...(clienteIdActual
            ? { clienteId: clienteIdActual }
            : { cliente: { nombre: cliente, telefono } }),
          valorTotal: valorTurno,
          abono: abonoTurno,
          metodoAbono,
          silenciarWhatsapp: i < duracionHoras - 1,
        });

        if (!clienteIdActual && creada?.cliente?.id) {
          clienteIdActual = creada.cliente.id;
        }
      }

      navigate('/calendario');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  // Envío manual de recordatorio por WhatsApp
  const enviarRecordatorio = async (grupo: ReservaAgrupada) => {
    try {
      setEnviandoClave(grupo.clave);
      setMsgWhatsapp('');
      setError('');
      const res: any = await api.enviarRecordatorioWhatsApp(grupo.ids[0]);
      if (res.enviado) {
        setMsgWhatsapp(`Recordatorio enviado por WhatsApp al +${res.numero}`);
      } else if (res.urlWeb) {
        if (res.detalleMeta) {
          setError(`${res.detalleMeta}. Se abrió WhatsApp Web como respaldo.`);
        }
        window.open(res.urlWeb, '_blank', 'noopener,noreferrer');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setEnviandoClave(null);
    }
  };

  // Gestión de selección y cancelación de reservas vigentes
  const toggleSeleccion = (clave: string) => {
    setSeleccionadas((prev) =>
      prev.includes(clave) ? prev.filter((c) => c !== clave) : [...prev, clave]
    );
  };

  const toggleTodas = () => {
    if (seleccionadas.length === reservasAgrupadas.length) {
      setSeleccionadas([]);
    } else {
      setSeleccionadas(reservasAgrupadas.map((g) => g.clave));
    }
  };

  const eliminarGrupos = async (gruposAEliminar: ReservaAgrupada[]) => {
    if (gruposAEliminar.length === 0) return;
    try {
      setEliminando(true);
      setError('');
      setMsgWhatsapp('');
      for (const g of gruposAEliminar) {
        for (const id of g.ids) {
          await api.cancelarReserva(id);
        }
      }
      await cargarReservasActivas();
      setMsgWhatsapp(
        gruposAEliminar.length === 1
          ? 'Reserva eliminada de la lista correctamente.'
          : `${gruposAEliminar.length} reservas eliminadas de la lista correctamente.`
      );
    } catch (err: any) {
      setError(err.message);
    } finally {
      setEliminando(false);
    }
  };

  return (
    <div>
      {/* Encabezado de página */}
      <div className="cp-kicker mb-1">Gestión de turnos</div>
      <h2 className="fw-bold mb-1">Registrar una reserva</h2>
      <p className="text-muted small mb-4">
        Completa los datos del cliente, el horario, la duración y el abono para separar la cancha.
      </p>

      {error && <div className="alert alert-danger py-2">{error}</div>}
      {msgWhatsapp && <div className="alert alert-success py-2">{msgWhatsapp}</div>}

      {clienteSeleccionado && clienteSeleccionado.saldo > 0 && (
        <div className="alert alert-warning py-2 small">
          ⚠️ <strong>Cliente con saldo pendiente:</strong> {clienteSeleccionado.nombre} adeuda{' '}
          <strong>${clienteSeleccionado.saldo.toFixed(2)}</strong> de reservas anteriores.
        </div>
      )}

      {/* Formulario principal y panel lateral de validación */}
      <div className="row g-4 mb-4">
        <div className="col-lg-8">
          <form className="cp-card" onSubmit={handleSubmit}>
            <h5 className="fw-bold mb-4">Datos de la reserva</h5>

            {/* Datos y autocompletado del cliente */}
            <div className="row g-3 mb-3">
              <div className="col-md-6 position-relative">
                <label className="form-label small fw-semibold">Cliente</label>
                <input
                  className="form-control"
                  placeholder="Ej. Carlos Zambrano"
                  value={cliente}
                  onChange={(e) => {
                    setCliente(e.target.value);
                    buscarClientes(e.target.value);
                  }}
                  required
                />
                {sugerencias.length > 0 && (
                  <div className="list-group position-absolute w-100 shadow-sm mt-1" style={{ zIndex: 20 }}>
                    {sugerencias.map((s) => (
                      <button
                        type="button"
                        key={s.id}
                        className="list-group-item list-group-item-action d-flex justify-content-between align-items-center small"
                        onClick={() => elegirCliente(s)}
                      >
                        <span>
                          <strong>{s.nombre}</strong> · {s.telefono}
                        </span>
                        {s.saldo > 0 && <span className="badge bg-warning text-dark">Debe ${s.saldo.toFixed(2)}</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Teléfono</label>
                <input
                  className="form-control"
                  placeholder="09XXXXXXXX"
                  value={telefono}
                  onChange={(e) => {
                    setTelefono(e.target.value);
                    buscarClientes(e.target.value);
                  }}
                  required
                />
              </div>
            </div>

            {/* Selección de fecha, cancha, hora y duración */}
            <div className="row g-3 mb-3">
              <div className="col-md-3">
                <label className="form-label small fw-semibold">Fecha</label>
                <input
                  type="date"
                  min={hoyGuayaquil()}
                  className="form-control"
                  value={fecha}
                  onChange={(e) => setFecha(e.target.value)}
                  required
                />
              </div>
              <div className="col-md-3">
                <label className="form-label small fw-semibold">Cancha</label>
                <select className="form-select" value={canchaId} onChange={(e) => handleCanchaChange(Number(e.target.value))}>
                  {canchas.map((c) => (
                    <option key={c.id} value={c.id}>{c.nombre}</option>
                  ))}
                </select>
              </div>
              <div className="col-md-3">
                <label className="form-label small fw-semibold">Hora inicio</label>
                <select
                  className={`form-select ${ocupada || esPasado || fueraDeHorario ? 'border-danger text-danger' : 'border-success text-success fw-semibold'}`}
                  value={horaInicio}
                  onChange={(e) => setHoraInicio(e.target.value)}
                >
                  {horasDisponibles.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-md-3">
                <label className="form-label small fw-semibold">Duración</label>
                <select
                  className="form-select"
                  value={duracionHoras}
                  onChange={(e) => handleDuracionChange(Number(e.target.value))}
                >
                  <option value={1}>1 hora</option>
                  <option value={2}>2 horas</option>
                  <option value={3}>3 horas</option>
                  <option value={4}>4 horas</option>
                </select>
              </div>
            </div>

            {/* Tarifas, abono y método de pago */}
            <div className="row g-3 mb-4">
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Valor total ($)</label>
                <input
                  type="number"
                  step="0.01"
                  className="form-control"
                  value={valorTotal}
                  onChange={(e) => setValorTotal(e.target.value)}
                  required
                />
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Abono recibido ($)</label>
                <input
                  type="number"
                  step="0.01"
                  className="form-control"
                  value={abono}
                  onChange={(e) => setAbono(e.target.value)}
                  required
                />
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Método de abono</label>
                <select className="form-select" value={metodoAbono} onChange={(e) => setMetodoAbono(e.target.value as MetodoPago)}>
                  <option value="transferencia">Transferencia</option>
                  <option value="efectivo">Efectivo</option>
                </select>
              </div>
            </div>

            {/* Resumen de saldo pendiente */}
            <div
              className="rounded-3 p-3 mb-4 d-flex flex-wrap justify-content-between align-items-center"
              style={{ backgroundColor: '#eaf5ee' }}
            >
              <div>
                <div className="cp-kicker">
                  Saldo pendiente ({duracionHoras} {duracionHoras === 1 ? 'hora' : 'horas'}: {horaInicio} – {String(horaBaseNum + duracionHoras).padStart(2, '0')}:00)
                </div>
                <div className="fs-4 fw-bold" style={{ color: '#1b653d' }}>
                  $ {saldoPendiente.toFixed(2)}
                </div>
              </div>
              <div className="text-muted small">Se cobrará antes de iniciar el partido.</div>
            </div>

            {/* Botones de confirmación */}
            <div className="d-flex gap-2">
              <button
                type="submit"
                className="btn cp-btn-primary d-flex align-items-center gap-2"
                disabled={guardando || ocupada || esPasado || fueraDeHorario}
              >
                <Check size={17} /> {guardando ? 'Guardando...' : 'Confirmar reserva'}
              </button>
              <button type="button" className="btn btn-light px-4" onClick={() => navigate('/calendario')}>
                Cancelar
              </button>
            </div>
          </form>
        </div>

        {/* Tarjeta lateral de validación en tiempo real */}
        <div className="col-lg-4 d-flex flex-column gap-3">
          <div className="rounded-4 p-4" style={{ backgroundColor: ocupada || esPasado || fueraDeHorario ? '#fee2e2' : '#eaf5ee' }}>
            <h6 className="fw-bold mb-3" style={{ color: ocupada || esPasado || fueraDeHorario ? '#991b1b' : '#132a1e' }}>
              Validación de horario
            </h6>
            <ul className="list-unstyled small mb-0 d-grid gap-2" style={{ color: ocupada || esPasado || fueraDeHorario ? '#991b1b' : '#1b653d' }}>
              <li>
                {esPasado
                  ? '✕ Horario ya transcurrido'
                  : fueraDeHorario
                  ? `✕ Excede hora de cierre (${String(horaCierre).padStart(2, '0')}:00)`
                  : ocupada
                  ? `✕ Cancha ocupada en el bloque de ${duracionHoras}h`
                  : `✓ Bloque disponible (${horaInicio} – ${String(horaBaseNum + duracionHoras).padStart(2, '0')}:00)`}
              </li>
              <li>✓ Sin cruces de reserva</li>
              <li>✓ Saldo calculado automáticamente</li>
              <li>✓ Confirmación WhatsApp al guardar</li>
            </ul>
          </div>

          <div className="cp-card">
            <h6 className="fw-bold mb-2">Importante</h6>
            <p className="text-muted small mb-0">
              Si seleccionas más de 1 hora, se reservarán automáticamente los turnos consecutivos y se enviará un solo resumen por WhatsApp.
            </p>
          </div>
        </div>
      </div>

      {/* Tabla de reservas vigentes y recordatorios por WhatsApp */}
      <div className="cp-card">
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
          <div>
            <h5 className="fw-bold mb-0">Reservas vigentes y recordatorios WhatsApp</h5>
            <small className="text-muted">Solo se muestran turnos actuales o futuros; las fechas pasadas se ocultan automáticamente</small>
          </div>

          {seleccionadas.length > 0 && (
            <button
              type="button"
              disabled={eliminando}
              onClick={() =>
                eliminarGrupos(reservasAgrupadas.filter((g) => seleccionadas.includes(g.clave)))
              }
              className="btn btn-sm btn-danger d-inline-flex align-items-center gap-1"
            >
              <Trash2 size={14} />
              {eliminando ? 'Eliminando...' : `Eliminar seleccionadas (${seleccionadas.length})`}
            </button>
          )}
        </div>

        <div className="table-responsive">
          <table className="table table-borderless align-middle mb-0">
            <thead>
              <tr className="text-muted" style={{ fontSize: '0.72rem', letterSpacing: '0.05em' }}>
                <th style={{ width: '36px' }}>
                  <input
                    type="checkbox"
                    className="form-check-input"
                    checked={reservasAgrupadas.length > 0 && seleccionadas.length === reservasAgrupadas.length}
                    onChange={toggleTodas}
                    disabled={reservasAgrupadas.length === 0}
                  />
                </th>
                <th>FECHA / HORARIO</th>
                <th>CANCHA</th>
                <th>CLIENTE</th>
                <th>ESTADO</th>
                <th className="text-end">ACCIONES</th>
              </tr>
            </thead>
            <tbody>
              {reservasAgrupadas.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center text-muted py-3 small">
                    No hay reservas vigentes o futuras pendientes.
                  </td>
                </tr>
              ) : (
                reservasAgrupadas.map((g) => {
                  const hIniStr = `${String(g.horaInicioNum).padStart(2, '0')}:00`;
                  const hFinStr = `${String(g.horaFinNum).padStart(2, '0')}:00`;
                  return (
                    <tr key={g.clave} className="border-top">
                      <td>
                        <input
                          type="checkbox"
                          className="form-check-input"
                          checked={seleccionadas.includes(g.clave)}
                          onChange={() => toggleSeleccion(g.clave)}
                        />
                      </td>
                      <td className="small fw-semibold py-3">
                        {g.fecha} · {hIniStr} - {hFinStr}
                        {g.duracion > 1 && (
                          <span className="badge bg-light text-dark border ms-2">{g.duracion}h</span>
                        )}
                      </td>
                      <td className="small">{g.canchaNombre}</td>
                      <td className="small">
                        <div className="fw-semibold">{g.clienteNombre}</div>
                        <div className="text-muted" style={{ fontSize: '0.75rem' }}>{g.clienteTelefono}</div>
                      </td>
                      <td className="small">
                        <span className={g.pagadoCompleto ? 'cp-badge-pagado' : 'cp-badge-abono'}>
                          {g.pagadoCompleto ? 'Pagado' : `Saldo $${g.saldoTotal.toFixed(2)}`}
                        </span>
                      </td>
                      <td className="text-end">
                        <div className="d-inline-flex gap-1">
                          <button
                            type="button"
                            onClick={() => enviarRecordatorio(g)}
                            disabled={enviandoClave === g.clave || eliminando}
                            className="btn btn-sm btn-outline-success d-inline-flex align-items-center gap-1"
                          >
                            <MessageCircle size={14} />
                            {enviandoClave === g.clave ? 'Enviando...' : 'Recordar'}
                          </button>
                          <button
                            type="button"
                            onClick={() => eliminarGrupos([g])}
                            disabled={eliminando}
                            className="btn btn-sm btn-outline-danger"
                            title="Eliminar reserva"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}