// Dependencias, iconos, servicios y tipos
import { useEffect, useState, type FormEvent } from 'react';
import { CloudUpload } from 'lucide-react';
import { api } from '../services/api';
import type { Cancha, Usuario } from '../types/models';

// Propiedades del componente
interface Props {
  usuario: Usuario;
}

// Vista de configuración general, tarifas, canchas y respaldos
export function ConfiguracionPage({ usuario }: Props) {
  // Estados de configuración general del complejo
  const [nombreComplejo, setNombreComplejo] = useState('');
  const [ciudad, setCiudad] = useState('');
  const [direccion, setDireccion] = useState('');
  const [apertura, setApertura] = useState('08:00');
  const [cierre, setCierre] = useState('23:00');
  const [tarifaHora, setTarifaHora] = useState('30');
  const [anticipoMinimo, setAnticipoMinimo] = useState('10');
  const [avisosReservas, setAvisosReservas] = useState(true);

  // Estados de gestión de canchas y mensajes generales
  const [canchas, setCanchas] = useState<Cancha[]>([]);
  const [nuevaCancha, setNuevaCancha] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  // Estados de respaldo manual en Firebase
  const [respaldandoNube, setRespaldandoNube] = useState(false);
  const [msgRespaldo, setMsgRespaldo] = useState('');
  const [errRespaldo, setErrRespaldo] = useState('');

  // Consulta inicial de parámetros y lista de canchas
  const cargar = async () => {
    try {
      setError('');
      const [cfg, listaCanchas] = await Promise.all([api.obtenerConfiguracion(), api.listarCanchas()]);
      setNombreComplejo(cfg.complejo.nombre);
      setCiudad(cfg.complejo.ciudad);
      setDireccion(cfg.complejo.direccion);
      setApertura(cfg.horario.apertura);
      setCierre(cfg.horario.cierre);
      setTarifaHora(String(cfg.tarifas.tarifaHora));
      setAnticipoMinimo(String(cfg.tarifas.anticipoMinimo));
      setAvisosReservas(cfg.tarifas.avisosReservas);
      setCanchas(listaCanchas);
    } catch (err: any) {
      setError(err.message);
    }
  };

  useEffect(() => {
    cargar();
  }, []);

  // Guardado de parámetros generales del complejo
  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    try {
      setError('');
      setMsg('');
      await api.actualizarConfiguracion({
        complejo: { nombre: nombreComplejo, ciudad, direccion },
        horario: { apertura, cierre, duracionTurnoMin: 60 },
        tarifas: {
          tarifaHora: Number(tarifaHora),
          anticipoMinimo: Number(anticipoMinimo),
          avisosReservas,
        },
      });
      setMsg('Cambios guardados correctamente');
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Creación y activación/desactivación de canchas
  const agregarCancha = async () => {
    if (!nuevaCancha.trim()) return;
    try {
      setError('');
      setMsg('');
      await api.crearCancha({ nombre: nuevaCancha, tarifaHora: Number(tarifaHora) });
      setNuevaCancha('');
      setMsg('Cancha agregada correctamente');
      cargar();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const toggleCancha = async (c: Cancha) => {
    try {
      setError('');
      setMsg('');
      await api.actualizarCancha(c.id, { activa: !c.activa });
      cargar();
    } catch (err: any) {
      setError(err.message);
    }
  };

  // Ejecución manual de respaldo en Firebase
  const ejecutarRespaldoNube = async () => {
    try {
      setRespaldandoNube(true);
      setMsgRespaldo('');
      setErrRespaldo('');
      const res = await api.respaldoFirebaseAhora();
      setMsgRespaldo(
        `Respaldo subido a Firebase (${res.documentoId}): ${res.resumen.totalReservas} reservas · $${res.resumen.ingresosRecaudados.toFixed(2)}`
      );
    } catch (err: any) {
      setErrRespaldo(err.message);
    } finally {
      setRespaldandoNube(false);
    }
  };

  // Opciones válidas de horario en formato HH:00 (00:00 a 23:00)
  const opcionesHora = Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, '0')}:00`);

  return (
    <div>
      {/* Encabezado de página */}
      <div className="cp-kicker mb-1">Administración</div>
      <h2 className="fw-bold mb-1">Configuración</h2>
      <p className="text-muted small mb-4">Personaliza los datos y las preferencias del complejo deportivo.</p>

      {error && <div className="alert alert-danger py-2">{error}</div>}
      {msg && <div className="alert alert-success py-2">{msg}</div>}

      <form onSubmit={guardar}>
        <div className="row g-4 mb-4">
          {/* Tarjeta de perfil del administrador */}
          <div className="col-lg-6">
            <div className="cp-card h-100">
              <h5 className="fw-bold mb-1">Perfil del administrador</h5>
              <p className="text-muted small mb-3">Nombre y datos de contacto</p>
              <div className="row align-items-center mb-2">
                <label className="col-sm-4 small text-muted">Nombre</label>
                <div className="col-sm-8">
                  <input className="form-control form-control-sm" value={usuario.nombre} disabled />
                </div>
              </div>
              <div className="row align-items-center mb-2">
                <label className="col-sm-4 small text-muted">Correo</label>
                <div className="col-sm-8">
                  <input className="form-control form-control-sm" value={usuario.correo} disabled />
                </div>
              </div>
              <div className="row align-items-center">
                <label className="col-sm-4 small text-muted">Rol</label>
                <div className="col-sm-8">
                  <input className="form-control form-control-sm text-uppercase" value={usuario.rol} disabled />
                </div>
              </div>
            </div>
          </div>

          {/* Tarjeta de datos del complejo */}
          <div className="col-lg-6">
            <div className="cp-card h-100">
              <h5 className="fw-bold mb-1">Datos del complejo</h5>
              <p className="text-muted small mb-3">Información visible del negocio</p>
              <div className="row align-items-center mb-2">
                <label className="col-sm-4 small text-muted">Nombre del complejo</label>
                <div className="col-sm-8">
                  <input
                    className="form-control form-control-sm"
                    value={nombreComplejo}
                    onChange={(e) => setNombreComplejo(e.target.value)}
                  />
                </div>
              </div>
              <div className="row align-items-center mb-2">
                <label className="col-sm-4 small text-muted">Ciudad</label>
                <div className="col-sm-8">
                  <input className="form-control form-control-sm" value={ciudad} onChange={(e) => setCiudad(e.target.value)} />
                </div>
              </div>
              <div className="row align-items-center">
                <label className="col-sm-4 small text-muted">Dirección</label>
                <div className="col-sm-8">
                  <input
                    className="form-control form-control-sm"
                    placeholder="Ingrese la dirección del complejo"
                    value={direccion}
                    onChange={(e) => setDireccion(e.target.value)}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Tarjeta de horarios de atención */}
          <div className="col-lg-6">
            <div className="cp-card h-100">
              <h5 className="fw-bold mb-1">Horarios de atención</h5>
              <p className="text-muted small mb-3">Horario general para las reservas</p>
              <div className="row align-items-center mb-2">
                <label className="col-sm-4 small text-muted">Hora de apertura</label>
                <div className="col-sm-8">
                  <select className="form-select form-select-sm" value={apertura} onChange={(e) => setApertura(e.target.value)}>
                    {opcionesHora.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="row align-items-center mb-2">
                <label className="col-sm-4 small text-muted">Hora de cierre</label>
                <div className="col-sm-8">
                  <select className="form-select form-select-sm" value={cierre} onChange={(e) => setCierre(e.target.value)}>
                    {opcionesHora.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="row align-items-center">
                <label className="col-sm-4 small text-muted">Duración de turno</label>
                <div className="col-sm-8">
                  <input className="form-control form-control-sm" value="60 minutos" disabled />
                </div>
              </div>
            </div>
          </div>

          {/* Tarjeta de tarifas y notificaciones */}
          <div className="col-lg-6">
            <div className="cp-card h-100">
              <h5 className="fw-bold mb-1">Tarifas y notificaciones</h5>
              <p className="text-muted small mb-3">Valores de referencia y avisos</p>
              <div className="row align-items-center mb-2">
                <label className="col-sm-4 small text-muted">Tarifa por hora</label>
                <div className="col-sm-8">
                  <input
                    type="number"
                    step="0.01"
                    className="form-control form-control-sm"
                    value={tarifaHora}
                    onChange={(e) => setTarifaHora(e.target.value)}
                  />
                </div>
              </div>
              <div className="row align-items-center mb-2">
                <label className="col-sm-4 small text-muted">Anticipo sugerido</label>
                <div className="col-sm-8">
                  <input
                    type="number"
                    step="0.01"
                    className="form-control form-control-sm"
                    value={anticipoMinimo}
                    onChange={(e) => setAnticipoMinimo(e.target.value)}
                  />
                </div>
              </div>
              <div className="row align-items-center">
                <label className="col-sm-4 small text-muted">Avisos de reservas</label>
                <div className="col-sm-8">
                  <select
                    className="form-select form-select-sm"
                    value={avisosReservas ? 'true' : 'false'}
                    onChange={(e) => setAvisosReservas(e.target.value === 'true')}
                  >
                    <option value="true">Activados</option>
                    <option value="false">Desactivados</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Sección de administración de canchas */}
        <div className="cp-card mb-4">
          <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
            <div>
              <h5 className="fw-bold mb-0">Canchas del complejo</h5>
              <small className="text-muted">Activa, desactiva o agrega nuevas canchas sintéticas</small>
            </div>
            <div className="d-flex gap-2">
              <input
                className="form-control form-control-sm"
                placeholder="Ej. Cancha 7"
                value={nuevaCancha}
                onChange={(e) => setNuevaCancha(e.target.value)}
              />
              <button type="button" className="btn cp-btn-soft btn-sm text-nowrap" onClick={agregarCancha}>
                + Agregar
              </button>
            </div>
          </div>
          <div className="d-flex flex-wrap gap-2">
            {canchas.map((c) => (
              <button
                type="button"
                key={c.id}
                onClick={() => toggleCancha(c)}
                className={`btn btn-sm ${c.activa ? 'cp-badge-pagado border-0' : 'btn-outline-secondary'}`}
              >
                {c.nombre} (${c.tarifaHora}) · {c.activa ? 'Activa' : 'Inactiva'}
              </button>
            ))}
          </div>
        </div>

        {/* Sección de respaldo manual en la nube */}
        <div className="cp-card mb-4">
          <div className="d-flex flex-wrap justify-content-between align-items-center gap-3">
            <div>
              <h5 className="fw-bold mb-1">Respaldo en la nube (Firebase)</h5>
              <p className="text-muted small mb-0">
                El sistema respalda automáticamente cada domingo a las 23:00. También puedes sincronizar ahora mismo.
              </p>
            </div>
            <button
              type="button"
              onClick={ejecutarRespaldoNube}
              disabled={respaldandoNube}
              className="btn cp-btn-primary d-flex align-items-center gap-2"
            >
              <CloudUpload size={16} />
              {respaldandoNube ? 'Subiendo respaldo...' : 'Respaldar en la nube ahora'}
            </button>
          </div>

          {msgRespaldo && <div className="alert alert-success py-2 mt-3 mb-0 small">{msgRespaldo}</div>}
          {errRespaldo && <div className="alert alert-danger py-2 mt-3 mb-0 small">{errRespaldo}</div>}
        </div>

        {/* Botones de acción del formulario */}
        <div className="d-flex justify-content-end gap-2">
          <button
            type="button"
            className="btn cp-btn-soft px-4"
            onClick={() => {
              setMsg('');
              cargar();
            }}
          >
            Restablecer
          </button>
          <button type="submit" className="btn cp-btn-primary px-4">
            Guardar cambios
          </button>
        </div>
      </form>
    </div>
  );
}