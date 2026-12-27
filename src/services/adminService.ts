import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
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
import { docToSituation } from './situationsService';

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

export async function fetchAllReportsAdmin(): Promise<ReportItem[]> {
  try {
    const q = query(collection(db, 'reports'), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => docToReport(d.id, d.data()))
      .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'reports');
  }
}

export async function fetchAllSituationsAdmin(): Promise<Situation[]> {
  try {
    const q = query(collection(db, 'situations'), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => docToSituation(d.id, d.data()))
      .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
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
      batch.update(doc(db, 'situations', report.situationId, 'comments', report.commentId), {
        status: 'removed',
        updatedAt: serverTimestamp(),
      });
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
