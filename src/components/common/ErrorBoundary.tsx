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

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = error.message;
    try {
      const parsed = JSON.parse(error.message) as {
        error?: string;
        operationType?: string;
        path?: string;
      };
      if (parsed.error && parsed.operationType) {
        readable = `Workspace database operation (${parsed.operationType} on ${parsed.path ?? 'resource'}) failed: ${parsed.error}`;
      }
    } catch {
      // Plain error message
    }
    return { hasError: true, message: readable };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#101C2C] text-[#F3F0E9] flex items-center justify-center p-6">
          <div className="max-w-lg w-full rounded-xl border border-[#C5A66A]/40 bg-[#162436] p-6 space-y-4">
            <div className="flex items-center gap-3 text-[#C5A66A]">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <h2 className="font-editorial text-xl font-semibold">
                QUANTIX Workspace Recovery
              </h2>
            </div>
            <p className="text-xs text-[#D8DEE5] leading-relaxed font-mono break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="inline-flex items-center gap-2 rounded-lg bg-[#C5A66A] px-4 py-2 text-xs font-semibold text-[#101C2C] hover:bg-[#D4B77E] transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Restore Analytical Workspace</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
