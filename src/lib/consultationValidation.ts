import { Consultation, ConsultationStatus } from '@/types/clinic';

export const ACTIVE_CONSULTATION_STATUSES: ConsultationStatus[] = [
  'Agendada',
  'Confirmada',
  'Concluída',
];

export const DUPLICATE_SLOT_ERROR_MESSAGE =
  'Este médico já possui uma consulta agendada neste dia e horário.';

export interface ConsultationValidationInput {
  patientName: string;
  phone: string;
  specialty: string;
  doctorName: string;
  date: string;
  time: string;
  status: ConsultationStatus;
}

export function isActiveConsultationStatus(status: ConsultationStatus): boolean {
  return ACTIVE_CONSULTATION_STATUSES.includes(status);
}

export function validateConsultationInput(input: ConsultationValidationInput): void {
  if (!input.patientName || input.patientName.trim().length < 2) {
    throw new Error('Informe o nome completo do paciente (mínimo 2 caracteres).');
  }
  const phoneDigits = (input.phone || '').replace(/\D/g, '');
  if (phoneDigits.length < 10) {
    throw new Error('Informe um telefone válido com DDD (mínimo 10 dígitos).');
  }
  if (!input.specialty || !input.specialty.trim()) {
    throw new Error('Selecione a especialidade médica.');
  }
  if (!input.doctorName || !input.doctorName.trim()) {
    throw new Error('Selecione o médico responsável.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date || '')) {
    throw new Error('Informe uma data válida para a consulta.');
  }
  if (!/^\d{2}:\d{2}$/.test(input.time || '')) {
    throw new Error('Informe um horário válido no formato HH:MM.');
  }
  if (
    input.status !== 'Agendada' &&
    input.status !== 'Confirmada' &&
    input.status !== 'Concluída' &&
    input.status !== 'Cancelada'
  ) {
    throw new Error('Selecione um status válido.');
  }
}

export function findDoctorSlotConflict(
  consultations: Consultation[],
  candidate: {
    doctorName: string;
    date: string;
    time: string;
    status: ConsultationStatus;
    excludeId?: string;
  }
): Consultation | null {
  if (!isActiveConsultationStatus(candidate.status)) {
    return null;
  }

  const normalizedDoctor = candidate.doctorName.trim();
  const normalizedTime = candidate.time.slice(0, 5);

  return (
    consultations.find(
      (c) =>
        (!candidate.excludeId || c.id !== candidate.excludeId) &&
        isActiveConsultationStatus(c.status) &&
        c.doctorName.trim() === normalizedDoctor &&
        c.date === candidate.date &&
        c.time.slice(0, 5) === normalizedTime
    ) || null
  );
}
