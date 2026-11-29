import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { INITIAL_CONSULTATIONS } from '@/data/mockClinicData';
import {
  assertConsultationActionAllowed,
  BLUEPRINT_CONSTRAINTS,
  DUPLICATE_SLOT_ERROR_MESSAGE,
  findDoctorSlotConflict,
  getAllowedNextStatuses,
  isActiveConsultationStatus,
  validateConsultationInput,
} from '@/lib/consultationValidation';
import { getTodayIso, getTomorrowIso } from '@/lib/dateUtils';
import { db, handleFirestoreError, OperationType } from '@/lib/firebase';
import { ClinicUnitId, Consultation, ConsultationStatus, ConsultationType } from '@/types/clinic';

const CONSULTATIONS_COLLECTION = 'consultations';

export interface OccupiedSlotInfo {
  id: string;
  time: string;
  patientName: string;
  status: ConsultationStatus;
}

function toIsoString(val: unknown): string | undefined {
  if (!val) return undefined;
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'object' && val !== null && 'toDate' in val) {
    const fn = (val as { toDate?: () => Date }).toDate;
    if (typeof fn === 'function') {
      return fn().toISOString();
    }
  }
  if (typeof val === 'string') {
    return val;
  }
  return undefined;
}

function mapDocToConsultation(id: string, data: Record<string, unknown>): Consultation {
  return {
    id,
    userId: typeof data.userId === 'string' ? data.userId : undefined,
    patientName: String(data.patientName || ''),
    phone: String(data.phone || ''),
    specialty: String(data.specialty || ''),
    doctorName: String(data.doctorName || ''),
    date: String(data.date || ''),
    time: String(data.time || '').slice(0, 5),
    status: (data.status as ConsultationStatus) || 'Agendada',
    type: (data.type as ConsultationType) || '1ª Consulta',
    insurance: String(data.insurance || ''),
    room: String(data.room || ''),
    unitId: (data.unitId as ClinicUnitId) || 'unidade-principal',
    notes: typeof data.notes === 'string' ? data.notes : '',
    cancelReason: typeof data.cancelReason === 'string' ? data.cancelReason : '',
    startedAt: toIsoString(data.startedAt),
    completedAt: toIsoString(data.completedAt),
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

function sortConsultations(list: Consultation[]): Consultation[] {
  return [...list].sort((a, b) => {
    const dateCmp = a.date.localeCompare(b.date);
    return dateCmp !== 0 ? dateCmp : a.time.localeCompare(b.time);
  });
}

function clampString(value: string | undefined, max: number): string {
  return (value || '').trim().slice(0, max);
}

export function subscribeConsultations(
  userId: string,
  onData: (consultations: Consultation[]) => void,
  onError: (error: unknown) => void
): Unsubscribe {
  const q = query(collection(db, CONSULTATIONS_COLLECTION), where('userId', '==', userId));

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) =>
        mapDocToConsultation(docSnap.id, docSnap.data() as Record<string, unknown>)
      );
      onData(sortConsultations(items));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, CONSULTATIONS_COLLECTION);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

async function listUserConsultations(userId: string): Promise<Consultation[]> {
  try {
    const q = query(collection(db, CONSULTATIONS_COLLECTION), where('userId', '==', userId));
    const snapshot = await getDocs(q);
    return sortConsultations(
      snapshot.docs.map((docSnap) =>
        mapDocToConsultation(docSnap.id, docSnap.data() as Record<string, unknown>)
      )
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, CONSULTATIONS_COLLECTION);
  }
}

export async function fetchDoctorOccupiedSlots(
  userId: string,
  doctorName: string,
  date: string,
  excludeId?: string
): Promise<OccupiedSlotInfo[]> {
  if (!userId || !doctorName.trim() || !BLUEPRINT_CONSTRAINTS.DATE_REGEX.test(date)) {
    return [];
  }

  const all = await listUserConsultations(userId);
  return all
    .filter(
      (c) =>
        (!excludeId || c.id !== excludeId) &&
        c.doctorName.trim() === doctorName.trim() &&
        c.date === date &&
        isActiveConsultationStatus(c.status)
    )
    .map((c) => ({
      id: c.id,
      time: c.time.slice(0, 5),
      patientName: c.patientName,
      status: c.status,
    }));
}

async function assertNoDoctorSlotConflictInFirestore(
  userId: string,
  candidate: {
    doctorName: string;
    date: string;
    time: string;
    status: ConsultationStatus;
    excludeId?: string;
  }
): Promise<void> {
  if (!isActiveConsultationStatus(candidate.status)) {
    return;
  }

  const existing = await listUserConsultations(userId);
  const conflict = findDoctorSlotConflict(existing, candidate);
  if (conflict) {
    throw new Error(DUPLICATE_SLOT_ERROR_MESSAGE);
  }
}

