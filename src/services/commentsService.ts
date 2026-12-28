import {
  DocumentSnapshot,
  QueryConstraint,
  collection,
  doc,
  documentId,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  startAfter,
  where,
  writeBatch,
} from 'firebase/firestore';
import { CommentItem, Profile, Situation } from '@/src/types/database';
import { OperationType, db, handleFirestoreError } from '@/src/lib/firebase';

export const COMMENTS_PAGE_SIZE = 20;

export interface PaginatedComments {
  items: CommentItem[];
  lastDoc: DocumentSnapshot | null;
  hasMore: boolean;
}

function toDate(v: unknown): Date | null {
  if (v && typeof v === 'object' && 'toDate' in v && typeof v.toDate === 'function') {
    return v.toDate() as Date;
  }
  return null;
}

function docToComment(id: string, data: Record<string, unknown>): CommentItem {
  return {
    id,
    situationId: String(data.situationId ?? ''),
    authorId: String(data.authorId ?? ''),
    authorUsername: String(data.authorUsername ?? ''),
    authorDisplayName: String(data.authorDisplayName ?? ''),
    authorAvatarUrl: typeof data.authorAvatarUrl === 'string' ? data.authorAvatarUrl : null,
    parentId: typeof data.parentId === 'string' ? data.parentId : null,
    content: String(data.content ?? ''),
    status: (data.status as CommentItem['status']) ?? 'published',
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export async function fetchCommentsPage(params: {
  situationId: string;
  pageSize?: number;
  cursor?: DocumentSnapshot | null;
}): Promise<PaginatedComments> {
  const { situationId, pageSize = COMMENTS_PAGE_SIZE, cursor = null } = params;
  const constraints: QueryConstraint[] = [
    where('status', '==', 'published'),
    orderBy('createdAt', 'asc'),
    orderBy(documentId(), 'asc'),
  ];
  if (cursor) {
    constraints.push(startAfter(cursor));
  }
  constraints.push(limit(pageSize + 1));

  try {
    const q = query(collection(db, 'situations', situationId, 'comments'), ...constraints);
    const snap = await getDocs(q);
    const hasMore = snap.docs.length > pageSize;
    const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    return {
      items: pageDocs.map((d) => docToComment(d.id, d.data())),
      lastDoc: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
      hasMore,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `situations/${situationId}/comments`);
  }
}

export async function addComment(params: {
  situation: Situation;
  profile: Profile;
  content: string;
  parentId?: string | null;
  parentAuthorId?: string | null;
}): Promise<CommentItem> {
  const { situation, profile, content, parentId = null, parentAuthorId = null } = params;
  const commentRef = doc(collection(db, 'situations', situation.id, 'comments'));
  const sitRef = doc(db, 'situations', situation.id);

  // Combine comment creation, counter increment (+ lastCommentId proof), and notifications in ONE atomic batch
  const batch = writeBatch(db);
  batch.set(commentRef, {
    id: commentRef.id,
    situationId: situation.id,
    authorId: profile.id,
    authorUsername: profile.username,
    authorDisplayName: profile.displayName,
    authorAvatarUrl: profile.avatarUrl,
    parentId,
    content: content.trim(),
    status: 'published',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(sitRef, {
    commentsCount: increment(1),
    lastCommentId: commentRef.id,
    updatedAt: serverTimestamp(),
  });

  if (parentId && parentAuthorId && parentAuthorId !== profile.id) {
    const replyNotifRef = doc(collection(db, 'users', parentAuthorId, 'notifications'));
    batch.set(replyNotifRef, {
      id: replyNotifRef.id,
      recipientId: parentAuthorId,
      actorId: profile.id,
      actorName: profile.displayName.slice(0, 60),
      situationId: situation.id,
      situationTitle: situation.title.slice(0, 160),
      commentId: commentRef.id,
      type: 'reply',
      isRead: false,
      createdAt: serverTimestamp(),
    });
  }

  if (
    !situation.isAnonymous &&
    situation.authorId !== 'anonymous' &&
    situation.authorId !== profile.id &&
    situation.authorId !== parentAuthorId
  ) {
    const authorNotifRef = doc(collection(db, 'users', situation.authorId, 'notifications'));
    batch.set(authorNotifRef, {
      id: authorNotifRef.id,
      recipientId: situation.authorId,
      actorId: profile.id,
      actorName: profile.displayName.slice(0, 60),
      situationId: situation.id,
      situationTitle: situation.title.slice(0, 160),
      commentId: commentRef.id,
      type: 'comment',
      isRead: false,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `situations/${situation.id}/comments/${commentRef.id}`);
  }

  return {
    id: commentRef.id,
    situationId: situation.id,
    authorId: profile.id,
    authorUsername: profile.username,
    authorDisplayName: profile.displayName,
    authorAvatarUrl: profile.avatarUrl,
    parentId,
    content: content.trim(),
    status: 'published',
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

export async function deleteComment(situationId: string, commentId: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'situations', situationId, 'comments', commentId));
  batch.update(doc(db, 'situations', situationId), {
    commentsCount: increment(-1),
    lastCommentId: commentId,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `situations/${situationId}/comments/${commentId}`);
  }
}
