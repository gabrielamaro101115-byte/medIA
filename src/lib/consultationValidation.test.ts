import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DUPLICATE_SLOT_ERROR_MESSAGE,
  findDoctorSlotConflict,
  validateConsultationInput,
} from '@/lib/consultationValidation';
import { getTodayIso, getTomorrowIso } from '@/lib/dateUtils';
import { isSupabaseConfigured } from '@/lib/supabaseClient';
import { formatSupabaseError } from '@/services/consultationsService';
import { Consultation } from '@/types/clinic';

const SAMPLE_CONSULTATIONS: Consultation[] = [
  {
    id: 'c-1',
    patientName: 'Roberto Silveira',
    phone: '(11) 98214-4402',
    specialty: 'Cardiologia',
    doctorName: 'Dra. Carolina Castro',
    date: '2026-11-28',
    time: '09:15',
    status: 'Confirmada',
    type: '1ª Consulta',
    insurance: 'Unimed Premium',
    room: 'Consultório 01',
    unitId: 'unidade-principal',
  },
  {
    id: 'c-2',
    patientName: 'Gabriel Lima',
    phone: '(11) 97740-1923',
    specialty: 'Cardiologia',
    doctorName: 'Dra. Carolina Castro',
    date: '2026-11-28',
    time: '10:00',
    status: 'Cancelada',
    type: 'Retorno',
    insurance: 'Porto Seguro',
    room: 'Consultório 01',
    unitId: 'unidade-principal',
  },
];

test('validateConsultationInput rejeita campos obrigatórios inválidos', () => {
  assert.throws(
    () =>
      validateConsultationInput({
        patientName: 'A',
        phone: '(11) 98214-4402',
        specialty: 'Cardiologia',
        doctorName: 'Dra. Carolina Castro',
        date: '2026-11-28',
        time: '09:15',
        status: 'Agendada',
      }),
    /nome completo/i
  );

  assert.throws(
    () =>
      validateConsultationInput({
        patientName: 'Mariana Freitas',
        phone: '12345',
        specialty: 'Cardiologia',
        doctorName: 'Dra. Carolina Castro',
        date: '2026-11-28',
        time: '09:15',
        status: 'Agendada',
      }),
    /telefone válido/i
  );

  assert.doesNotThrow(() =>
    validateConsultationInput({
      patientName: 'Mariana Freitas',
      phone: '(11) 98214-4402',
      specialty: 'Cardiologia',
      doctorName: 'Dra. Carolina Castro',
      date: '2026-11-28',
      time: '11:30',
      status: 'Agendada',
    })
  );
});

test('findDoctorSlotConflict bloqueia horário ocupado para o mesmo médico e data', () => {
  const conflict = findDoctorSlotConflict(SAMPLE_CONSULTATIONS, {
    doctorName: 'Dra. Carolina Castro',
    date: '2026-11-28',
    time: '09:15',
    status: 'Agendada',
  });
  assert.equal(conflict?.id, 'c-1');
});

test('findDoctorSlotConflict ignora consultas Canceladas e permite o próprio horário na edição', () => {
  const cancelledSlot = findDoctorSlotConflict(SAMPLE_CONSULTATIONS, {
    doctorName: 'Dra. Carolina Castro',
    date: '2026-11-28',
    time: '10:00',
    status: 'Agendada',
  });
  assert.equal(cancelledSlot, null);

  const sameSlotOnEdit = findDoctorSlotConflict(SAMPLE_CONSULTATIONS, {
    doctorName: 'Dra. Carolina Castro',
    date: '2026-11-28',
    time: '09:15',
    status: 'Confirmada',
    excludeId: 'c-1',
  });
  assert.equal(sameSlotOnEdit, null);
});

test('formatSupabaseError traduz código 23505 e 42P01 corretamente', () => {
  assert.equal(formatSupabaseError({ code: '23505' }), DUPLICATE_SLOT_ERROR_MESSAGE);
  assert.match(formatSupabaseError({ code: '42P01' }), /001_create_consultations\.sql/);
});

test('dateUtils e isSupabaseConfigured funcionam sem erros', () => {
  assert.match(getTodayIso(), /^\d{4}-\d{2}-\d{2}$/);
  assert.match(getTomorrowIso(), /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(typeof isSupabaseConfigured(), 'boolean');
});
