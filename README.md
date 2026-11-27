# Dukaan Dost AI

A multilingual, voice-first business and *udhaar* (credit) ledger assistant designed for Indian small shopkeepers, kirana stores, and local merchants.

**"Just speak. Your business gets managed."**

## Features

- **Multilingual Voice Assistant**: Supports Tamil (`ta-IN`), Hindi (`hi-IN`), and Indian English (`en-IN`), including mixed-language speech (Tanglish / Hinglish).
- **Safe Transaction Workflow**: Implements `IDLE -> LISTENING -> PROCESSING -> CONFIRMATION -> SAVING -> SUCCESS` with explicit user confirmation before any balance change.
- **Edge-Case Safeguards**: Detects unknown customers, multiple matching names, missing amounts, duplicate entries within 5 minutes, and negative-balance overpayments.
- **Full Ledger Management**: Customer profiles, chronological transaction history, auditable transaction reversals, payment reminders, and live daily/weekly/monthly analytics.
- **Persistent Storage + Cloud Readiness**: Reliable local storage out of the box, isolated behind `ILedgerRepository` with a Supabase adapter (`src/services/storage/SupabaseLedgerRepository.ts`).
- **Web PWA & Android Capacitor**: Installable Progressive Web App with offline caching, plus Capacitor Android packaging (`com.dukaandost.ai`).

## Quick Start (Web & Full-Stack Server)

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables (copy `.env.example` to `.env`):
   ```bash
   GEMINI_API_KEY=your_gemini_api_key
   ```
   *(In Google AI Studio Build, `GEMINI_API_KEY` is injected automatically from Secrets.)*
3. Run the development server on port `3000`:
   ```bash
   npm run dev
   ```
4. Build for production:
   ```bash
   npm run build
   npm start
   ```

## Android APK Packaging (Capacitor)

The project is configured for Android under package ID **`com.dukaandost.ai`** with native speech recognition (`@capacitor-community/speech-recognition`), status bar, splash screen, and microphone permissions.

1. Build the web bundle and sync Android assets:
   ```bash
   npm run cap:sync
   ```
2. Open the Android project in Android Studio:
   ```bash
   npx cap open android
   ```
3. Build a debug or signed release APK inside Android Studio (`Build -> Build Bundle(s) / APK(s) -> Build APK(s)`), or via Gradle:
   ```bash
   cd android && ./gradlew assembleDebug
   ```
   > **Note on Server AI Endpoints for Standalone APK**: When running as a standalone offline APK outside a hosted web origin, configure your hosted server URL or ensure the device points to your deployed Dukaan Dost AI backend for `/api/ai/*` endpoints.

## Docker Deployment

```bash
docker build -t dukaan-dost-ai .
docker run -p 3000:3000 -e GEMINI_API_KEY=your_key dukaan-dost-ai
```
