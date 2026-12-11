// Dependencias e iconos
import { NavLink } from 'react-router-dom';
import { LayoutGrid, Calendar, Plus, Users, DollarSign, BarChart3, Settings, LogOut } from 'lucide-react';
import type { Usuario } from '../types/models';

// Propiedades del componente
interface Props {
  usuario: Usuario;
  onLogout: () => void;
}

// Barra lateral de navegación principal
export function Sidebar({ usuario, onLogout }: Props) {
  return (
    <aside className="cp-sidebar">
      {/* Encabezado y enlaces de navegación */}
      <div className="p-4">
        <div className="d-flex align-items-center gap-2 fw-bold fs-5 text-white">
          <span
            className="rounded-circle d-inline-block"
            style={{ width: 10, height: 10, backgroundColor: '#76e05b' }}
          />
          <span>CANCHAPRO</span>
        </div>
        <div className="text-white-50" style={{ fontSize: '0.72rem', letterSpacing: '0.06em' }}>
          GESTIÓN DE CANCHAS
        </div>

        {/* Rutas operativas y exclusivas de administrador */}
        <nav className="mt-4 d-flex flex-column gap-1">
          <NavLink to="/" end className={({ isActive }) => `cp-nav-link ${isActive ? 'active' : ''}`}>
            <LayoutGrid size={17} /> Panel principal
          </NavLink>
          <NavLink to="/calendario" className={({ isActive }) => `cp-nav-link ${isActive ? 'active' : ''}`}>
            <Calendar size={17} /> Calendario
          </NavLink>
          <NavLink to="/reservas" className={({ isActive }) => `cp-nav-link ${isActive ? 'active' : ''}`}>
            <Plus size={17} /> Reservas
          </NavLink>
          <NavLink to="/clientes" className={({ isActive }) => `cp-nav-link ${isActive ? 'active' : ''}`}>
            <Users size={17} /> Clientes
          </NavLink>
          <NavLink to="/pagos" className={({ isActive }) => `cp-nav-link ${isActive ? 'active' : ''}`}>
            <DollarSign size={17} /> Pagos
          </NavLink>
          {usuario.rol === 'admin' && (
            <>
              <NavLink to="/analiticas" className={({ isActive }) => `cp-nav-link ${isActive ? 'active' : ''}`}>
                <BarChart3 size={17} /> Analíticas
              </NavLink>
              <NavLink to="/configuracion" className={({ isActive }) => `cp-nav-link ${isActive ? 'active' : ''}`}>
                <Settings size={17} /> Configuración
              </NavLink>
            </>
          )}
        </nav>
      </div>

      {/* Información de sesión activa y cierre de sesión */}
      <div className="mt-auto p-4 border-top border-white border-opacity-10">
        <div className="fw-semibold small text-white">{usuario.rol === 'admin' ? 'Administrador' : usuario.nombre}</div>
        <div className="text-white-50 mb-3" style={{ fontSize: '0.75rem' }}>
          Complejo deportivo · Guayaquil
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="btn btn-outline-light btn-sm w-100 d-flex align-items-center justify-content-center gap-2 border-opacity-25"
        >
          <LogOut size={14} /> Cerrar sesión
        </button>
      </div>
    </aside>
  );
}