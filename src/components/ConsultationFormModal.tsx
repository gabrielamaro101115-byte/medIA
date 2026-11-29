'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CalendarCheck2, Check, ChevronDown, Clock, Loader2, X } from 'lucide-react';
import { SPECIALTIES } from '@/data/mockClinicData';
import {
  ACTIVE_CONSULTATION_STATUSES,
  BLUEPRINT_CONSTRAINTS,
  DUPLICATE_SLOT_ERROR_MESSAGE,
  getAllowedNextStatuses,
} from '@/lib/consultationValidation';
import { getTodayIso } from '@/lib/dateUtils';
import { formatFirestoreUiError } from '@/lib/firebase';
import { fetchDoctorOccupiedSlots, OccupiedSlotInfo } from '@/services/clinicFirestore';
import {
  ClinicUnitId,
  Consultation,
  ConsultationStatus,
  ConsultationType,
  Doctor,
} from '@/types/clinic';

interface ConsultationFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  editingConsultation: Consultation | null;
  existingConsultations: Consultation[];
  doctors: Doctor[];
  activeUnitId: ClinicUnitId;
  prefillTime?: string;
  prefillDoctorName?: string;
  onSave: (payload: Omit<Consultation, 'id'>, existing?: Consultation | null) => Promise<void>;
}

interface FieldErrors {
  patientName?: string;
  phone?: string;
  specialty?: string;
  doctorName?: string;
  date?: string;
  time?: string;
  status?: string;
  cancelReason?: string;
}

const TIME_SLOTS = ['08:30', '09:15', '10:00', '10:45', '11:30', '14:00', '14:45', '15:30', '16:30'];

const CREATE_STATUS_OPTIONS: ConsultationStatus[] = [
  'Agendada',
  'Confirmada',
  'Em Andamento',
];

type DialogProps = Omit<ConsultationFormModalProps, 'isOpen'>;

