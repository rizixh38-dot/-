import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  CornerDownLeft,
  CornerDownRight,
  Edit3,
  Flag,
  Loader2,
  MessageCircle,
  Send,
  Share2,
  Trash2,
  UserRound,
} from 'lucide-react';
import {
  CategoryId,
  CommentItem,
  Profile,
  Situation,
  VoteChoice,
} from '@/src/types/database';
import { useI18n } from '@/src/i18n/I18nContext';
import { getCategoryLabel } from '@/src/i18n/translations';
import { formatRelativeTime } from '@/src/utils/votes';
import { validateComment } from '@/src/utils/validation';
import { DocumentSnapshot } from 'firebase/firestore';
import {
  addComment,
  deleteComment,
  fetchCommentsPage,
} from '@/src/services/commentsService';
import { VotePanel } from './VotePanel';
import { EmptyState, ErrorBanner, LoadingState } from './FeedbackStates';
import { EditSituationModal, TruthAfterDecisionModal } from './Modals';

interface SituationDetailViewProps {
  situation: Situation;
  isOwner: boolean;
  isAdmin: boolean;
  myVote: VoteChoice | null;
  isSaved: boolean;
  profile: Profile | null;
  votingBusy: boolean;
  onBack: () => void;
  onRequireAuth: () => void;
  onVote: (situation: Situation, choice: VoteChoice) => void;
  onRemoveVote: (situation: Situation) => void;
  onToggleSave: (situation: Situation) => void;
  onShare: (situation: Situation) => void;
  onReportSituation: (situation: Situation) => void;
  onReportComment: (comment: CommentItem, situation: Situation) => void;
  onUpdateSituation: (
    situationId: string,
    patch: { title: string; content: string; categoryId: CategoryId }
  ) => Promise<void>;
  onSaveTruth: (situation: Situation, text: string) => Promise<void>;
  onDeleteSituation: (situationId: string) => Promise<void>;
  onCommentCountChange: (situationId: string, delta: number) => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function SituationDetailView({
  situation,
  isOwner,
  isAdmin,
  myVote,
  isSaved,
  profile,
  votingBusy,
  onBack,
  onRequireAuth,
  onVote,
  onRemoveVote,
  onToggleSave,
  onShare,
  onReportSituation,
  onReportComment,
  onUpdateSituation,
  onSaveTruth,
  onDeleteSituation,
  onCommentCountChange,
  onNotify,
}: SituationDetailViewProps) {
  const { lang, isRTL, t } = useI18n();
  const BackIcon = isRTL ? ArrowRight : ArrowLeft;
  const ReplyIcon = isRTL ? CornerDownLeft : CornerDownRight;

  const [comments, setComments] = useState<CommentItem[]>([]);
  const [commentsCursor, setCommentsCursor] = useState<DocumentSnapshot | null>(null);
  const [hasMoreComments, setHasMoreComments] = useState(false);
  const [loadingMoreComments, setLoadingMoreComments] = useState(false);
  const [loadingComments, setLoadingComments] = useState(true);
  const [commentsError, setCommentsError] = useState<string | null>(null);
  const [newComment, setNewComment] = useState('');
  const [replyTarget, setReplyTarget] = useState<CommentItem | null>(null);
  const [replyText, setReplyText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);

  const [showEditModal, setShowEditModal] = useState(false);
  const [showTruthModal, setShowTruthModal] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadComments = useCallback(async () => {
    setLoadingComments(true);
    setCommentsError(null);
    try {
      const page = await fetchCommentsPage({ situationId: situation.id });
      setComments(page.items);
      setCommentsCursor(page.lastDoc);
      setHasMoreComments(page.hasMore);
    } catch {
      setCommentsError(t('errGeneric'));
    } finally {
      setLoadingComments(false);
    }
  }, [situation.id, t]);

  const handleLoadMoreComments = useCallback(async () => {
    if (!commentsCursor || loadingMoreComments) return;
    setLoadingMoreComments(true);
    try {
      const page = await fetchCommentsPage({
        situationId: situation.id,
        cursor: commentsCursor,
      });
      setComments((prev) => {
        const seen = new Set(prev.map((c) => c.id));
        const next = [...prev];
        page.items.forEach((c) => {
          if (!seen.has(c.id)) next.push(c);
        });
        return next;
      });
      setCommentsCursor(page.lastDoc);
      setHasMoreComments(page.hasMore);
    } catch {
      onNotify(t('errGeneric'), 'error');
    } finally {
      setLoadingMoreComments(false);
    }
  }, [commentsCursor, loadingMoreComments, situation.id, onNotify, t]);

  useEffect(() => {
    void loadComments();
  }, [loadComments]);

  const handleAddTopComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) {
      onRequireAuth();
      return;
    }
    const errKey = validateComment(newComment);
    if (errKey) {
      onNotify(t(errKey as Parameters<typeof t>[0]), 'error');
      return;
    }
    setSubmittingComment(true);
    try {
      const created = await addComment({
        situation,
        profile,
        content: newComment,
      });
      setComments((prev) => [...prev, created]);
      setNewComment('');
      onCommentCountChange(situation.id, 1);
    } catch {
      onNotify(t('errGeneric'), 'error');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleAddReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) {
      onRequireAuth();
      return;
    }
    if (!replyTarget) return;
    const errKey = validateComment(replyText);
    if (errKey) {
      onNotify(t(errKey as Parameters<typeof t>[0]), 'error');
      return;
    }
    setSubmittingComment(true);
    try {
      const created = await addComment({
        situation,
        profile,
        content: replyText,
        parentId: replyTarget.parentId ?? replyTarget.id,
        parentAuthorId: replyTarget.authorId,
      });
      setComments((prev) => [...prev, created]);
      setReplyTarget(null);
      setReplyText('');
      onCommentCountChange(situation.id, 1);
    } catch {
      onNotify(t('errGeneric'), 'error');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleDeleteComment = async (comment: CommentItem) => {
    try {
      await deleteComment(situation.id, comment.id);
      setComments((prev) => prev.filter((c) => c.id !== comment.id));
      onCommentCountChange(situation.id, -1);
    } catch {
      onNotify(t('errGeneric'), 'error');
    }
  };

  const handleDeletePost = async () => {
    setDeleting(true);
    try {
      await onDeleteSituation(situation.id);
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  const rootComments = comments.filter((c) => !c.parentId);
  const repliesByParent = new Map<string, CommentItem[]>();
  comments
    .filter((c) => Boolean(c.parentId))
    .forEach((c) => {
      const pid = c.parentId as string;
      const list = repliesByParent.get(pid) ?? [];
      list.push(c);
      repliesByParent.set(pid, list);
    });

  const authorLabel = situation.isAnonymous
    ? t('anonymous')
    : situation.authorDisplayName || situation.authorUsername || t('anonymous');

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 min-h-[40px] px-3 rounded-xl text-sm font-medium text-[#5A6072] hover:bg-white hover:text-[#1E2230] transition-colors"
        >
          <BackIcon className="w-4 h-4" />
          <span>{t('back')}</span>
        </button>

        <div className="flex items-center gap-1.5">
          {isOwner && situation.status !== 'removed' && (
            <>
              <button
                type="button"
                onClick={() => setShowEditModal(true)}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl text-xs font-medium text-[#5A6072] hover:bg-white hover:text-[#1E2230] transition-colors"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{t('edit')}</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl text-xs font-medium text-[#DC2626] hover:bg-[#FEECEC] transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t('delete')}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {confirmDelete && (
        <div className="bg-[#FEECEC] border border-[#FECACA] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-[#991B1B] font-medium">{t('deleteSituationConfirm')}</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="px-3.5 py-2 rounded-xl bg-white text-xs font-medium text-[#5A6072] border border-[#FECACA]"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={handleDeletePost}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#DC2626] text-white text-xs font-medium hover:bg-[#B91C1C]"
            >
              {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {t('confirm')}
            </button>
          </div>
        </div>
      )}

      {/* Main Situation Card */}
      <article className="bg-white rounded-2xl border border-[#E6E3F0] p-6 sm:p-8 space-y-6">
        <div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5A6072] mb-3">
            <span className="font-medium text-[#5243D8]">
              {getCategoryLabel(situation.categoryId, lang)}
            </span>
            <span aria-hidden="true" className="text-[#C8C3D9]">
              ·
            </span>
            <span className="inline-flex items-center gap-1">
              {situation.isAnonymous && <UserRound className="w-3.5 h-3.5 text-[#8B91A5]" />}
              <span>{authorLabel}</span>
            </span>
            {situation.createdAt && (
              <>
                <span aria-hidden="true" className="text-[#C8C3D9]">
                  ·
                </span>
                <span>{formatRelativeTime(situation.createdAt, lang)}</span>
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
          </div>

          <h1 className="font-display text-2xl sm:text-[28px] font-bold text-[#1E2230] leading-snug mb-4">
            {situation.title}
          </h1>

          <p className="text-[15px] sm:text-base text-[#363B4B] leading-[1.85] whitespace-pre-line">
            {situation.content}
          </p>
        </div>

        {/* Full Vote Panel */}
        <div className="pt-5 border-t border-[#F1EFF7]">
          <VotePanel
            confrontCount={situation.confrontCount}
            walkAwayCount={situation.walkAwayCount}
            clarifyCount={situation.clarifyCount}
            myVote={myVote}
            disabled={votingBusy}
            onVote={(choice) => onVote(situation, choice)}
            onRemoveVote={() => onRemoveVote(situation)}
          />
        </div>

        {/* Action row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#F1EFF7]">
          <div className="flex items-center gap-2 text-xs text-[#5A6072]">
            <MessageCircle className="w-4 h-4" />
            <span className="tabular-nums">
              {situation.commentsCount} {t('commentsCountLabel')}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleSave(situation)}
              className={`inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl text-xs font-medium transition-colors ${
                isSaved
                  ? 'bg-[#F1EEFF] text-[#5243D8]'
                  : 'bg-[#F7F6FB] text-[#5A6072] hover:bg-[#F1EFF7] hover:text-[#1E2230]'
              }`}
            >
              {isSaved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
              <span>{isSaved ? t('saved') : t('savePost')}</span>
            </button>

            <button
              type="button"
              onClick={() => onShare(situation)}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-[#F7F6FB] text-[#5A6072] hover:bg-[#F1EFF7] hover:text-[#1E2230] text-xs font-medium transition-colors"
            >
              <Share2 className="w-4 h-4" />
              <span>{t('share')}</span>
            </button>

            {!isOwner && (
              <button
                type="button"
                onClick={() => onReportSituation(situation)}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-xl bg-[#F7F6FB] text-[#8B91A5] hover:bg-[#FEECEC] hover:text-[#DC2626] text-xs font-medium transition-colors"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>{t('report')}</span>
              </button>
            )}
          </div>
        </div>
      </article>

      {/* Truth After Decision Section (Standalone surface contrast, no thick border-l-4!) */}
      {(situation.truthAfterDecision || isOwner) && (
        <section className="bg-[#E6F7F4] rounded-2xl border border-[#BFE9E2] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2 text-[#0B7D6E]">
              <CheckCircle2 className="w-5 h-5" />
              <h2 className="font-display text-base font-semibold">{t('truthTitle')}</h2>
            </div>

            {isOwner && situation.status !== 'removed' && (
              <button
                type="button"
                onClick={() => setShowTruthModal(true)}
                className="px-3.5 py-2 rounded-xl bg-[#0F9D8A] text-white text-xs font-medium hover:bg-[#0B7D6E] transition-colors whitespace-nowrap"
              >
                {situation.truthAfterDecision ? t('truthEditBtn') : t('truthAddBtn')}
              </button>
            )}
          </div>

          {situation.truthAfterDecision ? (
            <div className="space-y-2">
              <p className="text-[15px] text-[#11423B] leading-[1.8] whitespace-pre-line">
                {situation.truthAfterDecision}
              </p>
              {situation.truthUpdatedAt && (
                <p className="text-xs text-[#2E6F66]">
                  {t('truthUpdatedAt')} · {formatRelativeTime(situation.truthUpdatedAt, lang)}
                </p>
              )}
            </div>
          ) : (
            <p className="text-sm text-[#2E6F66] leading-relaxed">{t('truthEmptyOwner')}</p>
          )}
        </section>
      )}

      {/* Comments & Threaded Replies */}
      <section className="bg-white rounded-2xl border border-[#E6E3F0] p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-[#1E2230]">
            {t('commentsTitle')}
          </h2>
          <span className="text-xs text-[#8B91A5] tabular-nums">{comments.length}</span>
        </div>

        {/* Add top-level comment */}
        <form onSubmit={handleAddTopComment} className="space-y-2.5">
          <textarea
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            maxLength={1500}
            rows={3}
            placeholder={t('writeCommentPlaceholder')}
            onFocus={() => {
              if (!profile) onRequireAuth();
            }}
            className="w-full rounded-xl border border-[#E6E3F0] bg-[#FAFAFD] px-4 py-3 text-sm text-[#1E2230] placeholder:text-[#8B91A5] focus:bg-white focus:border-[#6D5DF6] outline-none resize-none leading-relaxed"
          />
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-[#8B91A5] tabular-nums">
              {newComment.trim().length} / 1500
            </span>
            <button
              type="submit"
              disabled={submittingComment || !newComment.trim()}
              className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl bg-[#6D5DF6] text-white text-sm font-medium hover:bg-[#5243D8] disabled:opacity-50 transition-colors"
            >
              {submittingComment ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>{t('send')}</span>
            </button>
          </div>
        </form>

        {commentsError && <ErrorBanner message={commentsError} onRetry={loadComments} />}

        {loadingComments ? (
          <LoadingState />
        ) : rootComments.length === 0 ? (
          <EmptyState
            icon={<MessageCircle className="w-6 h-6" />}
            title={t('noCommentsYet')}
            description={t('voteHeading')}
          />
        ) : (
          <div className="divide-y divide-[#F1EFF7]">
            {rootComments.map((comment) => {
              const replies = repliesByParent.get(comment.id) ?? [];
              const canDelete = profile?.id === comment.authorId || isAdmin;
              return (
                <div key={comment.id} className="py-4 first:pt-2 last:pb-0 space-y-3">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#5A6072]">
                        <span className="font-semibold text-[#1E2230]">
                          {comment.authorDisplayName}
                        </span>
                        <span aria-hidden="true" className="text-[#C8C3D9]">
                          ·
                        </span>
                        <span>@{comment.authorUsername}</span>
                        {comment.createdAt && (
                          <>
                            <span aria-hidden="true" className="text-[#C8C3D9]">
                              ·
                            </span>
                            <span>{formatRelativeTime(comment.createdAt, lang)}</span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        {profile && profile.id !== comment.authorId && (
                          <button
                            type="button"
                            onClick={() => onReportComment(comment, situation)}
                            aria-label={t('report')}
                            className="p-1.5 rounded-lg text-[#8B91A5] hover:text-[#DC2626] hover:bg-[#FEECEC]"
                          >
                            <Flag className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDeleteComment(comment)}
                            aria-label={t('delete')}
                            className="p-1.5 rounded-lg text-[#8B91A5] hover:text-[#DC2626] hover:bg-[#FEECEC]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-sm text-[#363B4B] leading-relaxed whitespace-pre-line mb-2">
                      {comment.content}
                    </p>

                    <button
                      type="button"
                      onClick={() => {
                        if (!profile) {
                          onRequireAuth();
                          return;
                        }
                        setReplyTarget(comment);
                        setReplyText('');
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#5243D8] hover:underline"
                    >
                      <ReplyIcon className="w-3.5 h-3.5" />
                      <span>{t('reply')}</span>
                    </button>
                  </div>

                  {/* Replies */}
                  {replies.length > 0 && (
                    <div className="ms-6 sm:ms-8 space-y-3 pt-2 border-t border-[#F7F6FB]">
                      {replies.map((reply) => {
                        const canDeleteReply = profile?.id === reply.authorId || isAdmin;
                        return (
                          <div key={reply.id} className="bg-[#FAFAFD] rounded-xl p-3.5">
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#5A6072]">
                                <span className="font-semibold text-[#1E2230]">
                                  {reply.authorDisplayName}
                                </span>
                                {reply.createdAt && (
                                  <>
                                    <span aria-hidden="true" className="text-[#C8C3D9]">
                                      ·
                                    </span>
                                    <span>{formatRelativeTime(reply.createdAt, lang)}</span>
                                  </>
                                )}
                              </div>
                              <div className="flex items-center gap-1">
                                {profile && profile.id !== reply.authorId && (
                                  <button
                                    type="button"
                                    onClick={() => onReportComment(reply, situation)}
                                    aria-label={t('report')}
                                    className="p-1 rounded-lg text-[#8B91A5] hover:text-[#DC2626]"
                                  >
                                    <Flag className="w-3 h-3" />
                                  </button>
                                )}
                                {canDeleteReply && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteComment(reply)}
                                    aria-label={t('delete')}
                                    className="p-1 rounded-lg text-[#8B91A5] hover:text-[#DC2626]"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </div>
                            <p className="text-sm text-[#363B4B] leading-relaxed whitespace-pre-line">
                              {reply.content}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Inline reply box */}
                  {replyTarget?.id === comment.id && (
                    <form onSubmit={handleAddReply} className="ms-6 sm:ms-8 flex gap-2">
                      <input
                        type="text"
                        autoFocus
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        maxLength={1500}
                        placeholder={`${t('writeReplyPlaceholder')} (${comment.authorDisplayName})`}
                        className="flex-1 min-w-0 rounded-xl border border-[#D8D2FC] bg-white px-3.5 py-2 text-sm text-[#1E2230] outline-none focus:border-[#6D5DF6]"
                      />
                      <button
                        type="submit"
                        disabled={submittingComment || !replyText.trim()}
                        className="px-4 py-2 rounded-xl bg-[#6D5DF6] text-white text-xs font-medium hover:bg-[#5243D8] disabled:opacity-50 shrink-0"
                      >
                        {t('send')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setReplyTarget(null)}
                        className="px-3 py-2 rounded-xl text-xs font-medium text-[#5A6072] hover:bg-[#F1EFF7] shrink-0"
                      >
                        {t('cancel')}
                      </button>
                    </form>
                  )}
                </div>
              );
            })}

            {hasMoreComments && (
              <div className="pt-4 text-center">
                <button
                  type="button"
                  disabled={loadingMoreComments}
                  onClick={() => void handleLoadMoreComments()}
                  className="inline-flex items-center gap-2 min-h-[40px] px-5 rounded-xl bg-[#F7F6FB] border border-[#E6E3F0] text-xs font-medium text-[#5A6072] hover:bg-[#F1EFF7] hover:text-[#1E2230] disabled:opacity-60"
                >
                  {loadingMoreComments && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{t('loadMore')}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {showEditModal && (
        <EditSituationModal
          situation={situation}
          onClose={() => setShowEditModal(false)}
          onSave={(patch) => onUpdateSituation(situation.id, patch)}
        />
      )}

      {showTruthModal && (
        <TruthAfterDecisionModal
          initialText={situation.truthAfterDecision ?? ''}
          onClose={() => setShowTruthModal(false)}
          onSave={(text) => onSaveTruth(situation, text)}
        />
      )}
    </div>
  );
}
