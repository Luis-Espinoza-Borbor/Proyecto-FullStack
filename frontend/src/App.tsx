import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { api } from './services/api';
import type { Usuario } from './types/models';
import { Sidebar } from './components/Sidebar';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { CalendarioPage } from './pages/CalendarioPage';
import { ReservasPage } from './pages/ReservasPage';
import { ClientesPage } from './pages/ClientesPage';
import { PagosPage } from './pages/PagosPage';
import { AnaliticasPage } from './pages/AnaliticasPage';
import { ConfiguracionPage } from './pages/ConfiguracionPage';

export default function App() {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [verificando, setVerificando] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('canchapro_token');
    if (!token) {
      setVerificando(false);
      return;
    }
    api
      .me()
      .then(setUsuario)
      .catch(() => localStorage.removeItem('canchapro_token'))
      .finally(() => setVerificando(false));
  }, []);

  const logout = async () => {
    try {
      await api.logout();
    } catch {
      localStorage.removeItem('canchapro_token');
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
        <Sidebar usuario={usuario} onLogout={logout} />
        <main className="cp-main">
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/calendario" element={<CalendarioPage />} />
            <Route path="/reservas" element={<ReservasPage />} />
            <Route path="/clientes" element={<ClientesPage />} />
            <Route path="/pagos" element={<PagosPage />} />
            {usuario.rol === 'admin' && (
              <>
                <Route path="/analiticas" element={<AnaliticasPage />} />
                <Route path="/configuracion" element={<ConfiguracionPage usuario={usuario} />} />
              </>
            )}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}