import React, { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import {
  CATEGORIES,
  CategoryId,
  ReportReason,
  Situation,
} from '@/src/types/database';
import { useI18n } from '@/src/i18n/I18nContext';
import { getCategoryLabel } from '@/src/i18n/translations';
import {
  validateSituationInput,
  validateTruthUpdate,
} from '@/src/utils/validation';

function ModalShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1E2230]/45 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-[#E6E3F0] shadow-xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1.5 bg-[#E6E3F0] rounded-full mx-auto mt-3" />
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[#F1EFF7]">
          <h3 className="font-display text-base font-semibold text-[#1E2230] truncate">
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[#5A6072] hover:bg-[#F1EFF7]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

const REPORT_REASONS: ReportReason[] = [
  'spam',
  'harassment',
  'hate_speech',
  'misinformation',
  'inappropriate',
  'other',
];

export function ReportModal({
  onClose,
  onSubmit,
}: {
  onClose: () => void;
  onSubmit: (reason: ReportReason, details: string) => Promise<void>;
}) {
  const { t } = useI18n();
  const [reason, setReason] = useState<ReportReason>('harassment');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onSubmit(reason, details);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell title={t('reportTitle')} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-[#1E2230] mb-2">
            {t('reportReasonLabel')}
          </label>
          <div className="space-y-2">
            {REPORT_REASONS.map((r) => (
              <label
                key={r}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl border cursor-pointer text-sm transition-colors ${
                  reason === r
                    ? 'border-[#6D5DF6] bg-[#F1EEFF] text-[#1E2230]'
                    : 'border-[#E6E3F0] hover:bg-[#FAFAFD] text-[#5A6072]'
                }`}
              >
                <input
                  type="radio"
                  name="report_reason"
                  value={r}
                  checked={reason === r}
                  onChange={() => setReason(r)}
                  className="accent-[#6D5DF6]"
                />
                <span>{t(`reason_${r}`)}</span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <textarea
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            maxLength={500}
            rows={3}
            placeholder={t('reportDetailsPlaceholder')}
            className="w-full rounded-xl border border-[#E6E3F0] px-3.5 py-2.5 text-sm text-[#1E2230] placeholder:text-[#8B91A5] focus:border-[#6D5DF6] outline-none resize-none"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-sm font-medium text-[#5A6072] hover:bg-[#F1EFF7]"
          >
            {t('cancel')}
          </button>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#DC2626] text-white text-sm font-medium hover:bg-[#B91C1C] disabled:opacity-60"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            {t('send')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function EditSituationModal({
  situation,
  onClose,
  onSave,
}: {
  situation: Situation;
  onClose: () => void;
  onSave: (patch: { title: string; content: string; categoryId: CategoryId }) => Promise<void>;
}) {
  const { lang, t } = useI18n();
  const [title, setTitle] = useState(situation.title);
  const [content, setContent] = useState(situation.content);
  const [categoryId, setCategoryId] = useState<CategoryId>(situation.categoryId);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errKey = validateSituationInput({ title, content, categoryId });
    if (errKey) {
      setError(t(errKey as Parameters<typeof t>[0]));
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await onSave({ title, content, categoryId });
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell title={t('editSituationTitle')} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <p className="text-xs text-[#DC2626] bg-[#FEECEC] border border-[#FECACA] rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        <div>
          <label className="block text-sm font-medium text-[#1E2230] mb-1.5">
            {t('situationTitleLabel')}
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={160}
            className="w-full rounded-xl border border-[#E6E3F0] px-3.5 py-2.5 text-sm text-[#1E2230] focus:border-[#6D5DF6] outline-none"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-[#1E2230] mb-1.5">
            {t('categoryLabel')}
          </label>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value as CategoryId)}
            className="w-full rounded-xl border border-[#E6E3F0] px-3.5 py-2.5 text-sm text-[#1E2230] bg-white focus:border-[#6D5DF6] outline-none"
          >
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {getCategoryLabel(c.id, lang)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-[#1E2230] mb-1.5">
            {t('situationBodyLabel')}
          </label>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            maxLength={3000}
            rows={5}
            className="w-full rounded-xl border border-[#E6E3F0] px-3.5 py-2.5 text-sm text-[#1E2230] focus:border-[#6D5DF6] outline-none resize-none"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-sm font-medium text-[#5A6072] hover:bg-[#F1EFF7]"
          >
            {t('cancel')}
          </button>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#6D5DF6] text-white text-sm font-medium hover:bg-[#5243D8] disabled:opacity-60"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            {t('save')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function TruthAfterDecisionModal({
  initialText,
  onClose,
  onSave,
}: {
  initialText: string;
  onClose: () => void;
  onSave: (text: string) => Promise<void>;
}) {
  const { t } = useI18n();
  const [text, setText] = useState(initialText);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errKey = validateTruthUpdate(text);
    if (errKey) {
      setError(t(errKey as Parameters<typeof t>[0]));
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await onSave(text);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell title={t('truthTitle')} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <p className="text-xs text-[#DC2626] bg-[#FEECEC] border border-[#FECACA] rounded-lg px-3 py-2">
            {error}
          </p>
        )}
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={2000}
          rows={6}
          placeholder={t('truthPlaceholder')}
          className="w-full rounded-xl border border-[#E6E3F0] px-3.5 py-3 text-sm text-[#1E2230] placeholder:text-[#8B91A5] focus:border-[#0F9D8A] outline-none resize-none leading-relaxed"
        />
        <div className="flex items-center justify-between text-xs text-[#8B91A5]">
          <span className="tabular-nums">{text.trim().length} / 2000</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-sm font-medium text-[#5A6072] hover:bg-[#F1EFF7]"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F9D8A] text-white text-sm font-medium hover:bg-[#0B7D6E] disabled:opacity-60"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              {t('save')}
            </button>
          </div>
        </div>
      </form>
    </ModalShell>
  );
}

export function AuthPromptModal({
  onClose,
  onSignIn,
}: {
  onClose: () => void;
  onSignIn: () => Promise<boolean>;
}) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);

  const handleClick = async () => {
    setBusy(true);
    try {
      const ok = await onSignIn();
      if (ok) onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell title={t('authRequiredTitle')} onClose={onClose}>
      <p className="text-sm text-[#5A6072] leading-relaxed mb-6">{t('authRequiredMessage')}</p>
      <div className="flex flex-col sm:flex-row gap-2.5 justify-end">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2.5 rounded-xl text-sm font-medium text-[#5A6072] hover:bg-[#F1EFF7]"
        >
          {t('browseAsGuest')}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={handleClick}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#6D5DF6] text-white text-sm font-medium hover:bg-[#5243D8] disabled:opacity-60"
        >
          {busy && <Loader2 className="w-4 h-4 animate-spin" />}
          {t('signInWithGoogle')}
        </button>
      </div>
    </ModalShell>
  );
}
