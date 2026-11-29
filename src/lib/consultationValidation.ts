import { Consultation, ConsultationStatus } from '@/types/clinic';

export const BLUEPRINT_CONSTRAINTS = {
  PATIENT_NAME_MIN: 2,
  PATIENT_NAME_MAX: 120,
  PHONE_MIN: 8,
  PHONE_MAX: 32,
  SPECIALTY_MIN: 2,
  SPECIALTY_MAX: 80,
  DOCTOR_NAME_MIN: 2,
  DOCTOR_NAME_MAX: 120,
  DATE_REGEX: /^\d{4}-\d{2}-\d{2}$/,
  TIME_REGEX: /^\d{2}:\d{2}$/,
  INSURANCE_MAX: 80,
  ROOM_MAX: 60,
  NOTES_MAX: 500,
  CANCEL_REASON_MIN: 3,
  CANCEL_REASON_MAX: 300,
} as const;

export const ALL_CONSULTATION_STATUSES: ConsultationStatus[] = [
  'Agendada',
  'Confirmada',
  'Em Andamento',
  'Concluída',
  'Cancelada',
];

export const ACTIVE_CONSULTATION_STATUSES: ConsultationStatus[] = [
  'Agendada',
  'Confirmada',
  'Em Andamento',
  'Concluída',
];

export const DUPLICATE_SLOT_ERROR_MESSAGE =
  'Este médico já possui uma consulta agendada neste dia e horário.';

export type ConsultationAction = 'confirm' | 'start' | 'complete' | 'cancel' | 'edit';

export interface ConsultationValidationInput {
  patientName: string;
  phone: string;
  specialty: string;
  doctorName: string;
  date: string;
  time: string;
  status: ConsultationStatus;
  notes?: string;
  cancelReason?: string;
}

export function isActiveConsultationStatus(status: ConsultationStatus): boolean {
  return ACTIVE_CONSULTATION_STATUSES.includes(status);
}

export function canConfirmConsultation(status: ConsultationStatus): boolean {
  return status === 'Agendada';
}

export function canStartConsultation(status: ConsultationStatus): boolean {
  return status === 'Agendada' || status === 'Confirmada';
}

export function canCompleteConsultation(status: ConsultationStatus): boolean {
  return status === 'Confirmada' || status === 'Em Andamento';
}

export function canCancelConsultation(status: ConsultationStatus): boolean {
  return status === 'Agendada' || status === 'Confirmada' || status === 'Em Andamento';
}

export function canEditConsultation(status: ConsultationStatus): boolean {
  return status === 'Agendada' || status === 'Confirmada' || status === 'Em Andamento';
}

export function getAllowedNextStatuses(currentStatus: ConsultationStatus): ConsultationStatus[] {
  switch (currentStatus) {
    case 'Agendada':
      return ['Agendada', 'Confirmada', 'Em Andamento', 'Cancelada'];
    case 'Confirmada':
      return ['Confirmada', 'Em Andamento', 'Concluída', 'Cancelada'];
    case 'Em Andamento':
      return ['Em Andamento', 'Concluída', 'Cancelada'];
    case 'Concluída':
      return ['Concluída'];
    case 'Cancelada':
      return ['Cancelada'];
  }
}

export function assertConsultationActionAllowed(
  currentStatus: ConsultationStatus,
  action: ConsultationAction
): void {
  if (action === 'confirm' && !canConfirmConsultation(currentStatus)) {
    throw new Error(
      `Não é possível confirmar uma consulta com status "${currentStatus}".`
    );
  }
  if (action === 'start' && !canStartConsultation(currentStatus)) {
    if (currentStatus === 'Em Andamento') {
      throw new Error('Este atendimento já está em andamento.');
    }
    if (currentStatus === 'Concluída') {
      throw new Error('Não é possível iniciar atendimento de uma consulta já concluída.');
    }
    throw new Error('Não é possível iniciar atendimento de uma consulta cancelada.');
  }
  if (action === 'complete' && !canCompleteConsultation(currentStatus)) {
    if (currentStatus === 'Cancelada') {
      throw new Error('Não é possível concluir uma consulta que foi cancelada.');
    }
    if (currentStatus === 'Concluída') {
      throw new Error('Esta consulta já foi concluída anteriormente.');
    }
    throw new Error('Confirme ou inicie o atendimento antes de concluir a consulta.');
  }
  if (action === 'cancel' && !canCancelConsultation(currentStatus)) {
    if (currentStatus === 'Concluída') {
      throw new Error('Não é possível cancelar uma consulta já concluída.');
    }
    throw new Error('Esta consulta já está cancelada.');
  }
  if (action === 'edit' && !canEditConsultation(currentStatus)) {
    throw new Error(
      `Consultas com status "${currentStatus}" não podem mais ser alteradas.`
    );
  }
}

