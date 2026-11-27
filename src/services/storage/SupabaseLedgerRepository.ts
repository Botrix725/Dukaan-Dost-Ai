import type { ILedgerRepository, LedgerStoreSnapshot } from './LedgerRepository';

/**
 * Supabase Cloud Synchronization Adapter Blueprint
 * ------------------------------------------------
 * This service isolates cloud persistence behind ILedgerRepository so Dukaan Dost AI
 * can synchronize local-first records with Supabase PostgreSQL & Auth once
 * VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are configured.
 *
 * Suggested Supabase SQL Schema:
 *   - shop_profiles (id uuid primary key references auth.users, shop_name text, owner_name text, phone text, preferred_language text, currency text)
 *   - customers (id text primary key, shop_id uuid, name text, phone text, notes text, created_at timestamptz, updated_at timestamptz)
 *   - transactions (id text primary key, shop_id uuid, customer_id text references customers(id), amount numeric, transaction_type text, correction_direction text, related_transaction_id text, description text, timestamp timestamptz, status text, created_at timestamptz)
 *   - reminders (id text primary key, shop_id uuid, customer_id text references customers(id), reminder_date date, note text, status text, created_at timestamptz)
 */

export interface SupabaseSyncStatus {
  configured: boolean;
  urlPresent: boolean;
  keyPresent: boolean;
}

export function getSupabaseSyncStatus(): SupabaseSyncStatus {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
  return {
    configured: Boolean(url && key),
    urlPresent: Boolean(url),
    keyPresent: Boolean(key),
  };
}

export function exportSnapshotToCSV(snapshot: LedgerStoreSnapshot): string {
  const customerMap = new Map(snapshot.customers.map((c) => [c.id, c.name]));
  const header = ['Transaction ID', 'Customer', 'Type', 'Amount', 'Date', 'Status', 'Notes'];
  const rows = snapshot.transactions.map((tx) => [
    tx.id,
    customerMap.get(tx.customer_id) ?? 'Unknown',
    tx.transaction_type,
    tx.amount.toString(),
    tx.timestamp,
    tx.status,
    `"${(tx.description ?? '').replace(/"/g, '""')}"`,
  ]);
  return [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export type SupabaseLedgerAdapter = Partial<ILedgerRepository>;
