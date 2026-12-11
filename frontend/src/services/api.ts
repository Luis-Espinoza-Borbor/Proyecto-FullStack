// Importación de tipos del modelo
import type { Cancha, Cliente, Configuracion, DisponibilidadDia, Reserva, Usuario } from '../types/models';

// URL base del servidor backend
const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

// Obtención del token de sesión almacenado
function getToken(): string | null {
  return localStorage.getItem('canchapro_token');
}

// Cliente HTTP genérico con inyección automática de autenticación y manejo de errores
async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${BASE_URL}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Error HTTP ${res.status}`);
  }
  return data as T;
}

// Fecha actual en formato AAAA-MM-DD según zona horaria de Guayaquil
export function hoyGuayaquil(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' }).format(new Date());
}

// Métodos de consumo de la API REST de CanchaPro
export const api = {
  // Autenticación y gestión de sesión
  login: (correo: string, password: string) =>
    request<{ token: string; usuario: Usuario }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ correo, password }),
    }),
  logout: () =>
    request<{ mensaje: string; respaldo: { archivoSqlite: string; archivoJson: string } }>('/api/auth/logout', {
      method: 'POST',
    }),
  me: () => request<Usuario>('/api/auth/me'),

  // Respaldos en la nube
  respaldoFirebaseAhora: () =>
    request<{
      documentoId: string;
      semana: { inicio: string; fin: string };
      resumen: { totalReservas: number; totalPagos: number; ingresosRecaudados: number };
    }>('/api/backups/firebase-semanal', { method: 'POST' }),

  // Panel operativo y analíticas del complejo
  resumenDashboard: (fecha: string) => request<any>(`/api/dashboard/resumen?fecha=${fecha}`),
  analiticasDetalladas: (desde: string, hasta: string) =>
    request<any>(`/api/dashboard/analiticas?desde=${desde}&hasta=${hasta}`),

  // Reservas, disponibilidad y notificaciones WhatsApp
  disponibilidad: (fecha: string, canchaId?: number) => {
    const q = new URLSearchParams({ fecha });
    if (canchaId) q.set('canchaId', String(canchaId));
    return request<DisponibilidadDia>(`/api/reservas/disponibilidad?${q}`);
  },
  listarReservas: (filtros: Record<string, string> = {}) => {
    const q = new URLSearchParams(filtros).toString();
    return request<Reserva[]>(`/api/reservas${q ? `?${q}` : ''}`);
  },
  obtenerReserva: (id: number) => request<Reserva>(`/api/reservas/${id}`),
  crearReserva: (body: any) =>
    request<Reserva>('/api/reservas', { method: 'POST', body: JSON.stringify(body) }),
  actualizarReserva: (id: number, body: any) =>
    request<Reserva>(`/api/reservas/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  reprogramarReservas: (body: any) =>
    request('/api/reservas/reprogramar', { method: 'POST', body: JSON.stringify(body) }),
  cancelarReserva: (id: number) =>
    request<Reserva>(`/api/reservas/${id}/cancelar`, { method: 'PATCH' }),
  marcarNoAsistio: (id: number) =>
    request<Reserva>(`/api/reservas/${id}/no-asistio`, { method: 'PATCH' }),
  enviarRecordatorioWhatsApp: (id: number) =>
    request<{ enviado: boolean; modo: string; urlWeb: string; numero: string; detalleMeta?: string }>(
      `/api/reservas/${id}/recordatorio-whatsapp`,
      { method: 'POST' }
    ),

  // Administración de canchas y bloqueos horarios
  listarCanchas: (soloActivas = false) =>
    request<Cancha[]>(`/api/canchas${soloActivas ? '?activa=true' : ''}`),
  crearCancha: (body: { nombre: string; tarifaHora: number; descripcion?: string }) =>
    request<Cancha>('/api/canchas', { method: 'POST', body: JSON.stringify(body) }),
  actualizarCancha: (id: number, body: Partial<Cancha>) =>
    request<Cancha>(`/api/canchas/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  desactivarCancha: (id: number) =>
    request<Cancha>(`/api/canchas/${id}`, { method: 'DELETE' }),

  crearBloqueo: (canchaId: number, body: { fecha: string; horaInicio: string; horaFin: string; motivo: string }) =>
    request(`/api/canchas/${canchaId}/bloqueos`, { method: 'POST', body: JSON.stringify(body) }),
  eliminarBloqueo: (id: number) => request(`/api/bloqueos/${id}`, { method: 'DELETE' }),

  // Directorio e historial de clientes
  listarClientes: (q = '') =>
    request<Cliente[]>(`/api/clientes${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  historialCliente: (id: number) =>
    request<{ cliente: Cliente; reservas: Reserva[] }>(`/api/clientes/${id}/reservas`),
  crearCliente: (body: Partial<Cliente>) =>
    request<Cliente>('/api/clientes', { method: 'POST', body: JSON.stringify(body) }),
  actualizarCliente: (id: number, body: Partial<Cliente>) =>
    request<Cliente>(`/api/clientes/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  // Control de pagos, abonos y saldos
  listarPagos: (mes?: string) =>
    request<{ resumen: any; movimientos: any[] }>(`/api/pagos${mes ? `?mes=${mes}` : ''}`),
  pagosPendientes: () =>
    request<{ cantidad: number; montoPorCobrar: number; reservas: Reserva[] }>('/api/pagos/pendientes'),
  registrarPago: (body: { reservaId: number; monto: number; metodo: 'efectivo' | 'transferencia'; referencia?: string }) =>
    request('/api/pagos', { method: 'POST', body: JSON.stringify(body) }),

  // Parámetros de configuración general
  obtenerConfiguracion: () => request<Configuracion>('/api/configuracion'),
  actualizarConfiguracion: (body: Partial<Configuracion>) =>
    request<Configuracion>('/api/configuracion', { method: 'PUT', body: JSON.stringify(body) }),
};