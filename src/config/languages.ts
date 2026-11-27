import type { AppLanguage } from '../types/ledger';

export interface LanguageConfig {
  code: AppLanguage;
  shortLabel: string;
  nativeName: string;
  englishName: string;
  speechLocale: string;
  greeting: string;
  timeGreetings: {
    morning: string;
    afternoon: string;
    evening: string;
  };
  voiceHeadline: string;
  voiceSubhead: string;
  listening: string;
  processing: string;
  speaking: string;
  saving: string;
  heardLabel: string;
  detectedLabel: string;
  mixedSpeechHint: string;
  typeFallbackPlaceholder: string;
  samplePrompts: string[];
  voicePreviewSample: string;
  buttons: {
    confirm: string;
    cancel: string;
    edit: string;
    stop: string;
    send: string;
    speakAgain: string;
    startOver: string;
    done: string;
    retryMic: string;
    back: string;
    addCustomer: string;
    saveNote: string;
  };
  messages: {
    unclear: string;
    lowConfidenceLanguage: string;
    cancelled: string;
    missingCustomerName: string;
    ttsUnavailableWarning: string;
    micPermissionTitle: string;
    micPermissionBody: string;
    savedOffline: string;
    noDebtors: string;
    confirmTitle: string;
    creditTypeLabel: string;
    paymentTypeLabel: string;
    newBalanceLabel: string;
    noteSaved: string;
  };
}

