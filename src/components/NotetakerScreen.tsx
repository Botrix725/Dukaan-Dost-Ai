import React, { useMemo, useState } from 'react';
import {
  Search,
  Sparkles,
  Mic,
  ChevronRight,
  CheckCircle2,
  Circle,
  BriefcaseBusiness,
  X,
  Loader2,
  BookOpen,
  CalendarClock,
  ArrowUpRight,
} from 'lucide-react';
import type {
  AiInsightsResult,
  CustomerWithSummary,
  NavTab,
  Reminder,
  ScratchpadNote,
  ShopProfile,
  Transaction,
} from '../types/ledger';
import {
  formatCurrency,
  formatDateTime,
  formatShortDate,
  isSameLocalDay,
  isSameMonth,
} from '../utils/formatters';
import { getTimeOfDayGreeting } from '../config/languages';
import { fetchAiInsights } from '../services/ai/commandParser';

interface NotetakerScreenProps {
  profile: ShopProfile;
  customers: CustomerWithSummary[];
  transactions: Transaction[];
  reminders: Reminder[];
  notes: ScratchpadNote[];
  onStartDictation: () => void;
  onNavigate: (tab: NavTab) => void;
  onOpenCustomerProfile: (customerId: string) => void;
  onToggleReminder: (reminderId: string) => Promise<void>;
}

