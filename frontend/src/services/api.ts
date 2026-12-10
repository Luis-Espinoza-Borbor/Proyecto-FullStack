import type {
  Cancha,
  Cliente,
  Configuracion,
  DisponibilidadDia,
  MetodoPago,
  MovimientoPago,
  Reserva,
  Usuario,
} from '../types/models';

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('canchapro_token');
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

export const hoyGuayaquil = () =>
  new Date().toLocaleDateString('en-CA', { timeZone: 'America/Guayaquil' });

export const api = {
  // Auth
  login: (correo: string, password: string) =>
    request<{ token: string; usuario: Usuario }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ correo, password }),
    }),
  me: () => request<Usuario>('/auth/me'),

  // Dashboard
  resumenDashboard: (fecha?: string) =>
    request<any>(`/dashboard/resumen${fecha ? `?fecha=${fecha}` : ''}`),

  // Canchas y bloqueos
  listarCanchas: (activa?: boolean) =>
    request<Cancha[]>(`/canchas${activa !== undefined ? `?activa=${activa}` : ''}`),
  crearCancha: (body: { nombre: string; descripcion?: string; tarifaHora?: number; activa?: boolean }) =>
    request<Cancha>('/canchas', { method: 'POST', body: JSON.stringify(body) }),
  actualizarCancha: (id: number, body: Partial<Cancha>) =>
    request<Cancha>(`/canchas/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  eliminarCancha: (id: number) =>
    request<{ eliminada: boolean; id: number }>(`/canchas/${id}`, { method: 'DELETE' }),
  crearBloqueo: (canchaId: number, body: { fecha: string; horaInicio: string; horaFin: string; motivo: string }) =>
    request<any>(`/canchas/${canchaId}/bloqueos`, { method: 'POST', body: JSON.stringify(body) }),
  eliminarBloqueo: (id: number) =>
    request<any>(`/bloqueos/${id}`, { method: 'DELETE' }),

  // Clientes
  listarClientes: (q?: string) =>
    request<Cliente[]>(`/clientes${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  crearCliente: (body: Partial<Cliente>) =>
    request<Cliente>('/clientes', { method: 'POST', body: JSON.stringify(body) }),
  actualizarCliente: (id: number, body: Partial<Cliente>) =>
    request<Cliente>(`/clientes/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  eliminarCliente: (id: number) =>
    request<any>(`/clientes/${id}`, { method: 'DELETE' }),
  historialCliente: (id: number) =>
    request<{ cliente: Cliente; reservas: Reserva[] }>(`/clientes/${id}/reservas`),

  // Reservas
  disponibilidad: (fecha: string, canchaId?: number) =>
    request<DisponibilidadDia>(`/reservas/disponibilidad?fecha=${fecha}${canchaId ? `&canchaId=${canchaId}` : ''}`),
  listarReservas: (params: Record<string, string | number> = {}) => {
    const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();
    return request<Reserva[]>(`/reservas${qs ? `?${qs}` : ''}`);
  },
  obtenerReserva: (id: number) => request<Reserva>(`/reservas/${id}`),
  crearReserva: (body: any) =>
    request<Reserva>('/reservas', { method: 'POST', body: JSON.stringify(body) }),
  cancelarReserva: (id: number) =>
    request<Reserva>(`/reservas/${id}/cancelar`, { method: 'PATCH' }),
  noAsistioReserva: (id: number) =>
    request<Reserva>(`/reservas/${id}/no-asistio`, { method: 'PATCH' }),
  reprogramarReservas: (body: any) =>
    request<any>('/reservas/reprogramar', { method: 'POST', body: JSON.stringify(body) }),

  // Pagos
  listarPagos: (mes?: string) =>
    request<{ mes: string; resumen: any; movimientos: MovimientoPago[] }>(`/pagos${mes ? `?mes=${mes}` : ''}`),
  pagosPendientes: () =>
    request<{ cantidad: number; montoPorCobrar: number; reservas: Reserva[] }>('/pagos/pendientes'),
  registrarPago: (body: { reservaId: number; monto: number; metodo: MetodoPago; referencia?: string }) =>
    request<{ pago: MovimientoPago; reserva: Reserva }>('/pagos', { method: 'POST', body: JSON.stringify(body) }),

  // Configuración
  obtenerConfiguracion: () => request<Configuracion>('/configuracion'),
  actualizarConfiguracion: (body: any) =>
    request<Configuracion>('/configuracion', { method: 'PUT', body: JSON.stringify(body) }),
};