import { Capacitor } from '@capacitor/core';
import { SpeechRecognition as NativeSpeechRecognition } from '@capacitor-community/speech-recognition';
import type {
  AppLanguage,
  ConversationStyle,
  DictionaryEntry,
  VoiceName,
} from '../../types/ledger';

export type SpeechCaptureMode = 'native' | 'web-speech' | 'audio-recorder';

export interface SpeechSessionCallbacks {
  onModeSelected?: (mode: SpeechCaptureMode) => void;
  onInterimResult?: (text: string) => void;
  onAudioLevel?: (levels: number[]) => void;
  onFinalTranscript: (transcript: string) => void;
  onError: (error: {
    code: 'MIC_PERMISSION_DENIED' | 'UNSUPPORTED' | 'RECOGNITION_FAILED' | 'OFFLINE';
    message: string;
  }) => void;
}

export interface SpeechSessionOptions {
  language: AppLanguage;
  autoDetectLanguage?: boolean;
  localDictionary?: DictionaryEntry[];
}

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: { transcript: string };
    };
  };
}

interface BrowserSpeechRecognitionErrorEvent {
  error: string;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

function getBrowserSpeechRecognitionCtor(): (new () => BrowserSpeechRecognition) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export class VoiceCaptureSession {
  private recognition: BrowserSpeechRecognition | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private mediaStream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private levelRafId: number | null = null;
  private chunks: BlobPart[] = [];
  private activeMode: SpeechCaptureMode | null = null;
  private stoppedManually = false;
  private settled = false;
  private latestTranscript = '';
  private language: AppLanguage;
  private autoDetectLanguage: boolean;
  private localDictionary: DictionaryEntry[];
  private callbacks: SpeechSessionCallbacks;

  constructor(options: AppLanguage | SpeechSessionOptions, callbacks: SpeechSessionCallbacks) {
    if (typeof options === 'string') {
      this.language = options;
      this.autoDetectLanguage = true;
      this.localDictionary = [];
    } else {
      this.language = options.language;
      this.autoDetectLanguage = options.autoDetectLanguage !== false;
      this.localDictionary = options.localDictionary ?? [];
    }
    this.callbacks = callbacks;
  }

  async start(): Promise<void> {
    this.stoppedManually = false;
    this.settled = false;
    this.latestTranscript = '';

    // 1. Native Capacitor Android Speech Recognition
    if (Capacitor.isNativePlatform()) {
      try {
        const { available } = await NativeSpeechRecognition.available();
        if (available) {
          const perm = await NativeSpeechRecognition.requestPermissions();
          if (perm.speechRecognition !== 'granted') {
            this.callbacks.onError({
              code: 'MIC_PERMISSION_DENIED',
              message:
                'Microphone permission is required on Android. Enable Microphone access in App Settings or type your command below.',
            });
            return;
          }
          this.activeMode = 'native';
          this.callbacks.onModeSelected?.('native');

          await NativeSpeechRecognition.removeAllListeners();
          await NativeSpeechRecognition.addListener('partialResults', (data: { matches: string[] }) => {
            const text = data.matches?.[0] ?? '';
            if (text) {
              this.latestTranscript = text;
              this.callbacks.onInterimResult?.(text);
            }
          });

          const result = await NativeSpeechRecognition.start({
            language: this.language,
            maxResults: 1,
            partialResults: true,
            popup: false,
          });
          if (!this.settled) {
            this.settled = true;
            const finalText = result.matches?.[0]?.trim() || this.latestTranscript.trim();
            if (finalText) {
              this.callbacks.onFinalTranscript(finalText);
            } else {
              this.callbacks.onError({
                code: 'RECOGNITION_FAILED',
                message: "Sorry, I couldn't hear anything clearly. Please try again.",
              });
            }
          }
          return;
        }
      } catch (err) {
        console.warn('Native speech recognition unavailable, falling back to audio capture:', err);
      }
    }

    // 2. Request microphone stream for permission check + waveform meter + MediaRecorder
    try {
      if (navigator.mediaDevices?.getUserMedia) {
        this.mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        this.startAudioMeter(this.mediaStream);
      }
    } catch (err) {
      const errName = err instanceof DOMException ? err.name : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        this.callbacks.onError({
          code: 'MIC_PERMISSION_DENIED',
          message:
            'Microphone access was denied. Click the lock/mic icon in your browser address bar to allow microphone access, or type your command below.',
        });
        return;
      }
    }

    // 3. When Auto Language Detection is ON & online, prefer MediaRecorder -> Gemini multilingual transcribe
    //    because browser Web Speech locks to a single locale and mangles cross-lingual Tamil/Hindi speech.
    if (
      this.autoDetectLanguage &&
      this.mediaStream &&
      typeof MediaRecorder !== 'undefined' &&
      (typeof navigator === 'undefined' || navigator.onLine)
    ) {
      this.startRecorderFallback();
      return;
    }

    // 4. Browser SpeechRecognition (Web Speech API) when manual language is selected or offline
    const SpeechCtor = getBrowserSpeechRecognitionCtor();
    if (SpeechCtor) {
      try {
        this.activeMode = 'web-speech';
        this.callbacks.onModeSelected?.('web-speech');
        const recognition = new SpeechCtor();
        this.recognition = recognition;
        recognition.lang = this.language;
        recognition.continuous = false;
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;

        recognition.onresult = (event) => {
          let combined = '';
          let hasFinal = false;
          for (let i = 0; i < event.results.length; i++) {
            const res = event.results[i];
            combined += res[0]?.transcript ?? '';
            if (res.isFinal) hasFinal = true;
          }
          const clean = combined.trim();
          this.latestTranscript = clean;
          if (clean) {
            this.callbacks.onInterimResult?.(clean);
          }
          if (hasFinal && clean && !this.settled) {
            this.settled = true;
            this.cleanupMedia();
            this.callbacks.onFinalTranscript(clean);
          }
        };

        recognition.onerror = (event) => {
          if (this.settled || this.stoppedManually) return;
          if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
            this.settled = true;
            this.cleanupMedia();
            this.callbacks.onError({
              code: 'MIC_PERMISSION_DENIED',
              message:
                'Microphone permission is blocked. Enable microphone access in browser settings or type manually.',
            });
            return;
          }
          if (
            (event.error === 'language-not-supported' || event.error === 'network' || event.error === 'audio-capture') &&
            this.mediaStream &&
            typeof MediaRecorder !== 'undefined'
          ) {
            this.recognition = null;
            this.startRecorderFallback();
            return;
          }
          this.settled = true;
          this.cleanupMedia();
          this.callbacks.onError({
            code: 'RECOGNITION_FAILED',
            message:
              event.error === 'no-speech'
                ? 'No speech detected. Tap the microphone and speak clearly.'
                : 'Speech recognition could not complete. Please retry or type your command.',
          });
        };

        recognition.onend = () => {
          if (this.settled) return;
          if (this.activeMode !== 'web-speech') return;
          this.settled = true;
          this.cleanupMedia();
          if (this.latestTranscript.trim()) {
            this.callbacks.onFinalTranscript(this.latestTranscript.trim());
          } else if (!this.stoppedManually) {
            this.callbacks.onError({
              code: 'RECOGNITION_FAILED',
              message: "Sorry, I couldn't understand. Please try again or type manually.",
            });
          }
        };

        recognition.start();
        return;
      } catch {
        // Fall through to MediaRecorder fallback
      }
    }

