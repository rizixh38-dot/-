import React from 'react';
import { Check, Compass, MessageSquareMore, Shield } from 'lucide-react';
import { VoteChoice } from '@/src/types/database';
import { useI18n } from '@/src/i18n/I18nContext';
import { computeVotePercentages } from '@/src/utils/votes';

interface VotePanelProps {
  confrontCount: number;
  walkAwayCount: number;
  clarifyCount: number;
  myVote: VoteChoice | null;
  disabled?: boolean;
  compact?: boolean;
  onVote: (choice: VoteChoice) => void;
  onRemoveVote?: () => void;
}

const OPTION_CONFIG: Array<{
  choice: VoteChoice;
  labelKey: 'choiceConfront' | 'choiceWalkAway' | 'choiceClarify';
  icon: typeof Shield;
  barColor: string;
  activeBorder: string;
  activeBg: string;
  activeText: string;
}> = [
  {
    choice: 'confront',
    labelKey: 'choiceConfront',
    icon: Shield,
    barColor: 'bg-[#6D5DF6]/14',
    activeBorder: 'border-[#6D5DF6]',
    activeBg: 'bg-[#EFECFE]',
    activeText: 'text-[#5243D8]',
  },
  {
    choice: 'walk_away',
    labelKey: 'choiceWalkAway',
    icon: Compass,
    barColor: 'bg-[#0F9D8A]/14',
    activeBorder: 'border-[#0F9D8A]',
    activeBg: 'bg-[#E6F7F4]',
    activeText: 'text-[#0B7D6E]',
  },
  {
    choice: 'clarify',
    labelKey: 'choiceClarify',
    icon: MessageSquareMore,
    barColor: 'bg-[#D97706]/14',
    activeBorder: 'border-[#D97706]',
    activeBg: 'bg-[#FEF3E2]',
    activeText: 'text-[#B45309]',
  },
];

export function VotePanel({
  confrontCount,
  walkAwayCount,
  clarifyCount,
  myVote,
  disabled = false,
  compact = false,
  onVote,
  onRemoveVote,
}: VotePanelProps) {
  const { t, isRTL } = useI18n();
  const pct = computeVotePercentages(confrontCount, walkAwayCount, clarifyCount);
  const showResults = pct.total > 0 || myVote !== null;

  return (
    <div className="space-y-2">
      {!compact && (
        <div className="flex items-center justify-between gap-2 text-xs text-[#5A6072]">
          <span className="font-medium text-[#1E2230]">{t('voteHeading')}</span>
          <span className="tabular-nums">
            {pct.total} {t('votesCount')}
          </span>
        </div>
      )}

      <div className={compact ? 'grid grid-cols-1 sm:grid-cols-3 gap-2' : 'space-y-2'}>
        {OPTION_CONFIG.map((opt) => {
          const Icon = opt.icon;
          const isSelected = myVote === opt.choice;
          const percentage = pct[opt.choice];
          const count =
            opt.choice === 'confront'
              ? confrontCount
              : opt.choice === 'walk_away'
              ? walkAwayCount
              : clarifyCount;

          return (
            <button
              key={opt.choice}
              type="button"
              disabled={disabled}
              onClick={(e) => {
                e.stopPropagation();
                onVote(opt.choice);
              }}
              aria-pressed={isSelected}
              className={`relative overflow-hidden w-full min-h-[44px] flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-start transition-colors duration-150 disabled:opacity-60 ${
                isSelected
                  ? `${opt.activeBorder} ${opt.activeBg} ${opt.activeText}`
                  : 'border-[#E6E3F0] bg-[#FAFAFD] hover:bg-[#F4F2FA] text-[#1E2230]'
              }`}
            >
              {showResults && (
                <span
                  aria-hidden="true"
                  className={`absolute inset-y-0 ${isRTL ? 'right-0' : 'left-0'} ${
                    opt.barColor
                  } transition-all duration-300 ease-out pointer-events-none`}
                  style={{ width: `${percentage}%` }}
                />
              )}

              <span className="relative z-10 flex items-center gap-2 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isSelected ? opt.activeText : 'text-[#5A6072]'
                  }`}
                />
                <span className="text-sm font-medium truncate whitespace-nowrap">
                  {t(opt.labelKey)}
                </span>
                {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
              </span>

              {showResults && (
                <span className="relative z-10 text-xs font-semibold tabular-nums shrink-0 text-[#1E2230]">
                  {percentage}%
                  {!compact && (
                    <span className="font-normal text-[#5A6072] ms-1">({count})</span>
                  )}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {myVote && (
        <div className="flex items-center justify-between gap-3 pt-0.5 text-xs text-[#8B91A5]">
          <span>{t('tapToChangeVote')}</span>
          {onRemoveVote && (
            <button
              type="button"
              disabled={disabled}
              onClick={(e) => {
                e.stopPropagation();
                onRemoveVote();
              }}
              className="text-[#5A6072] hover:text-[#DC2626] underline-offset-2 hover:underline whitespace-nowrap shrink-0"
            >
              {t('removeVote')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
