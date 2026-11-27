import type { AppLanguage, CurrencyPreference, Transaction } from '../types/ledger';

export function formatCurrency(amount: number, currency: CurrencyPreference = 'INR'): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: Number.isInteger(safeAmount) ? 0 : 2,
  }).format(safeAmount);
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function isSameLocalDay(isoA: string, dateB: Date = new Date()): boolean {
  const d = new Date(isoA);
  return (
    d.getFullYear() === dateB.getFullYear() &&
    d.getMonth() === dateB.getMonth() &&
    d.getDate() === dateB.getDate()
  );
}

export function isWithinLastDays(iso: string, days: number): boolean {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  const cutoff = new Date();
  cutoff.setHours(0, 0, 0, 0);
  cutoff.setDate(cutoff.getDate() - (days - 1));
  return d >= cutoff;
}

export function isSameMonth(iso: string, ref: Date = new Date()): boolean {
  const d = new Date(iso);
  return d.getFullYear() === ref.getFullYear() && d.getMonth() === ref.getMonth();
}

export function generateTransactionId(): string {
  const now = Date.now().toString(36).toUpperCase().slice(-4);
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `TXN-${now}${rand}`;
}

export function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function getSignedTransactionDelta(tx: Transaction): number {
  if (tx.status === 'REVERSED') return 0;
  if (tx.transaction_type === 'CREDIT') return tx.amount;
  if (tx.transaction_type === 'PAYMENT') return -tx.amount;
  if (tx.transaction_type === 'CORRECTION') {
    return tx.correction_direction === 'REDUCE_CREDIT' ? -tx.amount : tx.amount;
  }
  return 0;
}

export interface LocalizedStrings {
  greeting: string;
  voiceHeadline: string;
  voiceSubhead: string;
  listening: string;
  processing: string;
  typeFallbackPlaceholder: string;
  samplePrompts: string[];
  languageLabel: string;
}

export const LOCALIZED_COPY: Record<AppLanguage, LocalizedStrings> = {
  'en-IN': {
    greeting: 'Vanakkam! Welcome back.',
    voiceHeadline: 'How can I help your business today?',
    voiceSubhead: 'Tap and speak naturally.',
    listening: 'Listening...',
    processing: 'Understanding your command...',
    typeFallbackPlaceholder: 'Or type a command, e.g. "Add 200 rupees credit for Ravi"',
    samplePrompts: [
      'Add 200 rupees credit for Ravi',
      'Ravi paid me 500 rupees',
      'Who owes me money?',
    ],
    languageLabel: 'English (India)',
  },
  'ta-IN': {
    greeting: 'வணக்கம்! நல்வரவு.',
    voiceHeadline: 'இன்று உங்கள் கடை கணக்கில் என்ன உதவ வேண்டும்?',
    voiceSubhead: 'மைக்கை அழுத்தி இயல்பாகப் பேசுங்கள்.',
    listening: 'கேட்கிறேன்...',
    processing: 'உங்கள் கட்டளையைப் புரிந்துகொள்கிறேன்...',
    typeFallbackPlaceholder: 'அல்லது தட்டச்சு செய்யவும்: "Ravi ku 200 rupees udhaar add pannu"',
    samplePrompts: [
      'Ravi ku 200 rupees udhaar add pannu',
      'Ravi 500 rooba kuduthutar',
      'Yaar yaar enakku kaasu tharanum?',
    ],
    languageLabel: 'தமிழ் (Tamil)',
  },
  'hi-IN': {
    greeting: 'नमस्ते! वापस स्वागत है।',
    voiceHeadline: 'आज मैं आपके व्यापार में क्या मदद करूँ?',
    voiceSubhead: 'माइक दबाकर आराम से बोलें।',
    listening: 'सुन रहा हूँ...',
    processing: 'आपकी बात समझ रहा हूँ...',
    typeFallbackPlaceholder: 'या यहाँ लिखें: "Ravi ke naam par 200 rupaye udhaar jodo"',
    samplePrompts: [
      'Ravi ke naam par 200 rupaye udhaar jodo',
      'Ravi ne 500 rupaye wapas diye',
      'Mujhe kis kis se paise lene hain?',
    ],
    languageLabel: 'हिन्दी (Hindi)',
  },
};

