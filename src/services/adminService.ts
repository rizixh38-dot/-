import {
  DocumentSnapshot,
  QueryConstraint,
  collection,
  doc,
  documentId,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  startAfter,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ContentStatus,
  ReportItem,
  ReportReason,
  ReportStatus,
  ReportTargetType,
  Situation,
} from '@/src/types/database';
import { OperationType, db, handleFirestoreError } from '@/src/lib/firebase';
import { PaginatedResult, docToSituation } from './situationsService';

export const ADMIN_PAGE_SIZE = 25;

function toDate(v: unknown): Date | null {
  if (v && typeof v === 'object' && 'toDate' in v && typeof v.toDate === 'function') {
    return v.toDate() as Date;
  }
  return null;
}

function docToReport(id: string, data: Record<string, unknown>): ReportItem {
  return {
    id,
    reporterId: String(data.reporterId ?? ''),
    targetType: (data.targetType as ReportTargetType) ?? 'situation',
    situationId: String(data.situationId ?? ''),
    commentId: typeof data.commentId === 'string' ? data.commentId : null,
    targetExcerpt: String(data.targetExcerpt ?? ''),
    reason: (data.reason as ReportReason) ?? 'other',
    details: String(data.details ?? ''),
    status: (data.status as ReportStatus) ?? 'pending',
    reviewedBy: typeof data.reviewedBy === 'string' ? data.reviewedBy : null,
    reviewedAt: toDate(data.reviewedAt),
    createdAt: toDate(data.createdAt),
  };
}

export async function fetchPendingReportsPage(params?: {
  pageSize?: number;
  cursor?: DocumentSnapshot | null;
}): Promise<PaginatedResult<ReportItem>> {
  const pageSize = params?.pageSize ?? ADMIN_PAGE_SIZE;
  const cursor = params?.cursor ?? null;

  const constraints: QueryConstraint[] = [
    where('status', '==', 'pending'),
    orderBy('createdAt', 'desc'),
    orderBy(documentId(), 'desc'),
  ];
  if (cursor) constraints.push(startAfter(cursor));
  constraints.push(limit(pageSize + 1));

  try {
    const q = query(collection(db, 'reports'), ...constraints);
    const snap = await getDocs(q);
    const hasMore = snap.docs.length > pageSize;
    const docs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    return {
      items: docs.map((d) => docToReport(d.id, d.data())),
      lastDoc: docs.length > 0 ? docs[docs.length - 1] : null,
      hasMore,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'reports');
  }
}

export async function fetchAdminSituationsPage(params?: {
  pageSize?: number;
  cursor?: DocumentSnapshot | null;
}): Promise<PaginatedResult<Situation>> {
  const pageSize = params?.pageSize ?? ADMIN_PAGE_SIZE;
  const cursor = params?.cursor ?? null;

  const constraints: QueryConstraint[] = [
    orderBy('createdAt', 'desc'),
    orderBy(documentId(), 'desc'),
  ];
  if (cursor) constraints.push(startAfter(cursor));
  constraints.push(limit(pageSize + 1));

  try {
    const q = query(collection(db, 'situations'), ...constraints);
    const snap = await getDocs(q);
    const hasMore = snap.docs.length > pageSize;
    const docs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    return {
      items: docs.map((d) => docToSituation(d.id, d.data())),
      lastDoc: docs.length > 0 ? docs[docs.length - 1] : null,
      hasMore,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'situations');
  }
}

export async function adminSetSituationStatus(
  situationId: string,
  status: ContentStatus
): Promise<void> {
  try {
    await updateDoc(doc(db, 'situations', situationId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `situations/${situationId}`);
  }
}

export async function adminResolveReport(params: {
  report: ReportItem;
  action: 'remove_content' | 'dismiss';
  adminUid: string;
}): Promise<void> {
  const { report, action, adminUid } = params;
  const batch = writeBatch(db);
  const reportRef = doc(db, 'reports', report.id);

  if (action === 'remove_content') {
    if (report.targetType === 'situation') {
      batch.update(doc(db, 'situations', report.situationId), {
        status: 'removed',
        updatedAt: serverTimestamp(),
      });
    } else if (report.targetType === 'comment' && report.commentId) {
      const commentRef = doc(db, 'situations', report.situationId, 'comments', report.commentId);
      const commentSnap = await getDoc(commentRef);
      if (commentSnap.exists() && commentSnap.data().status !== 'removed') {
        batch.update(commentRef, {
          status: 'removed',
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'situations', report.situationId), {
          commentsCount: increment(-1),
          lastCommentId: report.commentId,
          updatedAt: serverTimestamp(),
        });
      }
    }
    batch.update(reportRef, {
      status: 'reviewed_removed',
      reviewedBy: adminUid,
      reviewedAt: serverTimestamp(),
    });
  } else {
    batch.update(reportRef, {
      status: 'dismissed',
      reviewedBy: adminUid,
      reviewedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reports/${report.id}`);
  }
}
