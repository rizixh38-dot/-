import React from 'react';
import { AlertCircle, CheckCircle2, Loader2, RefreshCw, X } from 'lucide-react';
import { useI18n } from '@/src/i18n/I18nContext';

export function LoadingState({ label }: { label?: string }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
      <Loader2 className="w-7 h-7 text-[#6D5DF6] animate-spin mb-3" />
      <p className="text-sm text-[#5A6072]">{label ?? t('loading')}</p>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-2xl border border-[#E6E3F0] py-14 px-6 text-center">
      <div className="mx-auto mb-4 w-12 h-12 rounded-full bg-[#F1EEFF] text-[#6D5DF6] flex items-center justify-center">
        {icon}
      </div>
      <h3 className="font-display text-lg font-semibold text-[#1E2230] mb-1.5">{title}</h3>
      <p className="text-sm text-[#5A6072] max-w-md mx-auto mb-5 leading-relaxed">{description}</p>
      {action && <div className="flex justify-center gap-3 flex-wrap">{action}</div>}
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
  onDismiss,
}: {
  message: string;
  onRetry?: () => void;
  onDismiss?: () => void;
}) {
  const { t } = useI18n();
  return (
    <div
      role="alert"
      className="flex items-start justify-between gap-3 bg-[#FEECEC] text-[#991B1B] border border-[#FECACA] rounded-xl px-4 py-3 text-sm"
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#DC2626]" />
        <span className="leading-relaxed break-words">{message}</span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-[#991B1B] border border-[#FECACA] text-xs font-medium hover:bg-[#FFF5F5] whitespace-nowrap"
          >
            <RefreshCw className="w-3 h-3" />
            {t('retry')}
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label={t('close')}
            className="p-1 rounded-lg hover:bg-[#FECACA]/40 text-[#991B1B]"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}

export function Toast({
  message,
  tone = 'success',
  onClose,
}: {
  message: string;
  tone?: 'success' | 'error';
  onClose: () => void;
}) {
  const isSuccess = tone === 'success';
  return (
    <div className="fixed bottom-20 md:bottom-6 inset-x-4 md:inset-x-auto md:end-6 z-50 flex justify-center md:justify-end pointer-events-none">
      <div
        role="status"
        className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium max-w-md ${
          isSuccess
            ? 'bg-[#1E2230] text-white border-[#1E2230]'
            : 'bg-[#DC2626] text-white border-[#B91C1C]'
        }`}
      >
        {isSuccess ? (
          <CheckCircle2 className="w-4 h-4 text-[#4ADE80] shrink-0" />
        ) : (
          <AlertCircle className="w-4 h-4 text-white shrink-0" />
        )}
        <span className="leading-snug">{message}</span>
        <button
          type="button"
          onClick={onClose}
          className="p-0.5 rounded hover:bg-white/15 shrink-0"
          aria-label="Close"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
