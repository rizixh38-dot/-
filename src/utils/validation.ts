import { CategoryId } from '@/src/types/database';

const VALID_CATEGORIES = new Set<string>([
  'work',
  'family',
  'relationships',
  'friendship',
  'money',
  'study',
  'ethics',
  'other',
]);

export const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,30}$/;

export function validateUsername(username: string): string | null {
  const trimmed = username.trim();
  if (!USERNAME_REGEX.test(trimmed)) return 'errUsernameInvalid';
  return null;
}

export function validateDisplayName(displayName: string): string | null {
  const len = displayName.trim().length;
  if (len < 2 || len > 50) return 'errDisplayNameInvalid';
  return null;
}

export function validateBio(bio: string): string | null {
  if (bio.length > 300) return 'errBioTooLong';
  return null;
}

export function validateSituationInput(input: {
  title: string;
  content: string;
  categoryId: CategoryId | string;
}): string | null {
  const titleLen = input.title.trim().length;
  const contentLen = input.content.trim().length;
  if (titleLen < 5 || titleLen > 160) return 'errTitleInvalid';
  if (!VALID_CATEGORIES.has(input.categoryId)) return 'errCategoryRequired';
  if (contentLen < 15 || contentLen > 3000) return 'errContentInvalid';
  return null;
}

export function validateTruthUpdate(text: string): string | null {
  const len = text.trim().length;
  if (len < 5 || len > 2000) return 'errTruthInvalid';
  return null;
}

export function validateComment(text: string): string | null {
  const len = text.trim().length;
  if (len < 1 || len > 1500) return 'errCommentInvalid';
  return null;
}

export function validateReportDetails(details: string): string | null {
  if (details.length > 500) return 'errGeneric';
  return null;
}

export function sanitizeUsernameFromEmail(email: string | null | undefined, uid: string): string {
  const prefix = (email ?? '').split('@')[0] ?? '';
  const cleaned = prefix.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20);
  if (cleaned.length >= 3) {
    return `${cleaned}_${uid.slice(0, 4)}`.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 30);
  }
  return `user_${uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8)}`;
}

export function mapAuthErrorKey(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('popup-closed-by-user')) return 'errPopupClosed';
  if (msg.includes('network-request-failed') || msg.includes('offline')) return 'errNetwork';
  if (msg.includes('permission-denied') || msg.includes('insufficient permissions')) {
    return 'errPermissionDenied';
  }
  return 'errGeneric';
}
