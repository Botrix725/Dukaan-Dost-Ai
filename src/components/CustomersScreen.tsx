import React, { useMemo, useState } from 'react';
import {
  Search,
  UserPlus,
  ChevronRight,
  ArrowLeft,
  Phone,
  Pencil,
  Trash2,
  Plus,
  BellPlus,
  CheckCircle2,
  Circle,
  AlertTriangle,
  X,
} from 'lucide-react';
import type {
  CurrencyPreference,
  CustomerWithSummary,
  Reminder,
  Transaction,
  TransactionType,
} from '../types/ledger';
import { formatCurrency, formatDateTime, formatShortDate } from '../utils/formatters';
import { detectDuplicateTransaction } from '../services/storage/LedgerRepository';

interface CustomersScreenProps {
  customers: CustomerWithSummary[];
  transactions: Transaction[];
  reminders: Reminder[];
  currency: CurrencyPreference;
  selectedCustomerId: string | null;
  onSelectCustomer: (id: string | null) => void;
  onAddCustomer: (input: { name: string; phone?: string; notes?: string }) => Promise<CustomerWithSummary>;
  onUpdateCustomer: (id: string, patch: { name?: string; phone?: string; notes?: string }) => Promise<void>;
  onDeleteCustomer: (id: string) => Promise<void>;
  onAddTransaction: (input: {
    customer_id: string;
    amount: number;
    transaction_type: TransactionType;
    description?: string;
  }) => Promise<Transaction>;
  onAddReminder: (input: { customer_id: string; reminder_date: string; note: string }) => Promise<void>;
  onToggleReminder: (reminderId: string) => Promise<void>;
}

