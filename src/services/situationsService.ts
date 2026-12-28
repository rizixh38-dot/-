import {
  DocumentSnapshot,
  QueryConstraint,
  collection,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  startAfter,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  CategoryId,
  Profile,
  Situation,
  VoteChoice,
} from '@/src/types/database';
import { OperationType, db, handleFirestoreError } from '@/src/lib/firebase';

export const FEED_PAGE_SIZE = 15;
const USER_INDEX_LIMIT = 100;
const TRUTH_BATCH_CHUNK = 400;

export interface PaginatedResult<T> {
  items: T[];
  lastDoc: DocumentSnapshot | null;
  hasMore: boolean;
}

function toDate(v: unknown): Date | null {
  if (v && typeof v === 'object' && 'toDate' in v && typeof v.toDate === 'function') {
    return v.toDate() as Date;
  }
  return null;
}

export function docToSituation(id: string, data: Record<string, unknown>): Situation {
  return {
    id,
    authorId: String(data.authorId ?? 'anonymous'),
    authorUsername: typeof data.authorUsername === 'string' ? data.authorUsername : null,
    authorDisplayName: typeof data.authorDisplayName === 'string' ? data.authorDisplayName : null,
    authorAvatarUrl: typeof data.authorAvatarUrl === 'string' ? data.authorAvatarUrl : null,
    categoryId: (data.categoryId as CategoryId) ?? 'other',
    title: String(data.title ?? ''),
    content: String(data.content ?? ''),
    isAnonymous: Boolean(data.isAnonymous),
    truthAfterDecision:
      typeof data.truthAfterDecision === 'string' ? data.truthAfterDecision : null,
    truthUpdatedAt: toDate(data.truthUpdatedAt),
    status: (data.status as Situation['status']) ?? 'published',
    confrontCount: Number(data.confrontCount ?? 0),
    walkAwayCount: Number(data.walkAwayCount ?? 0),
    clarifyCount: Number(data.clarifyCount ?? 0),
    totalVotes: Number(data.totalVotes ?? 0),
    commentsCount: Number(data.commentsCount ?? 0),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export async function fetchPublishedSituationsPage(params: {
  categoryId: CategoryId | 'all';
  sortBy: 'latest' | 'most_voted';
  pageSize?: number;
  cursor?: DocumentSnapshot | null;
}): Promise<PaginatedResult<Situation>> {
  const { categoryId, sortBy, pageSize = FEED_PAGE_SIZE, cursor = null } = params;
  const sortField = sortBy === 'most_voted' ? 'totalVotes' : 'createdAt';

  const constraints: QueryConstraint[] = [where('status', '==', 'published')];
  if (categoryId !== 'all') {
    constraints.push(where('categoryId', '==', categoryId));
  }
  constraints.push(orderBy(sortField, 'desc'));
  constraints.push(orderBy(documentId(), 'desc'));
  if (cursor) {
    constraints.push(startAfter(cursor));
  }
  constraints.push(limit(pageSize + 1));

  try {
    const q = query(collection(db, 'situations'), ...constraints);
    const snap = await getDocs(q);
    const hasMore = snap.docs.length > pageSize;
    const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    return {
      items: pageDocs.map((d) => docToSituation(d.id, d.data())),
      lastDoc: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
      hasMore,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'situations');
  }
}

export async function fetchSituationById(id: string): Promise<Situation | null> {
  try {
    const snap = await getDoc(doc(db, 'situations', id));
    if (!snap.exists()) return null;
    return docToSituation(snap.id, snap.data());
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `situations/${id}`);
  }
}

export async function fetchSituationsByIds(ids: string[]): Promise<Situation[]> {
  if (ids.length === 0) return [];
  const unique = Array.from(new Set(ids)).slice(0, 30);
  try {
    const snaps = await Promise.all(
      unique.map((id) => getDoc(doc(db, 'situations', id)))
    );
    return snaps
      .filter((s) => s.exists())
      .map((s) => docToSituation(s.id, s.data() as Record<string, unknown>));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'situations');
  }
}

export async function fetchUserOwnershipIds(uid: string): Promise<Set<string>> {
  try {
    const q = query(
      collection(db, 'situationOwners'),
      where('ownerId', '==', uid),
      limit(USER_INDEX_LIMIT)
    );
    const snap = await getDocs(q);
    return new Set(snap.docs.map((d) => String(d.data().situationId ?? d.id)));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'situationOwners');
  }
}

