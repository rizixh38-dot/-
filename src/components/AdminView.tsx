import React, { useCallback, useEffect, useState } from 'react';
import { Eye, EyeOff, Flag, ShieldCheck, Trash2 } from 'lucide-react';
import { ContentStatus, ReportItem, Situation } from '@/src/types/database';
import { useI18n } from '@/src/i18n/I18nContext';
import { formatRelativeTime } from '@/src/utils/votes';
import {
  adminResolveReport,
  adminSetSituationStatus,
  fetchAllReportsAdmin,
  fetchAllSituationsAdmin,
} from '@/src/services/adminService';
import { EmptyState, ErrorBanner, LoadingState } from './FeedbackStates';

interface AdminViewProps {
  adminUid: string;
  onRefreshFeed: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function AdminView({ adminUid, onRefreshFeed, onNotify }: AdminViewProps) {
  const { lang, t } = useI18n();
  const [tab, setTab] = useState<'reports' | 'situations'>('reports');
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [situations, setSituations] = useState<Situation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [repList, sitList] = await Promise.all([
        fetchAllReportsAdmin(),
        fetchAllSituationsAdmin(),
      ]);
      setReports(repList);
      setSituations(sitList);
    } catch {
      setError(t('errGeneric'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleResolve = async (report: ReportItem, action: 'remove_content' | 'dismiss') => {
    setBusyId(report.id);
    try {
      await adminResolveReport({ report, action, adminUid });
      await Promise.all([loadAll(), onRefreshFeed()]);
      onNotify(action === 'remove_content' ? t('removeContent') : t('dismissReport'));
    } catch {
      onNotify(t('errGeneric'), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleStatusChange = async (situationId: string, status: ContentStatus) => {
    setBusyId(situationId);
    try {
      await adminSetSituationStatus(situationId, status);
      setSituations((prev) =>
        prev.map((s) => (s.id === situationId ? { ...s, status } : s))
      );
      await onRefreshFeed();
    } catch {
      onNotify(t('errGeneric'), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const pendingReports = reports.filter((r) => r.status === 'pending');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-6 h-6 text-[#6D5DF6]" />
          <h1 className="font-display text-2xl font-bold text-[#1E2230]">{t('adminTitle')}</h1>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-[#EAE7F3] rounded-xl">
          <button
            type="button"
            onClick={() => setTab('reports')}
            className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'reports' ? 'bg-white text-[#1E2230] shadow-xs' : 'text-[#5A6072]'
            }`}
          >
            {t('pendingReports')} ({pendingReports.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('situations')}
            className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'situations' ? 'bg-white text-[#1E2230] shadow-xs' : 'text-[#5A6072]'
            }`}
          >
            {t('allSituationsAdmin')} ({situations.length})
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadAll} />}

      {loading ? (
        <LoadingState />
      ) : tab === 'reports' ? (
        pendingReports.length === 0 ? (
          <EmptyState
            icon={<Flag className="w-6 h-6" />}
            title={t('emptyReports')}
            description={t('pendingReports')}
          />
        ) : (
          <div className="space-y-3">
            {pendingReports.map((rep) => (
              <div
                key={rep.id}
                className="bg-white rounded-2xl border border-[#E6E3F0] p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5A6072]">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#DC2626]">
                      {t(`reason_${rep.reason}`)}
                    </span>
                    <span aria-hidden="true" className="text-[#C8C3D9]">
                      ·
                    </span>
                    <span>{rep.targetType}</span>
                    {rep.createdAt && (
                      <>
                        <span aria-hidden="true" className="text-[#C8C3D9]">
                          ·
                        </span>
                        <span>{formatRelativeTime(rep.createdAt, lang)}</span>
                      </>
                    )}
                  </div>
                </div>
                <p className="text-sm text-[#1E2230] bg-[#FAFAFD] rounded-xl p-3 border border-[#F1EFF7]">
                  {rep.targetExcerpt}
                </p>
                {rep.details && <p className="text-xs text-[#5A6072]">{rep.details}</p>}
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busyId === rep.id}
                    onClick={() => handleResolve(rep, 'dismiss')}
                    className="px-4 py-2 rounded-xl bg-[#F7F6FB] text-xs font-medium text-[#5A6072] hover:bg-[#F1EFF7]"
                  >
                    {t('dismissReport')}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === rep.id}
                    onClick={() => handleResolve(rep, 'remove_content')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#DC2626] text-white text-xs font-medium hover:bg-[#B91C1C]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {t('removeContent')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="bg-white rounded-2xl border border-[#E6E3F0] divide-y divide-[#F1EFF7] overflow-hidden">
          {situations.map((s) => (
            <div
              key={s.id}
              className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-xs text-[#5A6072] mb-1">
                  <span
                    className={`font-semibold ${
                      s.status === 'published'
                        ? 'text-[#0B7D6E]'
                        : s.status === 'hidden'
                        ? 'text-[#B45309]'
                        : 'text-[#DC2626]'
                    }`}
                  >
                    {s.status === 'published'
                      ? t('statusPublished')
                      : s.status === 'hidden'
                      ? t('statusHidden')
                      : t('statusRemoved')}
                  </span>
                  <span aria-hidden="true" className="text-[#C8C3D9]">
                    ·
                  </span>
                  <span className="tabular-nums">
                    {s.totalVotes} {t('votesCount')}
                  </span>
                </div>
                <p className="text-sm font-medium text-[#1E2230] truncate">{s.title}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {s.status === 'published' ? (
                  <button
                    type="button"
                    disabled={busyId === s.id}
                    onClick={() => handleStatusChange(s.id, 'hidden')}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#FEF3E2] text-[#B45309] text-xs font-medium hover:bg-[#FDE6C4]"
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    {t('hideContent')}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busyId === s.id}
                    onClick={() => handleStatusChange(s.id, 'published')}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#E6F7F4] text-[#0B7D6E] text-xs font-medium hover:bg-[#C9EFE8]"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    {t('restoreContent')}
                  </button>
                )}
                {s.status !== 'removed' && (
                  <button
                    type="button"
                    disabled={busyId === s.id}
                    onClick={() => handleStatusChange(s.id, 'removed')}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#FEECEC] text-[#DC2626] text-xs font-medium hover:bg-[#FECACA]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {t('removeContent')}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
