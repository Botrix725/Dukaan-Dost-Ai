import React, { useMemo, useRef, useState } from 'react';
import {
  Plus,
  Search,
  Mic,
  Square,
  Pencil,
  Trash2,
  Pin,
  PinOff,
  X,
  BookOpen,
  Loader2,
} from 'lucide-react';
import type { AppLanguage, NoteType, ScratchpadNote, ShopProfile } from '../types/ledger';
import { formatDateTime } from '../utils/formatters';
import { LANGUAGE_CONFIGS } from '../config/languages';
import { VoiceCaptureSession } from '../services/voice/speechService';

interface ScratchpadScreenProps {
  profile: ShopProfile;
  notes: ScratchpadNote[];
  onAddNote: (input: {
    title?: string;
    content: string;
    note_type: NoteType;
    language: AppLanguage;
    pinned?: boolean;
  }) => Promise<ScratchpadNote>;
  onUpdateNote: (
    noteId: string,
    patch: { title?: string; content?: string; pinned?: boolean }
  ) => Promise<void>;
  onDeleteNote: (noteId: string) => Promise<void>;
}

export const ScratchpadScreen: React.FC<ScratchpadScreenProps> = ({
  profile,
  notes,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<ScratchpadNote | null>(null);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [noteType, setNoteType] = useState<NoteType>('TEXT');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [imgError, setImgError] = useState(false);

  // Voice recording inside composer
  const [isRecording, setIsRecording] = useState(false);
  const sessionRef = useRef<VoiceCaptureSession | null>(null);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter(
      (n) => n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q)
    );
  }, [notes, searchQuery]);

  const openCreateModal = (type: NoteType) => {
    setEditingNote(null);
    setTitle('');
    setContent('');
    setNoteType(type);
    setErrorMsg('');
    setComposerOpen(true);
    if (type === 'VOICE') {
      void startVoiceNoteCapture();
    }
  };

  const openEditModal = (note: ScratchpadNote) => {
    setEditingNote(note);
    setTitle(note.title);
    setContent(note.content);
    setNoteType(note.note_type);
    setErrorMsg('');
    setComposerOpen(true);
  };

  const closeComposer = () => {
    sessionRef.current?.abort();
    setIsRecording(false);
    setComposerOpen(false);
    setEditingNote(null);
  };

  const startVoiceNoteCapture = async () => {
    setErrorMsg('');
    setIsRecording(true);
    const session = new VoiceCaptureSession(
      {
        language: profile.preferred_language,
        autoDetectLanguage: profile.auto_detect_language,
        localDictionary: profile.local_dictionary,
      },
      {
        onInterimResult: (text) => {
          setContent((prev) => (prev ? `${prev} ${text}` : text));
        },
        onFinalTranscript: (transcript) => {
          setIsRecording(false);
          setNoteType('VOICE');
          setContent((prev) => (prev && !prev.endsWith(transcript) ? `${prev} ${transcript}` : transcript));
        },
        onError: (err) => {
          setIsRecording(false);
          setErrorMsg(err.message);
        },
      }
    );
    sessionRef.current = session;
    await session.start();
  };

  const stopVoiceNoteCapture = async () => {
    await sessionRef.current?.stop();
    setIsRecording(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) {
      setErrorMsg('Please write or dictate something before saving.');
      return;
    }
    setSaving(true);
    setErrorMsg('');
    try {
      if (editingNote) {
        await onUpdateNote(editingNote.id, {
          title: title.trim(),
          content: content.trim(),
        });
      } else {
        await onAddNote({
          title: title.trim(),
          content: content.trim(),
          note_type: noteType,
          language: profile.preferred_language,
        });
      }
      closeComposer();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save note.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[var(--dd-text-muted)]">
            Shop Notebook · {notes.length} {notes.length === 1 ? 'note' : 'notes'}
          </p>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[var(--dd-text)] mt-0.5">
            Scratchpad
          </h1>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => openCreateModal('VOICE')}
            className="min-h-[44px] px-4 rounded-2xl bg-[var(--dd-accent-soft)] text-[var(--dd-accent-ink)] text-sm font-semibold inline-flex items-center gap-2 hover:opacity-90 cursor-pointer"
          >
            <Mic className="w-4 h-4" />
            <span>Voice Note</span>
          </button>
          <button
            type="button"
            onClick={() => openCreateModal('TEXT')}
            aria-label="Add new note"
            className="min-h-[44px] px-4 rounded-2xl bg-[var(--dd-accent)] text-white text-sm font-semibold inline-flex items-center gap-2 hover:bg-[var(--dd-accent-hover)] cursor-pointer shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>New Note</span>
          </button>
        </div>
      </div>

      {/* Search Notes */}
      {notes.length > 0 && (
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--dd-text-muted)] absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search saved notes..."
            className="w-full min-h-[46px] pl-11 pr-4 rounded-2xl bg-[var(--dd-surface)] border border-[var(--dd-border)] text-sm text-[var(--dd-text)] placeholder:text-[var(--dd-text-muted)] focus:outline-none focus:border-[var(--dd-accent)]"
          />
        </div>
      )}

      {/* Notes Grid or Empty Illustration */}
      {notes.length === 0 ? (
        <section className="rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-8 sm:p-10 text-center flex flex-col items-center">
          {!imgError ? (
            <img
              src="/src/assets/images/empty_scratchpad_1795786705952.jpg"
              alt="Clean minimalist shop scratchpad notebook illustration"
              onError={() => setImgError(true)}
              className="w-52 h-40 object-cover rounded-2xl mb-5"
            />
          ) : (
            <div className="w-20 h-20 rounded-3xl bg-[var(--dd-yellow-soft)] text-[var(--dd-yellow-ink)] flex items-center justify-center mb-5">
              <BookOpen className="w-9 h-9" />
            </div>
          )}
          <h2 className="font-display text-2xl font-semibold text-[var(--dd-text)]">
            Keep quick shop notes here
          </h2>
          <p className="mt-2 text-sm text-[var(--dd-text-muted)] max-w-md leading-relaxed">
            Jot down supplier orders, stock reminders, or dictate quick voice memos anytime.
          </p>
          <button
            type="button"
            onClick={() => openCreateModal('TEXT')}
            className="mt-6 min-h-[48px] px-6 rounded-2xl bg-[var(--dd-accent)] text-white text-sm font-semibold inline-flex items-center gap-2 hover:bg-[var(--dd-accent-hover)] cursor-pointer shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Write First Note</span>
          </button>
        </section>
      ) : filteredNotes.length === 0 ? (
        <section className="rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-10 text-center">
          <p className="text-sm font-medium text-[var(--dd-text)]">No notes match “{searchQuery}”</p>
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredNotes.map((note) => (
            <article
              key={note.id}
              className={`rounded-3xl border p-5 flex flex-col justify-between gap-4 transition-all ${
                note.pinned
                  ? 'bg-[var(--dd-yellow-soft)]/35 border-[var(--dd-yellow-ink)]/25'
                  : 'bg-[var(--dd-surface)] border-[var(--dd-border)]'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-base font-semibold text-[var(--dd-text)] leading-snug">
                    {note.title || (note.note_type === 'VOICE' ? 'Voice Note' : 'Quick Note')}
                  </h2>
                  <button
                    type="button"
                    onClick={() => void onUpdateNote(note.id, { pinned: !note.pinned })}
                    aria-label={note.pinned ? 'Unpin note' : 'Pin note'}
                    className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-xl text-[var(--dd-text-muted)] hover:text-[var(--dd-accent-ink)] cursor-pointer shrink-0"
                  >
                    {note.pinned ? (
                      <PinOff className="w-4 h-4 text-[var(--dd-yellow-ink)]" />
                    ) : (
                      <Pin className="w-4 h-4" />
                    )}
                  </button>
                </div>
                <p className="text-sm text-[var(--dd-text)]/90 whitespace-pre-wrap leading-relaxed">
                  {note.content}
                </p>
              </div>

              <div className="pt-3 border-t border-[var(--dd-border)] flex items-center justify-between gap-2">
                <span className="text-[11px] text-[var(--dd-text-muted)]">
                  {note.note_type === 'VOICE' ? 'Voice' : 'Text'} ·{' '}
                  {LANGUAGE_CONFIGS[note.language].shortLabel} · {formatDateTime(note.updated_at)}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditModal(note)}
                    aria-label="Edit note"
                    className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-xl text-[var(--dd-text-muted)] hover:bg-[var(--dd-surface-subtle)] cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteNote(note.id)}
                    aria-label="Delete note"
                    className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-xl text-[var(--dd-text-muted)] hover:text-[var(--dd-error)] hover:bg-[var(--dd-error-soft)] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Note Composer Modal */}
      {composerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl bg-[var(--dd-surface)] border border-[var(--dd-border)] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold text-[var(--dd-text)]">
                {editingNote ? 'Edit Note' : noteType === 'VOICE' ? 'New Voice Note' : 'New Shop Note'}
              </h2>
              <button
                type="button"
                onClick={closeComposer}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-[var(--dd-text-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--dd-text-muted)] mb-1">
                  Title (optional)
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Tomorrow morning wholesale order"
                  className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-[var(--dd-text-muted)]">
                    Note Content *
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      isRecording ? void stopVoiceNoteCapture() : void startVoiceNoteCapture()
                    }
                    className={`min-h-[32px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                      isRecording
                        ? 'bg-[var(--dd-error)] text-white'
                        : 'bg-[var(--dd-accent-soft)] text-[var(--dd-accent-ink)]'
                    }`}
                  >
                    {isRecording ? (
                      <>
                        <Square className="w-3 h-3 fill-current" />
                        <span>Stop Dictating</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-3.5 h-3.5" />
                        <span>Dictate</span>
                      </>
                    )}
                  </button>
                </div>
                <textarea
                  rows={5}
                  required
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Write or speak your note in Tamil, Hindi, or English..."
                  className="w-full p-3.5 rounded-2xl bg-[var(--dd-bg)] border border-[var(--dd-border)] text-sm leading-relaxed"
                />
              </div>

              {errorMsg && <p className="text-xs text-[var(--dd-error)]">{errorMsg}</p>}

              <div className="flex justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={closeComposer}
                  className="min-h-[44px] px-4 rounded-2xl border border-[var(--dd-border)] text-sm font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] px-6 rounded-2xl bg-[var(--dd-accent)] text-white text-sm font-semibold disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Save Note</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
