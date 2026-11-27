import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebaseClient';

const PHONE_EMAIL_CACHE_KEY = 'dukaan_dost_phone_email_map_v1';

function normalizePhone(phone: string): string {
  return phone.replace(/[^0-9]/g, '').slice(-10);
}

function cachePhoneEmailMapping(phone: string, email: string): void {
  const norm = normalizePhone(phone);
  if (!norm || !email) return;
  try {
    const raw = localStorage.getItem(PHONE_EMAIL_CACHE_KEY);
    const map: Record<string, string> = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[norm] = email.trim().toLowerCase();
    localStorage.setItem(PHONE_EMAIL_CACHE_KEY, JSON.stringify(map));
  } catch {
    // Non-critical device cache
  }
}

function lookupEmailByPhoneCache(phone: string): string | null {
  const norm = normalizePhone(phone);
  if (norm.length < 7) return null;
  try {
    const raw = localStorage.getItem(PHONE_EMAIL_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, string>;
    return map[norm] ?? null;
  } catch {
    return null;
  }
}

export function mapAuthErrorMessage(err: unknown): {
  message: string;
  needsEmailProviderEnable?: boolean;
} {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';

  switch (code) {
    case 'auth/operation-not-allowed':
      return {
        needsEmailProviderEnable: true,
        message:
          'Email/Password sign-in is not yet enabled in your Firebase project. Enable Email/Password under Firebase Console → Authentication → Sign-in method, or use Continue with Google below.',
      };
    case 'auth/email-already-in-use':
      return { message: 'An account with this email already exists. Please log in instead.' };
    case 'auth/invalid-email':
      return { message: 'Please enter a valid email address.' };
    case 'auth/weak-password':
      return { message: 'Password should be at least 6 characters long.' };
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return { message: 'Incorrect email/phone or password. Please check and try again.' };
    case 'auth/too-many-requests':
      return { message: 'Too many login attempts. Please wait a minute and try again.' };
    case 'auth/popup-closed-by-user':
      return { message: 'Google sign-in popup was closed before completing.' };
    default:
      return {
        message:
          err instanceof Error && err.message
            ? err.message
            : 'Authentication could not be completed. Please try again.',
      };
  }
}

async function ensureUserDocument(user: User, fallbackName?: string, fallbackPhone?: string): Promise<void> {
  const userPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const fullName = (fallbackName || user.displayName || 'Shopkeeper').trim().slice(0, 100);
      const email = (user.email || '').trim().slice(0, 160);
      const phone = (fallbackPhone || user.phoneNumber || '').trim().slice(0, 24);
      await setDoc(ref, {
        uid: user.uid,
        fullName,
        email,
        phone,
        onboardingCompleted: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (phone && email) {
        cachePhoneEmailMapping(phone, email);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function registerShopkeeperAccount(input: {
  fullName: string;
  email: string;
  phone: string;
  password: string;
}): Promise<User> {
  const email = input.email.trim().toLowerCase();
  const fullName = input.fullName.trim();
  const phone = input.phone.trim();

  await setPersistence(auth, browserLocalPersistence);
  const credential = await createUserWithEmailAndPassword(auth, email, input.password);
  if (fullName) {
    await updateProfile(credential.user, { displayName: fullName });
  }
  await ensureUserDocument(credential.user, fullName, phone);
  if (phone && email) {
    cachePhoneEmailMapping(phone, email);
  }
  return credential.user;
}

export async function loginWithEmailOrPhone(input: {
  identifier: string;
  password: string;
  rememberMe: boolean;
}): Promise<User> {
  const raw = input.identifier.trim();
  let emailToUse = raw;

  if (!raw.includes('@')) {
    const cached = lookupEmailByPhoneCache(raw);
    if (!cached) {
      throw new Error(
        'Phone-number lookup is available on devices where you have already signed in. Please enter your registered email address or use Google Sign-In.'
      );
    }
    emailToUse = cached;
  }

  await setPersistence(
    auth,
    input.rememberMe ? browserLocalPersistence : browserSessionPersistence
  );

  const credential = await signInWithEmailAndPassword(auth, emailToUse, input.password);
  await ensureUserDocument(credential.user);
  return credential.user;
}

export async function loginWithGoogle(rememberMe = true): Promise<User> {
  await setPersistence(
    auth,
    rememberMe ? browserLocalPersistence : browserSessionPersistence
  );
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  await ensureUserDocument(result.user);
  return result.user;
}

export async function sendShopkeeperPasswordReset(identifier: string): Promise<void> {
  const raw = identifier.trim();
  const email = raw.includes('@') ? raw : lookupEmailByPhoneCache(raw);
  if (!email) {
    throw new Error('Please enter your registered email address to receive a password reset link.');
  }
  await sendPasswordResetEmail(auth, email);
}

export async function logoutShopkeeper(): Promise<void> {
  await signOut(auth);
}

export { cachePhoneEmailMapping };
