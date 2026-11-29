-- Migration 002: Função opcional e idempotente para popular consultas iniciais do usuário autenticado
create or replace function public.seed_sample_consultations()
returns setof public.consultations
language plpgsql
security invoker
as $$
declare
  v_user_id uuid := auth.uid();
  v_existing integer;
  v_today date := current_date;
  v_tomorrow date := current_date + 1;
begin
  if v_user_id is null then
    raise exception 'Usuário não autenticado';
  end if;

  select count(*) into v_existing
  from public.consultations
  where user_id = v_user_id;

  if v_existing = 0 then
    insert into public.consultations (
      user_id, patient_name, phone, specialty, doctor_name,
      consultation_date, consultation_time, status, type, insurance, room, unit_id, notes, cancel_reason
    )
    values
      (v_user_id, 'Roberto Albuquerque Silveira', '(11) 98214-4402', 'Cardiologia', 'Dra. Carolina Castro', v_today, '08:30', 'Concluída', 'Retorno', 'Unimed Premium', 'Consultório 01', 'unidade-principal', 'Acompanhamento de hipertensão arterial sistêmica e ajuste medicamentoso.', ''),
      (v_user_id, 'Mariana Vasconcelos de Freitas', '(11) 97120-0091', 'Cardiologia', 'Dra. Carolina Castro', v_today, '09:15', 'Confirmada', '1ª Consulta', 'Bradesco Saúde Top', 'Consultório 01', 'unidade-principal', 'Avaliação cardiológica pré-atividade física.', ''),
      (v_user_id, 'Camila Duarte Peixoto', '(11) 99843-1288', 'Cardiologia', 'Dr. Marcelo Reis', v_today, '10:00', 'Confirmada', 'Exame ECG', 'SulAmérica Especial', 'Sala 03', 'unidade-principal', 'Eletrocardiograma de repouso e revisão clínica.', ''),
      (v_user_id, 'Thiago Fonseca Mendes', '(11) 96352-8741', 'Dermatologia', 'Dra. Juliana Mendes', v_today, '10:45', 'Agendada', 'Retorno', 'Particular (Pix)', 'Consultório 04', 'unidade-principal', 'Reavaliação de dermatite e ajuste de protocolo tópico.', ''),
      (v_user_id, 'Anelise Silveira Costa', '(19) 98112-9011', 'Cardiologia', 'Dra. Carolina Castro', v_today, '11:30', 'Confirmada', 'Telemedicina', 'Omint Saúde', 'Sala Virtual 02', 'unidade-principal', 'Revisão de Holter 24h por videochamada.', ''),
      (v_user_id, 'Gabriel Antunes Lima', '(11) 97740-1923', 'Ortopedia', 'Dr. Lucas Prado', v_today, '13:15', 'Cancelada', 'Encaixe', 'Porto Seguro', 'Consultório 02', 'unidade-principal', '', 'Cancelou via WhatsApp por imprevisto de viagem.'),
      (v_user_id, 'Helena Monteiro Bastos', '(11) 99450-1122', 'Cardiologia', 'Dra. Carolina Castro', v_today, '14:00', 'Confirmada', '1ª Consulta', 'Unimed Premium', 'Consultório 01', 'unidade-principal', 'Check-up cardiovascular anual.', ''),
      (v_user_id, 'Eduardo Nogueira Tavares', '(11) 98871-5530', 'Ortopedia', 'Dr. Lucas Prado', v_today, '14:45', 'Agendada', 'Retorno', 'Amil One S6500', 'Consultório 02', 'unidade-principal', 'Avaliação pós-ressonância de joelho direito.', ''),
      (v_user_id, 'Beatriz Oliveira Macedo', '(11) 98332-7741', 'Pediatria', 'Dra. Juliana Mendes', v_tomorrow, '09:30', 'Confirmada', 'Retorno', 'SulAmérica Especial', 'Consultório 04', 'unidade-principal', 'Acompanhamento pediátrico de rotina.', ''),
      (v_user_id, 'Fernando Ribeiro Santana', '(11) 97542-0018', 'Cardiologia', 'Dr. Marcelo Reis', v_today, '10:30', 'Confirmada', '1ª Consulta', 'Bradesco Saúde Top', 'Consultório 05', 'unidade-centro', 'Avaliação de risco metabólico.', '');
  end if;

  return query
    select *
    from public.consultations
    where user_id = v_user_id
    order by consultation_date asc, consultation_time asc;
end;
$$;