export function validateConsultationInput(input: ConsultationValidationInput): void {
  const trimmedName = (input.patientName || '').trim();
  if (
    trimmedName.length < BLUEPRINT_CONSTRAINTS.PATIENT_NAME_MIN ||
    trimmedName.length > BLUEPRINT_CONSTRAINTS.PATIENT_NAME_MAX
  ) {
    throw new Error(
      `Informe o nome completo do paciente (entre ${BLUEPRINT_CONSTRAINTS.PATIENT_NAME_MIN} e ${BLUEPRINT_CONSTRAINTS.PATIENT_NAME_MAX} caracteres).`
    );
  }

  const trimmedPhone = (input.phone || '').trim();
  const phoneDigits = trimmedPhone.replace(/\D/g, '');
  if (
    phoneDigits.length < 10 ||
    trimmedPhone.length < BLUEPRINT_CONSTRAINTS.PHONE_MIN ||
    trimmedPhone.length > BLUEPRINT_CONSTRAINTS.PHONE_MAX
  ) {
    throw new Error('Informe um telefone válido com DDD (mínimo 10 dígitos).');
  }

  const trimmedSpecialty = (input.specialty || '').trim();
  if (
    trimmedSpecialty.length < BLUEPRINT_CONSTRAINTS.SPECIALTY_MIN ||
    trimmedSpecialty.length > BLUEPRINT_CONSTRAINTS.SPECIALTY_MAX
  ) {
    throw new Error('Selecione a especialidade médica.');
  }

  const trimmedDoctor = (input.doctorName || '').trim();
  if (
    trimmedDoctor.length < BLUEPRINT_CONSTRAINTS.DOCTOR_NAME_MIN ||
    trimmedDoctor.length > BLUEPRINT_CONSTRAINTS.DOCTOR_NAME_MAX
  ) {
    throw new Error('Selecione o médico responsável.');
  }

  if (!BLUEPRINT_CONSTRAINTS.DATE_REGEX.test(input.date || '')) {
    throw new Error('Informe uma data válida para a consulta.');
  }

  if (!BLUEPRINT_CONSTRAINTS.TIME_REGEX.test(input.time || '')) {
    throw new Error('Informe um horário válido no formato HH:MM.');
  }

  if (!ALL_CONSULTATION_STATUSES.includes(input.status)) {
    throw new Error('Selecione um status válido.');
  }

  if (input.notes && input.notes.trim().length > BLUEPRINT_CONSTRAINTS.NOTES_MAX) {
    throw new Error(
      `As observações devem ter no máximo ${BLUEPRINT_CONSTRAINTS.NOTES_MAX} caracteres.`
    );
  }

  if (input.status === 'Cancelada') {
    const trimmedReason = (input.cancelReason || '').trim();
    if (
      trimmedReason.length < BLUEPRINT_CONSTRAINTS.CANCEL_REASON_MIN ||
      trimmedReason.length > BLUEPRINT_CONSTRAINTS.CANCEL_REASON_MAX
    ) {
      throw new Error(
        `Informe o motivo do cancelamento (entre ${BLUEPRINT_CONSTRAINTS.CANCEL_REASON_MIN} e ${BLUEPRINT_CONSTRAINTS.CANCEL_REASON_MAX} caracteres).`
      );
    }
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