    // 5. Fallback: MediaRecorder + Server Gemini Transcription
    if (this.mediaStream && typeof MediaRecorder !== 'undefined') {
      this.startRecorderFallback();
      return;
    }

    this.cleanupMedia();
    this.callbacks.onError({
      code: 'UNSUPPORTED',
      message:
        'Voice recording is not supported in this browser. Please type your command in the box below.',
    });
  }

  private startAudioMeter(stream: MediaStream): void {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.audioContext = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 32;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        if (this.settled) return;
        analyser.getByteFrequencyData(data);
        const bars = Array.from({ length: 14 }, (_, idx) => {
          const val = data[idx % data.length] ?? 0;
          return Math.max(0.18, Math.min(1, val / 165));
        });
        this.callbacks.onAudioLevel?.(bars);
        this.levelRafId = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      // Non-critical visual meter
    }
  }

  private startRecorderFallback(): void {
    if (!this.mediaStream) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.settled = true;
      this.cleanupMedia();
      this.callbacks.onError({
        code: 'OFFLINE',
        message: 'Speech transcription requires internet when browser speech is unavailable. Please type your command manually.',
      });
      return;
    }

    this.activeMode = 'audio-recorder';
    this.callbacks.onModeSelected?.('audio-recorder');
    this.chunks = [];

    const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
    const supportedType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t));
    const recorder = supportedType
      ? new MediaRecorder(this.mediaStream, { mimeType: supportedType })
      : new MediaRecorder(this.mediaStream);

    this.mediaRecorder = recorder;
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) this.chunks.push(e.data);
    };

    recorder.onstop = async () => {
      if (this.settled) return;
      const blob = new Blob(this.chunks, { type: recorder.mimeType || 'audio/webm' });
      this.cleanupMedia();

      if (blob.size < 256) {
        this.settled = true;
        this.callbacks.onError({
          code: 'RECOGNITION_FAILED',
          message: 'Recording was too short. Please tap and speak clearly.',
        });
        return;
      }

      try {
        const base64 = await blobToBase64(blob);
        const response = await fetch('/api/ai/transcribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64: base64,
            mimeType: blob.type || 'audio/webm',
            language: this.language,
            autoDetect: this.autoDetectLanguage,
            localDictionary: this.localDictionary,
          }),
        });
        const data = (await response.json()) as { transcript?: string; error?: string };
        this.settled = true;
        if (!response.ok || !data.transcript) {
          this.callbacks.onError({
            code: 'RECOGNITION_FAILED',
            message: data.error || 'Could not transcribe audio. Please retry or type manually.',
          });
          return;
        }
        this.callbacks.onFinalTranscript(data.transcript);
      } catch {
        this.settled = true;
        this.callbacks.onError({
          code: 'RECOGNITION_FAILED',
          message: 'Network error during audio transcription. You can retry or enter the command manually.',
        });
      }
    };

    recorder.start();
  }

  async stop(): Promise<void> {
    this.stoppedManually = true;
    if (this.activeMode === 'native') {
      try {
        await NativeSpeechRecognition.stop();
      } catch {
        // ignore
      }
      return;
    }
    if (this.activeMode === 'web-speech' && this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // ignore
      }
      return;
    }
    if (this.activeMode === 'audio-recorder' && this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
      return;
    }
    this.cleanupMedia();
  }

  abort(): void {
    this.stoppedManually = true;
    this.settled = true;
    if (this.activeMode === 'native') {
      NativeSpeechRecognition.stop().catch(() => undefined);
    }
    if (this.recognition) {
      try {
        this.recognition.abort();
      } catch {
        // ignore
      }
    }
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        this.mediaRecorder.stop();
      } catch {
        // ignore
      }
    }
    this.cleanupMedia();
  }

  private cleanupMedia(): void {
    if (this.levelRafId !== null) {
      cancelAnimationFrame(this.levelRafId);
      this.levelRafId = null;
    }
    if (this.audioContext) {
      this.audioContext.close().catch(() => undefined);
      this.audioContext = null;
    }
    if (this.mediaStream) {
      for (const track of this.mediaStream.getTracks()) {
        track.stop();
      }
      this.mediaStream = null;
    }
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('Failed to encode audio'));
        return;
      }
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error('Audio read error'));
    reader.readAsDataURL(blob);
  });
}

