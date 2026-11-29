'use client';

import React from 'react';
import {
  CalendarDays,
  LayoutGrid,
  LogOut,
  PlusCircle,
  Settings,
  Stethoscope,
  Users,
  X,
} from 'lucide-react';
import { NavSection } from '@/types/clinic';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  onOpenNewAppointment: () => void;
  clinicName: string;
  clinicStatus: 'Aberta' | 'Plantão' | 'Fechada';
  onCycleClinicStatus: () => void;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid },
  { id: 'agendamentos', label: 'Agendamentos', icon: CalendarDays },
  { id: 'pacientes', label: 'Pacientes', icon: Users },
  { id: 'medicos', label: 'Médicos & Especialistas', icon: Stethoscope },
  { id: 'configuracoes', label: 'Configurações', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onSelectSection,
  onOpenNewAppointment,
  clinicName,
  clinicStatus,
  onCycleClinicStatus,
  onLogout,
  mobileOpen,
  onCloseMobile,
}) => {
  const statusTone =
    clinicStatus === 'Aberta'
      ? 'text-tertiary bg-surface-container-lowest'
      : clinicStatus === 'Plantão'
      ? 'text-secondary bg-surface-container-lowest'
      : 'text-error bg-error-container';

  const content = (
    <aside className="h-full w-72 bg-surface-container-lowest shadow-[0_1px_8px_rgba(0,0,0,0.04)] flex flex-col justify-between py-4 select-none">
      <div className="flex flex-col">
        {/* Brand Header */}
        <div className="px-4 flex items-center justify-between pb-4">
          <button
            type="button"
            onClick={() => {
              onSelectSection('dashboard');
              onCloseMobile();
            }}
            className="flex items-center gap-2.5 text-left cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary to-primary-container flex items-center justify-center shadow-sm shrink-0">
              <svg className="w-5 h-5 text-white" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <rect x="3" y="4" width="18" height="17" rx="3" stroke="currentColor" strokeWidth="2" />
                <path d="M8 2v4M16 2v4M3 9h18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                <path d="M12 12v6M9 15h6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </div>
            <div className="flex flex-col">
              <span className="font-display text-[18px] leading-[22px] font-bold text-primary tracking-tight whitespace-nowrap">
                MediAgenda
              </span>
              <span className="text-[11px] leading-[14px] font-semibold text-on-surface-variant tracking-wider uppercase whitespace-nowrap">
                Gestão Clínica
              </span>
            </div>
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Fechar menu"
            className="lg:hidden p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Clinic Status Bar */}
        <div className="px-4 pb-2">
          <button
            type="button"
            onClick={onCycleClinicStatus}
            title="Clique para alternar o status da clínica"
            className="w-full flex items-center justify-between bg-surface-container-low hover:bg-surface-container px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer"
          >
            <span className="text-[11px] font-semibold text-on-surface truncate">
              {clinicName}
            </span>
            <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md shadow-xs shrink-0 ${statusTone}`}>
              {clinicStatus}
            </span>
          </button>
        </div>

        {/* Primary CTA */}
        <div className="px-4 my-2">
          <button
            type="button"
            onClick={() => {
              onOpenNewAppointment();
              onCloseMobile();
            }}
            className="w-full flex items-center justify-center gap-2 bg-primary-container hover:bg-primary text-on-primary font-semibold text-[14px] py-2.5 rounded-lg shadow-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <PlusCircle className="w-[18px] h-[18px] shrink-0" />
            <span>Novo Agendamento</span>
          </button>
        </div>

        {/* Menu Header */}
        <div className="px-4 pt-2">
          <p className="text-[11px] font-semibold text-outline tracking-wider px-2 mb-1.5">
            Menu Principal
          </p>
        </div>

        {/* Navigation Links */}
        <nav className="flex flex-col gap-1 px-2" aria-label="Menu Principal">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  onSelectSection(item.id);
                  onCloseMobile();
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-surface-container text-primary font-semibold text-[13px]'
                    : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface font-medium text-[13px]'
                }`}
              >
                <Icon className="w-[19px] h-[19px] shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Logout & Support */}
      <div className="px-4 pt-2 flex flex-col gap-2">
        <div className="p-2.5 bg-surface-container-low rounded-lg flex items-center justify-between">
          <div className="flex flex-col">
            <span className="text-[11px] font-semibold text-on-surface">Suporte Técnico</span>
            <span className="text-[12px] text-on-surface-variant tabular-nums">Ramal 402</span>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-surface-container-lowest hover:bg-error-container text-error text-[11px] font-semibold transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sair</span>
          </button>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden lg:block fixed left-0 top-0 h-full z-40">{content}</div>

      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-on-background/40 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
};
