// Dependencias, iconos, servicios y tipos
import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Search, Check } from 'lucide-react';
import { api } from '../services/api';
import type { Cliente, Reserva } from '../types/models';

// Vista de gestión y directorio de clientes
export function ClientesPage() {
  // Estados de listado, búsqueda y vista de formulario
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [busqueda, setBusqueda] = useState('');
  const [vistaCrear, setVistaCrear] = useState(false);

  // Estados del formulario de creación de cliente
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [correo, setCorreo] = useState('');
  const [cedula, setCedula] = useState('');
  const [direccion, setDireccion] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [error, setError] = useState('');

  // Estados del modal de ficha detalle, edición e historial
  const [ficha, setFicha] = useState<{ cliente: Cliente; reservas: Reserva[] } | null>(null);
  const [editNombre, setEditNombre] = useState('');
  const [editTelefono, setEditTelefono] = useState('');
  const [editCorreo, setEditCorreo] = useState('');
  const [editCedula, setEditCedula] = useState('');
  const [editDireccion, setEditDireccion] = useState('');
  const [editObs, setEditObs] = useState('');

  // Consulta y filtrado de clientes desde la API
  const cargar = async (q = busqueda) => {
    try {
      setError('');
      setClientes(await api.listarClientes(q));
    } catch (err: any) {
      setError(err.message);
    }
  };

  useEffect(() => {
    cargar();
  }, []);

  // Carga de historial y datos editables en el modal de ficha
  const abrirFicha = async (id: number) => {
    try {
      setError('');
      const data = await api.historialCliente(id);
      setFicha(data);
      setEditNombre(data.cliente.nombre);
      setEditTelefono(data.cliente.telefono);
      setEditCorreo(data.cliente.correo || '');
      setEditCedula(data.cliente.cedula || '');
      setEditDireccion(data.cliente.direccion || '');
      setEditObs(data.cliente.observaciones || '');
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Actualización de datos del cliente seleccionado
  const actualizarCliente = async (e: FormEvent) => {
    e.preventDefault();
    if (!ficha) return;
    try {
      setError('');
      await api.actualizarCliente(ficha.cliente.id, {
        nombre: editNombre,
        telefono: editTelefono,
        correo: editCorreo || null,
        cedula: editCedula || null,
        direccion: editDireccion || null,
        observaciones: editObs || null,
      });
      setFicha(null);
      cargar();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Registro de nuevo cliente
  const guardarCliente = async (e: FormEvent) => {
    e.preventDefault();
    try {
      setError('');
      await api.crearCliente({
        nombre,
        telefono,
        correo: correo || null,
        cedula: cedula || null,
        direccion: direccion || null,
        observaciones: observaciones || null,
      });
      setNombre('');
      setTelefono('');
      setCorreo('');
      setCedula('');
      setDireccion('');
      setObservaciones('');
      setVistaCrear(false);
      cargar();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Vista de formulario de nuevo cliente
  if (vistaCrear) {
    return (
      <div>
        <div className="cp-kicker mb-1">Base de datos</div>
        <h2 className="fw-bold mb-1">Registrar cliente</h2>
        <p className="text-muted small mb-4">Completa los datos de contacto para registrar un nuevo cliente.</p>

        {error && <div className="alert alert-danger py-2">{error}</div>}

        <form onSubmit={guardarCliente}>
          <div className="cp-card mb-3">
            <div className="row g-3 mb-3">
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Nombre completo *</label>
                <input
                  className="form-control"
                  placeholder="Ej. Juan Pérez"
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  required
                />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Teléfono *</label>
                <input
                  className="form-control"
                  placeholder="Ej. 099 123 4567"
                  value={telefono}
                  onChange={(e) => setTelefono(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="row g-3 mb-3">
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Correo electrónico</label>
                <input
                  type="email"
                  className="form-control"
                  placeholder="cliente@correo.com"
                  value={correo}
                  onChange={(e) => setCorreo(e.target.value)}
                />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Cédula / identificación</label>
                <input
                  className="form-control"
                  placeholder="Ingrese el número de identificación"
                  value={cedula}
                  onChange={(e) => setCedula(e.target.value)}
                />
              </div>
            </div>

            <div className="row g-3 mb-3">
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Dirección</label>
                <input
                  className="form-control"
                  placeholder="Ciudad, sector y calle"
                  value={direccion}
                  onChange={(e) => setDireccion(e.target.value)}
                />
              </div>
              <div className="col-md-6">
                <label className="form-label small fw-semibold">Observaciones</label>
                <input
                  className="form-control"
                  placeholder="Notas adicionales (opcional)"
                  value={observaciones}
                  onChange={(e) => setObservaciones(e.target.value)}
                />
              </div>
            </div>

            <div className="text-muted" style={{ fontSize: '0.73rem' }}>* Campos obligatorios</div>
          </div>

          <div className="d-flex justify-content-end gap-2">
            <button
              type="button"
              className="btn cp-btn-soft px-4"
              onClick={() => {
                setError('');
                setVistaCrear(false);
              }}
            >
              Cancelar
            </button>
            <button type="submit" className="btn cp-btn-primary d-flex align-items-center gap-2 px-4">
              <Check size={16} /> Guardar cliente
            </button>
          </div>
        </form>
      </div>
    );
  }

  // Vista principal de directorio y búsqueda
  return (
    <div>
      <div className="cp-kicker mb-1">Base de datos</div>
      <h2 className="fw-bold mb-1">Clientes</h2>
      <p className="text-muted small mb-4">Consulta los datos de contacto y el historial de reservas de cada cliente.</p>

      {error && <div className="alert alert-danger py-2">{error}</div>}

      {/* Barra de búsqueda y botón de registro */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div className="position-relative" style={{ maxWidth: 340, width: '100%' }}>
          <Search size={15} className="position-absolute text-muted" style={{ left: 12, top: 11 }} />
          <input
            className="form-control ps-5 bg-white"
            placeholder="Buscar por nombre o teléfono..."
            value={busqueda}
            onChange={(e) => {
              setBusqueda(e.target.value);
              cargar(e.target.value);
            }}
          />
        </div>

        <button
          className="btn cp-btn-primary d-flex align-items-center gap-2"
          onClick={() => {
            setError('');
            setVistaCrear(true);
          }}
        >
          <Plus size={16} /> Registrar cliente
        </button>
      </div>

      {/* Tabla principal de clientes */}
      <div className="cp-card">
        <div className="table-responsive">
          <table className="table table-hover table-borderless align-middle mb-0">
            <thead>
              <tr className="text-muted" style={{ fontSize: '0.72rem', letterSpacing: '0.05em' }}>
                <th>CLIENTE</th>
                <th>TELÉFONO</th>
                <th>RESERVAS</th>
                <th>SALDO</th>
                <th>ÚLTIMA RESERVA</th>
              </tr>
            </thead>
            <tbody>
              {clientes.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center text-muted py-4 small">
                    No se encontraron clientes registrados.
                  </td>
                </tr>
              ) : (
                clientes.map((c) => (
                  <tr key={c.id} className="border-top" style={{ cursor: 'pointer' }} onClick={() => abrirFicha(c.id)}>
                    <td className="fw-semibold small py-3">{c.nombre}</td>
                    <td className="small">{c.telefono}</td>
                    <td className="small">{c.reservas}</td>
                    <td className="small fw-semibold" style={{ color: c.saldo > 0 ? '#dc2626' : '#111827' }}>
                      ${c.saldo.toFixed(2)}
                    </td>
                    <td className="small text-muted">{c.ultimaReserva || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal de ficha editable e historial de reservas */}
      {ficha && (
        <div className="modal d-block" style={{ backgroundColor: 'rgba(0,0,0,0.45)' }}>
          <div className="modal-dialog modal-lg">
            <div className="modal-content rounded-4 border-0">
              <div className="modal-header">
                <h5 className="modal-title fw-bold">Ficha del cliente · {ficha.cliente.nombre}</h5>
                <button type="button" className="btn-close" onClick={() => setFicha(null)} />
              </div>
              <div className="modal-body">
                {error && <div className="alert alert-danger py-2">{error}</div>}
                <form onSubmit={actualizarCliente} className="row g-2 mb-4">
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold">Nombre</label>
                    <input
                      className="form-control form-control-sm"
                      value={editNombre}
                      onChange={(e) => setEditNombre(e.target.value)}
                      required
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold">Teléfono</label>
                    <input
                      className="form-control form-control-sm"
                      value={editTelefono}
                      onChange={(e) => setEditTelefono(e.target.value)}
                      required
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold">Correo electrónico</label>
                    <input
                      type="email"
                      className="form-control form-control-sm"
                      value={editCorreo}
                      onChange={(e) => setEditCorreo(e.target.value)}
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold">Cédula / identificación</label>
                    <input
                      className="form-control form-control-sm"
                      value={editCedula}
                      onChange={(e) => setEditCedula(e.target.value)}
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold">Dirección</label>
                    <input
                      className="form-control form-control-sm"
                      value={editDireccion}
                      onChange={(e) => setEditDireccion(e.target.value)}
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold">Observaciones</label>
                    <input
                      className="form-control form-control-sm"
                      value={editObs}
                      onChange={(e) => setEditObs(e.target.value)}
                    />
                  </div>
                  <div className="col-12 text-end mt-2">
                    <button type="submit" className="btn cp-btn-primary btn-sm">Guardar datos</button>
                  </div>
                </form>

                {/* Historial de turnos del cliente */}
                <h6 className="fw-bold mb-2">Historial de reservas ({ficha.reservas.length})</h6>
                <div className="table-responsive" style={{ maxHeight: 240 }}>
                  <table className="table table-sm align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Fecha</th>
                        <th>Hora</th>
                        <th>Cancha</th>
                        <th>Estado</th>
                        <th className="text-end">Saldo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ficha.reservas.map((r) => (
                        <tr key={r.id}>
                          <td className="small">{r.fecha}</td>
                          <td className="small">{r.horaInicio}</td>
                          <td className="small">{r.cancha.nombre}</td>
                          <td className="small text-capitalize">{r.estado.replace('_', ' ')}</td>
                          <td className="small text-end fw-semibold">${r.saldo.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}