export const CustomersScreen: React.FC<CustomersScreenProps> = ({
  customers,
  transactions,
  reminders,
  currency,
  selectedCustomerId,
  onSelectCustomer,
  onAddCustomer,
  onUpdateCustomer,
  onDeleteCustomer,
  onAddTransaction,
  onAddReminder,
  onToggleReminder,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [balanceFilter, setBalanceFilter] = useState<'all' | 'pending' | 'settled'>('all');
  const [historyFilter, setHistoryFilter] = useState<'all' | 'CREDIT' | 'PAYMENT' | 'CORRECTION'>('all');

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [editingCustomer, setEditingCustomer] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Quick Transaction modal inside customer profile
  const [quickTxType, setQuickTxType] = useState<TransactionType | null>(null);
  const [quickTxAmount, setQuickTxAmount] = useState('');
  const [quickTxNotes, setQuickTxNotes] = useState('');
  const [allowOverpayment, setAllowOverpayment] = useState(false);
  const [quickTxError, setQuickTxError] = useState('');

  // Quick Reminder form
  const [showReminderForm, setShowReminderForm] = useState(false);
  const [reminderDate, setReminderDate] = useState(() =>
    new Date(Date.now() + 86400 * 1000).toISOString().slice(0, 10)
  );
  const [reminderNote, setReminderNote] = useState('');

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customers
      .filter((c) => {
        if (balanceFilter === 'pending' && c.outstandingBalance <= 0) return false;
        if (balanceFilter === 'settled' && c.outstandingBalance !== 0) return false;
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          (c.notes ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.outstandingBalance - a.outstandingBalance);
  }, [customers, searchQuery, balanceFilter]);

  const activeCustomer = customers.find((c) => c.id === selectedCustomerId) ?? null;

  const activeCustomerTransactions = useMemo(() => {
    if (!activeCustomer) return [];
    return transactions
      .filter((t) => {
        if (t.customer_id !== activeCustomer.id) return false;
        if (historyFilter !== 'all' && t.transaction_type !== historyFilter) return false;
        return true;
      })
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [transactions, activeCustomer, historyFilter]);

  const activeCustomerReminders = useMemo(() => {
    if (!activeCustomer) return [];
    return reminders
      .filter((r) => r.customer_id === activeCustomer.id)
      .sort((a, b) => a.reminder_date.localeCompare(b.reminder_date));
  }, [reminders, activeCustomer]);

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      setFormError('Please enter the customer name.');
      return;
    }
    setSubmitting(true);
    try {
      const created = await onAddCustomer({
        name: newName,
        phone: newPhone,
        notes: newNotes,
      });
      setNewName('');
      setNewPhone('');
      setNewNotes('');
      setFormError('');
      setShowAddModal(false);
      onSelectCustomer(created.id);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not add customer.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartEdit = (customer: CustomerWithSummary) => {
    setEditName(customer.name);
    setEditPhone(customer.phone);
    setEditNotes(customer.notes ?? '');
    setEditingCustomer(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCustomer || !editName.trim()) return;
    setSubmitting(true);
    try {
      await onUpdateCustomer(activeCustomer.id, {
        name: editName,
        phone: editPhone,
        notes: editNotes,
      });
      setEditingCustomer(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickTxSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCustomer || !quickTxType) return;
    const amt = Number(quickTxAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setQuickTxError('Enter a valid amount greater than ₹0.');
      return;
    }
    if (
      quickTxType === 'PAYMENT' &&
      amt > activeCustomer.outstandingBalance &&
      !allowOverpayment
    ) {
      setQuickTxError('Please confirm overpayment checkbox below before saving.');
      return;
    }
    setSubmitting(true);
    try {
      await onAddTransaction({
        customer_id: activeCustomer.id,
        amount: amt,
        transaction_type: quickTxType,
        description: quickTxNotes.trim() || undefined,
      });
      setQuickTxType(null);
      setQuickTxAmount('');
      setQuickTxNotes('');
      setAllowOverpayment(false);
      setQuickTxError('');
    } catch (err) {
      setQuickTxError(err instanceof Error ? err.message : 'Failed to save transaction.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCustomer) return;
    setSubmitting(true);
    try {
      await onAddReminder({
        customer_id: activeCustomer.id,
        reminder_date: reminderDate,
        note: reminderNote || `Follow up on ${formatCurrency(activeCustomer.outstandingBalance, currency)}`,
      });
      setReminderNote('');
      setShowReminderForm(false);
    } finally {
      setSubmitting(false);
    }
  };

  // CUSTOMER PROFILE VIEW
  if (activeCustomer) {
    const parsedQuickAmt = Number(quickTxAmount);
    const duplicateQuick =
      quickTxType && Number.isFinite(parsedQuickAmt) && parsedQuickAmt > 0
        ? detectDuplicateTransaction(transactions, activeCustomer.id, parsedQuickAmt, quickTxType)
        : null;
    const overpayQuick =
      quickTxType === 'PAYMENT' &&
      Number.isFinite(parsedQuickAmt) &&
      parsedQuickAmt > activeCustomer.outstandingBalance;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setEditingCustomer(false);
              setQuickTxType(null);
              onSelectCustomer(null);
            }}
            className="min-h-[44px] inline-flex items-center gap-2 px-3 -ml-2 rounded-xl text-sm font-medium text-[var(--dd-text-muted)] hover:bg-[var(--dd-surface)] hover:text-[var(--dd-text)] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>All Customers</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleStartEdit(activeCustomer)}
              className="min-h-[44px] px-3.5 rounded-xl border border-[var(--dd-border)] bg-[var(--dd-surface)] text-sm font-medium flex items-center gap-1.5 hover:bg-[var(--dd-surface-subtle)] cursor-pointer"
            >
              <Pencil className="w-4 h-4" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteId(activeCustomer.id)}
              className="min-h-[44px] px-3.5 rounded-xl border border-[var(--dd-border)] bg-[var(--dd-surface)] text-sm font-medium text-[var(--dd-error)] flex items-center gap-1.5 hover:bg-[var(--dd-error-soft)] cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete</span>
            </button>
          </div>
        </div>

        {/* Profile Summary Card */}
        <section className="rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-6 space-y-5">
          {editingCustomer ? (
            <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-4">
              <h2 className="text-lg font-semibold">Edit Customer Details</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1">
                    Name
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1">
                    Phone
                  </label>
                  <input
                    type="tel"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1">
                  Notes
                </label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm"
                />
              </div>
              <div className="flex gap-2.5">
                <button
                  type="submit"
                  className="min-h-[44px] px-5 rounded-xl bg-[var(--dd-accent)] text-white text-sm font-medium cursor-pointer"
                >
                  Save Changes
                </button>
                <button
                  type="button"
                  onClick={() => setEditingCustomer(false)}
                  className="min-h-[44px] px-4 rounded-xl border border-[var(--dd-border)] text-sm font-medium cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-semibold text-[var(--dd-text)]">
                    {activeCustomer.name}
                  </h1>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-sm text-[var(--dd-text-muted)]">
                    <span className="inline-flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5" />
                      {activeCustomer.phone || 'No phone recorded'}
                    </span>
                    {activeCustomer.is_demo && (
                      <span>· Demonstration account</span>
                    )}
                  </div>
                  {activeCustomer.notes && (
                    <p className="mt-2 text-sm text-[var(--dd-text-muted)]">
                      {activeCustomer.notes}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setQuickTxType('CREDIT');
                      setQuickTxAmount('');
                      setQuickTxNotes('');
                      setQuickTxError('');
                      setAllowOverpayment(false);
                    }}
                    className="min-h-[44px] px-4 rounded-xl bg-[var(--dd-accent)] text-white text-sm font-medium inline-flex items-center gap-1.5 hover:bg-[var(--dd-accent-hover)] cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Credit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickTxType('PAYMENT');
                      setQuickTxAmount('');
                      setQuickTxNotes('');
                      setQuickTxError('');
                      setAllowOverpayment(false);
                    }}
                    className="min-h-[44px] px-4 rounded-xl border border-[var(--dd-border)] bg-[var(--dd-bg)] text-sm font-medium inline-flex items-center gap-1.5 hover:bg-[var(--dd-surface-subtle)] cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Record Payment</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[var(--dd-border)]">
                <div className="rounded-2xl bg-[var(--dd-bg)] p-4">
                  <p className="text-xs text-[var(--dd-text-muted)]">Total Credit Given</p>
                  <p className="text-xl font-semibold font-mono-tabular mt-1">
                    {formatCurrency(activeCustomer.totalCredit, currency)}
                  </p>
                </div>
                <div className="rounded-2xl bg-[var(--dd-bg)] p-4">
                  <p className="text-xs text-[var(--dd-text-muted)]">Total Repayments</p>
                  <p className="text-xl font-semibold font-mono-tabular text-[var(--dd-success)] mt-1">
                    {formatCurrency(activeCustomer.totalRepayments, currency)}
                  </p>
                </div>
                <div className="rounded-2xl bg-[var(--dd-bg)] p-4">
                  <p className="text-xs text-[var(--dd-text-muted)]">Outstanding Balance</p>
                  <p
                    className={`text-xl font-semibold font-mono-tabular mt-1 ${
                      activeCustomer.outstandingBalance > 0
                        ? 'text-[var(--dd-text)]'
                        : 'text-[var(--dd-success)]'
                    }`}
                  >
                    {formatCurrency(activeCustomer.outstandingBalance, currency)}
                  </p>
                </div>
              </div>
            </>
          )}
        </section>

        {/* Quick Entry Inline Panel */}
        {quickTxType && (
          <section className="rounded-2xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-5">
            <form onSubmit={(e) => void handleQuickTxSubmit(e)} className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold">
                  {quickTxType === 'CREDIT'
                    ? `Add Credit for ${activeCustomer.name}`
                    : `Record Payment from ${activeCustomer.name}`}
                </h3>
                <button
                  type="button"
                  onClick={() => setQuickTxType(null)}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[var(--dd-text-muted)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1">
                    Amount (₹)
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    required
                    value={quickTxAmount}
                    onChange={(e) => setQuickTxAmount(e.target.value)}
                    placeholder="200"
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1">
                    Description / Items
                  </label>
                  <input
                    type="text"
                    value={quickTxNotes}
                    onChange={(e) => setQuickTxNotes(e.target.value)}
                    placeholder={quickTxType === 'CREDIT' ? 'Groceries, rice' : 'Cash / UPI'}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm"
                  />
                </div>
              </div>

              {duplicateQuick && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-[var(--dd-warning-soft)] text-[var(--dd-warning)] text-xs">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Possible duplicate: {formatCurrency(duplicateQuick.amount, currency)} was already recorded minutes ago ({duplicateQuick.id}).
                  </span>
                </div>
              )}

              {overpayQuick && (
                <div className="space-y-2 p-3 rounded-xl bg-[var(--dd-error-soft)] text-[var(--dd-error)] text-xs">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Amount exceeds current balance of{' '}
                      {formatCurrency(activeCustomer.outstandingBalance, currency)}.
                    </span>
                  </div>
                  <label className="flex items-center gap-2 font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowOverpayment}
                      onChange={(e) => setAllowOverpayment(e.target.checked)}
                    />
                    <span>Confirm advance credit / overpayment</span>
                  </label>
                </div>
              )}

              {quickTxError && <p className="text-xs text-[var(--dd-error)]">{quickTxError}</p>}

              <div className="flex gap-2.5">
                <button
                  type="submit"
                  className="min-h-[44px] px-5 rounded-xl bg-[var(--dd-accent)] text-white text-sm font-medium cursor-pointer"
                >
                  Confirm & Save
                </button>
                <button
                  type="button"
                  onClick={() => setQuickTxType(null)}
                  className="min-h-[44px] px-4 rounded-xl border border-[var(--dd-border)] text-sm font-medium cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Payment Reminders Section */}
        <section className="rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold">Payment Reminders</h2>
            <button
              type="button"
              onClick={() => setShowReminderForm((prev) => !prev)}
              className="min-h-[40px] px-3.5 rounded-xl bg-[var(--dd-surface-subtle)] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--dd-accent-soft)] hover:text-[var(--dd-accent)] cursor-pointer"
            >
              <BellPlus className="w-4 h-4" />
              <span>Set Reminder</span>
            </button>
          </div>

          {showReminderForm && (
            <form onSubmit={(e) => void handleCreateReminder(e)} className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-[var(--dd-bg)]">
              <input
                type="date"
                required
                value={reminderDate}
                onChange={(e) => setReminderDate(e.target.value)}
                className="min-h-[44px] px-3 rounded-xl bg-[var(--dd-surface)] border border-[var(--dd-border)] text-sm"
              />
              <input
                type="text"
                value={reminderNote}
                onChange={(e) => setReminderNote(e.target.value)}
                placeholder="Reminder note (e.g. Call politely on Friday)"
                className="min-h-[44px] px-3 rounded-xl bg-[var(--dd-surface)] border border-[var(--dd-border)] text-sm"
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-xl bg-[var(--dd-accent)] text-white text-sm font-medium cursor-pointer"
              >
                Save Reminder
              </button>
            </form>
          )}

          {activeCustomerReminders.length === 0 ? (
            <p className="text-sm text-[var(--dd-text-muted)]">
              No payment reminders set for {activeCustomer.name}.
            </p>
          ) : (
            <div className="divide-y divide-[var(--dd-border)]">
              {activeCustomerReminders.map((rem) => (
                <div key={rem.id} className="py-3 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => void onToggleReminder(rem.id)}
                    className="flex items-start gap-3 text-left cursor-pointer"
                  >
                    {rem.status === 'COMPLETED' ? (
                      <CheckCircle2 className="w-5 h-5 text-[var(--dd-success)] shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="w-5 h-5 text-[var(--dd-text-muted)] shrink-0 mt-0.5" />
                    )}
                    <div>
                      <p
                        className={`text-sm font-medium ${
                          rem.status === 'COMPLETED' ? 'line-through text-[var(--dd-text-muted)]' : ''
                        }`}
                      >
                        {rem.note}
                      </p>
                      <p className="text-xs text-[var(--dd-text-muted)] mt-0.5">
                        Due {formatShortDate(rem.reminder_date)} · {rem.status === 'COMPLETED' ? 'Completed' : 'Pending'}
                      </p>
                    </div>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Chronological Transaction History */}
        <section className="rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold">Transaction History</h2>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--dd-bg)] border border-[var(--dd-border)]">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'CREDIT', label: 'Credit' },
                  { id: 'PAYMENT', label: 'Repaid' },
                  { id: 'CORRECTION', label: 'Corrections' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setHistoryFilter(tab.id)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    historyFilter === tab.id
                      ? 'bg-[var(--dd-surface)] text-[var(--dd-text)] shadow-xs'
                      : 'text-[var(--dd-text-muted)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {activeCustomerTransactions.length === 0 ? (
            <p className="text-sm text-[var(--dd-text-muted)] py-4">
              No transactions recorded for this filter.
            </p>
          ) : (
            <div className="divide-y divide-[var(--dd-border)]">
              {activeCustomerTransactions.map((tx) => (
                <div key={tx.id} className="py-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[var(--dd-text)]">
                      {tx.description}
                    </div>
                    <div className="text-xs text-[var(--dd-text-muted)] mt-0.5">
                      {tx.id} · {formatDateTime(tx.timestamp)} ·{' '}
                      {tx.transaction_type === 'CREDIT'
                        ? 'Credit given'
                        : tx.transaction_type === 'PAYMENT'
                          ? 'Payment received'
                          : 'Correction'}
                      {tx.status !== 'CONFIRMED' ? ` · ${tx.status}` : ''}
                    </div>
                  </div>
                  <div
                    className={`text-sm font-semibold font-mono-tabular shrink-0 ${
                      tx.transaction_type === 'PAYMENT' ||
                      (tx.transaction_type === 'CORRECTION' &&
                        tx.correction_direction === 'REDUCE_CREDIT')
                        ? 'text-[var(--dd-success)]'
                        : 'text-[var(--dd-text)]'
                    }`}
                  >
                    {tx.transaction_type === 'PAYMENT' ? '−' : '+'}
                    {formatCurrency(tx.amount, currency)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Delete Confirmation Dialog */}
        {confirmDeleteId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs">
            <div className="w-full max-w-sm rounded-2xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-6 space-y-4 shadow-xl">
              <h3 className="text-lg font-semibold text-[var(--dd-text)]">
                Delete {activeCustomer.name}?
              </h3>
              <p className="text-sm text-[var(--dd-text-muted)]">
                This will permanently remove {activeCustomer.name}, their{' '}
                {activeCustomer.transactionCount} transactions, and associated reminders from this ledger.
              </p>
              <div className="flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(null)}
                  className="min-h-[44px] px-4 rounded-xl border border-[var(--dd-border)] text-sm font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setSubmitting(true);
                    void onDeleteCustomer(confirmDeleteId).finally(() => {
                      setSubmitting(false);
                      setConfirmDeleteId(null);
                      onSelectCustomer(null);
                    });
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-[var(--dd-error)] text-white text-sm font-medium disabled:opacity-60 cursor-pointer"
                >
                  Delete Customer
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // CUSTOMER LIST VIEW
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--dd-text)]">
            Customers
          </h1>
          <p className="text-sm text-[var(--dd-text-muted)] mt-0.5">
            {customers.length} {customers.length === 1 ? 'account' : 'accounts'} · Tap any customer to inspect credit and repayments
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="min-h-[44px] px-5 rounded-xl bg-[var(--dd-accent)] text-white text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-[var(--dd-accent-hover)] transition-colors self-start sm:self-auto cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          <span>Add Customer</span>
        </button>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--dd-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by customer name or phone..."
            className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[var(--dd-surface)] border border-[var(--dd-border)] text-sm text-[var(--dd-text)] placeholder:text-[var(--dd-text-muted)] focus:outline-none focus:border-[var(--dd-accent)]"
          />
        </div>

        <div className="inline-flex items-center p-1 rounded-xl bg-[var(--dd-surface)] border border-[var(--dd-border)] self-start">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'pending', label: 'Pending Due' },
              { id: 'settled', label: 'Settled' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setBalanceFilter(tab.id)}
              className={`min-h-[36px] px-3.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                balanceFilter === tab.id
                  ? 'bg-[var(--dd-accent)] text-white'
                  : 'text-[var(--dd-text-muted)] hover:text-[var(--dd-text)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Customer List */}
      <section className="rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] divide-y divide-[var(--dd-border)] overflow-hidden">
        {filteredCustomers.length === 0 ? (
          <div className="p-10 text-center flex flex-col items-center space-y-2.5">
            {customers.length === 0 && (
              <img
                src="/src/assets/images/empty_business_1795786707558.jpg"
                alt="Shop customer ledger illustration"
                className="w-44 h-32 object-cover rounded-2xl mb-2"
              />
            )}
            <p className="text-sm font-semibold text-[var(--dd-text)]">
              {customers.length === 0 ? 'No customers added yet' : 'No matching customers found'}
            </p>
            <p className="text-xs text-[var(--dd-text-muted)] max-w-xs">
              {customers.length === 0
                ? 'Tap Add Customer above or speak "Add new customer Ravi" in Dictation.'
                : 'Try clearing your search or add a new customer.'}
            </p>
          </div>
        ) : (
          filteredCustomers.map((customer) => (
            <button
              key={customer.id}
              type="button"
              onClick={() => onSelectCustomer(customer.id)}
              className="w-full min-h-[72px] px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-[var(--dd-bg)] transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-base font-semibold text-[var(--dd-text)] truncate">
                    {customer.name}
                  </span>
                  {customer.is_demo && (
                    <span className="text-xs text-[var(--dd-text-muted)]">· Demo</span>
                  )}
                </div>
                <div className="text-xs text-[var(--dd-text-muted)] mt-1">
                  {customer.phone || 'No phone'} · {customer.transactionCount}{' '}
                  {customer.transactionCount === 1 ? 'transaction' : 'transactions'}
                  {customer.lastTransactionDate
                    ? ` · Last: ${formatShortDate(customer.lastTransactionDate)}`
                    : ''}
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="text-right">
                  <div
                    className={`text-base font-semibold font-mono-tabular ${
                      customer.outstandingBalance > 0
                        ? 'text-[var(--dd-text)]'
                        : 'text-[var(--dd-success)]'
                    }`}
                  >
                    {formatCurrency(customer.outstandingBalance, currency)}
                  </div>
                  <div className="text-xs text-[var(--dd-text-muted)]">
                    {customer.outstandingBalance > 0
                      ? 'Outstanding'
                      : customer.outstandingBalance < 0
                        ? 'Advance'
                        : 'Settled'}
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[var(--dd-text-muted)]" />
              </div>
            </button>
          ))
        )}
      </section>

      {/* Add Customer Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">Add New Customer</h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[var(--dd-text-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleCreateCustomer(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1">
                  Customer Name *
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Suresh"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1">
                  Notes (optional)
                </label>
                <input
                  type="text"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="e.g. Tea shop regular"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm"
                />
              </div>
              {formError && <p className="text-xs text-[var(--dd-error)]">{formError}</p>}
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="min-h-[44px] px-4 rounded-xl border border-[var(--dd-border)] text-sm font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] px-5 rounded-xl bg-[var(--dd-accent)] text-white text-sm font-medium disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Saving...' : 'Save Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
