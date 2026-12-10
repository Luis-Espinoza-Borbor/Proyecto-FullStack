export type RolUsuario = 'admin' | 'recepcionista';

export interface Usuario {
  id: number;
  nombre: string;
  correo: string;
  rol: RolUsuario;
}

export interface Cancha {
  id: number;
  nombre: string;
  descripcion: string | null;
  tarifaHora: number;
  activa: boolean;
}

export interface Cliente {
  id: number;
  nombre: string;
  telefono: string;
  correo: string | null;
  cedula: string | null;
  direccion: string | null;
  observaciones: string | null;
  reservas: number;
  ultimaReserva: string | null;
  saldo: number;
}

export type EstadoReserva = 'reservado' | 'pagado' | 'cancelado' | 'no_asistio';
export type MetodoPago = 'efectivo' | 'transferencia';

export interface Reserva {
  id: number;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  cancha: { id: number; nombre: string };
  cliente: { id: number; nombre: string; telefono: string };
  valorTotal: number;
  abonado: number;
  saldo: number;
  estado: EstadoReserva;
}

export interface TurnoTablero {
  hora: string;
  estado: 'disponible' | 'reservado' | 'pagado' | 'bloqueado';
  reservaId?: number | null;
  cliente?: string | null;
  bloqueoId?: number;
  motivo?: string;
}

export interface DisponibilidadDia {
  fecha: string;
  horario: { apertura: string; cierre: string };
  canchas: Array<{
    id: number;
    nombre: string;
    turnos: TurnoTablero[];
  }>;
}

export interface MovimientoPago {
  id: number;
  reservaId: number;
  cliente: string;
  cancha: string;
  monto: number;
  tipo: 'abono' | 'saldo';
  metodo: MetodoPago;
  referencia: string | null;
  fecha: string;
}

export interface Configuracion {
  complejo: { nombre: string; ciudad: string; direccion: string };
  horario: { apertura: string; cierre: string; duracionTurnoMin: number };
  tarifas: { tarifaHora: number; anticipoMinimo: number; avisosReservas: boolean };
}