export const LANGUAGE_CONFIGS: Record<AppLanguage, LanguageConfig> = {
  'en-IN': {
    code: 'en-IN',
    shortLabel: 'EN',
    nativeName: 'English',
    englishName: 'English (India)',
    speechLocale: 'en-IN',
    greeting: 'Welcome back',
    timeGreetings: {
      morning: 'Good morning',
      afternoon: 'Good afternoon',
      evening: 'Good evening',
    },
    voiceHeadline: 'Speak naturally — Tamil, Hindi, or English',
    voiceSubhead: 'Tap the microphone to record credit, payments, customers, or quick notes.',
    listening: 'Listening to you...',
    processing: 'Understanding language & details...',
    speaking: 'Speaking reply...',
    saving: 'Saving to your shop ledger...',
    heardLabel: 'Transcribed speech',
    detectedLabel: 'Detected language',
    mixedSpeechHint: 'Mixed speech detected',
    typeFallbackPlaceholder: 'Or type a command, e.g. "Add 200 rupees credit for Ravi"',
    samplePrompts: [
      'Add a new customer Suresh, phone 9876543210',
      'Add 200 rupees credit for Ravi',
      'Ravi paid me 500 rupees',
    ],
    voicePreviewSample: 'Good morning! I am ready to manage your shop ledger and customer balances.',
    buttons: {
      confirm: 'Confirm & Save',
      cancel: 'Cancel',
      edit: 'Edit',
      stop: 'Stop',
      send: 'Send',
      speakAgain: 'Speak Again',
      startOver: 'Start over',
      done: 'Done',
      retryMic: 'Retry Microphone',
      back: 'Back',
      addCustomer: 'Add Customer',
      saveNote: 'Save to Scratchpad',
    },
    messages: {
      unclear: "Sorry, I couldn't understand clearly. Please try speaking again.",
      lowConfidenceLanguage:
        'I was not fully sure which language you spoke. Please select Tamil, Hindi, or English above and repeat.',
      cancelled: 'Action cancelled. No changes were saved.',
      missingCustomerName: "Please tell me the customer's name.",
      ttsUnavailableWarning: 'Using device voice fallback because neural audio is temporarily unavailable.',
      micPermissionTitle: 'Microphone Permission Needed',
      micPermissionBody:
        'Microphone access was denied. Allow microphone access in browser settings or type your command below.',
      savedOffline: 'Saved locally. Will sync automatically when internet returns.',
      noDebtors: 'Great news! No customers currently have pending balances.',
      confirmTitle: 'Review before saving',
      creditTypeLabel: 'Credit Given',
      paymentTypeLabel: 'Repayment',
      newBalanceLabel: 'New Balance',
      noteSaved: 'Note saved to your Scratchpad.',
    },
  },
  'ta-IN': {
    code: 'ta-IN',
    shortLabel: 'தமிழ்',
    nativeName: 'தமிழ்',
    englishName: 'Tamil (India)',
    speechLocale: 'ta-IN',
    greeting: 'வணக்கம்! நல்வரவு',
    timeGreetings: {
      morning: 'காலை வணக்கம்',
      afternoon: 'மதிய வணக்கம்',
      evening: 'மாலை வணக்கம்',
    },
    voiceHeadline: 'இயல்பாகப் பேசுங்கள் — தமிழ், ஹிந்தி அல்லது ஆங்கிலம்',
    voiceSubhead: 'கடன், வரவு, வாடிக்கையாளர் அல்லது குறிப்புகளைப் பேச மைக்கை அழுத்தவும்.',
    listening: 'கேட்கிறேன்...',
    processing: 'மொழி மற்றும் விவரங்களைப் புரிந்துகொள்கிறேன்...',
    speaking: 'பதில் கூறுகிறேன்...',
    saving: 'கடை கணக்கில் சேமிக்கிறேன்...',
    heardLabel: 'நீங்கள் பேசியது',
    detectedLabel: 'கண்டறிந்த மொழி',
    mixedSpeechHint: 'கலப்பு மொழி (Tanglish)',
    typeFallbackPlaceholder: 'அல்லது தட்டச்சு செய்யவும்: "ரவி 200 ரூபாய் கடன் வாங்கினார்"',
    samplePrompts: [
      'புதிய வாடிக்கையாளர் சுரேஷ், போன் 9876543210 சேர்க்கவும்',
      'ரவி 200 ரூபாய் கடன் வாங்கினார்',
      'ரவி 500 ரூபாய் திருப்பி கொடுத்தார்',
    ],
    voicePreviewSample: 'வணக்கம்! உங்கள் கடை கணக்குகளையும் வாடிக்கையாளர் நிலுவையையும் நிர்வகிக்க நான் தயாராக உள்ளேன்.',
    buttons: {
      confirm: 'உறுதி செய்து சேமி',
      cancel: 'ரத்து செய்',
      edit: 'திருத்து',
      stop: 'நிறுத்து',
      send: 'அனுப்பு',
      speakAgain: 'மீண்டும் பேசவும்',
      startOver: 'மீண்டும் தொடங்கு',
      done: 'முடிந்தது',
      retryMic: 'மைக்கை மீண்டும் முயற்சி',
      back: 'பின்செல்',
      addCustomer: 'வாடிக்கையாளரைச் சேர்',
      saveNote: 'குறிப்பில் சேமி',
    },
    messages: {
      unclear: 'மன்னிக்கவும், தெளிவாகப் புரியவில்லை. தயவுசெய்து மீண்டும் பேசவும்.',
      lowConfidenceLanguage:
        'நீங்கள் பேசிய மொழியை உறுதியாகக் கண்டறிய முடியவில்லை. மேலே தமிழ், ஹிந்தி அல்லது ஆங்கிலத்தைத் தேர்ந்தெடுத்து மீண்டும் கூறவும்.',
      cancelled: 'சரி, செயல் ரத்து செய்யப்பட்டது. எந்த மாற்றமும் சேமிக்கப்படவில்லை.',
      missingCustomerName: 'வாடிக்கையாளரின் பெயரைக் கூறவும்.',
      ttsUnavailableWarning: 'சாதனத்தின் குரல் மூலம் பதில் வாசிக்கப்படுகிறது.',
      micPermissionTitle: 'மைக்ரோஃபோன் அனுமதி தேவை',
      micPermissionBody:
        'மைக்ரோஃபோன் அனுமதி மறுக்கப்பட்டது. உலாவி அமைப்பில் அனுமதி வழங்கவும் அல்லது கீழே தட்டச்சு செய்யவும்.',
      savedOffline: 'இணையம் இல்லை. உங்கள் சாதனத்தில் பாதுகாப்பாக சேமிக்கப்பட்டது.',
      noDebtors: 'நல்ல செய்தி! தற்போது எந்த வாடிக்கையாளருக்கும் நிலுவைத் தொகை இல்லை.',
      confirmTitle: 'சேமிக்கும் முன் சரிபார்க்கவும்',
      creditTypeLabel: 'கடன்',
      paymentTypeLabel: 'திருப்பி செலுத்தல்',
      newBalanceLabel: 'புதிய நிலுவை',
      noteSaved: 'குறிப்பு வெற்றிகரமாக சேமிக்கப்பட்டது.',
    },
  },
  'hi-IN': {
    code: 'hi-IN',
    shortLabel: 'हिन्दी',
    nativeName: 'हिन्दी',
    englishName: 'Hindi (India)',
    speechLocale: 'hi-IN',
    greeting: 'नमस्ते! स्वागत है',
    timeGreetings: {
      morning: 'सुप्रभात',
      afternoon: 'नमस्ते',
      evening: 'शुभ संध्या',
    },
    voiceHeadline: 'आराम से बोलें — हिन्दी, तमिल या अंग्रेज़ी',
    voiceSubhead: 'उधार, भुगतान, नया ग्राहक या नोट जोड़ने के लिए माइक दबाएँ।',
    listening: 'सुन रहा हूँ...',
    processing: 'भाषा और जानकारी समझ रहा हूँ...',
    speaking: 'जवाब बोल रहा हूँ...',
    saving: 'खाते में सहेजा जा रहा है...',
    heardLabel: 'सुनी गई बात',
    detectedLabel: 'पहचानी गई भाषा',
    mixedSpeechHint: 'मिश्रित भाषा (Hinglish)',
    typeFallbackPlaceholder: 'या यहाँ लिखें: "रवि के नाम पर 200 रुपये उधार जोड़ो"',
    samplePrompts: [
      'नया ग्राहक सुरेश, नंबर 9876543210 जोड़ो',
      'रवि के नाम पर 200 रुपये उधार जोड़ो',
      'रवि ने 500 रुपये वापस दिए',
    ],
    voicePreviewSample: 'नमस्ते! मैं आपके दुकान के खाते और ग्राहकों का हिसाब संभालने के लिए तैयार हूँ।',
    buttons: {
      confirm: 'पुष्टि करके सहेजें',
      cancel: 'रद्द करें',
      edit: 'बदलें',
      stop: 'रोकें',
      send: 'भेजें',
      speakAgain: 'फिर से बोलें',
      startOver: 'नया शुरू करें',
      done: 'ठीक है',
      retryMic: 'माइक फिर से आज़माएँ',
      back: 'वापस',
      addCustomer: 'ग्राहक जोड़ें',
      saveNote: 'नोट्स में सहेजें',
    },
    messages: {
      unclear: 'माफ़ कीजिए, मैं साफ़ समझ नहीं पाया। कृपया फिर से बोलें।',
      lowConfidenceLanguage:
        'आपकी बोली गई भाषा स्पष्ट नहीं थी। कृपया ऊपर तमिल, हिन्दी या अंग्रेज़ी चुनकर दोबारा बोलें।',
      cancelled: 'ठीक है, यह कार्रवाई रद्द कर दी गई है। कोई बदलाव सहेजा नहीं गया।',
      missingCustomerName: 'कृपया ग्राहक का नाम बताएं।',
      ttsUnavailableWarning: 'डिवाइस की वैकल्पिक आवाज़ का उपयोग किया जा रहा है।',
      micPermissionTitle: 'माइक्रोफ़ोन अनुमति आवश्यक है',
      micPermissionBody:
        'माइक्रोफ़ोन की अनुमति नहीं मिली। ब्राउज़र सेटिंग में अनुमति दें या नीचे टाइप करें।',
      savedOffline: 'इंटरनेट उपलब्ध नहीं है। यह एंट्री डिवाइस में सुरक्षित सहेजी गई है।',
      noDebtors: 'अच्छी खबर! अभी किसी भी ग्राहक का कोई बकाया नहीं है।',
      confirmTitle: 'सहेजने से पहले जांचें',
      creditTypeLabel: 'उधार',
      paymentTypeLabel: 'भुगतान प्राप्त',
      newBalanceLabel: 'नया बकाया',
      noteSaved: 'नोट आपके स्क्रैचपैड में सहेज लिया गया है।',
    },
  },
};

