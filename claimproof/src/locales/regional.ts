/* SABOOT Suite — Regional Indian Language Overlay Packs (needs-review).
 * Provides core packing-station strings for major Indian e-commerce hubs:
 * Gujarati (Surat), Marathi (Mumbai/Pune), Tamil (Tiruppur/Chennai),
 * Telugu (Hyderabad), and Bengali (Kolkata).
 * Untranslated keys fall back cleanly to English.
 */

export type RegionalLocaleCode = 'gu' | 'mr' | 'ta' | 'te' | 'bn';

export interface RegionalPackMeta {
  code: RegionalLocaleCode;
  label: string;
  nativeName: string;
  status: 'needs-review';
  strings: Record<string, string>;
}

export const REGIONAL_PACKS: Record<RegionalLocaleCode, RegionalPackMeta> = {
  gu: {
    code: 'gu',
    label: 'Gujarati',
    nativeName: 'ગુજરાતી',
    status: 'needs-review',
    strings: {
      'nav.overview': 'ઓવરવ્યૂ',
      'nav.labels': 'સ્માર્ટ લેબલ્સ',
      'nav.recorder': 'પેકિંગ અને અનબોક્સિંગ',
      'nav.claims': 'ક્લેમ રડાર',
      'nav.vault': 'સબૂત વોલ્ટ',
      'nav.verify': 'પ્રૂફ ચકાસો',
      'commands.toolbarButton': 'કમાન્ડ શીટ',
      'captureDetails.title': 'પુરાવા વિગતો',
      'captureDetails.weightLabel': 'પાર્સલ વજન (ગ્રામ)',
      'common.save': 'સાચવો',
      'common.cancel': 'રદ કરો'
    }
  },
  mr: {
    code: 'mr',
    label: 'Marathi',
    nativeName: 'मराठी',
    status: 'needs-review',
    strings: {
      'nav.overview': 'आढावा',
      'nav.labels': 'स्मार्ट लेबल्स',
      'nav.recorder': 'पॅकिंग व अनबॉक्सिंग',
      'nav.claims': 'क्लेम रडार',
      'nav.vault': 'पुरावा व्हॉल्ट',
      'nav.verify': 'पुरावा तपासा',
      'commands.toolbarButton': 'कमांड शीट',
      'captureDetails.title': 'पुरावा तपशील',
      'captureDetails.weightLabel': 'पार्सल वजन (ग्रॅम)',
      'common.save': 'जतन करा',
      'common.cancel': 'रद्द करा'
    }
  },
  ta: {
    code: 'ta',
    label: 'Tamil',
    nativeName: 'தமிழ்',
    status: 'needs-review',
    strings: {
      'nav.overview': 'மேலோட்டம்',
      'nav.labels': 'ஸ்மார்ட் லேபிள்கள்',
      'nav.recorder': 'பேக்கிங் & அன்பாக்சிங்',
      'nav.claims': 'கிளெய்ம் ரேடார்',
      'nav.vault': 'ஆதார வால்ட்',
      'nav.verify': 'சான்று சரிபார்க்க',
      'commands.toolbarButton': 'கட்டளை தாள்',
      'captureDetails.title': 'ஆதார விவரங்கள்',
      'captureDetails.weightLabel': 'பார்சல் எடை (கிராம்)',
      'common.save': 'சேமி',
      'common.cancel': 'ரத்து செய்'
    }
  },
  te: {
    code: 'te',
    label: 'Telugu',
    nativeName: 'తెలుగు',
    status: 'needs-review',
    strings: {
      'nav.overview': 'అవలోకనం',
      'nav.labels': 'స్మార్ట్ లేబుల్స్',
      'nav.recorder': 'ప్యాకింగ్ & అన్‌బాక్సింగ్',
      'nav.claims': 'క్లెయిమ్ రాడార్',
      'nav.vault': 'సాక్ష్య వాల్ట్',
      'nav.verify': 'ఆధారం తనిఖీ',
      'commands.toolbarButton': 'కమాండ్ షీట్',
      'captureDetails.title': 'సాక్ష్య వివరాలు',
      'captureDetails.weightLabel': 'పార్శిల్ బరువు (గ్రాములు)',
      'common.save': 'సేవ్ చేయండి',
      'common.cancel': 'రద్దు చేయండి'
    }
  },
  bn: {
    code: 'bn',
    label: 'Bengali',
    nativeName: 'বাংলা',
    status: 'needs-review',
    strings: {
      'nav.overview': 'সারসংক্ষেপ',
      'nav.labels': 'স্মার্ট লেবেল',
      'nav.recorder': 'প্যাকিং ও আনবক্সিং',
      'nav.claims': 'ক্লেম রাডার',
      'nav.vault': 'প্রমাণ ভল্ট',
      'nav.verify': 'প্রমাণ যাচাই',
      'commands.toolbarButton': 'কমান্ড শিট',
      'captureDetails.title': 'প্রমাণ বিবরণ',
      'captureDetails.weightLabel': 'পার্সেল ওজন (গ্রাম)',
      'common.save': 'সংরক্ষণ',
      'common.cancel': 'বাতিল'
    }
  }
};

export function lookupRegionalString(code: RegionalLocaleCode, key: string): string | undefined {
  return REGIONAL_PACKS[code]?.strings[key];
}
