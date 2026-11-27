import React, { useEffect, useState } from 'react';
import {
  Volume2,
  Plus,
  Trash2,
  Play,
  Square,
  Sparkles,
  Check,
  Loader2,
  Download,
  RotateCcw,
  LogOut,
  Smartphone,
  BookA,
  MessageSquareQuote,
  Store,
} from 'lucide-react';
import type {
  AppLanguage,
  ConversationStyle,
  CurrencyPreference,
  Customer,
  Reminder,
  ShopProfile,
  ShopType,
  ThemePreference,
  Transaction,
  VoiceName,
} from '../types/ledger';
import { LANGUAGE_CONFIGS } from '../config/languages';
import { speakText, stopSpeaking } from '../services/voice/speechService';
import { exportSnapshotToCSV } from '../services/storage/SupabaseLedgerRepository';
import { PWAInstallButton } from './PWAInstallButton';

interface MyVoiceScreenProps {
  profile: ShopProfile;
  userEmail: string;
  customers: Customer[];
  transactions: Transaction[];
  reminders: Reminder[];
  onSaveProfile: (next: ShopProfile) => Promise<void>;
  onRunSnippet: (phrase: string) => void;
  onSeedDemoData: () => Promise<void>;
  onClearAllData: () => Promise<void>;
  onLogout: () => Promise<void>;
}

const VOICE_PERSONAS: Array<{
  id: VoiceName;
  label: string;
  tone: string;
}> = [
  { id: 'Kore', label: 'Kore', tone: 'Warm & balanced' },
  { id: 'Zephyr', label: 'Zephyr', tone: 'Bright & welcoming' },
  { id: 'Puck', label: 'Puck', tone: 'Energetic & brisk' },
  { id: 'Charon', label: 'Charon', tone: 'Calm & steady' },
  { id: 'Fenrir', label: 'Fenrir', tone: 'Deep & authoritative' },
];

const STYLES: Array<{
  id: ConversationStyle;
  label: string;
  description: string;
}> = [
  { id: 'friendly', label: 'Friendly', description: 'Warm, reassuring everyday tone' },
  { id: 'professional', label: 'Professional', description: 'Crisp, polite business phrasing' },
  { id: 'casual', label: 'Casual', description: 'Short, relaxed neighborhood style' },
];

