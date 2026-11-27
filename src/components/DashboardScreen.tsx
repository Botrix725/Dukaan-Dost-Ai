import React, { useMemo, useState } from 'react';
import { BellPlus, CheckCircle2, Circle, ChevronRight, Trash2 } from 'lucide-react';
import type {
  CurrencyPreference,
  CustomerWithSummary,
  NavTab,
  Reminder,
  Transaction,
} from '../types/ledger';
import {
  formatCurrency,
  formatDateTime,
  formatShortDate,
  isSameLocalDay,
  isSameMonth,
  isWithinLastDays,
} from '../utils/formatters';

interface DashboardScreenProps {
  customers: CustomerWithSummary[];
  transactions: Transaction[];
  reminders: Reminder[];
  currency: CurrencyPreference;
  onNavigate: (tab: NavTab) => void;
  onOpenCustomerProfile: (customerId: string) => void;
  onAddReminder: (input: { customer_id: string; reminder_date: string; note: string }) => void;
  onToggleReminder: (reminderId: string) => void;
  onDeleteReminder: (reminderId: string) => void;
}

type SummaryPeriod = 'daily' | 'weekly' | 'monthly';

export const DashboardScreen: React.FC<DashboardScreenProps> = ({
  customers,
  transactions,
  reminders,
  currency,
  onNavigate,
  onOpenCustomerProfile,
  onAddReminder,
  onToggleReminder,
  onDeleteReminder,
}) => {
  const [period, setPeriod] = useState<SummaryPeriod>('daily');
  const [showAddReminder, setShowAddReminder] = useState(false);
  const [remCustomerId, setRemCustomerId] = useState(customers[0]?.id ?? '');
  const [remDate, setRemDate] = useState(() =>
    new Date(Date.now() + 86400 * 1000).toISOString().slice(0, 10)
  );
  const [remNote, setRemNote] = useState('');

  const customerMap = useMemo(
    () => new Map(customers.map((c) => [c.id, c])),
    [customers]
  );

  const metrics = useMemo(() => {
    const totalOutstanding = customers.reduce((s, c) => s + c.outstandingBalance, 0);
    const pendingCustomersCount = customers.filter((c) => c.outstandingBalance > 0).length;

    const inPeriod = (iso: string) => {
      if (period === 'daily') return isSameLocalDay(iso);
      if (period === 'weekly') return isWithinLastDays(iso, 7);
      return isSameMonth(iso);
    };

    const periodCredit = transactions
      .filter((t) => t.status !== 'REVERSED' && t.transaction_type === 'CREDIT' && inPeriod(t.timestamp))
      .reduce((s, t) => s + t.amount, 0);

    const periodPayments = transactions
      .filter((t) => t.status !== 'REVERSED' && t.transaction_type === 'PAYMENT' && inPeriod(t.timestamp))
      .reduce((s, t) => s + t.amount, 0);

    const todayCredit = transactions
      .filter((t) => t.status !== 'REVERSED' && t.transaction_type === 'CREDIT' && isSameLocalDay(t.timestamp))
      .reduce((s, t) => s + t.amount, 0);

    const todayPayments = transactions
      .filter((t) => t.status !== 'REVERSED' && t.transaction_type === 'PAYMENT' && isSameLocalDay(t.timestamp))
      .reduce((s, t) => s + t.amount, 0);

    return {
      totalOutstanding,
      pendingCustomersCount,
      periodCredit,
      periodPayments,
      todayCredit,
      todayPayments,
    };
  }, [customers, transactions, period]);

  // 7-day bar chart series computed from stored transactions
  const chartDays = useMemo(() => {
    const days: Array<{ label: string; credit: number; payment: number }> = [];
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date();
      d.setDate(d.getDate() - offset);
      const label = d.toLocaleDateString('en-IN', { weekday: 'short' });
      const credit = transactions
        .filter((t) => t.status !== 'REVERSED' && t.transaction_type === 'CREDIT' && isSameLocalDay(t.timestamp, d))
        .reduce((s, t) => s + t.amount, 0);
      const payment = transactions
        .filter((t) => t.status !== 'REVERSED' && t.transaction_type === 'PAYMENT' && isSameLocalDay(t.timestamp, d))
        .reduce((s, t) => s + t.amount, 0);
      days.push({ label, credit, payment });
    }
    return days;
  }, [transactions]);

  const maxChartValue = Math.max(
    100,
    ...chartDays.flatMap((d) => [d.credit, d.payment])
  );

  const overdueCustomers = useMemo(
    () =>
      customers
        .filter((c) => c.outstandingBalance > 0)
        .sort((a, b) => b.outstandingBalance - a.outstandingBalance),
    [customers]
  );

  const recentActivity = useMemo(
    () =>
      [...transactions]
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
        .slice(0, 6),
    [transactions]
  );

  const handleSaveReminder = (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = remCustomerId || customers[0]?.id;
    if (!targetId) return;
    onAddReminder({
      customer_id: targetId,
      reminder_date: remDate,
      note: remNote || 'Follow up on pending balance',
    });
    setRemNote('');
    setShowAddReminder(false);
  };

  const periodLabel =
    period === 'daily' ? 'Today' : period === 'weekly' ? 'Last 7 Days' : 'This Month';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--dd-text)]">
            Business Dashboard
          </h1>
          <p className="text-sm text-[var(--dd-text-muted)] mt-0.5">
            Live balances and summaries computed from stored ledger records
          </p>
        </div>

        <div className="inline-flex items-center p-1 rounded-xl bg-[var(--dd-surface)] border border-[var(--dd-border)] self-start">
          {(
            [
              { id: 'daily', label: 'Daily' },
              { id: 'weekly', label: 'Weekly' },
              { id: 'monthly', label: 'Monthly' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPeriod(tab.id)}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                period === tab.id
                  ? 'bg-[var(--dd-accent)] text-white'
                  : 'text-[var(--dd-text-muted)] hover:text-[var(--dd-text)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Summary Grid */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--dd-text-muted)]">
            Total Outstanding Credit
          </p>
          <p className="mt-2 text-2xl font-semibold font-mono-tabular">
            {formatCurrency(metrics.totalOutstanding, currency)}
          </p>
          <p className="mt-1 text-xs text-[var(--dd-text-muted)]">
            Across all customers
          </p>
        </div>

        <div className="rounded-2xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--dd-text-muted)]">
            Credit Given ({periodLabel})
          </p>
          <p className="mt-2 text-2xl font-semibold font-mono-tabular">
            {formatCurrency(metrics.periodCredit, currency)}
          </p>
          <p className="mt-1 text-xs text-[var(--dd-text-muted)]">
            Today: {formatCurrency(metrics.todayCredit, currency)}
          </p>
        </div>

        <div className="rounded-2xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--dd-text-muted)]">
            Repayments ({periodLabel})
          </p>
          <p className="mt-2 text-2xl font-semibold font-mono-tabular text-[var(--dd-success)]">
            {formatCurrency(metrics.periodPayments, currency)}
          </p>
          <p className="mt-1 text-xs text-[var(--dd-text-muted)]">
            Today: {formatCurrency(metrics.todayPayments, currency)}
          </p>
        </div>

        <div className="rounded-2xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-4 sm:p-5">
          <p className="text-xs font-medium text-[var(--dd-text-muted)]">
            Customers
          </p>
          <p className="mt-2 text-2xl font-semibold font-mono-tabular">
            {customers.length}
          </p>
          <p className="mt-1 text-xs text-[var(--dd-text-muted)]">
            {metrics.pendingCustomersCount} with pending balance
          </p>
        </div>
      </section>

      {/* Two-Column Chart + Pending Balances */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* 7-Day Credit vs Repayments Chart */}
        <section className="rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
            <div>
              <h2 className="text-base font-semibold text-[var(--dd-text)]">
                7-Day Cashflow Activity
              </h2>
              <p className="text-xs text-[var(--dd-text-muted)]">
                Daily credit given compared with repayments collected
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-[var(--dd-text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[var(--dd-text)]" />
                Credit
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[var(--dd-accent)]" />
                Repaid
              </span>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2 sm:gap-3 items-end h-44 pt-4">
            {chartDays.map((day, idx) => {
              const creditHeight = Math.round((day.credit / maxChartValue) * 100);
              const payHeight = Math.round((day.payment / maxChartValue) * 100);
              return (
                <div key={idx} className="flex flex-col items-center h-full justify-end gap-2">
                  <div className="w-full flex items-end justify-center gap-1 flex-1">
                    <div
                      title={`Credit: ${formatCurrency(day.credit, currency)}`}
                      className="w-2.5 sm:w-3.5 rounded-t-md bg-[var(--dd-text)]/80 transition-all"
                      style={{ height: `${Math.max(day.credit > 0 ? 8 : 2, creditHeight)}%` }}
                    />
                    <div
                      title={`Repaid: ${formatCurrency(day.payment, currency)}`}
                      className="w-2.5 sm:w-3.5 rounded-t-md bg-[var(--dd-accent)] transition-all"
                      style={{ height: `${Math.max(day.payment > 0 ? 8 : 2, payHeight)}%` }}
                    />
                  </div>
                  <span className="text-[11px] text-[var(--dd-text-muted)]">{day.label}</span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Payment Reminders & Overdue Balances */}
        <section className="rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[var(--dd-text)]">
                Payment Reminders
              </h2>
              <p className="text-xs text-[var(--dd-text-muted)]">
                Manual follow-ups only · No messages sent without your action
              </p>
            </div>
            {customers.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (!remCustomerId && customers[0]) setRemCustomerId(customers[0].id);
                  setShowAddReminder((p) => !p);
                }}
                className="min-h-[40px] px-3.5 rounded-xl bg-[var(--dd-surface-subtle)] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--dd-accent-soft)] hover:text-[var(--dd-accent)] cursor-pointer"
              >
                <BellPlus className="w-4 h-4" />
                <span>Add</span>
              </button>
            )}
          </div>

          {showAddReminder && (
            <form onSubmit={handleSaveReminder} className="space-y-3 p-4 rounded-2xl bg-[var(--dd-bg)]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={remCustomerId}
                  onChange={(e) => setRemCustomerId(e.target.value)}
                  className="min-h-[42px] px-3 rounded-xl bg-[var(--dd-surface)] border border-[var(--dd-border)] text-sm"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({formatCurrency(c.outstandingBalance, currency)})
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  required
                  value={remDate}
                  onChange={(e) => setRemDate(e.target.value)}
                  className="min-h-[42px] px-3 rounded-xl bg-[var(--dd-surface)] border border-[var(--dd-border)] text-sm"
                />
              </div>
              <input
                type="text"
                value={remNote}
                onChange={(e) => setRemNote(e.target.value)}
                placeholder="Note (e.g. Ask politely when visiting shop)"
                className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--dd-surface)] border border-[var(--dd-border)] text-sm"
              />
              <button
                type="submit"
                className="min-h-[42px] px-4 rounded-xl bg-[var(--dd-accent)] text-white text-sm font-medium cursor-pointer"
              >
                Save Reminder
              </button>
            </form>
          )}

          {reminders.length === 0 ? (
            <p className="text-sm text-[var(--dd-text-muted)] py-2">
              No reminders scheduled.
            </p>
          ) : (
            <div className="divide-y divide-[var(--dd-border)]">
              {reminders.map((rem) => {
                const cust = customerMap.get(rem.customer_id);
                return (
                  <div key={rem.id} className="py-3 flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onToggleReminder(rem.id)}
                      className="flex items-start gap-2.5 text-left cursor-pointer"
                    >
                      {rem.status === 'COMPLETED' ? (
                        <CheckCircle2 className="w-5 h-5 text-[var(--dd-success)] shrink-0 mt-0.5" />
                      ) : (
                        <Circle className="w-5 h-5 text-[var(--dd-text-muted)] shrink-0 mt-0.5" />
                      )}
                      <div>
                        <p
                          className={`text-sm font-medium ${
                            rem.status === 'COMPLETED'
                              ? 'line-through text-[var(--dd-text-muted)]'
                              : 'text-[var(--dd-text)]'
                          }`}
                        >
                          {cust?.name ?? 'Customer'}: {rem.note}
                        </p>
                        <p className="text-xs text-[var(--dd-text-muted)] mt-0.5">
                          {formatShortDate(rem.reminder_date)}
                          {cust ? ` · Due ${formatCurrency(cust.outstandingBalance, currency)}` : ''}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteReminder(rem.id)}
                      aria-label="Delete reminder"
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[var(--dd-text-muted)] hover:text-[var(--dd-error)] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {overdueCustomers.length > 0 && (
            <div className="pt-3 border-t border-[var(--dd-border)]">
              <p className="text-xs font-medium text-[var(--dd-text-muted)] mb-2">
                Pending Balances
              </p>
              <div className="space-y-1.5">
                {overdueCustomers.slice(0, 4).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onOpenCustomerProfile(c.id)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[var(--dd-bg)] hover:bg-[var(--dd-surface-subtle)] flex items-center justify-between text-sm cursor-pointer"
                  >
                    <span className="font-medium">{c.name}</span>
                    <span className="font-mono-tabular font-semibold">
                      {formatCurrency(c.outstandingBalance, currency)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Recent Activity */}
      <section className="rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[var(--dd-text)]">Recent Activity</h2>
          <button
            type="button"
            onClick={() => onNavigate('business')}
            className="text-xs font-medium text-[var(--dd-accent-ink)] inline-flex items-center gap-1 hover:underline cursor-pointer"
          >
            <span>All Transactions</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentActivity.length === 0 ? (
          <p className="text-sm text-[var(--dd-text-muted)]">No transactions recorded yet.</p>
        ) : (
          <div className="divide-y divide-[var(--dd-border)]">
            {recentActivity.map((tx) => {
              const cust = customerMap.get(tx.customer_id);
              return (
                <div key={tx.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[var(--dd-text)]">
                      {cust?.name ?? 'Unknown'} ·{' '}
                      {tx.transaction_type === 'CREDIT'
                        ? 'Credit'
                        : tx.transaction_type === 'PAYMENT'
                          ? 'Repayment'
                          : 'Correction'}
                    </div>
                    <div className="text-xs text-[var(--dd-text-muted)] truncate">
                      {formatDateTime(tx.timestamp)} · {tx.description}
                    </div>
                  </div>
                  <div
                    className={`text-sm font-semibold font-mono-tabular shrink-0 ${
                      tx.transaction_type === 'PAYMENT'
                        ? 'text-[var(--dd-success)]'
                        : 'text-[var(--dd-text)]'
                    }`}
                  >
                    {tx.transaction_type === 'PAYMENT' ? '−' : '+'}
                    {formatCurrency(tx.amount, currency)}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
