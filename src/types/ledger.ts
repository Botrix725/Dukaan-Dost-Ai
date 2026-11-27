export type AppLanguage = 'en-IN' | 'ta-IN' | 'hi-IN';

export type ShopType = 'grocery' | 'retail' | 'vegetables' | 'other';

export type TransactionType = 'CREDIT' | 'PAYMENT' | 'CORRECTION';

export type CorrectionDirection = 'ADD_CREDIT' | 'REDUCE_CREDIT';

export type TransactionStatus = 'CONFIRMED' | 'PENDING_SYNC' | 'CORRECTED' | 'REVERSED';

export type ReminderStatus = 'PENDING' | 'COMPLETED';

export type ThemePreference = 'light' | 'dark';

export type CurrencyPreference = 'INR' | 'USD' | 'AED';

export type VoiceName = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

export type ConversationStyle = 'friendly' | 'professional' | 'casual';

export type NoteType = 'TEXT' | 'VOICE';

export interface DictionaryEntry {
  term: string;
  meaning: string;
}

export interface VoiceSnippet {
  id: string;
  title: string;
  phrase: string;
}

export interface ScratchpadNote {
  id: string;
  title: string;
  content: string;
  note_type: NoteType;
  language: AppLanguage;
  pinned: boolean;
  created_at: string;
  updated_at: string;
}

export interface UserAccount {
  uid: string;
  full_name: string;
  email: string;
  phone: string;
  onboarding_completed: boolean;
  created_at: string;
  updated_at: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  notes?: string;
  is_demo?: boolean;
  created_at: string;
  updated_at: string;
}

export interface Transaction {
  id: string;
  customer_id: string;
  amount: number;
  transaction_type: TransactionType;
  correction_direction?: CorrectionDirection;
  related_transaction_id?: string;
  description: string;
  timestamp: string;
  status: TransactionStatus;
  created_at: string;
  is_demo?: boolean;
}

export interface Reminder {
  id: string;
  customer_id: string;
  reminder_date: string;
  note: string;
  status: ReminderStatus;
  created_at: string;
  is_demo?: boolean;
}

export interface ShopProfile {
  shop_name: string;
  owner_name: string;
  phone: string;
  shop_type: ShopType;
  address: string;
  preferred_language: AppLanguage;
  voice_speed: number;
  speech_output_enabled: boolean;
  currency: CurrencyPreference;
  theme: ThemePreference;
  onboarding_completed: boolean;
  auto_detect_language: boolean;
  voice_name: VoiceName;
  conversation_style: ConversationStyle;
  local_dictionary: DictionaryEntry[];
  custom_snippets: VoiceSnippet[];
}

export interface CustomerWithSummary extends Customer {
  totalCredit: number;
  totalRepayments: number;
  outstandingBalance: number;
  transactionCount: number;
  lastTransactionDate: string | null;
}

export type VoiceIntent =
  | 'ADD_CUSTOMER'
  | 'ADD_CREDIT'
  | 'RECORD_PAYMENT'
  | 'CHECK_BALANCE'
  | 'LIST_DEBTORS'
  | 'SHOW_TRANSACTIONS'
  | 'DAILY_SUMMARY'
  | 'EDIT_CUSTOMER'
  | 'SEARCH_CUSTOMER'
  | 'EDIT_TRANSACTION'
  | 'SAVE_NOTE'
  | 'CANCEL_ACTION'
  | 'UNCLEAR';

export type VoiceWorkflowState =
  | 'IDLE'
  | 'LISTENING'
  | 'PROCESSING'
  | 'SPEAKING'
  | 'CONFIRMATION'
  | 'SAVING'
  | 'SUCCESS'
  | 'ERROR'
  | 'CANCELLED';

export interface ParsedVoiceCommand {
  intent: VoiceIntent;
  detectedLanguage: AppLanguage;
  detectionConfidence: number;
  isMixedLanguage: boolean;
  customerName: string | null;
  customerPhone: string | null;
  matchedCustomerIds: string[];
  amount: number | null;
  transactionType: TransactionType | null;
  productDescription: string | null;
  transactionDate: string | null;
  notes: string | null;
  suggestedNoteTitle: string | null;
  suggestedNoteContent: string | null;
  missingFields: string[];
  clarificationQuestion: string | null;
  confirmationPrompt: string | null;
  assistantMessage: string | null;
  confidence: number;
  rawTranscript: string;
}

export interface AiInsightsResult {
  summaryHeadline: string;
  insights: string[];
  language: AppLanguage;
}

export type NavTab = 'notetaker' | 'dictation' | 'my-voice' | 'scratchpad' | 'business';
