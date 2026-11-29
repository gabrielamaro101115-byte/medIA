'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  CalendarCheck2,
  CheckCircle2,
  Clock3,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  Stethoscope,
  User as UserIcon,
} from 'lucide-react';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabaseClient';

type AuthMode = 'login' | 'signup';

function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'E-mail ou senha incorretos.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Confirme seu e-mail antes de acessar o painel (verifique sua caixa de entrada).';
  }
  if (lower.includes('user already registered')) {
    return 'Este e-mail já está cadastrado. Tente entrar com sua senha.';
  }
  if (lower.includes('password should be at least')) {
    return 'A senha deve conter pelo menos 6 caracteres.';
  }
  if (lower.includes('unable to validate email address')) {
    return 'Informe um endereço de e-mail válido.';
  }
  return message;
}

export const LoginScreen: React.FC = () => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const supabaseReady = isSupabaseConfigured();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (!supabaseReady) {
      setError(
        'As variáveis de ambiente NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY ainda não estão configuradas.'
      );
      return;
    }

    const trimmedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Informe um endereço de e-mail válido.');
      return;
    }

    if (mode === 'signup' && fullName.trim().length < 2) {
      setError('Informe seu nome completo (mínimo 2 caracteres).');
      return;
    }

    if (!password) {
      setError('Informe sua senha para continuar.');
      return;
    }

    if (mode === 'signup' && password.length < 6) {
      setError('Crie uma senha com pelo menos 6 caracteres.');
      return;
    }

    setLoading(true);
    try {
      const supabase = getSupabaseClient();

      if (mode === 'login') {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (signInError) {
          setError(translateAuthError(signInError.message));
        }
      } else {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            data: {
              full_name: fullName.trim(),
              role: 'Gestão Clínica',
            },
          },
        });

        if (signUpError) {
          setError(translateAuthError(signUpError.message));
        } else if (!data.session) {
          setInfoMessage(
            'Conta criada com sucesso! Verifique sua caixa de entrada para confirmar o e-mail antes de entrar.'
          );
          setMode('login');
        }
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Erro ao conectar com a autenticação do Supabase.'
      );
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
              Organize consultas, confirmações, remarcações e o fluxo do corpo clínico em uma
              plataforma rápida e responsiva para computador, tablet e celular.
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
              <span className="text-xs font-semibold text-white">Remarcação Rápida</span>
              <span className="text-[11px] text-on-primary-container">Controle de status</span>
            </div>
            <div className="bg-white/10 rounded-xl p-3 flex flex-col gap-1">
              <ShieldCheck className="w-4 h-4 text-tertiary-fixed" />
              <span className="text-xs font-semibold text-white">Acesso Seguro</span>
              <span className="text-[11px] text-on-primary-container">Autenticação Supabase</span>
            </div>
          </div>
        </div>

        {/* Right Login / Sign-up Form */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="lg:col-span-5 p-8 sm:p-10 flex flex-col justify-center gap-4 bg-surface-container-lowest"
        >
          <div className="flex flex-col gap-1.5">
            <h2 className="font-display text-xl font-bold text-on-surface">
              {mode === 'login' ? 'Entrar no Sistema' : 'Criar Conta Clínica'}
            </h2>
            <p className="text-xs text-on-surface-variant leading-relaxed">
              {mode === 'login'
                ? 'Informe seu e-mail e senha cadastrados para acessar o painel.'
                : 'Cadastre um novo usuário para gerenciar consultas médicas.'}
            </p>
          </div>

          <div className="inline-flex p-1 bg-surface-container-low rounded-xl self-start">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setInfoMessage(null);
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'login'
                  ? 'bg-surface-container-lowest text-primary shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
                setInfoMessage(null);
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'signup'
                  ? 'bg-surface-container-lowest text-primary shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              Criar Conta
            </button>
          </div>

          {!supabaseReady && (
            <div className="p-3 rounded-lg bg-surface-container-low border border-outline-variant/40 text-xs text-on-surface-variant flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <span>
                Configure <strong>NEXT_PUBLIC_SUPABASE_URL</strong> e{' '}
                <strong>NEXT_PUBLIC_SUPABASE_ANON_KEY</strong> no ambiente para ativar o login e a
                persistência no Supabase.
              </span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-error-container text-on-error-container text-xs font-medium flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {infoMessage && (
            <div
              role="status"
              className="p-3 rounded-lg bg-tertiary-fixed/40 text-tertiary text-xs font-medium flex items-start gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{infoMessage}</span>
            </div>
          )}

          {mode === 'signup' && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="signup-name" className="text-xs font-semibold text-on-surface">
                Nome completo
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-outline" />
                <input
                  id="signup-name"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Seu nome completo"
                  className="w-full pl-9 pr-3 py-2.5 bg-surface-container-low rounded-lg text-sm text-on-surface outline-none focus:ring-2 focus:ring-primary-container/30"
                />
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor="login-email" className="text-xs font-semibold text-on-surface">
              E-mail profissional
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-outline" />
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seu.email@clinica.com.br"
                className="w-full pl-9 pr-3 py-2.5 bg-surface-container-low rounded-lg text-sm text-on-surface outline-none focus:ring-2 focus:ring-primary-container/30"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="login-password" className="text-xs font-semibold text-on-surface">
              Senha
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-outline" />
              <input
                id="login-password"
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Digite sua senha"
                className="w-full pl-9 pr-3 py-2.5 bg-surface-container-low rounded-lg text-sm text-on-surface outline-none focus:ring-2 focus:ring-primary-container/30"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || !supabaseReady}
            className="w-full py-3 rounded-xl bg-primary-container hover:bg-primary disabled:opacity-60 text-on-primary text-sm font-semibold shadow-sm transition-colors cursor-pointer flex items-center justify-center gap-2"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {loading
                ? mode === 'login'
                  ? 'Autenticando...'
                  : 'Criando conta...'
                : mode === 'login'
                ? 'Entrar no Painel'
                : 'Cadastrar e Acessar'}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
};
