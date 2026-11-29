'use client';

import React, { useState } from 'react';
import {
  Activity,
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Phone,
  Play,
  Stethoscope,
  Trash2,
  User,
  X,
  XCircle,
} from 'lucide-react';
import {
  canCancelConsultation,
  canCompleteConsultation,
  canConfirmConsultation,
  canEditConsultation,
  canStartConsultation,
} from '@/lib/consultationValidation';
import { formatFirestoreUiError } from '@/lib/firebase';
import { Consultation, ConsultationStatus, ToastMessage } from '@/types/clinic';

function formatTimestampBr(iso?: string): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function formatDateBr(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

/* Complete Consultation Modal (with closing observation) */
interface CompleteModalProps {
  consultation: Consultation | null;
  onClose: () => void;
  onConfirmComplete: (consultation: Consultation, closingObservation?: string) => Promise<void>;
}

const CompleteConsultationDialog: React.FC<{
  consultation: Consultation;
  onClose: () => void;
  onConfirmComplete: (consultation: Consultation, closingObservation?: string) => Promise<void>;
}> = ({ consultation, onClose, onConfirmComplete }) => {
  const [closingObservation, setClosingObservation] = useState(consultation.notes || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const allowed = canCompleteConsultation(consultation.status);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allowed) {
      setError('Esta consulta não pode ser concluída no status atual.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onConfirmComplete(consultation, closingObservation);
      onClose();
    } catch (err) {
      setError(formatFirestoreUiError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-background/40 backdrop-blur-sm">
      <form
        onSubmit={handleSubmit}
        className="bg-surface-container-lowest rounded-2xl shadow-2xl max-w-md w-full overflow-hidden"
      >
        <div className="px-6 py-4 bg-surface-container-low flex items-center justify-between border-b border-surface-container">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-tertiary" />
            <h2 className="font-display text-base font-bold text-on-surface">
              Concluir Consulta
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="w-8 h-8 rounded-full flex items-center justify-center text-outline hover:bg-surface-container cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-3.5">
          {error && (
            <div
              role="alert"
              className="p-2.5 rounded-lg bg-error-container text-on-error-container text-xs font-medium flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <p className="text-xs text-on-surface-variant leading-relaxed">
            Confirmar o encerramento do atendimento de{' '}
            <strong className="text-on-surface">{consultation.patientName}</strong> com{' '}
            <strong className="text-on-surface">{consultation.doctorName}</strong> (
            <span className="tabular-nums">{consultation.time}</span>)? O horário de término será
            registrado automaticamente no Cloud Firestore.
          </p>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="closing-note" className="text-xs font-semibold text-on-surface">
              Observação rápida de encerramento (opcional)
            </label>
            <textarea
              id="closing-note"
              rows={3}
              maxLength={500}
              value={closingObservation}
              onChange={(e) => setClosingObservation(e.target.value)}
              placeholder="Ex: Conduta orientada, receita entregue e retorno sugerido em 30 dias."
              className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-xs text-on-surface outline-none focus:ring-2 focus:ring-tertiary/25 resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-on-surface-variant hover:bg-surface-container cursor-pointer"
            >
              Voltar
            </button>
            <button
              type="submit"
              disabled={saving || !allowed}
              className="px-4 py-2 rounded-lg bg-tertiary-container hover:bg-tertiary text-on-tertiary text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Concluindo...' : 'Concluir Consulta'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

export const CompleteConsultationModal: React.FC<CompleteModalProps> = ({
  consultation,
  onClose,
  onConfirmComplete,
}) => {
  if (!consultation) return null;
  return (
    <CompleteConsultationDialog
      key={consultation.id}
      consultation={consultation}
      onClose={onClose}
      onConfirmComplete={onConfirmComplete}
    />
  );
};

/* Cancel Consultation Modal */
interface CancelModalProps {
  consultation: Consultation | null;
  onClose: () => void;
  onConfirmCancel: (consultation: Consultation, reason: string) => Promise<void>;
}

const CancelConsultationDialog: React.FC<{
  consultation: Consultation;
  onClose: () => void;
  onConfirmCancel: (consultation: Consultation, reason: string) => Promise<void>;
}> = ({ consultation, onClose, onConfirmCancel }) => {
  const [reason, setReason] = useState('Solicitação do paciente');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const allowed = canCancelConsultation(consultation.status);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allowed) {
      setError('Esta consulta não pode ser cancelada no status atual.');
      return;
    }
    if (reason.trim().length < 3) {
      setError('Informe o motivo do cancelamento (mínimo 3 caracteres).');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onConfirmCancel(consultation, reason.trim());
      onClose();
    } catch (err) {
      setError(formatFirestoreUiError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-background/40 backdrop-blur-sm">
      <form
        onSubmit={handleSubmit}
        className="bg-surface-container-lowest rounded-2xl shadow-2xl max-w-md w-full overflow-hidden"
      >
        <div className="px-6 py-4 bg-surface-container-low flex items-center justify-between border-b border-surface-container">
          <div className="flex items-center gap-2">
            <XCircle className="w-5 h-5 text-error" />
            <h2 className="font-display text-base font-bold text-on-surface">Cancelar Consulta</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="w-8 h-8 rounded-full flex items-center justify-center text-outline hover:bg-surface-container cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 flex flex-col gap-3">
          {error && (
            <div
              role="alert"
              className="p-2.5 rounded-lg bg-error-container text-on-error-container text-xs font-medium flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          <p className="text-xs text-on-surface-variant leading-relaxed">
            O status da consulta de{' '}
            <strong className="text-on-surface">{consultation.patientName}</strong> (
            <span className="tabular-nums">{consultation.time}</span>) será alterado para{' '}
            <strong className="text-error">Cancelada</strong> e o horário de{' '}
            <strong className="text-on-surface">{consultation.doctorName}</strong> será liberado
            para novos agendamentos.
          </p>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="cancel-reason" className="text-xs font-semibold text-on-surface">
              Motivo do cancelamento *
            </label>
            <textarea
              id="cancel-reason"
              rows={3}
              maxLength={300}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Descreva o motivo do cancelamento..."
              className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-xs text-on-surface outline-none focus:ring-2 focus:ring-error/25 resize-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-on-surface-variant hover:bg-surface-container cursor-pointer"
            >
              Voltar
            </button>
            <button
              type="submit"
              disabled={saving || !allowed}
              className="px-4 py-2 rounded-lg bg-error text-on-error text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Cancelando...' : 'Confirmar Cancelamento'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

export const CancelConsultationModal: React.FC<CancelModalProps> = ({
  consultation,
  onClose,
  onConfirmCancel,
}) => {
  if (!consultation) return null;
  return (
    <CancelConsultationDialog
      key={consultation.id}
      consultation={consultation}
      onClose={onClose}
      onConfirmCancel={onConfirmCancel}
    />
  );
};

/* Consultation Details & Quick Lifecycle Action Modal */
interface DetailsModalProps {
  consultation: Consultation | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: (consultation: Consultation) => Promise<void>;
  onStart: (consultation: Consultation) => Promise<void>;
  onRequestComplete: (consultation: Consultation) => void;
  onRequestCancel: (consultation: Consultation) => void;
  onOpenEdit: (consultation: Consultation) => void;
}

const DETAILS_BADGE: Record<ConsultationStatus, string> = {
  Agendada: 'bg-surface-container text-secondary',
  Confirmada: 'bg-surface-container-high text-primary',
  'Em Andamento': 'bg-primary-container text-on-primary',
  Concluída: 'bg-tertiary-fixed/50 text-tertiary',
  Cancelada: 'bg-error-container text-error',
};

export const ConsultationDetailsModal: React.FC<DetailsModalProps> = ({
  consultation,
  busy,
  onClose,
  onConfirm,
  onStart,
  onRequestComplete,
  onRequestCancel,
  onOpenEdit,
}) => {
  if (!consultation) return null;

  const startedLabel = formatTimestampBr(consultation.startedAt);
  const completedLabel = formatTimestampBr(consultation.completedAt);
  const updatedLabel = formatTimestampBr(consultation.updatedAt);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-background/40 backdrop-blur-sm">
      <div className="bg-surface-container-lowest rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden">
        <div className="px-6 py-4 bg-surface-container-low flex items-center justify-between border-b border-surface-container">
          <div className="flex items-center gap-2.5">
            <Activity className="w-5 h-5 text-primary" />
            <div>
              <h2 className="font-display text-base font-bold text-on-surface">
                Detalhes da Consulta
              </h2>
              <p className="text-[11px] text-on-surface-variant">
                Ciclo de atendimento e ações rápidas
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="w-8 h-8 rounded-full flex items-center justify-center text-outline hover:bg-surface-container cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-primary" />
                <span className="font-display text-base font-bold text-on-surface">
                  {consultation.patientName}
                </span>
              </div>
              <div className="text-xs text-on-surface-variant flex items-center gap-1.5 mt-1 tabular-nums">
                <Phone className="w-3.5 h-3.5 text-primary" />
                <span>{consultation.phone}</span>
              </div>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold shrink-0 ${
                DETAILS_BADGE[consultation.status]
              }`}
            >
              {consultation.status === 'Em Andamento' && (
                <span className="w-2 h-2 rounded-full bg-tertiary-fixed animate-pulse" />
              )}
              <span>{consultation.status}</span>
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-surface-container-low/70 text-xs">
            <div className="flex flex-col gap-0.5">
              <span className="text-on-surface-variant flex items-center gap-1">
                <Stethoscope className="w-3.5 h-3.5 text-primary" />
                Médico / Especialidade
              </span>
              <strong className="text-on-surface">{consultation.doctorName}</strong>
              <span className="text-on-surface-variant">
                {consultation.specialty} · {consultation.room}
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-on-surface-variant flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-primary" />
                Data e Horário
              </span>
              <strong className="text-primary tabular-nums">
                {formatDateBr(consultation.date)} às {consultation.time}
              </strong>
              <span className="text-on-surface-variant">
                {consultation.type} · {consultation.insurance}
              </span>
            </div>
          </div>

          {(startedLabel || completedLabel || updatedLabel) && (
            <div className="flex flex-wrap gap-2 text-[11px] tabular-nums">
              {startedLabel && (
                <span className="px-2.5 py-1 rounded-lg bg-surface-container-high text-primary font-medium inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  Início: {startedLabel}
                </span>
              )}
              {completedLabel && (
                <span className="px-2.5 py-1 rounded-lg bg-tertiary-fixed/40 text-tertiary font-medium inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  Término: {completedLabel}
                </span>
              )}
              {updatedLabel && (
                <span className="px-2.5 py-1 rounded-lg bg-surface-container-low text-on-surface-variant font-medium">
                  Atualizado: {updatedLabel}
                </span>
              )}
            </div>
          )}

          {consultation.notes && (
            <div className="p-3 rounded-xl bg-surface-container-low/60 text-xs flex flex-col gap-1">
              <span className="font-semibold text-on-surface flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-primary" />
                Observações Clínicas / Encerramento
              </span>
              <p className="text-on-surface-variant leading-relaxed">{consultation.notes}</p>
            </div>
          )}

          {consultation.status === 'Cancelada' && consultation.cancelReason && (
            <div className="p-3 rounded-xl bg-error-container/60 text-on-error-container text-xs flex flex-col gap-1">
              <span className="font-semibold flex items-center gap-1.5">
                <XCircle className="w-3.5 h-3.5" />
                Motivo do Cancelamento
              </span>
              <p className="leading-relaxed">{consultation.cancelReason}</p>
            </div>
          )}

          {(!canEditConsultation(consultation.status)) && (
            <div className="p-2.5 rounded-lg bg-surface-container-low text-[11px] text-on-surface-variant">
              Consulta em estado final (<strong>{consultation.status}</strong>). Transições de
              atendimento estão bloqueadas.
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-surface-container">
            <div className="flex flex-wrap items-center gap-2">
              {canConfirmConsultation(consultation.status) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    await onConfirm(consultation);
                    onClose();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-surface-container text-primary text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  Confirmar
                </button>
              )}

              {canStartConsultation(consultation.status) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    await onStart(consultation);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-container hover:bg-primary text-on-primary text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Iniciar Atendimento</span>
                </button>
              )}

              {canCompleteConsultation(consultation.status) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    onClose();
                    onRequestComplete(consultation);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-tertiary-fixed/60 hover:bg-tertiary-fixed text-tertiary text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Concluir Consulta</span>
                </button>
              )}

              {canCancelConsultation(consultation.status) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    onClose();
                    onRequestCancel(consultation);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-error-container/70 hover:bg-error-container text-error text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Cancelar</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 ml-auto">
              {canEditConsultation(consultation.status) && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenEdit(consultation);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-surface-container-low hover:bg-surface-container text-on-surface text-xs font-semibold cursor-pointer"
                >
                  Editar
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-on-surface-variant hover:bg-surface-container cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* Permanent Delete Confirmation Modal */
interface DeleteModalProps {
  consultation: Consultation | null;
  onClose: () => void;
  onConfirmDelete: (consultation: Consultation) => Promise<void>;
}

export const DeleteConsultationModal: React.FC<DeleteModalProps> = ({
  consultation,
  onClose,
  onConfirmDelete,
}) => {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!consultation) return null;

  const handleDelete = async () => {
    setDeleting(true);
    setError(null);
    try {
      await onConfirmDelete(consultation);
      onClose();
    } catch (err) {
      setError(formatFirestoreUiError(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-background/40 backdrop-blur-sm">
      <div className="bg-surface-container-lowest rounded-2xl shadow-2xl max-w-md w-full overflow-hidden">
        <div className="px-6 py-4 bg-surface-container-low flex items-center justify-between border-b border-surface-container">
          <div className="flex items-center gap-2">
            <Trash2 className="w-5 h-5 text-error" />
            <h2 className="font-display text-base font-bold text-on-surface">Excluir Consulta</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="w-8 h-8 rounded-full flex items-center justify-center text-outline hover:bg-surface-container cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 flex flex-col gap-4">
          {error && (
            <div className="p-2.5 rounded-lg bg-error-container text-on-error-container text-xs font-medium">
              {error}
            </div>
          )}
          <p className="text-xs text-on-surface-variant leading-relaxed">
            Deseja excluir permanentemente o agendamento de{' '}
            <strong className="text-on-surface">{consultation.patientName}</strong> marcado para{' '}
            <strong className="text-on-surface tabular-nums">
              {consultation.date.split('-').reverse().join('/')} às {consultation.time}
            </strong>
            ? Esta ação não pode ser desfeita.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-on-surface-variant hover:bg-surface-container cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={handleDelete}
              className="px-4 py-2 rounded-lg bg-error text-on-error text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {deleting ? 'Excluindo...' : 'Excluir Permanentemente'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* Toast Stack */
export const ToastStack: React.FC<{
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;
  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
    >
      {toasts.map((t) => {
        const isError = t.variant === 'error';
        return (
          <div
            key={t.id}
            role={isError ? 'alert' : 'status'}
            className={`pointer-events-auto px-4 py-3 rounded-xl shadow-xl flex items-start justify-between gap-3 ${
              isError
                ? 'bg-error text-on-error'
                : 'bg-inverse-surface text-inverse-on-surface'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {isError ? (
                <XCircle className="w-4 h-4 text-on-error shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-tertiary-fixed shrink-0 mt-0.5" />
              )}
              <div>
                <div className="text-xs font-bold">{t.title}</div>
                {t.description && (
                  <div
                    className={`text-[11px] mt-0.5 ${
                      isError ? 'text-on-error/90' : 'text-inverse-primary'
                    }`}
                  >
                    {t.description}
                  </div>
                )}
              </div>
            </div>
            <button
              type="button"
              aria-label="Fechar aviso"
              onClick={() => onDismiss(t.id)}
              className={`cursor-pointer ${
                isError ? 'text-on-error/80 hover:text-white' : 'text-inverse-primary hover:text-white'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