export const MyVoiceScreen: React.FC<MyVoiceScreenProps> = ({
  profile,
  userEmail,
  customers,
  transactions,
  reminders,
  onSaveProfile,
  onRunSnippet,
  onSeedDemoData,
  onClearAllData,
  onLogout,
}) => {
  const [draft, setDraft] = useState<ShopProfile>(profile);
  const [previewingVoice, setPreviewingVoice] = useState<VoiceName | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // Dictionary & Snippets forms
  const [newTerm, setNewTerm] = useState('');
  const [newMeaning, setNewMeaning] = useState('');
  const [newSnippetTitle, setNewSnippetTitle] = useState('');
  const [newSnippetPhrase, setNewSnippetPhrase] = useState('');

  // Ledger actions
  const [confirmClear, setConfirmClear] = useState(false);
  const [actionMessage, setActionMessage] = useState('');

  useEffect(() => {
    setDraft(profile);
  }, [profile]);

  useEffect(() => {
    return () => stopSpeaking();
  }, []);

  const persist = async (next: ShopProfile) => {
    setDraft(next);
    await onSaveProfile(next);
  };

  const handlePreviewVoice = async (voiceName: VoiceName) => {
    if (previewingVoice === voiceName) {
      stopSpeaking();
      setPreviewingVoice(null);
      return;
    }
    setPreviewingVoice(voiceName);
    const sample = LANGUAGE_CONFIGS[draft.preferred_language].voicePreviewSample;
    await speakText(sample, draft.preferred_language, draft.voice_speed, true, {
      voiceName,
      conversationStyle: draft.conversation_style,
      onEnd: () => setPreviewingVoice(null),
    });
    setPreviewingVoice(null);
  };

  const handleAddDictionaryTerm = async (e: React.FormEvent) => {
    e.preventDefault();
    const term = newTerm.trim();
    if (!term) return;
    const nextList = [
      ...draft.local_dictionary.filter((d) => d.term.toLowerCase() !== term.toLowerCase()),
      { term: term.slice(0, 60), meaning: newMeaning.trim().slice(0, 120) },
    ].slice(0, 40);
    setNewTerm('');
    setNewMeaning('');
    await persist({ ...draft, local_dictionary: nextList });
  };

  const handleRemoveDictionaryTerm = async (term: string) => {
    const nextList = draft.local_dictionary.filter((d) => d.term !== term);
    await persist({ ...draft, local_dictionary: nextList });
  };

  const handleAddSnippet = async (e: React.FormEvent) => {
    e.preventDefault();
    const phrase = newSnippetPhrase.trim();
    if (!phrase) return;
    const title = (newSnippetTitle.trim() || phrase).slice(0, 80);
    const nextSnippets = [
      ...draft.custom_snippets,
      {
        id: `snip_${Date.now().toString(36)}`,
        title,
        phrase: phrase.slice(0, 200),
      },
    ].slice(0, 25);
    setNewSnippetTitle('');
    setNewSnippetPhrase('');
    await persist({ ...draft, custom_snippets: nextSnippets });
  };

  const handleRemoveSnippet = async (id: string) => {
    const nextSnippets = draft.custom_snippets.filter((s) => s.id !== id);
    await persist({ ...draft, custom_snippets: nextSnippets });
  };

  const handleSaveShopDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await onSaveProfile(draft);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSavingProfile(false);
    }
  };

  const downloadFile = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-[var(--dd-text-muted)]">
          Voice Personalization & Shop Preferences
        </p>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--dd-text)] mt-0.5">
          My Voice
        </h1>
      </div>

      {/* Language & Auto-Detection */}
      <section className="rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-6 space-y-5 shadow-[0_2px_12px_rgba(31,30,36,0.03)]">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--dd-text)]">
              Automatic Language Detection
            </h2>
            <p className="text-xs text-[var(--dd-text-muted)] mt-0.5">
              Automatically recognize Tamil, Hindi, or English (including mixed speech) and reply in the same language.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={draft.auto_detect_language}
            onClick={() => void persist({ ...draft, auto_detect_language: !draft.auto_detect_language })}
            className={`min-h-[34px] w-13 rounded-full p-1 transition-colors shrink-0 cursor-pointer ${
              draft.auto_detect_language ? 'bg-[var(--dd-accent)]' : 'bg-[var(--dd-border)]'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                draft.auto_detect_language ? 'translate-x-6' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="pt-4 border-t border-[var(--dd-border)] space-y-2.5">
          <label className="block text-xs font-medium text-[var(--dd-text-muted)]">
            {draft.auto_detect_language
              ? 'Default / Greeting Language'
              : 'Locked Spoken & Reply Language'}
          </label>
          <div className="grid grid-cols-3 gap-2.5">
            {(
              [
                { code: 'ta-IN', label: 'தமிழ்', sub: 'Tamil' },
                { code: 'hi-IN', label: 'हिन्दी', sub: 'Hindi' },
                { code: 'en-IN', label: 'English', sub: 'India' },
              ] as const
            ).map((item) => {
              const active = draft.preferred_language === item.code;
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => void persist({ ...draft, preferred_language: item.code })}
                  className={`min-h-[58px] p-3 rounded-2xl border text-center transition-all cursor-pointer ${
                    active
                      ? 'bg-[var(--dd-accent-soft)] border-[var(--dd-accent)] text-[var(--dd-accent-ink)]'
                      : 'bg-[var(--dd-bg)] border-[var(--dd-border)] text-[var(--dd-text)]'
                  }`}
                >
                  <div className="text-sm font-semibold">{item.label}</div>
                  <div className="text-[11px] opacity-80">{item.sub}</div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Neural Voice Selection, Speed & Conversation Style */}
      <section className="rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-6 space-y-6 shadow-[0_2px_12px_rgba(31,30,36,0.03)]">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--dd-text)]">
              Assistant Voice & Preview
            </h2>
            <p className="text-xs text-[var(--dd-text-muted)] mt-0.5">
              Choose a natural neural voice and tap Preview to hear it in {LANGUAGE_CONFIGS[draft.preferred_language].nativeName}.
            </p>
          </div>
          <label className="inline-flex items-center gap-3 text-xs font-medium text-[var(--dd-text)] cursor-pointer">
            <span>Spoken Replies</span>
            <button
              type="button"
              role="switch"
              aria-checked={draft.speech_output_enabled}
              onClick={() =>
                void persist({ ...draft, speech_output_enabled: !draft.speech_output_enabled })
              }
              className={`min-h-[32px] w-12 rounded-full p-1 transition-colors cursor-pointer ${
                draft.speech_output_enabled ? 'bg-[var(--dd-accent)]' : 'bg-[var(--dd-border)]'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                  draft.speech_output_enabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {VOICE_PERSONAS.map((v) => {
            const selected = draft.voice_name === v.id;
            const isPreviewing = previewingVoice === v.id;
            return (
              <div
                key={v.id}
                className={`rounded-2xl border p-4 flex items-center justify-between gap-3 transition-all ${
                  selected
                    ? 'bg-[var(--dd-accent-soft)]/70 border-[var(--dd-accent)]'
                    : 'bg-[var(--dd-bg)] border-[var(--dd-border)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => void persist({ ...draft, voice_name: v.id })}
                  className="text-left flex-1 min-w-0 cursor-pointer"
                >
                  <div className="text-sm font-semibold text-[var(--dd-text)]">{v.label}</div>
                  <div className="text-xs text-[var(--dd-text-muted)]">{v.tone}</div>
                </button>
                <button
                  type="button"
                  onClick={() => void handlePreviewVoice(v.id)}
                  aria-label={`Preview ${v.label} voice`}
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-[var(--dd-surface)] border border-[var(--dd-border)] flex items-center justify-center text-[var(--dd-accent-ink)] hover:bg-[var(--dd-accent)] hover:text-white transition-colors cursor-pointer"
                >
                  {isPreviewing ? (
                    <Square className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-[var(--dd-border)]">
          <div>
            <div className="flex items-center justify-between text-xs font-medium text-[var(--dd-text-muted)] mb-2.5">
              <span>Speaking Speed</span>
              <span className="font-mono-tabular text-[var(--dd-text)]">
                {draft.voice_speed.toFixed(2)}x
              </span>
            </div>
            <input
              type="range"
              min="0.75"
              max="1.30"
              step="0.05"
              value={draft.voice_speed}
              onChange={(e) => void persist({ ...draft, voice_speed: Number(e.target.value) })}
              className="w-full accent-[var(--dd-accent)]"
            />
            <div className="flex justify-between text-[11px] text-[var(--dd-text-muted)] mt-1">
              <span>Slower</span>
              <span>Natural</span>
              <span>Faster</span>
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-[var(--dd-text-muted)]">
              Conversation Style
            </span>
            <div className="grid grid-cols-3 gap-2">
              {STYLES.map((st) => {
                const active = draft.conversation_style === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    title={st.description}
                    onClick={() => void persist({ ...draft, conversation_style: st.id })}
                    className={`min-h-[44px] px-2.5 rounded-2xl border text-xs font-semibold transition-all cursor-pointer ${
                      active
                        ? 'bg-[var(--dd-yellow-soft)] border-[var(--dd-yellow-ink)]/30 text-[var(--dd-yellow-ink)]'
                        : 'bg-[var(--dd-bg)] border-[var(--dd-border)] text-[var(--dd-text)]'
                    }`}
                  >
                    {st.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Local Shop Dictionary & Custom Snippets */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Local Dictionary */}
        <section className="rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-6 space-y-4 shadow-[0_2px_12px_rgba(31,30,36,0.03)]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-[var(--dd-accent-soft)] text-[var(--dd-accent-ink)] flex items-center justify-center">
              <BookA className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[var(--dd-text)]">Local Dictionary</h2>
              <p className="text-xs text-[var(--dd-text-muted)]">
                Teach Dukaan Dost your local shop words and product slang
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleAddDictionaryTerm(e)} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={newTerm}
              onChange={(e) => setNewTerm(e.target.value)}
              placeholder="Word (e.g. paruppu)"
              className="flex-1 min-h-[42px] px-3.5 rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm"
            />
            <input
              type="text"
              value={newMeaning}
              onChange={(e) => setNewMeaning(e.target.value)}
              placeholder="Meaning (e.g. Toor dal)"
              className="flex-1 min-h-[42px] px-3.5 rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm"
            />
            <button
              type="submit"
              disabled={!newTerm.trim()}
              className="min-h-[42px] px-4 rounded-2xl bg-[var(--dd-accent)] text-white text-sm font-semibold disabled:opacity-40 inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add</span>
            </button>
          </form>

          <div className="divide-y divide-[var(--dd-border)]">
            {draft.local_dictionary.length === 0 ? (
              <p className="text-xs text-[var(--dd-text-muted)] py-3">
                No local terms added yet.
              </p>
            ) : (
              draft.local_dictionary.map((entry) => (
                <div key={entry.term} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-sm font-semibold text-[var(--dd-text)]">{entry.term}</span>
                    {entry.meaning && (
                      <span className="text-xs text-[var(--dd-text-muted)]"> · {entry.meaning}</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRemoveDictionaryTerm(entry.term)}
                    aria-label={`Remove ${entry.term}`}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-[var(--dd-text-muted)] hover:text-[var(--dd-error)] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Custom Voice Snippets */}
        <section className="rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-6 space-y-4 shadow-[0_2px_12px_rgba(31,30,36,0.03)]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-[var(--dd-yellow-soft)] text-[var(--dd-yellow-ink)] flex items-center justify-center">
              <MessageSquareQuote className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[var(--dd-text)]">
                Custom Voice Snippets
              </h2>
              <p className="text-xs text-[var(--dd-text-muted)]">
                One-tap voice shortcuts for commands you run every day
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleAddSnippet(e)} className="space-y-2">
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newSnippetTitle}
                onChange={(e) => setNewSnippetTitle(e.target.value)}
                placeholder="Shortcut label (e.g. Milk credit)"
                className="sm:w-44 min-h-[42px] px-3.5 rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm"
              />
              <input
                type="text"
                value={newSnippetPhrase}
                onChange={(e) => setNewSnippetPhrase(e.target.value)}
                placeholder="Command phrase (e.g. Add 60 credit for Kumar)"
                className="flex-1 min-h-[42px] px-3.5 rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm"
              />
              <button
                type="submit"
                disabled={!newSnippetPhrase.trim()}
                className="min-h-[42px] px-4 rounded-2xl bg-[var(--dd-accent)] text-white text-sm font-semibold disabled:opacity-40 inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add</span>
              </button>
            </div>
          </form>

          <div className="divide-y divide-[var(--dd-border)]">
            {draft.custom_snippets.length === 0 ? (
              <p className="text-xs text-[var(--dd-text-muted)] py-3">
                No custom snippets saved yet.
              </p>
            ) : (
              draft.custom_snippets.map((snip) => (
                <div key={snip.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--dd-text)] truncate">
                      {snip.title}
                    </p>
                    <p className="text-xs text-[var(--dd-text-muted)] truncate">“{snip.phrase}”</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRunSnippet(snip.phrase)}
                      className="min-h-[36px] px-3 rounded-xl bg-[var(--dd-accent-soft)] text-[var(--dd-accent-ink)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>Run</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRemoveSnippet(snip.id)}
                      aria-label={`Delete ${snip.title}`}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-[var(--dd-text-muted)] hover:text-[var(--dd-error)] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Shop Profile, Display & Data Backups */}
      <section className="rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-6 space-y-5 shadow-[0_2px_12px_rgba(31,30,36,0.03)]">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-2xl bg-[var(--dd-surface-subtle)] text-[var(--dd-text)] flex items-center justify-center">
            <Store className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-[var(--dd-text)]">
              Shop Details & Display
            </h2>
            <p className="text-xs text-[var(--dd-text-muted)]">
              Signed in as {userEmail}
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleSaveShopDetails(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1">
                Shop Name
              </label>
              <input
                type="text"
                required
                value={draft.shop_name}
                onChange={(e) => setDraft({ ...draft, shop_name: e.target.value })}
                className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1">
                Owner Name
              </label>
              <input
                type="text"
                required
                value={draft.owner_name}
                onChange={(e) => setDraft({ ...draft, owner_name: e.target.value })}
                className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1">
                Phone
              </label>
              <input
                type="tel"
                value={draft.phone}
                onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1">
                Shop Type
              </label>
              <select
                value={draft.shop_type}
                onChange={(e) => setDraft({ ...draft, shop_type: e.target.value as ShopType })}
                className="w-full min-h-[44px] px-3 rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm"
              >
                <option value="grocery">Grocery / Kirana</option>
                <option value="retail">Retail Store</option>
                <option value="vegetables">Vegetables & Fruits</option>
                <option value="other">Other Small Business</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1">
                Currency
              </label>
              <select
                value={draft.currency}
                onChange={(e) =>
                  void persist({ ...draft, currency: e.target.value as CurrencyPreference })
                }
                className="w-full min-h-[44px] px-3 rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm"
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
                <option value="AED">AED</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1">
                Theme
              </label>
              <select
                value={draft.theme}
                onChange={(e) =>
                  void persist({ ...draft, theme: e.target.value as ThemePreference })
                }
                className="w-full min-h-[44px] px-3 rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm"
              >
                <option value="light">Warm Ivory (Light)</option>
                <option value="dark">Deep Charcoal (Dark)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={savingProfile}
              className="min-h-[44px] px-5 rounded-2xl bg-[var(--dd-accent)] text-white text-sm font-semibold hover:bg-[var(--dd-accent-hover)] inline-flex items-center gap-2 cursor-pointer"
            >
              {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Save Shop Profile</span>
            </button>
            {savedNotice && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--dd-success)]">
                <Check className="w-4 h-4" />
                Saved
              </span>
            )}
          </div>
        </form>

        <div className="pt-4 border-t border-[var(--dd-border)] flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => {
              downloadFile(
                `dukaan-dost-backup-${new Date().toISOString().slice(0, 10)}.json`,
                JSON.stringify({ profile, customers, transactions, reminders }, null, 2),
                'application/json'
              );
              setActionMessage('Exported JSON ledger backup.');
            }}
            className="min-h-[42px] px-4 rounded-2xl border border-[var(--dd-border)] bg-[var(--dd-bg)] text-xs font-medium inline-flex items-center gap-2 hover:bg-[var(--dd-surface-subtle)] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON</span>
          </button>

          <button
            type="button"
            onClick={() => {
              downloadFile(
                `dukaan-dost-transactions-${new Date().toISOString().slice(0, 10)}.csv`,
                exportSnapshotToCSV({
                  customers,
                  transactions,
                  reminders,
                  profile,
                  isDemoSeeded: false,
                }),
                'text/csv'
              );
              setActionMessage('Exported CSV sheet.');
            }}
            className="min-h-[42px] px-4 rounded-2xl border border-[var(--dd-border)] bg-[var(--dd-bg)] text-xs font-medium inline-flex items-center gap-2 hover:bg-[var(--dd-surface-subtle)] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => {
              void onSeedDemoData().then(() =>
                setActionMessage('Added sample demonstration customers (Ravi, Kumar, Priya).')
              );
            }}
            className="min-h-[42px] px-4 rounded-2xl border border-[var(--dd-border)] text-xs font-medium inline-flex items-center gap-2 hover:bg-[var(--dd-surface-subtle)] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Load Sample Customers</span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="min-h-[42px] px-4 rounded-2xl border border-[var(--dd-border)] text-xs font-medium text-[var(--dd-error)] inline-flex items-center gap-2 hover:bg-[var(--dd-error-soft)] cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Shop Data</span>
          </button>
        </div>

        {actionMessage && (
          <p className="text-xs font-medium text-[var(--dd-success)]">{actionMessage}</p>
        )}

        {confirmClear && (
          <div className="p-4 rounded-2xl bg-[var(--dd-error-soft)] text-[var(--dd-error)] space-y-3">
            <p className="text-sm font-medium">
              Permanently remove all customers, transactions, reminders, and notes for {draft.shop_name}?
            </p>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => {
                  void onClearAllData().then(() => {
                    setConfirmClear(false);
                    setActionMessage('All shop records cleared.');
                  });
                }}
                className="min-h-[40px] px-4 rounded-xl bg-[var(--dd-error)] text-white text-xs font-semibold cursor-pointer"
              >
                Yes, Clear Everything
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="min-h-[40px] px-4 rounded-xl bg-[var(--dd-surface)] text-[var(--dd-text)] text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <div className="pt-4 border-t border-[var(--dd-border)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-[var(--dd-text-muted)]">
            <Smartphone className="w-4 h-4 text-[var(--dd-accent-ink)]" />
            <span>Android APK ready (com.dukaandost.ai) · Firestore isolated</span>
          </div>
          <div className="flex items-center gap-2.5">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => void onLogout()}
              className="min-h-[42px] px-4 rounded-2xl border border-[var(--dd-border)] text-xs font-semibold text-[var(--dd-error)] inline-flex items-center gap-1.5 hover:bg-[var(--dd-error-soft)] cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
