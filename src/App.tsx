import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import { Loader2 } from 'lucide-react';
import type {
  AppLanguage,
  Customer,
  NavTab,
  NoteType,
  Reminder,
  ScratchpadNote,
  ShopProfile,
  Transaction,
  TransactionType,
  UserAccount,
} from './types/ledger';
import { auth } from './services/firebase/firebaseClient';
import { logoutShopkeeper } from './services/firebase/authService';
import {
  addCustomerFirestore,
  addNoteFirestore,
  addReminderFirestore,
  addTransactionFirestore,
  clearShopCollectionsForUser,
  completeShopOnboarding,
  deleteCustomerFirestore,
  deleteNoteFirestore,
  deleteReminderFirestore,
  reverseTransactionFirestore,
  saveShopProfileFirestore,
  seedDemoCustomersForUser,
  subscribeCustomers,
  subscribeNotes,
  subscribeReminders,
  subscribeShopProfile,
  subscribeTransactions,
  subscribeUserAccount,
  toggleReminderStatusFirestore,
  updateCustomerFirestore,
  updateNoteFirestore,
} from './services/firebase/firestoreLedgerService';
import { computeCustomerSummaries } from './services/storage/LedgerRepository';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthScreen } from './components/AuthScreen';
import { OnboardingScreen } from './components/OnboardingScreen';
import { LayoutShell } from './components/LayoutShell';
import { NotetakerScreen } from './components/NotetakerScreen';
import { DictationScreen } from './components/DictationScreen';
import { MyVoiceScreen } from './components/MyVoiceScreen';
import { ScratchpadScreen } from './components/ScratchpadScreen';
import { BusinessHubScreen } from './components/BusinessHubScreen';

function getInitialAuthRoute(): 'login' | 'register' | null {
  if (typeof window === 'undefined') return null;
  const path = window.location.pathname.toLowerCase();
  if (path === '/login' || path === '/signin') return 'login';
  if (path === '/register' || path === '/signup') return 'register';
  return null;
}

