-- Migration 001: Tabela de consultas médicas (MediAgenda) com RLS e trigger de atualização
create extension if not exists pgcrypto;

create table if not exists public.consultations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  patient_name text not null,
  phone text not null,
  specialty text not null,
  doctor_name text not null,
  consultation_date date not null,
  consultation_time text not null,
  status text not null default 'Agendada' check (
    status in ('Agendada', 'Confirmada', 'Concluída', 'Cancelada')
  ),
  type text not null default '1ª Consulta' check (
    type in ('1ª Consulta', 'Retorno', 'Exame ECG', 'Telemedicina', 'Encaixe')
  ),
  insurance text not null default 'Particular (Pix)',
  room text not null default 'Consultório 01',
  unit_id text not null default 'unidade-principal' check (
    unit_id in ('unidade-principal', 'unidade-centro', 'unidade-sul')
  ),
  notes text not null default '',
  cancel_reason text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists consultations_user_date_time_idx
  on public.consultations (user_id, consultation_date, consultation_time);

create index if not exists consultations_user_status_idx
  on public.consultations (user_id, status);

create index if not exists consultations_user_specialty_idx
  on public.consultations (user_id, specialty);

create unique index if not exists consultations_unique_active_doctor_slot_idx
  on public.consultations (doctor_name, consultation_date, consultation_time)
  where status <> 'Cancelada';

create or replace function public.set_consultations_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_consultations_updated_at on public.consultations;
create trigger trg_consultations_updated_at
  before update on public.consultations
  for each row
  execute function public.set_consultations_updated_at();

alter table public.consultations enable row level security;

drop policy if exists "Users can view their own consultations" on public.consultations;
create policy "Users can view their own consultations"
  on public.consultations
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own consultations" on public.consultations;
create policy "Users can insert their own consultations"
  on public.consultations
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own consultations" on public.consultations;
create policy "Users can update their own consultations"
  on public.consultations
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own consultations" on public.consultations;
create policy "Users can delete their own consultations"
  on public.consultations
  for delete
  to authenticated
  using (auth.uid() = user_id);
