import React from 'react';
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  MessageCircle,
  ShieldAlert,
  Vote,
} from 'lucide-react';
import { NotificationItem, NotificationType } from '@/src/types/database';
import { useI18n } from '@/src/i18n/I18nContext';
import { formatRelativeTime } from '@/src/utils/votes';
import { EmptyState } from './FeedbackStates';

interface NotificationsViewProps {
  items: NotificationItem[];
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
  onOpenSituation: (item: NotificationItem) => void;
  onMarkAllRead: () => void;
}

function getNotifIcon(type: NotificationType) {
  switch (type) {
    case 'vote':
      return <Vote className="w-4 h-4 text-[#6D5DF6]" />;
    case 'comment':
    case 'reply':
      return <MessageCircle className="w-4 h-4 text-[#5243D8]" />;
    case 'truth_update':
      return <CheckCircle2 className="w-4 h-4 text-[#0F9D8A]" />;
    case 'moderation':
      return <ShieldAlert className="w-4 h-4 text-[#DC2626]" />;
  }
}

export function NotificationsView({
  items,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  onOpenSituation,
  onMarkAllRead,
}: NotificationsViewProps) {
  const { lang, t } = useI18n();
  const hasUnread = items.some((i) => !i.isRead);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold text-[#1E2230]">
          {t('notificationsTitle')}
        </h1>
        {hasUnread && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl text-xs font-medium text-[#5243D8] hover:bg-[#F1EEFF] transition-colors whitespace-nowrap"
          >
            <CheckCheck className="w-4 h-4" />
            <span>{t('markAllRead')}</span>
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<Bell className="w-6 h-6" />}
          title={t('emptyNotifications')}
          description={t('emptyNotificationsDesc')}
        />
      ) : (
        <div className="bg-white rounded-2xl border border-[#E6E3F0] divide-y divide-[#F1EFF7] overflow-hidden">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onOpenSituation(item)}
              className={`w-full flex items-start gap-3.5 px-5 py-4 text-start transition-colors hover:bg-[#FAFAFD] ${
                item.isRead ? 'bg-white' : 'bg-[#F8F6FF]'
              }`}
            >
              <div className="w-9 h-9 rounded-full bg-[#F1EFF7] flex items-center justify-center shrink-0 mt-0.5">
                {getNotifIcon(item.type)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm text-[#1E2230] leading-snug">
                  <span className="font-medium">{t(`notif_${item.type}`)}</span>
                  {item.actorName && (
                    <span className="text-[#5A6072]"> ({item.actorName})</span>
                  )}
                </p>
                <p className="text-xs text-[#5A6072] truncate mt-1">
                  «{item.situationTitle}»
                </p>
                {item.createdAt && (
                  <p className="text-xs text-[#8B91A5] mt-1">
                    {formatRelativeTime(item.createdAt, lang)}
                  </p>
                )}
              </div>
              {!item.isRead && (
                <span className="text-[11px] font-medium text-[#6D5DF6] shrink-0 mt-1">●</span>
              )}
            </button>
          ))}

          {hasMore && onLoadMore && (
            <div className="p-4 text-center bg-white">
              <button
                type="button"
                disabled={loadingMore}
                onClick={onLoadMore}
                className="min-h-[40px] px-5 rounded-xl bg-[#F7F6FB] border border-[#E6E3F0] text-xs font-medium text-[#5A6072] hover:bg-[#F1EFF7] hover:text-[#1E2230] disabled:opacity-60"
              >
                {loadingMore ? t('loading') : t('loadMore')}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
