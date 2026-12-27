import React from 'react';
import {
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Flag,
  MessageCircle,
  Share2,
  UserRound,
} from 'lucide-react';
import { Situation, VoteChoice } from '@/src/types/database';
import { useI18n } from '@/src/i18n/I18nContext';
import { getCategoryLabel } from '@/src/i18n/translations';
import { formatRelativeTime } from '@/src/utils/votes';
import { VotePanel } from './VotePanel';

interface SituationCardProps {
  situation: Situation;
  isOwner: boolean;
  myVote: VoteChoice | null;
  isSaved: boolean;
  votingBusy?: boolean;
  onOpen: (id: string) => void;
  onVote: (situation: Situation, choice: VoteChoice) => void;
  onRemoveVote: (situation: Situation) => void;
  onToggleSave: (situation: Situation) => void;
  onReport: (situation: Situation) => void;
  onShare: (situation: Situation) => void;
}

export function SituationCard({
  situation,
  isOwner,
  myVote,
  isSaved,
  votingBusy = false,
  onOpen,
  onVote,
  onRemoveVote,
  onToggleSave,
  onReport,
  onShare,
}: SituationCardProps) {
  const { lang, t } = useI18n();
  const categoryLabel = getCategoryLabel(situation.categoryId, lang);
  const authorLabel = situation.isAnonymous
    ? t('anonymous')
    : situation.authorDisplayName || situation.authorUsername || t('anonymous');
  const relativeTime = formatRelativeTime(situation.createdAt, lang);
  const hasTruth = Boolean(situation.truthAfterDecision);

  return (
    <article className="bg-white rounded-2xl border border-[#E6E3F0] p-5 sm:p-6 transition-colors hover:border-[#D8D2FC]">
      {/* Clean unboxed metadata row — Zero-Pill discipline */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5A6072] mb-2.5">
        <span className="font-medium text-[#5243D8]">{categoryLabel}</span>
        <span aria-hidden="true" className="text-[#C8C3D9]">
          ·
        </span>
        <span className="inline-flex items-center gap-1">
          {situation.isAnonymous && <UserRound className="w-3 h-3 text-[#8B91A5]" />}
          <span>{authorLabel}</span>
        </span>
        {relativeTime && (
          <>
            <span aria-hidden="true" className="text-[#C8C3D9]">
              ·
            </span>
            <span>{relativeTime}</span>
          </>
        )}
        {isOwner && (
          <>
            <span aria-hidden="true" className="text-[#C8C3D9]">
              ·
            </span>
            <span className="font-medium text-[#1E2230]">{t('ownerBadge')}</span>
          </>
        )}
        {hasTruth && (
          <>
            <span aria-hidden="true" className="text-[#C8C3D9]">
              ·
            </span>
            <span className="inline-flex items-center gap-1 font-medium text-[#0B7D6E]">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{t('truthBadge')}</span>
            </span>
          </>
        )}
      </div>

      {/* Title & excerpt */}
      <button
        type="button"
        onClick={() => onOpen(situation.id)}
        className="block w-full text-start group mb-4"
      >
        <h2 className="font-display text-lg sm:text-[19px] font-semibold text-[#1E2230] leading-snug mb-2 group-hover:text-[#5243D8] transition-colors">
          {situation.title}
        </h2>
        <p className="text-[15px] text-[#5A6072] leading-relaxed line-clamp-3">
          {situation.content}
        </p>
      </button>

      {/* Interactive 3-choice vote bar */}
      <div className="mb-4">
        <VotePanel
          confrontCount={situation.confrontCount}
          walkAwayCount={situation.walkAwayCount}
          clarifyCount={situation.clarifyCount}
          myVote={myVote}
          disabled={votingBusy}
          compact
          onVote={(choice) => onVote(situation, choice)}
          onRemoveVote={() => onRemoveVote(situation)}
        />
      </div>

      {/* Subtle hairline action footer */}
      <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#F1EFF7]">
        <div className="flex items-center gap-4 text-xs text-[#5A6072]">
          <button
            type="button"
            onClick={() => onOpen(situation.id)}
            className="inline-flex items-center gap-1.5 min-h-[36px] hover:text-[#1E2230] transition-colors tabular-nums"
          >
            <MessageCircle className="w-4 h-4" />
            <span>
              {situation.commentsCount} {t('commentsCountLabel')}
            </span>
          </button>
          <span className="tabular-nums text-[#8B91A5]">
            {situation.totalVotes} {t('votesCount')}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onToggleSave(situation)}
            aria-label={isSaved ? t('saved') : t('savePost')}
            className={`min-h-[36px] min-w-[36px] px-2 rounded-lg inline-flex items-center justify-center gap-1 text-xs font-medium transition-colors ${
              isSaved
                ? 'text-[#6D5DF6] bg-[#F1EEFF]'
                : 'text-[#5A6072] hover:bg-[#F1EFF7] hover:text-[#1E2230]'
            }`}
          >
            {isSaved ? (
              <BookmarkCheck className="w-4 h-4" />
            ) : (
              <Bookmark className="w-4 h-4" />
            )}
            <span className="hidden sm:inline">{isSaved ? t('saved') : t('savePost')}</span>
          </button>

          <button
            type="button"
            onClick={() => onShare(situation)}
            aria-label={t('share')}
            className="min-h-[36px] min-w-[36px] rounded-lg inline-flex items-center justify-center text-[#5A6072] hover:bg-[#F1EFF7] hover:text-[#1E2230] transition-colors"
          >
            <Share2 className="w-4 h-4" />
          </button>

          {!isOwner && (
            <button
              type="button"
              onClick={() => onReport(situation)}
              aria-label={t('report')}
              className="min-h-[36px] min-w-[36px] rounded-lg inline-flex items-center justify-center text-[#8B91A5] hover:bg-[#FEECEC] hover:text-[#DC2626] transition-colors"
            >
              <Flag className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
