import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { ADMIN_EMAIL, LanguageCode, Profile } from '@/src/types/database';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  testConnection,
} from '@/src/lib/firebase';
import { mapAuthErrorKey, sanitizeUsernameFromEmail } from '@/src/utils/validation';

interface AuthContextValue {
  user: User | null;
  profile: Profile | null;
  authReady: boolean;
  isAdmin: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<boolean>;
  signOut: () => Promise<void>;
  updateProfile: (patch: {
    username: string;
    displayName: string;
    bio: string;
    preferredLanguage: LanguageCode;
  }) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function docToProfile(id: string, data: Record<string, unknown>): Profile {
  const toDate = (v: unknown): Date | null => {
    if (v && typeof v === 'object' && 'toDate' in v && typeof v.toDate === 'function') {
      return v.toDate() as Date;
    }
    return null;
  };

  return {
    id,
    username: String(data.username ?? ''),
    displayName: String(data.displayName ?? ''),
    bio: String(data.bio ?? ''),
    avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : null,
    preferredLanguage:
      data.preferredLanguage === 'en' || data.preferredLanguage === 'fr'
        ? data.preferredLanguage
        : 'ar',
    isSuspended: Boolean(data.isSuspended),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const ensureProfileAndAdmin = useCallback(async (firebaseUser: User) => {
    const profileRef = doc(db, 'profiles', firebaseUser.uid);
    try {
      const snap = await getDoc(profileRef);
      if (snap.exists()) {
        setProfile(docToProfile(snap.id, snap.data()));
      } else {
        const username = sanitizeUsernameFromEmail(firebaseUser.email, firebaseUser.uid);
        const rawDisplay = (firebaseUser.displayName ?? username).trim();
        const displayName = rawDisplay.length >= 2 ? rawDisplay.slice(0, 50) : username;
        const avatarUrl =
          firebaseUser.photoURL && firebaseUser.photoURL.length <= 500
            ? firebaseUser.photoURL
            : null;
        const now = new Date();
        await setDoc(profileRef, {
          id: firebaseUser.uid,
          username,
          displayName,
          bio: '',
          avatarUrl,
          preferredLanguage: 'ar',
          isSuspended: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setProfile({
          id: firebaseUser.uid,
          username,
          displayName,
          bio: '',
          avatarUrl,
          preferredLanguage: 'ar',
          isSuspended: false,
          createdAt: now,
          updatedAt: now,
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `profiles/${firebaseUser.uid}`);
    }

    // Check admin status via verified email or /admins/{uid}
    const emailMatch =
      firebaseUser.emailVerified === true && firebaseUser.email === ADMIN_EMAIL;
    if (emailMatch) {
      setIsAdmin(true);
      return;
    }
    try {
      const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
      setIsAdmin(adminSnap.exists());
    } catch {
      setIsAdmin(false);
    }
  }, []);

  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        try {
          await ensureProfileAndAdmin(firebaseUser);
        } catch (err) {
          console.error('Failed loading user profile:', err);
        }
      } else {
        setProfile(null);
        setIsAdmin(false);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [ensureProfileAndAdmin]);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user) {
        await ensureProfileAndAdmin(cred.user);
        return true;
      }
      return false;
    } catch (err) {
      setAuthError(mapAuthErrorKey(err));
      return false;
    }
  }, [ensureProfileAndAdmin]);

  const signOut = useCallback(async (): Promise<void> => {
    await firebaseSignOut(auth);
    setUser(null);
    setProfile(null);
    setIsAdmin(false);
  }, []);

  const refreshProfile = useCallback(async (): Promise<void> => {
    if (!user) return;
    try {
      const snap = await getDoc(doc(db, 'profiles', user.uid));
      if (snap.exists()) {
        setProfile(docToProfile(snap.id, snap.data()));
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `profiles/${user.uid}`);
    }
  }, [user]);

  const updateProfile = useCallback(
    async (patch: {
      username: string;
      displayName: string;
      bio: string;
      preferredLanguage: LanguageCode;
    }): Promise<void> => {
      if (!user) throw new Error('auth_required');
      const ref = doc(db, 'profiles', user.uid);
      try {
        await updateDoc(ref, {
          username: patch.username.trim(),
          displayName: patch.displayName.trim(),
          bio: patch.bio.trim(),
          preferredLanguage: patch.preferredLanguage,
          updatedAt: serverTimestamp(),
        });
        await refreshProfile();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `profiles/${user.uid}`);
      }
    },
    [refreshProfile, user]
  );

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      authReady,
      isAdmin,
      authError,
      clearAuthError,
      signInWithGoogle,
      signOut,
      updateProfile,
      refreshProfile,
    }),
    [
      user,
      profile,
      authReady,
      isAdmin,
      authError,
      clearAuthError,
      signInWithGoogle,
      signOut,
      updateProfile,
      refreshProfile,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
