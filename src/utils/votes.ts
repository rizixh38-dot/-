import { VoteChoice } from '@/src/types/database';

export interface VotePercentages {
  confront: number;
  walk_away: number;
  clarify: number;
  total: number;
}

export function computeVotePercentages(
  confrontCount: number,
  walkAwayCount: number,
  clarifyCount: number
): VotePercentages {
  const safeC = Math.max(0, confrontCount);
  const safeW = Math.max(0, walkAwayCount);
  const safeL = Math.max(0, clarifyCount);
  const total = safeC + safeW + safeL;

  if (total === 0) {
    return { confront: 0, walk_away: 0, clarify: 0, total: 0 };
  }

  return {
    confront: Math.round((safeC / total) * 100),
    walk_away: Math.round((safeW / total) * 100),
    clarify: Math.round((safeL / total) * 100),
    total,
  };
}

export function getDominantChoice(
  confrontCount: number,
  walkAwayCount: number,
  clarifyCount: number
): VoteChoice | null {
  const max = Math.max(confrontCount, walkAwayCount, clarifyCount);
  if (max === 0) return null;
  if (confrontCount === max && confrontCount > walkAwayCount && confrontCount > clarifyCount) {
    return 'confront';
  }
  if (walkAwayCount === max && walkAwayCount > confrontCount && walkAwayCount > clarifyCount) {
    return 'walk_away';
  }
  if (clarifyCount === max && clarifyCount > confrontCount && clarifyCount > walkAwayCount) {
    return 'clarify';
  }
  return null;
}

export function formatRelativeTime(date: Date | null, lang: 'ar' | 'en' | 'fr'): string {
  if (!date) return '';
  const now = Date.now();
  const diffSec = Math.max(0, Math.floor((now - date.getTime()) / 1000));

  if (diffSec < 60) {
    return lang === 'ar' ? 'الآن' : lang === 'fr' ? "À l'instant" : 'Just now';
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    if (lang === 'ar') return `منذ ${diffMin} د`;
    if (lang === 'fr') return `il y a ${diffMin} min`;
    return `${diffMin}m ago`;
  }
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) {
    if (lang === 'ar') return `منذ ${diffHour} س`;
    if (lang === 'fr') return `il y a ${diffHour} h`;
    return `${diffHour}h ago`;
  }
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30) {
    if (lang === 'ar') return `منذ ${diffDay} ي`;
    if (lang === 'fr') return `il y a ${diffDay} j`;
    return `${diffDay}d ago`;
  }
  return date.toLocaleDateString(lang === 'ar' ? 'ar-SA' : lang === 'fr' ? 'fr-FR' : 'en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
