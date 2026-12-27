import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let readable = error.message || 'Unexpected error';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed && typeof parsed.error === 'string') {
        readable = parsed.error;
      }
    } catch {
      // plain error string
    }
    return { hasError: true, message: readable };
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#F7F6FB] flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white rounded-2xl border border-[#E6E3F0] p-8 text-center">
          <div className="mx-auto mb-4 w-12 h-12 rounded-full bg-[#FEECEC] text-[#DC2626] flex items-center justify-center">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h2 className="font-display text-lg font-semibold text-[#1E2230] mb-2">
            حدث خطأ غير متوقع / Unexpected Error
          </h2>
          <p className="text-sm text-[#5A6072] mb-6 break-words">{this.state.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#6D5DF6] text-white text-sm font-medium hover:bg-[#5243D8] transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            <span>إعادة التحميل / Reload</span>
          </button>
        </div>
      </div>
    );
  }
}
