import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Check } from 'lucide-react';
import { api, hoyGuayaquil } from '../services/api';
import type { Cancha, Cliente, MetodoPago } from '../types/models';

const HORAS_DIA = Array.from({ length: 15 }, (_, i) => `${String(8 + i).padStart(2, '0')}:00`);

export function ReservasPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();

  const [canchas, setCanchas] = useState<Cancha[]>([]);
  const [cliente, setCliente] = useState('');
  const [telefono, setTelefono] = useState('');
  const [sugerencias, setSugerencias] = useState<Cliente[]>([]);
  const [clienteSeleccionado, setClienteSeleccionado] = useState<Cliente | null>(null);

  const [fecha, setFecha] = useState(params.get('fecha') || hoyGuayaquil());
  const [canchaId, setCanchaId] = useState<number>(Number(params.get('canchaId')) || 1);
  const [horaInicio, setHoraInicio] = useState(params.get('hora') || '18:00');
  const [valorTotal, setValorTotal] = useState('30');
  const [abono, setAbono] = useState('10');
  const [metodoAbono, setMetodoAbono] = useState<MetodoPago>('transferencia');
  const [ocupada, setOcupada] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.listarCanchas(true).then((lista) => {
      setCanchas(lista);
      if (lista.length > 0 && !params.get('canchaId')) {
        setCanchaId(lista[0].id);
        setValorTotal(String(lista[0].tarifaHora));
      }
    });
  }, []);

  useEffect(() => {
    api
      .disponibilidad(fecha, canchaId)
      .then((d) => {
        const turno = d.canchas[0]?.turnos.find((t) => t.hora === horaInicio);
        setOcupada(Boolean(turno && turno.estado !== 'disponible'));
      })
      .catch(() => setOcupada(false));
  }, [fecha, canchaId, horaInicio]);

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

  const handleCanchaChange = (id: number) => {
    setCanchaId(id);
    const c = canchas.find((x) => x.id === id);
    if (c) setValorTotal(String(c.tarifaHora));
  };

  const horaActualGuayaquil = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Guayaquil', hour: '2-digit', hourCycle: 'h23' }).format(new Date())
  );
  const esPasado =
    fecha < hoyGuayaquil() || (fecha === hoyGuayaquil() && Number(horaInicio.slice(0, 2)) < horaActualGuayaquil);

  const saldoPendiente = Math.max(0, Number(valorTotal || 0) - Number(abono || 0));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      setError('');
      await api.crearReserva({
        fecha,
        horaInicio,
        canchaId,
        ...(clienteSeleccionado
          ? { clienteId: clienteSeleccionado.id }
          : { cliente: { nombre: cliente, telefono } }),
        valorTotal: Number(valorTotal),
        abono: Number(abono),
        metodoAbono,
      });
      navigate('/calendario');
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div>
      <div className="cp-kicker mb-1">Gestión de turnos</div>
      <h2 className="fw-bold mb-1">Registrar una reserva</h2>
      <p className="text-muted small mb-4">
        Completa los datos del cliente, el horario y el abono para separar la cancha.
      </p>

      {error && <div className="alert alert-danger py-2">{error}</div>}

      {clienteSeleccionado && clienteSeleccionado.saldo > 0 && (
        <div className="alert alert-warning py-2 small">
          ⚠️ <strong>Cliente con saldo pendiente:</strong> {clienteSeleccionado.nombre} adeuda{' '}
          <strong>${clienteSeleccionado.saldo.toFixed(2)}</strong> de reservas anteriores.
        </div>
      )}

      <div className="row g-4">
        <div className="col-lg-8">
          <form className="cp-card" onSubmit={handleSubmit}>
            <h5 className="fw-bold mb-4">Datos de la reserva</h5>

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

            <div className="row g-3 mb-3">
              <div className="col-md-4">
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
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Cancha</label>
                <select className="form-select" value={canchaId} onChange={(e) => handleCanchaChange(Number(e.target.value))}>
                  {canchas.map((c) => (
                    <option key={c.id} value={c.id}>{c.nombre}</option>
                  ))}
                </select>
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Horario disponible</label>
                <select
                  className={`form-select ${ocupada || esPasado ? 'border-danger text-danger' : 'border-success text-success fw-semibold'}`}
                  value={horaInicio}
                  onChange={(e) => setHoraInicio(e.target.value)}
                >
                  {HORAS_DIA.map((h) => {
                    const fin = `${String(Number(h.slice(0, 2)) + 1).padStart(2, '0')}:00`;
                    return (
                      <option key={h} value={h}>
                        {h} – {fin}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            <div className="row g-3 mb-4">
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Valor total ($)</label>
                <input type="number" step="0.01" className="form-control" value={valorTotal} onChange={(e) => setValorTotal(e.target.value)} required />
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Abono recibido ($)</label>
                <input type="number" step="0.01" className="form-control" value={abono} onChange={(e) => setAbono(e.target.value)} required />
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Método de abono</label>
                <select className="form-select" value={metodoAbono} onChange={(e) => setMetodoAbono(e.target.value as MetodoPago)}>
                  <option value="transferencia">Transferencia</option>
                  <option value="efectivo">Efectivo</option>
                </select>
              </div>
            </div>

            <div
              className="rounded-3 p-3 mb-4 d-flex flex-wrap justify-content-between align-items-center"
              style={{ backgroundColor: '#eaf5ee' }}
            >
              <div>
                <div className="cp-kicker">Saldo pendiente</div>
                <div className="fs-4 fw-bold" style={{ color: '#1b653d' }}>
                  $ {saldoPendiente.toFixed(2).replace('.', ',')}
                </div>
              </div>
              <div className="text-muted small">Se cobrará antes de iniciar el partido.</div>
            </div>

            <div className="d-flex gap-2">
              <button type="submit" className="btn cp-btn-primary d-flex align-items-center gap-2" disabled={ocupada || esPasado}>
                <Check size={17} /> Confirmar reserva
              </button>
              <button type="button" className="btn btn-light px-4" onClick={() => navigate('/calendario')}>
                Cancelar
              </button>
            </div>
          </form>
        </div>

        <div className="col-lg-4 d-flex flex-column gap-3">
          <div className="rounded-4 p-4" style={{ backgroundColor: ocupada || esPasado ? '#fee2e2' : '#eaf5ee' }}>
            <h6 className="fw-bold mb-3" style={{ color: ocupada || esPasado ? '#991b1b' : '#132a1e' }}>
              Validación de horario
            </h6>
            <ul className="list-unstyled small mb-0 d-grid gap-2" style={{ color: ocupada || esPasado ? '#991b1b' : '#1b653d' }}>
              <li>{esPasado ? '✕ Horario ya transcurrido' : ocupada ? '✕ Cancha ocupada en ese horario' : '✓ Cancha disponible'}</li>
              <li>✓ Sin cruces de reserva</li>
              <li>✓ Saldo calculado automáticamente</li>
            </ul>
          </div>

          <div className="cp-card">
            <h6 className="fw-bold mb-2">Importante</h6>
            <p className="text-muted small mb-0">
              La reserva solo se confirma si la cancha está libre en la fecha y hora elegidas.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}