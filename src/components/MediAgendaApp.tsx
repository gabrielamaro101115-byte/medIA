'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { AlertCircle } from 'lucide-react';
import { CLINIC_UNITS, INITIAL_DOCTORS } from '@/data/mockClinicData';
import { canEditConsultation } from '@/lib/consultationValidation';
import { auth, formatFirestoreUiError, testFirestoreConnection } from '@/lib/firebase';
import {
  cancelConsultation,
  completeConsultation,
  confirmConsultation,
  createConsultation,
  deleteConsultation,
  seedSampleConsultations,
  startConsultation,
  subscribeConsultations,
  updateConsultation,
} from '@/services/clinicFirestore';
import {
  AuthSession,
  ClinicUnitId,
  Consultation,
  Doctor,
  DoctorStatus,
  NavSection,
  ToastMessage,
} from '@/types/clinic';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { LoginScreen } from '@/components/LoginScreen';
import { Sidebar } from '@/components/Sidebar';
import { Header } from '@/components/Header';
import { DashboardView } from '@/components/DashboardView';
import { ConsultationFormModal } from '@/components/ConsultationFormModal';
import {
  CancelConsultationModal,
  CompleteConsultationModal,
  ConsultationDetailsModal,
  DeleteConsultationModal,
  ToastStack,
} from '@/components/ActionModals';
import {
  AppointmentsScheduleSection,
  DoctorsSection,
  PatientsSection,
  SettingsSection,
} from '@/components/SecondarySections';

function mapFirebaseUserToSession(user: User): AuthSession {
  const email = user.email || 'usuario@mediagenda.com.br';
  const name = user.displayName?.trim() || email.split('@')[0];

  return {
    id: user.uid,
    email,
    name,
    role: 'Gestão Clínica',
    crm: 'MediAgenda',
    photoUrl: user.photoURL || undefined,
  };
}

