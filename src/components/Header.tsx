'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { Bell, Calendar, ChevronDown, LogOut, Menu, Search } from 'lucide-react';
import { CLINIC_UNITS } from '@/data/mockClinicData';
import { formatHeaderTodayLabel } from '@/lib/dateUtils';
import { AuthSession, ClinicUnitId } from '@/types/clinic';

interface HeaderProps {
  searchQuery: string;
  onSearchChange: (val: string) => void;
  activeUnitId: ClinicUnitId;
  onChangeUnit: (unitId: ClinicUnitId) => void;
  session: AuthSession;
  onLogout: () => void;
  onOpenMobileMenu: () => void;
  pendingCount: number;
}

export const Header: React.FC<HeaderProps> = ({
  searchQuery,
  onSearchChange,
  activeUnitId,
  onChangeUnit,
  session,
  onLogout,
  onOpenMobileMenu,
  pendingCount,
}) => {
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  return (
    <header className="fixed top-0 left-0 lg:left-72 right-0 h-16 bg-surface-container-lowest/90 backdrop-blur-xl shadow-[0_1px_8px_rgba(0,0,0,0.04)] z-30 flex items-center justify-between px-4 sm:px-6 gap-3">
      {/* Left: Mobile Menu + Search */}
      <div className="flex items-center gap-3 flex-1 max-w-xl">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Abrir menu"
          className="lg:hidden p-2 rounded-lg text-on-surface-variant hover:bg-surface-container transition-colors cursor-pointer"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="relative w-full">
          <Search className="w-[17px] h-[17px] absolute left-3 top-1/2 -translate-y-1/2 text-outline pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar paciente por nome, telefone ou médico..."
            className="w-full pl-9 pr-4 py-2 bg-surface-container-low rounded-lg text-on-surface placeholder:text-outline text-[13px] outline-none focus:ring-1 focus:ring-primary-container transition-all"
          />
        </div>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2.5 sm:gap-4 shrink-0">
        <div className="hidden xl:flex items-center gap-2 bg-surface-container-low px-3 py-1.5 rounded-lg text-on-surface-variant text-[12px] font-medium whitespace-nowrap">
          <Calendar className="w-4 h-4 text-primary" />
          <span>{formatHeaderTodayLabel()}</span>
        </div>

        <div className="relative hidden md:block">
          <select
            aria-label="Seletor de Unidade"
            value={activeUnitId}
            onChange={(e) => onChangeUnit(e.target.value as ClinicUnitId)}
            className="appearance-none bg-surface-container-low text-on-surface text-[12px] font-medium py-1.5 pl-3 pr-8 rounded-lg outline-none cursor-pointer hover:bg-surface-container transition-colors"
          >
            {CLINIC_UNITS.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
          <ChevronDown className="w-4 h-4 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-outline" />
        </div>

        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            aria-label="Notificações"
            onClick={() => setNotifOpen((p) => !p)}
            className="relative p-2 rounded-full text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors cursor-pointer"
          >
            <Bell className="w-5 h-5" />
            {pendingCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 bg-error rounded-full ring-2 ring-surface-container-lowest" />
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-72 bg-surface-container-lowest rounded-xl shadow-xl border border-outline-variant/40 p-3.5 z-50">
              <div className="text-xs font-bold text-on-surface mb-1">Resumo de Pendências</div>
              <p className="text-xs text-on-surface-variant leading-relaxed">
                Há <strong className="text-primary tabular-nums">{pendingCount}</strong> consultas com
                status <strong>Agendada</strong> aguardando confirmação.
              </p>
            </div>
          )}
        </div>

        {/* Profile & Logout */}
        <div className="relative" ref={profileRef}>
          <button
            type="button"
            onClick={() => setProfileOpen((p) => !p)}
            className="flex items-center gap-2.5 pl-1 text-left cursor-pointer hover:opacity-90 transition-opacity"
          >
            <Image
              alt={session.name}
              src={session.photoUrl || '/images/doctor_carolina_castro_1795916095561.jpg'}
              width={32}
              height={32}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover shrink-0 bg-primary-fixed"
            />
            <div className="hidden sm:flex flex-col text-left">
              <span className="text-[13px] font-semibold text-on-surface leading-tight whitespace-nowrap">
                {session.name}
              </span>
              <div className="flex items-center gap-1.5 text-[11px] whitespace-nowrap">
                <span className="text-primary font-semibold">{session.crm}</span>
                <span className="text-outline">·</span>
                <span className="text-on-surface-variant">{session.role}</span>
              </div>
            </div>
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-64 bg-surface-container-lowest rounded-xl shadow-xl border border-outline-variant/40 overflow-hidden z-50">
              <div className="p-3.5 bg-surface-container-low border-b border-surface-container flex flex-col gap-0.5">
                <span className="text-xs font-bold text-on-surface truncate">{session.name}</span>
                <span className="text-[11px] text-on-surface-variant truncate">{session.email}</span>
              </div>
              <div className="p-2">
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onLogout();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-error hover:bg-error-container/50 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sair da conta</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
