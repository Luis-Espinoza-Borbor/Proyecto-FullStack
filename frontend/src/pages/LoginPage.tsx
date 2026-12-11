// Dependencias, servicios y tipos
import { useState, type FormEvent } from 'react';
import { api } from '../services/api';
import type { Usuario } from '../types/models';

// Propiedades del componente
interface Props {
  onLogin: (usuario: Usuario) => void;
}

// Vista de inicio de sesión al sistema
export function LoginPage({ onLogin }: Props) {
  // Estados de credenciales, carga y mensajes de error
  const [correo, setCorreo] = useState('admin@canchapro.ec');
  const [password, setPassword] = useState('admin123');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  // Envío de credenciales y almacenamiento de token de sesión
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setCargando(true);
    try {
      const res = await api.login(correo, password);
      localStorage.setItem('canchapro_token', res.token);
      onLogin(res.usuario);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="min-vh-100 d-flex align-items-center justify-content-center bg-light p-3">
      {/* Tarjeta principal de acceso */}
      <div className="card shadow-sm border-0 rounded-4" style={{ maxWidth: 420, width: '100%' }}>
        <div className="card-body p-4">
          {/* Encabezado e identidad del sistema */}
          <div className="text-center mb-4">
            <h3 className="fw-bold mb-1" style={{ color: '#1b653d' }}>⚽ CanchaPro</h3>
            <p className="text-muted small mb-0">Gestión de Canchas Sintéticas — Guayaquil</p>
          </div>

          {error && <div className="alert alert-danger py-2 small">{error}</div>}

          {/* Formulario de autenticación */}
          <form onSubmit={handleSubmit}>
            <div className="mb-3">
              <label className="form-label small fw-semibold">Correo institucional</label>
              <input
                type="email"
                className="form-control"
                placeholder="usuario@canchapro.ec"
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                required
              />
            </div>
            <div className="mb-3">
              <label className="form-label small fw-semibold">Contraseña</label>
              <input
                type="password"
                className="form-control"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn cp-btn-primary w-100 fw-semibold" disabled={cargando}>
              {cargando ? 'Ingresando...' : 'Iniciar sesión'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}