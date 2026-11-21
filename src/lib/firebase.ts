import { initializeApp } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

const DEFAULT_ADMIN_EMAIL = 'tashkentmuxammadali@gmail.com';

export function getConfiguredAdminEmails(): string[] {
  const raw = (import.meta.env.VITE_ADMIN_EMAILS ?? '').toString().trim();
  const list = raw
    .split(',')
    .map((e: string) => e.trim().toLowerCase())
    .filter(Boolean);
  if (!list.includes(DEFAULT_ADMIN_EMAIL)) {
    list.push(DEFAULT_ADMIN_EMAIL);
  }
  return list;
}

export function isEmailAdmin(email?: string | null, emailVerified?: boolean): boolean {
  if (!email || !emailVerified) return false;
  return getConfiguredAdminEmails().includes(email.trim().toLowerCase());
}

export async function resolveGoogleRedirectResult(): Promise<User | null> {
  try {
    const result = await getRedirectResult(auth);
    return result?.user ?? null;
  } catch (err) {
    const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code) : '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return null;
    }
    throw err;
  }
}

export async function signInWithGoogle(): Promise<User | null> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (err) {
    const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code) : '';
    if (code === 'auth/popup-blocked') {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
}

export async function signOutGoogle(): Promise<void> {
  await signOut(auth);
}

export function subscribeAuthState(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function getFirebaseIdToken(): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken();
  } catch {
    return null;
  }
}

export interface StoredUserContact {
  displayName: string;
  phone: string;
  defaultAddress: string;
}

export async function syncUserProfileDoc(user: User): Promise<StoredUserContact> {
  const path = `users/${user.uid}`;
  const docRef = doc(db, 'users', user.uid);
  const fallbackName = (user.displayName || user.email?.split('@')[0] || 'Customer').slice(0, 120);

  if (!user.email || !user.emailVerified) {
    return {
      displayName: fallbackName,
      phone: '',
      defaultAddress: '',
    };
  }

  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const data = snap.data() as Record<string, unknown>;
      return {
        displayName:
          typeof data.displayName === 'string' && data.displayName.trim() !== ''
            ? data.displayName
            : fallbackName,
        phone: typeof data.phone === 'string' ? data.phone : '',
        defaultAddress: typeof data.defaultAddress === 'string' ? data.defaultAddress : '',
      };
    }

    await setDoc(docRef, {
      uid: user.uid,
      email: user.email.slice(0, 200),
      displayName: fallbackName,
      ...(user.photoURL ? { photoURL: user.photoURL.slice(0, 500) } : {}),
      phone: '',
      defaultAddress: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      displayName: fallbackName,
      phone: '',
      defaultAddress: '',
    };
  } catch (error) {
    // Non-fatal fallback if user is offline or domain isn't authorized yet, while still logging properly
    if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
      handleFirestoreError(error, OperationType.GET, path);
    }
    return {
      displayName: fallbackName,
      phone: '',
      defaultAddress: '',
    };
  }
}

export async function saveUserContactDoc(
  user: User,
  contact: { displayName: string; phone: string; defaultAddress: string },
): Promise<void> {
  if (!user.email || !user.emailVerified) return;
  const path = `users/${user.uid}`;
  const docRef = doc(db, 'users', user.uid);
  const cleanName = contact.displayName.trim().slice(0, 120) || 'Customer';
  const cleanPhone = contact.phone.trim().slice(0, 30);
  const cleanAddress = contact.defaultAddress.trim().slice(0, 300);

  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(docRef, {
        uid: user.uid,
        email: user.email.slice(0, 200),
        displayName: cleanName,
        ...(user.photoURL ? { photoURL: user.photoURL.slice(0, 500) } : {}),
        phone: cleanPhone,
        defaultAddress: cleanAddress,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        displayName: cleanName,
        phone: cleanPhone,
        defaultAddress: cleanAddress,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function checkIsAdminInFirestore(user: User): Promise<boolean> {
  if (isEmailAdmin(user.email, user.emailVerified)) {
    return true;
  }
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
      handleFirestoreError(error, OperationType.GET, path);
    }
    return false;
  }
}
