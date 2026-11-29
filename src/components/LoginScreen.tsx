'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  CalendarCheck2,
  Clock3,
  Loader2,
  LogIn,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleProvider } from '@/lib/firebase';

function translateFirebaseAuthError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const lower = message.toLowerCase();

  if (lower.includes('popup-closed-by-user')) {
    return 'A janela de login foi fechada antes da conclusão. Tente novamente.';
  }
  if (lower.includes('popup-blocked')) {
    return 'O navegador bloqueou o pop-up de autenticação. Permita pop-ups para entrar.';
  }
  if (lower.includes('network-request-failed')) {
    return 'Falha de rede ao conectar com o Firebase Authentication.';
  }
  if (lower.includes('unauthorized-domain')) {
    return 'Domínio não autorizado no Firebase Authentication.';
  }
  return 'Não foi possível concluir o login com o Google. Tente novamente.';
}

export const LoginScreen: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(translateFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4 sm:p-6">
      <div className="max-w-4xl w-full grid grid-cols-1 lg:grid-cols-12 bg-surface-container-lowest rounded-2xl shadow-lg overflow-hidden border border-outline-variant/30">
        {/* Left Clinical Brand */}
        <div className="lg:col-span-7 p-8 sm:p-10 bg-gradient-to-br from-primary via-primary-container to-secondary text-on-primary flex flex-col justify-between gap-8">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-white/15 backdrop-blur flex items-center justify-center">
              <CalendarCheck2 className="w-6 h-6 text-white" />
            </div>
            <div className="flex flex-col">
              <span className="font-display text-xl font-bold tracking-tight text-white">
                MediAgenda
              </span>
              <span className="text-xs font-medium text-on-primary-container">
                Gestão Clínica & Agendamentos
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <h1 className="font-display text-2xl sm:text-3xl font-bold leading-tight text-white [text-wrap:balance]">
              Painel de Agendamentos Médicos
            </h1>
            <p className="text-sm text-on-primary-container leading-relaxed max-w-md">
              Organize consultas, confirmações, atendimentos em andamento e remarcações com
              sincronização em tempo real no Cloud Firestore.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white/10 rounded-xl p-3 flex flex-col gap-1">
              <Stethoscope className="w-4 h-4 text-tertiary-fixed" />
              <span className="text-xs font-semibold text-white">Corpo Clínico</span>
              <span className="text-[11px] text-on-primary-container">Agenda por especialista</span>
            </div>
            <div className="bg-white/10 rounded-xl p-3 flex flex-col gap-1">
              <Clock3 className="w-4 h-4 text-tertiary-fixed" />
              <span className="text-xs font-semibold text-white">Ciclo em Tempo Real</span>
              <span className="text-[11px] text-on-primary-container">Status ao vivo</span>
            </div>
            <div className="bg-white/10 rounded-xl p-3 flex flex-col gap-1">
              <ShieldCheck className="w-4 h-4 text-tertiary-fixed" />
              <span className="text-xs font-semibold text-white">Acesso Seguro</span>
              <span className="text-[11px] text-on-primary-container">Firebase Authentication</span>
            </div>
          </div>
        </div>

        {/* Right Firebase Google Auth */}
        <div className="lg:col-span-5 p-8 sm:p-10 flex flex-col justify-center gap-5 bg-surface-container-lowest">
          <div className="flex flex-col gap-1.5">
            <h2 className="font-display text-xl font-bold text-on-surface">Entrar no Sistema</h2>
            <p className="text-xs text-on-surface-variant leading-relaxed">
              Autentique-se com sua conta Google para acessar a agenda clínica e sincronizar as
              consultas médicas no Cloud Firestore.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-error-container text-on-error-container text-xs font-medium flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="p-4 rounded-xl bg-surface-container-low/70 border border-outline-variant/30 flex flex-col gap-2">
            <span className="text-xs font-semibold text-on-surface">
              Ambiente Clínico Protegido
            </span>
            <p className="text-[11px] text-on-surface-variant leading-relaxed">
              Cada sessão possui isolamento de dados por usuário autenticado e bloqueio automático
              de horários duplicados por médico.
            </p>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleSignIn}
            className="w-full py-3 px-4 rounded-xl bg-primary-container hover:bg-primary disabled:opacity-60 text-on-primary text-sm font-semibold shadow-sm transition-colors cursor-pointer flex items-center justify-center gap-2.5"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <LogIn className="w-4 h-4" />
            )}
            <span>{loading ? 'Conectando...' : 'Entrar com Google'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
