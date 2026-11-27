import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function retryWithBackoff<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const status =
        err && typeof err === 'object' && 'status' in err && typeof (err as { status: unknown }).status === 'number'
          ? (err as { status: number }).status
          : 0;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        status === 503 || status === 500 || msg.includes('UNAVAILABLE') || msg.includes('503');
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      const delayMs = 600 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

interface CustomerContextItem {
  id: string;
  name: string;
  phone: string;
  outstandingBalance: number;
}

interface DictionaryItem {
  term: string;
  meaning: string;
}

const VALID_INTENTS = [
  'ADD_CUSTOMER',
  'ADD_CREDIT',
  'RECORD_PAYMENT',
  'CHECK_BALANCE',
  'LIST_DEBTORS',
  'SHOW_TRANSACTIONS',
  'DAILY_SUMMARY',
  'EDIT_CUSTOMER',
  'SEARCH_CUSTOMER',
  'EDIT_TRANSACTION',
  'SAVE_NOTE',
  'CANCEL_ACTION',
  'UNCLEAR',
] as const;

const VALID_LANGUAGES = ['en-IN', 'ta-IN', 'hi-IN'] as const;
const VALID_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);

function mapGeminiErrorResponse(err: unknown, fallbackLabel: string): { status: number; code: string; error: string } {
  const message = err instanceof Error ? err.message : String(err);
  const status =
    err && typeof err === 'object' && 'status' in err && typeof (err as { status: unknown }).status === 'number'
      ? (err as { status: number }).status
      : 502;

  if (status === 403 || message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      code: 'GEMINI_AUTH_ERROR',
      error: 'Gemini API key permission error. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (status === 429 || message.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      code: 'GEMINI_QUOTA_EXCEEDED',
      error: 'AI quota exceeded temporarily. Please wait a moment and try again.',
    };
  }
  return {
    status: 502,
    code: 'AI_UPSTREAM_ERROR',
    error: `${fallbackLabel} (${status}). ${message.slice(0, 160)}`,
  };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    const geminiConfigured = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
    res.json({
      ok: true,
      geminiConfigured,
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/ai/transcribe', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          code: 'GEMINI_NOT_CONFIGURED',
          error:
            'Gemini AI service is not configured. Please add GEMINI_API_KEY in Settings > Secrets or enter your command manually.',
        });
        return;
      }

      const body = req.body as {
        audioBase64?: unknown;
        mimeType?: unknown;
        language?: unknown;
        autoDetect?: unknown;
        localDictionary?: unknown;
      };

      if (typeof body?.audioBase64 !== 'string' || body.audioBase64.length < 16) {
        res.status(400).json({
          code: 'INVALID_AUDIO',
          error: 'No valid audio recording was received. Please try speaking again.',
        });
        return;
      }

      const rawMime = typeof body.mimeType === 'string' ? body.mimeType.split(';')[0].trim() : 'audio/webm';
      const allowedMimes = new Set([
        'audio/webm',
        'audio/mp4',
        'audio/ogg',
        'audio/wav',
        'audio/mpeg',
        'audio/mp3',
        'audio/aac',
      ]);
      const mimeType = allowedMimes.has(rawMime) ? rawMime : 'audio/webm';

      const autoDetect = body.autoDetect !== false;
      const language = typeof body.language === 'string' ? body.language : 'en-IN';
      const dictHints = Array.isArray(body.localDictionary)
        ? body.localDictionary
            .slice(0, 30)
            .filter(
              (d): d is DictionaryItem =>
                Boolean(d) && typeof (d as DictionaryItem).term === 'string'
            )
            .map((d) => `${d.term}${d.meaning ? ` (${d.meaning})` : ''}`)
            .join(', ')
        : '';

      const languageHint = autoDetect
        ? 'The speaker may speak Tamil, Tanglish (Tamil + English), Hindi, Hinglish (Hindi + English), or Indian English. Automatically detect the spoken language and transcribe faithfully in its natural script (Tamil script for Tamil, Devanagari for Hindi, Latin/English for English/Tanglish/Hinglish) WITHOUT translating.'
        : language === 'ta-IN'
          ? 'Expected language: Tamil (or Tanglish). Transcribe faithfully without translating to English.'
          : language === 'hi-IN'
            ? 'Expected language: Hindi (or Hinglish). Transcribe faithfully without translating to English.'
            : 'Expected language: Indian English.';

      const dictLine = dictHints ? ` Shopkeeper local vocabulary hints: ${dictHints}.` : '';

      const response = await retryWithBackoff(() =>
        ai.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: body.audioBase64 as string,
                },
              },
              {
                text: `Transcribe this Indian shopkeeper voice input accurately. ${languageHint}${dictLine} Preserve customer names, phone numbers, and rupee amounts clearly as digits (e.g. 200, 500, 9876543210). Return only the clean transcription text without extra commentary.`,
              },
            ],
          },
        })
      );

      const transcript = (response.text ?? '').trim();
      if (!transcript) {
        res.status(422).json({
          code: 'EMPTY_TRANSCRIPT',
          error: 'Could not detect clear speech in the recording. Please try again closer to the microphone.',
        });
        return;
      }

      res.json({ transcript });
    } catch (err) {
      const mapped = mapGeminiErrorResponse(err, 'Voice transcription failed');
      console.error('[api/ai/transcribe] error:', mapped.error);
      res.status(mapped.status).json({
        code: mapped.code,
        error: mapped.error,
      });
    }
  });

  app.post('/api/ai/parse-command', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          code: 'GEMINI_NOT_CONFIGURED',
          error:
            'Gemini AI command understanding is not configured. Please configure GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const body = req.body as {
        transcript?: unknown;
        language?: unknown;
        autoDetectLanguage?: unknown;
        conversationStyle?: unknown;
        localDictionary?: unknown;
        recentTurns?: unknown;
        customers?: unknown;
        shopName?: unknown;
      };

      const transcript = typeof body?.transcript === 'string' ? body.transcript.trim() : '';
      if (!transcript || transcript.length > 800) {
        res.status(400).json({
          code: 'INVALID_TRANSCRIPT',
          error: 'Please speak or enter a clear command.',
        });
        return;
      }

      const preferredLanguage =
        body.language === 'ta-IN' || body.language === 'hi-IN' || body.language === 'en-IN'
          ? body.language
          : 'en-IN';
      const autoDetectLanguage = body.autoDetectLanguage !== false;
      const conversationStyle =
        body.conversationStyle === 'professional' || body.conversationStyle === 'casual'
          ? body.conversationStyle
          : 'friendly';

      const customers: CustomerContextItem[] = Array.isArray(body.customers)
        ? body.customers
            .slice(0, 200)
            .filter(
              (c): c is CustomerContextItem =>
                Boolean(c) &&
                typeof (c as CustomerContextItem).id === 'string' &&
                typeof (c as CustomerContextItem).name === 'string'
            )
            .map((c) => ({
              id: c.id,
              name: c.name,
              phone: typeof c.phone === 'string' ? c.phone : '',
              outstandingBalance: Number(c.outstandingBalance) || 0,
            }))
        : [];

      const localDictionary: DictionaryItem[] = Array.isArray(body.localDictionary)
        ? body.localDictionary
            .slice(0, 40)
            .filter(
              (d): d is DictionaryItem =>
                Boolean(d) && typeof (d as DictionaryItem).term === 'string'
            )
            .map((d) => ({
              term: d.term.trim(),
              meaning: typeof d.meaning === 'string' ? d.meaning.trim() : '',
            }))
        : [];

      const recentTurns = Array.isArray(body.recentTurns)
        ? body.recentTurns
            .slice(-4)
            .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        : [];

      const shopName =
        typeof body.shopName === 'string' && body.shopName.trim() ? body.shopName.trim() : 'the shop';

      const styleInstruction =
        conversationStyle === 'professional'
          ? 'Use a respectful, crisp, formal business tone.'
          : conversationStyle === 'casual'
            ? 'Use a relaxed, concise, everyday neighborhood shopkeeper tone.'
            : 'Use a warm, encouraging, polite personal assistant tone.';

      const languagePolicy = autoDetectLanguage
        ? `AUTOMATIC LANGUAGE DETECTION IS ON:
- Identify the dominant spoken language of the utterance:
  * "ta-IN" for Tamil script OR Romanized Tanglish (e.g., "Ravi ku 200 rooba kadan", "kuduthutar", "yaar yaar tharanum", "pudhu customer").
  * "hi-IN" for Hindi Devanagari OR Romanized Hinglish (e.g., "Ravi ke naam 200 udhaar jodo", "wapas diye", "kitna baaki", "naya grahak").
  * "en-IN" for Indian English (even if it contains a single common loanword like "udhaar" inside a clearly English sentence like "Add 200 udhaar for Ravi").
- Set \`detectedLanguage\` to "ta-IN", "hi-IN", or "en-IN", \`detectionConfidence\` (0 to 1), and \`isMixedLanguage\` (true if Tanglish/Hinglish/mixed).
- CRITICAL RULE: Your reply fields (\`clarificationQuestion\`, \`confirmationPrompt\`, \`assistantMessage\`) MUST be written 100% in that SAME \`detectedLanguage\` using its natural script (தமிழ் script for ta-IN, हिन्दी Devanagari for hi-IN, clear Indian English for en-IN) and ₹ for amounts!
- NEVER reply in English when the user spoke Tamil/Tanglish or Hindi/Hinglish!
- If \`detectionConfidence\` is below 0.55 because the input is genuinely ambiguous noise, set intent="UNCLEAR" and ask politely in ${preferredLanguage} to repeat or pick a language.`
        : `MANUAL LANGUAGE LOCK IS ON (Authoritative Language = ${preferredLanguage}):
- Still report \`detectedLanguage\` accurately for what the user spoke, and \`isMixedLanguage\`.
- HOWEVER, write ALL reply fields (\`clarificationQuestion\`, \`confirmationPrompt\`, \`assistantMessage\`) strictly in ${preferredLanguage} (தமிழ் script for ta-IN, हिन्दी Devanagari for hi-IN, Indian English for en-IN).`;

      const customerListText =
        customers.length > 0
          ? customers
              .map(
                (c) =>
                  `- id="${c.id}" | name="${c.name}" | phone="${c.phone}" | outstanding=₹${c.outstandingBalance}`
              )
              .join('\n')
          : '(No customers recorded yet)';

      const dictionaryText =
        localDictionary.length > 0
          ? localDictionary.map((d) => `- "${d.term}" -> ${d.meaning || 'local term'}`).join('\n')
          : '(none)';

      const contextText =
        recentTurns.length > 0 ? `\nRecent conversation context:\n${recentTurns.join('\n')}` : '';

      const systemInstruction = `You are Dukaan Dost AI, a voice-first accounting & business assistant for an Indian small shopkeeper running "${shopName}".
Today's ISO date is ${new Date().toISOString().slice(0, 10)}.
Tone: ${styleInstruction}

${languagePolicy}

CRITICAL SAFETY & EXTRACTION RULES:
1. Never invent, guess, or assume a missing rupee amount. If an ADD_CREDIT or RECORD_PAYMENT command has no amount, set amount to null, include "amount" in missingFields, and ask in clarificationQuestion in the target reply language.
2. Never invent a customer identity. Match spoken customer names against Known Customers below (case-insensitive, phonetic/partial matching allowed):
   - 1 clear match -> matchedCustomerIds=[id], customerName=canonical name.
   - Multiple matches -> matchedCustomerIds=all matching IDs, customerName=spoken name.
   - No match -> matchedCustomerIds=[], customerName=spoken name (cleanly capitalized).
   - Missing customer name for customer-specific intent -> include "customerName" in missingFields and ask in clarificationQuestion.
3. ADD_CUSTOMER: extract customerName and optional customerPhone (digits normalized if present, else null). Phone is optional; do not mark missing.
4. SAVE_NOTE: If the shopkeeper is dictating a shop reminder, stock list, supplier memo, or general note (not a customer credit/payment transaction), classify intent as SAVE_NOTE and populate suggestedNoteTitle (short 2-5 word title) and suggestedNoteContent (clean note text preserving the user's language).
5. Regional Indian terms:
   - Add customer ("new customer", "pudhu customer", "வாடிக்கையாளர் சேர்", "naya grahak") -> ADD_CUSTOMER
   - Update customer ("change Ravi phone", "ரவி நம்பர் மாத்து", "Ravi ka number badlo") -> EDIT_CUSTOMER
   - Search customer ("find Ravi", "ரவி தேடு", "Ravi ko dhundho") -> SEARCH_CUSTOMER
   - Credit / Udhaar / Kadan / Baaki / Khata likho / add pannu / jodo -> ADD_CREDIT (transactionType: "CREDIT")
   - Repayment / Kuduthutar / Kuduthanga / Wapas diye / Jama / Paid / Received / Settled -> RECORD_PAYMENT (transactionType: "PAYMENT")
   - Balance check / Evlo tharanum / Kitna baaki hai / How much does X owe -> CHECK_BALANCE
   - Debtors list / Yaar yaar kaasu tharanum / Kis kis se paise lene hain / Who owes me -> LIST_DEBTORS
   - Transaction list / History / Kanakku kaatu / Hisab dikhao -> SHOW_TRANSACTIONS
   - Daily summary / Innaiku kanakku / Aaj ka hisab / Today's summary -> DAILY_SUMMARY
   - Edit / Reverse / Thappu / Galat entry / Fix transaction -> EDIT_TRANSACTION
   - Note / Memo / Reminder / Kurippu / Note likho -> SAVE_NOTE
   - Cancel / Vendaam / Radd karo / Nevermind -> CANCEL_ACTION
   - Unclear / Noise -> UNCLEAR
6. Preserve all names, phone numbers, and rupee amounts accurately.

Shopkeeper's Local Dictionary:
${dictionaryText}

Known Customers:
${customerListText}${contextText}`;

      const response = await retryWithBackoff(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Shopkeeper utterance: "${transcript}"`,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                intent: {
                  type: Type.STRING,
                  description: `One of: ${VALID_INTENTS.join(', ')}`,
                },
                detectedLanguage: {
                  type: Type.STRING,
                  description: 'Detected dominant language: en-IN, ta-IN, or hi-IN.',
                },
                detectionConfidence: {
                  type: Type.NUMBER,
                  description: 'Language detection confidence from 0 to 1.',
                },
                isMixedLanguage: {
                  type: Type.BOOLEAN,
                  description: 'True if mixed language such as Tanglish or Hinglish.',
                },
                customerName: {
                  type: Type.STRING,
                  nullable: true,
                },
                customerPhone: {
                  type: Type.STRING,
                  nullable: true,
                },
                matchedCustomerIds: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                amount: {
                  type: Type.NUMBER,
                  nullable: true,
                },
                transactionType: {
                  type: Type.STRING,
                  nullable: true,
                },
                productDescription: {
                  type: Type.STRING,
                  nullable: true,
                },
                transactionDate: {
                  type: Type.STRING,
                  nullable: true,
                },
                notes: {
                  type: Type.STRING,
                  nullable: true,
                },
                suggestedNoteTitle: {
                  type: Type.STRING,
                  nullable: true,
                },
                suggestedNoteContent: {
                  type: Type.STRING,
                  nullable: true,
                },
                missingFields: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                clarificationQuestion: {
                  type: Type.STRING,
                  nullable: true,
                },
                confirmationPrompt: {
                  type: Type.STRING,
                  nullable: true,
                },
                assistantMessage: {
                  type: Type.STRING,
                  nullable: true,
                },
                confidence: {
                  type: Type.NUMBER,
                },
              },
              required: [
                'intent',
                'detectedLanguage',
                'detectionConfidence',
                'isMixedLanguage',
                'matchedCustomerIds',
                'missingFields',
                'confidence',
              ],
            },
          },
        })
      );

      const rawText = (response.text ?? '{}').trim();
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        res.status(502).json({
          code: 'AI_PARSE_INVALID',
          error: 'Could not interpret the command cleanly. Please try speaking again.',
        });
        return;
      }

      const intent = VALID_INTENTS.includes(parsed.intent as (typeof VALID_INTENTS)[number])
        ? (parsed.intent as (typeof VALID_INTENTS)[number])
        : 'UNCLEAR';

      const detectedLanguage = VALID_LANGUAGES.includes(
        parsed.detectedLanguage as (typeof VALID_LANGUAGES)[number]
      )
        ? (parsed.detectedLanguage as (typeof VALID_LANGUAGES)[number])
        : preferredLanguage;

      const detectionConfidence =
        typeof parsed.detectionConfidence === 'number'
          ? Math.max(0, Math.min(1, parsed.detectionConfidence))
          : 0.85;

      const amount =
        typeof parsed.amount === 'number' && Number.isFinite(parsed.amount) && parsed.amount > 0
          ? Math.round(parsed.amount * 100) / 100
          : null;

      const validTypes = new Set(['CREDIT', 'PAYMENT', 'CORRECTION']);
      const transactionType =
        typeof parsed.transactionType === 'string' && validTypes.has(parsed.transactionType)
          ? parsed.transactionType
          : null;

      const matchedCustomerIds = Array.isArray(parsed.matchedCustomerIds)
        ? parsed.matchedCustomerIds.filter((id): id is string => typeof id === 'string')
        : [];

      const missingFields = Array.isArray(parsed.missingFields)
        ? parsed.missingFields.filter((f): f is string => typeof f === 'string')
        : [];

      res.json({
        intent,
        detectedLanguage,
        detectionConfidence,
        isMixedLanguage: Boolean(parsed.isMixedLanguage),
        customerName: typeof parsed.customerName === 'string' ? parsed.customerName.trim() : null,
        customerPhone:
          typeof parsed.customerPhone === 'string' && parsed.customerPhone.trim()
            ? parsed.customerPhone.trim()
            : null,
        matchedCustomerIds,
        amount,
        transactionType,
        productDescription:
          typeof parsed.productDescription === 'string' ? parsed.productDescription.trim() : null,
        transactionDate:
          typeof parsed.transactionDate === 'string' ? parsed.transactionDate.trim() : null,
        notes: typeof parsed.notes === 'string' ? parsed.notes.trim() : null,
        suggestedNoteTitle:
          typeof parsed.suggestedNoteTitle === 'string' ? parsed.suggestedNoteTitle.trim() : null,
        suggestedNoteContent:
          typeof parsed.suggestedNoteContent === 'string' ? parsed.suggestedNoteContent.trim() : null,
        missingFields,
        clarificationQuestion:
          typeof parsed.clarificationQuestion === 'string' ? parsed.clarificationQuestion.trim() : null,
        confirmationPrompt:
          typeof parsed.confirmationPrompt === 'string' ? parsed.confirmationPrompt.trim() : null,
        assistantMessage:
          typeof parsed.assistantMessage === 'string' ? parsed.assistantMessage.trim() : null,
        confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0.8,
        rawTranscript: transcript,
      });
    } catch (err) {
      const mapped = mapGeminiErrorResponse(err, 'Unable to reach AI command processor');
      console.error('[api/ai/parse-command] error:', mapped.error);
      res.status(mapped.status).json({
        code: mapped.code,
        error: mapped.error,
      });
    }
  });

  app.post('/api/ai/tts', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          code: 'GEMINI_NOT_CONFIGURED',
          error: 'Gemini TTS is unavailable without GEMINI_API_KEY.',
        });
        return;
      }

      const body = req.body as {
        text?: unknown;
        language?: unknown;
        voiceName?: unknown;
        conversationStyle?: unknown;
      };
      const text = typeof body?.text === 'string' ? body.text.trim() : '';
      if (!text || text.length > 600) {
        res.status(400).json({ code: 'INVALID_TEXT', error: 'Text for speech is required.' });
        return;
      }

      const language =
        body.language === 'ta-IN' || body.language === 'hi-IN' || body.language === 'en-IN'
          ? body.language
          : 'en-IN';
      const voiceName =
        typeof body.voiceName === 'string' && VALID_VOICES.has(body.voiceName)
          ? body.voiceName
          : 'Kore';

      const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
      const ttsAlphaClient = new GoogleGenAI({
        apiKey,
        apiVersion: 'v1alpha',
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      let response;
      try {
        response = await retryWithBackoff(() =>
          ttsAlphaClient.models.generateContent({
            model: 'gemini-3.8-flash-lite-tts',
            contents: [
              {
                role: 'user',
                parts: [{ text }],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
            },
          })
        );
      } catch (alphaErr) {
        const msg = alphaErr instanceof Error ? alphaErr.message : String(alphaErr);
        if (msg.includes('400') || msg.includes('INVALID_ARGUMENT') || msg.includes('Cannot find field')) {
          response = await retryWithBackoff(() =>
            ai.models.generateContent({
              model: 'gemini-3.8-flash-lite-tts',
              contents: [{ role: 'user', parts: [{ text }] }],
              config: {
                responseModalities: ['AUDIO'],
              },
            })
          );
        } else {
          throw alphaErr;
        }
      }

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ code: 'TTS_EMPTY', error: 'Speech audio was not generated.' });
        return;
      }

      res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
    } catch (err) {
      const mapped = mapGeminiErrorResponse(err, 'Could not generate spoken audio');
      console.error('[api/ai/tts] error:', mapped.error);
      res.status(mapped.status).json({ code: mapped.code, error: mapped.error });
    }
  });

  app.post('/api/ai/insights', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          code: 'GEMINI_NOT_CONFIGURED',
          error: 'Gemini AI insights are unavailable without GEMINI_API_KEY.',
        });
        return;
      }

      const body = req.body as {
        language?: unknown;
        shopName?: unknown;
        currency?: unknown;
        totalOutstanding?: unknown;
        todayCredit?: unknown;
        todayPayments?: unknown;
        monthCredit?: unknown;
        monthPayments?: unknown;
        pendingRemindersCount?: unknown;
        topDebtors?: unknown;
      };

      const language =
        body.language === 'ta-IN' || body.language === 'hi-IN' || body.language === 'en-IN'
          ? body.language
          : 'en-IN';
      const shopName = typeof body.shopName === 'string' && body.shopName.trim() ? body.shopName.trim() : 'your shop';
      const currency = typeof body.currency === 'string' ? body.currency : 'INR';
      const totalOutstanding = Number(body.totalOutstanding) || 0;
      const todayCredit = Number(body.todayCredit) || 0;
      const todayPayments = Number(body.todayPayments) || 0;
      const monthCredit = Number(body.monthCredit) || 0;
      const monthPayments = Number(body.monthPayments) || 0;
      const pendingRemindersCount = Number(body.pendingRemindersCount) || 0;
      const topDebtors = Array.isArray(body.topDebtors)
        ? body.topDebtors
            .slice(0, 5)
            .map((d: { name?: unknown; outstandingBalance?: unknown }) =>
              `${String(d.name ?? 'Customer')}: ${Number(d.outstandingBalance) || 0}`
            )
            .join(', ')
        : 'None';

      const langInstruction =
        language === 'ta-IN'
          ? 'Write strictly in natural Tamil script (தமிழ்).'
          : language === 'hi-IN'
            ? 'Write strictly in natural Hindi Devanagari script (हिन्दी).'
            : 'Write in clear, concise Indian English.';

      const response = await retryWithBackoff(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Analyze these real ledger figures for "${shopName}" (${currency}):
- Total Outstanding Credit: ${totalOutstanding}
- Today Credit Given: ${todayCredit}
- Today Payments Collected: ${todayPayments}
- This Month Credit: ${monthCredit}
- This Month Payments: ${monthPayments}
- Pending Payment Reminders: ${pendingRemindersCount}
- Top Pending Customers: ${topDebtors || 'None'}

Give a crisp 1-line summaryHeadline and exactly 3 concise, practical insights strictly grounded in these numbers. Do not invent any names or numbers. ${langInstruction}`,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                summaryHeadline: { type: Type.STRING },
                insights: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: ['summaryHeadline', 'insights'],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        summaryHeadline?: string;
        insights?: string[];
      };
      res.json({
        summaryHeadline: parsed.summaryHeadline || '',
        insights: Array.isArray(parsed.insights) ? parsed.insights.slice(0, 4) : [],
        language,
      });
    } catch (err) {
      const mapped = mapGeminiErrorResponse(err, 'Could not generate AI insights');
      console.error('[api/ai/insights] error:', mapped.error);
      res.status(mapped.status).json({ code: mapped.code, error: mapped.error });
    }
  });

  if (isProduction) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    app.use('*', async (req, res, next) => {
      if (req.originalUrl.startsWith('/api/')) {
        next();
        return;
      }
      try {
        const indexPath = path.resolve(__dirname, 'index.html');
        const template = fs.readFileSync(indexPath, 'utf-8');
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (e) {
        next(e);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Dukaan Dost AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
