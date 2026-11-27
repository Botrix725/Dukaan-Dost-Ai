import type {
  CorrectionDirection,
  Customer,
  CustomerWithSummary,
  Reminder,
  ShopProfile,
  Transaction,
  TransactionStatus,
  TransactionType,
} from '../../types/ledger';
import { generateId, generateTransactionId, getSignedTransactionDelta } from '../../utils/formatters';

export interface LedgerStoreSnapshot {
  customers: Customer[];
  transactions: Transaction[];
  reminders: Reminder[];
  profile: ShopProfile;
  isDemoSeeded: boolean;
}

export interface ILedgerRepository {
  loadAll(): LedgerStoreSnapshot;
  resetDemoData(): LedgerStoreSnapshot;
  clearAllData(): LedgerStoreSnapshot;
  saveProfile(profile: ShopProfile): ShopProfile;
  addCustomer(input: { name: string; phone?: string; notes?: string }): Customer;
  updateCustomer(id: string, patch: { name?: string; phone?: string; notes?: string }): Customer;
  deleteCustomer(id: string): void;
  addTransaction(input: {
    customer_id: string;
    amount: number;
    transaction_type: TransactionType;
    description?: string;
    timestamp?: string;
    correction_direction?: CorrectionDirection;
    related_transaction_id?: string;
    status?: TransactionStatus;
  }): Transaction;
  reverseTransaction(transactionId: string, reason: string): Transaction;
  addReminder(input: { customer_id: string; reminder_date: string; note: string }): Reminder;
  toggleReminderStatus(reminderId: string): Reminder;
  deleteReminder(reminderId: string): void;
}

const STORAGE_KEY = 'dukaan_dost_ledger_v1';

export const DEFAULT_PROFILE: ShopProfile = {
  shop_name: 'Sri Murugan Kirana Store',
  owner_name: 'Karthik Rajan',
  phone: '+91 98401 23456',
  shop_type: 'grocery',
  address: '',
  preferred_language: 'en-IN',
  voice_speed: 1.0,
  speech_output_enabled: true,
  currency: 'INR',
  theme: 'light',
  onboarding_completed: true,
  auto_detect_language: true,
  voice_name: 'Kore',
  conversation_style: 'friendly',
  local_dictionary: [
    { term: 'udhaar', meaning: 'Customer credit' },
    { term: 'kadan', meaning: 'Tamil: Customer credit' },
    { term: 'baaki', meaning: 'Outstanding balance' },
  ],
  custom_snippets: [
    {
      id: 'snip_daily',
      title: "Today's business summary",
      phrase: "Show today's business summary",
    },
    {
      id: 'snip_debtors',
      title: 'Pending payments list',
      phrase: 'Who owes me money right now?',
    },
  ],
};

