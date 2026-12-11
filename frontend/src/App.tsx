// Dependencias, enrutamiento, servicios y tipos
import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { api } from './services/api';
import type { Usuario } from './types/models';

// Componentes y vistas de la aplicación
import { Sidebar } from './components/Sidebar';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { CalendarioPage } from './pages/CalendarioPage';
import { ReservasPage } from './pages/ReservasPage';
import { ClientesPage } from './pages/ClientesPage';
import { PagosPage } from './pages/PagosPage';
import { AnaliticasPage } from './pages/AnaliticasPage';
import { ConfiguracionPage } from './pages/ConfiguracionPage';

// Componente raíz y gestión de rutas protegidas
export default function App() {
  // Estados de sesión activa y carga inicial
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [verificando, setVerificando] = useState(true);

  // Validación del token almacenado al recargar la página
  useEffect(() => {
    const token = localStorage.getItem('canchapro_token');
    if (!token) {
      setVerificando(false);
      return;
    }

    api
      .me()
      .then((user) => {
        if (user?.id) {
          setUsuario(user);
        } else {
          localStorage.removeItem('canchapro_token');
        }
      })
      .catch((err: Error) => {
        if (err.message.includes('inválida') || err.message.includes('Token') || err.message.includes('401')) {
          localStorage.removeItem('canchapro_token');
        }
      })
      .finally(() => setVerificando(false));
  }, []);

  // Cierre de sesión y respaldo local automático
  const logout = async () => {
    try {
      await api.logout();
    } catch {
      // Si falla la petición, igualmente se limpia la sesión local
    } finally {
      localStorage.removeItem('canchapro_token');
      setUsuario(null);
    }
  };

  if (verificando) return <div className="p-5 text-center text-muted">Cargando CanchaPro...</div>;
  if (!usuario) return <LoginPage onLogin={setUsuario} />;

  return (
    <BrowserRouter>
      <div className="cp-layout">
        {/* Barra lateral de navegación */}
        <Sidebar usuario={usuario} onLogout={logout} />

        {/* Área principal de vistas según rol */}
        <main className="cp-main">
          <Routes>
            {/* Rutas operativas generales */}
            <Route path="/" element={<DashboardPage />} />
            <Route path="/calendario" element={<CalendarioPage />} />
            <Route path="/reservas" element={<ReservasPage />} />
            <Route path="/clientes" element={<ClientesPage />} />
            <Route path="/pagos" element={<PagosPage />} />

            {/* Rutas exclusivas de administrador */}
            {usuario.rol === 'admin' && (
              <>
                <Route path="/analiticas" element={<AnaliticasPage />} />
                <Route path="/configuracion" element={<ConfiguracionPage usuario={usuario} />} />
              </>
            )}

            {/* Redirección por defecto para rutas no válidas */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}