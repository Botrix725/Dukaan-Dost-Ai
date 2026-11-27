import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  AppLanguage,
  ConversationStyle,
  CorrectionDirection,
  Customer,
  DictionaryEntry,
  NoteType,
  Reminder,
  ScratchpadNote,
  ShopProfile,
  ShopType,
  Transaction,
  TransactionStatus,
  TransactionType,
  UserAccount,
  VoiceName,
  VoiceSnippet,
} from '../../types/ledger';
import { generateId, generateTransactionId } from '../../utils/formatters';
import { DEFAULT_PROFILE } from '../storage/LedgerRepository';
import { db, handleFirestoreError, OperationType } from './firebaseClient';
import { cachePhoneEmailMapping } from './authService';

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string' && val) {
    return val;
  }
  return new Date().toISOString();
}

const VALID_VOICES: VoiceName[] = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'];
const VALID_STYLES: ConversationStyle[] = ['friendly', 'professional', 'casual'];

function sanitizeDictionary(raw: unknown): DictionaryEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 40)
    .filter(
      (item): item is DictionaryEntry =>
        Boolean(item) &&
        typeof (item as DictionaryEntry).term === 'string' &&
        (item as DictionaryEntry).term.trim().length > 0
    )
    .map((item) => ({
      term: item.term.trim().slice(0, 60),
      meaning: (typeof item.meaning === 'string' ? item.meaning : '').trim().slice(0, 120),
    }));
}

function sanitizeSnippets(raw: unknown): VoiceSnippet[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 25)
    .filter(
      (item): item is VoiceSnippet =>
        Boolean(item) &&
        typeof (item as VoiceSnippet).title === 'string' &&
        typeof (item as VoiceSnippet).phrase === 'string' &&
        (item as VoiceSnippet).phrase.trim().length > 0
    )
    .map((item, idx) => ({
      id:
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim().slice(0, 64)
          : `snip_${idx}_${Date.now().toString(36)}`,
      title: item.title.trim().slice(0, 80) || 'Quick command',
      phrase: item.phrase.trim().slice(0, 200),
    }));
}