const MediAgendaWorkspace: React.FC = () => {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [authReady, setAuthReady] = useState(false);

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
  const [detailsTargetId, setDetailsTargetId] = useState<string | null>(null);
  const [completeTarget, setCompleteTarget] = useState<Consultation | null>(null);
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

  useEffect(() => {
    void testFirestoreConnection();

    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (user) {
        setSession(mapFirebaseUserToSession(user));
        setLoadingData(true);
      } else {
        setSession(null);
        setConsultations([]);
        setLoadingData(false);
        setDbError(null);
      }
      setAuthReady(true);
    });

    return () => {
      unsubscribeAuth();
    };
  }, []);

  // Only attach onSnapshot listener when auth is ready and user is authenticated
  useEffect(() => {
    if (!authReady || !session?.id) return;

    const unsubscribeSnapshot = subscribeConsultations(
      session.id,
      (items) => {
        setConsultations(items);
        setLoadingData(false);
        setDbError(null);
      },
      (err) => {
        setLoadingData(false);
        const msg = formatFirestoreUiError(err);
        setDbError(msg);
        pushToast('Erro de sincronização', msg, 'error');
      }
    );

    return () => {
      unsubscribeSnapshot();
    };
  }, [authReady, session?.id, pushToast]);

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setSession(null);
      setConsultations([]);
      setActiveSection('dashboard');
    } catch (err) {
      pushToast('Erro ao encerrar sessão', formatFirestoreUiError(err), 'error');
    }
  };

  const handleOpenCreate = (time?: string, doctorName?: string) => {
    setEditingConsultation(null);
    setPrefillTime(time);
    setPrefillDoctorName(doctorName);
    setFormOpen(true);
  };

  const handleOpenEdit = (consultation: Consultation) => {
    if (!canEditConsultation(consultation.status)) {
      pushToast(
        'Edição bloqueada',
        `Consultas com status "${consultation.status}" não podem ser alteradas.`,
        'error'
      );
      setDetailsTargetId(consultation.id);
      return;
    }
    setEditingConsultation(consultation);
    setPrefillTime(undefined);
    setPrefillDoctorName(undefined);
    setFormOpen(true);
  };

  const handleSaveConsultation = async (
    payload: Omit<Consultation, 'id'>,
    existing?: Consultation | null
  ) => {
    if (!session?.id) {
      throw new Error('Sessão expirada. Faça login novamente.');
    }

    if (existing) {
      await updateConsultation(session.id, existing, payload);
      pushToast('Consulta atualizada', `${payload.patientName} · ${payload.time}`);
    } else {
      await createConsultation(session.id, payload);
      pushToast('Consulta agendada', `${payload.patientName} · ${payload.time}`);
    }
  };

  const handleConfirmStatus = async (consultation: Consultation) => {
    setBusyConsultationId(consultation.id);
    try {
      await confirmConsultation(consultation);
      pushToast('Consulta confirmada', `${consultation.patientName} · ${consultation.time}`);
    } catch (err) {
      pushToast('Ação não permitida', formatFirestoreUiError(err), 'error');
    } finally {
      setBusyConsultationId(null);
    }
  };

  const handleStartAttendance = async (consultation: Consultation) => {
    setBusyConsultationId(consultation.id);
    try {
      await startConsultation(consultation);
      pushToast(
        'Atendimento iniciado',
        `${consultation.patientName} está Em Andamento.`,
        'success'
      );
    } catch (err) {
      pushToast('Ação não permitida', formatFirestoreUiError(err), 'error');
    } finally {
      setBusyConsultationId(null);
    }
  };

  const handleCompleteAttendance = async (
    consultation: Consultation,
    closingObservation?: string
  ) => {
    setBusyConsultationId(consultation.id);
    try {
      await completeConsultation(consultation, closingObservation);
      pushToast(
        'Consulta concluída',
        `${consultation.patientName} finalizada com sucesso.`,
        'success'
      );
    } catch (err) {
      const msg = formatFirestoreUiError(err);
      pushToast('Erro ao concluir consulta', msg, 'error');
      throw err;
    } finally {
      setBusyConsultationId(null);
    }
  };

  const handleConfirmCancel = async (consultation: Consultation, reason: string) => {
    setBusyConsultationId(consultation.id);
    try {
      await cancelConsultation(consultation, reason);
      pushToast(
        'Consulta cancelada',
        `${consultation.patientName} · horário de ${consultation.time} liberado.`
      );
    } catch (err) {
      const msg = formatFirestoreUiError(err);
      pushToast('Erro ao cancelar consulta', msg, 'error');
      throw err;
    } finally {
      setBusyConsultationId(null);
    }
  };

  const handleConfirmDelete = async (consultation: Consultation) => {
    await deleteConsultation(consultation.id);
    pushToast('Consulta excluída', `${consultation.patientName} removida da agenda.`);
  };

  const handleSeedSamples = async () => {
    if (!session?.id) return;
    setSeeding(true);
    setDbError(null);
    try {
      const count = await seedSampleConsultations(session.id);
      pushToast(
        'Agenda de exemplo carregada',
        `${count} consultas salvas no Cloud Firestore.`
      );
    } catch (err) {
      const msg = formatFirestoreUiError(err);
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
      'MotivoCancelamento',
    ];
    const rows = filtered.map((c) => [
      `"${c.patientName}"`,
      `"${c.phone}"`,
      `"${c.specialty}"`,
      `"${c.doctorName}"`,
      c.date,
      c.time,
      c.status,
      `"${c.cancelReason || ''}"`,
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

  const detailsTarget = useMemo(
    () => consultations.find((c) => c.id === detailsTargetId) || null,
    [consultations, detailsTargetId]
  );

  if (!authReady) {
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
            <div className="mt-4 p-4 rounded-xl bg-error-container text-on-error-container flex items-start gap-2.5 text-xs font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{dbError}</span>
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
              onOpenDetails={(c) => setDetailsTargetId(c.id)}
              onConfirmConsultation={handleConfirmStatus}
              onStartConsultation={handleStartAttendance}
              onRequestComplete={(c) => setCompleteTarget(c)}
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
              onOpenEdit={(c) => setDetailsTargetId(c.id)}
            />
          )}

          {activeSection === 'pacientes' && (
            <PatientsSection
              consultations={consultations}
              onOpenCreate={() => handleOpenCreate()}
              onOpenEdit={(c) => setDetailsTargetId(c.id)}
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
        userId={session.id}
        editingConsultation={editingConsultation}
        existingConsultations={consultations}
        doctors={doctors}
        activeUnitId={activeUnitId}
        prefillTime={prefillTime}
        prefillDoctorName={prefillDoctorName}
        onSave={handleSaveConsultation}
      />

      <ConsultationDetailsModal
        consultation={detailsTarget}
        busy={Boolean(detailsTarget && busyConsultationId === detailsTarget.id)}
        onClose={() => setDetailsTargetId(null)}
        onConfirm={handleConfirmStatus}
        onStart={handleStartAttendance}
        onRequestComplete={(c) => setCompleteTarget(c)}
        onRequestCancel={(c) => setCancelTarget(c)}
        onOpenEdit={handleOpenEdit}
      />

      <CompleteConsultationModal
        consultation={completeTarget}
        onClose={() => setCompleteTarget(null)}
        onConfirmComplete={handleCompleteAttendance}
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

export const MediAgendaApp: React.FC = () => {
  return (
    <ErrorBoundary>
      <MediAgendaWorkspace />
    </ErrorBoundary>
  );
};
