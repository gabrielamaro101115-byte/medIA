'use client';

import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { formatFirestoreUiError } from '@/lib/firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: formatFirestoreUiError(error),
    };
  }

  componentDidCatch(error: Error) {
    console.error('MediAgenda ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-background flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-surface-container-lowest rounded-2xl shadow-lg p-6 border border-outline-variant/40 flex flex-col gap-4 text-center items-center">
            <div className="w-12 h-12 rounded-2xl bg-error-container text-error flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="flex flex-col gap-1.5">
              <h2 className="font-display text-lg font-bold text-on-surface">
                Ocorreu uma falha inesperada
              </h2>
              <p className="text-xs text-on-surface-variant leading-relaxed">
                {this.state.message || 'Não foi possível concluir a sincronização clínica.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary-container hover:bg-primary text-on-primary text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Recarregar Painel</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
