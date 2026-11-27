import React, { useState } from 'react';
import { ArrowLeft, Mic, BriefcaseBusiness } from 'lucide-react';
import type {
  CurrencyPreference,
  CustomerWithSummary,
  NavTab,
  Reminder,
  Transaction,
  TransactionType,
} from '../types/ledger';
import { CustomersScreen } from './CustomersScreen';
import { TransactionsScreen } from './TransactionsScreen';
import { DashboardScreen } from './DashboardScreen';

export type BusinessSubTab = 'customers' | 'transactions' | 'summary';

interface BusinessHubScreenProps {
  customers: CustomerWithSummary[];
  transactions: Transaction[];
  reminders: Reminder[];
  currency: CurrencyPreference;
  selectedCustomerId: string | null;
  initialSubTab?: BusinessSubTab;
  onSelectCustomer: (id: string | null) => void;
  onBackToNotetaker: () => void;
  onStartDictation: () => void;
  onAddCustomer: (input: { name: string; phone?: string; notes?: string }) => Promise<CustomerWithSummary>;
  onUpdateCustomer: (id: string, patch: { name?: string; phone?: string; notes?: string }) => Promise<void>;
  onDeleteCustomer: (id: string) => Promise<void>;
  onAddTransaction: (input: {
    customer_id: string;
    amount: number;
    transaction_type: TransactionType;
    description?: string;
  }) => Promise<Transaction>;
  onReverseTransaction: (transactionId: string, reason: string) => Promise<void>;
  onAddReminder: (input: { customer_id: string; reminder_date: string; note: string }) => Promise<void>;
  onToggleReminder: (reminderId: string) => Promise<void>;
  onDeleteReminder: (reminderId: string) => void;
}

export const BusinessHubScreen: React.FC<BusinessHubScreenProps> = ({
  customers,
  transactions,
  reminders,
  currency,
  selectedCustomerId,
  initialSubTab = 'customers',
  onSelectCustomer,
  onBackToNotetaker,
  onStartDictation,
  onAddCustomer,
  onUpdateCustomer,
  onDeleteCustomer,
  onAddTransaction,
  onReverseTransaction,
  onAddReminder,
  onToggleReminder,
  onDeleteReminder,
}) => {
  const [subTab, setSubTab] = useState<BusinessSubTab>(initialSubTab);
  const [imgError, setImgError] = useState(false);

  const handleInternalNavigate = (tab: NavTab) => {
    if (tab === 'business') {
      setSubTab('transactions');
      return;
    }
    if (tab === 'dictation') {
      onStartDictation();
      return;
    }
    onBackToNotetaker();
  };

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToNotetaker}
            className="min-h-[42px] px-3 rounded-2xl bg-[var(--dd-surface)] border border-[var(--dd-border)] text-xs font-medium text-[var(--dd-text-muted)] hover:text-[var(--dd-text)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Notetaker</span>
          </button>
          <div>
            <p className="text-xs font-medium text-[var(--dd-text-muted)]">
              Customers · Credit & Debit · Summaries
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--dd-text)]">
              Business Ledger
            </h1>
          </div>
        </div>

        {/* Segmented Control */}
        <div className="inline-flex items-center p-1 rounded-2xl bg-[var(--dd-surface)] border border-[var(--dd-border)] self-start">
          {(
            [
              { id: 'customers', label: 'Customers' },
              { id: 'transactions', label: 'Credit & Debit' },
              { id: 'summary', label: 'Daily & Monthly' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSubTab(item.id);
                if (item.id !== 'customers') onSelectCustomer(null);
              }}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                subTab === item.id
                  ? 'bg-[var(--dd-accent)] text-white shadow-xs'
                  : 'text-[var(--dd-text-muted)] hover:text-[var(--dd-text)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Illustrated Banner when completely empty */}
      {customers.length === 0 && transactions.length === 0 && subTab === 'summary' && (
        <section className="rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-8 text-center flex flex-col items-center">
          {!imgError ? (
            <img
              src="/src/assets/images/empty_business_1795786707558.jpg"
              alt="Shop business ledger illustration"
              onError={() => setImgError(true)}
              className="w-52 h-40 object-cover rounded-2xl mb-5"
            />
          ) : (
            <div className="w-16 h-16 rounded-3xl bg-[var(--dd-accent-soft)] text-[var(--dd-accent-ink)] flex items-center justify-center mb-4">
              <BriefcaseBusiness className="w-8 h-8" />
            </div>
          )}
          <h2 className="font-display text-xl font-semibold">No ledger records yet</h2>
          <p className="text-sm text-[var(--dd-text-muted)] mt-1 max-w-md">
            Speak a customer name or credit entry, or add your first customer manually.
          </p>
          <button
            type="button"
            onClick={onStartDictation}
            className="mt-5 min-h-[46px] px-5 rounded-2xl bg-[var(--dd-accent)] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Mic className="w-4 h-4" />
            <span>Speak to Record</span>
          </button>
        </section>
      )}

      {subTab === 'customers' && (
        <CustomersScreen
          customers={customers}
          transactions={transactions}
          reminders={reminders}
          currency={currency}
          selectedCustomerId={selectedCustomerId}
          onSelectCustomer={onSelectCustomer}
          onAddCustomer={onAddCustomer}
          onUpdateCustomer={onUpdateCustomer}
          onDeleteCustomer={onDeleteCustomer}
          onAddTransaction={onAddTransaction}
          onAddReminder={onAddReminder}
          onToggleReminder={onToggleReminder}
        />
      )}

      {subTab === 'transactions' && (
        <TransactionsScreen
          transactions={transactions}
          customers={customers}
          currency={currency}
          onReverseTransaction={onReverseTransaction}
          onOpenCustomerProfile={(id) => {
            onSelectCustomer(id);
            setSubTab('customers');
          }}
        />
      )}

      {subTab === 'summary' && (
        <DashboardScreen
          customers={customers}
          transactions={transactions}
          reminders={reminders}
          currency={currency}
          onNavigate={handleInternalNavigate}
          onOpenCustomerProfile={(id) => {
            onSelectCustomer(id);
            setSubTab('customers');
          }}
          onAddReminder={(input) => void onAddReminder(input)}
          onToggleReminder={(id) => void onToggleReminder(id)}
          onDeleteReminder={onDeleteReminder}
        />
      )}
    </div>
  );
};
