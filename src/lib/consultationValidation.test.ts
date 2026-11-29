import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertConsultationActionAllowed,
  canCancelConsultation,
  canCompleteConsultation,
  canStartConsultation,
  DUPLICATE_SLOT_ERROR_MESSAGE,
  findDoctorSlotConflict,
  getAllowedNextStatuses,
  validateConsultationInput,
} from '@/lib/consultationValidation';
import { getTodayIso, getTomorrowIso } from '@/lib/dateUtils';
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
    status: 'Em Andamento',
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
    cancelReason: 'Imprevisto do paciente',
  },
];

test('validateConsultationInput valida campos obrigatórios e motivo de cancelamento', () => {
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

  assert.throws(
    () =>
      validateConsultationInput({
        patientName: 'Mariana Freitas',
        phone: '(11) 98214-4402',
        specialty: 'Cardiologia',
        doctorName: 'Dra. Carolina Castro',
        date: '2026-11-28',
        time: '09:15',
        status: 'Cancelada',
        cancelReason: '',
      }),
    /motivo do cancelamento/i
  );

  assert.doesNotThrow(() =>
    validateConsultationInput({
      patientName: 'Mariana Freitas',
      phone: '(11) 98214-4402',
      specialty: 'Cardiologia',
      doctorName: 'Dra. Carolina Castro',
      date: '2026-11-28',
      time: '11:30',
      status: 'Em Andamento',
    })
  );
});

test('findDoctorSlotConflict bloqueia horário Em Andamento, ignora Cancelada e libera edição própria', () => {
  const conflict = findDoctorSlotConflict(SAMPLE_CONSULTATIONS, {
    doctorName: 'Dra. Carolina Castro',
    date: '2026-11-28',
    time: '09:15',
    status: 'Agendada',
  });
  assert.equal(conflict?.id, 'c-1');
  assert.ok(DUPLICATE_SLOT_ERROR_MESSAGE.includes('médico'));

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
    status: 'Em Andamento',
    excludeId: 'c-1',
  });
  assert.equal(sameSlotOnEdit, null);
});

test('ciclo de status bloqueia transições incompatíveis', () => {
  assert.equal(canStartConsultation('Agendada'), true);
  assert.equal(canStartConsultation('Confirmada'), true);
  assert.equal(canStartConsultation('Em Andamento'), false);
  assert.equal(canStartConsultation('Concluída'), false);
  assert.equal(canStartConsultation('Cancelada'), false);

  assert.equal(canCompleteConsultation('Confirmada'), true);
  assert.equal(canCompleteConsultation('Em Andamento'), true);
  assert.equal(canCompleteConsultation('Cancelada'), false);
  assert.equal(canCompleteConsultation('Concluída'), false);

  assert.equal(canCancelConsultation('Agendada'), true);
  assert.equal(canCancelConsultation('Em Andamento'), true);
  assert.equal(canCancelConsultation('Concluída'), false);
  assert.equal(canCancelConsultation('Cancelada'), false);

  assert.throws(() => assertConsultationActionAllowed('Cancelada', 'complete'), /cancelada/i);
  assert.throws(() => assertConsultationActionAllowed('Concluída', 'start'), /concluída/i);
  assert.deepEqual(getAllowedNextStatuses('Concluída'), ['Concluída']);
});

test('dateUtils gera datas ISO válidas', () => {
  assert.match(getTodayIso(), /^\d{4}-\d{2}-\d{2}$/);
  assert.match(getTomorrowIso(), /^\d{4}-\d{2}-\d{2}$/);
});
