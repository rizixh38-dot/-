import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Compass,
  Globe,
  Home,
  Loader2,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import {
  CATEGORIES,
  CategoryId,
  CommentItem,
  LanguageCode,
  NotificationItem,
  ReportReason,
  Situation,
  VoteChoice,
} from '@/src/types/database';
import { I18nProvider, useI18n } from '@/src/i18n/I18nContext';
import { getCategoryLabel } from '@/src/i18n/translations';
import { AuthProvider, useAuth } from '@/src/context/AuthContext';
import { DocumentSnapshot } from 'firebase/firestore';
import {
  castOrChangeVote,
  createSituation,
  deleteSituation,
  fetchPublishedSituationsPage,
  fetchSituationById,
  fetchSituationsByIds,
  fetchUserOwnershipIds,
  fetchUserSavedSet,
  fetchUserVotesMap,
  removeVote,
  saveTruthAfterDecision,
  seedStarterSituations,
  toggleSaveSituation,
  updateSituation,
} from '@/src/services/situationsService';
import {
  fetchOlderNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeNotifications,
} from '@/src/services/notificationsService';
import { submitReport } from '@/src/services/reportsService';
import { ErrorBoundary } from '@/src/components/ErrorBoundary';
import { EmptyState, ErrorBanner, LoadingState, Toast } from '@/src/components/FeedbackStates';
import { SituationCard } from '@/src/components/SituationCard';
import { SituationDetailView } from '@/src/components/SituationDetailView';
import { CreateSituationView } from '@/src/components/CreateSituationView';
import { NotificationsView } from '@/src/components/NotificationsView';
import { ProfileView } from '@/src/components/ProfileView';
import { AdminView } from '@/src/components/AdminView';
import { AuthPromptModal, ReportModal } from '@/src/components/Modals';

type ViewKey = 'home' | 'search' | 'create' | 'notifications' | 'profile' | 'admin' | 'detail';

interface ReportTarget {
  type: 'situation' | 'comment';
  situationId: string;
  commentId?: string;
  excerpt: string;
}

