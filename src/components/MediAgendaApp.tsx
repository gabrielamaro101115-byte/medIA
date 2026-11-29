'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { CLINIC_UNITS, INITIAL_DOCTORS } from '@/data/mockClinicData';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabaseClient';
import {
  createConsultationInSupabase,
  deleteConsultationInSupabase,
  listConsultationsFromSupabase,
  seedSampleConsultationsInSupabase,
  updateConsultationInSupabase,
} from '@/services/consultationsService';
import {
  AuthSession,
  ClinicUnitId,
  Consultation,
  ConsultationStatus,
  Doctor,
  DoctorStatus,
  NavSection,
  ToastMessage,
} from '@/types/clinic';
import { LoginScreen } from '@/components/LoginScreen';
import { Sidebar } from '@/components/Sidebar';
import { Header } from '@/components/Header';
import { DashboardView } from '@/components/DashboardView';
import { ConsultationFormModal } from '@/components/ConsultationFormModal';
import {
  CancelConsultationModal,
  DeleteConsultationModal,
  ToastStack,
} from '@/components/ConfirmActionModal';
import {
  AppointmentsScheduleSection,
  DoctorsSection,
  PatientsSection,
  SettingsSection,
} from '@/components/SecondarySections';

function mapUserToSession(user: User): AuthSession {
  const email = user.email || 'usuario@mediagenda.com.br';
  const metadata = (user.user_metadata || {}) as Record<string, unknown>;
  const fullName =
    typeof metadata.full_name === 'string' && metadata.full_name.trim()
      ? metadata.full_name.trim()
      : email.split('@')[0];
  const role =
    typeof metadata.role === 'string' && metadata.role.trim()
      ? metadata.role.trim()
      : 'Gestão Clínica';
  const crm =
    typeof metadata.crm === 'string' && metadata.crm.trim() ? metadata.crm.trim() : 'MediAgenda';

  return {
    id: user.id,
    email,
    name: fullName,
    role,
    crm,
  };
}

