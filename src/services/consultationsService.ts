import { INITIAL_CONSULTATIONS } from '@/data/mockClinicData';
import {
  ACTIVE_CONSULTATION_STATUSES,
  DUPLICATE_SLOT_ERROR_MESSAGE,
  validateConsultationInput,
} from '@/lib/consultationValidation';
import { getTodayIso, getTomorrowIso } from '@/lib/dateUtils';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabaseClient';
import {
  ClinicUnitId,
  Consultation,
  ConsultationStatus,
  ConsultationType,
} from '@/types/clinic';

export { ACTIVE_CONSULTATION_STATUSES, DUPLICATE_SLOT_ERROR_MESSAGE };

export interface OccupiedSlotInfo {
  id: string;
  time: string;
  patientName: string;
  status: ConsultationStatus;
}

interface ConsultationRow {
  id: string;
  user_id: string;
  patient_name: string;
  phone: string;
  specialty: string;
  doctor_name: string;
  consultation_date: string;
  consultation_time: string;
  status: ConsultationStatus;
  type: ConsultationType;
  insurance: string;
  room: string;
  unit_id: ClinicUnitId;
  notes: string | null;
  cancel_reason: string | null;
  created_at?: string;
  updated_at?: string;
}

function mapRowToConsultation(row: ConsultationRow): Consultation {
  return {
    id: row.id,
    patientName: row.patient_name,
    phone: row.phone,
    specialty: row.specialty,
    doctorName: row.doctor_name,
    date: row.consultation_date,
    time: row.consultation_time.slice(0, 5),
    status: row.status,
    type: row.type,
    insurance: row.insurance,
    room: row.room,
    unitId: row.unit_id,
    notes: row.notes || undefined,
    cancelReason: row.cancel_reason || undefined,
  };
}

function mapPayloadToRow(input: Omit<Consultation, 'id'>) {
  return {
    patient_name: input.patientName.trim(),
    phone: input.phone.trim(),
    specialty: input.specialty.trim(),
    doctor_name: input.doctorName.trim(),
    consultation_date: input.date,
    consultation_time: input.time.slice(0, 5),
    status: input.status,
    type: input.type,
    insurance: input.insurance,
    room: input.room,
    unit_id: input.unitId,
    notes: input.notes?.trim() || '',
    cancel_reason: input.cancelReason?.trim() || '',
  };
}

export function formatSupabaseError(err: unknown): string {
  if (typeof err === 'object' && err !== null) {
    const code = 'code' in err ? String((err as { code?: unknown }).code) : '';
    const message = 'message' in err ? String((err as { message?: unknown }).message) : '';
    if (code === '23505' || message.includes('consultations_unique_active_doctor_slot_idx')) {
      return DUPLICATE_SLOT_ERROR_MESSAGE;
    }
    if (code === '42P01' || message.includes('relation "public.consultations" does not exist')) {
      return 'Tabela "consultations" não encontrada no Supabase. Execute o script SQL de migration (supabase/migrations/001_create_consultations.sql).';
    }
    if (code === '42501') {
      return 'Permissão negada pelas políticas de segurança (RLS) do Supabase.';
    }
    if (message) return message;
  }
  return 'Erro inesperado ao comunicar com o Supabase.';
}

export async function fetchDoctorOccupiedSlotsFromSupabase(
  doctorName: string,
  date: string,
  excludeId?: string
): Promise<OccupiedSlotInfo[]> {
  if (!isSupabaseConfigured() || !doctorName.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return [];
  }

  const supabase = getSupabaseClient();
  let query = supabase
    .from('consultations')
    .select('id, consultation_time, patient_name, status')
    .eq('doctor_name', doctorName.trim())
    .eq('consultation_date', date)
    .in('status', ACTIVE_CONSULTATION_STATUSES);

  if (excludeId) {
    query = query.neq('id', excludeId);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(formatSupabaseError(error));
  }

  return (data || []).map((row) => ({
    id: String(row.id),
    time: String(row.consultation_time).slice(0, 5),
    patientName: String(row.patient_name),
    status: row.status as ConsultationStatus,
  }));
}