export const NotetakerScreen: React.FC<NotetakerScreenProps> = ({
  profile,
  customers,
  transactions,
  reminders,
  notes,
  onStartDictation,
  onNavigate,
  onOpenCustomerProfile,
  onToggleReminder,
}) => {
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [showInsightsModal, setShowInsightsModal] = useState(false);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState('');
  const [insightsData, setInsightsData] = useState<AiInsightsResult | null>(null);
  const [imgError, setImgError] = useState(false);

  const customerMap = useMemo(
    () => new Map(customers.map((c) => [c.id, c])),
    [customers]
  );

  const greeting = getTimeOfDayGreeting(profile.preferred_language);
  const todayFormatted = useMemo(
    () =>
      new Intl.DateTimeFormat('en-IN', {
        weekday: 'long',
        day: 'numeric',
        month: 'short',
      }).format(new Date()),
    []
  );

  const totalOutstanding = useMemo(
    () => customers.reduce((sum, c) => sum + c.outstandingBalance, 0),
    [customers]
  );

  const todaysTransactions = useMemo(
    () =>
      transactions
        .filter((t) => isSameLocalDay(t.timestamp))
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()),
    [transactions]
  );

  const todaysCredit = useMemo(
    () =>
      todaysTransactions
        .filter((t) => t.status !== 'REVERSED' && t.transaction_type === 'CREDIT')
        .reduce((sum, t) => sum + t.amount, 0),
    [todaysTransactions]
  );

  const todaysPayments = useMemo(
    () =>
      todaysTransactions
        .filter((t) => t.status !== 'REVERSED' && t.transaction_type === 'PAYMENT')
        .reduce((sum, t) => sum + t.amount, 0),
    [todaysTransactions]
  );

  const monthCredit = useMemo(
    () =>
      transactions
        .filter(
          (t) =>
            t.status !== 'REVERSED' && t.transaction_type === 'CREDIT' && isSameMonth(t.timestamp)
        )
        .reduce((s, t) => s + t.amount, 0),
    [transactions]
  );

  const monthPayments = useMemo(
    () =>
      transactions
        .filter(
          (t) =>
            t.status !== 'REVERSED' && t.transaction_type === 'PAYMENT' && isSameMonth(t.timestamp)
        )
        .reduce((s, t) => s + t.amount, 0),
    [transactions]
  );

  const pendingReminders = useMemo(
    () =>
      reminders
        .filter((r) => r.status === 'PENDING')
        .sort((a, b) => a.reminder_date.localeCompare(b.reminder_date)),
    [reminders]
  );

  const pendingCustomers = useMemo(
    () =>
      customers
        .filter((c) => c.outstandingBalance > 0)
        .sort((a, b) => b.outstandingBalance - a.outstandingBalance),
    [customers]
  );

  const recentTransactions = useMemo(
    () =>
      [...transactions]
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
        .slice(0, 6),
    [transactions]
  );

  const recentNotes = useMemo(() => notes.slice(0, 4), [notes]);

  const hasAnyRecords =
    customers.length > 0 || transactions.length > 0 || reminders.length > 0 || notes.length > 0;

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return {
        customers: customers.slice(0, 4),
        transactions: recentTransactions.slice(0, 4),
        notes: recentNotes.slice(0, 3),
      };
    }
    return {
      customers: customers
        .filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.phone.toLowerCase().includes(q) ||
            (c.notes ?? '').toLowerCase().includes(q)
        )
        .slice(0, 6),
      transactions: transactions
        .filter((t) => {
          const cust = customerMap.get(t.customer_id);
          return (
            t.description.toLowerCase().includes(q) ||
            t.id.toLowerCase().includes(q) ||
            (cust?.name ?? '').toLowerCase().includes(q)
          );
        })
        .slice(0, 6),
      notes: notes
        .filter(
          (n) => n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q)
        )
        .slice(0, 5),
    };
  }, [searchQuery, customers, transactions, notes, recentTransactions, recentNotes, customerMap]);

  const handleOpenInsights = async () => {
    setShowInsightsModal(true);
    setInsightsError('');
    setInsightsLoading(true);
    try {
      const result = await fetchAiInsights({
        language: profile.preferred_language,
        shopName: profile.shop_name,
        currency: profile.currency,
        totalOutstanding,
        todayCredit: todaysCredit,
        todayPayments: todaysPayments,
        monthCredit,
        monthPayments,
        pendingRemindersCount: pendingReminders.length,
        topDebtors: pendingCustomers.slice(0, 5).map((c) => ({
          name: c.name,
          outstandingBalance: c.outstandingBalance,
        })),
      });
      setInsightsData(result);
    } catch (err) {
      setInsightsError(err instanceof Error ? err.message : 'Unable to generate insights right now.');
    } finally {
      setInsightsLoading(false);
    }
  };

  return (
    <div className="space-y-6 pb-20">
      {/* Header Greeting & Quick Actions */}
      <section className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[var(--dd-text-muted)]">
            {todayFormatted} · {profile.shop_name}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--dd-text)] mt-1">
            {greeting}, {profile.owner_name.split(' ')[0]}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowSearchModal(true)}
            className="min-h-[44px] px-4 rounded-2xl bg-[var(--dd-surface)] border border-[var(--dd-border)] text-sm font-medium text-[var(--dd-text)] hover:bg-[var(--dd-surface-subtle)] inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Search className="w-4 h-4 text-[var(--dd-text-muted)]" />
            <span>Search</span>
          </button>

          <button
            type="button"
            onClick={() => void handleOpenInsights()}
            className="min-h-[44px] px-4 rounded-2xl bg-[var(--dd-yellow-soft)] text-[var(--dd-yellow-ink)] text-sm font-semibold hover:opacity-90 inline-flex items-center gap-2 transition-opacity cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>AI Insights</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('business')}
            className="min-h-[44px] px-4 rounded-2xl bg-[var(--dd-accent-soft)] text-[var(--dd-accent-ink)] text-sm font-semibold hover:opacity-90 inline-flex items-center gap-2 transition-opacity cursor-pointer"
          >
            <BriefcaseBusiness className="w-4 h-4" />
            <span>Business Ledger</span>
          </button>
        </div>
      </section>

      {/* Today's Activity Summary */}
      <section aria-label="Today's business activity" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('business')}
          className="text-left rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-5 shadow-[0_2px_12px_rgba(31,30,36,0.03)] hover:border-[var(--dd-accent)]/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--dd-text-muted)]">
              Pending Outstanding
            </span>
            <ArrowUpRight className="w-4 h-4 text-[var(--dd-text-muted)]" />
          </div>
          <p className="mt-2.5 text-2xl sm:text-3xl font-semibold font-mono-tabular text-[var(--dd-text)]">
            {formatCurrency(totalOutstanding, profile.currency)}
          </p>
          <p className="mt-1 text-xs text-[var(--dd-text-muted)]">
            {pendingCustomers.length} {pendingCustomers.length === 1 ? 'customer' : 'customers'} to follow up
          </p>
        </button>

        <div className="rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-5 shadow-[0_2px_12px_rgba(31,30,36,0.03)]">
          <span className="text-xs font-medium text-[var(--dd-text-muted)]">
            Today's Credit Given
          </span>
          <p className="mt-2.5 text-2xl sm:text-3xl font-semibold font-mono-tabular text-[var(--dd-text)]">
            {formatCurrency(todaysCredit, profile.currency)}
          </p>
          <p className="mt-1 text-xs text-[var(--dd-text-muted)]">
            {todaysTransactions.filter((t) => t.transaction_type === 'CREDIT').length} entries today
          </p>
        </div>

        <div className="rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-5 shadow-[0_2px_12px_rgba(31,30,36,0.03)]">
          <span className="text-xs font-medium text-[var(--dd-text-muted)]">
            Today's Repayments
          </span>
          <p className="mt-2.5 text-2xl sm:text-3xl font-semibold font-mono-tabular text-[var(--dd-success)]">
            {formatCurrency(todaysPayments, profile.currency)}
          </p>
          <p className="mt-1 text-xs text-[var(--dd-text-muted)]">
            {todaysTransactions.filter((t) => t.transaction_type === 'PAYMENT').length} payments collected
          </p>
        </div>
      </section>

      {!hasAnyRecords ? (
        /* Premium Illustrated Empty State */
        <section className="rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-8 sm:p-10 text-center flex flex-col items-center">
          {!imgError ? (
            <img
              src="/src/assets/images/empty_notetaker_1795786706703.jpg"
              alt="Clean shop notebook and voice microphone illustration"
              onError={() => setImgError(true)}
              className="w-52 h-40 object-cover rounded-2xl mb-5"
            />
          ) : (
            <div className="w-20 h-20 rounded-3xl bg-[var(--dd-accent-soft)] text-[var(--dd-accent-ink)] flex items-center justify-center mb-5">
              <Mic className="w-9 h-9" />
            </div>
          )}
          <h2 className="font-display text-2xl font-semibold text-[var(--dd-text)]">
            Your voice notebook is ready
          </h2>
          <p className="mt-2 text-sm text-[var(--dd-text-muted)] max-w-md leading-relaxed">
            Tap the microphone below to add your first customer, record credit, or save a quick shop memo in Tamil, Hindi, or English.
          </p>
          <button
            type="button"
            onClick={onStartDictation}
            className="mt-6 min-h-[48px] px-6 rounded-2xl bg-[var(--dd-accent)] text-white text-sm font-semibold hover:bg-[var(--dd-accent-hover)] inline-flex items-center gap-2 transition-colors cursor-pointer shadow-sm"
          >
            <Mic className="w-4 h-4" />
            <span>Start Voice Dictation</span>
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Upcoming Reminders & Pending Payments */}
          <section className="rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-6 space-y-5 shadow-[0_2px_12px_rgba(31,30,36,0.03)]">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-[var(--dd-yellow-soft)] text-[var(--dd-yellow-ink)] flex items-center justify-center">
                  <CalendarClock className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-[var(--dd-text)]">
                    Reminders & Pending Dues
                  </h2>
                  <p className="text-xs text-[var(--dd-text-muted)]">
                    {pendingReminders.length} reminders · {pendingCustomers.length} pending accounts
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('business')}
                className="text-xs font-semibold text-[var(--dd-accent-ink)] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Manage</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {pendingReminders.length === 0 && pendingCustomers.length === 0 ? (
              <p className="text-sm text-[var(--dd-text-muted)] py-2">
                All caught up! No pending payments or follow-up reminders.
              </p>
            ) : (
              <div className="space-y-4">
                {pendingReminders.slice(0, 4).map((rem) => {
                  const cust = customerMap.get(rem.customer_id);
                  return (
                    <div
                      key={rem.id}
                      className="flex items-start justify-between gap-3 p-3.5 rounded-2xl bg-[var(--dd-bg)]"
                    >
                      <button
                        type="button"
                        onClick={() => void onToggleReminder(rem.id)}
                        className="flex items-start gap-2.5 text-left cursor-pointer"
                      >
                        {rem.status === 'COMPLETED' ? (
                          <CheckCircle2 className="w-5 h-5 text-[var(--dd-success)] shrink-0 mt-0.5" />
                        ) : (
                          <Circle className="w-5 h-5 text-[var(--dd-text-muted)] shrink-0 mt-0.5" />
                        )}
                        <div>
                          <p className="text-sm font-medium text-[var(--dd-text)]">
                            {cust?.name ?? 'Customer'} — {rem.note}
                          </p>
                          <p className="text-xs text-[var(--dd-text-muted)] mt-0.5">
                            Due {formatShortDate(rem.reminder_date)}
                            {cust ? ` · ${formatCurrency(cust.outstandingBalance, profile.currency)}` : ''}
                          </p>
                        </div>
                      </button>
                    </div>
                  );
                })}

                {pendingCustomers.length > 0 && (
                  <div className="divide-y divide-[var(--dd-border)] border-t border-[var(--dd-border)] pt-2">
                    {pendingCustomers.slice(0, 4).map((cust) => (
                      <button
                        key={cust.id}
                        type="button"
                        onClick={() => onOpenCustomerProfile(cust.id)}
                        className="w-full min-h-[50px] py-2.5 flex items-center justify-between text-left hover:opacity-80 transition-opacity cursor-pointer"
                      >
                        <div>
                          <p className="text-sm font-medium text-[var(--dd-text)]">{cust.name}</p>
                          <p className="text-xs text-[var(--dd-text-muted)]">
                            {cust.phone || 'No phone'}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold font-mono-tabular text-[var(--dd-text)]">
                            {formatCurrency(cust.outstandingBalance, profile.currency)}
                          </span>
                          <ChevronRight className="w-4 h-4 text-[var(--dd-text-muted)]" />
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Past Transaction Notes & Voice Memos */}
          <section className="rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-6 space-y-5 shadow-[0_2px_12px_rgba(31,30,36,0.03)]">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-[var(--dd-accent-soft)] text-[var(--dd-accent-ink)] flex items-center justify-center">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-[var(--dd-text)]">
                    Recent Activity & Notes
                  </h2>
                  <p className="text-xs text-[var(--dd-text-muted)]">
                    Latest ledger entries and scratchpad memos
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('scratchpad')}
                className="text-xs font-semibold text-[var(--dd-accent-ink)] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Scratchpad</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {recentTransactions.length === 0 && recentNotes.length === 0 ? (
              <p className="text-sm text-[var(--dd-text-muted)] py-2">
                No recent transaction notes recorded yet.
              </p>
            ) : (
              <div className="space-y-4">
                {recentTransactions.length > 0 && (
                  <div className="divide-y divide-[var(--dd-border)]">
                    {recentTransactions.slice(0, 5).map((tx) => {
                      const cust = customerMap.get(tx.customer_id);
                      const isPay = tx.transaction_type === 'PAYMENT';
                      return (
                        <button
                          key={tx.id}
                          type="button"
                          onClick={() => cust && onOpenCustomerProfile(cust.id)}
                          className="w-full py-3 flex items-center justify-between gap-3 text-left hover:opacity-80 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[var(--dd-text)] truncate">
                              {cust?.name ?? 'Customer'} · {tx.description}
                            </p>
                            <p className="text-xs text-[var(--dd-text-muted)] mt-0.5">
                              {formatDateTime(tx.timestamp)} ·{' '}
                              {isPay ? 'Repayment' : tx.transaction_type === 'CREDIT' ? 'Credit' : 'Correction'}
                            </p>
                          </div>
                          <span
                            className={`text-sm font-semibold font-mono-tabular shrink-0 ${
                              isPay ? 'text-[var(--dd-success)]' : 'text-[var(--dd-text)]'
                            }`}
                          >
                            {isPay ? '−' : '+'}
                            {formatCurrency(tx.amount, profile.currency)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {recentNotes.length > 0 && (
                  <div className="pt-3 border-t border-[var(--dd-border)] space-y-2.5">
                    <p className="text-xs font-medium text-[var(--dd-text-muted)]">
                      Saved Shop Notes
                    </p>
                    {recentNotes.slice(0, 2).map((note) => (
                      <button
                        key={note.id}
                        type="button"
                        onClick={() => onNavigate('scratchpad')}
                        className="w-full text-left p-3.5 rounded-2xl bg-[var(--dd-bg)] hover:bg-[var(--dd-surface-subtle)] transition-colors cursor-pointer"
                      >
                        <p className="text-sm font-medium text-[var(--dd-text)] truncate">
                          {note.title || 'Voice Note'}
                        </p>
                        <p className="text-xs text-[var(--dd-text-muted)] line-clamp-2 mt-0.5">
                          {note.content}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Prominent Bottom Circular Voice Recording Button */}
      <div className="fixed bottom-24 md:bottom-8 right-5 sm:right-8 z-30 flex items-center gap-3">
        <button
          type="button"
          onClick={onStartDictation}
          aria-label="Start voice recording"
          className="group w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-full bg-[var(--dd-accent)] text-white flex items-center justify-center shadow-[0_10px_30px_rgba(124,106,230,0.4)] hover:bg-[var(--dd-accent-hover)] active:scale-95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--dd-accent)]/30"
        >
          <Mic className="w-7 h-7 transition-transform group-hover:scale-105" />
        </button>
      </div>

      {/* Unified Search Modal */}
      {showSearchModal && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 p-4 pt-14 sm:pt-20 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-5 sm:p-6 shadow-2xl space-y-4 max-h-[80vh] flex flex-col">
            <div className="flex items-center gap-2.5">
              <Search className="w-4 h-4 text-[var(--dd-text-muted)] shrink-0" />
              <input
                type="search"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search customers, transactions, or notes..."
                className="flex-1 min-w-0 bg-transparent text-sm text-[var(--dd-text)] placeholder:text-[var(--dd-text-muted)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowSearchModal(false)}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[var(--dd-text-muted)] hover:bg-[var(--dd-surface-subtle)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="border-t border-[var(--dd-border)] pt-3 overflow-y-auto space-y-4">
              {searchResults.customers.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-[var(--dd-text-muted)]">Customers</p>
                  {searchResults.customers.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setShowSearchModal(false);
                        onOpenCustomerProfile(c.id);
                      }}
                      className="w-full px-3 py-2.5 rounded-2xl bg-[var(--dd-bg)] hover:bg-[var(--dd-accent-soft)] flex items-center justify-between text-left cursor-pointer"
                    >
                      <span className="text-sm font-medium">{c.name}</span>
                      <span className="text-xs font-mono-tabular font-semibold">
                        {formatCurrency(c.outstandingBalance, profile.currency)}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {searchResults.transactions.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-[var(--dd-text-muted)]">Transactions</p>
                  {searchResults.transactions.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setShowSearchModal(false);
                        onOpenCustomerProfile(t.customer_id);
                      }}
                      className="w-full px-3 py-2.5 rounded-2xl bg-[var(--dd-bg)] hover:bg-[var(--dd-accent-soft)] flex items-center justify-between text-left cursor-pointer"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="text-sm font-medium truncate">
                          {customerMap.get(t.customer_id)?.name ?? 'Customer'} · {t.description}
                        </p>
                        <p className="text-xs text-[var(--dd-text-muted)]">
                          {formatDateTime(t.timestamp)}
                        </p>
                      </div>
                      <span className="text-xs font-mono-tabular font-semibold shrink-0">
                        {formatCurrency(t.amount, profile.currency)}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {searchResults.notes.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-[var(--dd-text-muted)]">Scratchpad Notes</p>
                  {searchResults.notes.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        setShowSearchModal(false);
                        onNavigate('scratchpad');
                      }}
                      className="w-full px-3 py-2.5 rounded-2xl bg-[var(--dd-bg)] hover:bg-[var(--dd-accent-soft)] text-left cursor-pointer"
                    >
                      <p className="text-sm font-medium truncate">{n.title || 'Note'}</p>
                      <p className="text-xs text-[var(--dd-text-muted)] truncate">{n.content}</p>
                    </button>
                  ))}
                </div>
              )}

              {searchResults.customers.length === 0 &&
                searchResults.transactions.length === 0 &&
                searchResults.notes.length === 0 && (
                  <p className="text-sm text-[var(--dd-text-muted)] text-center py-6">
                    No matching customers, transactions, or notes found.
                  </p>
                )}
            </div>
          </div>
        </div>
      )}

      {/* AI Insights Modal */}
      {showInsightsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-[var(--dd-yellow-soft)] text-[var(--dd-yellow-ink)] flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </div>
                <h2 className="font-display text-xl font-semibold text-[var(--dd-text)]">
                  Shop AI Insights
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowInsightsModal(false)}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[var(--dd-text-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {insightsLoading ? (
              <div className="py-10 flex flex-col items-center gap-3 text-center">
                <Loader2 className="w-7 h-7 text-[var(--dd-accent)] animate-spin" />
                <p className="text-sm text-[var(--dd-text-muted)]">
                  Summarizing your shop cashflow and pending payments...
                </p>
              </div>
            ) : insightsError ? (
              <div className="p-4 rounded-2xl bg-[var(--dd-error-soft)] text-[var(--dd-error)] text-sm">
                {insightsError}
              </div>
            ) : insightsData ? (
              <div className="space-y-4">
                {insightsData.summaryHeadline && (
                  <p className="text-sm font-semibold text-[var(--dd-text)] leading-relaxed">
                    {insightsData.summaryHeadline}
                  </p>
                )}
                <ul className="space-y-2.5">
                  {insightsData.insights.map((item, idx) => (
                    <li
                      key={idx}
                      className="p-3.5 rounded-2xl bg-[var(--dd-bg)] text-sm text-[var(--dd-text)] leading-relaxed"
                    >
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <button
              type="button"
              onClick={() => setShowInsightsModal(false)}
              className="w-full min-h-[44px] rounded-2xl bg-[var(--dd-accent)] text-white text-sm font-semibold cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
