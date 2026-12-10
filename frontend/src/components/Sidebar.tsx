import { NavLink } from 'react-router-dom';
import { LayoutGrid, Calendar, Plus, Users, DollarSign, Settings, LogOut } from 'lucide-react';
import type { Usuario } from '../types/models';

interface Props {
  usuario: Usuario;
  onLogout: () => void;
}

export function Sidebar({ usuario, onLogout }: Props) {
  return (
    <aside className="cp-sidebar">
      <div>
        <div className="px-2 mb-4">
          <div className="d-flex align-items-center gap-2">
            <span className="cp-brand-dot" />
            <span className="cp-brand-title">CANCHAPRO</span>
          </div>
          <div className="cp-brand-sub mt-1">Gestión de canchas</div>
        </div>

        <nav>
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
            <NavLink to="/configuracion" className={({ isActive }) => `cp-nav-link ${isActive ? 'active' : ''}`}>
              <Settings size={17} /> Configuración
            </NavLink>
          )}
        </nav>
      </div>

      <div className="px-2 pt-3 border-top border-secondary border-opacity-25">
        <div className="fw-semibold small text-white text-capitalize">
          {usuario.rol === 'admin' ? 'Administrador' : usuario.nombre}
        </div>
        <div className="text-secondary" style={{ fontSize: '0.73rem' }}>
          Complejo deportivo · Guayaquil
        </div>
        <button
          onClick={onLogout}
          className="btn btn-sm btn-outline-light w-100 mt-3 d-flex align-items-center justify-content-center gap-1 opacity-75"
        >
          <LogOut size={14} /> Cerrar sesión
        </button>
      </div>
    </aside>
  );
}