export async function createConsultation(
  userId: string,
  payload: Omit<Consultation, 'id'>
): Promise<string> {
  validateConsultationInput(payload);

  await assertNoDoctorSlotConflictInFirestore(userId, {
    doctorName: payload.doctorName,
    date: payload.date,
    time: payload.time,
    status: payload.status,
  });

  const docPayload: Record<string, unknown> = {
    userId,
    patientName: clampString(payload.patientName, BLUEPRINT_CONSTRAINTS.PATIENT_NAME_MAX),
    phone: clampString(payload.phone, BLUEPRINT_CONSTRAINTS.PHONE_MAX),
    specialty: clampString(payload.specialty, BLUEPRINT_CONSTRAINTS.SPECIALTY_MAX),
    doctorName: clampString(payload.doctorName, BLUEPRINT_CONSTRAINTS.DOCTOR_NAME_MAX),
    date: payload.date,
    time: payload.time.slice(0, 5),
    status: payload.status,
    type: payload.type,
    insurance: clampString(payload.insurance, BLUEPRINT_CONSTRAINTS.INSURANCE_MAX),
    room: clampString(payload.room, BLUEPRINT_CONSTRAINTS.ROOM_MAX),
    unitId: payload.unitId,
    notes: clampString(payload.notes, BLUEPRINT_CONSTRAINTS.NOTES_MAX),
    cancelReason:
      payload.status === 'Cancelada'
        ? clampString(
            payload.cancelReason || 'Cancelada no agendamento',
            BLUEPRINT_CONSTRAINTS.CANCEL_REASON_MAX
          )
        : clampString(payload.cancelReason, BLUEPRINT_CONSTRAINTS.CANCEL_REASON_MAX),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (payload.status === 'Em Andamento') {
    docPayload.startedAt = serverTimestamp();
  }
  if (payload.status === 'Concluída') {
    docPayload.startedAt = serverTimestamp();
    docPayload.completedAt = serverTimestamp();
  }

  try {
    const docRef = await addDoc(collection(db, CONSULTATIONS_COLLECTION), docPayload);
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, CONSULTATIONS_COLLECTION);
  }
}

