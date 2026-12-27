import React, { useState } from 'react';
import { Bookmark, FileText, Globe, Loader2, LogOut } from 'lucide-react';
import { LanguageCode, Profile, Situation, VoteChoice } from '@/src/types/database';
import { useI18n } from '@/src/i18n/I18nContext';
import {
  validateBio,
  validateDisplayName,
  validateUsername,
} from '@/src/utils/validation';
import { SituationCard } from './SituationCard';
import { EmptyState } from './FeedbackStates';

interface ProfileViewProps {
  profile: Profile;
  mySituations: Situation[];
  savedSituations: Situation[];
  ownershipIds: Set<string>;
  myVotesMap: Map<string, VoteChoice>;
  savedIds: Set<string>;
  votingId: string | null;
  onUpdateProfile: (patch: {
    username: string;
    displayName: string;
    bio: string;
    preferredLanguage: LanguageCode;
  }) => Promise<void>;
  onSignOut: () => Promise<void>;
  onOpenSituation: (id: string) => void;
  onVote: (situation: Situation, choice: VoteChoice) => void;
  onRemoveVote: (situation: Situation) => void;
  onToggleSave: (situation: Situation) => void;
  onReport: (situation: Situation) => void;
  onShare: (situation: Situation) => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function ProfileView({
  profile,
  mySituations,
  savedSituations,
  ownershipIds,
  myVotesMap,
  savedIds,
  votingId,
  onUpdateProfile,
  onSignOut,
  onOpenSituation,
  onVote,
  onRemoveVote,
  onToggleSave,
  onReport,
  onShare,
  onNotify,
}: ProfileViewProps) {
  const { lang, setLanguage, t } = useI18n();
  const [tab, setTab] = useState<'posts' | 'saved'>('posts');
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio);
  const [selectedLang, setSelectedLang] = useState<LanguageCode>(lang);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const uErr = validateUsername(username);
    if (uErr) {
      onNotify(t(uErr as Parameters<typeof t>[0]), 'error');
      return;
    }
    const dErr = validateDisplayName(displayName);
    if (dErr) {
      onNotify(t(dErr as Parameters<typeof t>[0]), 'error');
      return;
    }
    const bErr = validateBio(bio);
    if (bErr) {
      onNotify(t(bErr as Parameters<typeof t>[0]), 'error');
      return;
    }