export function getTimeOfDayGreeting(language: AppLanguage, now: Date = new Date()): string {
  const hour = now.getHours();
  const greetings = LANGUAGE_CONFIGS[language].timeGreetings;
  if (hour < 12) return greetings.morning;
  if (hour < 17) return greetings.afternoon;
  return greetings.evening;
}

export function getLocalizedTemplate(
  language: AppLanguage,
  key:
    | 'customerAdded'
    | 'customerAlreadyExists'
    | 'creditConfirm'
    | 'paymentConfirm'
    | 'creditSaved'
    | 'paymentSaved'
    | 'missingAmountCredit'
    | 'missingAmountPayment'
    | 'balanceResult'
    | 'debtorsSummary'
    | 'dailySummary',
  params: {
    name?: string;
    amount?: string;
    balance?: string;
    count?: number;
    todayCredit?: string;
    todayPayments?: string;
  } = {}
): string {
  const name = params.name ?? '';
  const amount = params.amount ?? '';
  const balance = params.balance ?? '';
  const count = params.count ?? 0;
  const todayCredit = params.todayCredit ?? '';
  const todayPayments = params.todayPayments ?? '';

  if (language === 'ta-IN') {
    switch (key) {
      case 'customerAdded':
        return `${name} வெற்றிகரமாக வாடிக்கையாளராக சேர்க்கப்பட்டார்.`;
      case 'customerAlreadyExists':
        return `${name} ஏற்கனவே உங்கள் வாடிக்கையாளர் பட்டியலில் பதிவு செய்யப்பட்டுள்ளார்.`;
      case 'creditConfirm':
        return `${name} ${amount} கடன் வாங்கியுள்ளார். இதை பதிவு செய்யலாமா?`;
      case 'paymentConfirm':
        return `${name} ${amount} திருப்பிச் செலுத்தியுள்ளார். இதை பதிவு செய்யலாமா?`;
      case 'creditSaved':
        return `சரியாக பதிவு செய்யப்பட்டது. ${name}ன் நிலுவைத் தொகை ${balance}.`;
      case 'paymentSaved':
        return `சரியாக பதிவு செய்யப்பட்டது. ${name} ${amount} செலுத்தினார். மீதி நிலுவைத் தொகை ${balance}.`;
      case 'missingAmountCredit':
        return `${name ? name + 'க்கு ' : ''}எவ்வளவு ரூபாய் கடன் சேர்க்க வேண்டும்?`;
      case 'missingAmountPayment':
        return `${name ? name + ' ' : ''}எவ்வளவு ரூபாய் செலுத்தினார்?`;
      case 'balanceResult':
        return `${name} செலுத்த வேண்டிய நிலுவைத் தொகை ${balance}.`;
      case 'debtorsSummary':
        return `${count} வாடிக்கையாளர்கள் மொத்தம் ${balance} தர வேண்டும்.`;
      case 'dailySummary':
        return `இன்று கொடுத்த கடன் ${todayCredit}, வசூலித்த தொகை ${todayPayments}.`;
    }
  }

  if (language === 'hi-IN') {
    switch (key) {
      case 'customerAdded':
        return `${name} को सफलतापूर्वक ग्राहक के रूप में जोड़ दिया गया है।`;
      case 'customerAlreadyExists':
        return `${name} पहले से ही आपके ग्राहक के रूप में पंजीकृत हैं।`;
      case 'creditConfirm':
        return `${name} के खाते में ${amount} उधार जोड़ें?`;
      case 'paymentConfirm':
        return `${name} ने ${amount} जमा किए। क्या इसे दर्ज करें?`;
      case 'creditSaved':
        return `सफलतापूर्वक दर्ज हो गया। ${name} का कुल बकाया ${balance} है।`;
      case 'paymentSaved':
        return `सफलतापूर्वक दर्ज हो गया। ${name} ने ${amount} जमा किए। शेष बकाया ${balance} है।`;
      case 'missingAmountCredit':
        return `${name ? name + ' के लिए ' : ''}कितने रुपये उधार जोड़ने हैं?`;
      case 'missingAmountPayment':
        return `${name ? name + ' ने ' : ''}कितने रुपये वापस दिए?`;
      case 'balanceResult':
        return `${name} का कुल बकाया ${balance} है।`;
      case 'debtorsSummary':
        return `${count} ग्राहकों से कुल ${balance} लेना बाकी है।`;
      case 'dailySummary':
        return `आज दिया गया उधार ${todayCredit} है और आज प्राप्त भुगतान ${todayPayments} है।`;
    }
  }

  switch (key) {
    case 'customerAdded':
      return `${name} has been successfully added as a customer.`;
    case 'customerAlreadyExists':
      return `${name} is already registered as a customer.`;
    case 'creditConfirm':
      return `Add ${amount} credit for ${name}?`;
    case 'paymentConfirm':
      return `Record ${amount} payment from ${name}?`;
    case 'creditSaved':
      return `Done! ${amount} credit saved. ${name}'s outstanding balance is ${balance}.`;
    case 'paymentSaved':
      return `Done! ${amount} payment from ${name} saved. Remaining balance is ${balance}.`;
    case 'missingAmountCredit':
      return `How much credit should I add${name ? ` for ${name}` : ''}?`;
    case 'missingAmountPayment':
      return `How much payment did ${name || 'the customer'} make?`;
    case 'balanceResult':
      return `${name} has an outstanding balance of ${balance}.`;
    case 'debtorsSummary':
      return `${count} customers owe a total of ${balance}.`;
    case 'dailySummary':
      return `Today's credit given is ${todayCredit}, and payments collected are ${todayPayments}.`;
  }
}
