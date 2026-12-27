import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { ReportReason, ReportTargetType } from '@/src/types/database';
import { OperationType, db, handleFirestoreError } from '@/src/lib/firebase';

export async function submitReport(params: {
  reporterId: string;
  targetType: ReportTargetType;
  situationId: string;
  commentId?: string | null;
  targetExcerpt: string;
  reason: ReportReason;
  details: string;
}): Promise<'submitted' | 'duplicate'> {
  // Check for existing pending report by this reporter on same target
  try {
    const q = query(
      collection(db, 'reports'),
      where('reporterId', '==', params.reporterId),
      where('situationId', '==', params.situationId),
      limit(20)
    );
    const snap = await getDocs(q);
    const duplicate = snap.docs.some((d) => {
      const data = d.data();
      return (
        data.status === 'pending' &&
        data.targetType === params.targetType &&
        (data.commentId ?? null) === (params.commentId ?? null)
      );
    });
    if (duplicate) return 'duplicate';
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'reports');
  }

  const ref = doc(collection(db, 'reports'));
  try {
    await setDoc(ref, {
      id: ref.id,
      reporterId: params.reporterId,
      targetType: params.targetType,
      situationId: params.situationId,
      commentId: params.commentId ?? null,
      targetExcerpt: params.targetExcerpt.trim().slice(0, 200),
      reason: params.reason,
      details: params.details.trim().slice(0, 500),
      status: 'pending',
      reviewedBy: null,
      reviewedAt: null,
      createdAt: serverTimestamp(),
    });
    return 'submitted';
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reports/${ref.id}`);
  }
}