let activeAudioElement: HTMLAudioElement | null = null;

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  if (activeAudioElement) {
    activeAudioElement.pause();
    activeAudioElement = null;
  }
}

export interface SpeakResult {
  usedFallback: boolean;
  warning: string | null;
}

export interface SpeakOptions {
  voiceName?: VoiceName;
  conversationStyle?: ConversationStyle;
  onStart?: () => void;
  onEnd?: () => void;
}

export async function speakText(
  text: string,
  language: AppLanguage,
  rate = 1.0,
  enabled = true,
  options: SpeakOptions = {}
): Promise<SpeakResult> {
  if (!enabled || !text.trim()) {
    return { usedFallback: false, warning: null };
  }
  stopSpeaking();

  // 1. Prioritize Neural Gemini TTS when online for natural, warm regional speech
  if (typeof navigator !== 'undefined' && navigator.onLine) {
    try {
      const res = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          language,
          voiceName: options.voiceName ?? 'Kore',
          conversationStyle: options.conversationStyle ?? 'friendly',
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { audioBase64?: string };
        if (data.audioBase64) {
          const audio = new Audio(`data:audio/wav;base64,${data.audioBase64}`);
          audio.playbackRate = Math.max(0.75, Math.min(1.35, rate));
          activeAudioElement = audio;
          options.onStart?.();
          await new Promise<void>((resolve) => {
            audio.onended = () => {
              if (activeAudioElement === audio) activeAudioElement = null;
              options.onEnd?.();
              resolve();
            };
            audio.onerror = () => {
              if (activeAudioElement === audio) activeAudioElement = null;
              options.onEnd?.();
              resolve();
            };
            audio.play().catch(() => {
              options.onEnd?.();
              resolve();
            });
          });
          return { usedFallback: false, warning: null };
        }
      }
    } catch {
      // Fall back to browser SpeechSynthesis below
    }
  }

  // 2. Fallback to device SpeechSynthesis when offline or neural TTS unavailable
  const hasBrowserTTS = typeof window !== 'undefined' && 'speechSynthesis' in window;
  if (hasBrowserTTS) {
    const langPrefix = language.split('-')[0].toLowerCase();
    const voices = window.speechSynthesis.getVoices();
    const matchedVoice =
      voices.find((v) => v.lang.toLowerCase() === language.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language;
    if (matchedVoice) utterance.voice = matchedVoice;
    utterance.rate = Math.max(0.7, Math.min(1.4, rate));

    options.onStart?.();
    await new Promise<void>((resolve) => {
      utterance.onend = () => {
        options.onEnd?.();
        resolve();
      };
      utterance.onerror = () => {
        options.onEnd?.();
        resolve();
      };
      window.speechSynthesis.speak(utterance);
    });

    return {
      usedFallback: true,
      warning: matchedVoice ? null : `TTS_VOICE_UNAVAILABLE_${language}`,
    };
  }

  options.onEnd?.();
  return {
    usedFallback: true,
    warning: `TTS_VOICE_UNAVAILABLE_${language}`,
  };
}