function DukaanDostRoot() {
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authPageMode, setAuthPageMode] = useState<'login' | 'register' | null>(getInitialAuthRoute);
  const [userAccount, setUserAccount] = useState<UserAccount | null>(null);
  const [shopProfile, setShopProfile] = useState<ShopProfile | null>(null);
  const [shopLoaded, setShopLoaded] = useState(false);

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [notes, setNotes] = useState<ScratchpadNote[]>([]);
  const [runtimeError, setRuntimeError] = useState<Error | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('notetaker');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [dictationAutoStartSignal, setDictationAutoStartSignal] = useState(0);
  const [pendingDictationPhrase, setPendingDictationPhrase] = useState<string | null>(null);

  useEffect(() => {
    const handlePopState = () => {
      setAuthPageMode(getInitialAuthRoute());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    let previousUid: string | null = null;
    const unsub = onAuthStateChanged(auth, (user) => {
      const nextUid = user?.uid ?? null;
      if (previousUid && nextUid && previousUid !== nextUid) {
        setAuthPageMode(null);
        if (window.location.pathname === '/login' || window.location.pathname === '/register') {
          window.history.replaceState(null, '', '/');
        }
      }
      previousUid = nextUid;
      setAuthUser(user);
      setAuthReady(true);
      if (!user) {
        setUserAccount(null);
        setShopProfile(null);
        setShopLoaded(false);
        setCustomers([]);
        setTransactions([]);
        setReminders([]);
        setNotes([]);
        setSelectedCustomerId(null);
        setActiveTab('notetaker');
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!authUser) return;
    setShopLoaded(false);

    const unsubUser = subscribeUserAccount(
      authUser.uid,
      (acc) => setUserAccount(acc),
      (err) => setRuntimeError(err)
    );

    const unsubShop = subscribeShopProfile(
      authUser.uid,
      (prof) => {
        setShopProfile(prof);
        setShopLoaded(true);
      },
      (err) => setRuntimeError(err)
    );

    return () => {
      unsubUser();
      unsubShop();
    };
  }, [authUser]);

  useEffect(() => {
    if (!authUser || !shopProfile?.onboarding_completed) return;

    const unsubCust = subscribeCustomers(
      authUser.uid,
      (list) => setCustomers(list),
      (err) => setRuntimeError(err)
    );
    const unsubTx = subscribeTransactions(
      authUser.uid,
      (list) => setTransactions(list),
      (err) => setRuntimeError(err)
    );
    const unsubRem = subscribeReminders(
      authUser.uid,
      (list) => setReminders(list),
      (err) => setRuntimeError(err)
    );
    const unsubNotes = subscribeNotes(
      authUser.uid,
      (list) => setNotes(list),
      (err) => setRuntimeError(err)
    );

    return () => {
      unsubCust();
      unsubTx();
      unsubRem();
      unsubNotes();
    };
  }, [authUser, shopProfile?.onboarding_completed]);

  useEffect(() => {
    const theme = shopProfile?.theme ?? 'light';
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    if (Capacitor.isNativePlatform()) {
      StatusBar.setStyle({
        style: theme === 'dark' ? Style.Dark : Style.Light,
      }).catch(() => undefined);
    }
  }, [shopProfile?.theme]);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      SplashScreen.hide().catch(() => undefined);
    }
  }, []);

  const customerSummaries = useMemo(
    () => computeCustomerSummaries(customers, transactions),
    [customers, transactions]
  );

  const pendingSyncCount = useMemo(
    () => transactions.filter((t) => t.status === 'PENDING_SYNC').length,
    [transactions]
  );

  if (runtimeError) {
    throw runtimeError;
  }

  const openLoginPage = (mode: 'login' | 'register' = 'login') => {
    setAuthPageMode(mode);
    if (typeof window !== 'undefined') {
      const targetPath = mode === 'register' ? '/register' : '/login';
      if (window.location.pathname !== targetPath) {
        window.history.pushState(null, '', targetPath);
      }
    }
  };

  const closeLoginPage = () => {
    setAuthPageMode(null);
    if (typeof window !== 'undefined' && window.location.pathname !== '/') {
      window.history.pushState(null, '', '/');
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[var(--dd-bg)] flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-[var(--dd-accent)] animate-spin" />
      </div>
    );
  }

  if (!authUser) {
    return <AuthScreen initialMode={authPageMode ?? 'login'} onAuthSuccess={closeLoginPage} />;
  }

  if (authPageMode) {
    return (
      <AuthScreen
        initialMode={authPageMode}
        activeUserEmail={authUser.email || userAccount?.email || authUser.phoneNumber || 'Shopkeeper'}
        onBackToApp={closeLoginPage}
        onAuthSuccess={closeLoginPage}
        onLogoutCurrent={async () => {
          await logoutShopkeeper();
          setAuthPageMode('login');
        }}
      />
    );
  }

  if (!shopLoaded) {
    return (
      <div className="min-h-screen bg-[var(--dd-bg)] flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-8 h-8 text-[var(--dd-accent)] animate-spin" />
        <p className="text-sm text-[var(--dd-text-muted)]">Loading your shop...</p>
      </div>
    );
  }

  if (!shopProfile || !shopProfile.onboarding_completed) {
    return (
      <OnboardingScreen
        initialOwnerName={userAccount?.full_name || authUser.displayName || ''}
        initialPhone={userAccount?.phone || authUser.phoneNumber || ''}
        userEmail={authUser.email || ''}
        onLogout={() => void logoutShopkeeper()}
        onComplete={async (data) => {
          await completeShopOnboarding(authUser.uid, authUser.email || '', data);
        }}
      />
    );
  }

  const handleSaveProfile = async (next: ShopProfile) => {
    await saveShopProfileFirestore(authUser.uid, next);
  };

  const handleLanguageChange = (language: AppLanguage) => {
    void saveShopProfileFirestore(authUser.uid, {
      ...shopProfile,
      preferred_language: language,
    });
  };

  const handleToggleAutoDetect = (enabled: boolean) => {
    void saveShopProfileFirestore(authUser.uid, {
      ...shopProfile,
      auto_detect_language: enabled,
    });
  };

  const handleAddCustomer = async (input: { name: string; phone?: string; notes?: string }) => {
    const created = await addCustomerFirestore(authUser.uid, input);
    return computeCustomerSummaries([created], [])[0];
  };

  const handleUpdateCustomer = async (
    id: string,
    patch: { name?: string; phone?: string; notes?: string }
  ) => {
    await updateCustomerFirestore(authUser.uid, id, patch);
  };

  const handleDeleteCustomer = async (id: string) => {
    const txIds = transactions.filter((t) => t.customer_id === id).map((t) => t.id);
    const remIds = reminders.filter((r) => r.customer_id === id).map((r) => r.id);
    await deleteCustomerFirestore(authUser.uid, id, txIds, remIds);
  };

  const handleAddTransaction = async (input: {
    customer_id: string;
    amount: number;
    transaction_type: TransactionType;
    description?: string;
  }) => {
    return addTransactionFirestore(authUser.uid, input);
  };

  const handleReverseTransaction = async (transactionId: string, reason: string) => {
    const original = transactions.find((t) => t.id === transactionId);
    if (!original) return;
    await reverseTransactionFirestore(authUser.uid, original, reason);
  };

  const handleAddReminder = async (input: {
    customer_id: string;
    reminder_date: string;
    note: string;
  }) => {
    await addReminderFirestore(authUser.uid, input);
  };

  const handleToggleReminder = async (reminderId: string) => {
    const target = reminders.find((r) => r.id === reminderId);
    if (!target) return;
    await toggleReminderStatusFirestore(authUser.uid, target);
  };

  const handleDeleteReminder = (reminderId: string) => {
    void deleteReminderFirestore(authUser.uid, reminderId);
  };

  const handleAddNote = async (input: {
    title?: string;
    content: string;
    note_type: NoteType;
    language: AppLanguage;
    pinned?: boolean;
  }) => {
    return addNoteFirestore(authUser.uid, input);
  };

  const handleUpdateNote = async (
    noteId: string,
    patch: { title?: string; content?: string; pinned?: boolean }
  ) => {
    await updateNoteFirestore(authUser.uid, noteId, patch);
  };

  const handleDeleteNote = async (noteId: string) => {
    await deleteNoteFirestore(authUser.uid, noteId);
  };

  const handleOpenCustomerProfile = (customerId: string) => {
    setSelectedCustomerId(customerId);
    setActiveTab('business');
  };

  const handleStartDictation = () => {
    setActiveTab('dictation');
    setDictationAutoStartSignal((n) => n + 1);
  };

  const handleRunSnippet = (phrase: string) => {
    setPendingDictationPhrase(phrase);
    setActiveTab('dictation');
  };

  return (
    <LayoutShell
      activeTab={activeTab}
      onTabChange={(tab) => {
        setActiveTab(tab);
        if (tab !== 'business') {
          setSelectedCustomerId(null);
        }
      }}
      shopName={shopProfile.shop_name}
      ownerName={shopProfile.owner_name}
      language={shopProfile.preferred_language}
      autoDetectLanguage={shopProfile.auto_detect_language}
      pendingSyncCount={pendingSyncCount}
      onLogout={() => void logoutShopkeeper()}
      onOpenLoginPage={() => openLoginPage('login')}
    >
      {activeTab === 'notetaker' && (
        <NotetakerScreen
          profile={shopProfile}
          customers={customerSummaries}
          transactions={transactions}
          reminders={reminders}
          notes={notes}
          onStartDictation={handleStartDictation}
          onNavigate={setActiveTab}
          onOpenCustomerProfile={handleOpenCustomerProfile}
          onToggleReminder={handleToggleReminder}
        />
      )}

      {activeTab === 'dictation' && (
        <DictationScreen
          profile={shopProfile}
          customers={customerSummaries}
          transactions={transactions}
          autoStartSignal={dictationAutoStartSignal}
          initialPhrase={pendingDictationPhrase}
          onConsumeInitialPhrase={() => setPendingDictationPhrase(null)}
          onLanguageChange={handleLanguageChange}
          onToggleAutoDetect={handleToggleAutoDetect}
          onNavigate={setActiveTab}
          onOpenCustomerProfile={handleOpenCustomerProfile}
          onAddCustomer={handleAddCustomer}
          onUpdateCustomer={handleUpdateCustomer}
          onSaveTransaction={handleAddTransaction}
          onSaveNote={handleAddNote}
        />
      )}

      {activeTab === 'my-voice' && (
        <MyVoiceScreen
          profile={shopProfile}
          userEmail={authUser.email || ''}
          customers={customers}
          transactions={transactions}
          reminders={reminders}
          onSaveProfile={handleSaveProfile}
          onRunSnippet={handleRunSnippet}
          onSeedDemoData={() => seedDemoCustomersForUser(authUser.uid)}
          onClearAllData={() =>
            clearShopCollectionsForUser(
              authUser.uid,
              customers.map((c) => c.id),
              transactions.map((t) => t.id),
              reminders.map((r) => r.id),
              notes.map((n) => n.id)
            )
          }
          onLogout={logoutShopkeeper}
        />
      )}

      {activeTab === 'scratchpad' && (
        <ScratchpadScreen
          profile={shopProfile}
          notes={notes}
          onAddNote={handleAddNote}
          onUpdateNote={handleUpdateNote}
          onDeleteNote={handleDeleteNote}
        />
      )}

      {activeTab === 'business' && (
        <BusinessHubScreen
          customers={customerSummaries}
          transactions={transactions}
          reminders={reminders}
          currency={shopProfile.currency}
          selectedCustomerId={selectedCustomerId}
          onSelectCustomer={setSelectedCustomerId}
          onBackToNotetaker={() => {
            setSelectedCustomerId(null);
            setActiveTab('notetaker');
          }}
          onStartDictation={handleStartDictation}
          onAddCustomer={handleAddCustomer}
          onUpdateCustomer={handleUpdateCustomer}
          onDeleteCustomer={handleDeleteCustomer}
          onAddTransaction={handleAddTransaction}
          onReverseTransaction={handleReverseTransaction}
          onAddReminder={handleAddReminder}
          onToggleReminder={handleToggleReminder}
          onDeleteReminder={handleDeleteReminder}
        />
      )}
    </LayoutShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DukaanDostRoot />
    </ErrorBoundary>
  );
}
