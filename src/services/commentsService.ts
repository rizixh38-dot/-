import {
  collection,
  doc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { CommentItem, Profile, Situation } from '@/src/types/database';
import { OperationType, db, handleFirestoreError } from '@/src/lib/firebase';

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

export async function fetchComments(situationId: string): Promise<CommentItem[]> {
  try {
    const q = query(
      collection(db, 'situations', situationId, 'comments'),
      where('status', '==', 'published'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => docToComment(d.id, d.data()))
      .sort((a, b) => (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0));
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
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `situations/${situation.id}/comments/${commentRef.id}`);
  }

  // Send reply notification
  if (parentId && parentAuthorId && parentAuthorId !== profile.id) {
    try {
      const notifRef = doc(collection(db, 'users', parentAuthorId, 'notifications'));
      await setDoc(notifRef, {
        id: notifRef.id,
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
    } catch (err) {
      console.warn('Reply notification skipped:', err);
    }
  }

  // Send comment notification to non-anonymous author
  if (
    !situation.isAnonymous &&
    situation.authorId !== 'anonymous' &&
    situation.authorId !== profile.id &&
    situation.authorId !== parentAuthorId
  ) {
    try {
      const notifRef = doc(collection(db, 'users', situation.authorId, 'notifications'));
      await setDoc(notifRef, {
        id: notifRef.id,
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
    } catch (err) {
      console.warn('Comment notification skipped:', err);
    }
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
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `situations/${situationId}/comments/${commentId}`);
  }
}