    setSaving(true);
    try {
      await onUpdateProfile({
        username,
        displayName,
        bio,
        preferredLanguage: selectedLang,
      });
      setLanguage(selectedLang);
      setEditing(false);
      onNotify(t('profileUpdated'));
    } catch {
      onNotify(t('errGeneric'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const activeList = tab === 'posts' ? mySituations : savedSituations;

  return (
    <div className="space-y-6">
      {/* Profile header card */}
      <section className="bg-white rounded-2xl border border-[#E6E3F0] p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            {profile.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt={profile.displayName}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-full object-cover border border-[#E6E3F0] shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-full bg-[#F1EEFF] text-[#5243D8] flex items-center justify-center font-display text-xl font-bold shrink-0">
                {profile.displayName.slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <h1 className="font-display text-xl font-bold text-[#1E2230] truncate">
                {profile.displayName}
              </h1>
              <p className="text-xs text-[#8B91A5] mt-0.5">@{profile.username}</p>
              {profile.bio && (
                <p className="text-sm text-[#5A6072] mt-2 leading-relaxed">{profile.bio}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setDisplayName(profile.displayName);
                setUsername(profile.username);
                setBio(profile.bio);
                setSelectedLang(lang);
                setEditing((prev) => !prev);
              }}
              className="min-h-[40px] px-4 rounded-xl bg-[#F7F6FB] border border-[#E6E3F0] text-xs font-medium text-[#1E2230] hover:bg-[#F1EFF7]"
            >
              {editing ? t('cancel') : t('edit')}
            </button>
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl text-xs font-medium text-[#DC2626] hover:bg-[#FEECEC]"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{t('signOut')}</span>
            </button>
          </div>
        </div>

        {/* Clean inline stats */}
        <div className="flex items-center gap-6 pt-4 border-t border-[#F1EFF7] text-sm">
          <div>
            <span className="font-display font-bold text-[#1E2230] tabular-nums">
              {mySituations.length}
            </span>{' '}
            <span className="text-[#5A6072] text-xs">{t('totalPostsStat')}</span>
          </div>
          <div>
            <span className="font-display font-bold text-[#1E2230] tabular-nums">
              {savedSituations.length}
            </span>{' '}
            <span className="text-[#5A6072] text-xs">{t('totalSavedStat')}</span>
          </div>
        </div>

        {/* Inline Edit Form */}
        {editing && (
          <form onSubmit={handleSave} className="pt-4 border-t border-[#F1EFF7] space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#5A6072] mb-1">
                  {t('displayName')}
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={50}
                  className="w-full rounded-xl border border-[#E6E3F0] px-3.5 py-2.5 text-sm text-[#1E2230] focus:border-[#6D5DF6] outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5A6072] mb-1">
                  {t('username')}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  maxLength={30}
                  className="w-full rounded-xl border border-[#E6E3F0] px-3.5 py-2.5 text-sm text-[#1E2230] focus:border-[#6D5DF6] outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#5A6072] mb-1">{t('bio')}</label>
              <textarea
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={300}
                rows={3}
                placeholder={t('bioPlaceholder')}
                className="w-full rounded-xl border border-[#E6E3F0] px-3.5 py-2.5 text-sm text-[#1E2230] focus:border-[#6D5DF6] outline-none resize-none"
              />
            </div>

            <div>
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5A6072] mb-2">
                <Globe className="w-3.5 h-3.5" />
                <span>{t('languageLabel')}</span>
              </label>
              <div className="flex items-center gap-2">
                {(
                  [
                    { code: 'ar', label: 'العربية' },
                    { code: 'en', label: 'English' },
                    { code: 'fr', label: 'Français' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => setSelectedLang(item.code)}
                    className={`px-4 py-2 rounded-xl border text-xs font-medium transition-colors ${
                      selectedLang === item.code
                        ? 'border-[#6D5DF6] bg-[#F1EEFF] text-[#5243D8]'
                        : 'border-[#E6E3F0] text-[#5A6072] hover:bg-[#FAFAFD]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 min-h-[40px] px-5 rounded-xl bg-[#6D5DF6] text-white text-sm font-medium hover:bg-[#5243D8] disabled:opacity-60"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                {t('save')}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Segmented tabs for My Situations vs Saved */}
      <div className="inline-flex items-center gap-1 p-1 bg-[#EAE7F3] rounded-xl">
        <button
          type="button"
          onClick={() => setTab('posts')}
          className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
            tab === 'posts'
              ? 'bg-white text-[#1E2230] shadow-xs'
              : 'text-[#5A6072] hover:text-[#1E2230]'
          }`}
        >
          {t('mySituations')} ({mySituations.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('saved')}
          className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
            tab === 'saved'
              ? 'bg-white text-[#1E2230] shadow-xs'
              : 'text-[#5A6072] hover:text-[#1E2230]'
          }`}
        >
          {t('savedSituations')} ({savedSituations.length})
        </button>
      </div>

      {activeList.length === 0 ? (
        <EmptyState
          icon={
            tab === 'posts' ? <FileText className="w-6 h-6" /> : <Bookmark className="w-6 h-6" />
          }
          title={tab === 'posts' ? t('emptyFeedTitle') : t('emptySavedTitle')}
          description={tab === 'posts' ? t('emptyFeedDesc') : t('emptySavedDesc')}
        />
      ) : (
        <div className="space-y-4">
          {activeList.map((s) => (
            <SituationCard
              key={s.id}
              situation={s}
              isOwner={ownershipIds.has(s.id)}
              myVote={myVotesMap.get(s.id) ?? null}
              isSaved={savedIds.has(s.id)}
              votingBusy={votingId === s.id}
              onOpen={onOpenSituation}
              onVote={onVote}
              onRemoveVote={onRemoveVote}
              onToggleSave={onToggleSave}
              onReport={onReport}
              onShare={onShare}
            />
          ))}
        </div>
      )}
    </div>
  );
}