async function assertNoDoctorSlotConflict(
  doctorName: string,
  date: string,
  time: string,
  status: ConsultationStatus,
  excludeId?: string
): Promise<void> {
  if (status === 'Cancelada') return;

  const supabase = getSupabaseClient();
  let query = supabase
    .from('consultations')
    .select('id')
    .eq('doctor_name', doctorName.trim())
    .eq('consultation_date', date)
    .eq('consultation_time', time.slice(0, 5))
    .in('status', ACTIVE_CONSULTATION_STATUSES);

  if (excludeId) {
    query = query.neq('id', excludeId);
  }

  const { data, error } = await query.limit(1);
  if (error) {
    throw new Error(formatSupabaseError(error));
  }

  if (data && data.length > 0) {
    throw new Error(DUPLICATE_SLOT_ERROR_MESSAGE);
  }
}

export async function listConsultationsFromSupabase(): Promise<Consultation[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('consultations')
    .select('*')
    .order('consultation_date', { ascending: true })
    .order('consultation_time', { ascending: true });

  if (error) {
    throw new Error(formatSupabaseError(error));
  }

  return ((data || []) as ConsultationRow[]).map(mapRowToConsultation);
}

export async function createConsultationInSupabase(
  input: Omit<Consultation, 'id'>
): Promise<Consultation> {
  validateConsultationInput(input);

  const supabase = getSupabaseClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error('Sessão expirada. Faça login novamente.');
  }

  await assertNoDoctorSlotConflict(
    input.doctorName,
    input.date,
    input.time,
    input.status
  );

  const { data, error } = await supabase
    .from('consultations')
    .insert({
      ...mapPayloadToRow(input),
      user_id: user.id,
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(formatSupabaseError(error));
  }

  return mapRowToConsultation(data as ConsultationRow);
}

export async function updateConsultationInSupabase(
  id: string,
  patch: Partial<Omit<Consultation, 'id'>>
): Promise<Consultation> {
  const supabase = getSupabaseClient();

  const { data: currentRow, error: fetchError } = await supabase
    .from('consultations')
    .select('*')
    .eq('id', id)
    .single();

  if (fetchError || !currentRow) {
    throw new Error(
      fetchError ? formatSupabaseError(fetchError) : 'Consulta não encontrada.'
    );
  }

  const current = mapRowToConsultation(currentRow as ConsultationRow);
  const merged: Omit<Consultation, 'id'> = {
    patientName: patch.patientName !== undefined ? patch.patientName : current.patientName,
    phone: patch.phone !== undefined ? patch.phone : current.phone,
    specialty: patch.specialty !== undefined ? patch.specialty : current.specialty,
    doctorName: patch.doctorName !== undefined ? patch.doctorName : current.doctorName,
    date: patch.date !== undefined ? patch.date : current.date,
    time: patch.time !== undefined ? patch.time : current.time,
    status: patch.status !== undefined ? patch.status : current.status,
    type: patch.type !== undefined ? patch.type : current.type,
    insurance: patch.insurance !== undefined ? patch.insurance : current.insurance,
    room: patch.room !== undefined ? patch.room : current.room,
    unitId: patch.unitId !== undefined ? patch.unitId : current.unitId,
    notes: patch.notes !== undefined ? patch.notes : current.notes,
    cancelReason: patch.cancelReason !== undefined ? patch.cancelReason : current.cancelReason,
  };

  validateConsultationInput(merged);
  await assertNoDoctorSlotConflict(
    merged.doctorName,
    merged.date,
    merged.time,
    merged.status,
    id
  );

  const dbPatch = mapPayloadToRow(merged);

  const { data, error } = await supabase
    .from('consultations')
    .update(dbPatch)
    .eq('id', id)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(formatSupabaseError(error));
  }

  return mapRowToConsultation(data as ConsultationRow);
}

export async function deleteConsultationInSupabase(id: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from('consultations').delete().eq('id', id);
  if (error) {
    throw new Error(formatSupabaseError(error));
  }
}

export async function seedSampleConsultationsInSupabase(): Promise<Consultation[]> {
  const supabase = getSupabaseClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error('Sessão expirada. Faça login novamente.');
  }

  const today = getTodayIso();
  const tomorrow = getTomorrowIso();

  const sampleRows = INITIAL_CONSULTATIONS.map((item) => ({
    ...mapPayloadToRow({
      ...item,
      date: item.date === '2026-11-29' ? tomorrow : today,
    }),
    user_id: user.id,
  }));

  const { data, error } = await supabase
    .from('consultations')
    .insert(sampleRows)
    .select('*');

  if (error) {
    throw new Error(formatSupabaseError(error));
  }

  return ((data || []) as ConsultationRow[])
    .map(mapRowToConsultation)
    .sort((a, b) => {
      const cmpDate = a.date.localeCompare(b.date);
      return cmpDate !== 0 ? cmpDate : a.time.localeCompare(b.time);
    });
}
