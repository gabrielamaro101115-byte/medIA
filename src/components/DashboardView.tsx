'use client';

import React, { useMemo, useState } from 'react';
import Image from 'next/image';
import {
  Activity,
  CalendarClock,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  Edit3,
  Eye,
  List,
  Phone,
  Play,
  PlusCircle,
  Search,
  Stethoscope,
  Trash2,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { SPECIALTIES } from '@/data/mockClinicData';
import {
  canCancelConsultation,
  canCompleteConsultation,
  canConfirmConsultation,
  canEditConsultation,
  canStartConsultation,
} from '@/lib/consultationValidation';
import { getTodayIso, getTomorrowIso } from '@/lib/dateUtils';
import { ClinicUnit, Consultation, ConsultationStatus, Doctor } from '@/types/clinic';

type StatusFilter = 'Todos' | ConsultationStatus;
type PeriodFilter = 'hoje' | 'amanha' | 'todas';

interface DashboardViewProps {
  unit: ClinicUnit;
  consultations: Consultation[];
  doctors: Doctor[];
  globalSearch: string;
  loadingData: boolean;
  busyConsultationId: string | null;
  seeding: boolean;
  onSeedSamples: () => Promise<void>;
  onOpenCreate: (prefillTime?: string, prefillDoctorName?: string) => void;
  onOpenEdit: (consultation: Consultation) => void;
  onOpenDetails: (consultation: Consultation) => void;
  onConfirmConsultation: (consultation: Consultation) => Promise<void>;
  onStartConsultation: (consultation: Consultation) => Promise<void>;
  onRequestComplete: (consultation: Consultation) => void;
  onRequestCancel: (consultation: Consultation) => void;
  onRequestDelete: (consultation: Consultation) => void;
  onExportCsv: (filtered: Consultation[]) => void;
}

const PAGE_SIZE = 6;

const STATUS_BADGE: Record<
  ConsultationStatus,
  { bg: string; dot: string; pulse?: boolean }
> = {
  Agendada: { bg: 'bg-surface-container text-secondary', dot: 'bg-secondary' },
  Confirmada: { bg: 'bg-surface-container-high text-primary', dot: 'bg-primary' },
  'Em Andamento': {
    bg: 'bg-primary-container text-on-primary shadow-xs ring-2 ring-primary-fixed',
    dot: 'bg-tertiary-fixed',
    pulse: true,
  },
  Concluída: { bg: 'bg-tertiary-fixed/50 text-tertiary', dot: 'bg-tertiary' },
  Cancelada: { bg: 'bg-error-container text-error', dot: 'bg-error' },
};

function formatDateBr(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatTimeOnly(iso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  unit,
  consultations,
  doctors,
  globalSearch,
  loadingData,
  busyConsultationId,
  seeding,
  onSeedSamples,
  onOpenCreate,
  onOpenEdit,
  onOpenDetails,
  onConfirmConsultation,
  onStartConsultation,
  onRequestComplete,
  onRequestCancel,
  onRequestDelete,
  onExportCsv,
}) => {
  const [period, setPeriod] = useState<PeriodFilter>('todas');
  const [localSearch, setLocalSearch] = useState('');
  const [specialtyFilter, setSpecialtyFilter] = useState('todas');
  const [doctorFilter, setDoctorFilter] = useState('todos');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('Todos');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [page, setPage] = useState(1);

  const todayIso = useMemo(() => getTodayIso(), []);
  const tomorrowIso = useMemo(() => getTomorrowIso(), []);

  const unitConsultations = useMemo(() => {
    return consultations.filter((c) => c.unitId === unit.id);
  }, [consultations, unit.id]);

  const periodConsultations = useMemo(() => {
    if (period === 'hoje') return unitConsultations.filter((c) => c.date === todayIso);
    if (period === 'amanha') return unitConsultations.filter((c) => c.date === tomorrowIso);
    return unitConsultations;
  }, [unitConsultations, period, todayIso, tomorrowIso]);

  const counts = useMemo(() => {
    const total = periodConsultations.length;
    const agendadas = periodConsultations.filter((c) => c.status === 'Agendada').length;
    const confirmadas = periodConsultations.filter((c) => c.status === 'Confirmada').length;
    const emAndamento = periodConsultations.filter((c) => c.status === 'Em Andamento').length;
    const concluidas = periodConsultations.filter((c) => c.status === 'Concluída').length;
    const canceladas = periodConsultations.filter((c) => c.status === 'Cancelada').length;
    return { total, agendadas, confirmadas, emAndamento, concluidas, canceladas };
  }, [periodConsultations]);

  const filtered = useMemo(() => {
    const q = (localSearch || globalSearch).trim().toLowerCase();
    return periodConsultations.filter((c) => {
      if (specialtyFilter !== 'todas' && c.specialty !== specialtyFilter) return false;
      if (doctorFilter !== 'todos' && c.doctorName !== doctorFilter) return false;
      if (statusFilter !== 'Todos' && c.status !== statusFilter) return false;
      if (q) {
        const hay = `${c.patientName} ${c.phone} ${c.doctorName} ${c.specialty} ${c.insurance} ${c.date} ${c.time}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [periodConsultations, specialtyFilter, doctorFilter, statusFilter, localSearch, globalSearch]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  const occupancyPct = useMemo(() => {
    const active = periodConsultations.filter((c) => c.status !== 'Cancelada').length;
    return Math.min(98, Math.max(25, Math.round((active / 12) * 100)));
  }, [periodConsultations]);

  const confirmRate = counts.total > 0 ? Math.round((counts.confirmadas / counts.total) * 100) : 0;
  const cancelRate = counts.total > 0 ? Math.round((counts.canceladas / counts.total) * 100) : 0;

  return (
    <div className="flex flex-col w-full gap-6 pb-12">
      {/* Top Banner & Quick Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-2">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1 text-[11px] font-semibold">
            <span className="text-primary">Central em Tempo Real</span>
            <span className="text-outline" aria-hidden="true">·</span>
            <span className="text-on-surface-variant">{unit.name}</span>
          </div>
          <h1 className="font-display text-2xl sm:text-[30px] leading-tight font-bold text-on-surface tracking-tight">
            Painel de Agendamentos
          </h1>
          <p className="text-sm text-on-surface-variant mt-0.5">
            Gerencie consultas médicas, atendimentos em andamento, conclusões e remarcações com{' '}
            <span className="text-primary font-semibold tabular-nums">
              {counts.total} registros
            </span>{' '}
            no período selecionado.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex p-1 bg-surface-container-low rounded-xl shadow-xs">
            {(
              [
                { id: 'todas', label: 'Todas' },
                { id: 'hoje', label: 'Hoje' },
                { id: 'amanha', label: 'Amanhã' },
              ] as { id: PeriodFilter; label: string }[]
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setPeriod(p.id);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
                  period === p.id
                    ? 'bg-surface-container-lowest text-primary shadow-xs font-semibold'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onExportCsv(filtered)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-surface-container-low hover:bg-surface-container text-on-surface text-xs font-semibold transition-colors shadow-xs cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-on-surface-variant" />
            <span>Exportar CSV</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenCreate()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary-container hover:bg-primary text-on-primary text-xs sm:text-[13px] font-semibold transition-all shadow-sm hover:shadow-md cursor-pointer whitespace-nowrap"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Nova Consulta</span>
          </button>
        </div>
      </div>

      {/* 5 Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        <div className="bg-surface-container-lowest p-4 rounded-xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-on-surface-variant">Total / Agendadas</span>
            <div className="w-9 h-9 rounded-lg bg-surface-container-high text-primary flex items-center justify-center">
              <CalendarClock className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-display text-[30px] leading-none font-bold text-on-surface tabular-nums">
              {counts.total}
            </span>
            <span className="text-xs text-on-surface-variant tabular-nums">
              ({counts.agendadas} agend.)
            </span>
          </div>
          <div className="mt-3 flex items-center gap-1.5 text-[11px] text-tertiary">
            <TrendingUp className="w-3.5 h-3.5" />
            <span className="font-semibold">Agenda ativa</span>
            <span className="text-on-surface-variant">na unidade</span>
          </div>
        </div>

        <div className="bg-surface-container-lowest p-4 rounded-xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-on-surface-variant">Confirmadas</span>
            <div className="w-9 h-9 rounded-lg bg-surface-container-high text-primary flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-display text-[30px] leading-none font-bold text-primary tabular-nums">
              {counts.confirmadas}
            </span>
            <span className="text-xs text-on-surface-variant tabular-nums">
              ({confirmRate}%)
            </span>
          </div>
          <div className="mt-3 text-[11px] text-on-surface-variant">
            Prontas para iniciar
          </div>
        </div>

        <div className="bg-surface-container-lowest p-4 rounded-xl shadow-xs ring-1 ring-primary-container/25">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-primary">Em Andamento</span>
            <div className="w-9 h-9 rounded-lg bg-primary-container text-on-primary flex items-center justify-center">
              <Activity className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-display text-[30px] leading-none font-bold text-primary tabular-nums">
              {counts.emAndamento}
            </span>
            <span className="text-xs text-on-surface-variant">em consultório</span>
          </div>
          <div className="mt-3 flex items-center justify-between text-[11px]">
            <span className="inline-flex items-center gap-1.5 text-primary font-semibold">
              <span className="w-2 h-2 rounded-full bg-primary-container animate-pulse" />
              Atendimento ativo
            </span>
            {counts.emAndamento > 0 && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('Em Andamento');
                  setPage(1);
                }}
                className="text-primary font-semibold hover:underline cursor-pointer"
              >
                Filtrar
              </button>
            )}
          </div>
        </div>

        <div className="bg-surface-container-lowest p-4 rounded-xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-on-surface-variant">Concluídas</span>
            <div className="w-9 h-9 rounded-lg bg-tertiary-fixed/50 text-tertiary flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-display text-[30px] leading-none font-bold text-tertiary tabular-nums">
              {counts.concluidas}
            </span>
            <span className="text-xs text-on-surface-variant">finalizadas</span>
          </div>
          <div className="mt-3 text-[11px] text-tertiary font-medium">
            Atendimento realizado
          </div>
        </div>

        <div className="bg-surface-container-lowest p-4 rounded-xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-on-surface-variant">Canceladas</span>
            <div className="w-9 h-9 rounded-lg bg-error-container text-error flex items-center justify-center">
              <XCircle className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-display text-[30px] leading-none font-bold text-error tabular-nums">
              {counts.canceladas}
            </span>
            <span className="text-xs text-on-surface-variant tabular-nums">
              ({cancelRate}% do total)
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between text-[11px]">
            <span className="text-on-surface-variant">Horários liberados</span>
            <button
              type="button"
              onClick={() => {
                setStatusFilter('Cancelada');
                setPage(1);
              }}
              className="text-primary font-semibold hover:underline cursor-pointer"
            >
              Ver canceladas
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Layout: 9-Cols Agenda + 3-Cols Clinic Widgets */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-9 flex flex-col gap-4 min-w-0">
          {/* Filters Bar */}
          <div className="bg-surface-container-lowest p-4 rounded-xl shadow-xs flex flex-col gap-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
              <div className="md:col-span-5 relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-outline pointer-events-none" />
                <input
                  type="text"
                  value={localSearch}
                  onChange={(e) => {
                    setLocalSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Buscar por paciente, telefone ou médico..."
                  className="w-full pl-9 pr-3 py-2 bg-surface-container-low rounded-lg text-on-surface placeholder:text-outline text-[13px] outline-none focus:bg-surface-container transition-colors"
                />
              </div>

              <div className="md:col-span-4 relative">
                <select
                  aria-label="Filtrar por Especialidade"
                  value={specialtyFilter}
                  onChange={(e) => {
                    setSpecialtyFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full appearance-none bg-surface-container-low text-on-surface text-[13px] py-2 pl-3 pr-8 rounded-lg outline-none cursor-pointer hover:bg-surface-container transition-colors"
                >
                  <option value="todas">Todas as Especialidades</option>
                  {SPECIALTIES.map((sp) => (
                    <option key={sp} value={sp}>
                      {sp}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-outline" />
              </div>

              <div className="md:col-span-3 relative">
                <select
                  aria-label="Filtrar por Médico"
                  value={doctorFilter}
                  onChange={(e) => {
                    setDoctorFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full appearance-none bg-surface-container-low text-on-surface text-[13px] py-2 pl-3 pr-8 rounded-lg outline-none cursor-pointer hover:bg-surface-container transition-colors"
                >
                  <option value="todos">Todos os Médicos</option>
                  {doctors.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-outline" />
              </div>
            </div>

            {/* Status Filters & Mode Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'Todos', label: `Todos (${counts.total})` },
                    { id: 'Agendada', label: `Agendada (${counts.agendadas})` },
                    { id: 'Confirmada', label: `Confirmada (${counts.confirmadas})` },
                    { id: 'Em Andamento', label: `Em Andamento (${counts.emAndamento})` },
                    { id: 'Concluída', label: `Concluída (${counts.concluidas})` },
                    { id: 'Cancelada', label: `Cancelada (${counts.canceladas})` },
                  ] as { id: StatusFilter; label: string }[]
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => {
                      setStatusFilter(pill.id);
                      setPage(1);
                    }}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                      statusFilter === pill.id
                        ? 'bg-primary-container text-on-primary shadow-xs'
                        : 'bg-surface-container-low text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>

              <div className="hidden sm:flex items-center gap-1 bg-surface-container-low p-1 rounded-lg">
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  title="Exibição em Tabela"
                  className={`p-1.5 rounded transition-colors cursor-pointer ${
                    viewMode === 'table'
                      ? 'bg-surface-container-lowest text-primary shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <List className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  title="Exibição em Cards"
                  className={`p-1.5 rounded transition-colors cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-surface-container-lowest text-primary shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <CalendarRange className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Loading / Empty State */}
          {loadingData ? (
            <div className="bg-surface-container-lowest rounded-xl shadow-xs py-12 px-6 text-center flex flex-col items-center gap-2">
              <p className="text-sm font-semibold text-primary">
                Sincronizando consultas em tempo real com o Cloud Firestore...
              </p>
              <p className="text-xs text-on-surface-variant">
                Aguarde enquanto carregamos a agenda da unidade.
              </p>
            </div>
          ) : paginated.length === 0 ? (
            <div className="bg-surface-container-lowest rounded-xl shadow-xs py-12 px-6 text-center flex flex-col items-center gap-2.5">
              <p className="text-sm font-semibold text-on-surface">
                {consultations.length === 0
                  ? 'Nenhuma consulta cadastrada no Cloud Firestore'
                  : 'Nenhuma consulta encontrada para os filtros selecionados'}
              </p>
              <p className="text-xs text-on-surface-variant">
                {consultations.length === 0
                  ? 'Cadastre a primeira consulta médica ou carregue uma agenda de exemplo no Firestore.'
                  : 'Limpe os filtros ou cadastre um novo agendamento médico.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 mt-2">
                {consultations.length === 0 ? (
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={() => void onSeedSamples()}
                    className="px-3.5 py-2 rounded-lg bg-surface-container-low hover:bg-surface-container text-primary text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {seeding ? 'Carregando exemplos...' : 'Carregar agenda de exemplo'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setLocalSearch('');
                      setSpecialtyFilter('todas');
                      setDoctorFilter('todos');
                      setStatusFilter('Todos');
                    }}
                    className="px-3.5 py-2 rounded-lg bg-surface-container-low hover:bg-surface-container text-primary text-xs font-semibold cursor-pointer"
                  >
                    Limpar filtros
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOpenCreate()}
                  className="px-3.5 py-2 rounded-lg bg-primary-container hover:bg-primary text-on-primary text-xs font-semibold cursor-pointer"
                >
                  + Nova Consulta
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Desktop & Tablet Table View */}
              {viewMode === 'table' && (
                <div className="hidden sm:flex bg-surface-container-lowest rounded-xl shadow-xs overflow-hidden flex-col">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-surface-container-low/60 text-on-surface-variant text-[11px] font-semibold tracking-wider uppercase">
                          <th className="py-3 px-4">Data & Horário</th>
                          <th className="py-3 px-4">Paciente & Telefone</th>
                          <th className="py-3 px-4">Especialidade & Médico</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Fluxo & Ações</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-surface-container-low text-[13px]">
                        {paginated.map((c) => {
                          const badge = STATUS_BADGE[c.status];
                          const isCancelled = c.status === 'Cancelada';
                          const isInProgress = c.status === 'Em Andamento';
                          const startedTime = formatTimeOnly(c.startedAt);
                          const completedTime = formatTimeOnly(c.completedAt);
                          const isBusy = busyConsultationId === c.id;

                          return (
                            <tr
                              key={c.id}
                              className={`transition-colors ${
                                isInProgress
                                  ? 'bg-primary-fixed/15 hover:bg-primary-fixed/25'
                                  : isCancelled
                                  ? 'opacity-75 hover:bg-surface-container-low/40'
                                  : 'hover:bg-surface-container-low/50'
                              }`}
                            >
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <div className="flex flex-col">
                                  <span
                                    className={`font-display text-[16px] font-bold tabular-nums ${
                                      isCancelled ? 'text-outline line-through' : 'text-primary'
                                    }`}
                                  >
                                    {c.time}
                                  </span>
                                  <span className="text-[11px] text-on-surface-variant tabular-nums">
                                    {formatDateBr(c.date)} · {c.type}
                                  </span>
                                  {startedTime && (
                                    <span className="text-[10px] text-primary font-semibold tabular-nums mt-0.5">
                                      Início {startedTime}
                                      {completedTime ? ` · Fim ${completedTime}` : ''}
                                    </span>
                                  )}
                                </div>
                              </td>

                              <td className="py-3.5 px-4">
                                <div className="flex items-center gap-3">
                                  <div className="w-9 h-9 rounded-full bg-primary-fixed text-on-primary-fixed-variant flex items-center justify-center font-bold text-xs shrink-0">
                                    {getInitials(c.patientName)}
                                  </div>
                                  <div className="flex flex-col min-w-0">
                                    <span
                                      className={`text-[14px] font-semibold truncate ${
                                        isCancelled ? 'text-outline line-through' : 'text-on-surface'
                                      }`}
                                    >
                                      {c.patientName}
                                    </span>
                                    <span className="text-[12px] text-on-surface-variant flex items-center gap-1 tabular-nums">
                                      <Phone className="w-3 h-3 text-primary" />
                                      <span>{c.phone}</span>
                                    </span>
                                    {isCancelled && c.cancelReason && (
                                      <span className="text-[11px] text-error truncate max-w-[210px]">
                                        Motivo: {c.cancelReason}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </td>

                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <div className="flex flex-col">
                                  <span className="text-[13px] font-semibold text-on-surface">
                                    {c.doctorName}
                                  </span>
                                  <span className="text-[11px] text-on-surface-variant">
                                    {c.specialty} · {c.room}
                                  </span>
                                </div>
                              </td>

                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${badge.bg}`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${badge.dot} ${
                                      badge.pulse ? 'animate-pulse' : ''
                                    }`}
                                  />
                                  <span>{c.status}</span>
                                </span>
                              </td>

                              <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  {canConfirmConsultation(c.status) && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => void onConfirmConsultation(c)}
                                      title="Confirmar Consulta"
                                      className="px-2.5 py-1.5 rounded-lg bg-surface-container-low hover:bg-surface-container text-primary text-xs font-semibold cursor-pointer disabled:opacity-60"
                                    >
                                      {isBusy ? 'Salvando...' : 'Confirmar'}
                                    </button>
                                  )}

                                  {canStartConsultation(c.status) && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => void onStartConsultation(c)}
                                      title="Iniciar Atendimento"
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-primary-container hover:bg-primary text-on-primary text-xs font-semibold cursor-pointer disabled:opacity-60"
                                    >
                                      <Play className="w-3 h-3" />
                                      <span>{isBusy ? 'Iniciando...' : 'Iniciar'}</span>
                                    </button>
                                  )}

                                  {canCompleteConsultation(c.status) && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => onRequestComplete(c)}
                                      title="Concluir Consulta"
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-tertiary-fixed/60 hover:bg-tertiary-fixed text-tertiary text-xs font-semibold cursor-pointer disabled:opacity-60"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>Concluir</span>
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => onOpenDetails(c)}
                                    title="Detalhes da Consulta"
                                    className="p-1.5 rounded-lg hover:bg-surface-container text-on-surface-variant hover:text-primary transition-colors cursor-pointer"
                                  >
                                    <Eye className="w-4 h-4" />
                                  </button>

                                  {canEditConsultation(c.status) && (
                                    <button
                                      type="button"
                                      onClick={() => onOpenEdit(c)}
                                      title="Editar ou Remarcar"
                                      className="p-1.5 rounded-lg hover:bg-surface-container text-primary transition-colors cursor-pointer"
                                    >
                                      <Edit3 className="w-4 h-4" />
                                    </button>
                                  )}

                                  {canCancelConsultation(c.status) && (
                                    <button
                                      type="button"
                                      onClick={() => onRequestCancel(c)}
                                      title="Cancelar Consulta"
                                      className="p-1.5 rounded-lg hover:bg-error-container/60 text-secondary hover:text-error transition-colors cursor-pointer"
                                    >
                                      <XCircle className="w-4 h-4" />
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => onRequestDelete(c)}
                                    title="Excluir Consulta"
                                    className="p-1.5 rounded-lg hover:bg-error-container text-error transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Mobile Cards (always visible on <640px, or when Grid mode selected on desktop/tablet) */}
              <div
                className={
                  viewMode === 'grid'
                    ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3'
                    : 'grid grid-cols-1 gap-3 sm:hidden'
                }
              >
                {paginated.map((c) => {
                  const badge = STATUS_BADGE[c.status];
                  const isCancelled = c.status === 'Cancelada';
                  const isInProgress = c.status === 'Em Andamento';
                  const startedTime = formatTimeOnly(c.startedAt);
                  const completedTime = formatTimeOnly(c.completedAt);
                  const isBusy = busyConsultationId === c.id;

                  return (
                    <div
                      key={c.id}
                      className={`p-4 rounded-xl shadow-xs flex flex-col gap-3 border ${
                        isInProgress
                          ? 'bg-primary-fixed/10 border-primary-container/40'
                          : 'bg-surface-container-lowest border-surface-container'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div
                            className={`font-display text-lg font-bold tabular-nums ${
                              isCancelled ? 'text-outline line-through' : 'text-primary'
                            }`}
                          >
                            {c.time}{' '}
                            <span className="text-xs font-medium text-on-surface-variant">
                              · {formatDateBr(c.date)}
                            </span>
                          </div>
                          <div
                            className={`text-sm font-bold mt-0.5 ${
                              isCancelled ? 'text-outline line-through' : 'text-on-surface'
                            }`}
                          >
                            {c.patientName}
                          </div>
                          <div className="text-xs text-on-surface-variant flex items-center gap-1 mt-0.5 tabular-nums">
                            <Phone className="w-3 h-3 text-primary" />
                            <span>{c.phone}</span>
                          </div>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${badge.bg}`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${badge.dot} ${
                              badge.pulse ? 'animate-pulse' : ''
                            }`}
                          />
                          <span>{c.status}</span>
                        </span>
                      </div>

                      <div className="text-xs text-on-surface-variant bg-surface-container-low/60 px-3 py-2 rounded-lg flex flex-col gap-0.5">
                        <div>
                          <strong className="text-on-surface">{c.specialty}</strong> · {c.doctorName}
                        </div>
                        {startedTime && (
                          <div className="text-[11px] text-primary font-semibold tabular-nums">
                            Início: {startedTime}
                            {completedTime ? ` · Término: ${completedTime}` : ''}
                          </div>
                        )}
                        {isCancelled && c.cancelReason && (
                          <div className="text-[11px] text-error">Motivo: {c.cancelReason}</div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-surface-container-low">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {canConfirmConsultation(c.status) && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void onConfirmConsultation(c)}
                              className="px-2.5 py-1 rounded-lg bg-surface-container-low text-primary text-xs font-semibold cursor-pointer disabled:opacity-60"
                            >
                              Confirmar
                            </button>
                          )}
                          {canStartConsultation(c.status) && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void onStartConsultation(c)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-primary-container text-on-primary text-xs font-semibold cursor-pointer disabled:opacity-60"
                            >
                              <Play className="w-3 h-3" />
                              <span>Iniciar</span>
                            </button>
                          )}
                          {canCompleteConsultation(c.status) && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => onRequestComplete(c)}
                              className="px-2.5 py-1 rounded-lg bg-tertiary-fixed/60 text-tertiary text-xs font-semibold cursor-pointer disabled:opacity-60"
                            >
                              Concluir
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-1 ml-auto">
                          <button
                            type="button"
                            onClick={() => onOpenDetails(c)}
                            aria-label="Ver detalhes"
                            className="p-1.5 rounded-lg bg-surface-container-low text-on-surface-variant cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {canEditConsultation(c.status) && (
                            <button
                              type="button"
                              onClick={() => onOpenEdit(c)}
                              className="px-2.5 py-1 rounded-lg bg-surface-container-low text-primary text-xs font-semibold cursor-pointer"
                            >
                              Editar
                            </button>
                          )}
                          {canCancelConsultation(c.status) && (
                            <button
                              type="button"
                              onClick={() => onRequestCancel(c)}
                              className="px-2.5 py-1 rounded-lg bg-error-container/60 text-error text-xs font-semibold cursor-pointer"
                            >
                              Cancelar
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onRequestDelete(c)}
                            aria-label="Excluir"
                            className="p-1.5 rounded-lg bg-error-container text-error cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Pagination */}
              <div className="bg-surface-container-lowest rounded-xl shadow-xs px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-2">
                <span className="text-xs text-on-surface-variant tabular-nums">
                  Mostrando{' '}
                  <strong className="text-on-surface">
                    {(safePage - 1) * PAGE_SIZE + 1} -{' '}
                    {Math.min(safePage * PAGE_SIZE, filtered.length)}
                  </strong>{' '}
                  de <strong className="text-on-surface">{filtered.length}</strong> consultas
                </span>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold ${
                      safePage <= 1
                        ? 'bg-surface-container-low text-outline cursor-not-allowed'
                        : 'bg-surface-container-low hover:bg-surface-container text-on-surface cursor-pointer'
                    }`}
                  >
                    Anterior
                  </button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPage(p)}
                      className={`w-7 h-7 rounded-md text-[11px] font-semibold tabular-nums cursor-pointer ${
                        p === safePage
                          ? 'bg-primary-container text-on-primary'
                          : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold ${
                      safePage >= totalPages
                        ? 'bg-surface-container-low text-outline cursor-not-allowed'
                        : 'bg-surface-container-low hover:bg-surface-container text-on-surface cursor-pointer'
                    }`}
                  >
                    Próxima
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Right 3 Columns: Clinic Occupancy & Active Doctors */}
        <div className="xl:col-span-3 flex flex-col gap-4">
          <div className="bg-surface-container-lowest p-4 rounded-xl shadow-xs flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-on-surface">Ocupação da Clínica</span>
              <span className="px-2 py-0.5 rounded-md bg-surface-container-high text-primary text-xs font-bold tabular-nums">
                {occupancyPct}%
              </span>
            </div>
            <div className="w-full bg-surface-container-low h-2.5 rounded-full overflow-hidden">
              <div
                className="bg-primary-container h-full rounded-full transition-all duration-300"
                style={{ width: `${occupancyPct}%` }}
              />
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="p-2.5 rounded-lg bg-surface-container-low flex flex-col">
                <span className="text-[11px] font-medium text-on-surface-variant">Consultórios</span>
                <span className="font-display text-base font-bold text-on-surface tabular-nums">
                  {unit.activeRooms} / {unit.totalRooms}
                </span>
                <span className="text-[11px] text-tertiary font-medium">Em operação</span>
              </div>
              <div className="p-2.5 rounded-lg bg-surface-container-low flex flex-col">
                <span className="text-[11px] font-medium text-on-surface-variant">Espera Média</span>
                <span className="font-display text-base font-bold text-on-surface tabular-nums">
                  {unit.avgWaitMinutes} min
                </span>
                <span className="text-[11px] text-tertiary font-medium">Dentro da meta</span>
              </div>
            </div>
          </div>

          <div className="bg-surface-container-lowest p-4 rounded-xl shadow-xs flex flex-col gap-2">
            <div className="flex items-center justify-between pb-1">
              <div className="flex items-center gap-1.5">
                <Stethoscope className="w-[18px] h-[18px] text-primary" />
                <span className="text-sm font-semibold text-on-surface">Corpo Clínico Ativo</span>
              </div>
              <span className="text-[11px] font-medium text-on-surface-variant tabular-nums">
                {doctors.length} Médicos
              </span>
            </div>

            {doctors.map((doc) => {
              const isSelected = doctorFilter === doc.name;
              const badgeCls =
                doc.status === 'Em consulta'
                  ? 'bg-surface-container text-primary'
                  : doc.status === 'Disponível'
                  ? 'bg-surface-container-high text-tertiary'
                  : 'bg-surface-container text-secondary';
              return (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => {
                    setDoctorFilter((prev) => (prev === doc.name ? 'todos' : doc.name));
                    setPage(1);
                  }}
                  className={`w-full text-left p-2.5 rounded-lg transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                    isSelected
                      ? 'bg-surface-container ring-1 ring-primary-container/40'
                      : 'bg-surface-container-low/50 hover:bg-surface-container-low'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Image
                      src={doc.avatarUrl}
                      alt={doc.name}
                      width={36}
                      height={36}
                      referrerPolicy="no-referrer"
                      className="w-9 h-9 rounded-full object-cover shrink-0 bg-primary-fixed"
                    />
                    <div className="flex flex-col min-w-0">
                      <span className="text-xs font-semibold text-on-surface truncate">
                        {doc.name}
                      </span>
                      <span className="text-[11px] text-on-surface-variant truncate">
                        {doc.specialty} · {doc.shortRoom}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold shrink-0 whitespace-nowrap ${badgeCls}`}
                  >
                    {doc.status}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
