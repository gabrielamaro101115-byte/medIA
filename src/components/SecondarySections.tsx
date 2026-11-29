'use client';

import React, { useMemo, useState } from 'react';
import Image from 'next/image';
import { CalendarPlus, Phone, Search } from 'lucide-react';
import { CLINIC_UNITS } from '@/data/mockClinicData';
import { getTodayIso } from '@/lib/dateUtils';
import { ClinicUnitId, Consultation, Doctor, DoctorStatus } from '@/types/clinic';

/* 1. Agendamentos — Grade Diária por Médico */
export const AppointmentsScheduleSection: React.FC<{
  consultations: Consultation[];
  doctors: Doctor[];
  activeUnitId: ClinicUnitId;
  onOpenCreate: (time?: string, doctorName?: string) => void;
  onOpenEdit: (consultation: Consultation) => void;
}> = ({ consultations, doctors, activeUnitId, onOpenCreate, onOpenEdit }) => {
  const [selectedDate, setSelectedDate] = useState(() => getTodayIso());
  const slots = ['08:30', '09:15', '10:00', '10:45', '11:30', '13:15', '14:00', '14:45', '15:30'];

  const dayList = useMemo(
    () =>
      consultations.filter(
        (c) => c.unitId === activeUnitId && c.date === selectedDate && c.status !== 'Cancelada'
      ),
    [consultations, activeUnitId, selectedDate]
  );

  return (
    <div className="flex flex-col gap-5 pb-12 pt-2">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-on-surface">
            Agenda por Especialista
          </h1>
          <p className="text-sm text-on-surface-variant">
            Clique em uma consulta para editar/remarcar ou em um horário livre para agendar.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-2 bg-surface-container-lowest rounded-lg text-xs font-semibold text-on-surface outline-none tabular-nums shadow-xs"
          />
          <button
            type="button"
            onClick={() => onOpenCreate()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary-container hover:bg-primary text-on-primary text-xs font-semibold cursor-pointer"
          >
            <CalendarPlus className="w-4 h-4" />
            <span>Nova Consulta</span>
          </button>
        </div>
      </div>

      <div className="bg-surface-container-lowest rounded-xl shadow-xs overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[740px]">
          <thead>
            <tr className="bg-surface-container-low/70 text-on-surface-variant text-[11px] font-semibold uppercase tracking-wider">
              <th className="py-3 px-4 w-24">Horário</th>
              {doctors.map((doc) => (
                <th key={doc.id} className="py-3 px-4">
                  <div className="flex items-center gap-2">
                    <Image
                      src={doc.avatarUrl}
                      alt={doc.name}
                      width={28}
                      height={28}
                      referrerPolicy="no-referrer"
                      className="w-7 h-7 rounded-full object-cover"
                    />
                    <div className="flex flex-col">
                      <span className="text-xs font-bold text-on-surface normal-case">
                        {doc.name}
                      </span>
                      <span className="text-[11px] text-on-surface-variant normal-case font-normal">
                        {doc.specialty} · {doc.shortRoom}
                      </span>
                    </div>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-container-low text-xs">
            {slots.map((slot) => (
              <tr key={slot}>
                <td className="py-2.5 px-4 font-display font-bold text-on-surface tabular-nums bg-surface-container-low/30">
                  {slot}
                </td>
                {doctors.map((doc) => {
                  const match = dayList.find((c) => c.doctorName === doc.name && c.time === slot);
                  return (
                    <td key={doc.id} className="p-2 align-top">
                      {match ? (
                        <button
                          type="button"
                          onClick={() => onOpenEdit(match)}
                          className="w-full text-left p-2.5 rounded-lg bg-surface-container-low hover:bg-surface-container transition-colors cursor-pointer"
                        >
                          <div className="font-semibold text-on-surface truncate">
                            {match.patientName}
                          </div>
                          <div className="text-[11px] text-primary font-medium mt-0.5">
                            {match.status} · {match.type}
                          </div>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onOpenCreate(slot, doc.name)}
                          className="w-full py-2.5 px-2 rounded-lg border border-dashed border-outline-variant/50 text-outline hover:border-primary hover:text-primary hover:bg-surface-container-low/50 transition-colors text-[11px] font-medium cursor-pointer"
                        >
                          + Horário Livre
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* 2. Pacientes Directory (derived live from consultations) */
export const PatientsSection: React.FC<{
  consultations: Consultation[];
  onOpenCreate: () => void;
  onOpenEdit: (c: Consultation) => void;
}> = ({ consultations, onOpenCreate, onOpenEdit }) => {
  const [search, setSearch] = useState('');

  const grouped = useMemo(() => {
    const map = new Map<
      string,
      { patientName: string; phone: string; count: number; lastConsultation: Consultation }
    >();
    for (const c of consultations) {
      const key = c.patientName.toLowerCase();
      const prev = map.get(key);
      if (!prev) {
        map.set(key, {
          patientName: c.patientName,
          phone: c.phone,
          count: 1,
          lastConsultation: c,
        });
      } else {
        prev.count += 1;
        prev.lastConsultation = c;
      }
    }
    const list = Array.from(map.values());
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (p) =>
        p.patientName.toLowerCase().includes(q) || p.phone.toLowerCase().includes(q)
    );
  }, [consultations, search]);

  return (
    <div className="flex flex-col gap-5 pb-12 pt-2">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-on-surface">Pacientes</h1>
          <p className="text-sm text-on-surface-variant tabular-nums">
            {grouped.length} pacientes com atendimentos registrados.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenCreate}
          className="px-4 py-2 rounded-lg bg-primary-container hover:bg-primary text-on-primary text-xs font-semibold cursor-pointer"
        >
          + Agendar Consulta
        </button>
      </div>

      <div className="bg-surface-container-lowest p-4 rounded-xl shadow-xs">
        <div className="relative max-w-md mb-4">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-outline" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar paciente por nome ou telefone..."
            className="w-full pl-9 pr-3 py-2 bg-surface-container-low rounded-lg text-sm outline-none"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {grouped.map((item) => (
            <div
              key={item.patientName}
              className="p-4 rounded-xl bg-surface-container-low/60 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="text-sm font-bold text-on-surface">{item.patientName}</div>
                <div className="text-xs text-on-surface-variant flex items-center gap-1 mt-1 tabular-nums">
                  <Phone className="w-3.5 h-3.5 text-primary" />
                  <span>{item.phone}</span>
                </div>
                <div className="text-xs text-on-surface-variant mt-2">
                  Última consulta: {item.lastConsultation.specialty} com{' '}
                  {item.lastConsultation.doctorName} ({item.lastConsultation.status})
                </div>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-surface-container">
                <span className="text-xs font-semibold text-primary tabular-nums">
                  {item.count} {item.count === 1 ? 'consulta' : 'consultas'}
                </span>
                <button
                  type="button"
                  onClick={() => onOpenEdit(item.lastConsultation)}
                  className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                >
                  Editar Última
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* 3. Médicos & Especialistas */
export const DoctorsSection: React.FC<{
  doctors: Doctor[];
  consultations: Consultation[];
  onChangeDoctorStatus: (doctorId: string, status: DoctorStatus) => void;
  onOpenCreate: (time?: string, doctorName?: string) => void;
}> = ({ doctors, consultations, onChangeDoctorStatus, onOpenCreate }) => {
  return (
    <div className="flex flex-col gap-5 pb-12 pt-2">
      <div>
        <h1 className="font-display text-2xl font-bold text-on-surface">
          Médicos & Especialistas
        </h1>
        <p className="text-sm text-on-surface-variant">
          Acompanhe a carga de atendimentos e atualize o status do corpo clínico.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {doctors.map((doc) => {
          const count = consultations.filter(
            (c) => c.doctorName === doc.name && c.status !== 'Cancelada'
          ).length;
          return (
            <div
              key={doc.id}
              className="bg-surface-container-lowest p-5 rounded-xl shadow-xs flex flex-col gap-4"
            >
              <div className="flex items-center gap-3.5">
                <Image
                  src={doc.avatarUrl}
                  alt={doc.name}
                  width={56}
                  height={56}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-full object-cover bg-primary-fixed shrink-0"
                />
                <div className="flex flex-col">
                  <span className="font-display text-base font-bold text-on-surface">
                    {doc.name}
                  </span>
                  <span className="text-xs font-semibold text-primary">
                    {doc.specialty} · {doc.crm}
                  </span>
                  <span className="text-xs text-on-surface-variant mt-0.5">
                    {doc.room} · {count} consultas ativas
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-surface-container-low">
                <div className="inline-flex p-1 bg-surface-container-low rounded-lg">
                  {(['Em consulta', 'Disponível', 'Intervalo'] as DoctorStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => onChangeDoctorStatus(doc.id, st)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                        doc.status === st
                          ? 'bg-surface-container-lowest text-primary shadow-xs'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenCreate(undefined, doc.name)}
                  className="px-3 py-1.5 rounded-lg bg-primary-container hover:bg-primary text-on-primary text-xs font-semibold cursor-pointer"
                >
                  Agendar com Médico
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* 4. Configurações */
export const SettingsSection: React.FC<{
  clinicName: string;
  clinicStatus: 'Aberta' | 'Plantão' | 'Fechada';
  activeUnitId: ClinicUnitId;
  onSaveSettings: (name: string, status: 'Aberta' | 'Plantão' | 'Fechada', unitId: ClinicUnitId) => void;
}> = ({ clinicName, clinicStatus, activeUnitId, onSaveSettings }) => {
  const [name, setName] = useState(clinicName);
  const [status, setStatus] = useState(clinicStatus);
  const [unitId, setUnitId] = useState(activeUnitId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings(name.trim() || 'Clínica Santa Maria', status, unitId);
  };

  return (
    <div className="flex flex-col gap-5 pb-12 pt-2 max-w-2xl">
      <div>
        <h1 className="font-display text-2xl font-bold text-on-surface">
          Configurações da Clínica
        </h1>
        <p className="text-sm text-on-surface-variant">
          Ajuste o nome de exibição, status de funcionamento e unidade principal.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-surface-container-lowest p-6 rounded-xl shadow-xs flex flex-col gap-4"
      >
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-on-surface">Nome da Clínica</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="px-3 py-2.5 bg-surface-container-low rounded-lg text-sm outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-on-surface">Status Operacional</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as 'Aberta' | 'Plantão' | 'Fechada')}
              className="px-3 py-2.5 bg-surface-container-low rounded-lg text-sm outline-none"
            >
              <option value="Aberta">Aberta</option>
              <option value="Plantão">Plantão</option>
              <option value="Fechada">Fechada</option>
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-on-surface">Unidade Padrão</label>
            <select
              value={unitId}
              onChange={(e) => setUnitId(e.target.value as ClinicUnitId)}
              className="px-3 py-2.5 bg-surface-container-low rounded-lg text-sm outline-none"
            >
              {CLINIC_UNITS.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-primary-container hover:bg-primary text-on-primary text-xs font-semibold cursor-pointer"
          >
            Salvar Alterações
          </button>
        </div>
      </form>
    </div>
  );
};
