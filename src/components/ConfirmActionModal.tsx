'use client';

import React, { useState } from 'react';
import { CheckCircle2, Trash2, X, XCircle } from 'lucide-react';
import { Consultation, ToastMessage } from '@/types/clinic';

/* Cancel Consultation Modal */
interface CancelModalProps {
  consultation: Consultation | null;
  onClose: () => void;
  onConfirmCancel: (consultation: Consultation, reason: string) => Promise<void>;
}

export const CancelConsultationModal: React.FC<CancelModalProps> = ({
  consultation,
  onClose,
  onConfirmCancel,
}) => {
  const [reason, setReason] = useState('Solicitação do paciente');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!consultation) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onConfirmCancel(consultation, reason);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao cancelar consulta.');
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
            className="w-8 h-8 rounded-full flex items-center justify-center text-outline hover:bg-surface-container cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 flex flex-col gap-3">
          {error && (
            <div className="p-2.5 rounded-lg bg-error-container text-on-error-container text-xs font-medium">
              {error}
            </div>
          )}
          <p className="text-xs text-on-surface-variant leading-relaxed">
            O status da consulta de{' '}
            <strong className="text-on-surface">{consultation.patientName}</strong> ({consultation.time}) será alterado para{' '}
            <strong className="text-error">Cancelada</strong>.
          </p>
          <textarea
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Motivo do cancelamento"
            className="w-full px-3 py-2 bg-surface-container-low rounded-lg text-xs outline-none resize-none"
          />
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
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-error text-on-error text-xs font-semibold cursor-pointer"
            >
              {saving ? 'Cancelando...' : 'Confirmar Cancelamento'}
            </button>
          </div>
        </div>
      </form>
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
      setError(err instanceof Error ? err.message : 'Erro ao excluir consulta.');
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
              className="px-4 py-2 rounded-lg bg-error text-on-error text-xs font-semibold cursor-pointer"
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
