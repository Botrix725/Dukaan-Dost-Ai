import type {
  AiInsightsResult,
  AppLanguage,
  ConversationStyle,
  CurrencyPreference,
  CustomerWithSummary,
  DictionaryEntry,
  ParsedVoiceCommand,
} from '../../types/ledger';

export interface ParseCommandError {
  code: 'GEMINI_NOT_CONFIGURED' | 'OFFLINE' | 'AI_ERROR';
  message: string;
}

export async function parseShopkeeperCommand(params: {
  transcript: string;
  language: AppLanguage;
  autoDetectLanguage: boolean;
  conversationStyle: ConversationStyle;
  localDictionary?: DictionaryEntry[];
  recentTurns?: string[];
  customers: CustomerWithSummary[];
  shopName: string;
}): Promise<ParsedVoiceCommand> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const err: ParseCommandError = {
      code: 'OFFLINE',
      message:
        'Internet connection is unavailable for AI voice parsing. Please record this transaction manually or reconnect and retry.',
    };
    throw err;
  }

  const response = await fetch('/api/ai/parse-command', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      transcript: params.transcript,
      language: params.language,
      autoDetectLanguage: params.autoDetectLanguage,
      conversationStyle: params.conversationStyle,
      localDictionary: params.localDictionary ?? [],
      recentTurns: params.recentTurns ?? [],
      shopName: params.shopName,
      customers: params.customers.map((c) => ({
        id: c.id,
        name: c.name,
        phone: c.phone,
        outstandingBalance: c.outstandingBalance,
      })),
    }),
  });

  const payload = (await response.json()) as Partial<ParsedVoiceCommand> & {
    error?: string;
    code?: string;
  };

  if (!response.ok) {
    const err: ParseCommandError = {
      code: payload.code === 'GEMINI_NOT_CONFIGURED' ? 'GEMINI_NOT_CONFIGURED' : 'AI_ERROR',
      message:
        payload.error ||
        'Could not process the command right now. Please try again or enter the transaction manually.',
    };
    throw err;
  }

  return {
    intent: payload.intent ?? 'UNCLEAR',
    detectedLanguage: payload.detectedLanguage ?? params.language,
    detectionConfidence:
      typeof payload.detectionConfidence === 'number' ? payload.detectionConfidence : 0.85,
    isMixedLanguage: Boolean(payload.isMixedLanguage),
    customerName: payload.customerName ?? null,
    customerPhone: payload.customerPhone ?? null,
    matchedCustomerIds: Array.isArray(payload.matchedCustomerIds) ? payload.matchedCustomerIds : [],
    amount: typeof payload.amount === 'number' ? payload.amount : null,
    transactionType: payload.transactionType ?? null,
    productDescription: payload.productDescription ?? null,
    transactionDate: payload.transactionDate ?? null,
    notes: payload.notes ?? null,
    suggestedNoteTitle: payload.suggestedNoteTitle ?? null,
    suggestedNoteContent: payload.suggestedNoteContent ?? null,
    missingFields: Array.isArray(payload.missingFields) ? payload.missingFields : [],
    clarificationQuestion: payload.clarificationQuestion ?? null,
    confirmationPrompt: payload.confirmationPrompt ?? null,
    assistantMessage: payload.assistantMessage ?? null,
    confidence: typeof payload.confidence === 'number' ? payload.confidence : 0.75,
    rawTranscript: payload.rawTranscript ?? params.transcript,
  };
}

export async function fetchAiInsights(params: {
  language: AppLanguage;
  shopName: string;
  currency: CurrencyPreference;
  totalOutstanding: number;
  todayCredit: number;
  todayPayments: number;
  monthCredit: number;
  monthPayments: number;
  pendingRemindersCount: number;
  topDebtors: Array<{ name: string; outstandingBalance: number }>;
}): Promise<AiInsightsResult> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('Internet connection is required to generate AI insights.');
  }
  const response = await fetch('/api/ai/insights', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const payload = (await response.json()) as Partial<AiInsightsResult> & { error?: string };
  if (!response.ok) {
    throw new Error(payload.error || 'Could not generate business insights right now.');
  }
  return {
    summaryHeadline: payload.summaryHeadline || '',
    insights: Array.isArray(payload.insights) ? payload.insights : [],
    language: payload.language ?? params.language,
  };
}