export async function fetchUserVotesMap(uid: string): Promise<Map<string, VoteChoice>> {
  try {
    const q = query(collection(db, 'users', uid, 'myVotes'), limit(USER_INDEX_LIMIT));
    const snap = await getDocs(q);
    const map = new Map<string, VoteChoice>();
    snap.docs.forEach((d) => {
      const choice = d.data().choice;
      if (choice === 'confront' || choice === 'walk_away' || choice === 'clarify') {
        map.set(d.id, choice);
      }
    });
    return map;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/myVotes`);
  }
}

export async function fetchUserSavedSet(uid: string): Promise<Set<string>> {
  try {
    const q = query(collection(db, 'users', uid, 'saved'), limit(USER_INDEX_LIMIT));
    const snap = await getDocs(q);
    return new Set(snap.docs.map((d) => d.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/saved`);
  }
}

export async function createSituation(params: {
  profile: Profile;
  categoryId: CategoryId;
  title: string;
  content: string;
  isAnonymous: boolean;
}): Promise<string> {
  const newRef = doc(collection(db, 'situations'));
  const situationId = newRef.id;
  const ownerRef = doc(db, 'situationOwners', situationId);

  const batch = writeBatch(db);
  batch.set(newRef, {
    id: situationId,
    authorId: params.isAnonymous ? 'anonymous' : params.profile.id,
    authorUsername: params.isAnonymous ? null : params.profile.username,
    authorDisplayName: params.isAnonymous ? null : params.profile.displayName,
    authorAvatarUrl: params.isAnonymous ? null : params.profile.avatarUrl,
    categoryId: params.categoryId,
    title: params.title.trim(),
    content: params.content.trim(),
    isAnonymous: params.isAnonymous,
    truthAfterDecision: null,
    truthUpdatedAt: null,
    status: 'published',
    confrontCount: 0,
    walkAwayCount: 0,
    clarifyCount: 0,
    totalVotes: 0,
    commentsCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(ownerRef, {
    situationId,
    ownerId: params.profile.id,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return situationId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `situations/${situationId}`);
  }
}

export async function updateSituation(params: {
  situationId: string;
  categoryId: CategoryId;
  title: string;
  content: string;
}): Promise<void> {
  const ref = doc(db, 'situations', params.situationId);
  try {
    await updateDoc(ref, {
      categoryId: params.categoryId,
      title: params.title.trim(),
      content: params.content.trim(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `situations/${params.situationId}`);
  }
}

export async function saveTruthAfterDecision(params: {
  situation: Situation;
  truthText: string;
  actorProfile: Profile;
}): Promise<void> {
  const ref = doc(db, 'situations', params.situation.id);
  let subscriberIds: string[] = [];

  try {
    const subsSnap = await getDocs(
      query(collection(db, 'situations', params.situation.id, 'subscribers'), limit(200))
    );
    subscriberIds = subsSnap.docs
      .map((d) => d.id)
      .filter((id) => id !== params.actorProfile.id);
  } catch (subsErr) {
    console.warn('Could not load truth subscribers:', subsErr);
  }

  // Batch truth update + first chunk of subscriber notifications atomically
  const firstChunk = subscriberIds.slice(0, TRUTH_BATCH_CHUNK);
  const firstBatch = writeBatch(db);
  firstBatch.update(ref, {
    truthAfterDecision: params.truthText.trim(),
    truthUpdatedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  firstChunk.forEach((recipientId) => {
    const notifRef = doc(collection(db, 'users', recipientId, 'notifications'));
    firstBatch.set(notifRef, {
      id: notifRef.id,
      recipientId,
      actorId: params.situation.isAnonymous ? null : params.actorProfile.id,
      actorName: params.situation.isAnonymous ? null : params.actorProfile.displayName,
      situationId: params.situation.id,
      situationTitle: params.situation.title.slice(0, 160),
      commentId: null,
      type: 'truth_update',
      isRead: false,
      createdAt: serverTimestamp(),
    });
  });

  try {
    await firstBatch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `situations/${params.situation.id}`);
  }

  // Commit any remaining notification chunks if > TRUTH_BATCH_CHUNK
  for (let i = TRUTH_BATCH_CHUNK; i < subscriberIds.length; i += TRUTH_BATCH_CHUNK) {
    const chunk = subscriberIds.slice(i, i + TRUTH_BATCH_CHUNK);
    const batch = writeBatch(db);
    chunk.forEach((recipientId) => {
      const notifRef = doc(collection(db, 'users', recipientId, 'notifications'));
      batch.set(notifRef, {
        id: notifRef.id,
        recipientId,
        actorId: params.situation.isAnonymous ? null : params.actorProfile.id,
        actorName: params.situation.isAnonymous ? null : params.actorProfile.displayName,
        situationId: params.situation.id,
        situationTitle: params.situation.title.slice(0, 160),
        commentId: null,
        type: 'truth_update',
        isRead: false,
        createdAt: serverTimestamp(),
      });
    });
    try {
      await batch.commit();
    } catch (err) {
      console.warn('Could not notify remaining subscribers chunk:', err);
    }
  }
}

export async function deleteSituation(situationId: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'situations', situationId));
  batch.delete(doc(db, 'situationOwners', situationId));
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `situations/${situationId}`);
  }
}

export async function castOrChangeVote(params: {
  situation: Situation;
  profile: Profile;
  choice: VoteChoice;
  alreadySubscribed?: boolean;
}): Promise<{ confrontCount: number; walkAwayCount: number; clarifyCount: number; totalVotes: number }> {
  const { situation, profile, choice, alreadySubscribed = false } = params;
  const sitRef = doc(db, 'situations', situation.id);
  const voteRef = doc(db, 'situations', situation.id, 'votes', profile.id);
  const idxRef = doc(db, 'users', profile.id, 'myVotes', situation.id);
  const subRef = doc(db, 'situations', situation.id, 'subscribers', profile.id);

  let updatedCounts = {
    confrontCount: situation.confrontCount,
    walkAwayCount: situation.walkAwayCount,
    clarifyCount: situation.clarifyCount,
    totalVotes: situation.totalVotes,
  };

  try {
    await runTransaction(db, async (tx) => {
      const sitSnap = await tx.get(sitRef);
      if (!sitSnap.exists()) throw new Error('Situation not found');
      const sData = sitSnap.data();

      const voteSnap = await tx.get(voteRef);
      const isNewVote = !voteSnap.exists();

      // Only read subscriber doc when casting a brand-new vote and caller isn't sure
      const shouldCheckSub = isNewVote && !alreadySubscribed;
      const subSnap = shouldCheckSub ? await tx.get(subRef) : null;

      let confrontCount = Number(sData.confrontCount ?? 0);
      let walkAwayCount = Number(sData.walkAwayCount ?? 0);
      let clarifyCount = Number(sData.clarifyCount ?? 0);

      if (isNewVote) {
        if (choice === 'confront') confrontCount += 1;
        if (choice === 'walk_away') walkAwayCount += 1;
        if (choice === 'clarify') clarifyCount += 1;

        tx.set(voteRef, {
          userId: profile.id,
          situationId: situation.id,
          choice,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        tx.set(idxRef, {
          userId: profile.id,
          situationId: situation.id,
          choice,
          updatedAt: serverTimestamp(),
        });

        if (shouldCheckSub && subSnap && !subSnap.exists()) {
          tx.set(subRef, {
            userId: profile.id,
            situationId: situation.id,
            createdAt: serverTimestamp(),
          });
        }

        // Batch vote notification inside the same atomic transaction
        if (
          !situation.isAnonymous &&
          situation.authorId !== 'anonymous' &&
          situation.authorId !== profile.id
        ) {
          const notifRef = doc(collection(db, 'users', situation.authorId, 'notifications'));
          tx.set(notifRef, {
            id: notifRef.id,
            recipientId: situation.authorId,
            actorId: profile.id,
            actorName: profile.displayName.slice(0, 60),
            situationId: situation.id,
            situationTitle: situation.title.slice(0, 160),
            commentId: null,
            type: 'vote',
            isRead: false,
            createdAt: serverTimestamp(),
          });
        }
      } else {
        const oldChoice = voteSnap.data().choice as VoteChoice;
        if (oldChoice === choice) {
          updatedCounts = {
            confrontCount,
            walkAwayCount,
            clarifyCount,
            totalVotes: confrontCount + walkAwayCount + clarifyCount,
          };
          return;
        }
        if (oldChoice === 'confront') confrontCount = Math.max(0, confrontCount - 1);
        if (oldChoice === 'walk_away') walkAwayCount = Math.max(0, walkAwayCount - 1);
        if (oldChoice === 'clarify') clarifyCount = Math.max(0, clarifyCount - 1);

        if (choice === 'confront') confrontCount += 1;
        if (choice === 'walk_away') walkAwayCount += 1;
        if (choice === 'clarify') clarifyCount += 1;

        tx.update(voteRef, {
          choice,
          updatedAt: serverTimestamp(),
        });
        tx.update(idxRef, {
          choice,
          updatedAt: serverTimestamp(),
        });
      }

      const totalVotes = confrontCount + walkAwayCount + clarifyCount;
      tx.update(sitRef, {
        confrontCount,
        walkAwayCount,
        clarifyCount,
        totalVotes,
        updatedAt: serverTimestamp(),
      });

      updatedCounts = { confrontCount, walkAwayCount, clarifyCount, totalVotes };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `situations/${situation.id}/votes/${profile.id}`);
  }

  return updatedCounts;
}

export async function removeVote(params: {
  situationId: string;
  userId: string;
}): Promise<{ confrontCount: number; walkAwayCount: number; clarifyCount: number; totalVotes: number } | null> {
  const { situationId, userId } = params;
  const sitRef = doc(db, 'situations', situationId);
  const voteRef = doc(db, 'situations', situationId, 'votes', userId);
  const idxRef = doc(db, 'users', userId, 'myVotes', situationId);

  let updatedCounts: {
    confrontCount: number;
    walkAwayCount: number;
    clarifyCount: number;
    totalVotes: number;
  } | null = null;

  try {
    await runTransaction(db, async (tx) => {
      const sitSnap = await tx.get(sitRef);
      const voteSnap = await tx.get(voteRef);
      if (!sitSnap.exists() || !voteSnap.exists()) return;

      const sData = sitSnap.data();
      const oldChoice = voteSnap.data().choice as VoteChoice;

      let confrontCount = Number(sData.confrontCount ?? 0);
      let walkAwayCount = Number(sData.walkAwayCount ?? 0);
      let clarifyCount = Number(sData.clarifyCount ?? 0);

      if (oldChoice === 'confront') confrontCount = Math.max(0, confrontCount - 1);
      if (oldChoice === 'walk_away') walkAwayCount = Math.max(0, walkAwayCount - 1);
      if (oldChoice === 'clarify') clarifyCount = Math.max(0, clarifyCount - 1);

      const totalVotes = confrontCount + walkAwayCount + clarifyCount;
      tx.update(sitRef, {
        confrontCount,
        walkAwayCount,
        clarifyCount,
        totalVotes,
        updatedAt: serverTimestamp(),
      });
      tx.delete(voteRef);
      tx.delete(idxRef);

      updatedCounts = { confrontCount, walkAwayCount, clarifyCount, totalVotes };
    });
    return updatedCounts;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `situations/${situationId}/votes/${userId}`);
  }
}

export async function toggleSaveSituation(params: {
  userId: string;
  situationId: string;
  currentlySaved: boolean;
  alreadyVoted?: boolean;
}): Promise<boolean> {
  const savedRef = doc(db, 'users', params.userId, 'saved', params.situationId);
  const subRef = doc(db, 'situations', params.situationId, 'subscribers', params.userId);
  try {
    if (params.currentlySaved) {
      await deleteDoc(savedRef);
      return false;
    }

    // If user already voted, they are already subscribed — avoid redundant read & write
    if (params.alreadyVoted) {
      const batch = writeBatch(db);
      batch.set(savedRef, {
        userId: params.userId,
        situationId: params.situationId,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      return true;
    }

    // Check subscriber once and write saved + subscriber atomically in one batch
    const subSnap = await getDoc(subRef);
    const batch = writeBatch(db);
    batch.set(savedRef, {
      userId: params.userId,
      situationId: params.situationId,
      createdAt: serverTimestamp(),
    });
    if (!subSnap.exists()) {
      batch.set(subRef, {
        userId: params.userId,
        situationId: params.situationId,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${params.userId}/saved/${params.situationId}`);
  }
}

export async function seedStarterSituations(profile: Profile): Promise<string[]> {
  const starters: Array<{
    categoryId: CategoryId;
    title: string;
    content: string;
    isAnonymous: boolean;
    truthAfterDecision: string | null;
  }> = [
    {
      categoryId: 'work',
      title: 'زميلي نسب فكرتي لنفسه أمام المدير في اجتماع مهم',
      content:
        'عملت لأسبوعين على مقترح لتطوير خدمة العملاء وشاركت المسودة مع زميلي لأخذ رأيه فقط. في اجتماع الإدارة الصباحي عرض الفكرة كأنها من مجهوده الشخصي وأثنى عليه المدير. هل أواجهه أمام الفريق، أم أطلب توضيحاً على انفراد، أم أبتعد وأوثق أفكاري مستقبلاً فقط؟',
      isAnonymous: true,
      truthAfterDecision:
        'اخترت طلب التوضيح بهدوء برسالة بريدية توثق التسلسل الزمني للعمل، ثم تحدثت مع زميلي على انفراد. اعتذر وأبلغ المدير لاحقاً بدوري الرئيسي في المشروع، وتعلمت ألا أشارك مسوداتي دون نسخة موثقة.',
    },
    {
      categoryId: 'friendship',
      title: 'صديق مقرب اقترض مني مبلغاً كبيراً وتجاهل موعد السداد',
      content:
        'أقرضت صديق الطفولة مبلغاً أحتاجه لتجديد إيجاري بعد أن وعدني بسداده خلال شهرين. مضت الآن أربعة أشهر، ورأيته ينشر صوراً من رحلة سفر دون أي إشارة للدين. لا أريد خسارة الصداقة لكنني في ضائقة مالية حقيقية.',
      isAnonymous: true,
      truthAfterDecision: null,
    },
    {
      categoryId: 'family',
      title: 'أهلي يضغطون عليّ لرفض عرض عمل في مدينة أخرى',
      content:
        'حصلت على فرصة وظيفية ممتازة ستنقل مساري المهني خطوة كبيرة للأمام، لكنها تتطلب الانتقال لمدينة تبعد 4 ساعات. والداي قلقان ويطلبان مني البقاء رغم محدودية الفرص الحالية هنا. لو كنتم مكاني كيف تتصرفون؟',
      isAnonymous: false,
      truthAfterDecision: null,
    },
    {
      categoryId: 'ethics',
      title: 'اكتشفت خطأ في فاتورة لصالح عميل لا ينتبه له أحد',
      content:
        'أعمل محاسباً في شركة صغيرة واكتشفت أن خطأ في النظام أدى لتحصيل مبلغ إضافي صغير من عشرات العملاء القدامى منذ عام. إذا أبلغت الإدارة قد يُغلق الأمر أو أتلقى لوماً، وإذا صمتّ قد يستمر الخطأ.',
      isAnonymous: true,
      truthAfterDecision:
        'أبلغت المدير المالي مباشرة مرفقاً بتقرير الإصلاح. استجاب باحترام وأعدنا المبالغ للعملاء برسالة شفافة، مما عزز ثقتهم بالشركة بشكل لم أتوقعه.',
    },
    {
      categoryId: 'study',
      title: 'عضو في فريق مشروع التخرج لا ينجز أي جزء من مهامه',
      content:
        'موعد التسليم النهائي بعد عشرة أيام، وأحد زملائي في المجموعة لم يكتب سطراً واحداً ويعتذر دائماً بظروف غامضة. بقية الفريق يريدون إخبار المشرف لاستبعاده، وأنا متردد خوفاً على مستقبله الدراسي.',
      isAnonymous: false,
      truthAfterDecision: null,
    },
  ];

  const batch = writeBatch(db);
  const createdIds: string[] = [];
  for (const s of starters) {
    const ref = doc(collection(db, 'situations'));
    const ownerRef = doc(db, 'situationOwners', ref.id);
    createdIds.push(ref.id);
    batch.set(ref, {
      id: ref.id,
      authorId: s.isAnonymous ? 'anonymous' : profile.id,
      authorUsername: s.isAnonymous ? null : profile.username,
      authorDisplayName: s.isAnonymous ? null : profile.displayName,
      authorAvatarUrl: s.isAnonymous ? null : profile.avatarUrl,
      categoryId: s.categoryId,
      title: s.title,
      content: s.content,
      isAnonymous: s.isAnonymous,
      truthAfterDecision: s.truthAfterDecision,
      truthUpdatedAt: s.truthAfterDecision ? serverTimestamp() : null,
      status: 'published',
      confrontCount: 0,
      walkAwayCount: 0,
      clarifyCount: 0,
      totalVotes: 0,
      commentsCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(ownerRef, {
      situationId: ref.id,
      ownerId: profile.id,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return createdIds;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'situations');
  }
}
