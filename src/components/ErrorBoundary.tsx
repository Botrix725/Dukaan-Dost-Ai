import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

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

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const raw = error instanceof Error ? error.message : String(error);
    let friendly = 'Something went wrong while loading your shop ledger.';
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed?.error) friendly = parsed.error;
    } catch {
      if (raw) friendly = raw;
    }
    return { hasError: true, message: friendly };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[var(--dd-bg)] text-[var(--dd-text)] flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-6 space-y-4 text-center shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-[var(--dd-error-soft)] text-[var(--dd-error)] flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-semibold">Unable to Load Shop Data</h1>
            <p className="text-sm text-[var(--dd-text-muted)] break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-5 rounded-xl bg-[var(--dd-accent)] text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reload App</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
