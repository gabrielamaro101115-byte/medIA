-- Migration 003: Garante restrição única parcial (UNIQUE INDEX) para (médico, data, horário) em consultas ativas
drop index if exists public.consultations_unique_active_doctor_slot_idx;

create unique index consultations_unique_active_doctor_slot_idx
  on public.consultations (doctor_name, consultation_date, consultation_time)
  where status <> 'Cancelada';
