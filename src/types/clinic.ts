export type NavSection =
  | 'dashboard'
  | 'agendamentos'
  | 'pacientes'
  | 'medicos'
  | 'configuracoes';

export type ClinicUnitId = 'unidade-principal' | 'unidade-centro' | 'unidade-sul';

export type ConsultationStatus =
  | 'Agendada'
  | 'Confirmada'
  | 'Em Andamento'
  | 'Concluída'
  | 'Cancelada';

export type ConsultationType =
  | '1ª Consulta'
  | 'Retorno'
  | 'Exame ECG'
  | 'Telemedicina'
  | 'Encaixe';

export type DoctorStatus = 'Em consulta' | 'Disponível' | 'Intervalo';

export interface ClinicUnit {
  id: ClinicUnitId;
  name: string;
  address: string;
  totalRooms: number;
  activeRooms: number;
  avgWaitMinutes: number;
}

export interface Doctor {
  id: string;
  name: string;
  crm: string;
  specialty: string;
  room: string;
  shortRoom: string;
  status: DoctorStatus;
  unitId: ClinicUnitId;
  avatarUrl: string;
  phone: string;
}

export interface Consultation {
  id: string;
  userId?: string;
  patientName: string;
  phone: string;
  specialty: string;
  doctorName: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  status: ConsultationStatus;
  type: ConsultationType;
  insurance: string;
  room: string;
  unitId: ClinicUnitId;
  notes?: string;
  cancelReason?: string;
  startedAt?: string;
  completedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AuthSession {
  id: string;
  email: string;
  name: string;
  role: string;
  crm: string;
  photoUrl?: string;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant?: 'success' | 'error' | 'info';
}
