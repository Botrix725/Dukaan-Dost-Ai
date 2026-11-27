import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  Square,
  Send,
  Check,
  X,
  Pencil,
  RotateCcw,
  AlertTriangle,
  UserPlus,
  Volume2,
  VolumeX,
  ChevronRight,
  Loader2,
  BookOpen,
  Sparkles,
} from 'lucide-react';
import type {
  AppLanguage,
  CustomerWithSummary,
  NavTab,
  NoteType,
  ParsedVoiceCommand,
  ScratchpadNote,
  ShopProfile,
  Transaction,
  TransactionType,
  VoiceWorkflowState,
} from '../types/ledger';
import { formatCurrency, isSameLocalDay } from '../utils/formatters';
import { getLocalizedTemplate, LANGUAGE_CONFIGS } from '../config/languages';
import {
  speakText,
  stopSpeaking,
  VoiceCaptureSession,
  type SpeechCaptureMode,
} from '../services/voice/speechService';
import { parseShopkeeperCommand } from '../services/ai/commandParser';
import { detectDuplicateTransaction } from '../services/storage/LedgerRepository';

interface DictationScreenProps {
  profile: ShopProfile;
  customers: CustomerWithSummary[];
  transactions: Transaction[];
  autoStartSignal?: number;
  initialPhrase?: string | null;
  onConsumeInitialPhrase?: () => void;
  onLanguageChange: (lang: AppLanguage) => void;
  onToggleAutoDetect: (enabled: boolean) => void;
  onNavigate: (tab: NavTab) => void;
  onOpenCustomerProfile: (customerId: string) => void;
  onAddCustomer: (input: { name: string; phone?: string }) => Promise<CustomerWithSummary>;
  onUpdateCustomer: (id: string, patch: { name?: string; phone?: string; notes?: string }) => Promise<void>;
  onSaveTransaction: (input: {
    customer_id: string;
    amount: number;
    transaction_type: TransactionType;
    description?: string;
  }) => Promise<Transaction>;
  onSaveNote: (input: {
    title?: string;
    content: string;
    note_type: NoteType;
    language: AppLanguage;
  }) => Promise<ScratchpadNote>;
}

function normalizePhoneDigits(phone: string): string {
  return phone.replace(/[^0-9]/g, '').slice(-10);
}