export async function updateConsultation(
  userId: string,
  existingConsultation: Consultation,
  payload: Omit<Consultation, 'id'>
): Promise<void> {
  assertConsultationActionAllowed(existingConsultation.status, 'edit');
  validateConsultationInput(payload);

  const allowedNext = getAllowedNextStatuses(existingConsultation.status);
  if (!allowedNext.includes(payload.status)) {
    throw new Error(
      `Transição de status inválida de "${existingConsultation.status}" para "${payload.status}".`
    );
  }

  await assertNoDoctorSlotConflictInFirestore(userId, {
    doctorName: payload.doctorName,
    date: payload.date,
    time: payload.time,
    status: payload.status,
    excludeId: existingConsultation.id,
  });

  const updatePayload: Record<string, unknown> = {
    patientName: clampString(payload.patientName, BLUEPRINT_CONSTRAINTS.PATIENT_NAME_MAX),
    phone: clampString(payload.phone, BLUEPRINT_CONSTRAINTS.PHONE_MAX),
    specialty: clampString(payload.specialty, BLUEPRINT_CONSTRAINTS.SPECIALTY_MAX),
    doctorName: clampString(payload.doctorName, BLUEPRINT_CONSTRAINTS.DOCTOR_NAME_MAX),
    date: payload.date,
    time: payload.time.slice(0, 5),
    status: payload.status,
    type: payload.type,
    insurance: clampString(payload.insurance, BLUEPRINT_CONSTRAINTS.INSURANCE_MAX),
    room: clampString(payload.room, BLUEPRINT_CONSTRAINTS.ROOM_MAX),
    unitId: payload.unitId,
    notes: clampString(payload.notes, BLUEPRINT_CONSTRAINTS.NOTES_MAX),
    cancelReason:
      payload.status === 'Cancelada'
        ? clampString(
            payload.cancelReason || 'Cancelada no painel',
            BLUEPRINT_CONSTRAINTS.CANCEL_REASON_MAX
          )
        : clampString(payload.cancelReason, BLUEPRINT_CONSTRAINTS.CANCEL_REASON_MAX),
    updatedAt: serverTimestamp(),
  };

  if (payload.status === 'Em Andamento' && existingConsultation.status !== 'Em Andamento') {
    updatePayload.startedAt = serverTimestamp();
  }
  if (payload.status === 'Concluída') {
    updatePayload.completedAt = serverTimestamp();
  }

  const path = `${CONSULTATIONS_COLLECTION}/${existingConsultation.id}`;
  try {
    await updateDoc(doc(db, CONSULTATIONS_COLLECTION, existingConsultation.id), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function confirmConsultation(consultation: Consultation): Promise<void> {
  assertConsultationActionAllowed(consultation.status, 'confirm');
  const path = `${CONSULTATIONS_COLLECTION}/${consultation.id}`;
  try {
    await updateDoc(doc(db, CONSULTATIONS_COLLECTION, consultation.id), {
      status: 'Confirmada',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function startConsultation(consultation: Consultation): Promise<void> {
  assertConsultationActionAllowed(consultation.status, 'start');
  const path = `${CONSULTATIONS_COLLECTION}/${consultation.id}`;
  try {
    await updateDoc(doc(db, CONSULTATIONS_COLLECTION, consultation.id), {
      status: 'Em Andamento',
      startedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function completeConsultation(
  consultation: Consultation,
  closingObservation?: string
): Promise<void> {
  assertConsultationActionAllowed(consultation.status, 'complete');
  const path = `${CONSULTATIONS_COLLECTION}/${consultation.id}`;

  const updatePayload: Record<string, unknown> = {
    status: 'Concluída',
    completedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (typeof closingObservation === 'string' && closingObservation.trim()) {
    const trimmed = clampString(closingObservation, BLUEPRINT_CONSTRAINTS.NOTES_MAX);
    updatePayload.notes = trimmed;
  }

  try {
    await updateDoc(doc(db, CONSULTATIONS_COLLECTION, consultation.id), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelConsultation(
  consultation: Consultation,
  cancelReason: string
): Promise<void> {
  assertConsultationActionAllowed(consultation.status, 'cancel');
  const trimmedReason = clampString(cancelReason, BLUEPRINT_CONSTRAINTS.CANCEL_REASON_MAX);
  if (trimmedReason.length < BLUEPRINT_CONSTRAINTS.CANCEL_REASON_MIN) {
    throw new Error(
      `Informe o motivo do cancelamento (mínimo ${BLUEPRINT_CONSTRAINTS.CANCEL_REASON_MIN} caracteres).`
    );
  }

  const path = `${CONSULTATIONS_COLLECTION}/${consultation.id}`;
  try {
    await updateDoc(doc(db, CONSULTATIONS_COLLECTION, consultation.id), {
      status: 'Cancelada',
      cancelReason: trimmedReason,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteConsultation(id: string): Promise<void> {
  const path = `${CONSULTATIONS_COLLECTION}/${id}`;
  try {
    await deleteDoc(doc(db, CONSULTATIONS_COLLECTION, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedSampleConsultations(userId: string): Promise<number> {
  const existing = await listUserConsultations(userId);
  if (existing.length > 0) {
    return existing.length;
  }

  const today = getTodayIso();
  const tomorrow = getTomorrowIso();
  const batch = writeBatch(db);

  INITIAL_CONSULTATIONS.forEach((sample) => {
    const mappedDate = sample.date === '2026-11-29' ? tomorrow : today;
    const ref = doc(collection(db, CONSULTATIONS_COLLECTION));

    const payload: Record<string, unknown> = {
      userId,
      patientName: clampString(sample.patientName, BLUEPRINT_CONSTRAINTS.PATIENT_NAME_MAX),
      phone: clampString(sample.phone, BLUEPRINT_CONSTRAINTS.PHONE_MAX),
      specialty: clampString(sample.specialty, BLUEPRINT_CONSTRAINTS.SPECIALTY_MAX),
      doctorName: clampString(sample.doctorName, BLUEPRINT_CONSTRAINTS.DOCTOR_NAME_MAX),
      date: mappedDate,
      time: sample.time.slice(0, 5),
      status: sample.status,
      type: sample.type,
      insurance: clampString(sample.insurance, BLUEPRINT_CONSTRAINTS.INSURANCE_MAX),
      room: clampString(sample.room, BLUEPRINT_CONSTRAINTS.ROOM_MAX),
      unitId: sample.unitId,
      notes: clampString(sample.notes, BLUEPRINT_CONSTRAINTS.NOTES_MAX),
      cancelReason:
        sample.status === 'Cancelada'
          ? clampString(
              sample.cancelReason || 'Cancelado pelo paciente',
              BLUEPRINT_CONSTRAINTS.CANCEL_REASON_MAX
            )
          : '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (sample.status === 'Em Andamento') {
      payload.startedAt = serverTimestamp();
    } else if (sample.status === 'Concluída') {
      payload.startedAt = serverTimestamp();
      payload.completedAt = serverTimestamp();
    }

    batch.set(ref, payload);
  });

  try {
    await batch.commit();
    return INITIAL_CONSULTATIONS.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, CONSULTATIONS_COLLECTION);
  }
}