function AppShell() {
  const { lang, setLanguage, t } = useI18n();
  const {
    user,
    profile,
    authReady,
    isAdmin,
    authError,
    clearAuthError,
    signInWithGoogle,
    signOut,
    updateProfile,
  } = useAuth();

  const [view, setView] = useState<ViewKey>('home');
  const [selectedSituationId, setSelectedSituationId] = useState<string | null>(null);
  const [situations, setSituations] = useState<Situation[]>([]);
  const [feedCursor, setFeedCursor] = useState<DocumentSnapshot | null>(null);
  const [hasMoreFeed, setHasMoreFeed] = useState(false);
  const [loadingMoreFeed, setLoadingMoreFeed] = useState(false);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [feedError, setFeedError] = useState<string | null>(null);

  // User-scoped state (bounded single queries, zero N+1!)
  const [ownershipIds, setOwnershipIds] = useState<Set<string>>(new Set());
  const [myVotesMap, setMyVotesMap] = useState<Map<string, VoteChoice>>(new Map());
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [olderNotifications, setOlderNotifications] = useState<NotificationItem[]>([]);
  const [notifCursor, setNotifCursor] = useState<DocumentSnapshot | null>(null);
  const [hasMoreNotifs, setHasMoreNotifs] = useState(false);
  const [loadingMoreNotifs, setLoadingMoreNotifs] = useState(false);
  const loadedOlderNotifsRef = useRef(false);
  const attemptedHydrateIdsRef = useRef<Set<string>>(new Set());

  // Filters & search
  const [selectedCategory, setSelectedCategory] = useState<CategoryId | 'all'>('all');
  const [sortBy, setSortBy] = useState<'latest' | 'most_voted'>('latest');
  const [onlyWithTruth, setOnlyWithTruth] = useState(false);
  const [onlySaved, setOnlySaved] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Action states & modals
  const [votingId, setVotingId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null);

  const notify = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    setToast({ message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(id);
  }, [toast]);

  const loadFeed = useCallback(async () => {
    setLoadingFeed(true);
    setFeedError(null);
    try {
      const page = await fetchPublishedSituationsPage({
        categoryId: selectedCategory,
        sortBy,
      });
      setSituations(page.items);
      setFeedCursor(page.lastDoc);
      setHasMoreFeed(page.hasMore);
    } catch {
      setFeedError(t('errGeneric'));
    } finally {
      setLoadingFeed(false);
    }
  }, [selectedCategory, sortBy, t]);

  const handleLoadMoreFeed = useCallback(async () => {
    if (!feedCursor || loadingMoreFeed) return;
    setLoadingMoreFeed(true);
    try {
      const page = await fetchPublishedSituationsPage({
        categoryId: selectedCategory,
        sortBy,
        cursor: feedCursor,
      });
      setSituations((prev) => {
        const seen = new Set(prev.map((s) => s.id));
        const next = [...prev];
        page.items.forEach((s) => {
          if (!seen.has(s.id)) next.push(s);
        });
        return next;
      });
      setFeedCursor(page.lastDoc);
      setHasMoreFeed(page.hasMore);
    } catch {
      notify(t('errGeneric'), 'error');
    } finally {
      setLoadingMoreFeed(false);
    }
  }, [feedCursor, loadingMoreFeed, selectedCategory, sortBy, notify, t]);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed]);

  // Support deep link ?s=<situationId>
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sid = params.get('s');
    if (sid && /^[a-zA-Z0-9_-]{1,128}$/.test(sid)) {
      setSelectedSituationId(sid);
      setView('detail');
    }
  }, []);

  // Load user-specific ownership, vote index, saved index, and live notifications
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setOwnershipIds(new Set());
      setMyVotesMap(new Map());
      setSavedIds(new Set());
      setNotifications([]);
      setOlderNotifications([]);
      setNotifCursor(null);
      setHasMoreNotifs(false);
      loadedOlderNotifsRef.current = false;
      attemptedHydrateIdsRef.current.clear();
      return;
    }

    const uid = user.uid;
    Promise.all([
      fetchUserOwnershipIds(uid),
      fetchUserVotesMap(uid),
      fetchUserSavedSet(uid),
    ])
      .then(([owners, votes, saved]) => {
        setOwnershipIds(owners);
        setMyVotesMap(votes);
        setSavedIds(saved);
      })
      .catch((err) => {
        console.warn('Could not load user indexes:', err);
      });

    const unsub = subscribeNotifications(uid, (items, lastDoc, hasMore) => {
      setNotifications(items);
      if (!loadedOlderNotifsRef.current) {
        setNotifCursor(lastDoc);
        setHasMoreNotifs(hasMore);
      }
    });
    return unsub;
  }, [authReady, user]);

  // Lazy-fetch missing owned/saved situation documents only once per ID when Profile or Saved filter is opened
  useEffect(() => {
    if (!user || (view !== 'profile' && !onlySaved)) return;
    const loadedIds = new Set(situations.map((s) => s.id));
    const targetIds = [
      ...(view === 'profile' ? Array.from(ownershipIds) : []),
      ...Array.from(savedIds),
    ].filter((id) => !loadedIds.has(id) && !attemptedHydrateIdsRef.current.has(id));

    if (targetIds.length === 0) return;
    targetIds.forEach((id) => attemptedHydrateIdsRef.current.add(id));

    fetchSituationsByIds(targetIds)
      .then((fetched) => {
        if (fetched.length === 0) return;
        setSituations((prev) => {
          const seen = new Set(prev.map((s) => s.id));
          const next = [...prev];
          fetched.forEach((item) => {
            if (!seen.has(item.id)) next.push(item);
          });
          return next;
        });
      })
      .catch(() => {
        // non-blocking
      });
  }, [user, view, onlySaved, ownershipIds, savedIds, situations]);

  const allNotifications = useMemo(() => {
    if (olderNotifications.length === 0) return notifications;
    const seen = new Set(notifications.map((n) => n.id));
    return [...notifications, ...olderNotifications.filter((n) => !seen.has(n.id))];
  }, [notifications, olderNotifications]);

  const handleLoadMoreNotifications = useCallback(async () => {
    if (!user || !notifCursor || loadingMoreNotifs) return;
    setLoadingMoreNotifs(true);
    try {
      const page = await fetchOlderNotifications(user.uid, notifCursor);
      loadedOlderNotifsRef.current = true;
      setOlderNotifications((prev) => {
        const seen = new Set(prev.map((n) => n.id));
        const next = [...prev];
        page.items.forEach((n) => {
          if (!seen.has(n.id)) next.push(n);
        });
        return next;
      });
      setNotifCursor(page.lastDoc);
      setHasMoreNotifs(page.hasMore);
    } catch {
      notify(t('errGeneric'), 'error');
    } finally {
      setLoadingMoreNotifs(false);
    }
  }, [user, notifCursor, loadingMoreNotifs, notify, t]);

  // Sync preferred language from profile once loaded
  useEffect(() => {
    if (profile?.preferredLanguage) {
      // Only sync if user hasn't explicitly switched in this session? Keep simple: sync when stored matches
      const stored = window.localStorage.getItem('iiwy_language');
      if (!stored) {
        setLanguage(profile.preferredLanguage);
      }
    }
  }, [profile?.preferredLanguage, setLanguage]);

  // Fetch single situation if deep-linked and missing from feed
  const selectedSituation = useMemo(
    () => situations.find((s) => s.id === selectedSituationId) ?? null,
    [situations, selectedSituationId]
  );

  useEffect(() => {
    if (view === 'detail' && selectedSituationId && !selectedSituation && !loadingFeed) {
      fetchSituationById(selectedSituationId)
        .then((found) => {
          if (found) {
            setSituations((prev) =>
              prev.some((s) => s.id === found.id) ? prev : [found, ...prev]
            );
          }
        })
        .catch(() => {
          // handled gracefully
        });
    }
  }, [view, selectedSituationId, selectedSituation, loadingFeed]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const filteredSituations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return situations
      .filter((s) => s.status === 'published')
      .filter((s) => (selectedCategory === 'all' ? true : s.categoryId === selectedCategory))
      .filter((s) => (onlyWithTruth ? Boolean(s.truthAfterDecision) : true))
      .filter((s) => (onlySaved ? savedIds.has(s.id) : true))
      .filter((s) => {
        if (!q) return true;
        return (
          s.title.toLowerCase().includes(q) ||
          s.content.toLowerCase().includes(q) ||
          getCategoryLabel(s.categoryId, lang).toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'most_voted') {
          if (b.totalVotes !== a.totalVotes) return b.totalVotes - a.totalVotes;
        }
        return (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0);
      });
  }, [situations, selectedCategory, onlyWithTruth, onlySaved, savedIds, searchQuery, sortBy, lang]);

  const mySituations = useMemo(
    () => situations.filter((s) => ownershipIds.has(s.id)),
    [situations, ownershipIds]
  );

  const savedSituations = useMemo(
    () => situations.filter((s) => savedIds.has(s.id)),
    [situations, savedIds]
  );

  const openSituation = useCallback((id: string) => {
    setSelectedSituationId(id);
    setView('detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const navigate = useCallback(
    (next: ViewKey) => {
      if ((next === 'create' || next === 'notifications' || next === 'profile') && !user) {
        setShowAuthModal(true);
        return;
      }
      setView(next);
      if (next !== 'detail') {
        const url = new URL(window.location.href);
        url.searchParams.delete('s');
        window.history.replaceState({}, '', url.toString());
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [user]
  );

  const handleVote = useCallback(
    async (situation: Situation, choice: VoteChoice) => {
      if (!profile) {
        setShowAuthModal(true);
        return;
      }
      if (profile.isSuspended) {
        notify(t('accountSuspended'), 'error');
        return;
      }
      setVotingId(situation.id);
      try {
        const updatedCounts = await castOrChangeVote({
          situation,
          profile,
          choice,
          alreadySubscribed: savedIds.has(situation.id),
        });
        setMyVotesMap((prev) => {
          const next = new Map(prev);
          next.set(situation.id, choice);
          return next;
        });
        setSituations((prev) =>
          prev.map((s) => (s.id === situation.id ? { ...s, ...updatedCounts } : s))
        );
      } catch {
        notify(t('errGeneric'), 'error');
      } finally {
        setVotingId(null);
      }
    },
    [profile, savedIds, notify, t]
  );

  const handleRemoveVote = useCallback(
    async (situation: Situation) => {
      if (!profile) return;
      setVotingId(situation.id);
      try {
        const updatedCounts = await removeVote({
          situationId: situation.id,
          userId: profile.id,
        });
        if (updatedCounts) {
          setMyVotesMap((prev) => {
            const next = new Map(prev);
            next.delete(situation.id);
            return next;
          });
          setSituations((prev) =>
            prev.map((s) => (s.id === situation.id ? { ...s, ...updatedCounts } : s))
          );
        }
      } catch {
        notify(t('errGeneric'), 'error');
      } finally {
        setVotingId(null);
      }
    },
    [profile, notify, t]
  );

  const handleToggleSave = useCallback(
    async (situation: Situation) => {
      if (!user) {
        setShowAuthModal(true);
        return;
      }
      const currentlySaved = savedIds.has(situation.id);
      try {
        const nextState = await toggleSaveSituation({
          userId: user.uid,
          situationId: situation.id,
          currentlySaved,
          alreadyVoted: myVotesMap.has(situation.id),
        });
        setSavedIds((prev) => {
          const next = new Set(prev);
          if (nextState) next.add(situation.id);
          else next.delete(situation.id);
          return next;
        });
      } catch {
        notify(t('errGeneric'), 'error');
      }
    },
    [user, savedIds, myVotesMap, notify, t]
  );

  const handleShare = useCallback(
    async (situation: Situation) => {
      const url = new URL(window.location.href);
      url.searchParams.set('s', situation.id);
      try {
        await navigator.clipboard.writeText(url.toString());
        notify(t('copiedLink'));
      } catch {
        notify(url.toString());
      }
    },
    [notify, t]
  );

  const handleCreateSituation = useCallback(
    async (input: {
      title: string;
      content: string;
      categoryId: CategoryId;
      isAnonymous: boolean;
    }) => {
      if (!profile) {
        setShowAuthModal(true);
        return;
      }
      if (profile.isSuspended) {
        notify(t('accountSuspended'), 'error');
        return;
      }
      const newId = await createSituation({ profile, ...input });
      setOwnershipIds((prev) => {
        const next = new Set(prev);
        next.add(newId);
        return next;
      });
      await loadFeed();
      setSelectedSituationId(newId);
      setView('detail');
      notify(t('situationPublished'));
    },
    [profile, loadFeed, notify, t]
  );

  const handleUpdateSituation = useCallback(
    async (
      situationId: string,
      patch: { title: string; content: string; categoryId: CategoryId }
    ) => {
      await updateSituation({ situationId, ...patch });
      setSituations((prev) =>
        prev.map((s) => (s.id === situationId ? { ...s, ...patch } : s))
      );
      notify(t('situationUpdated'));
    },
    [notify, t]
  );

  const handleSaveTruth = useCallback(
    async (situation: Situation, text: string) => {
      if (!profile) return;
      await saveTruthAfterDecision({ situation, truthText: text, actorProfile: profile });
      setSituations((prev) =>
        prev.map((s) =>
          s.id === situation.id
            ? { ...s, truthAfterDecision: text.trim(), truthUpdatedAt: new Date() }
            : s
        )
      );
      notify(t('truthSaved'));
    },
    [profile, notify, t]
  );

  const handleDeleteSituation = useCallback(
    async (situationId: string) => {
      await deleteSituation(situationId);
      setSituations((prev) => prev.filter((s) => s.id !== situationId));
      setOwnershipIds((prev) => {
        const next = new Set(prev);
        next.delete(situationId);
        return next;
      });
      setView('home');
      notify(t('situationDeleted'));
    },
    [notify, t]
  );

  const handleSubmitReport = useCallback(
    async (reason: ReportReason, details: string) => {
      if (!user || !reportTarget) return;
      const res = await submitReport({
        reporterId: user.uid,
        targetType: reportTarget.type,
        situationId: reportTarget.situationId,
        commentId: reportTarget.commentId ?? null,
        targetExcerpt: reportTarget.excerpt,
        reason,
        details,
      });
      if (res === 'duplicate') {
        notify(t('errDuplicateReport'), 'error');
      } else {
        notify(t('reportSubmitted'));
      }
    },
    [user, reportTarget, notify, t]
  );

  const handleSeedStarters = useCallback(async () => {
    if (!profile) return;
    setSeeding(true);
    try {
      const createdIds = await seedStarterSituations(profile);
      await loadFeed();
      setOwnershipIds((prev) => {
        const next = new Set(prev);
        createdIds.forEach((id) => next.add(id));
        return next;
      });
      notify(t('seedingDone'));
    } catch {
      notify(t('errGeneric'), 'error');
    } finally {
      setSeeding(false);
    }
  }, [profile, loadFeed, notify, t]);

  const cycleLanguage = () => {
    const order: LanguageCode[] = ['ar', 'en', 'fr'];
    const idx = order.indexOf(lang);
    setLanguage(order[(idx + 1) % order.length]);
  };

  return (
    <div className="min-h-screen bg-[#F7F6FB] text-[#1E2230] flex flex-col">
      {/* Top Bar — Strict 3-zone contract on desktop, compact 56px on mobile */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E6E3F0]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={() => navigate('home')}
            className="font-display text-lg font-bold tracking-tight text-[#1E2230] hover:text-[#6D5DF6] transition-colors whitespace-nowrap shrink-0"
          >
            {t('appName')}
          </button>

          {/* Zone 2: Desktop concise text nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#5A6072]">
            <button
              type="button"
              onClick={() => navigate('home')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                view === 'home'
                  ? 'border-[#6D5DF6] text-[#1E2230]'
                  : 'border-transparent hover:text-[#1E2230]'
              }`}
            >
              {t('tabHome')}
            </button>
            <button
              type="button"
              onClick={() => navigate('search')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                view === 'search'
                  ? 'border-[#6D5DF6] text-[#1E2230]'
                  : 'border-transparent hover:text-[#1E2230]'
              }`}
            >
              {t('tabSearch')}
            </button>
            <button
              type="button"
              onClick={() => navigate('notifications')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors inline-flex items-center gap-1.5 ${
                view === 'notifications'
                  ? 'border-[#6D5DF6] text-[#1E2230]'
                  : 'border-transparent hover:text-[#1E2230]'
              }`}
            >
              <span>{t('tabNotifications')}</span>
              {unreadCount > 0 && (
                <span className="text-xs font-semibold text-[#6D5DF6] tabular-nums">
                  ({unreadCount})
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => navigate('profile')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                view === 'profile'
                  ? 'border-[#6D5DF6] text-[#1E2230]'
                  : 'border-transparent hover:text-[#1E2230]'
              }`}
            >
              {t('tabProfile')}
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => navigate('admin')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  view === 'admin'
                    ? 'border-[#6D5DF6] text-[#1E2230]'
                    : 'border-transparent hover:text-[#1E2230]'
                }`}
              >
                {t('tabAdmin')}
              </button>
            )}
          </nav>

          {/* Zone 3: Single primary action (desktop) / compact language toggle (mobile) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={cycleLanguage}
              className="md:hidden min-h-[40px] px-2.5 rounded-xl text-xs font-semibold text-[#5A6072] hover:bg-[#F1EFF7] inline-flex items-center gap-1 whitespace-nowrap"
              aria-label={t('languageLabel')}
            >
              <Globe className="w-4 h-4" />
              <span>{lang.toUpperCase()}</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('create')}
              className="hidden md:inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-[#6D5DF6] text-white text-sm font-medium hover:bg-[#5243D8] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>{t('tabCreate')}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-12">
        {authError && (
          <div className="mb-5">
            <ErrorBanner
              message={t(authError as Parameters<typeof t>[0])}
              onDismiss={clearAuthError}
            />
          </div>
        )}

        <div className="flex flex-col lg:flex-row items-start gap-8">
          {/* Primary Feed / Route Column */}
          <div className="flex-1 min-w-0 w-full">
            {(view === 'home' || view === 'search') && (
              <div className="space-y-5">
                {/* Editorial Intro Banner (Home only) */}
                {view === 'home' && (
                  <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-2 border-b border-[#E6E3F0]">
                    <div className="max-w-xl">
                      <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#1E2230] leading-tight mb-1.5">
                        {t('appName')}
                      </h1>
                      <p className="text-sm sm:text-[15px] text-[#5A6072] leading-relaxed">
                        {t('tagline')}
                      </p>
                    </div>
                  </section>
                )}

                {/* Search Input (Explore view) */}
                {view === 'search' && (
                  <div className="relative">
                    <Search
                      className={`w-4 h-4 text-[#8B91A5] absolute top-1/2 -translate-y-1/2 ${
                        lang === 'ar' ? 'right-4' : 'left-4'
                      }`}
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={t('searchPlaceholder')}
                      className={`w-full min-h-[48px] bg-white rounded-2xl border border-[#E6E3F0] ${
                        lang === 'ar' ? 'pr-11 pl-4' : 'pl-11 pr-4'
                      } text-sm text-[#1E2230] placeholder:text-[#8B91A5] focus:border-[#6D5DF6] outline-none`}
                    />
                  </div>
                )}

                {/* Interactive Filter & Sort Toolbar */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex items-center gap-1 p-1 bg-[#EAE7F3] rounded-xl">
                      <button
                        type="button"
                        onClick={() => setSortBy('latest')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                          sortBy === 'latest'
                            ? 'bg-white text-[#1E2230] shadow-xs'
                            : 'text-[#5A6072] hover:text-[#1E2230]'
                        }`}
                      >
                        {t('latest')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSortBy('most_voted')}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                          sortBy === 'most_voted'
                            ? 'bg-white text-[#1E2230] shadow-xs'
                            : 'text-[#5A6072] hover:text-[#1E2230]'
                        }`}
                      >
                        {t('mostVoted')}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setOnlyWithTruth((prev) => !prev)}
                        className={`min-h-[36px] px-3 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap ${
                          onlyWithTruth
                            ? 'border-[#0F9D8A] bg-[#E6F7F4] text-[#0B7D6E]'
                            : 'border-[#E6E3F0] bg-white text-[#5A6072] hover:bg-[#FAFAFD]'
                        }`}
                      >
                        {t('withTruthOnly')}
                      </button>
                      {user && (
                        <button
                          type="button"
                          onClick={() => setOnlySaved((prev) => !prev)}
                          className={`min-h-[36px] px-3 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap ${
                            onlySaved
                              ? 'border-[#6D5DF6] bg-[#F1EEFF] text-[#5243D8]'
                              : 'border-[#E6E3F0] bg-white text-[#5A6072] hover:bg-[#FAFAFD]'
                          }`}
                        >
                          {t('savedOnly')}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Mobile horizontal category filter strip */}
                  <div className="lg:hidden flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
                    <button
                      type="button"
                      onClick={() => setSelectedCategory('all')}
                      className={`min-h-[36px] px-3.5 rounded-xl border text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                        selectedCategory === 'all'
                          ? 'border-[#6D5DF6] bg-[#6D5DF6] text-white'
                          : 'border-[#E6E3F0] bg-white text-[#5A6072]'
                      }`}
                    >
                      {t('all')}
                    </button>
                    {CATEGORIES.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedCategory(c.id)}
                        className={`min-h-[36px] px-3.5 rounded-xl border text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                          selectedCategory === c.id
                            ? 'border-[#6D5DF6] bg-[#6D5DF6] text-white'
                            : 'border-[#E6E3F0] bg-white text-[#5A6072]'
                        }`}
                      >
                        {getCategoryLabel(c.id, lang)}
                      </button>
                    ))}
                  </div>
                </div>

                {feedError && <ErrorBanner message={feedError} onRetry={loadFeed} />}

                {loadingFeed ? (
                  <LoadingState />
                ) : filteredSituations.length === 0 ? (
                  <EmptyState
                    icon={<Compass className="w-6 h-6" />}
                    title={
                      searchQuery || selectedCategory !== 'all' || onlyWithTruth
                        ? t('emptySearchTitle')
                        : t('emptyFeedTitle')
                    }
                    description={
                      searchQuery || selectedCategory !== 'all' || onlyWithTruth
                        ? t('emptySearchDesc')
                        : t('emptyFeedDesc')
                    }
                    action={
                      <>
                        <button
                          type="button"
                          onClick={() => navigate('create')}
                          className="inline-flex items-center gap-1.5 min-h-[42px] px-5 rounded-xl bg-[#6D5DF6] text-white text-sm font-medium hover:bg-[#5243D8]"
                        >
                          <Plus className="w-4 h-4" />
                          <span>{t('publishSituation')}</span>
                        </button>
                        {isAdmin && situations.length === 0 && (
                          <button
                            type="button"
                            disabled={seeding}
                            onClick={handleSeedStarters}
                            className="inline-flex items-center gap-1.5 min-h-[42px] px-5 rounded-xl bg-[#F1EEFF] text-[#5243D8] text-sm font-medium hover:bg-[#E4DFFE]"
                          >
                            {seeding ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Sparkles className="w-4 h-4" />
                            )}
                            <span>{t('seedStarterPosts')}</span>
                          </button>
                        )}
                      </>
                    }
                  />
                ) : (
                  <div className="space-y-4">
                    {filteredSituations.map((situation) => (
                      <SituationCard
                        key={situation.id}
                        situation={situation}
                        isOwner={ownershipIds.has(situation.id)}
                        myVote={myVotesMap.get(situation.id) ?? null}
                        isSaved={savedIds.has(situation.id)}
                        votingBusy={votingId === situation.id}
                        onOpen={openSituation}
                        onVote={handleVote}
                        onRemoveVote={handleRemoveVote}
                        onToggleSave={handleToggleSave}
                        onShare={handleShare}
                        onReport={(s) => {
                          if (!user) {
                            setShowAuthModal(true);
                            return;
                          }
                          setReportTarget({
                            type: 'situation',
                            situationId: s.id,
                            excerpt: s.title,
                          });
                        }}
                      />
                    ))}

                    {hasMoreFeed && (
                      <div className="pt-2 text-center">
                        <button
                          type="button"
                          disabled={loadingMoreFeed}
                          onClick={() => void handleLoadMoreFeed()}
                          className="inline-flex items-center gap-2 min-h-[42px] px-6 rounded-xl bg-white border border-[#E6E3F0] text-sm font-medium text-[#5A6072] hover:bg-[#F7F6FB] hover:text-[#1E2230] disabled:opacity-60 transition-colors"
                        >
                          {loadingMoreFeed && <Loader2 className="w-4 h-4 animate-spin" />}
                          <span>{t('loadMore')}</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {view === 'detail' && selectedSituation && (
              <SituationDetailView
                situation={selectedSituation}
                isOwner={ownershipIds.has(selectedSituation.id)}
                isAdmin={isAdmin}
                myVote={myVotesMap.get(selectedSituation.id) ?? null}
                isSaved={savedIds.has(selectedSituation.id)}
                profile={profile}
                votingBusy={votingId === selectedSituation.id}
                onBack={() => navigate('home')}
                onRequireAuth={() => setShowAuthModal(true)}
                onVote={handleVote}
                onRemoveVote={handleRemoveVote}
                onToggleSave={handleToggleSave}
                onShare={handleShare}
                onReportSituation={(s) => {
                  if (!user) {
                    setShowAuthModal(true);
                    return;
                  }
                  setReportTarget({
                    type: 'situation',
                    situationId: s.id,
                    excerpt: s.title,
                  });
                }}
                onReportComment={(c: CommentItem, s: Situation) => {
                  if (!user) {
                    setShowAuthModal(true);
                    return;
                  }
                  setReportTarget({
                    type: 'comment',
                    situationId: s.id,
                    commentId: c.id,
                    excerpt: c.content,
                  });
                }}
                onUpdateSituation={handleUpdateSituation}
                onSaveTruth={handleSaveTruth}
                onDeleteSituation={handleDeleteSituation}
                onCommentCountChange={(sid, delta) =>
                  setSituations((prev) =>
                    prev.map((s) =>
                      s.id === sid
                        ? { ...s, commentsCount: Math.max(0, s.commentsCount + delta) }
                        : s
                    )
                  )
                }
                onNotify={notify}
              />
            )}

            {view === 'detail' && !selectedSituation && (
              <LoadingState />
            )}

            {view === 'create' && (
              <CreateSituationView
                onSubmit={handleCreateSituation}
                onCancel={() => navigate('home')}
              />
            )}

            {view === 'notifications' && user && (
              <NotificationsView
                items={allNotifications}
                hasMore={hasMoreNotifs}
                loadingMore={loadingMoreNotifs}
                onLoadMore={() => void handleLoadMoreNotifications()}
                onOpenSituation={async (item) => {
                  if (!item.isRead) {
                    await markNotificationRead(user.uid, item.id);
                  }
                  if (item.situationId) {
                    openSituation(item.situationId);
                  }
                }}
                onMarkAllRead={async () => {
                  await markAllNotificationsRead(user.uid, allNotifications);
                }}
              />
            )}

            {view === 'profile' && profile && (
              <ProfileView
                profile={profile}
                mySituations={mySituations}
                savedSituations={savedSituations}
                ownershipIds={ownershipIds}
                myVotesMap={myVotesMap}
                savedIds={savedIds}
                votingId={votingId}
                onUpdateProfile={updateProfile}
                onSignOut={async () => {
                  await signOut();
                  setView('home');
                }}
                onOpenSituation={openSituation}
                onVote={handleVote}
                onRemoveVote={handleRemoveVote}
                onToggleSave={handleToggleSave}
                onShare={handleShare}
                onReport={(s) =>
                  setReportTarget({
                    type: 'situation',
                    situationId: s.id,
                    excerpt: s.title,
                  })
                }
                onNotify={notify}
              />
            )}

            {view === 'admin' && (
              isAdmin && user ? (
                <AdminView
                  adminUid={user.uid}
                  onRefreshFeed={loadFeed}
                  onNotify={notify}
                />
              ) : (
                <EmptyState
                  icon={<ShieldCheck className="w-6 h-6" />}
                  title={t('adminTitle')}
                  description={t('adminAccessDenied')}
                />
              )
            )}
          </div>

          {/* Desktop Contextual Sidebar */}
          <aside className="hidden lg:block w-[272px] shrink-0 space-y-5 sticky top-24">
            {/* Account / Google Sign-In Card */}
            {!authReady ? (
              <div className="bg-white rounded-2xl border border-[#E6E3F0] p-5 text-center text-xs text-[#8B91A5]">
                {t('loading')}
              </div>
            ) : !user ? (
              <div className="bg-white rounded-2xl border border-[#E6E3F0] p-5 space-y-3">
                <h3 className="font-display text-sm font-semibold text-[#1E2230]">
                  {t('signInPromptTitle')}
                </h3>
                <p className="text-xs text-[#5A6072] leading-relaxed">
                  {t('signInPromptDesc')}
                </p>
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  className="w-full min-h-[42px] px-4 rounded-xl bg-[#6D5DF6] text-white text-xs font-semibold hover:bg-[#5243D8] transition-colors"
                >
                  {t('signInWithGoogle')}
                </button>
              </div>
            ) : (
              profile && (
                <div className="bg-white rounded-2xl border border-[#E6E3F0] p-5 space-y-3">
                  <button
                    type="button"
                    onClick={() => navigate('profile')}
                    className="w-full flex items-center gap-3 text-start group"
                  >
                    {profile.avatarUrl ? (
                      <img
                        src={profile.avatarUrl}
                        alt={profile.displayName}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-full object-cover border border-[#E6E3F0]"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-[#F1EEFF] text-[#5243D8] flex items-center justify-center font-display font-bold text-sm">
                        {profile.displayName.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#1E2230] truncate group-hover:text-[#6D5DF6]">
                        {profile.displayName}
                      </p>
                      <p className="text-xs text-[#8B91A5] truncate">@{profile.username}</p>
                    </div>
                  </button>
                  <div className="flex items-center justify-between text-xs text-[#5A6072] pt-2 border-t border-[#F1EFF7]">
                    <span className="tabular-nums">
                      {mySituations.length} {t('totalPostsStat')}
                    </span>
                    <span className="tabular-nums">
                      {savedSituations.length} {t('totalSavedStat')}
                    </span>
                  </div>
                </div>
              )
            )}

            {/* Category Navigation */}
            <div className="bg-white rounded-2xl border border-[#E6E3F0] p-4">
              <h3 className="font-display text-xs font-semibold text-[#8B91A5] px-2.5 mb-2">
                {t('categoriesHeading')}
              </h3>
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('all');
                    if (view !== 'home' && view !== 'search') navigate('home');
                  }}
                  className={`w-full text-start px-3 py-2 rounded-xl text-sm transition-colors ${
                    selectedCategory === 'all'
                      ? 'bg-[#F1EEFF] text-[#5243D8] font-medium'
                      : 'text-[#5A6072] hover:bg-[#F7F6FB] hover:text-[#1E2230]'
                  }`}
                >
                  {t('all')}
                </button>
                {CATEGORIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(c.id);
                      if (view !== 'home' && view !== 'search') navigate('home');
                    }}
                    className={`w-full text-start px-3 py-2 rounded-xl text-sm transition-colors ${
                      selectedCategory === c.id
                        ? 'bg-[#F1EEFF] text-[#5243D8] font-medium'
                        : 'text-[#5A6072] hover:bg-[#F7F6FB] hover:text-[#1E2230]'
                    }`}
                  >
                    {getCategoryLabel(c.id, lang)}
                  </button>
                ))}
              </div>
            </div>

            {/* Language Switcher */}
            <div className="bg-white rounded-2xl border border-[#E6E3F0] p-4 space-y-2.5">
              <div className="flex items-center gap-1.5 px-1 text-xs font-semibold text-[#8B91A5]">
                <Globe className="w-3.5 h-3.5" />
                <span>{t('languageLabel')}</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { code: 'ar', label: 'العربية' },
                    { code: 'en', label: 'EN' },
                    { code: 'fr', label: 'FR' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => setLanguage(item.code)}
                    className={`py-2 rounded-xl text-xs font-medium transition-colors ${
                      lang === item.code
                        ? 'bg-[#6D5DF6] text-white'
                        : 'bg-[#F7F6FB] text-[#5A6072] hover:bg-[#F1EFF7]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </main>

      {/* Fixed Bottom Tab Bar (Mobile < md only) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E6E3F0]">
        <div className="grid grid-cols-5 h-16 items-center">
          <button
            type="button"
            onClick={() => navigate('home')}
            className={`h-full flex flex-col items-center justify-center gap-1 text-[10px] font-medium ${
              view === 'home' ? 'text-[#6D5DF6]' : 'text-[#8B91A5]'
            }`}
          >
            <Home className="w-5 h-5" />
            <span>{t('tabHome')}</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('search')}
            className={`h-full flex flex-col items-center justify-center gap-1 text-[10px] font-medium ${
              view === 'search' ? 'text-[#6D5DF6]' : 'text-[#8B91A5]'
            }`}
          >
            <Search className="w-5 h-5" />
            <span>{t('tabSearch')}</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('create')}
            className="h-full flex flex-col items-center justify-center gap-1 text-[10px] font-medium text-[#6D5DF6]"
          >
            <span className="w-9 h-9 rounded-full bg-[#6D5DF6] text-white flex items-center justify-center shadow-xs">
              <Plus className="w-5 h-5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => navigate('notifications')}
            className={`relative h-full flex flex-col items-center justify-center gap-1 text-[10px] font-medium ${
              view === 'notifications' ? 'text-[#6D5DF6]' : 'text-[#8B91A5]'
            }`}
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-2 end-4 min-w-[16px] h-4 px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
            <span>{t('tabNotifications')}</span>
          </button>

          <button
            type="button"
            onClick={() => navigate(isAdmin && view === 'profile' ? 'admin' : 'profile')}
            className={`h-full flex flex-col items-center justify-center gap-1 text-[10px] font-medium ${
              view === 'profile' || view === 'admin' ? 'text-[#6D5DF6]' : 'text-[#8B91A5]'
            }`}
          >
            <User className="w-5 h-5" />
            <span>{t('tabProfile')}</span>
          </button>
        </div>
      </nav>

      {/* Modals & Toasts */}
      {showAuthModal && (
        <AuthPromptModal
          onClose={() => setShowAuthModal(false)}
          onSignIn={signInWithGoogle}
        />
      )}

      {reportTarget && (
        <ReportModal
          onClose={() => setReportTarget(null)}
          onSubmit={handleSubmitReport}
        />
      )}

      {toast && (
        <Toast
          message={toast.message}
          tone={toast.tone}
          onClose={() => setToast(null)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <I18nProvider>
        <AuthProvider>
          <AppShell />
        </AuthProvider>
      </I18nProvider>
    </ErrorBoundary>
  );
}