export const DictationScreen: React.FC<DictationScreenProps> = ({
  profile,
  customers,
  transactions,
  autoStartSignal = 0,
  initialPhrase,
  onConsumeInitialPhrase,
  onLanguageChange,
  onToggleAutoDetect,
  onNavigate,
  onOpenCustomerProfile,
  onAddCustomer,
  onUpdateCustomer,
  onSaveTransaction,
  onSaveNote,
}) => {
  const [workflowState, setWorkflowState] = useState<VoiceWorkflowState>('IDLE');
  const [captureMode, setCaptureMode] = useState<SpeechCaptureMode | null>(null);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [manualInput, setManualInput] = useState('');
  const [audioLevels, setAudioLevels] = useState<number[]>(Array(14).fill(0.24));
  const [parsedCommand, setParsedCommand] = useState<ParsedVoiceCommand | null>(null);
  const [activeReplyLang, setActiveReplyLang] = useState<AppLanguage>(profile.preferred_language);
  const [recentTurns, setRecentTurns] = useState<string[]>([]);

  // Editable structured record state before saving
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [editableAmount, setEditableAmount] = useState('');
  const [editableType, setEditableType] = useState<TransactionType>('CREDIT');
  const [editableNotes, setEditableNotes] = useState('');
  const [isEditingConfirm, setIsEditingConfirm] = useState(false);

  // Editable Note fields (when SAVE_NOTE intent is detected)
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');

  // Customer add/edit inline state
  const [missingCustomerName, setMissingCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [editCustName, setEditCustName] = useState('');
  const [editCustPhone, setEditCustPhone] = useState('');

  const [allowOverpayment, setAllowOverpayment] = useState(false);
  const [errorDetail, setErrorDetail] = useState<{ code: string; message: string } | null>(null);
  const [successInfo, setSuccessInfo] = useState<{
    headline: string;
    detail: string;
    customerId?: string;
    isNote?: boolean;
    isDuplicateNotice?: boolean;
  } | null>(null);
  const [isSpeakingMuted, setIsSpeakingMuted] = useState(false);
  const [isCurrentlySpeaking, setIsCurrentlySpeaking] = useState(false);
  const [ttsWarning, setTtsWarning] = useState<string | null>(null);

  const sessionRef = useRef<VoiceCaptureSession | null>(null);
  const manualInputRef = useRef<HTMLInputElement | null>(null);
  const lastAutoStartRef = useRef<number>(0);

  const uiLang = profile.auto_detect_language ? activeReplyLang : profile.preferred_language;
  const langConfig = LANGUAGE_CONFIGS[uiLang];

  const totalOutstanding = customers.reduce((sum, c) => sum + c.outstandingBalance, 0);
  const todaysCredit = transactions
    .filter(
      (t) =>
        t.status !== 'REVERSED' &&
        t.transaction_type === 'CREDIT' &&
        isSameLocalDay(t.timestamp)
    )
    .reduce((sum, t) => sum + t.amount, 0);
  const todaysPayments = transactions
    .filter(
      (t) =>
        t.status !== 'REVERSED' &&
        t.transaction_type === 'PAYMENT' &&
        isSameLocalDay(t.timestamp)
    )
    .reduce((sum, t) => sum + t.amount, 0);

  useEffect(() => {
    return () => {
      sessionRef.current?.abort();
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    if (autoStartSignal > 0 && autoStartSignal !== lastAutoStartRef.current) {
      lastAutoStartRef.current = autoStartSignal;
      void handleStartListening();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStartSignal]);

  useEffect(() => {
    if (initialPhrase && initialPhrase.trim()) {
      const phrase = initialPhrase.trim();
      onConsumeInitialPhrase?.();
      void processTranscript(phrase);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPhrase]);

  const speak = async (text: string, langToSpeak: AppLanguage = uiLang) => {
    if (isSpeakingMuted || !profile.speech_output_enabled || !text.trim()) return;
    const result = await speakText(text, langToSpeak, profile.voice_speed, true, {
      voiceName: profile.voice_name,
      conversationStyle: profile.conversation_style,
      onStart: () => setIsCurrentlySpeaking(true),
      onEnd: () => setIsCurrentlySpeaking(false),
    });
    if (result.warning) {
      setTtsWarning(LANGUAGE_CONFIGS[langToSpeak].messages.ttsUnavailableWarning);
    } else {
      setTtsWarning(null);
    }
  };

  const resetToIdle = () => {
    stopSpeaking();
    setIsCurrentlySpeaking(false);
    setWorkflowState('IDLE');
    setInterimTranscript('');
    setParsedCommand(null);
    setSelectedCustomerId(null);
    setEditableAmount('');
    setEditableNotes('');
    setNoteTitle('');
    setNoteContent('');
    setIsEditingConfirm(false);
    setMissingCustomerName('');
    setNewCustomerPhone('');
    setAllowOverpayment(false);
    setErrorDetail(null);
    setSuccessInfo(null);
  };

  const handleStartListening = async () => {
    stopSpeaking();
    setIsCurrentlySpeaking(false);
    setTtsWarning(null);
    setErrorDetail(null);
    setSuccessInfo(null);
    setParsedCommand(null);
    setInterimTranscript('');
    setWorkflowState('LISTENING');

    const session = new VoiceCaptureSession(
      {
        language: profile.preferred_language,
        autoDetectLanguage: profile.auto_detect_language,
        localDictionary: profile.local_dictionary,
      },
      {
        onModeSelected: (mode) => setCaptureMode(mode),
        onInterimResult: (text) => setInterimTranscript(text),
        onAudioLevel: (levels) => setAudioLevels(levels),
        onFinalTranscript: (transcript) => {
          setInterimTranscript(transcript);
          void processTranscript(transcript);
        },
        onError: (err) => {
          setErrorDetail({
            code: err.code,
            message:
              err.code === 'MIC_PERMISSION_DENIED'
                ? langConfig.messages.micPermissionBody
                : err.message,
          });
          setWorkflowState('ERROR');
          if (err.code === 'MIC_PERMISSION_DENIED') {
            setTimeout(() => manualInputRef.current?.focus(), 120);
          }
        },
      }
    );

    sessionRef.current = session;
    await session.start();
  };

  const handleStopListening = async () => {
    await sessionRef.current?.stop();
  };

  const handleCancelListening = () => {
    sessionRef.current?.abort();
    setWorkflowState('CANCELLED');
    void speak(langConfig.messages.cancelled, uiLang);
  };

  const findExistingCustomerMatch = (name: string, phone?: string | null) => {
    const cleanName = name.trim().toLowerCase();
    const cleanPhone = phone ? normalizePhoneDigits(phone) : '';
    return customers.find((c) => {
      if (c.name.trim().toLowerCase() === cleanName) return true;
      if (cleanPhone.length >= 7 && normalizePhoneDigits(c.phone) === cleanPhone) return true;
      return false;
    });
  };

  const handleAutomaticCustomerRegistration = async (
    name: string,
    phone: string | null,
    replyLang: AppLanguage
  ) => {
    const existing = findExistingCustomerMatch(name, phone);
    if (existing) {
      const msg = getLocalizedTemplate(replyLang, 'customerAlreadyExists', {
        name: existing.name,
      });
      setSuccessInfo({
        headline: msg,
        detail: existing.phone ? `${existing.name} · ${existing.phone}` : existing.name,
        customerId: existing.id,
        isDuplicateNotice: true,
      });
      setWorkflowState('SUCCESS');
      void speak(msg, replyLang);
      return;
    }

    setWorkflowState('SAVING');
    try {
      const created = await onAddCustomer({
        name: name.trim(),
        phone: (phone ?? '').trim(),
      });
      const successMsg = getLocalizedTemplate(replyLang, 'customerAdded', {
        name: created.name,
      });
      setSuccessInfo({
        headline: successMsg,
        detail: created.phone ? `${created.name} · ${created.phone}` : created.name,
        customerId: created.id,
      });
      setWorkflowState('SUCCESS');
      void speak(successMsg, replyLang);
    } catch (err) {
      setErrorDetail({
        code: 'CUSTOMER_CREATE_FAILED',
        message: err instanceof Error ? err.message : 'Failed to register customer.',
      });
      setWorkflowState('ERROR');
    }
  };

  const processTranscript = async (transcript: string) => {
    const clean = transcript.trim();
    if (!clean) {
      setErrorDetail({
        code: 'EMPTY',
        message: langConfig.messages.unclear,
      });
      setWorkflowState('ERROR');
      void speak(langConfig.messages.unclear, uiLang);
      return;
    }

    setWorkflowState('PROCESSING');
    setInterimTranscript(clean);

    try {
      const result = await parseShopkeeperCommand({
        transcript: clean,
        language: profile.preferred_language,
        autoDetectLanguage: profile.auto_detect_language,
        conversationStyle: profile.conversation_style,
        localDictionary: profile.local_dictionary,
        recentTurns,
        customers,
        shopName: profile.shop_name,
      });

      const replyLang: AppLanguage = profile.auto_detect_language
        ? result.detectedLanguage
        : profile.preferred_language;
      const replyLangCfg = LANGUAGE_CONFIGS[replyLang];
      setActiveReplyLang(replyLang);
      setRecentTurns((prev) => [...prev.slice(-3), `User: ${clean}`]);

      if (profile.auto_detect_language && result.detectionConfidence < 0.55) {
        const askRepeat = replyLangCfg.messages.lowConfidenceLanguage;
        setErrorDetail({
          code: 'LOW_LANGUAGE_CONFIDENCE',
          message: askRepeat,
        });
        setWorkflowState('ERROR');
        void speak(askRepeat, profile.preferred_language);
        return;
      }

      if (result.intent === 'CANCEL_ACTION') {
        setWorkflowState('CANCELLED');
        void speak(replyLangCfg.messages.cancelled, replyLang);
        return;
      }

      if (result.intent === 'UNCLEAR') {
        const unclearMsg = result.clarificationQuestion || replyLangCfg.messages.unclear;
        setErrorDetail({
          code: 'UNCLEAR',
          message: unclearMsg,
        });
        setWorkflowState('ERROR');
        void speak(unclearMsg, replyLang);
        return;
      }

      // AUTOMATIC CUSTOMER REGISTRATION (No confirmation needed when name is provided)
      if (result.intent === 'ADD_CUSTOMER') {
        if (result.customerName && result.customerName.trim()) {
          await handleAutomaticCustomerRegistration(
            result.customerName.trim(),
            result.customerPhone,
            replyLang
          );
          return;
        }
        setParsedCommand(result);
        setMissingCustomerName('');
        setNewCustomerPhone(result.customerPhone ?? '');
        setWorkflowState('CONFIRMATION');
        void speak(
          result.clarificationQuestion || replyLangCfg.messages.missingCustomerName,
          replyLang
        );
        return;
      }

      setParsedCommand(result);
      setAllowOverpayment(false);
      setIsEditingConfirm(false);
      setNewCustomerPhone(result.customerPhone ?? '');

      if (result.intent === 'SAVE_NOTE') {
        setNoteTitle(result.suggestedNoteTitle || '');
        setNoteContent(result.suggestedNoteContent || clean);
        setWorkflowState('CONFIRMATION');
        if (result.confirmationPrompt || result.assistantMessage) {
          void speak(result.confirmationPrompt || result.assistantMessage || '', replyLang);
        }
        return;
      }

      if (result.matchedCustomerIds.length === 1) {
        const matched = customers.find((c) => c.id === result.matchedCustomerIds[0]);
        setSelectedCustomerId(result.matchedCustomerIds[0]);
        if (matched) {
          setEditCustName(matched.name);
          setEditCustPhone(matched.phone);
        }
      } else {
        setSelectedCustomerId(null);
      }

      setEditableAmount(result.amount ? String(result.amount) : '');
      setEditableType(
        result.transactionType ?? (result.intent === 'RECORD_PAYMENT' ? 'PAYMENT' : 'CREDIT')
      );
      setEditableNotes([result.productDescription, result.notes].filter(Boolean).join(' · '));

      setWorkflowState('CONFIRMATION');

      // Speak reply strictly in detected/selected language
      if (result.missingFields.includes('amount') && !result.amount) {
        const key =
          result.intent === 'RECORD_PAYMENT' ? 'missingAmountPayment' : 'missingAmountCredit';
        void speak(
          result.clarificationQuestion ||
            getLocalizedTemplate(replyLang, key, { name: result.customerName ?? undefined }),
          replyLang
        );
      } else if (result.intent === 'CHECK_BALANCE' && result.matchedCustomerIds.length === 1) {
        const cust = customers.find((c) => c.id === result.matchedCustomerIds[0]);
        if (cust) {
          void speak(
            getLocalizedTemplate(replyLang, 'balanceResult', {
              name: cust.name,
              balance: formatCurrency(cust.outstandingBalance, profile.currency),
            }),
            replyLang
          );
        }
      } else if (result.intent === 'LIST_DEBTORS') {
        const debtors = customers.filter((c) => c.outstandingBalance > 0);
        if (debtors.length === 0) {
          void speak(replyLangCfg.messages.noDebtors, replyLang);
        } else {
          void speak(
            getLocalizedTemplate(replyLang, 'debtorsSummary', {
              count: debtors.length,
              balance: formatCurrency(totalOutstanding, profile.currency),
            }),
            replyLang
          );
        }
      } else if (result.intent === 'DAILY_SUMMARY') {
        void speak(
          getLocalizedTemplate(replyLang, 'dailySummary', {
            todayCredit: formatCurrency(todaysCredit, profile.currency),
            todayPayments: formatCurrency(todaysPayments, profile.currency),
          }),
          replyLang
        );
      } else if (result.intent === 'SEARCH_CUSTOMER') {
        const cust = customers.find((c) => c.id === result.matchedCustomerIds[0]);
        const msg =
          result.assistantMessage ||
          (cust
            ? getLocalizedTemplate(replyLang, 'balanceResult', {
                name: cust.name,
                balance: formatCurrency(cust.outstandingBalance, profile.currency),
              })
            : replyLangCfg.messages.unclear);
        void speak(msg, replyLang);
      } else if (
        (result.intent === 'ADD_CREDIT' || result.intent === 'RECORD_PAYMENT') &&
        result.matchedCustomerIds.length === 1 &&
        result.amount
      ) {
        const cust = customers.find((c) => c.id === result.matchedCustomerIds[0]);
        const localizedConfirm =
          result.confirmationPrompt ||
          getLocalizedTemplate(
            replyLang,
            result.intent === 'RECORD_PAYMENT' ? 'paymentConfirm' : 'creditConfirm',
            {
              name: cust?.name ?? result.customerName ?? '',
              amount: formatCurrency(result.amount, profile.currency),
            }
          );
        void speak(localizedConfirm, replyLang);
      } else if (result.clarificationQuestion) {
        void speak(result.clarificationQuestion, replyLang);
      }
    } catch (err) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : langConfig.messages.unclear;
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code: unknown }).code)
          : 'AI_ERROR';
      setErrorDetail({ code, message: msg });
      setWorkflowState('ERROR');
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    const text = manualInput.trim();
    setManualInput('');
    void processTranscript(text);
  };

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId) ?? null;
  const ambiguousMatches =
    parsedCommand && parsedCommand.matchedCustomerIds.length > 1
      ? customers.filter((c) => parsedCommand.matchedCustomerIds.includes(c.id))
      : [];

  const parsedNumericAmount = Number(editableAmount);
  const hasValidAmount = Number.isFinite(parsedNumericAmount) && parsedNumericAmount > 0;

  const duplicateMatch =
    selectedCustomer && hasValidAmount
      ? detectDuplicateTransaction(
          transactions,
          selectedCustomer.id,
          parsedNumericAmount,
          editableType
        )
      : null;

  const causesNegativeBalance = Boolean(
    selectedCustomer &&
      editableType === 'PAYMENT' &&
      hasValidAmount &&
      parsedNumericAmount > selectedCustomer.outstandingBalance
  );

  const handleConfirmWrite = async () => {
    if (!parsedCommand || !selectedCustomer || !hasValidAmount) return;
    if (causesNegativeBalance && !allowOverpayment) return;

    setWorkflowState('SAVING');
    try {
      const saved = await onSaveTransaction({
        customer_id: selectedCustomer.id,
        amount: parsedNumericAmount,
        transaction_type: editableType,
        description: editableNotes || undefined,
      });

      const newBalance =
        editableType === 'CREDIT'
          ? selectedCustomer.outstandingBalance + saved.amount
          : selectedCustomer.outstandingBalance - saved.amount;

      const formattedAmount = formatCurrency(saved.amount, profile.currency);
      const formattedBalance = formatCurrency(newBalance, profile.currency);

      const localizedSuccess = getLocalizedTemplate(
        uiLang,
        editableType === 'CREDIT' ? 'creditSaved' : 'paymentSaved',
        {
          name: selectedCustomer.name,
          amount: formattedAmount,
          balance: formattedBalance,
        }
      );

      setSuccessInfo({
        headline: localizedSuccess,
        detail: `${selectedCustomer.name} · ${formattedBalance}`,
        customerId: selectedCustomer.id,
      });
      setWorkflowState('SUCCESS');
      void speak(
        saved.status === 'PENDING_SYNC' ? langConfig.messages.savedOffline : localizedSuccess,
        uiLang
      );
    } catch (err) {
      setErrorDetail({
        code: 'SAVE_FAILED',
        message: err instanceof Error ? err.message : 'Failed to save transaction.',
      });
      setWorkflowState('ERROR');
    }
  };

  const handleSaveParsedNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim()) return;
    setWorkflowState('SAVING');
    try {
      await onSaveNote({
        title: noteTitle.trim(),
        content: noteContent.trim(),
        note_type: 'VOICE',
        language: uiLang,
      });
      setSuccessInfo({
        headline: langConfig.messages.noteSaved,
        detail: noteTitle.trim() || noteContent.trim(),
        isNote: true,
      });
      setWorkflowState('SUCCESS');
      void speak(langConfig.messages.noteSaved, uiLang);
    } catch (err) {
      setErrorDetail({
        code: 'NOTE_SAVE_FAILED',
        message: err instanceof Error ? err.message : 'Could not save note.',
      });
      setWorkflowState('ERROR');
    }
  };

  const handleCreateCustomerForTransaction = async () => {
    const name = parsedCommand?.customerName?.trim();
    if (!name) return;
    setWorkflowState('SAVING');
    try {
      const created = await onAddCustomer({
        name,
        phone: newCustomerPhone.trim(),
      });
      setSelectedCustomerId(created.id);
      setWorkflowState('CONFIRMATION');
    } catch (err) {
      setErrorDetail({
        code: 'CUSTOMER_CREATE_FAILED',
        message: err instanceof Error ? err.message : 'Could not add customer.',
      });
      setWorkflowState('ERROR');
    }
  };

  const handleSaveCustomerEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer || !editCustName.trim()) return;
    setWorkflowState('SAVING');
    try {
      await onUpdateCustomer(selectedCustomer.id, {
        name: editCustName.trim(),
        phone: editCustPhone.trim(),
      });
      const msg = `${editCustName.trim()} updated`;
      setSuccessInfo({
        headline: msg,
        detail: editCustPhone.trim() || selectedCustomer.phone,
        customerId: selectedCustomer.id,
      });
      setWorkflowState('SUCCESS');
      void speak(msg, uiLang);
    } catch (err) {
      setErrorDetail({
        code: 'CUSTOMER_EDIT_FAILED',
        message: err instanceof Error ? err.message : 'Failed to update customer.',
      });
      setWorkflowState('ERROR');
    }
  };

  const debtors = customers
    .filter((c) => c.outstandingBalance > 0)
    .sort((a, b) => b.outstandingBalance - a.outstandingBalance);

  const statusLabel =
    workflowState === 'LISTENING'
      ? langConfig.listening
      : workflowState === 'PROCESSING'
        ? langConfig.processing
        : isCurrentlySpeaking
          ? langConfig.speaking
          : null;

  return (
    <div className="space-y-6">
      {/* Header & Language Controls */}
      <section className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[var(--dd-text-muted)]">
            {profile.auto_detect_language
              ? 'Auto Language Detection · Tamil · Hindi · English'
              : `Language Locked · ${LANGUAGE_CONFIGS[profile.preferred_language].nativeName}`}
          </p>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--dd-text)] mt-0.5">
            Voice Dictation
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleAutoDetect(!profile.auto_detect_language)}
            className={`min-h-[42px] px-3.5 rounded-2xl text-xs font-semibold transition-all inline-flex items-center gap-1.5 cursor-pointer ${
              profile.auto_detect_language
                ? 'bg-[var(--dd-accent-soft)] text-[var(--dd-accent-ink)]'
                : 'bg-[var(--dd-surface)] border border-[var(--dd-border)] text-[var(--dd-text-muted)]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{profile.auto_detect_language ? 'Auto-Detect ON' : 'Auto-Detect OFF'}</span>
          </button>

          {!profile.auto_detect_language && (
            <div className="inline-flex items-center p-1 rounded-2xl bg-[var(--dd-surface)] border border-[var(--dd-border)]">
              {(
                [
                  { code: 'en-IN', label: 'EN' },
                  { code: 'ta-IN', label: 'தமிழ்' },
                  { code: 'hi-IN', label: 'हिन्दी' },
                ] as const
              ).map((item) => (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => onLanguageChange(item.code)}
                  className={`min-h-[34px] px-3 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                    profile.preferred_language === item.code
                      ? 'bg-[var(--dd-accent)] text-white'
                      : 'text-[var(--dd-text-muted)] hover:text-[var(--dd-text)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              const nextMuted = !isSpeakingMuted;
              setIsSpeakingMuted(nextMuted);
              if (nextMuted) {
                stopSpeaking();
                setIsCurrentlySpeaking(false);
              }
            }}
            aria-label={isSpeakingMuted ? 'Unmute voice replies' : 'Mute voice replies'}
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-2xl bg-[var(--dd-surface)] border border-[var(--dd-border)] text-[var(--dd-text-muted)] hover:text-[var(--dd-text)] cursor-pointer"
          >
            {isSpeakingMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </section>

      {ttsWarning && (
        <div className="p-3.5 rounded-2xl bg-[var(--dd-yellow-soft)] text-[var(--dd-yellow-ink)] text-xs font-medium">
          {ttsWarning}
        </div>
      )}

      {/* Main Dictation Surface */}
      <section className="rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-6 sm:p-9 shadow-[0_4px_24px_rgba(31,30,36,0.04)]">
        {/* Live State Strip (Listening / Processing / Speaking) */}
        {statusLabel && (
          <div className="mb-5 flex items-center justify-center gap-2 text-xs font-semibold text-[var(--dd-accent-ink)]">
            {workflowState === 'PROCESSING' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : isCurrentlySpeaking ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <Mic className="w-3.5 h-3.5" />
            )}
            <span>{statusLabel}</span>
          </div>
        )}

        {/* IDLE STATE */}
        {workflowState === 'IDLE' && (
          <div className="flex flex-col items-center text-center py-4 sm:py-6">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--dd-text)] max-w-lg text-balance">
              {langConfig.voiceHeadline}
            </h2>
            <p className="mt-2 text-sm text-[var(--dd-text-muted)] max-w-md">
              {langConfig.voiceSubhead}
            </p>

            {/* Large Animated Microphone */}
            <div className="mt-9 mb-6 relative flex items-center justify-center">
              <span
                aria-hidden="true"
                className="absolute w-28 h-28 rounded-full bg-[var(--dd-accent-soft)] animate-voice-ring"
              />
              <button
                type="button"
                onClick={() => void handleStartListening()}
                aria-label="Start voice dictation"
                className="relative z-10 w-24 h-24 rounded-full bg-[var(--dd-accent)] text-white flex items-center justify-center shadow-[0_12px_32px_rgba(124,106,230,0.38)] hover:bg-[var(--dd-accent-hover)] active:scale-95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[var(--dd-accent)]/30"
              >
                <Mic className="w-9 h-9" />
              </button>
            </div>

            {/* Manual Input Fallback */}
            <form onSubmit={handleManualSubmit} className="mt-4 w-full max-w-xl">
              <div className="flex items-center gap-2 rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] p-1.5 focus-within:border-[var(--dd-accent)] transition-colors">
                <input
                  ref={manualInputRef}
                  type="text"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  placeholder={langConfig.typeFallbackPlaceholder}
                  className="flex-1 min-w-0 bg-transparent px-3.5 py-2.5 text-sm text-[var(--dd-text)] placeholder:text-[var(--dd-text-muted)] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!manualInput.trim()}
                  aria-label="Send command"
                  className="min-h-[44px] min-w-[44px] px-4 rounded-xl bg-[var(--dd-accent)] text-white text-sm font-semibold disabled:opacity-40 hover:bg-[var(--dd-accent-hover)] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">{langConfig.buttons.send}</span>
                </button>
              </div>
            </form>

            {/* Sample Prompts + Custom Snippets */}
            <div className="mt-5 w-full max-w-2xl space-y-3">
              <div className="flex flex-wrap items-center justify-center gap-2">
                {langConfig.samplePrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void processTranscript(prompt)}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-2xl bg-[var(--dd-surface-subtle)] text-xs font-medium text-[var(--dd-text)] hover:bg-[var(--dd-accent-soft)] hover:text-[var(--dd-accent-ink)] transition-colors cursor-pointer"
                  >
                    “{prompt}”
                  </button>
                ))}
              </div>
              {profile.custom_snippets.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  {profile.custom_snippets.map((snip) => (
                    <button
                      key={snip.id}
                      type="button"
                      onClick={() => void processTranscript(snip.phrase)}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-2xl bg-[var(--dd-yellow-soft)]/70 text-xs font-medium text-[var(--dd-yellow-ink)] hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      {snip.title}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* LISTENING STATE */}
        {workflowState === 'LISTENING' && (
          <div className="flex flex-col items-center text-center py-6">
            <p className="text-xs text-[var(--dd-text-muted)]">
              {profile.auto_detect_language
                ? 'Listening for Tamil, Hindi, or English'
                : `${langConfig.nativeName} (${langConfig.speechLocale})`}
              {captureMode === 'audio-recorder' ? ' · Multilingual audio capture' : ''}
            </p>

            <div className="my-8 flex items-center justify-center gap-1.5 h-20" aria-hidden="true">
              {audioLevels.map((lvl, idx) => (
                <div
                  key={idx}
                  className="w-1.5 rounded-full bg-[var(--dd-accent)] transition-transform duration-75"
                  style={{
                    height: '56px',
                    transform: `scaleY(${Math.max(0.2, lvl)})`,
                  }}
                />
              ))}
            </div>

            {interimTranscript && (
              <div className="mb-6 max-w-lg rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] px-5 py-3.5 text-base font-medium text-[var(--dd-text)]">
                “{interimTranscript}”
              </div>
            )}

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => void handleStopListening()}
                className="min-h-[48px] px-6 rounded-2xl bg-[var(--dd-accent)] text-white text-sm font-semibold flex items-center gap-2 hover:bg-[var(--dd-accent-hover)] cursor-pointer shadow-sm"
              >
                <Square className="w-4 h-4 fill-current" />
                <span>{langConfig.buttons.stop}</span>
              </button>
              <button
                type="button"
                onClick={handleCancelListening}
                className="min-h-[48px] px-5 rounded-2xl border border-[var(--dd-border)] text-sm font-medium text-[var(--dd-text-muted)] hover:bg-[var(--dd-surface-subtle)] cursor-pointer"
              >
                {langConfig.buttons.cancel}
              </button>
            </div>
          </div>
        )}

        {/* PROCESSING STATE */}
        {workflowState === 'PROCESSING' && (
          <div className="flex flex-col items-center text-center py-12">
            <Loader2 className="w-10 h-10 text-[var(--dd-accent)] animate-spin" />
            <p className="mt-4 text-base font-semibold text-[var(--dd-text)]">
              {langConfig.processing}
            </p>
            {interimTranscript && (
              <p className="mt-2 text-sm text-[var(--dd-text-muted)] max-w-md">
                “{interimTranscript}”
              </p>
            )}
          </div>
        )}

        {/* CONFIRMATION / STRUCTURED RECORD EDITING */}
        {workflowState === 'CONFIRMATION' && parsedCommand && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--dd-border)]">
              <div className="space-y-1">
                <p className="text-xs text-[var(--dd-text-muted)]">
                  {langConfig.heardLabel} · {langConfig.detectedLabel}:{' '}
                  <strong className="text-[var(--dd-accent-ink)]">
                    {LANGUAGE_CONFIGS[parsedCommand.detectedLanguage].nativeName}
                  </strong>
                  {parsedCommand.isMixedLanguage ? ` (${langConfig.mixedSpeechHint})` : ''}
                </p>
                <p className="text-base font-medium text-[var(--dd-text)]">
                  “{parsedCommand.rawTranscript}”
                </p>
              </div>
              <button
                type="button"
                onClick={resetToIdle}
                className="min-h-[40px] px-3.5 rounded-xl text-xs font-medium text-[var(--dd-text-muted)] hover:bg-[var(--dd-surface-subtle)] cursor-pointer"
              >
                {langConfig.buttons.startOver}
              </button>
            </div>

            {/* SAVE_NOTE editable preview */}
            {parsedCommand.intent === 'SAVE_NOTE' && (
              <form onSubmit={(e) => void handleSaveParsedNote(e)} className="space-y-4">
                <div className="rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] p-5 space-y-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[var(--dd-text)]">
                    <BookOpen className="w-4 h-4 text-[var(--dd-accent-ink)]" />
                    <span>{langConfig.messages.confirmTitle}</span>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1">
                      Note Title
                    </label>
                    <input
                      type="text"
                      value={noteTitle}
                      onChange={(e) => setNoteTitle(e.target.value)}
                      placeholder="Shop reminder or memo title"
                      className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[var(--dd-surface)] border border-[var(--dd-border)] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1">
                      Note Content
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={noteContent}
                      onChange={(e) => setNoteContent(e.target.value)}
                      className="w-full p-3.5 rounded-2xl bg-[var(--dd-surface)] border border-[var(--dd-border)] text-sm"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="submit"
                    className="min-h-[48px] px-6 rounded-2xl bg-[var(--dd-accent)] text-white text-sm font-semibold inline-flex items-center gap-2 hover:bg-[var(--dd-accent-hover)] cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>{langConfig.buttons.saveNote}</span>
                  </button>
                  <button
                    type="button"
                    onClick={resetToIdle}
                    className="min-h-[48px] px-5 rounded-2xl border border-[var(--dd-border)] text-sm font-medium cursor-pointer"
                  >
                    {langConfig.buttons.cancel}
                  </button>
                </div>
              </form>
            )}

            {/* ADD_CUSTOMER missing name */}
            {parsedCommand.intent === 'ADD_CUSTOMER' && !parsedCommand.customerName && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!missingCustomerName.trim()) return;
                  void handleAutomaticCustomerRegistration(
                    missingCustomerName.trim(),
                    newCustomerPhone.trim() || null,
                    uiLang
                  );
                }}
                className="rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] p-5 space-y-4"
              >
                <h3 className="text-base font-semibold">
                  {parsedCommand.clarificationQuestion || langConfig.messages.missingCustomerName}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={missingCustomerName}
                    onChange={(e) => setMissingCustomerName(e.target.value)}
                    placeholder="Customer name"
                    className="min-h-[44px] px-3.5 rounded-2xl bg-[var(--dd-surface)] border border-[var(--dd-border)] text-sm"
                  />
                  <input
                    type="tel"
                    value={newCustomerPhone}
                    onChange={(e) => setNewCustomerPhone(e.target.value)}
                    placeholder="Phone (optional)"
                    className="min-h-[44px] px-3.5 rounded-2xl bg-[var(--dd-surface)] border border-[var(--dd-border)] text-sm"
                  />
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="submit"
                    className="min-h-[44px] px-5 rounded-2xl bg-[var(--dd-accent)] text-white text-sm font-semibold cursor-pointer"
                  >
                    {langConfig.buttons.addCustomer}
                  </button>
                  <button
                    type="button"
                    onClick={resetToIdle}
                    className="min-h-[44px] px-4 rounded-2xl border border-[var(--dd-border)] text-sm font-medium cursor-pointer"
                  >
                    {langConfig.buttons.cancel}
                  </button>
                </div>
              </form>
            )}

            {/* EDIT_CUSTOMER */}
            {parsedCommand.intent === 'EDIT_CUSTOMER' && selectedCustomer && (
              <form
                onSubmit={(e) => void handleSaveCustomerEdit(e)}
                className="rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] p-5 space-y-4"
              >
                <h3 className="text-base font-semibold">
                  {parsedCommand.assistantMessage || selectedCustomer.name}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={editCustName}
                    onChange={(e) => setEditCustName(e.target.value)}
                    className="min-h-[44px] px-3.5 rounded-2xl bg-[var(--dd-surface)] border border-[var(--dd-border)] text-sm"
                  />
                  <input
                    type="tel"
                    value={editCustPhone}
                    onChange={(e) => setEditCustPhone(e.target.value)}
                    placeholder="Phone number"
                    className="min-h-[44px] px-3.5 rounded-2xl bg-[var(--dd-surface)] border border-[var(--dd-border)] text-sm"
                  />
                </div>
                <div className="flex gap-2.5">
                  <button
                    type="submit"
                    className="min-h-[44px] px-5 rounded-2xl bg-[var(--dd-accent)] text-white text-sm font-semibold cursor-pointer"
                  >
                    {langConfig.buttons.confirm}
                  </button>
                  <button
                    type="button"
                    onClick={resetToIdle}
                    className="min-h-[44px] px-4 rounded-2xl border border-[var(--dd-border)] text-sm font-medium cursor-pointer"
                  >
                    {langConfig.buttons.cancel}
                  </button>
                </div>
              </form>
            )}

            {/* CHECK_BALANCE / SEARCH_CUSTOMER */}
            {(parsedCommand.intent === 'CHECK_BALANCE' ||
              parsedCommand.intent === 'SEARCH_CUSTOMER') &&
              selectedCustomer && (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-[var(--dd-bg)] p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                      <p className="text-xs text-[var(--dd-text-muted)]">
                        {parsedCommand.assistantMessage || selectedCustomer.phone || 'Customer'}
                      </p>
                      <h3 className="text-xl font-semibold text-[var(--dd-text)] mt-1">
                        {selectedCustomer.name}
                      </h3>
                    </div>
                    <p className="text-2xl font-semibold font-mono-tabular text-[var(--dd-text)]">
                      {formatCurrency(selectedCustomer.outstandingBalance, profile.currency)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenCustomerProfile(selectedCustomer.id)}
                      className="min-h-[44px] px-5 rounded-2xl bg-[var(--dd-accent)] text-white text-sm font-semibold cursor-pointer"
                    >
                      Open {selectedCustomer.name}
                    </button>
                    <button
                      type="button"
                      onClick={resetToIdle}
                      className="min-h-[44px] px-5 rounded-2xl border border-[var(--dd-border)] text-sm font-medium cursor-pointer"
                    >
                      {langConfig.buttons.done}
                    </button>
                  </div>
                </div>
              )}

            {/* LIST_DEBTORS */}
            {parsedCommand.intent === 'LIST_DEBTORS' && (
              <div className="space-y-4">
                <h3 className="text-lg font-semibold text-[var(--dd-text)]">
                  {parsedCommand.assistantMessage ||
                    getLocalizedTemplate(uiLang, 'debtorsSummary', {
                      count: debtors.length,
                      balance: formatCurrency(totalOutstanding, profile.currency),
                    })}
                </h3>
                {debtors.length === 0 ? (
                  <p className="text-sm text-[var(--dd-text-muted)] py-3">
                    {langConfig.messages.noDebtors}
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--dd-border)] rounded-2xl border border-[var(--dd-border)]">
                    {debtors.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onOpenCustomerProfile(c.id)}
                        className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between text-left hover:bg-[var(--dd-bg)] cursor-pointer"
                      >
                        <div>
                          <div className="text-sm font-medium text-[var(--dd-text)]">{c.name}</div>
                          <div className="text-xs text-[var(--dd-text-muted)]">
                            {c.phone || '—'} · {c.transactionCount} entries
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold font-mono-tabular">
                            {formatCurrency(c.outstandingBalance, profile.currency)}
                          </span>
                          <ChevronRight className="w-4 h-4 text-[var(--dd-text-muted)]" />
                        </div>
                      </button>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  onClick={resetToIdle}
                  className="min-h-[44px] px-5 rounded-2xl bg-[var(--dd-accent)] text-white text-sm font-semibold cursor-pointer"
                >
                  {langConfig.buttons.done}
                </button>
              </div>
            )}

            {/* DAILY_SUMMARY */}
            {parsedCommand.intent === 'DAILY_SUMMARY' && (
              <div className="space-y-4">
                <h3 className="text-lg font-semibold text-[var(--dd-text)]">
                  {parsedCommand.assistantMessage ||
                    getLocalizedTemplate(uiLang, 'dailySummary', {
                      todayCredit: formatCurrency(todaysCredit, profile.currency),
                      todayPayments: formatCurrency(todaysPayments, profile.currency),
                    })}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-2xl bg-[var(--dd-bg)] p-4">
                    <div className="text-xs text-[var(--dd-text-muted)]">
                      {langConfig.messages.creditTypeLabel}
                    </div>
                    <div className="text-lg font-semibold font-mono-tabular mt-1">
                      {formatCurrency(todaysCredit, profile.currency)}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[var(--dd-bg)] p-4">
                    <div className="text-xs text-[var(--dd-text-muted)]">
                      {langConfig.messages.paymentTypeLabel}
                    </div>
                    <div className="text-lg font-semibold font-mono-tabular text-[var(--dd-success)] mt-1">
                      {formatCurrency(todaysPayments, profile.currency)}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[var(--dd-bg)] p-4">
                    <div className="text-xs text-[var(--dd-text-muted)]">
                      {langConfig.messages.newBalanceLabel}
                    </div>
                    <div className="text-lg font-semibold font-mono-tabular mt-1">
                      {formatCurrency(totalOutstanding, profile.currency)}
                    </div>
                  </div>
                </div>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate('business')}
                    className="min-h-[44px] px-5 rounded-2xl bg-[var(--dd-accent)] text-white text-sm font-semibold cursor-pointer"
                  >
                    Open Business Ledger
                  </button>
                  <button
                    type="button"
                    onClick={resetToIdle}
                    className="min-h-[44px] px-5 rounded-2xl border border-[var(--dd-border)] text-sm font-medium cursor-pointer"
                  >
                    {langConfig.buttons.done}
                  </button>
                </div>
              </div>
            )}

            {/* SHOW_TRANSACTIONS / EDIT_TRANSACTION */}
            {(parsedCommand.intent === 'SHOW_TRANSACTIONS' ||
              parsedCommand.intent === 'EDIT_TRANSACTION') && (
              <div className="space-y-4">
                <p className="text-sm text-[var(--dd-text)]">
                  {parsedCommand.assistantMessage ||
                    'Open Business Ledger to review or reverse entries safely.'}
                </p>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate('business')}
                    className="min-h-[44px] px-5 rounded-2xl bg-[var(--dd-accent)] text-white text-sm font-semibold cursor-pointer"
                  >
                    Open Business Ledger
                  </button>
                  <button
                    type="button"
                    onClick={resetToIdle}
                    className="min-h-[44px] px-5 rounded-2xl border border-[var(--dd-border)] text-sm font-medium cursor-pointer"
                  >
                    {langConfig.buttons.done}
                  </button>
                </div>
              </div>
            )}

            {/* ADD_CREDIT / RECORD_PAYMENT STRUCTURED CONFIRMATION */}
            {(parsedCommand.intent === 'ADD_CREDIT' ||
              parsedCommand.intent === 'RECORD_PAYMENT' ||
              ((parsedCommand.intent === 'CHECK_BALANCE' ||
                parsedCommand.intent === 'SEARCH_CUSTOMER' ||
                parsedCommand.intent === 'EDIT_CUSTOMER') &&
                !selectedCustomer)) && (
              <div className="space-y-4">
                {ambiguousMatches.length > 1 && !selectedCustomer && (
                  <div className="rounded-2xl bg-[var(--dd-yellow-soft)]/70 p-4 space-y-2.5">
                    <p className="text-sm font-medium text-[var(--dd-yellow-ink)]">
                      {parsedCommand.clarificationQuestion ||
                        `Multiple customers match "${parsedCommand.customerName}". Please tap one:`}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {ambiguousMatches.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setSelectedCustomerId(c.id)}
                          className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-[var(--dd-surface)] border border-[var(--dd-border)] text-left flex items-center justify-between hover:border-[var(--dd-accent)] cursor-pointer"
                        >
                          <div>
                            <div className="text-sm font-semibold">{c.name}</div>
                            <div className="text-xs text-[var(--dd-text-muted)]">
                              {c.phone || 'No phone'}
                            </div>
                          </div>
                          <span className="text-sm font-mono-tabular font-semibold">
                            {formatCurrency(c.outstandingBalance, profile.currency)}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {!selectedCustomer && ambiguousMatches.length <= 1 && parsedCommand.customerName && (
                  <div className="rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] p-4 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <UserPlus className="w-5 h-5 text-[var(--dd-accent-ink)] shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-semibold">
                          Customer “{parsedCommand.customerName}” is not in your ledger yet
                        </p>
                        <p className="text-xs text-[var(--dd-text-muted)] mt-0.5">
                          Create this customer account first or select an existing customer below.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        type="tel"
                        value={newCustomerPhone}
                        onChange={(e) => setNewCustomerPhone(e.target.value)}
                        placeholder="Phone number (optional)"
                        className="flex-1 min-h-[44px] px-3.5 rounded-2xl bg-[var(--dd-surface)] border border-[var(--dd-border)] text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => void handleCreateCustomerForTransaction()}
                        className="min-h-[44px] px-4 rounded-2xl bg-[var(--dd-accent)] text-white text-sm font-semibold cursor-pointer"
                      >
                        Create “{parsedCommand.customerName}”
                      </button>
                    </div>
                  </div>
                )}

                {!selectedCustomer && customers.length > 0 && (
                  <div>
                    <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1.5">
                      Select Customer
                    </label>
                    <select
                      value={selectedCustomerId ?? ''}
                      onChange={(e) => setSelectedCustomerId(e.target.value || null)}
                      className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm"
                    >
                      <option value="">Choose a customer...</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({formatCurrency(c.outstandingBalance, profile.currency)})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {(parsedCommand.intent === 'ADD_CREDIT' ||
                  parsedCommand.intent === 'RECORD_PAYMENT') &&
                  selectedCustomer && (
                    <div className="rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] p-5 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold uppercase tracking-wider text-[var(--dd-accent-ink)]">
                          {langConfig.messages.confirmTitle}
                        </span>
                        <button
                          type="button"
                          onClick={() => setIsEditingConfirm((prev) => !prev)}
                          className="min-h-[34px] px-3 rounded-xl text-xs font-medium text-[var(--dd-text-muted)] hover:bg-[var(--dd-surface)] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>{langConfig.buttons.edit}</span>
                        </button>
                      </div>

                      {!isEditingConfirm && hasValidAmount ? (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <div>
                            <div className="text-xs text-[var(--dd-text-muted)]">Customer</div>
                            <div className="text-base font-semibold mt-0.5">
                              {selectedCustomer.name}
                            </div>
                          </div>
                          <div>
                            <div className="text-xs text-[var(--dd-text-muted)]">Type</div>
                            <div className="text-base font-semibold mt-0.5">
                              {editableType === 'CREDIT'
                                ? langConfig.messages.creditTypeLabel
                                : langConfig.messages.paymentTypeLabel}
                            </div>
                          </div>
                          <div>
                            <div className="text-xs text-[var(--dd-text-muted)]">Amount</div>
                            <div className="text-xl font-semibold font-mono-tabular mt-0.5">
                              {formatCurrency(parsedNumericAmount, profile.currency)}
                            </div>
                          </div>
                          <div>
                            <div className="text-xs text-[var(--dd-text-muted)]">
                              {langConfig.messages.newBalanceLabel}
                            </div>
                            <div className="text-xl font-semibold font-mono-tabular text-[var(--dd-accent-ink)] mt-0.5">
                              {formatCurrency(
                                editableType === 'CREDIT'
                                  ? selectedCustomer.outstandingBalance + parsedNumericAmount
                                  : selectedCustomer.outstandingBalance - parsedNumericAmount,
                                profile.currency
                              )}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1">
                              Amount (₹)
                            </label>
                            <input
                              type="number"
                              min="1"
                              step="any"
                              value={editableAmount}
                              onChange={(e) => setEditableAmount(e.target.value)}
                              placeholder="Enter amount"
                              className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[var(--dd-surface)] border border-[var(--dd-border)] text-base font-mono-tabular"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1">
                              Type
                            </label>
                            <select
                              value={editableType}
                              onChange={(e) => setEditableType(e.target.value as TransactionType)}
                              className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[var(--dd-surface)] border border-[var(--dd-border)] text-sm"
                            >
                              <option value="CREDIT">{langConfig.messages.creditTypeLabel}</option>
                              <option value="PAYMENT">{langConfig.messages.paymentTypeLabel}</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1">
                              Item / Notes
                            </label>
                            <input
                              type="text"
                              value={editableNotes}
                              onChange={(e) => setEditableNotes(e.target.value)}
                              placeholder="Optional note"
                              className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[var(--dd-surface)] border border-[var(--dd-border)] text-sm"
                            />
                          </div>
                        </div>
                      )}

                      {duplicateMatch && (
                        <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-[var(--dd-yellow-soft)] text-[var(--dd-yellow-ink)] text-xs">
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>
                            Duplicate check: {formatCurrency(duplicateMatch.amount, profile.currency)} was recorded recently ({duplicateMatch.id}).
                          </span>
                        </div>
                      )}

                      {causesNegativeBalance && (
                        <div className="space-y-2 p-3.5 rounded-2xl bg-[var(--dd-error-soft)] text-[var(--dd-error)] text-xs">
                          <div className="flex items-start gap-2">
                            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                            <span>
                              This payment ({formatCurrency(parsedNumericAmount, profile.currency)}) exceeds current balance of{' '}
                              {formatCurrency(selectedCustomer.outstandingBalance, profile.currency)}.
                            </span>
                          </div>
                          <label className="flex items-center gap-2 font-medium cursor-pointer">
                            <input
                              type="checkbox"
                              checked={allowOverpayment}
                              onChange={(e) => setAllowOverpayment(e.target.checked)}
                            />
                            <span>Confirm advance payment</span>
                          </label>
                        </div>
                      )}

                      <div className="flex flex-wrap gap-3 pt-1">
                        <button
                          type="button"
                          disabled={!hasValidAmount || (causesNegativeBalance && !allowOverpayment)}
                          onClick={() => void handleConfirmWrite()}
                          className="min-h-[48px] px-6 rounded-2xl bg-[var(--dd-accent)] text-white text-sm font-semibold disabled:opacity-40 hover:bg-[var(--dd-accent-hover)] inline-flex items-center gap-2 cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                          <span>{langConfig.buttons.confirm}</span>
                        </button>
                        <button
                          type="button"
                          onClick={resetToIdle}
                          className="min-h-[48px] px-5 rounded-2xl border border-[var(--dd-border)] bg-[var(--dd-surface)] text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                          <span>{langConfig.buttons.cancel}</span>
                        </button>
                      </div>
                    </div>
                  )}
              </div>
            )}
          </div>
        )}

        {/* SAVING */}
        {workflowState === 'SAVING' && (
          <div className="flex flex-col items-center text-center py-12">
            <Loader2 className="w-9 h-9 text-[var(--dd-accent)] animate-spin" />
            <p className="mt-4 text-base font-medium">{langConfig.saving}</p>
          </div>
        )}

        {/* SUCCESS */}
        {workflowState === 'SUCCESS' && successInfo && (
          <div className="flex flex-col items-center text-center py-6 space-y-4">
            <div className="w-14 h-14 rounded-full bg-[var(--dd-success-soft)] text-[var(--dd-success)] flex items-center justify-center">
              <Check className="w-7 h-7" />
            </div>
            <div>
              <h3 className="font-display text-xl font-semibold text-[var(--dd-text)]">
                {successInfo.headline}
              </h3>
              <p className="text-sm text-[var(--dd-text-muted)] mt-1">{successInfo.detail}</p>
            </div>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={resetToIdle}
                className="min-h-[48px] px-6 rounded-2xl bg-[var(--dd-accent)] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Mic className="w-4 h-4" />
                <span>{langConfig.buttons.speakAgain}</span>
              </button>
              {successInfo.isNote ? (
                <button
                  type="button"
                  onClick={() => onNavigate('scratchpad')}
                  className="min-h-[48px] px-5 rounded-2xl border border-[var(--dd-border)] text-sm font-medium cursor-pointer"
                >
                  Open Scratchpad
                </button>
              ) : (
                successInfo.customerId && (
                  <button
                    type="button"
                    onClick={() => onOpenCustomerProfile(successInfo.customerId!)}
                    className="min-h-[48px] px-5 rounded-2xl border border-[var(--dd-border)] text-sm font-medium cursor-pointer"
                  >
                    View Customer
                  </button>
                )
              )}
            </div>
          </div>
        )}

        {/* ERROR */}
        {workflowState === 'ERROR' && errorDetail && (
          <div className="space-y-5 py-4">
            <div className="flex items-start gap-3 p-4 rounded-2xl bg-[var(--dd-error-soft)] text-[var(--dd-error)]">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold">
                  {errorDetail.code === 'MIC_PERMISSION_DENIED'
                    ? langConfig.messages.micPermissionTitle
                    : 'Please try again'}
                </h3>
                <p className="text-sm leading-relaxed">{errorDetail.message}</p>
              </div>
            </div>

            <form onSubmit={handleManualSubmit} className="w-full">
              <div className="flex items-center gap-2 rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] p-1.5">
                <input
                  ref={manualInputRef}
                  type="text"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  placeholder={langConfig.typeFallbackPlaceholder}
                  className="flex-1 min-w-0 bg-transparent px-3.5 py-2.5 text-sm focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!manualInput.trim()}
                  className="min-h-[44px] px-4 rounded-xl bg-[var(--dd-accent)] text-white text-sm font-semibold disabled:opacity-40 cursor-pointer"
                >
                  {langConfig.buttons.send}
                </button>
              </div>
            </form>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void handleStartListening()}
                className="min-h-[46px] px-5 rounded-2xl bg-[var(--dd-accent)] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{langConfig.buttons.retryMic}</span>
              </button>
              <button
                type="button"
                onClick={resetToIdle}
                className="min-h-[46px] px-4 rounded-2xl border border-[var(--dd-border)] text-sm font-medium cursor-pointer"
              >
                {langConfig.buttons.back}
              </button>
            </div>
          </div>
        )}

        {/* CANCELLED */}
        {workflowState === 'CANCELLED' && (
          <div className="flex flex-col items-center text-center py-8 space-y-4">
            <p className="text-base font-medium text-[var(--dd-text)]">
              {langConfig.messages.cancelled}
            </p>
            <button
              type="button"
              onClick={resetToIdle}
              className="min-h-[46px] px-5 rounded-2xl bg-[var(--dd-accent)] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Mic className="w-4 h-4" />
              <span>{langConfig.buttons.speakAgain}</span>
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