export function getSpokenResponse(
  language: AppLanguage,
  key:
    | 'creditAdded'
    | 'paymentRecorded'
    | 'customerAdded'
    | 'unclear'
    | 'missingAmountCredit'
    | 'missingAmountPayment'
    | 'cancelled'
    | 'savedOffline',
  params?: { name?: string; amount?: string; balance?: string }
): string {
  const name = params?.name ?? '';
  const amount = params?.amount ?? '';
  const balance = params?.balance ?? '';

  if (language === 'ta-IN') {
    switch (key) {
      case 'creditAdded':
        return `முடிந்தது! ${name} கணக்கில் ${amount} கடன் சேர்க்கப்பட்டது. மொத்த நிலுவை ${balance}.`;
      case 'paymentRecorded':
        return `பதிவு செய்யப்பட்டது! ${name} ${amount} செலுத்தினார். மீதி நிலுவை ${balance}.`;
      case 'customerAdded':
        return `புதிய வாடிக்கையாளர் ${name} சேர்க்கப்பட்டார்.`;
      case 'unclear':
        return 'மன்னிக்கவும், புரியவில்லை. தயவுசெய்து மீண்டும் முயற்சிக்கவும்.';
      case 'missingAmountCredit':
        return `${name ? name + 'க்கு ' : ''}எவ்வளவு ரூபாய் கடன் சேர்க்க வேண்டும்?`;
      case 'missingAmountPayment':
        return `${name ? name + ' ' : ''}எவ்வளவு ரூபாய் கொடுத்தார்?`;
      case 'cancelled':
        return 'சரி, செயல் ரத்து செய்யப்பட்டது.';
      case 'savedOffline':
        return 'இணையம் இல்லை. பதிவு உங்கள் சாதனத்தில் பாதுகாப்பாக சேமிக்கப்பட்டது.';
    }
  }

  if (language === 'hi-IN') {
    switch (key) {
      case 'creditAdded':
        return `हो गया! ${name} के खाते में ${amount} उधार जोड़ दिया गया है। कुल बाकी ${balance} है।`;
      case 'paymentRecorded':
        return `दर्ज हो गया! ${name} ने ${amount} जमा किए। अब बाकी राशि ${balance} है।`;
      case 'customerAdded':
        return `नया ग्राहक ${name} जोड़ दिया गया है।`;
      case 'unclear':
        return 'माफ़ कीजिए, मैं समझ नहीं पाया। कृपया फिर से बोलें।';
      case 'missingAmountCredit':
        return `${name ? name + ' के लिए ' : ''}कितने रुपये उधार जोड़ने हैं?`;
      case 'missingAmountPayment':
        return `${name ? name + ' ने ' : ''}कितने रुपये वापस दिए?`;
      case 'cancelled':
        return 'ठीक है, यह कार्रवाई रद्द कर दी गई है।';
      case 'savedOffline':
        return 'इंटरनेट उपलब्ध नहीं है। यह एंट्री डिवाइस में सुरक्षित सहेजी गई है।';
    }
  }

  switch (key) {
    case 'creditAdded':
      return `Done! ${amount} has been added to ${name}'s outstanding balance. Total due is ${balance}.`;
    case 'paymentRecorded':
      return `Recorded! ${amount} payment from ${name} saved. Remaining balance is ${balance}.`;
    case 'customerAdded':
      return `Added ${name} as a new customer.`;
    case 'unclear':
      return "Sorry, I couldn't understand. Please try again.";
    case 'missingAmountCredit':
      return `How much credit should I add${name ? ` for ${name}` : ''}?`;
    case 'missingAmountPayment':
      return `How much payment did ${name || 'the customer'} make?`;
    case 'cancelled':
      return 'Action cancelled. No changes were saved.';
    case 'savedOffline':
      return 'You are offline. Saved locally on this device and queued for sync.';
  }
}