export function subscribeUserAccount(
  userId: string,
  onData: (account: UserAccount | null) => void,
  onError: (err: Error) => void
): () => void {
  const path = `users/${userId}`;
  return onSnapshot(
    doc(db, 'users', userId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      onData({
        uid: String(d.uid ?? userId),
        full_name: String(d.fullName ?? ''),
        email: String(d.email ?? ''),
        phone: String(d.phone ?? ''),
        onboarding_completed: Boolean(d.onboardingCompleted),
        created_at: toIsoString(d.createdAt),
        updated_at: toIsoString(d.updatedAt),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeShopProfile(
  userId: string,
  onData: (profile: ShopProfile | null) => void,
  onError: (err: Error) => void
): () => void {
  const path = `shops/${userId}`;
  return onSnapshot(
    doc(db, 'shops', userId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      const rawVoice = String(d.voiceName ?? 'Kore') as VoiceName;
      const rawStyle = String(d.conversationStyle ?? 'friendly') as ConversationStyle;

      onData({
        shop_name: String(d.shopName ?? ''),
        owner_name: String(d.ownerName ?? ''),
        phone: String(d.phone ?? ''),
        shop_type: (d.shopType as ShopType) ?? 'grocery',
        address: String(d.address ?? ''),
        preferred_language: (d.preferredLanguage as ShopProfile['preferred_language']) ?? 'en-IN',
        voice_speed: typeof d.voiceSpeed === 'number' ? d.voiceSpeed : 1.0,
        speech_output_enabled:
          typeof d.speechOutputEnabled === 'boolean' ? d.speechOutputEnabled : true,
        currency: (d.currency as ShopProfile['currency']) ?? 'INR',
        theme: (d.theme as ShopProfile['theme']) ?? 'light',
        onboarding_completed: Boolean(d.onboardingCompleted),
        auto_detect_language:
          typeof d.autoDetectLanguage === 'boolean' ? d.autoDetectLanguage : true,
        voice_name: VALID_VOICES.includes(rawVoice) ? rawVoice : 'Kore',
        conversation_style: VALID_STYLES.includes(rawStyle) ? rawStyle : 'friendly',
        local_dictionary: Array.isArray(d.localDictionary)
          ? sanitizeDictionary(d.localDictionary)
          : DEFAULT_PROFILE.local_dictionary,
        custom_snippets: Array.isArray(d.customSnippets)
          ? sanitizeSnippets(d.customSnippets)
          : DEFAULT_PROFILE.custom_snippets,
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeCustomers(
  userId: string,
  onData: (customers: Customer[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `shops/${userId}/customers`;
  const q = query(collection(db, 'shops', userId, 'customers'), where('ownerId', '==', userId));
  return onSnapshot(
    q,
    (snap) => {
      const list: Customer[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          name: String(d.name ?? ''),
          phone: String(d.phone ?? ''),
          notes: typeof d.notes === 'string' && d.notes ? d.notes : undefined,
          created_at: toIsoString(d.createdAt),
          updated_at: toIsoString(d.updatedAt),
        };
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeTransactions(
  userId: string,
  onData: (transactions: Transaction[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `shops/${userId}/transactions`;
  const q = query(collection(db, 'shops', userId, 'transactions'), where('ownerId', '==', userId));
  return onSnapshot(
    q,
    (snap) => {
      const list: Transaction[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        const rawDir = String(d.correctionDirection ?? 'NONE');
        return {
          id: docSnap.id,
          customer_id: String(d.customerId ?? ''),
          amount: Number(d.amount) || 0,
          transaction_type: (d.transactionType as TransactionType) ?? 'CREDIT',
          correction_direction:
            rawDir === 'ADD_CREDIT' || rawDir === 'REDUCE_CREDIT'
              ? (rawDir as CorrectionDirection)
              : undefined,
          related_transaction_id:
            typeof d.relatedTransactionId === 'string' && d.relatedTransactionId
              ? d.relatedTransactionId
              : undefined,
          description: String(d.description ?? ''),
          timestamp: String(d.timestamp ?? toIsoString(d.createdAt)),
          status: (d.status as TransactionStatus) ?? 'CONFIRMED',
          created_at: toIsoString(d.createdAt),
        };
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeReminders(
  userId: string,
  onData: (reminders: Reminder[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `shops/${userId}/reminders`;
  const q = query(collection(db, 'shops', userId, 'reminders'), where('ownerId', '==', userId));
  return onSnapshot(
    q,
    (snap) => {
      const list: Reminder[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          customer_id: String(d.customerId ?? ''),
          reminder_date: String(d.reminderDate ?? ''),
          note: String(d.note ?? ''),
          status: (d.status as Reminder['status']) ?? 'PENDING',
          created_at: toIsoString(d.createdAt),
        };
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeNotes(
  userId: string,
  onData: (notes: ScratchpadNote[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `shops/${userId}/notes`;
  const q = query(collection(db, 'shops', userId, 'notes'), where('ownerId', '==', userId));
  return onSnapshot(
    q,
    (snap) => {
      const list: ScratchpadNote[] = snap.docs
        .map((docSnap) => {
          const d = docSnap.data();
          const noteType: NoteType = d.noteType === 'VOICE' ? 'VOICE' : 'TEXT';
          const language: AppLanguage =
            d.language === 'ta-IN' || d.language === 'hi-IN' || d.language === 'en-IN'
              ? d.language
              : 'en-IN';
          return {
            id: docSnap.id,
            title: String(d.title ?? ''),
            content: String(d.content ?? ''),
            note_type: noteType,
            language,
            pinned: Boolean(d.pinned),
            created_at: toIsoString(d.createdAt),
            updated_at: toIsoString(d.updatedAt),
          };
        })
        .sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
        });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function completeShopOnboarding(
  userId: string,
  userEmail: string,
  input: {
    shopName: string;
    ownerName: string;
    phone: string;
    shopType: ShopType;
    preferredLanguage: ShopProfile['preferred_language'];
    address: string;
  }
): Promise<void> {
  const shopName = input.shopName.trim().slice(0, 120);
  const ownerName = input.ownerName.trim().slice(0, 100);
  const phone = input.phone.trim().slice(0, 24);
  const address = input.address.trim().slice(0, 240);

  if (!shopName || !ownerName) {
    throw new Error('Shop name and owner name are required.');
  }

  const batch = writeBatch(db);
  const shopRef = doc(db, 'shops', userId);
  const userRef = doc(db, 'users', userId);

  batch.set(shopRef, {
    ownerId: userId,
    shopName,
    ownerName,
    phone,
    shopType: input.shopType,
    address,
    preferredLanguage: input.preferredLanguage,
    voiceSpeed: 1.0,
    speechOutputEnabled: true,
    currency: 'INR',
    theme: 'light',
    onboardingCompleted: true,
    autoDetectLanguage: true,
    voiceName: 'Kore',
    conversationStyle: 'friendly',
    localDictionary: DEFAULT_PROFILE.local_dictionary,
    customSnippets: DEFAULT_PROFILE.custom_snippets,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(userRef, {
    fullName: ownerName,
    phone,
    onboardingCompleted: true,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    if (phone && userEmail) {
      cachePhoneEmailMapping(phone, userEmail);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `shops/${userId}`);
  }
}

export async function saveShopProfileFirestore(
  userId: string,
  profile: ShopProfile
): Promise<void> {
  const path = `shops/${userId}`;
  const voiceName = VALID_VOICES.includes(profile.voice_name) ? profile.voice_name : 'Kore';
  const conversationStyle = VALID_STYLES.includes(profile.conversation_style)
    ? profile.conversation_style
    : 'friendly';

  try {
    await updateDoc(doc(db, 'shops', userId), {
      shopName: (profile.shop_name.trim() || 'My Shop').slice(0, 120),
      ownerName: (profile.owner_name.trim() || 'Shopkeeper').slice(0, 100),
      phone: (profile.phone ?? '').trim().slice(0, 24),
      shopType: profile.shop_type,
      address: (profile.address ?? '').trim().slice(0, 240),
      preferredLanguage: profile.preferred_language,
      voiceSpeed: Math.max(0.5, Math.min(2.0, Number(profile.voice_speed) || 1.0)),
      speechOutputEnabled: Boolean(profile.speech_output_enabled),
      currency: profile.currency,
      theme: profile.theme,
      onboardingCompleted: true,
      autoDetectLanguage: Boolean(profile.auto_detect_language),
      voiceName,
      conversationStyle,
      localDictionary: sanitizeDictionary(profile.local_dictionary),
      customSnippets: sanitizeSnippets(profile.custom_snippets),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addCustomerFirestore(
  userId: string,
  input: { name: string; phone?: string; notes?: string }
): Promise<Customer> {
  const cleanName = input.name.trim().slice(0, 100);
  if (!cleanName) {
    throw new Error('Customer name cannot be empty.');
  }
  const cleanPhone = (input.phone ?? '').trim().slice(0, 24);
  const cleanNotes = (input.notes ?? '').trim().slice(0, 300);
  const id = generateId('cust').replace(/[^a-zA-Z0-9_-]/g, '');
  const path = `shops/${userId}/customers/${id}`;
  const nowIso = new Date().toISOString();

  try {
    await setDoc(doc(db, 'shops', userId, 'customers', id), {
      ownerId: userId,
      name: cleanName,
      phone: cleanPhone,
      notes: cleanNotes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      name: cleanName,
      phone: cleanPhone,
      notes: cleanNotes || undefined,
      created_at: nowIso,
      updated_at: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCustomerFirestore(
  userId: string,
  customerId: string,
  patch: { name?: string; phone?: string; notes?: string }
): Promise<void> {
  const path = `shops/${userId}/customers/${customerId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.name !== undefined) {
    const cleanName = patch.name.trim().slice(0, 100);
    if (!cleanName) {
      throw new Error('Customer name cannot be empty.');
    }
    payload.name = cleanName;
  }
  if (patch.phone !== undefined) payload.phone = patch.phone.trim().slice(0, 24);
  if (patch.notes !== undefined) payload.notes = patch.notes.trim().slice(0, 300);

  try {
    await updateDoc(doc(db, 'shops', userId, 'customers', customerId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function commitDeleteRefsInChunks(
  refs: Array<ReturnType<typeof doc>>
): Promise<void> {
  const CHUNK_SIZE = 450;
  for (let i = 0; i < refs.length; i += CHUNK_SIZE) {
    const chunk = refs.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const ref of chunk) {
      batch.delete(ref);
    }
    await batch.commit();
  }
}

export async function deleteCustomerFirestore(
  userId: string,
  customerId: string,
  customerTxIds: string[],
  customerReminderIds: string[]
): Promise<void> {
  const path = `shops/${userId}/customers/${customerId}`;
  try {
    const refs = [
      ...customerTxIds.map((txId) => doc(db, 'shops', userId, 'transactions', txId)),
      ...customerReminderIds.map((remId) => doc(db, 'shops', userId, 'reminders', remId)),
      doc(db, 'shops', userId, 'customers', customerId),
    ];
    await commitDeleteRefsInChunks(refs);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addTransactionFirestore(
  userId: string,
  input: {
    customer_id: string;
    amount: number;
    transaction_type: TransactionType;
    description?: string;
    timestamp?: string;
    correction_direction?: CorrectionDirection;
    related_transaction_id?: string;
    status?: TransactionStatus;
  }
): Promise<Transaction> {
  if (!Number.isFinite(input.amount) || input.amount <= 0 || input.amount > 100000000) {
    throw new Error('Transaction amount must be between ₹1 and ₹10,00,00,000.');
  }
  const id = generateTransactionId().replace(/[^a-zA-Z0-9_-]/g, '');
  const path = `shops/${userId}/transactions/${id}`;
  const roundedAmount = Math.round(input.amount * 100) / 100;
  const nowIso = input.timestamp ?? new Date().toISOString();
  const description = (
    (input.description ?? '').trim() ||
    (input.transaction_type === 'CREDIT'
      ? 'Credit given'
      : input.transaction_type === 'PAYMENT'
        ? 'Payment received'
        : 'Ledger correction')
  ).slice(0, 300);
  const status: TransactionStatus = input.status ?? 'CONFIRMED';

  try {
    await setDoc(doc(db, 'shops', userId, 'transactions', id), {
      ownerId: userId,
      customerId: input.customer_id,
      amount: roundedAmount,
      transactionType: input.transaction_type,
      correctionDirection: input.correction_direction ?? 'NONE',
      relatedTransactionId: (input.related_transaction_id ?? '').slice(0, 128),
      description,
      timestamp: nowIso,
      status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      customer_id: input.customer_id,
      amount: roundedAmount,
      transaction_type: input.transaction_type,
      correction_direction: input.correction_direction,
      related_transaction_id: input.related_transaction_id,
      description,
      timestamp: nowIso,
      status,
      created_at: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function reverseTransactionFirestore(
  userId: string,
  original: Transaction,
  reason: string
): Promise<void> {
  if (original.status === 'REVERSED' || original.status === 'CORRECTED') {
    throw new Error('This transaction has already been corrected.');
  }

  const direction: CorrectionDirection =
    original.transaction_type === 'CREDIT' ||
    (original.transaction_type === 'CORRECTION' && original.correction_direction === 'ADD_CREDIT')
      ? 'REDUCE_CREDIT'
      : 'ADD_CREDIT';

  const reversalId = generateTransactionId().replace(/[^a-zA-Z0-9_-]/g, '');
  const nowIso = new Date().toISOString();
  const path = `shops/${userId}/transactions/${original.id}`;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'shops', userId, 'transactions', original.id), {
      status: 'CORRECTED',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'shops', userId, 'transactions', reversalId), {
      ownerId: userId,
      customerId: original.customer_id,
      amount: original.amount,
      transactionType: 'CORRECTION',
      correctionDirection: direction,
      relatedTransactionId: original.id,
      description: `Reversal of ${original.id}: ${reason.trim() || 'Manual correction'}`.slice(0, 300),
      timestamp: nowIso,
      status: 'CONFIRMED',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function addReminderFirestore(
  userId: string,
  input: { customer_id: string; reminder_date: string; note: string }
): Promise<void> {
  const id = generateId('rem').replace(/[^a-zA-Z0-9_-]/g, '');
  const path = `shops/${userId}/reminders/${id}`;
  try {
    await setDoc(doc(db, 'shops', userId, 'reminders', id), {
      ownerId: userId,
      customerId: input.customer_id,
      reminderDate: input.reminder_date.slice(0, 20),
      note: (input.note.trim() || 'Payment follow-up').slice(0, 300),
      status: 'PENDING',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleReminderStatusFirestore(
  userId: string,
  reminder: Reminder
): Promise<void> {
  const path = `shops/${userId}/reminders/${reminder.id}`;
  const nextStatus = reminder.status === 'PENDING' ? 'COMPLETED' : 'PENDING';
  try {
    await updateDoc(doc(db, 'shops', userId, 'reminders', reminder.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteReminderFirestore(
  userId: string,
  reminderId: string
): Promise<void> {
  const path = `shops/${userId}/reminders/${reminderId}`;
  try {
    await deleteDoc(doc(db, 'shops', userId, 'reminders', reminderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addNoteFirestore(
  userId: string,
  input: {
    title?: string;
    content: string;
    note_type: NoteType;
    language: AppLanguage;
    pinned?: boolean;
  }
): Promise<ScratchpadNote> {
  const cleanContent = input.content.trim().slice(0, 2000);
  if (!cleanContent) {
    throw new Error('Note content cannot be empty.');
  }
  const cleanTitle = (input.title ?? '').trim().slice(0, 140);
  const id = generateId('note').replace(/[^a-zA-Z0-9_-]/g, '');
  const path = `shops/${userId}/notes/${id}`;
  const nowIso = new Date().toISOString();

  try {
    await setDoc(doc(db, 'shops', userId, 'notes', id), {
      ownerId: userId,
      title: cleanTitle,
      content: cleanContent,
      noteType: input.note_type === 'VOICE' ? 'VOICE' : 'TEXT',
      language:
        input.language === 'ta-IN' || input.language === 'hi-IN' || input.language === 'en-IN'
          ? input.language
          : 'en-IN',
      pinned: Boolean(input.pinned),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id,
      title: cleanTitle,
      content: cleanContent,
      note_type: input.note_type === 'VOICE' ? 'VOICE' : 'TEXT',
      language: input.language,
      pinned: Boolean(input.pinned),
      created_at: nowIso,
      updated_at: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateNoteFirestore(
  userId: string,
  noteId: string,
  patch: {
    title?: string;
    content?: string;
    note_type?: NoteType;
    language?: AppLanguage;
    pinned?: boolean;
  }
): Promise<void> {
  const path = `shops/${userId}/notes/${noteId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.title !== undefined) payload.title = patch.title.trim().slice(0, 140);
  if (patch.content !== undefined) {
    const clean = patch.content.trim().slice(0, 2000);
    if (!clean) throw new Error('Note content cannot be empty.');
    payload.content = clean;
  }
  if (patch.note_type !== undefined) payload.noteType = patch.note_type;
  if (patch.language !== undefined) payload.language = patch.language;
  if (patch.pinned !== undefined) payload.pinned = Boolean(patch.pinned);

  try {
    await updateDoc(doc(db, 'shops', userId, 'notes', noteId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteNoteFirestore(
  userId: string,
  noteId: string
): Promise<void> {
  const path = `shops/${userId}/notes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'shops', userId, 'notes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedDemoCustomersForUser(userId: string): Promise<void> {
  const path = `shops/${userId}/customers`;
  const now = new Date();
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600 * 1000).toISOString();
  const daysAgo = (d: number) => new Date(now.getTime() - d * 86400 * 1000).toISOString();

  const raviId = `cust_demo_ravi_${Date.now().toString(36)}`;
  const kumarId = `cust_demo_kumar_${Date.now().toString(36)}`;
  const priyaId = `cust_demo_priya_${Date.now().toString(36)}`;

  try {
    const custBatch = writeBatch(db);
    custBatch.set(doc(db, 'shops', userId, 'customers', raviId), {
      ownerId: userId,
      name: 'Ravi',
      phone: '+91 98765 43210',
      notes: 'Sample customer · Regular grocery buyer',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    custBatch.set(doc(db, 'shops', userId, 'customers', kumarId), {
      ownerId: userId,
      name: 'Kumar',
      phone: '+91 98412 77889',
      notes: 'Sample customer · Tea stall supplies',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    custBatch.set(doc(db, 'shops', userId, 'customers', priyaId), {
      ownerId: userId,
      name: 'Priya',
      phone: '+91 97900 11223',
      notes: 'Sample customer · Household account',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await custBatch.commit();

    const txBatch = writeBatch(db);
    txBatch.set(doc(db, 'shops', userId, 'transactions', `TXN-DEMO1-${Date.now().toString(36)}`), {
      ownerId: userId,
      customerId: raviId,
      amount: 1000,
      transactionType: 'CREDIT',
      correctionDirection: 'NONE',
      relatedTransactionId: '',
      description: 'Monthly groceries (Sample)',
      timestamp: daysAgo(3),
      status: 'CONFIRMED',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    txBatch.set(doc(db, 'shops', userId, 'transactions', `TXN-DEMO2-${Date.now().toString(36)}`), {
      ownerId: userId,
      customerId: raviId,
      amount: 500,
      transactionType: 'PAYMENT',
      correctionDirection: 'NONE',
      relatedTransactionId: '',
      description: 'Cash repayment (Sample)',
      timestamp: hoursAgo(3),
      status: 'CONFIRMED',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    txBatch.set(doc(db, 'shops', userId, 'transactions', `TXN-DEMO3-${Date.now().toString(36)}`), {
      ownerId: userId,
      customerId: kumarId,
      amount: 750,
      transactionType: 'CREDIT',
      correctionDirection: 'NONE',
      relatedTransactionId: '',
      description: 'Tea & sugar credit (Sample)',
      timestamp: daysAgo(2),
      status: 'CONFIRMED',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    txBatch.set(doc(db, 'shops', userId, 'transactions', `TXN-DEMO4-${Date.now().toString(36)}`), {
      ownerId: userId,
      customerId: kumarId,
      amount: 500,
      transactionType: 'PAYMENT',
      correctionDirection: 'NONE',
      relatedTransactionId: '',
      description: 'UPI payment (Sample)',
      timestamp: daysAgo(1),
      status: 'CONFIRMED',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await txBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function clearShopCollectionsForUser(
  userId: string,
  customerIds: string[],
  transactionIds: string[],
  reminderIds: string[],
  noteIds: string[] = []
): Promise<void> {
  const path = `shops/${userId}`;
  try {
    const refs = [
      ...transactionIds.map((id) => doc(db, 'shops', userId, 'transactions', id)),
      ...reminderIds.map((id) => doc(db, 'shops', userId, 'reminders', id)),
      ...noteIds.map((id) => doc(db, 'shops', userId, 'notes', id)),
      ...customerIds.map((id) => doc(db, 'shops', userId, 'customers', id)),
    ];
    await commitDeleteRefsInChunks(refs);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