function createDemoSnapshot(): LedgerStoreSnapshot {
  const now = new Date();
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600 * 1000).toISOString();
  const daysAgo = (d: number) => new Date(now.getTime() - d * 86400 * 1000).toISOString();
  const daysAhead = (d: number) =>
    new Date(now.getTime() + d * 86400 * 1000).toISOString().slice(0, 10);

  const customers: Customer[] = [
    {
      id: 'cust_demo_ravi',
      name: 'Ravi',
      phone: '+91 98765 43210',
      notes: 'Sample customer · Regular grocery buyer',
      is_demo: true,
      created_at: daysAgo(12),
      updated_at: hoursAgo(4),
    },
    {
      id: 'cust_demo_kumar',
      name: 'Kumar',
      phone: '+91 98412 77889',
      notes: 'Sample customer · Tea stall supplies',
      is_demo: true,
      created_at: daysAgo(9),
      updated_at: daysAgo(1),
    },
    {
      id: 'cust_demo_priya',
      name: 'Priya',
      phone: '+91 97900 11223',
      notes: 'Sample customer · Monthly household account',
      is_demo: true,
      created_at: daysAgo(5),
      updated_at: daysAgo(5),
    },
  ];

  const transactions: Transaction[] = [
    {
      id: 'TXN-DEMO01',
      customer_id: 'cust_demo_ravi',
      amount: 1000,
      transaction_type: 'CREDIT',
      description: 'Monthly rice, oil & groceries (Demo)',
      timestamp: daysAgo(4),
      status: 'CONFIRMED',
      created_at: daysAgo(4),
      is_demo: true,
    },
    {
      id: 'TXN-DEMO02',
      customer_id: 'cust_demo_ravi',
      amount: 500,
      transaction_type: 'PAYMENT',
      description: 'Cash repayment received (Demo)',
      timestamp: hoursAgo(4),
      status: 'CONFIRMED',
      created_at: hoursAgo(4),
      is_demo: true,
    },
    {
      id: 'TXN-DEMO03',
      customer_id: 'cust_demo_kumar',
      amount: 750,
      transaction_type: 'CREDIT',
      description: 'Sugar, milk & tea powder credit (Demo)',
      timestamp: daysAgo(3),
      status: 'CONFIRMED',
      created_at: daysAgo(3),
      is_demo: true,
    },
    {
      id: 'TXN-DEMO04',
      customer_id: 'cust_demo_kumar',
      amount: 500,
      transaction_type: 'PAYMENT',
      description: 'UPI part payment (Demo)',
      timestamp: daysAgo(1),
      status: 'CONFIRMED',
      created_at: daysAgo(1),
      is_demo: true,
    },
  ];

  const reminders: Reminder[] = [
    {
      id: 'rem_demo_1',
      customer_id: 'cust_demo_ravi',
      reminder_date: daysAhead(1),
      note: 'Follow up gently on ₹500 remaining grocery balance (Demo)',
      status: 'PENDING',
      created_at: daysAgo(1),
      is_demo: true,
    },
  ];

  return {
    customers,
    transactions,
    reminders,
    profile: { ...DEFAULT_PROFILE },
    isDemoSeeded: true,
  };
}

export function computeCustomerSummaries(
  customers: Customer[],
  transactions: Transaction[]
): CustomerWithSummary[] {
  return customers.map((customer) => {
    const customerTx = transactions.filter((t) => t.customer_id === customer.id);
    let totalCredit = 0;
    let totalRepayments = 0;
    let netDelta = 0;

    for (const tx of customerTx) {
      if (tx.status === 'REVERSED') continue;
      if (tx.transaction_type === 'CREDIT') {
        totalCredit += tx.amount;
      } else if (tx.transaction_type === 'PAYMENT') {
        totalRepayments += tx.amount;
      } else if (tx.transaction_type === 'CORRECTION') {
        if (tx.correction_direction === 'REDUCE_CREDIT') {
          totalRepayments += tx.amount;
        } else {
          totalCredit += tx.amount;
        }
      }
      netDelta += getSignedTransactionDelta(tx);
    }

    const sortedTx = [...customerTx].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );

    return {
      ...customer,
      totalCredit,
      totalRepayments,
      outstandingBalance: netDelta,
      transactionCount: customerTx.length,
      lastTransactionDate: sortedTx[0]?.timestamp ?? null,
    };
  });
}

export function detectDuplicateTransaction(
  transactions: Transaction[],
  customerId: string,
  amount: number,
  type: TransactionType,
  windowMinutes = 5
): Transaction | null {
  const cutoff = Date.now() - windowMinutes * 60 * 1000;
  return (
    transactions.find(
      (t) =>
        t.customer_id === customerId &&
        t.transaction_type === type &&
        Math.abs(t.amount - amount) < 0.01 &&
        t.status !== 'REVERSED' &&
        new Date(t.created_at).getTime() >= cutoff
    ) ?? null
  );
}

