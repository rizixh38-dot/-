import {
  DocumentSnapshot,
  collection,
  doc,
  documentId,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  startAfter,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { NotificationItem, NotificationType } from '@/src/types/database';
import { OperationType, db, handleFirestoreError } from '@/src/lib/firebase';

export const NOTIFICATIONS_LIVE_LIMIT = 20;

function toDate(v: unknown): Date | null {
  if (v && typeof v === 'object' && 'toDate' in v && typeof v.toDate === 'function') {
    return v.toDate() as Date;
  }
  return null;
}

function docToNotification(id: string, data: Record<string, unknown>): NotificationItem {
  return {
    id,
    recipientId: String(data.recipientId ?? ''),
    actorId: typeof data.actorId === 'string' ? data.actorId : null,
    actorName: typeof data.actorName === 'string' ? data.actorName : null,
    situationId: typeof data.situationId === 'string' ? data.situationId : null,
    situationTitle: String(data.situationTitle ?? ''),
    commentId: typeof data.commentId === 'string' ? data.commentId : null,
    type: (data.type as NotificationType) ?? 'vote',
    isRead: Boolean(data.isRead),
    createdAt: toDate(data.createdAt),
  };
}

export function subscribeNotifications(
  uid: string,
  onData: (items: NotificationItem[], lastDoc: DocumentSnapshot | null, hasMore: boolean) => void
): () => void {
  const path = `users/${uid}/notifications`;
  const q = query(
    collection(db, path),
    orderBy('createdAt', 'desc'),
    orderBy(documentId(), 'desc'),
    limit(NOTIFICATIONS_LIVE_LIMIT + 1)
  );
  return onSnapshot(
    q,
    (snap) => {
      const hasMore = snap.docs.length > NOTIFICATIONS_LIVE_LIMIT;
      const docs = hasMore ? snap.docs.slice(0, NOTIFICATIONS_LIVE_LIMIT) : snap.docs;
      const list = docs.map((d) => docToNotification(d.id, d.data()));
      const lastDoc = docs.length > 0 ? docs[docs.length - 1] : null;
      onData(list, lastDoc, hasMore);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function fetchOlderNotifications(
  uid: string,
  cursor: DocumentSnapshot
): Promise<{ items: NotificationItem[]; lastDoc: DocumentSnapshot | null; hasMore: boolean }> {
  const path = `users/${uid}/notifications`;
  try {
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      orderBy(documentId(), 'desc'),
      startAfter(cursor),
      limit(NOTIFICATIONS_LIVE_LIMIT + 1)
    );
    const snap = await getDocs(q);
    const hasMore = snap.docs.length > NOTIFICATIONS_LIVE_LIMIT;
    const docs = hasMore ? snap.docs.slice(0, NOTIFICATIONS_LIVE_LIMIT) : snap.docs;
    return {
      items: docs.map((d) => docToNotification(d.id, d.data())),
      lastDoc: docs.length > 0 ? docs[docs.length - 1] : null,
      hasMore,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function markNotificationRead(uid: string, notifId: string): Promise<void> {
  const ref = doc(db, 'users', uid, 'notifications', notifId);
  try {
    await updateDoc(ref, { isRead: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/notifications/${notifId}`);
  }
}

export async function markAllNotificationsRead(
  uid: string,
  items: NotificationItem[]
): Promise<void> {
  const unread = items.filter((i) => !i.isRead);
  if (unread.length === 0) return;
  const batch = writeBatch(db);
  unread.forEach((item) => {
    batch.update(doc(db, 'users', uid, 'notifications', item.id), { isRead: true });
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/notifications`);
  }
}
