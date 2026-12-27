import React, { useState } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import { CATEGORIES, CategoryId } from '@/src/types/database';
import { useI18n } from '@/src/i18n/I18nContext';
import { getCategoryLabel } from '@/src/i18n/translations';
import { validateSituationInput } from '@/src/utils/validation';

interface CreateSituationViewProps {
  onSubmit: (input: {
    title: string;
    content: string;
    categoryId: CategoryId;
    isAnonymous: boolean;
  }) => Promise<void>;
  onCancel: () => void;
}

export function CreateSituationView({ onSubmit, onCancel }: CreateSituationViewProps) {
  const { lang, t } = useI18n();
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState<CategoryId>('work');
  const [content, setContent] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(true);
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
      await onSubmit({ title, content, categoryId, isAnonymous });
    } catch {
      setError(t('errGeneric'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-[#E6E3F0] p-6 sm:p-8 max-w-2xl mx-auto">
      <h1 className="font-display text-2xl font-bold text-[#1E2230] mb-1.5">
        {t('createTitle')}
      </h1>
      <p className="text-sm text-[#5A6072] leading-relaxed mb-6">{t('createSubtitle')}</p>

      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div
            role="alert"
            className="text-sm text-[#991B1B] bg-[#FEECEC] border border-[#FECACA] rounded-xl px-4 py-3"
          >
            {error}
          </div>
        )}

        <div>
          <label
            htmlFor="sit-title"
            className="block text-sm font-medium text-[#1E2230] mb-1.5"
          >
            {t('situationTitleLabel')}
          </label>
          <input
            id="sit-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={160}
            placeholder={t('situationTitlePlaceholder')}
            className="w-full rounded-xl border border-[#E6E3F0] bg-[#FAFAFD] px-4 py-3 text-sm text-[#1E2230] placeholder:text-[#8B91A5] focus:bg-white focus:border-[#6D5DF6] outline-none"
          />
          <p className="text-xs text-[#8B91A5] mt-1 tabular-nums">{title.trim().length} / 160</p>
        </div>

        <div>
          <label className="block text-sm font-medium text-[#1E2230] mb-2">
            {t('categoryLabel')}
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {CATEGORIES.map((cat) => {
              const active = categoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryId(cat.id)}
                  className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap truncate ${
                    active
                      ? 'border-[#6D5DF6] bg-[#F1EEFF] text-[#5243D8]'
                      : 'border-[#E6E3F0] bg-white text-[#5A6072] hover:bg-[#FAFAFD]'
                  }`}
                >
                  {getCategoryLabel(cat.id, lang)}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label
            htmlFor="sit-body"
            className="block text-sm font-medium text-[#1E2230] mb-1.5"
          >
            {t('situationBodyLabel')}
          </label>
          <textarea
            id="sit-body"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            maxLength={3000}
            rows={6}
            placeholder={t('situationBodyPlaceholder')}
            className="w-full rounded-xl border border-[#E6E3F0] bg-[#FAFAFD] px-4 py-3 text-sm text-[#1E2230] placeholder:text-[#8B91A5] focus:bg-white focus:border-[#6D5DF6] outline-none resize-none leading-relaxed"
          />
          <p className="text-xs text-[#8B91A5] mt-1 tabular-nums">
            {content.trim().length} / 3000
          </p>
        </div>

        {/* True privacy-preserving anonymous toggle */}
        <label className="flex items-start gap-3 p-4 rounded-xl bg-[#FAFAFD] border border-[#E6E3F0] cursor-pointer">
          <input
            type="checkbox"
            checked={isAnonymous}
            onChange={(e) => setIsAnonymous(e.target.checked)}
            className="mt-0.5 w-4 h-4 accent-[#6D5DF6]"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-sm font-medium text-[#1E2230]">
              <ShieldCheck className="w-4 h-4 text-[#0F9D8A]" />
              <span>{t('postAnonymously')}</span>
            </div>
            <p className="text-xs text-[#5A6072] mt-0.5 leading-relaxed">
              {t('postAnonymouslyHint')}
            </p>
          </div>
        </label>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] px-5 rounded-xl text-sm font-medium text-[#5A6072] hover:bg-[#F1EFF7]"
          >
            {t('cancel')}
          </button>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 rounded-xl bg-[#6D5DF6] text-white text-sm font-semibold hover:bg-[#5243D8] disabled:opacity-60 transition-colors"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{busy ? t('publishing') : t('publishSituation')}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
