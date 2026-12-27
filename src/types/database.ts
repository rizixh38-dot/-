export type LanguageCode = 'ar' | 'en' | 'fr';
export type VoteChoice = 'confront' | 'walk_away' | 'clarify';
export type ContentStatus = 'published' | 'hidden' | 'removed';
export type ReportTargetType = 'situation' | 'comment';
export type ReportReason =
  | 'spam'
  | 'harassment'
  | 'hate_speech'
  | 'misinformation'
  | 'inappropriate'
  | 'other';
export type ReportStatus = 'pending' | 'reviewed_removed' | 'dismissed';
export type NotificationType =
  | 'vote'
  | 'comment'
  | 'reply'
  | 'truth_update'
  | 'moderation';

export type CategoryId =
  | 'work'
  | 'family'
  | 'relationships'
  | 'friendship'
  | 'money'
  | 'study'
  | 'ethics'
  | 'other';

export interface CategoryMeta {
  id: CategoryId;
  name_ar: string;
  name_en: string;
  name_fr: string;
}

export const CATEGORIES: CategoryMeta[] = [
  { id: 'work', name_ar: 'العمل والمهنة', name_en: 'Work & Career', name_fr: 'Travail & Carrière' },
  { id: 'family', name_ar: 'العائلة', name_en: 'Family', name_fr: 'Famille' },
  { id: 'relationships', name_ar: 'العلاقات', name_en: 'Relationships', name_fr: 'Relations' },
  { id: 'friendship', name_ar: 'الصداقة', name_en: 'Friendship', name_fr: 'Amitié' },
  { id: 'money', name_ar: 'المال والالتزامات', name_en: 'Money & Finance', name_fr: 'Argent & Finances' },
  { id: 'study', name_ar: 'الدراسة', name_en: 'Education', name_fr: 'Études' },
  { id: 'ethics', name_ar: 'مواقف أخلاقية', name_en: 'Ethical Dilemmas', name_fr: 'Dilemmes éthiques' },
  { id: 'other', name_ar: 'أخرى', name_en: 'Other', name_fr: 'Autre' },
];

export const ADMIN_EMAIL = 'rizixh38@gmail.com';

export interface Profile {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  preferredLanguage: LanguageCode;
  isSuspended: boolean;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface Situation {
  id: string;
  authorId: string;
  authorUsername: string | null;
  authorDisplayName: string | null;
  authorAvatarUrl: string | null;
  categoryId: CategoryId;
  title: string;
  content: string;
  isAnonymous: boolean;
  truthAfterDecision: string | null;
  truthUpdatedAt: Date | null;
  status: ContentStatus;
  confrontCount: number;
  walkAwayCount: number;
  clarifyCount: number;
  totalVotes: number;
  commentsCount: number;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface CommentItem {
  id: string;
  situationId: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatarUrl: string | null;
  parentId: string | null;
  content: string;
  status: ContentStatus;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  actorId: string | null;
  actorName: string | null;
  situationId: string | null;
  situationTitle: string;
  commentId: string | null;
  type: NotificationType;
  isRead: boolean;
  createdAt: Date | null;
}

export interface ReportItem {
  id: string;
  reporterId: string;
  targetType: ReportTargetType;
  situationId: string;
  commentId: string | null;
  targetExcerpt: string;
  reason: ReportReason;
  details: string;
  status: ReportStatus;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  createdAt: Date | null;
}