const ConsultationFormDialog: React.FC<DialogProps> = ({
  onClose,
  userId,
  editingConsultation,
  existingConsultations,
  doctors,
  activeUnitId,
  prefillTime,
  prefillDoctorName,
  onSave,
}) => {
  const initialDoctor =
    editingConsultation?.doctorName ||
    prefillDoctorName ||
    doctors[0]?.name ||
    'Dra. Carolina Castro';
  const initialDate = editingConsultation?.date || getTodayIso();

  const initialTime = (() => {
    if (editingConsultation?.time) return editingConsultation.time;
    if (prefillTime) return prefillTime;
    const occupiedSet = new Set(
      existingConsultations
        .filter(
          (c) =>
            c.doctorName === initialDoctor &&
            c.date === initialDate &&
            ACTIVE_CONSULTATION_STATUSES.includes(c.status)
        )
        .map((c) => c.time.slice(0, 5))
    );
    return TIME_SLOTS.find((slot) => !occupiedSet.has(slot)) || '14:00';
  })();

  const statusOptions = useMemo(() => {
    if (!editingConsultation) return CREATE_STATUS_OPTIONS;
    return getAllowedNextStatuses(editingConsultation.status);
  }, [editingConsultation]);

  const [patientName, setPatientName] = useState(editingConsultation?.patientName || '');
  const [phone, setPhone] = useState(editingConsultation?.phone || '');
  const [specialty, setSpecialty] = useState<string>(
    editingConsultation?.specialty || 'Cardiologia'
  );
  const [doctorName, setDoctorName] = useState<string>(initialDoctor);
  const [date, setDate] = useState(initialDate);
  const [time, setTime] = useState(initialTime);
  const [status, setStatus] = useState<ConsultationStatus>(
    editingConsultation?.status || 'Agendada'
  );
  const [type, setType] = useState<ConsultationType>(editingConsultation?.type || '1ª Consulta');
  const [insurance, setInsurance] = useState(editingConsultation?.insurance || 'Unimed Premium');
  const [notes, setNotes] = useState(editingConsultation?.notes || '');
  const [cancelReason, setCancelReason] = useState(editingConsultation?.cancelReason || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const [remoteOccupiedSlots, setRemoteOccupiedSlots] = useState<OccupiedSlotInfo[]>([]);
  const [checkingSlots, setCheckingSlots] = useState(false);

  useEffect(() => {
    if (!userId || !doctorName || !BLUEPRINT_CONSTRAINTS.DATE_REGEX.test(date)) return;
    let cancelled = false;

    const loadSlots = async () => {
      setCheckingSlots(true);
      try {
        const slots = await fetchDoctorOccupiedSlots(
          userId,
          doctorName,
          date,
          editingConsultation?.id
        );
        if (!cancelled) {
          setRemoteOccupiedSlots(slots);
        }
      } catch {
        // Fallback smoothly to real-time in-memory existingConsultations if query fails
      } finally {
        if (!cancelled) {
          setCheckingSlots(false);
        }
      }
    };

    void loadSlots();
    return () => {
      cancelled = true;
    };
  }, [userId, doctorName, date, editingConsultation?.id]);

  // Combine Firestore records and real-time listener list (ignoring Cancelada and self)
  const occupiedSlotsMap = useMemo(() => {
    const map = new Map<string, OccupiedSlotInfo>();

    for (const c of existingConsultations) {
      if (editingConsultation && c.id === editingConsultation.id) continue;
      if (!ACTIVE_CONSULTATION_STATUSES.includes(c.status)) continue;
      if (c.doctorName === doctorName && c.date === date) {
        const slot = c.time.slice(0, 5);
        map.set(slot, {
          id: c.id,
          time: slot,
          patientName: c.patientName,
          status: c.status,
        });
      }
    }

    for (const remote of remoteOccupiedSlots) {
      if (editingConsultation && remote.id === editingConsultation.id) continue;
      map.set(remote.time, remote);
    }

    return map;
  }, [existingConsultations, remoteOccupiedSlots, editingConsultation, doctorName, date]);

  const customOccupiedTimes = useMemo(() => {
    return Array.from(occupiedSlotsMap.keys())
      .filter((slot) => !TIME_SLOTS.includes(slot))
      .sort();
  }, [occupiedSlotsMap]);

  const conflictingSlot = useMemo(() => {
    if (status === 'Cancelada') return null;
    return occupiedSlotsMap.get(time.slice(0, 5)) || null;
  }, [occupiedSlotsMap, time, status]);

  const matchedDoctor = doctors.find((d) => d.name === doctorName);

  const validateFields = (): FieldErrors => {
    const errs: FieldErrors = {};
    if (
      patientName.trim().length < BLUEPRINT_CONSTRAINTS.PATIENT_NAME_MIN ||
      patientName.trim().length > BLUEPRINT_CONSTRAINTS.PATIENT_NAME_MAX
    ) {
      errs.patientName = 'Informe o nome completo do paciente (mínimo 2 caracteres).';
    }
    const phoneDigits = phone.replace(/\D/g, '');
    if (phoneDigits.length < 10) {
      errs.phone = 'Informe um telefone válido com DDD (mínimo 10 dígitos).';
    }
    if (!specialty.trim()) {
      errs.specialty = 'Selecione uma especialidade.';
    }
    if (!doctorName.trim()) {
      errs.doctorName = 'Selecione um médico.';
    }
    if (!BLUEPRINT_CONSTRAINTS.DATE_REGEX.test(date)) {
      errs.date = 'Informe uma data válida.';
    }
    if (!BLUEPRINT_CONSTRAINTS.TIME_REGEX.test(time)) {
      errs.time = 'Informe um horário válido.';
    }
    if (!statusOptions.includes(status)) {
      errs.status = 'Transição de status inválida.';
    }
    if (status === 'Cancelada' && cancelReason.trim().length < BLUEPRINT_CONSTRAINTS.CANCEL_REASON_MIN) {
      errs.cancelReason = 'Informe o motivo do cancelamento (mínimo 3 caracteres).';
    }
    return errs;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const errs = validateFields();
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      setError('Corrija os campos obrigatórios destacados antes de salvar.');
      return;
    }

    if (conflictingSlot) {
      setError(DUPLICATE_SLOT_ERROR_MESSAGE);
      return;
    }

    setSubmitting(true);
    try {
      await onSave(
        {
          patientName: patientName.trim(),
          phone: phone.trim(),
          specialty,
          doctorName,
          date,
          time,
          status,
          type,
          insurance,
          room:
            type === 'Telemedicina'
              ? 'Sala Virtual 02'
              : matchedDoctor?.room || 'Consultório 01',
          unitId: editingConsultation?.unitId || activeUnitId,
          notes: notes.trim(),
          cancelReason: status === 'Cancelada' ? cancelReason.trim() : '',
        },
        editingConsultation
      );
      onClose();
    } catch (err) {
      setError(formatFirestoreUiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const isOwnOriginalSlot = (slot: string): boolean => {
    if (!editingConsultation) return false;
    return (
      editingConsultation.doctorName === doctorName &&
      editingConsultation.date === date &&
      editingConsultation.time.slice(0, 5) === slot
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-background/40 backdrop-blur-sm">
      <div className="bg-surface-container-lowest rounded-2xl shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-surface-container-low flex items-center justify-between border-b border-surface-container">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary-container text-on-primary flex items-center justify-center shadow-xs">
              <CalendarCheck2 className="w-5 h-5" />
            </div>
            <div className="flex flex-col">
              <h2 className="font-display text-base sm:text-lg font-bold text-on-surface tracking-tight">
                {editingConsultation ? 'Editar / Remarcar Consulta' : 'Novo Agendamento Médico'}
              </h2>
              <span className="text-xs text-on-surface-variant">
                Preencha os campos obrigatórios (*) — horários ocupados são bloqueados automaticamente
              </span>
            </div>
          </div>
          <button
            type="button"
            aria-label="Fechar Modal"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-outline hover:text-on-surface hover:bg-surface-container transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="p-5 sm:p-6 overflow-y-auto flex flex-col gap-4"
        >
          {(error || conflictingSlot) && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-error-container text-on-error-container text-xs font-medium flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error || DUPLICATE_SLOT_ERROR_MESSAGE}</span>
            </div>
          )}

          {/* Paciente & Telefone */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-on-surface">
                Nome do Paciente *
              </label>
              <input
                type="text"
                maxLength={BLUEPRINT_CONSTRAINTS.PATIENT_NAME_MAX}
                value={patientName}
                onChange={(e) => {
                  setPatientName(e.target.value);
                  if (fieldErrors.patientName) {
                    setFieldErrors((prev) => ({ ...prev, patientName: undefined }));
                  }
                }}
                placeholder="Ex: Mariana Vasconcelos de Freitas"
                className={`w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm text-on-surface outline-none focus:ring-2 focus:ring-primary-container/25 ${
                  fieldErrors.patientName ? 'ring-1 ring-error' : ''
                }`}
              />
              {fieldErrors.patientName && (
                <span className="text-[11px] font-medium text-error">
                  {fieldErrors.patientName}
                </span>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-on-surface">Telefone *</label>
              <input
                type="tel"
                maxLength={BLUEPRINT_CONSTRAINTS.PHONE_MAX}
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  if (fieldErrors.phone) {
                    setFieldErrors((prev) => ({ ...prev, phone: undefined }));
                  }
                }}
                placeholder="Ex: (11) 98214-4402"
                className={`w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm text-on-surface outline-none focus:ring-2 focus:ring-primary-container/25 tabular-nums ${
                  fieldErrors.phone ? 'ring-1 ring-error' : ''
                }`}
              />
              {fieldErrors.phone && (
                <span className="text-[11px] font-medium text-error">{fieldErrors.phone}</span>
              )}
            </div>
          </div>

          {/* Especialidade & Médico */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-on-surface">Especialidade *</label>
              <div className="relative">
                <select
                  value={specialty}
                  onChange={(e) => setSpecialty(e.target.value)}
                  className="w-full appearance-none bg-surface-container-low text-on-surface text-sm py-2.5 pl-3 pr-8 rounded-lg outline-none cursor-pointer focus:ring-2 focus:ring-primary-container/25"
                >
                  {SPECIALTIES.map((sp) => (
                    <option key={sp} value={sp}>
                      {sp}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-outline" />
              </div>
              {fieldErrors.specialty && (
                <span className="text-[11px] font-medium text-error">
                  {fieldErrors.specialty}
                </span>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-on-surface">Médico *</label>
              <div className="relative">
                <select
                  value={doctorName}
                  onChange={(e) => {
                    setDoctorName(e.target.value);
                    setError(null);
                  }}
                  className="w-full appearance-none bg-surface-container-low text-on-surface text-sm py-2.5 pl-3 pr-8 rounded-lg outline-none cursor-pointer focus:ring-2 focus:ring-primary-container/25"
                >
                  {doctors.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name} ({d.specialty})
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-outline" />
              </div>
              {fieldErrors.doctorName && (
                <span className="text-[11px] font-medium text-error">
                  {fieldErrors.doctorName}
                </span>
              )}
            </div>
          </div>

          {/* Data, Horário & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-on-surface">Data *</label>
              <input
                type="date"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setError(null);
                  if (fieldErrors.date) {
                    setFieldErrors((prev) => ({ ...prev, date: undefined }));
                  }
                }}
                className={`w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm text-on-surface outline-none focus:ring-2 focus:ring-primary-container/25 tabular-nums ${
                  fieldErrors.date ? 'ring-1 ring-error' : ''
                }`}
              />
              {fieldErrors.date && (
                <span className="text-[11px] font-medium text-error">{fieldErrors.date}</span>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-on-surface">Horário *</label>
              <input
                type="time"
                value={time}
                onChange={(e) => {
                  setTime(e.target.value);
                  setError(null);
                  if (fieldErrors.time) {
                    setFieldErrors((prev) => ({ ...prev, time: undefined }));
                  }
                }}
                className={`w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm text-on-surface outline-none focus:ring-2 focus:ring-primary-container/25 tabular-nums ${
                  fieldErrors.time || conflictingSlot ? 'ring-1 ring-error' : ''
                }`}
              />
              {fieldErrors.time && (
                <span className="text-[11px] font-medium text-error">{fieldErrors.time}</span>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-on-surface">Status *</label>
              <div className="relative">
                <select
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value as ConsultationStatus);
                    setError(null);
                  }}
                  className="w-full appearance-none bg-surface-container-low text-on-surface text-sm py-2.5 pl-3 pr-8 rounded-lg outline-none cursor-pointer focus:ring-2 focus:ring-primary-container/25"
                >
                  {statusOptions.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-outline" />
              </div>
              {fieldErrors.status && (
                <span className="text-[11px] font-medium text-error">{fieldErrors.status}</span>
              )}
            </div>
          </div>

          {status === 'Cancelada' && (
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-error">Motivo do Cancelamento *</label>
              <input
                type="text"
                maxLength={BLUEPRINT_CONSTRAINTS.CANCEL_REASON_MAX}
                value={cancelReason}
                onChange={(e) => {
                  setCancelReason(e.target.value);
                  if (fieldErrors.cancelReason) {
                    setFieldErrors((prev) => ({ ...prev, cancelReason: undefined }));
                  }
                }}
                placeholder="Ex: Solicitação do paciente"
                className={`w-full px-3 py-2.5 bg-error-container/30 rounded-lg text-sm text-on-surface outline-none focus:ring-2 focus:ring-error/25 ${
                  fieldErrors.cancelReason ? 'ring-1 ring-error' : ''
                }`}
              />
              {fieldErrors.cancelReason && (
                <span className="text-[11px] font-medium text-error">
                  {fieldErrors.cancelReason}
                </span>
              )}
            </div>
          )}

          {/* Quick time slots */}
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-on-surface-variant flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-primary" />
                <span>Horários de {doctorName}</span>
                {checkingSlots && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-primary font-normal">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    Verificando...
                  </span>
                )}
              </span>
              <span className="text-[11px] text-outline">
                {status === 'Cancelada'
                  ? 'Consultas canceladas não bloqueiam horários'
                  : 'Horários ocupados ficam desabilitados'}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {TIME_SLOTS.map((slot) => {
                const isOccupied = status !== 'Cancelada' && occupiedSlotsMap.has(slot);
                const isSelected = time.slice(0, 5) === slot;
                const isCurrentOwn = isOwnOriginalSlot(slot);
                return (
                  <button
                    key={slot}
                    type="button"
                    disabled={isOccupied}
                    title={
                      isOccupied
                        ? `Horário ocupado (${occupiedSlotsMap.get(slot)?.status})`
                        : isCurrentOwn
                        ? 'Horário atual desta consulta'
                        : 'Selecionar horário disponível'
                    }
                    onClick={() => {
                      setTime(slot);
                      setError(null);
                      if (fieldErrors.time) {
                        setFieldErrors((prev) => ({ ...prev, time: undefined }));
                      }
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold tabular-nums transition-colors ${
                      isOccupied
                        ? 'bg-error-container/60 text-error line-through cursor-not-allowed opacity-80'
                        : isSelected
                        ? 'bg-primary-container text-on-primary shadow-xs cursor-pointer'
                        : 'bg-surface-container-low text-on-surface hover:bg-surface-container cursor-pointer'
                    }`}
                  >
                    {slot}
                    {isOccupied ? ' · Ocupado' : isCurrentOwn ? ' · Atual' : ''}
                  </button>
                );
              })}
            </div>
            {status !== 'Cancelada' && customOccupiedTimes.length > 0 && (
              <p className="text-[11px] text-on-surface-variant tabular-nums">
                Outros horários já ocupados nesta data:{' '}
                <strong className="text-error">{customOccupiedTimes.join(', ')}</strong>
              </p>
            )}
          </div>

          {/* Tipo & Convênio */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-on-surface">Modalidade / Tipo</label>
              <div className="relative">
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as ConsultationType)}
                  className="w-full appearance-none bg-surface-container-low text-on-surface text-sm py-2.5 pl-3 pr-8 rounded-lg outline-none cursor-pointer"
                >
                  <option value="1ª Consulta">1ª Consulta</option>
                  <option value="Retorno">Retorno</option>
                  <option value="Exame ECG">Exame ECG</option>
                  <option value="Telemedicina">Telemedicina</option>
                  <option value="Encaixe">Encaixe</option>
                </select>
                <ChevronDown className="w-4 h-4 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-outline" />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-on-surface">Convênio / Pagamento</label>
              <div className="relative">
                <select
                  value={insurance}
                  onChange={(e) => setInsurance(e.target.value)}
                  className="w-full appearance-none bg-surface-container-low text-on-surface text-sm py-2.5 pl-3 pr-8 rounded-lg outline-none cursor-pointer"
                >
                  <option value="Unimed Premium">Unimed Premium</option>
                  <option value="Bradesco Saúde Top">Bradesco Saúde Top</option>
                  <option value="SulAmérica Especial">SulAmérica Especial</option>
                  <option value="Omint Saúde">Omint Saúde</option>
                  <option value="Amil One S6500">Amil One S6500</option>
                  <option value="Porto Seguro">Porto Seguro</option>
                  <option value="Particular (Pix)">Particular (Pix)</option>
                </select>
                <ChevronDown className="w-4 h-4 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-outline" />
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-on-surface">Observações / Queixa</label>
            <input
              type="text"
              maxLength={BLUEPRINT_CONSTRAINTS.NOTES_MAX}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Acompanhamento clínico ou solicitação de retorno"
              className="w-full px-3 py-2.5 bg-surface-container-low rounded-lg text-sm text-on-surface outline-none focus:ring-2 focus:ring-primary-container/25"
            />
          </div>

          {/* Actions */}
          <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-surface-container">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || Boolean(conflictingSlot)}
              className="px-5 py-2.5 rounded-lg bg-primary-container hover:bg-primary disabled:opacity-60 text-on-primary text-xs sm:text-sm font-semibold shadow-sm transition-all flex items-center gap-2 cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Check className="w-4 h-4" />
              )}
              <span>
                {submitting
                  ? 'Salvando...'
                  : editingConsultation
                  ? 'Salvar Alterações'
                  : 'Confirmar Agendamento'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const ConsultationFormModal: React.FC<ConsultationFormModalProps> = ({
  isOpen,
  editingConsultation,
  prefillTime,
  prefillDoctorName,
  ...rest
}) => {
  if (!isOpen) return null;

  const dialogKey = `${editingConsultation?.id || 'new'}-${prefillTime || ''}-${prefillDoctorName || ''}`;

  return (
    <ConsultationFormDialog
      key={dialogKey}
      editingConsultation={editingConsultation}
      prefillTime={prefillTime}
      prefillDoctorName={prefillDoctorName}
      {...rest}
    />
  );
};