export const MediAgendaApp: React.FC = () => {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [hydrated, setHydrated] = useState(() => !isSupabaseConfigured());

  const [consultations, setConsultations] = useState<Consultation[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [busyConsultationId, setBusyConsultationId] = useState<string | null>(null);
  const [dbError, setDbError] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const [doctors, setDoctors] = useState<Doctor[]>(INITIAL_DOCTORS);
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [activeUnitId, setActiveUnitId] = useState<ClinicUnitId>('unidade-principal');
  const [clinicName, setClinicName] = useState('Clínica Santa Maria');
  const [clinicStatus, setClinicStatus] = useState<'Aberta' | 'Plantão' | 'Fechada'>('Aberta');
  const [globalSearch, setGlobalSearch] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editingConsultation, setEditingConsultation] = useState<Consultation | null>(null);
  const [prefillTime, setPrefillTime] = useState<string | undefined>(undefined);
  const [prefillDoctorName, setPrefillDoctorName] = useState<string | undefined>(undefined);
  const [cancelTarget, setCancelTarget] = useState<Consultation | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Consultation | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback(
    (
      title: string,
      description?: string,
      variant: ToastMessage['variant'] = 'success'
    ) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, title, description, variant }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const loadConsultations = useCallback(async () => {
    setLoadingData(true);
    setDbError(null);
    try {
      const list = await listConsultationsFromSupabase();
      setConsultations(list);
    } catch (err) {
      setDbError(
        err instanceof Error ? err.message : 'Erro ao carregar consultas do Supabase.'
      );
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      return;
    }

    const supabase = getSupabaseClient();

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (data.session?.user) {
          setSession(mapUserToSession(data.session.user));
          void loadConsultations();
        }
      })
      .finally(() => {
        setHydrated(true);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (nextSession?.user) {
        setSession(mapUserToSession(nextSession.user));
        if (event === 'SIGNED_IN') {
          void loadConsultations();
        }
      } else {
        setSession(null);
        setConsultations([]);
        setDbError(null);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [loadConsultations]);

  const handleLogout = async () => {
    try {
      if (isSupabaseConfigured()) {
        const { error } = await getSupabaseClient().auth.signOut();
        if (error) {
          pushToast('Erro ao encerrar sessão', error.message, 'error');
          return;
        }
      }
      setSession(null);
      setConsultations([]);
      setActiveSection('dashboard');
    } catch (err) {
      pushToast(
        'Erro ao encerrar sessão',
        err instanceof Error ? err.message : 'Tente novamente.',
        'error'
      );
    }
  };

  const handleOpenCreate = (time?: string, doctorName?: string) => {
    setEditingConsultation(null);
    setPrefillTime(time);
    setPrefillDoctorName(doctorName);
    setFormOpen(true);
  };

  const handleOpenEdit = (consultation: Consultation) => {
    setEditingConsultation(consultation);
    setPrefillTime(undefined);
    setPrefillDoctorName(undefined);
    setFormOpen(true);
  };

  const handleSaveConsultation = async (
    payload: Omit<Consultation, 'id'>,
    existingId?: string
  ) => {
    if (existingId) {
      const updated = await updateConsultationInSupabase(existingId, payload);
      setConsultations((prev) => prev.map((c) => (c.id === existingId ? updated : c)));
      pushToast('Consulta atualizada', `${updated.patientName} · ${updated.time}`);
    } else {
      const created = await createConsultationInSupabase(payload);
      setConsultations((prev) =>
        [...prev, created].sort((a, b) => {
          const cmpDate = a.date.localeCompare(b.date);
          return cmpDate !== 0 ? cmpDate : a.time.localeCompare(b.time);
        })
      );
      pushToast('Consulta agendada', `${created.patientName} · ${created.time}`);
    }
  };

  const handleQuickStatus = async (
    consultation: Consultation,
    nextStatus: ConsultationStatus
  ) => {
    setBusyConsultationId(consultation.id);
    try {
      const updated = await updateConsultationInSupabase(consultation.id, {
        status: nextStatus,
      });
      setConsultations((prev) => prev.map((c) => (c.id === consultation.id ? updated : c)));
      pushToast(`Status alterado para ${nextStatus}`, consultation.patientName, 'success');
    } catch (err) {
      pushToast(
        'Erro ao atualizar status',
        err instanceof Error ? err.message : 'Tente novamente.',
        'error'
      );
    } finally {
      setBusyConsultationId(null);
    }
  };

  const handleConfirmCancel = async (consultation: Consultation, reason: string) => {
    const updated = await updateConsultationInSupabase(consultation.id, {
      status: 'Cancelada',
      cancelReason: reason,
    });
    setConsultations((prev) => prev.map((c) => (c.id === consultation.id ? updated : c)));
    pushToast('Consulta cancelada', `${consultation.patientName} · ${consultation.time}`);
  };

  const handleConfirmDelete = async (consultation: Consultation) => {
    await deleteConsultationInSupabase(consultation.id);
    setConsultations((prev) => prev.filter((c) => c.id !== consultation.id));
    pushToast('Consulta excluída', `${consultation.patientName} removida da agenda.`);
  };

  const handleSeedSamples = async () => {
    setSeeding(true);
    setDbError(null);
    try {
      const created = await seedSampleConsultationsInSupabase();
      setConsultations(created);
      pushToast('Agenda de exemplo carregada', `${created.length} consultas salvas no Supabase.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao inserir consultas de exemplo.';
      setDbError(msg);
      pushToast('Erro ao carregar exemplos', msg, 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handleExportCsv = (filtered: Consultation[]) => {
    const header = [
      'Paciente',
      'Telefone',
      'Especialidade',
      'Medico',
      'Data',
      'Horario',
      'Status',
    ];
    const rows = filtered.map((c) => [
      `"${c.patientName}"`,
      `"${c.phone}"`,
      `"${c.specialty}"`,
      `"${c.doctorName}"`,
      c.date,
      c.time,
      c.status,
    ]);
    const csv = [header.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `mediagenda-consultas-${activeUnitId}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    pushToast('Exportação concluída', `${filtered.length} consultas exportadas em CSV.`);
  };

  const activeUnit = useMemo(
    () => CLINIC_UNITS.find((u) => u.id === activeUnitId) || CLINIC_UNITS[0],
    [activeUnitId]
  );

  const pendingCount = useMemo(
    () =>
      consultations.filter(
        (c) => c.unitId === activeUnitId && c.status === 'Agendada'
      ).length,
    [consultations, activeUnitId]
  );

  if (!hydrated) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-sm font-semibold text-primary">Carregando MediAgenda...</div>
      </div>
    );
  }

  if (!session) {
    return <LoginScreen />;
  }

  return (
    <div className="min-h-screen bg-background text-on-surface">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onOpenNewAppointment={() => handleOpenCreate()}
        clinicName={clinicName}
        clinicStatus={clinicStatus}
        onCycleClinicStatus={() => {
          const order: ('Aberta' | 'Plantão' | 'Fechada')[] = ['Aberta', 'Plantão', 'Fechada'];
          const next = order[(order.indexOf(clinicStatus) + 1) % order.length];
          setClinicStatus(next);
          pushToast(`Clínica marcada como ${next}`);
        }}
        onLogout={handleLogout}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="lg:pl-72 flex flex-col min-h-screen">
        <Header
          searchQuery={globalSearch}
          onSearchChange={setGlobalSearch}
          activeUnitId={activeUnitId}
          onChangeUnit={setActiveUnitId}
          session={session}
          onLogout={handleLogout}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          pendingCount={pendingCount}
        />

        <main className="w-full pt-16 flex-1 px-4 sm:px-6 pb-8 bg-background">
          {dbError && (
            <div className="mt-4 p-4 rounded-xl bg-error-container text-on-error-container flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs font-medium">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{dbError}</span>
              </div>
              <button
                type="button"
                onClick={() => void loadConsultations()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container-lowest text-on-surface text-xs font-semibold cursor-pointer self-start sm:self-auto shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Tentar novamente</span>
              </button>
            </div>
          )}

          {activeSection === 'dashboard' && (
            <DashboardView
              unit={activeUnit}
              consultations={consultations}
              doctors={doctors}
              globalSearch={globalSearch}
              loadingData={loadingData}
              busyConsultationId={busyConsultationId}
              seeding={seeding}
              onSeedSamples={handleSeedSamples}
              onOpenCreate={handleOpenCreate}
              onOpenEdit={handleOpenEdit}
              onQuickStatus={handleQuickStatus}
              onRequestCancel={(c) => setCancelTarget(c)}
              onRequestDelete={(c) => setDeleteTarget(c)}
              onExportCsv={handleExportCsv}
            />
          )}

          {activeSection === 'agendamentos' && (
            <AppointmentsScheduleSection
              consultations={consultations}
              doctors={doctors}
              activeUnitId={activeUnitId}
              onOpenCreate={handleOpenCreate}
              onOpenEdit={handleOpenEdit}
            />
          )}

          {activeSection === 'pacientes' && (
            <PatientsSection
              consultations={consultations}
              onOpenCreate={() => handleOpenCreate()}
              onOpenEdit={handleOpenEdit}
            />
          )}

          {activeSection === 'medicos' && (
            <DoctorsSection
              doctors={doctors}
              consultations={consultations}
              onChangeDoctorStatus={(docId, status: DoctorStatus) => {
                setDoctors((prev) =>
                  prev.map((d) => (d.id === docId ? { ...d, status } : d))
                );
                pushToast(`Status atualizado para ${status}`);
              }}
              onOpenCreate={handleOpenCreate}
            />
          )}

          {activeSection === 'configuracoes' && (
            <SettingsSection
              clinicName={clinicName}
              clinicStatus={clinicStatus}
              activeUnitId={activeUnitId}
              onSaveSettings={(name, status, unitId) => {
                setClinicName(name);
                setClinicStatus(status);
                setActiveUnitId(unitId);
                pushToast('Configurações salvas');
              }}
            />
          )}
        </main>
      </div>

      <ConsultationFormModal
        isOpen={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingConsultation(null);
        }}
        editingConsultation={editingConsultation}
        existingConsultations={consultations}
        doctors={doctors}
        activeUnitId={activeUnitId}
        prefillTime={prefillTime}
        prefillDoctorName={prefillDoctorName}
        onSave={handleSaveConsultation}
      />

      <CancelConsultationModal
        consultation={cancelTarget}
        onClose={() => setCancelTarget(null)}
        onConfirmCancel={handleConfirmCancel}
      />

      <DeleteConsultationModal
        consultation={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirmDelete={handleConfirmDelete}
      />

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
};