class LocalStorageLedgerRepository implements ILedgerRepository {
  private readSnapshot(): LedgerStoreSnapshot {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const demo = createDemoSnapshot();
        this.writeSnapshot(demo);
        return demo;
      }
      const parsed = JSON.parse(raw) as Partial<LedgerStoreSnapshot>;
      if (
        !Array.isArray(parsed.customers) ||
        !Array.isArray(parsed.transactions) ||
        !Array.isArray(parsed.reminders) ||
        !parsed.profile
      ) {
        const demo = createDemoSnapshot();
        this.writeSnapshot(demo);
        return demo;
      }
      return {
        customers: parsed.customers,
        transactions: parsed.transactions,
        reminders: parsed.reminders,
        profile: { ...DEFAULT_PROFILE, ...parsed.profile },
        isDemoSeeded: Boolean(parsed.isDemoSeeded),
      };
    } catch (err) {
      console.error('Failed to read local storage ledger:', err);
      throw new Error('Unable to access local device storage.');
    }
  }

  private writeSnapshot(snapshot: LedgerStoreSnapshot): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch (err) {
      console.error('Failed to write local storage ledger:', err);
      throw new Error('Failed to save data to device storage. Please check available space.');
    }
  }

  loadAll(): LedgerStoreSnapshot {
    return this.readSnapshot();
  }

  resetDemoData(): LedgerStoreSnapshot {
    const current = this.readSnapshot();
    const demo = createDemoSnapshot();
    demo.profile = current.profile;
    this.writeSnapshot(demo);
    return demo;
  }

  clearAllData(): LedgerStoreSnapshot {
    const current = this.readSnapshot();
    const empty: LedgerStoreSnapshot = {
      customers: [],
      transactions: [],
      reminders: [],
      profile: current.profile,
      isDemoSeeded: false,
    };
    this.writeSnapshot(empty);
    return empty;
  }

  saveProfile(profile: ShopProfile): ShopProfile {
    const snap = this.readSnapshot();
    snap.profile = { ...profile };
    this.writeSnapshot(snap);
    return snap.profile;
  }

  addCustomer(input: { name: string; phone?: string; notes?: string }): Customer {
    const cleanName = input.name.trim();
    if (!cleanName) {
      throw new Error('Customer name cannot be empty.');
    }
    const snap = this.readSnapshot();
    const now = new Date().toISOString();
    const customer: Customer = {
      id: generateId('cust'),
      name: cleanName,
      phone: (input.phone ?? '').trim(),
      notes: (input.notes ?? '').trim() || undefined,
      is_demo: false,
      created_at: now,
      updated_at: now,
    };
    snap.customers = [customer, ...snap.customers];
    this.writeSnapshot(snap);
    return customer;
  }

  updateCustomer(id: string, patch: { name?: string; phone?: string; notes?: string }): Customer {
    const snap = this.readSnapshot();
    const idx = snap.customers.findIndex((c) => c.id === id);
    if (idx === -1) {
      throw new Error('Customer record not found.');
    }
    const existing = snap.customers[idx];
    const updated: Customer = {
      ...existing,
      name: patch.name !== undefined ? patch.name.trim() || existing.name : existing.name,
      phone: patch.phone !== undefined ? patch.phone.trim() : existing.phone,
      notes: patch.notes !== undefined ? patch.notes.trim() || undefined : existing.notes,
      updated_at: new Date().toISOString(),
    };
    snap.customers[idx] = updated;
    this.writeSnapshot(snap);
    return updated;
  }

  deleteCustomer(id: string): void {
    const snap = this.readSnapshot();
    snap.customers = snap.customers.filter((c) => c.id !== id);
    snap.transactions = snap.transactions.filter((t) => t.customer_id !== id);
    snap.reminders = snap.reminders.filter((r) => r.customer_id !== id);
    this.writeSnapshot(snap);
  }

  addTransaction(input: {
    customer_id: string;
    amount: number;
    transaction_type: TransactionType;
    description?: string;
    timestamp?: string;
    correction_direction?: CorrectionDirection;
    related_transaction_id?: string;
    status?: TransactionStatus;
  }): Transaction {
    if (!Number.isFinite(input.amount) || input.amount <= 0) {
      throw new Error('Transaction amount must be greater than zero.');
    }
    const snap = this.readSnapshot();
    const customerIdx = snap.customers.findIndex((c) => c.id === input.customer_id);
    if (customerIdx === -1) {
      throw new Error('Selected customer does not exist.');
    }

    const now = new Date().toISOString();
    let id = generateTransactionId();
    while (snap.transactions.some((t) => t.id === id)) {
      id = generateTransactionId();
    }

    const tx: Transaction = {
      id,
      customer_id: input.customer_id,
      amount: Math.round(input.amount * 100) / 100,
      transaction_type: input.transaction_type,
      correction_direction: input.correction_direction,
      related_transaction_id: input.related_transaction_id,
      description:
        (input.description ?? '').trim() ||
        (input.transaction_type === 'CREDIT'
          ? 'Credit given'
          : input.transaction_type === 'PAYMENT'
            ? 'Payment received'
            : 'Ledger correction'),
      timestamp: input.timestamp ?? now,
      status: input.status ?? (typeof navigator !== 'undefined' && !navigator.onLine ? 'PENDING_SYNC' : 'CONFIRMED'),
      created_at: now,
      is_demo: false,
    };

    snap.transactions = [tx, ...snap.transactions];
    snap.customers[customerIdx] = {
      ...snap.customers[customerIdx],
      updated_at: now,
    };
    this.writeSnapshot(snap);
    return tx;
  }

  reverseTransaction(transactionId: string, reason: string): Transaction {
    const snap = this.readSnapshot();
    const originalIdx = snap.transactions.findIndex((t) => t.id === transactionId);
    if (originalIdx === -1) {
      throw new Error('Original transaction not found.');
    }
    const original = snap.transactions[originalIdx];
    if (original.status === 'REVERSED') {
      throw new Error('This transaction has already been reversed.');
    }

    const direction: CorrectionDirection =
      original.transaction_type === 'CREDIT' ||
      (original.transaction_type === 'CORRECTION' && original.correction_direction === 'ADD_CREDIT')
        ? 'REDUCE_CREDIT'
        : 'ADD_CREDIT';

    const now = new Date().toISOString();
    snap.transactions[originalIdx] = {
      ...original,
      status: 'CORRECTED',
    };

    const reversalTx: Transaction = {
      id: generateTransactionId(),
      customer_id: original.customer_id,
      amount: original.amount,
      transaction_type: 'CORRECTION',
      correction_direction: direction,
      related_transaction_id: original.id,
      description: `Reversal of ${original.id}: ${reason.trim() || 'Manual correction'}`,
      timestamp: now,
      status: 'CONFIRMED',
      created_at: now,
      is_demo: false,
    };

    snap.transactions = [reversalTx, ...snap.transactions];
    this.writeSnapshot(snap);
    return reversalTx;
  }

  addReminder(input: { customer_id: string; reminder_date: string; note: string }): Reminder {
    const snap = this.readSnapshot();
    const reminder: Reminder = {
      id: generateId('rem'),
      customer_id: input.customer_id,
      reminder_date: input.reminder_date,
      note: input.note.trim() || 'Payment follow-up',
      status: 'PENDING',
      created_at: new Date().toISOString(),
      is_demo: false,
    };
    snap.reminders = [reminder, ...snap.reminders];
    this.writeSnapshot(snap);
    return reminder;
  }

  toggleReminderStatus(reminderId: string): Reminder {
    const snap = this.readSnapshot();
    const idx = snap.reminders.findIndex((r) => r.id === reminderId);
    if (idx === -1) throw new Error('Reminder not found.');
    const nextStatus = snap.reminders[idx].status === 'PENDING' ? 'COMPLETED' : 'PENDING';
    snap.reminders[idx] = { ...snap.reminders[idx], status: nextStatus };
    this.writeSnapshot(snap);
    return snap.reminders[idx];
  }

  deleteReminder(reminderId: string): void {
    const snap = this.readSnapshot();
    snap.reminders = snap.reminders.filter((r) => r.id !== reminderId);
    this.writeSnapshot(snap);
  }
}

export const ledgerRepository: ILedgerRepository = new LocalStorageLedgerRepository();
