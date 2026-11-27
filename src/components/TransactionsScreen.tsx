import React, { useMemo, useState } from 'react';
import { RotateCcw, X, ChevronRight } from 'lucide-react';
import type { CurrencyPreference, CustomerWithSummary, Transaction } from '../types/ledger';
import {
  formatCurrency,
  formatDateTime,
  isSameLocalDay,
  isSameMonth,
  isWithinLastDays,
} from '../utils/formatters';

interface TransactionsScreenProps {
  transactions: Transaction[];
  customers: CustomerWithSummary[];
  currency: CurrencyPreference;
  onReverseTransaction: (transactionId: string, reason: string) => Promise<void>;
  onOpenCustomerProfile: (customerId: string) => void;
}

type DateFilter = 'all' | 'today' | 'week' | 'month' | 'custom';
type TypeFilter = 'all' | 'CREDIT' | 'PAYMENT' | 'CORRECTION';

export const TransactionsScreen: React.FC<TransactionsScreenProps> = ({
  transactions,
  customers,
  currency,
  onReverseTransaction,
  onOpenCustomerProfile,
}) => {
  const [dateFilter, setDateFilter] = useState<DateFilter>('all');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [reversalReason, setReversalReason] = useState('');
  const [reversalError, setReversalError] = useState('');
  const [reversing, setReversing] = useState(false);

  const customerMap = useMemo(
    () => new Map(customers.map((c) => [c.id, c])),
    [customers]
  );

  const filteredTransactions = useMemo(() => {
    return transactions
      .filter((tx) => {
        if (typeFilter !== 'all' && tx.transaction_type !== typeFilter) return false;
        if (dateFilter === 'today' && !isSameLocalDay(tx.timestamp)) return false;
        if (dateFilter === 'week' && !isWithinLastDays(tx.timestamp, 7)) return false;
        if (dateFilter === 'month' && !isSameMonth(tx.timestamp)) return false;
        if (dateFilter === 'custom') {
          const txDate = tx.timestamp.slice(0, 10);
          if (customFrom && txDate < customFrom) return false;
          if (customTo && txDate > customTo) return false;
        }
        return true;
      })
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [transactions, typeFilter, dateFilter, customFrom, customTo]);

  const handleConfirmReversal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTx) return;
    if (!reversalReason.trim()) {
      setReversalError('Please enter a short reason for this audit correction.');
      return;
    }
    setReversing(true);
    try {
      await onReverseTransaction(selectedTx.id, reversalReason);
      setReversalReason('');
      setReversalError('');
      setSelectedTx(null);
    } catch (err) {
      setReversalError(err instanceof Error ? err.message : 'Failed to reverse transaction.');
    } finally {
      setReversing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--dd-text)]">
          Transactions
        </h1>
        <p className="text-sm text-[var(--dd-text-muted)] mt-0.5">
          {filteredTransactions.length} {filteredTransactions.length === 1 ? 'entry' : 'entries'} shown · Every financial change is auditable
        </p>
      </div>

      {/* Filters */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap items-center p-1 rounded-xl bg-[var(--dd-surface)] border border-[var(--dd-border)]">
            {(
              [
                { id: 'all', label: 'All Time' },
                { id: 'today', label: 'Today' },
                { id: 'week', label: 'This Week' },
                { id: 'month', label: 'This Month' },
                { id: 'custom', label: 'Custom' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setDateFilter(f.id)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  dateFilter === f.id
                    ? 'bg-[var(--dd-accent)] text-white'
                    : 'text-[var(--dd-text-muted)] hover:text-[var(--dd-text)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="inline-flex flex-wrap items-center p-1 rounded-xl bg-[var(--dd-surface)] border border-[var(--dd-border)]">
            {(
              [
                { id: 'all', label: 'All Types' },
                { id: 'CREDIT', label: 'Credit Only' },
                { id: 'PAYMENT', label: 'Repayments Only' },
                { id: 'CORRECTION', label: 'Corrections' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setTypeFilter(f.id)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  typeFilter === f.id
                    ? 'bg-[var(--dd-accent-soft)] text-[var(--dd-accent)]'
                    : 'text-[var(--dd-text-muted)] hover:text-[var(--dd-text)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {dateFilter === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 p-3.5 rounded-2xl bg-[var(--dd-surface)] border border-[var(--dd-border)]">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[var(--dd-text-muted)]">From</span>
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="min-h-[38px] px-2.5 rounded-lg bg-[var(--dd-bg)] border border-[var(--dd-border)]"
              />
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[var(--dd-text-muted)]">To</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="min-h-[38px] px-2.5 rounded-lg bg-[var(--dd-bg)] border border-[var(--dd-border)]"
              />
            </div>
          </div>
        )}
      </div>

      {/* Transactions List */}
      <section className="rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] divide-y divide-[var(--dd-border)] overflow-hidden">
        {filteredTransactions.length === 0 ? (
          <div className="p-10 text-center space-y-1.5">
            <p className="text-sm font-medium text-[var(--dd-text)]">No transactions match these filters</p>
            <p className="text-xs text-[var(--dd-text-muted)]">
              Record credit or repayments via Voice or Customers.
            </p>
          </div>
        ) : (
          filteredTransactions.map((tx) => {
            const customer = customerMap.get(tx.customer_id);
            const isCreditIncrease =
              tx.transaction_type === 'CREDIT' ||
              (tx.transaction_type === 'CORRECTION' && tx.correction_direction === 'ADD_CREDIT');
            return (
              <button
                key={tx.id}
                type="button"
                onClick={() => {
                  setSelectedTx(tx);
                  setReversalReason('');
                  setReversalError('');
                }}
                className="w-full min-h-[72px] px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-[var(--dd-bg)] transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--dd-text)]">
                      {customer?.name ?? 'Unknown Customer'}
                    </span>
                    <span className="text-xs text-[var(--dd-text-muted)]">
                      ·{' '}
                      {tx.transaction_type === 'CREDIT'
                        ? 'Credit Given'
                        : tx.transaction_type === 'PAYMENT'
                          ? 'Payment Received'
                          : 'Transaction Correction'}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--dd-text-muted)] mt-1 truncate">
                    {tx.id} · {formatDateTime(tx.timestamp)} · {tx.description} · {tx.status}
                  </p>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <span
                    className={`text-base font-semibold font-mono-tabular ${
                      isCreditIncrease ? 'text-[var(--dd-text)]' : 'text-[var(--dd-success)]'
                    }`}
                  >
                    {isCreditIncrease ? '+' : '−'}
                    {formatCurrency(tx.amount, currency)}
                  </span>
                  <ChevronRight className="w-4 h-4 text-[var(--dd-text-muted)]" />
                </div>
              </button>
            );
          })
        )}
      </section>

      {/* Transaction Detail & Auditable Correction Modal */}
      {selectedTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-6 space-y-5 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-mono-tabular text-[var(--dd-text-muted)]">
                  {selectedTx.id}
                </p>
                <h2 className="text-lg font-semibold text-[var(--dd-text)] mt-0.5">
                  Transaction Details
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[var(--dd-text-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-[var(--dd-bg)] p-4 space-y-2.5 text-sm">
              <div className="flex justify-between">
                <span className="text-[var(--dd-text-muted)]">Customer</span>
                <button
                  type="button"
                  onClick={() => {
                    const cid = selectedTx.customer_id;
                    setSelectedTx(null);
                    onOpenCustomerProfile(cid);
                  }}
                  className="font-medium text-[var(--dd-accent)] hover:underline cursor-pointer"
                >
                  {customerMap.get(selectedTx.customer_id)?.name ?? 'Unknown'}
                </button>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--dd-text-muted)]">Amount</span>
                <span className="font-semibold font-mono-tabular">
                  {formatCurrency(selectedTx.amount, currency)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--dd-text-muted)]">Type</span>
                <span>{selectedTx.transaction_type}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--dd-text-muted)]">Status</span>
                <span>{selectedTx.status}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[var(--dd-text-muted)]">Date & Time</span>
                <span className="text-right">{formatDateTime(selectedTx.timestamp)}</span>
              </div>
              <div className="pt-2 border-t border-[var(--dd-border)]">
                <span className="block text-xs text-[var(--dd-text-muted)] mb-0.5">Notes</span>
                <span>{selectedTx.description}</span>
              </div>
            </div>

            {selectedTx.status !== 'CORRECTED' &&
              selectedTx.status !== 'REVERSED' &&
              selectedTx.transaction_type !== 'CORRECTION' && (
                <form onSubmit={(e) => void handleConfirmReversal(e)} className="space-y-3 pt-2 border-t border-[var(--dd-border)]">
                  <div className="flex items-center gap-2 text-xs font-medium text-[var(--dd-text)]">
                    <RotateCcw className="w-4 h-4 text-[var(--dd-error)]" />
                    <span>Reverse / Correct this Transaction</span>
                  </div>
                  <input
                    type="text"
                    value={reversalReason}
                    onChange={(e) => setReversalReason(e.target.value)}
                    placeholder="Reason (e.g. Entered wrong amount ₹500 instead of ₹200)"
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm"
                  />
                  {reversalError && (
                    <p className="text-xs text-[var(--dd-error)]">{reversalError}</p>
                  )}
                  <button
                    type="submit"
                    disabled={reversing}
                    className="w-full min-h-[44px] rounded-xl bg-[var(--dd-error)] text-white text-sm font-medium disabled:opacity-60 cursor-pointer"
                  >
                    {reversing ? 'Reversing...' : 'Create Auditable Reversal Entry'}
                  </button>
                </form>
              )}
          </div>
        </div>
      )}
    </div>
  );
};
