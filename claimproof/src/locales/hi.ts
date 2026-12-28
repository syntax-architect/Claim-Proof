/**
 * Hindi (हिन्दी) dictionary for SABOOT Suite.
 * Typed against `I18nKey` from `en.ts` to ensure exact 1:1 key parity at compile time.
 */

import type { I18nKey } from './en';

export const hi: Record<I18nKey, string> = {
  // ==========================================
  // Common Actions & Generic UI
  // ==========================================
  'common.close': 'बंद करें',
  'common.cancel': 'रद्द करें',
  'common.save': 'सहेजें',
  'common.saved': 'सफलतापूर्वक सहेजा गया',
  'common.copy': 'कॉपी करें',
  'common.copied': 'क्लिपबोर्ड पर कॉपी किया गया',
  'common.download': 'डाउनलोड करें',
  'common.create': 'बनाएं',
  'common.delete': 'हटाएं',
  'common.edit': 'संपादित करें',
  'common.retry': 'पुनः प्रयास करें',
  'common.openFolder': 'फ़ोल्डर खोलें',
  'common.refresh': 'ताज़ा करें',
  'common.back': 'वापस',
  'common.next': 'आगे',
  'common.done': 'पूर्ण',
  'common.confirm': 'पुष्टि करें',
  'common.view': 'देखें',
  'common.open': 'खोलें',
  'common.status': 'स्थिति',
  'common.date': 'तारीख',
  'common.actions': 'कार्रवाई',
  'common.filter': 'फ़िल्टर करें',
  'common.clear': 'साफ़ करें',
  'common.all': 'सभी',
  'common.loading': 'लोड हो रहा है…',
  'common.unverified': 'असत्यापित',
  'common.unverifiedBadge': 'असत्यापित - अपने सेलर पैनल में जांचें',
  'common.enabled': 'सक्रिय',
  'common.disabled': 'निष्क्रिय',
  'common.search': 'खोजें',
  'common.active': 'सक्रिय',
  'common.inactive': 'निष्क्रिय',
  'common.select': 'चुनें',

  // ==========================================
  // Navigation & Shell
  // ==========================================
  'nav.overview': 'अवलोकन',
  'nav.labels': 'स्मार्ट लेबल्स',
  'nav.recorder': 'पैकिंग और अनबॉक्सिंग',
  'nav.claims': 'क्लेम रडार',
  'nav.money': 'मनी लेजर',
  'nav.vault': 'सबूत वॉल्ट',
  'nav.verify': 'प्रूफ सत्यापित करें',
  'nav.pricing': 'मूल्य निर्धारण',
  'nav.settings': 'सेटिंग्स',
  'nav.privacy': 'गोपनीयता नीति',
  'nav.terms': 'सेवा की शर्तें',
  'nav.refund': 'रिफंड नीति',
  'nav.support': 'सहायता',
  'nav.brandSubtitle': 'विक्रेताओं के लिए डिजिटल सबूत स्टेशन',

  // ==========================================
  // TopBar
  // ==========================================
  'topbar.searchPlaceholder': 'सबूत और क्लेम खोजें (Ctrl+K)',
  'topbar.searchTooltip': 'सबूत और क्लेम खोजें (Ctrl+K)',
  'topbar.search': 'खोजें',
  'topbar.themeDark': 'लाइट मोड चालू करें',
  'topbar.themeLight': 'डार्क मोड चालू करें',
  'topbar.langToggle': 'भाषा बदलें (English / हिन्दी)',
  'topbar.labelsToday': 'आज के लेबल्स',
  'topbar.videosToday': 'आज के वीडियो',
  'topbar.vaultConnected': 'वॉल्ट',
  'topbar.vaultDownloads': 'डाउनलोड',
  'topbar.vaultOff': 'वॉल्ट बंद',
  'topbar.planFree': 'निःशुल्क',
  'topbar.planStarter': 'स्टार्टर',
  'topbar.planPro': 'प्रो',
  'topbar.planWarehouse': 'वेयरहाउस',
  'topbar.demoBadge': 'डेमो',

  // ==========================================
  // Sidebar
  // ==========================================
  'sidebar.vaultConnected': 'हार्ड ड्राइव वॉल्ट सक्रिय है',
  'sidebar.vaultDisconnected': 'वॉल्ट डिस्कनेक्ट है (ब्राउज़र डाउनलोड पर निर्भर)',
  'sidebar.keyboardShortcuts': 'कीबोर्ड शॉर्टकट',
  'sidebar.collapse': 'साइडबार समेटें',
  'sidebar.expand': 'साइडबार फैलाएं',

  // ==========================================
  // Footer
  // ==========================================
  'footer.zeroCloudNotice':
    'लोकल-फ़र्स्ट और ज़ीरो-क्लाउड: वीडियो, फ़ोटो, लेबल और ग्राहक डेटा कभी भी आपके कंप्यूटर से बाहर नहीं जाते।',
  'footer.privacy': 'गोपनीयता नीति',
  'footer.terms': 'सेवा की शर्तें',
  'footer.refund': 'रिफंड नीति',
  'footer.support': 'सहायता और डायग्नोस्टिक्स',
  'footer.rights': 'सर्वाधिकार सुरक्षित।',
  'footer.madeForSellers': 'भारतीय ई-कॉमर्स मार्केटप्लेस विक्रेताओं के लिए निर्मित।',

  // ==========================================
  // Overview Dashboard
  // ==========================================
  'overview.heading': 'संचालन एवं साक्ष्य स्टेशन',
  'overview.subheading':
    'लोकल-फ़र्स्ट बारकोड सत्यापन, अनकट पैकिंग वीडियो और IST में मार्केटप्लेस विवाद समाधान।',
  'overview.statLabelsTitle': 'प्रोसेस किए गए लेबल्स',
  'overview.statLabelsSub': 'क्रॉप किए गए और प्रिंट हेतु तैयार',
  'overview.statRecordingsTitle': 'साक्ष्य रिकॉर्डिंग्स',
  'overview.statRecordingsSub': 'अनकट डिस्पैच और रिटर्न वीडियो',
  'overview.statClaimsTitle': 'सक्रिय विवाद',
  'overview.statClaimsSub': 'मार्केटप्लेस समय-सीमा के भीतर ट्रैक किए गए',
  'overview.statProtectedTitle': 'सुरक्षित साक्ष्य मूल्य',
  'overview.statProtectedSub': 'बचाया गया अनुमानित ऑर्डर मूल्य',
  'overview.quickActions': 'त्वरित कार्रवाइयां',
  'overview.actionCropLabels': 'शिपिंग लेबल्स क्रॉप करें',
  'overview.actionCropSub': 'ऑटो-SKU ओवरले के साथ 4x6 थर्मल लेबल्स निकालें',
  'overview.actionRecordVideo': 'पैकिंग वीडियो रिकॉर्ड करें',
  'overview.actionRecordSub': 'बारकोड स्कैन करें और अनकट वीडियो साक्ष्य रिकॉर्ड करें',
  'overview.actionClaimRadar': 'क्लेम समय-सीमा की समीक्षा करें',
  'overview.actionClaimSub': 'विवाद विंडो जांचें और 1-क्लिक साक्ष्य किट तैयार करें',
  'overview.recentRecordings': 'हाल की साक्ष्य रिकॉर्डिंग्स',
  'overview.noRecordings': 'आज अभी तक कोई वीडियो साक्ष्य रिकॉर्ड नहीं किया गया है।',
  'overview.startFirstRecording':
    'अपने शिपमेंट को सुरक्षित करने के लिए AWB बारकोड स्कैन करें या रिकॉर्डिंग शुरू करें।',

  // ==========================================
  // Smart Labels Workbench
  // ==========================================
  'smartlabel.heading': 'थर्मल शिपिंग लेबल वर्कबेंच',
  'smartlabel.subheading':
    'A4 मार्केटप्लेस PDF बैच को स्वचालित बारकोड स्कैनिंग और आइटम ओवरले के साथ 4x6 थर्मल लेबल्स में क्रॉप करें।',
  'smartlabel.dropzoneTitle': 'मार्केटप्लेस लेबल PDF यहां खींचें और छोड़ें',
  'smartlabel.dropzoneSub':
    'Meesho, Flipkart, Amazon और मल्टी-पेज थोक मैनिफ़ेस्ट (100 पृष्ठों तक) समर्थित हैं',
  'smartlabel.chooseFile': 'PDF फ़ाइल चुनें',
  'smartlabel.processing': 'PDF पृष्ठों का विश्लेषण और बारकोड का पता लगाया जा रहा है…',
  'smartlabel.pageCount': '{count} पृष्ठ लोड किए गए',
  'smartlabel.labelsDetected': '{count} लेबल सफलतापूर्वक क्रॉप किए गए',
  'smartlabel.exportPdf': '4x6 थर्मल PDF निर्यात करें',
  'smartlabel.printDirect': 'थर्मल प्रिंटर पर प्रिंट करें',
  'smartlabel.cropPreset': 'लेबल प्रीसेट',
  'smartlabel.rotate': '90° घुमाएं',
  'smartlabel.clearAll': 'बैच साफ़ करें',
  'smartlabel.emptyTitle': 'कोई शिपिंग लेबल लोड नहीं है',
  'smartlabel.emptySub':
    'उच्च कंट्रास्ट वाले 4x6 थर्मल कटआउट निकालने के लिए कोई मार्केटप्लेस शिपिंग लेबल PDF डालें।',

  // ==========================================
  // Video Recorder Station
  // ==========================================
  'recorder.heading': 'पैकिंग और रिटर्न अनबॉक्सिंग स्टेशन',
  'recorder.subheading':
    'रीयल-टाइम बारकोड पहचान और छेड़छाड़-रोधी IST टाइमस्टैम्प वॉटरमार्क के साथ अनकट 720p/1080p वीडियो साक्ष्य।',
  'recorder.tabDispatch': 'डिस्पैच पैकिंग',
  'recorder.tabReturn': 'रिटर्न अनबॉक्सिंग (RTO / DTO)',
  'recorder.scanPrompt': 'शुरू करने के लिए AWB या ऑर्डर बारकोड स्कैन करें…',
  'recorder.manualAwbPlaceholder': 'ट्रैकिंग नंबर (AWB) दर्ज करें…',
  'recorder.cameraSelect': 'कैमरा स्रोत',
  'recorder.micSelect': 'माइक्रोफ़ोन स्रोत',
  'recorder.resolution': 'रिज़ॉल्यूशन',
  'recorder.startRecording': 'रिकॉर्डिंग शुरू करें',
  'recorder.stopRecording': 'रोकें और साक्ष्य सहेजें',
  'recorder.discardRecording': 'रिकॉर्डिंग रद्द करें',
  'recorder.recordingActive': 'रिकॉर्डिंग जारी है',
  'recorder.recWatermark': 'सबूत अनकट साक्ष्य · IST',
  'recorder.savedSuccess': 'AWB के लिए स्थानीय वॉल्ट में रिकॉर्डिंग सहेजी गई: {awb}',
  'recorder.checklistTitle': 'अनिवार्य सत्यापन चेकलिस्ट',
  'recorder.checklistOuterBox':
    '1. बाहरी पैकेजिंग की स्थिति और कूरियर फ़्लायर सील कैमरे को दिखाई गई',
  'recorder.checklistShippingLabel': '2. AWB ट्रैकिंग बारकोड और रिटर्न शिपिंग लेबल का स्पष्ट दृश्य',
  'recorder.checklistOriginalSeal':
    '3. काटने से पहले ब्रांड/निर्माता की छेड़छाड़-रोधी सील साबुत दिखाई गई',
  'recorder.checklistContents':
    '4. बॉक्स की सभी सामग्री और सहायक उपकरण दिखाते हुए स्पष्ट अनबॉक्सिंग',
  'recorder.checklistWeight': '5. कुल रिटर्न वजन दर्ज करने के लिए उत्पाद को तराजू पर रखा गया',
  'recorder.checklistDamage': '6. गलत/क्षतिग्रस्त/इस्तेमाल किए गए सामान का क्लोज़-अप वीडियो',

  // ==========================================
  // ClaimRadar & Dispute Studio
  // ==========================================
  'claims.heading': 'क्लेम रडार — मार्केटप्लेस विवाद समाधान',
  'claims.subheading':
    'लोकल वीडियो साक्ष्य और 1-क्लिक प्रमाण डॉसियर के साथ Meesho, Flipkart और Amazon के SLA विवाद समय-सीमा को ट्रैक करें।',
  'claims.tabAll': 'सभी क्लेम',
  'claims.tabUrgent': 'अति आवश्यक (< 24 घंटे शेष)',
  'claims.tabDisputed': 'विवाद में',
  'claims.tabSettled': 'स्वीकृत व हल किए गए',
  'claims.filterMarketplace': 'मार्केटप्लेस फ़िल्टर',
  'claims.searchPlaceholder': 'AWB, ऑर्डर ID या कारण द्वारा खोजें…',
  'claims.hoursLeft': 'SLA समाप्त होने में {hours} घंटे शेष',
  'claims.expired': 'दाखिल करने की समय-सीमा समाप्त ({hours} घंटे की विंडो)',
  'claims.buttonCreateKit': 'क्लेम किट बनाएं',
  'claims.buttonViewEvidence': 'वीडियो साक्ष्य देखें',
  'claims.emptyTitle': 'कोई मार्केटप्लेस क्लेम नहीं मिला',
  'claims.emptySub':
    'विवाद की समय-सीमा ट्रैक करने के लिए रिटर्न अनबॉक्सिंग विसंगति को फ़्लैग करें या कोई AWB लिंक करें।',

  // ==========================================
  // Evidence Vault
  // ==========================================
  'vault.heading': 'स्थानीय साक्ष्य वॉल्ट',
  'vault.subheading':
    'सभी अनकट रिकॉर्डिंग्स और लेबल फ़ाइलें स्थानीय रूप से आपके कंप्यूटर पर संग्रहीत हैं। उपयोगकर्ता वीडियो कभी स्वतः हटाए नहीं जाते।',
  'vault.filterAll': 'सभी रिकॉर्डिंग्स',
  'vault.filterDispatch': 'डिस्पैच पैकिंग',
  'vault.filterReturn': 'रिटर्न अनबॉक्सिंग',
  'vault.searchPlaceholder': 'AWB या ऑर्डर ID द्वारा वॉल्ट में खोजें…',
  'vault.totalVideos': '{count} वीडियो संग्रहीत',
  'vault.totalStorage': 'संग्रहण स्थान: {path}',
  'vault.play': 'रिकॉर्डिंग चलाएं',
  'vault.download': 'फ़ाइल प्रतिलिपि सहेजें',
  'vault.deleteConfirm':
    'क्या आप वाकई इस साक्ष्य वीडियो को हटाना चाहते हैं? यह कार्रवाई पूर्ववत नहीं की जा सकती।',
  'vault.emptyTitle': 'आपका वॉल्ट खाली है',
  'vault.emptySub':
    'अपनी ऑफ़लाइन कानूनी साक्ष्य शृंखला बनाने के लिए पैकिंग या रिटर्न अनबॉक्सिंग वीडियो रिकॉर्ड करना शुरू करें।',
  'vault.pageTitle': 'वॉल्ट',
  'vault.pageSubtitle': 'इस वर्कस्टेशन पर प्रोसेस की गई हर रिकॉर्डिंग और लेबल',
  'vault.tabRecordings': 'रिकॉर्डिंग्स ({count})',
  'vault.tabOrders': 'लेबल मेमोरी ({count})',
  'vault.noFolderTitle': 'कोई वॉल्ट फ़ोल्डर नहीं चुना गया',
  'vault.noFolderBody':
    'अपने कंप्यूटर पर एक समर्पित फ़ोल्डर चुनें (जैसे D:\\SABOOT_Vault)। वीडियो और साक्ष्य कोलाज सीधे दिनांकित उप-फ़ोल्डरों में सहेजे जाएंगे।',
  'vault.connectFolderBtn': 'वॉल्ट फ़ोल्डर जोड़ें',
  'vault.navLabel': 'वॉल्ट पेज अनुभाग',
  'vault.jumpRecordings': 'रिकॉर्डिंग्स',
  'vault.jumpLabelMemory': 'लेबल मेमोरी',
  'vault.jumpTeamKpis': 'टीम और KPIs',
  'vault.jumpWarehouseOps': 'वेयरहाउस ऑप्स',
  'vault.kpiTotalRecordings': 'कुल रिकॉर्डिंग्स',
  'vault.kpiDispatchReturn': 'डिस्पैच / रिटर्न',
  'vault.kpiFlaggedReturns': 'फ़्लैग किए गए रिटर्न',
  'vault.kpiEvidenceOnDisk': 'डिस्क पर साक्ष्य',
  'vault.searchRecPlaceholder': 'AWB, ऑर्डर, SKU या कूरियर खोजें…',
  'vault.searchOrdersPlaceholder': 'लेबल मेमोरी खोजें (AWB / ऑर्डर / SKU / मार्केटप्लेस)…',
  'vault.filterPillAll': 'सभी',
  'vault.filterPillDispatch': 'डिस्पैच',
  'vault.filterPillReturn': 'रिटर्न',
  'vault.emptySearchTitle': 'आपकी खोज से कोई रिकॉर्डिंग नहीं मिली',
  'vault.emptySearchDesc':
    '"{query}" से मेल खाने वाली कोई रिकॉर्डिंग नहीं मिली। AWB नंबर, ऑर्डर ID, SKU, या कूरियर से खोजें।',
  'vault.clearSearch': 'खोज साफ़ करें',
  'vault.emptyTypeTitle': 'कोई {type} रिकॉर्डिंग नहीं मिली',
  'vault.emptyTypeDesc': '{type} श्रेणी में आपकी कोई रिकॉर्डिंग नहीं है।',
  'vault.showAllRecordings': 'सभी रिकॉर्डिंग्स दिखाएं',
  'vault.emptyVideosTitle': 'वॉल्ट में अभी कोई प्रमाण वीडियो नहीं है',
  'vault.emptyVideosDesc':
    'आपने अभी इस कंप्यूटर पर कोई पैकिंग या रिटर्न अनबॉक्सिंग वीडियो रिकॉर्ड नहीं किया है। अपना पहला वीडियो सहेजने के लिए AWB रिकॉर्डर खोलें और बारकोड स्कैन करें।',
  'vault.openRecorderBtn': 'AWB रिकॉर्डर खोलें',
  'vault.connectFolderFirst': 'पहले वॉल्ट फ़ोल्डर जोड़ें',
  'vault.emptyOrdersSearchTitle': 'आपकी खोज से कोई ऑर्डर नहीं मिला',
  'vault.emptyOrdersSearchDesc':
    '"{query}" से मेल खाने वाला कोई ऑर्डर नहीं मिला। दूसरे AWB, ऑर्डर ID, SKU, या कूरियर से खोजें।',
  'vault.emptyOrdersTitle': 'लेबल मेमोरी खाली है',
  'vault.emptyOrdersDesc':
    'SmartLabel Studio में शिपिंग लेबल क्रॉप करें। पैकिंग के दौरान ऑटो-मैच के लिए हर AWB, ऑर्डर ID और SKU यहाँ सहेजा जाता है।',
  'vault.cropLabelsBtn': 'शिपिंग लेबल क्रॉप करें',
  'vault.exportCsvBtn': 'CSV निर्यात करें',
  'vault.clearMemoryBtn': 'मेमोरी साफ़ करें',
  'vault.clearMemoryConfirm': 'पूरी लेबल मेमोरी साफ़ करें? रिकॉर्डिंग और दावे सुरक्षित रहेंगे।',
  'vault.clearMemoryDone': 'लेबल मेमोरी साफ़ कर दी गई',
  'vault.teamTitle': 'पैकिंग टीम और शिफ्ट KPIs',
  'vault.teamSubtitle':
    'लोकल ऑपरेटर PIN प्रोफ़ाइल प्रबंधित करें और शिफ्ट आउटपुट, क्लेम रेट व सुपरवाइज़र जांच देखें।',
  'vault.teamBadge': 'केवल लोकल',
  'vault.opsTitle': 'वेयरहाउस ऑप्स और ऑडिट टूल्स',
  'vault.opsSubtitle':
    'रिटर्न रीस्टॉक कतार, SKU रैक/बिन स्थान, हाई-RTO पिनकोड और दैनिक सेशन ऑडिट CSV निर्यात।',
  'vault.exportAuditCsvBtn': 'सेशन ऑडिट CSV निर्यात करें',

  // ==========================================
  // Pricing Page
  // ==========================================
  'pricing.heading': 'विक्रेताओं के लिए सरल, पारदर्शी मूल्य',
  'pricing.subheading':
    'शून्य क्लाउड सर्वर लागत। सॉफ़्टवेयर आपका अपना है। एक बार भुगतान करें या उन्नत स्वचालित विवाद टूल के लिए सदस्यता लें।',
  'pricing.planFreeTitle': 'निःशुल्क टियर',
  'pricing.planFreePrice': '₹0 / माह',
  'pricing.planFreeDesc':
    'असीमित बुनियादी लेबल क्रॉपिंग और प्रतिदिन 5 वीडियो रिकॉर्डिंग। नए विक्रेताओं के लिए आदर्श।',
  'pricing.planStarterTitle': 'स्टार्टर',
  'pricing.planStarterPrice': '₹349 / माह',
  'pricing.planStarterDesc': 'असीमित पैकिंग वीडियो, 4x6 थर्मल बैच निर्यातक और स्थानीय वॉल्ट संगठन।',
  'pricing.planProTitle': 'क्लेम रडार प्रो',
  'pricing.planProPrice': '₹599 / माह',
  'pricing.planProDesc':
    'पूर्ण स्वचालित विवाद किट जनरेटर, 25MB से कम वीडियो संपीड़न और रिटर्न चेकलिस्ट वॉटरमार्किंग।',
  'pricing.planWarehouseTitle': 'वेयरहाउस टीम',
  'pricing.planWarehousePrice': '₹1,199 / माह',
  'pricing.planWarehouseDesc':
    'मल्टी-वर्कस्टेशन बारकोड गन सहायता, ऑडिट लॉग और प्राथमिकता विक्रेता विवाद टेम्पलेट।',
  'pricing.currentPlanBadge': 'आपकी वर्तमान योजना',
  'pricing.upgradeButton': 'योजना अपग्रेड करें',
  'pricing.moneyBack': '7 दिनों की बिना शर्त पैसे वापसी गारंटी। 1-क्लिक में कभी भी रद्द करें।',

  // ==========================================
  // Settings Page
  // ==========================================
  'settings.heading': 'सिस्टम सेटिंग्स और प्राथमिकताएं',
  'settings.subheading':
    'स्थानीय वॉल्ट निर्देशिकाएं, बारकोड स्कैनर हार्डवेयर, प्रदर्शन भाषा और गोपनीयता प्राथमिकताएं कॉन्फ़िगर करें।',
  'settings.languageTitle': 'प्रदर्शन भाषा / Display Language',
  'settings.languageSub': 'बटन, निर्देशों और विवाद टेम्पलेट्स के लिए अपनी पसंदीदा भाषा चुनें।',
  'settings.langEnglish': 'English (अंग्रेज़ी)',
  'settings.langHindi': 'हिन्दी (Hindi)',
  'settings.storageTitle': 'स्थानीय संग्रहण वॉल्ट',
  'settings.storageSub':
    'आपकी हार्ड ड्राइव का वह फ़ोल्डर जहां पैकिंग वीडियो और साक्ष्य स्नैपशॉट सहेजे जाते हैं।',
  'settings.buttonPickFolder': 'वॉल्ट फ़ोल्डर चुनें',
  'settings.scannerTitle': 'बारकोड स्कैनर गन और लेज़र सेटिंग्स',
  'settings.scannerSub':
    'तुरंत 0.1 सेकंड में स्कैन करने के लिए कोई भी USB या ब्लूटूथ HID हैंडहेल्ड बारकोड स्कैनर कनेक्ट करें।',
  'settings.audioBeeps': 'ऑडियो बीप ध्वनियां',
  'settings.audioBeepsSub': 'सफल बारकोड स्कैन और रिकॉर्डिंग रुकने पर पुष्टिकरण धुन बजाएं।',
  'settings.marketplacesTitle': 'मार्केटप्लेस विवाद दाखिल करने की समय-सीमा (SLA)',
  'settings.marketplacesSub':
    'आधिकारिक विक्रेता दस्तावेज़ों से सत्यापित विवाद की समय-सीमा (घंटे)। यदि आपका विक्रेता टियर भिन्न है तो संशोधित करें।',
  'settings.telemetryTitle': 'वैकल्पिक उत्पाद विश्लेषण और त्रुटि रिपोर्टिंग',
  'settings.telemetrySub':
    'पूरी तरह से वैकल्पिक। शून्य व्यक्तिगत डेटा, शून्य AWB, शून्य ऑर्डर ID, शून्य SKU।',
  'settings.legalTitle': 'कानूनी नीतियां और डायग्नोस्टिक्स',
  'settings.legalSub':
    'गोपनीयता नीति, सेवा की शर्तें, रिफंड नीति और तकनीकी सहायता डायग्नोस्टिक रिपोर्टिंग।',
  'settings.resetData': 'स्थानीय एप्लिकेशन कैश साफ़ करें',
  'settings.resetDataSub':
    'IndexedDB कैश साफ़ करें। यह वॉल्ट फ़ोल्डर में आपकी सहेजी गई वीडियो फ़ाइलों को नहीं हटाता है।',

  // ==========================================
  // Claim Kit Builder
  // ==========================================
  'claimKit.button.create': 'क्लेम किट बनाएं',
  'claimKit.button.creating': 'क्लेम किट बनाई जा रही है…',
  'claimKit.modal.title': '1-क्लिक क्लेम किट बनाएं',
  'claimKit.modal.subtitle':
    'AWB के लिए अनकट वीडियो, मुख्य फ़्रेम चित्र, सारांश PDF और विवाद पत्र पैक करें: {awb}',
  'claimKit.options.heading': 'क्लेम किट विकल्प',
  'claimKit.options.targetSize': 'लक्षित वीडियो आकार सीमा',
  'claimKit.options.targetSizeNone': 'कोई संपीड़न नहीं (मूल रिकॉर्डिंग गुणवत्ता)',
  'claimKit.options.targetSizePreset': 'अधिकतम {sizeMB} MB ({marketplace}{verifiedSuffix})',
  'claimKit.options.targetSizeCustom': 'कस्टम आकार सीमा (MB)',
  'claimKit.options.blurAddress': 'शिपिंग लेबल पर प्राप्तकर्ता का पता धुंधला करें',
  'claimKit.options.blurAddressHelp':
    'AWB और आइटम बारकोड को सुपाठ्य रखते हुए सार्वजनिक विक्रेता फ़ोरम पर साझा करने के लिए खरीदार का नाम और फ़ोन नंबर छिपाता है।',
  'claimKit.options.exportFormat': 'निर्यात गंतव्य',
  'claimKit.options.formatFolder': 'लोकल हार्ड ड्राइव फ़ोल्डर (सबूत वॉल्ट)',
  'claimKit.options.formatZip': 'एकल ज़िप फ़ाइल (.zip पुरालेख डाउनलोड)',
  'claimKit.status.formatNotice': 'वीडियो प्रारूप: {format} ({mime})',
  'claimKit.status.sizeNotice': 'कुल पैकेज आकार: {size}',
  'claimKit.status.success':
    'क्लेम किट सफलतापूर्वक बन गई! सभी साक्ष्य फ़ाइलें आपकी डिस्क पर तैयार हैं।',

  // Progress Steps
  'claimKit.progress.idle': 'साक्ष्य किट तैयार करने के लिए तैयार।',
  'claimKit.progress.gathering': 'डिस्पैच व रिटर्न वीडियो और ऑर्डर डेटा इकट्ठा किया जा रहा है…',
  'claimKit.progress.inspecting': 'डिस्पैच और रिटर्न वीडियो फ़ाइलों का निरीक्षण किया जा रहा है…',
  'claimKit.progress.compressing':
    'गुणवत्ता खोए बिना {targetMB} MB से कम में वीडियो पुनः एन्कोड किया जा रहा है…',
  'claimKit.progress.extractingStills': 'मुख्य क्षणों के स्थिर फ़्रेम निकाले जा रहे हैं…',
  'claimKit.progress.extractingFrames': 'मुख्य क्षणों के स्थिर फ़्रेम निकाले जा रहे हैं…',
  'claimKit.progress.generatingPdf': 'क्लेम सारांश शीट (PDF) बनाई जा रही है…',
  'claimKit.progress.writing': 'डिस्क पर साक्ष्य फ़ाइलें सहेजी जा रही हैं…',
  'claimKit.progress.writingDispute': 'प्रारूपित मार्केटप्लेस विवाद पत्र तैयार किया जा रहा है…',
  'claimKit.progress.savingFolder': 'स्थानीय फ़ोल्डर में फ़ाइलें सहेजी जा रही हैं: {folderName}…',
  'claimKit.progress.creatingZip': 'फ़ाइलों को ZIP पुरालेख में पैक किया जा रहा है…',
  'claimKit.progress.done': 'क्लेम किट पूर्ण! सभी साक्ष्य फ़ाइलें आपके कंप्यूटर पर तैयार हैं।',
  'claimKit.progress.complete': 'क्लेम किट पूर्ण!',
  'claimKit.progress.cancelling': 'किट निर्माण रद्द किया जा रहा है और सफ़ाई की जा रही है…',
  'claimKit.noReturnVideoNotice':
    'सूचना: इस AWB के लिए रिटर्न अनबॉक्सिंग वीडियो रिकॉर्ड नहीं हुआ था। किट डिस्पैच साक्ष्य और विवाद शीट के साथ तैयार की गई।',

  // Error Messages (Plain language with actionable next step)
  'claimKit.error.noEvidence': 'हमें इस AWB के लिए कोई सहेजा गया वीडियो नहीं मिला।',
  'claimKit.error.noEvidenceNextStep':
    'क्लेम किट बनाने से पहले कृपया पैकिंग या रिटर्न अनबॉक्सिंग वीडियो रिकॉर्ड करें या आयात करें।',
  'claimKit.error.qualityDegrade':
    'बारकोड और टाइमस्टैम्प को अपठनीय बनाए बिना वीडियो को {targetMB} MB से कम में संपीड़ित नहीं किया जा सकता है।',
  'claimKit.error.qualityDegradeNextStep':
    'लक्षित आकार सीमा बढ़ाएं या मूल वीडियो सीधे अपने सेलर पोर्टल पर अपलोड करें।',
  'claimKit.error.permissionRevoked':
    'ब्राउज़र द्वारा संग्रहण फ़ोल्डर पहुंच अनुमति रद्द कर दी गई थी।',
  'claimKit.error.permissionRevokedNextStep':
    'अपने वॉल्ट फ़ोल्डर को फिर से चुनने के लिए नीचे दिए गए बटन पर क्लिक करें, या इसके बजाय ज़िप फ़ाइल के रूप में निर्यात करें।',
  'claimKit.error.cancelled': 'उपयोगकर्ता द्वारा क्लेम किट निर्माण रद्द कर दिया गया था।',
  'claimKit.error.cancelledNextStep':
    'कोई आंशिक या दूषित फ़ाइल सहेजी नहीं गई। पुनः प्रयास करने के लिए क्लेम किट बनाएं पर क्लिक करें।',
  'claimKit.error.writeFailed': 'आपकी डिस्क पर साक्ष्य फ़ाइलें सहेजने में विफल।',
  'claimKit.error.writeFailedNextStep':
    'उपलब्ध डिस्क स्थान की जाँच करें और सेटिंग्स में फ़ोल्डर लिखने की अनुमति सत्यापित करें।',

  // PDF Summary Sheet Strings
  'claimKit.pdf.title': 'सबूत विवाद डॉसियर · कानूनी साक्ष्य किट',
  'claimKit.pdf.subtitle':
    'भारतीय मार्केटप्लेस विवादों के लिए लोकल-फ़र्स्ट अनकट पैकिंग और रिटर्न अनबॉक्सिंग सत्यापन।',
  'claimKit.pdf.sectionShipment': '1. शिपमेंट और विवाद विवरण',
  'claimKit.pdf.sectionEvidence': '2. बारकोड-सत्यापित वीडियो साक्ष्य शृंखला',
  'claimKit.pdf.sectionChecklist': '3. रिटर्न अनबॉक्सिंग सत्यापन चेकलिस्ट',
  'claimKit.pdf.sectionDisputeText': '4. मार्केटप्लेस विवाद पत्र',
  'claimKit.pdf.dispatchRow': 'डिस्पैच पैकिंग वीडियो',
  'claimKit.pdf.returnRow': 'रिटर्न अनबॉक्सिंग वीडियो',
  'claimKit.pdf.noReturnRecorded':
    'रिटर्न अनबॉक्सिंग वीडियो: रिकॉर्ड नहीं किया गया / इस वर्कस्टेशन पर उपलब्ध नहीं।',
  'claimKit.pdf.verifiedStatus': 'सत्यापित अनकट साक्ष्य',
  'claimKit.pdf.footerNotice':
    'सबूत द्वारा विक्रेता वर्कस्टेशन पर स्थानीय रूप से उत्पन्न। शून्य क्लाउड सर्वर अपलोड। सभी टाइमस्टैम्प भारतीय मानक समय (IST) में।',

  // ==========================================
  // Dispute Templates & Message Studio
  // ==========================================
  'dispute.header': 'क्लेम विवाद संदेश — टेम्पलेट स्टूडियो',
  'dispute.languageLabel': 'संदेश की भाषा',
  'dispute.languageEn': 'English (अंग्रेज़ी)',
  'dispute.languageHi': 'हिंदी (Hindi)',
  'dispute.templateLabel': 'विवाद का कारण',
  'dispute.templateGeneral': 'सामान्य विसंगति',
  'dispute.templateWrongItem': 'गलत / बदला हुआ सामान',
  'dispute.templateDamaged': 'क्षतिग्रस्त सामान',
  'dispute.templateEmpty': 'खाली पैकेट / गायब सामान',
  'dispute.tabEdit': 'संदेश संपादित करें',
  'dispute.tabPreview': 'पूर्वावलोकन और फ़ील्ड जांचें',
  'dispute.charCount': '{count} अक्षर',
  'dispute.copy': 'कॉपी करें',
  'dispute.copied': 'विवाद संदेश क्लिपबोर्ड पर कॉपी किया गया',
  'dispute.copyFailed': 'क्लिपबोर्ड पर कॉपी करने में विफल',
  'dispute.copyFailedNextStep': 'कृपया टेक्स्ट को मैन्युअल रूप से चुनें और Ctrl+C / Cmd+C दबाएं।',
  'dispute.regenerate': 'टेम्पलेट पर रीसेट करें',
  'dispute.missingFieldsAlert': '{count} फ़ील्ड पर ध्यान देने की आवश्यकता है: {fields}',
  'dispute.missingFieldsBanner':
    'ऑर्डर के कुछ आवश्यक फ़ील्ड खाली हैं। कॉपी करने से पहले उन्हें भरने के लिए नीचे हाइलाइट किया गया है।',
  'dispute.allFieldsFilled': 'सभी आवश्यक फ़ील्ड भरे गए हैं। कॉपी करने के लिए तैयार।',
  'dispute.disclaimer': 'तथ्यात्मक, विनम्र विवाद संदेश। सेलर सपोर्ट टिकट में चिपकाने के लिए तैयार।',

  // ==========================================
  // System Errors & Plain Language Notifications
  // ==========================================
  'errors.cameraNotFound': 'हम किसी भी जुड़े हुए कैमरे का पता नहीं लगा सके।',
  'errors.cameraNotFoundNextStep':
    'USB वेबकैम कनेक्ट करें या अपने ब्राउज़र बार में कैमरा अनुमति सक्षम करें।',
  'errors.micNotFound': 'कोई माइक्रोफ़ोन नहीं मिला।',
  'errors.micNotFoundNextStep':
    'अपनी माइक्रोफ़ोन केबल जांचें या सेटिंग्स में कोई अन्य इनपुट चुनें।',
  'errors.folderPermission': 'डिस्क फ़ोल्डर पहुंच अस्वीकृत या समाप्त हो गई।',
  'errors.folderPermissionNextStep':
    'रीड/राइट अनुमति देने के लिए सेटिंग्स पर क्लिक करें और अपने वॉल्ट फ़ोल्डर को फिर से चुनें।',
  'errors.genericActionFailed': 'इस कार्रवाई को पूरा करते समय एक अप्रत्याशित त्रुटि हुई।',
  'errors.genericActionFailedNextStep':
    'कृपया पृष्ठ को रीफ़्रेश करें और पुनः प्रयास करें। यदि यह दोबारा होता है, तो सहायता पृष्ठ पर डायग्नोस्टिक जानकारी कॉपी करें।',
  'errors.unexpectedTitle': 'कुछ गलत हो गया',
  'errors.unexpectedViewMessage':
    'यह दृश्य लोड करने में कुछ समस्या आई। स्टेशन रीफ़्रेश करें या सेटिंग्स में डायग्नोस्टिक्स खोलें।',
  'errors.unhandledPromiseTitle': 'बैकग्राउंड कार्य बाधित हुआ',
  'errors.unhandledPromiseMessage':
    'यह दृश्य लोड करने में कुछ समस्या आई। स्टेशन रीफ़्रेश करें या सेटिंग्स में डायग्नोस्टिक्स खोलें।',

  // ==========================================
  // Legal & Support Pages
  // ==========================================
  'legal.privacyHeading': 'गोपनीयता नीति — लोकल-फ़र्स्ट और ज़ीरो-क्लाउड',
  'legal.termsHeading': 'सेवा की शर्तें',
  'legal.refundHeading': 'रिफंड एवं रद्दीकरण नीति',
  'legal.supportHeading': 'ग्राहक सहायता और डायग्नोस्टिक जानकारी',

  // ==========================================
  // ClaimRadar & Deadline Urgency Banners
  // ==========================================
  'claims.banner.critical':
    'अत्यावश्यक: AWB {awb} के लिए {marketplace} दावा {time} में समाप्त हो रहा है!',
  'claims.banner.warning':
    'समय सीमा सूचना: AWB {awb} के लिए {marketplace} दावा {time} में बंद हो जाएगा।',
  'claims.banner.action': 'दावा तैयार करें',
  'claims.banner.dismiss': 'हटाएं',
  'claims.calendar.export': 'कैलेंडर निर्यात (.ics)',
  'claims.calendar.exported': 'विवाद समय सीमा कैलेंडर (.ics) डाउनलोड किया गया।',
  'claims.notifications.title': 'विवाद समय सीमा सूचनाएं',
  'claims.notifications.description':
    'मार्केटप्लेस विवाद खिड़की समाप्त होने से 24 घंटे और 6 घंटे पहले लोकल रिमाइंडर प्राप्त करें। शून्य प्रचार संदेश।',
  'claims.notifications.enable': 'सूचनाएं सक्षम करें',
  'claims.notifications.enabledToast': 'विवाद सूचनाएं सक्रिय हैं (24 घंटे और 6 घंटे के रिमाइंडर)।',
  'claims.notifications.deniedToast':
    'ब्राउज़र सूचनाएं अवरुद्ध हैं। कृपया ब्राउज़र सेटिंग्स में अनुमति दें।',
  'claims.editWindow.title': 'मार्केटप्लेस दावा खिड़कियां',
  'claims.editWindow.subtitle':
    'अपने सेलर पैनल के अनुसार विवाद दाखिल करने की समय सीमा अनुकूलित करें।',
  'claims.editDate.title': 'रिटर्न डिलीवरी तिथि संपादित करें',
  'claims.editDate.recalculated':
    'रिटर्न डिलीवरी तिथि अपडेट की गई। IST में समय सीमा की पुनर्गणना की गई।',
  'claims.editDate.pastWarning': 'अतीत में वितरित: विवाद विंडो पहले ही समाप्त हो चुकी है।',

  // ==========================================
  // Phone Companion & Pairing
  // ==========================================
  'phone.title': 'फ़ोन साथी (Phone Companion)',
  'phone.subtitle': 'अपने स्मार्टफ़ोन को वायरलेस कैमरा और बारकोड स्कैनर की तरह उपयोग करें',
  'phone.connecting': 'वर्कस्टेशन से कनेक्ट हो रहा है...',
  'phone.connected': 'वर्कस्टेशन से कनेक्टेड',
  'phone.notConfigured':
    'फ़ोन पेयरिंग कॉन्फ़िगर नहीं है। VITE_SUPABASE_URL और VITE_SUPABASE_ANON_KEY सेट करें।',
  'phone.tokenExpired':
    'पेयरिंग क्यूआर कोड समाप्त हो गया है (2 मिनट की सीमा)। वर्कस्टेशन पर नया क्यूआर स्कैन करें।',
  'phone.alreadyPaired': 'वर्कस्टेशन पहले से ही किसी अन्य डिवाइस से जुड़ा हुआ है।',
  'phone.invalidToken': 'अमान्य या उपयोग किया गया पेयरिंग टोकन।',
  'phone.webrtcFailed': 'इस नेटवर्क पर सीधा पीयर कनेक्शन स्थापित नहीं हो सका।',
  'phone.webrtcFailedNextStep':
    'आप फ़ोन पर रिकॉर्डिंग जारी रख सकते हैं; वीडियो सबूत बाद में ट्रांसफ़र करने के लिए फ़ोन पर सुरक्षित सहेजा गया है।',
  'phone.scanBarcode': 'AWB बारकोड स्कैन करें',
  'phone.scanHint': 'कैमरे को AWB या पार्सल बारकोड की ओर रखें',
  'phone.barcodeDetected': 'बारकोड मिला: {code}',
  'phone.startRecording': 'रिकॉर्डिंग शुरू करें',
  'phone.stopRecording': 'रोकें और भेजें',
  'phone.recording': 'रिकॉर्डिंग जारी है...',
  'phone.transferring': 'वर्कस्टेशन को वीडियो भेजा जा रहा है ({percent}%)...',
  'phone.transferSuccess': 'वीडियो सत्यापित हुआ और वर्कस्टेशन वॉल्ट में सुरक्षित सहेजा गया!',
  'phone.transferFailed': 'ट्रांसफ़र रुक गया। वीडियो आपके फ़ोन पर सुरक्षित है।',
  'phone.retryTransfer': 'पुनः प्रयास करें (Retry)',
  'phone.downloadLocal': 'फ़ोन में वीडियो डाउनलोड करें',
  'phone.callInterruption': 'इनकमिंग कॉल या ऐप बदलने के कारण रिकॉर्डिंग सुरक्षित सहेज ली गई है।',
  'phone.batteryWarning': 'कम बैटरी: फ़्रेम ड्रॉप से बचने के लिए फ़ोन को चार्जर से जोड़ें।',
  'phone.storageWarning': 'कम मेमोरी: फ़ोन में 100 MB से कम स्टोरेज उपलब्ध है।',
  'phone.cameraPermissionDenied': 'कैमरा अनुमति अस्वीकृत। कृपया ब्राउज़र में कैमरा अनुमति दें।',
  'phone.switchCamera': 'कैमरा बदलें',
  'phone.offlineMode': 'ऑफ़लाइन मोड (स्थानीय सेव)',
  'phone.enterDetails': 'रिकॉर्डिंग शुरू करने के लिए AWB / ऑर्डर विवरण दर्ज करें',
  'phone.awb': 'AWB नंबर',
  'phone.orderId': 'ऑर्डर आईडी',
  'phone.sku': 'SKU',
  'phone.qty': 'मात्रा (Qty)',
  'phone.modeDispatch': 'डिस्पैच (Dispatch)',
  'phone.modeReturn': 'रिटर्न अनबॉक्सिंग (Return)',
  'phone.takePhoto': 'सबूत फोटो लें',
  'phone.photoTaken': 'सबूत फोटो सहेजी गई',

  // ==========================================
  // Accessibility & Shell Simplification
  // ==========================================
  'a11y.skipToContent': 'मुख्य सामग्री पर जाएं',
  'sidebar.groupDaily': 'दैनिक कार्य',
  'sidebar.groupTools': 'टूल और सेटअप',
  'sidebar.guideAndTour': 'गाइड और वॉकथ्रू',
  'topbar.help': 'सहायता और गाइड',
  'topbar.offline': 'ऑफ़लाइन मोड',
  'topbar.helpTour': 'निर्देशित वॉकथ्रू देखें',
  'topbar.helpTourSub': 'हर स्क्रीन का सरल 5-चरणीय परिचय',
  'topbar.helpSetup': 'त्वरित सेटअप गाइड',
  'topbar.helpSetupSub': 'मार्केटप्लेस, वॉल्ट फ़ोल्डर और स्कैनर चुनें',
  'topbar.helpShortcuts': 'कीबोर्ड शॉर्टकट',
  'topbar.helpShortcutsSub': 'त्वरित कुंजियों के लिए कभी भी ? दबाएं',
  'topbar.helpSupport': 'सहायता और डायग्नोस्टिक्स',
  'topbar.helpSupportSub': 'मदद दस्तावेज़ और निजी सिस्टम जानकारी',

  // ==========================================
  // Calm First-Time Walkthrough (Non-Spammy)
  // ==========================================
  'walkthrough.bannerTitle': 'नए हैं? 1 मिनट का सरल परिचय देखें।',
  'walkthrough.bannerSub': 'वैकल्पिक गाइड — अभी छोड़ें और बाद में सहायता (?) से कभी भी खोलें।',
  'walkthrough.bannerStart': 'टूर शुरू करें',
  'walkthrough.bannerSetup': 'त्वरित सेटअप',
  'walkthrough.bannerDismiss': 'अभी नहीं',
  'walkthrough.stepCounter': 'चरण {current} / {total}',
  'walkthrough.back': 'पीछे',
  'walkthrough.next': 'आगे',
  'walkthrough.finish': 'पूर्ण',
  'walkthrough.skip': 'टूर बंद करें',
  'walkthrough.openSetupAfter': '3-चरणीय सेटअप खोलें',
  'walkthrough.step1Title': 'आपका दैनिक होम स्क्रीन',
  'walkthrough.step1Body':
    'आज के लेबल, पैकिंग वीडियो और आने वाली रिटर्न क्लेम समय-सीमा एक ही शांत जगह पर देखें।',
  'walkthrough.step2Title': 'कुछ सेकंड में लेबल क्रॉप करें',
  'walkthrough.step2Body':
    '4×6 थर्मल शीट बनाने, SKU छापने और पिकलिस्ट प्रिंट करने के लिए मार्केटप्लेस PDF यहां डालें।',
  'walkthrough.step3Title': 'हैंड्स-फ़्री वीडियो सबूत',
  'walkthrough.step3Body':
    'लाइव IST समय के साथ अनकट वीडियो शुरू करने के लिए AWB बारकोड स्कैन करें। अगला स्कैन अपने-आप सेव करके आगे बढ़ता है।',
  'walkthrough.step4Title': 'रिटर्न क्लेम की समय-सीमा ट्रैक करें',
  'walkthrough.step4Body':
    'खराब रिटर्न को फ़्लैग करें, समय-सीमा देखें और एक क्लिक में तैयार क्लेम किट बनाएं।',
  'walkthrough.step5Title': 'आपके कंप्यूटर पर निजी संग्रहण',
  'walkthrough.step5Body':
    'आपके वीडियो और लेबल केवल इसी कंप्यूटर पर रहते हैं। यह टूर सहायता (?) बटन से कभी भी फिर देखा जा सकता है।',

  // ==========================================
  // Keyboard Shortcuts Cheat Sheet
  // ==========================================
  'shortcuts.title': 'कीबोर्ड शॉर्टकट',
  'shortcuts.subtitle': 'पैकिंग, खोज और क्लेम में बिना माउस तेज़ी से काम करें।',
  'shortcuts.groupGlobal': 'हर जगह',
  'shortcuts.groupNavigate': 'त्वरित नेविगेशन (पहले G, फिर कुंजी दबाएं)',
  'shortcuts.groupRecorder': 'पैकिंग और अनबॉक्सिंग स्टेशन',
  'shortcuts.searchEvidence': 'सबूत और क्लेम खोजें (AWB / SKU / ऑर्डर)',
  'shortcuts.commandPalette': 'कमांड पैलेट खोलें',
  'shortcuts.openShortcuts': 'कीबोर्ड शॉर्टकट दिखाएं',
  'shortcuts.closeModal': 'खुला डायलॉग या टूर बंद करें',
  'shortcuts.goOverview': 'अवलोकन पर जाएं',
  'shortcuts.goLabels': 'स्मार्ट लेबल्स पर जाएं',
  'shortcuts.goRecorder': 'पैकिंग और अनबॉक्सिंग पर जाएं',
  'shortcuts.goClaims': 'क्लेम रडार पर जाएं',
  'shortcuts.goVault': 'सबूत वॉल्ट पर जाएं',
  'shortcuts.goSettings': 'सेटिंग्स पर जाएं',
  'shortcuts.flagReturn': 'रिकॉर्डर में खराब रिटर्न फ़्लैग करें',
  'shortcuts.checklistSteps': 'रिटर्न अनबॉक्सिंग चेकलिस्ट चरण चुनें',

  // ==========================================
  // SHA-256 Offline Proof Verifier (/verify)
  // ==========================================
  'verify.title': 'सबूत की प्रामाणिकता जाँचें',
  'verify.subtitle':
    'किसी भी पैकिंग या रिटर्न अनबॉक्सिंग वीडियो को उसके SHA-256 फ़िंगरप्रिंट से जाँचें — 100% ऑफ़लाइन, बिना अपलोड किए।',
  'verify.badge.zeroUpload': 'ज़ीरो अपलोड',
  'verify.privacyNote': 'फ़ाइलें आपके ब्राउज़र में ही जाँची जाती हैं और इस डिवाइस से बाहर नहीं जातीं।',
  'verify.disabledNotice': 'ऑफ़लाइन SHA-256 सत्यापन फ़ीचर फ़्लैग से बंद है।',
  'verify.dropTitle': 'अपना वीडियो और Verification_Cert JSON यहाँ ड्रॉप करें',
  'verify.dropHint': 'या नीचे से फ़ाइल चुनें, या 64-अक्षर का SHA-256 हैश पेस्ट करें।',
  'verify.pickVideo': 'वीडियो चुनें',
  'verify.pickCert': 'प्रमाणपत्र (.json) चुनें',
  'verify.expectedHashLabel': 'अपेक्षित SHA-256 फ़िंगरप्रिंट',
  'verify.expectedHashPlaceholder': '64-अक्षर का हेक्स हैश पेस्ट करें या Verification_Cert JSON लोड करें',
  'verify.runButton': 'प्रामाणिकता जाँचें',
  'verify.checking': 'SHA-256 गणना जारी है…',
  'verify.status.certLoaded': 'प्रमाणपत्र लोड हो गया',
  'verify.error.invalidCert':
    'यह प्रमाणपत्र फ़ाइल नहीं पढ़ी जा सकी। SABOOT से एक्सपोर्ट किया गया सही Verification_Cert_*.json चुनें।',
  'verify.error.missingVideo':
    'कृपया पहले वीडियो फ़ाइल चुनें ताकि उसका SHA-256 फ़िंगरप्रिंट निकाला जा सके।',
  'verify.error.invalidHash':
    'सही 64-अक्षर का SHA-256 हैश दर्ज करें या प्रमाणपत्र JSON चुनें।',
  'verify.error.verifyFailed':
    'चुनी गई वीडियो फ़ाइल नहीं पढ़ी जा सकी। कृपया इसे अपने डिस्क से दोबारा चुनें।',
  'verify.result.authentic': 'असली और सुरक्षित',
  'verify.result.authenticDesc':
    'SHA-256 फ़िंगरप्रिंट बिल्कुल मेल खाता है। इस वीडियो को संपादित, काटा या बदला नहीं गया है।',
  'verify.result.tampered': 'मिलान नहीं हुआ — संभावित बदलाव',
  'verify.result.tamperedDesc':
    'वीडियो का फ़िंगरप्रिंट या आकार अपेक्षित मान से मेल नहीं खाता। कृपया मूल अनएडिटेड फ़ाइल चुनें।',

  // ==========================================
  // Claim Pre-Flight Quality Audit
  // ==========================================
  'claimKit.preflight.title': 'प्री-फ़्लाइट सबूत तैयारी जाँच',

  // ==========================================
  // Command Barcodes Sheet (Hands-Free Control)
  // ==========================================
  'commands.toolbarButton': 'कमांड शीट',
  'commands.sheetTitle': 'पैकिंग स्टेशन कमांड बारकोड',
  'commands.sheetSubtitle':
    'इस शीट को प्रिंट और लेमिनेट करें और केवल स्कैनर गन से रिकॉर्डर नियंत्रित करें।',
  'commands.printTip': 'पैकिंग के दौरान नीचे कोई भी बारकोड स्कैन करें — माउस या कीबोर्ड की ज़रूरत नहीं।',
  'commands.printButton': 'शीट प्रिंट करें',
  'commands.dispatch.label': 'डिस्पैच मोड में जाएँ',
  'commands.dispatch.hint': 'आउटबाउंड पैकिंग रिकॉर्डिंग मोड सेट करता है',
  'commands.return.label': 'रिटर्न अनबॉक्सिंग मोड में जाएँ',
  'commands.return.hint': 'गाइडेड रिटर्न चेकलिस्ट मोड खोलता है',
  'commands.stop.label': 'रिकॉर्डिंग रोकें और सेव करें',
  'commands.stop.hint': 'वर्तमान क्लिप को सेव और हैश करता है',
  'commands.flagDamaged.label': 'फ़्लैग: टूटा हुआ (Damaged)',
  'commands.flagDamaged.hint': 'पार्सल को डैमेज्ड रिटर्न चिह्नित करता है',
  'commands.flagEmpty.label': 'फ़्लैग: खाली पैकेट (Empty)',
  'commands.flagEmpty.hint': 'पार्सल को खाली बॉक्स चिह्नित करता है',
  'commands.flagWrong.label': 'फ़्लैग: गलत / बदला सामान',
  'commands.flagWrong.hint': 'पार्सल को गलत आइटम चिह्नित करता है',
  'commands.flagUsed.label': 'फ़्लैग: इस्तेमाल किया हुआ',
  'commands.flagUsed.hint': 'पार्सल को पुराना/उपयोग किया चिह्नित करता है',
  'commands.retake.label': 'इसी AWB की दोबारा रिकॉर्डिंग',
  'commands.retake.hint': 'Take 1 सेव करके उसी AWB के लिए Take 2 शुरू करता है',
  'commands.toast.dispatchMode': 'डिस्पैच मोड सक्रिय',
  'commands.toast.returnMode': 'रिटर्न अनबॉक्सिंग मोड सक्रिय',
  'commands.toast.flagged': 'कमांड बारकोड से पार्सल फ़्लैग हुआ',

  // ==========================================
  // Dual-Camera PiP Overlay
  // ==========================================
  'recorder.pip.selectLabel': 'दूसरा कैमरा चुनें (PiP)',
  'recorder.pip.offOption': 'कैमरा 2: बंद',
  'recorder.pip.connected': 'ड्यूल-कैमरा PiP सक्रिय',
  'recorder.pip.refreshLabel': 'कैमरा सूची रीफ़्रेश करें (फ़ोन वेबकैम खोजें)',
  'recorder.pip.refreshed': '{count} कैमरा मिले',
  'recorder.returnTrial.oneLeft': '1 निःशुल्क रिटर्न शेष',
  'recorder.returnTrial.usedTitle': 'निःशुल्क रिटर्न ट्रायल पूरा हुआ',
  'recorder.returnTrial.usedBody':
    'आपने अपना 1 निःशुल्क रिटर्न अनबॉक्सिंग वीडियो उपयोग कर लिया है। असीमित रिटर्न वीडियो और क्लेम किट के लिए ClaimRadar Pro में अपग्रेड करें।',
  'recorder.pip.failed':
    'दूसरा कैमरा नहीं खुल सका। जाँचें कि कोई अन्य ऐप इसका उपयोग तो नहीं कर रहा।',

  // ==========================================
  // SmartLabel Pro Pack
  // ==========================================
  'smartLabel.duplicates.title': 'इस बैच में {count} डुप्लीकेट AWB मिले:',
  'smartLabel.duplicates.hint': 'प्रिंट करने से पहले जाँच लें ताकि लेबल बर्बाद या डबल-डिस्पैच न हो।',
  'smartLabel.invoiceMode.label': 'GST टैक्स इनवॉइस विकल्प',
  'smartLabel.invoiceMode.remove': 'इनवॉइस हटाएँ (थर्मल रोल बचत)',
  'smartLabel.invoiceMode.keepAfter': 'हर लेबल के तुरंत बाद पूरा पेज रखें',
  'smartLabel.invoiceMode.groupEnd': 'सभी पूरे पेज PDF के अंत में जोड़ें',
  'smartLabel.customCrop.label': 'कस्टम रोल साइज (mm)',
  'smartLabel.customCrop.enable': 'कस्टम उपयोग करें',
  'smartLabel.customCrop.widthMm': 'चौड़ाई (mm)',
  'smartLabel.customCrop.heightMm': 'ऊँचाई (mm)',
  'smartLabel.directPrint': 'सीधे प्रिंट करें',

  // ==========================================
  // Local Storage Protection & Station Health
  // ==========================================
  'storage.healthTitle': 'स्थानीय सबूत सुरक्षा',
  'storage.healthSub': 'ब्राउज़र डिस्क स्थान जांचें और डेटा को स्वतः हटने से सुरक्षित रखें।',
  'storage.protected': 'स्वतः हटने से सुरक्षित',
  'storage.notProtected': 'अभी लॉक नहीं है',
  'storage.unsupported': 'ब्राउज़र सुरक्षा स्वयं संभालता है',
  'storage.protectButton': 'स्टोरेज लॉक करें',
  'storage.protectGrantedToast': 'स्थानीय स्टोरेज अब ब्राउज़र की स्वतः सफ़ाई से सुरक्षित है।',
  'storage.protectDeniedToast':
    'ब्राउज़र ने सामान्य मोड रखा है। अधिक सुरक्षा के लिए ऐप को इंस्टॉल या बुकमार्क करें।',
  'storage.protectUnsupportedToast':
    'आपका ब्राउज़र मैनुअल स्टोरेज लॉक का समर्थन नहीं करता। वीडियो को डिस्क वॉल्ट फ़ोल्डर में सहेजें।',
  'storage.usageLabel': '{quota} में से {used} उपयोग हुआ',
  'storage.usageCompact': '{used} / {quota}',
  'storage.usageUnknown': 'इस ब्राउज़र में डिस्क अनुमान उपलब्ध नहीं है',
  'storage.offlineReady': 'ऑफ़लाइन ऐप तैयार है',
  'storage.offlinePending': 'ऑनलाइन मोड (ऑफ़लाइन उपयोग के लिए ऐप इंस्टॉल करें)',
  'storage.permissionNeededTitle': 'फ़ोल्डर अनुमति की पुनः पुष्टि आवश्यक है',
  'storage.permissionNeededBody':
    'रीस्टार्ट के बाद ब्राउज़र ने सीधा लिखना रोक दिया है। डिस्क पर सहेजने के लिए वॉल्ट फ़ोल्डर दोबारा जोड़ें।',
  'storage.reconnectButton': 'फ़ोल्डर दोबारा जोड़ें',
  'storage.refreshButton': 'जांच ताज़ा करें',
  'recorder.camera.noWebcamBanner': 'कोई वेबकैम नहीं मिला — डेमो कैमरा मोड में चल रहा है',
  'recorder.camera.fixStepsToggle': 'वेबकैम ठीक करने के चरण',
  'recorder.camera.hideStepsToggle': 'चरण छुपाएं',
  'recorder.camera.stepsHeading': 'Windows पर Chrome के लिए समाधान चरण:',
  'footer.moneyLedger': 'मनी लेजर',
  'footer.verifyProof': 'सबूत जांचें',
  'footer.takeTour': '1-मिनट टूर देखें',

  // ==========================================
  // Phase 2: Capture Details (Scale, Seal, IMEI/Serial)
  // ==========================================
  'captureDetails.title': 'साक्ष्य कैप्चर विवरण',
  'captureDetails.weightLabel': 'पार्सल वजन (ग्राम)',
  'captureDetails.scaleConnect': 'USB काँटा जोड़ें',
  'captureDetails.scaleDisconnect': 'काँटा हटाएँ',
  'captureDetails.scaleConnected': 'USB वेइंग स्केल जुड़ गया',
  'captureDetails.scaleUnsupported':
    'इस ब्राउज़र में Web Serial उपलब्ध नहीं है। Chrome/Edge उपयोग करें या वजन मैन्युअली लिखें।',
  'captureDetails.scaleError': 'वेइंग स्केल त्रुटि',
  'captureDetails.sealLabel': 'सिक्योरिटी बैग / टैगलूप सील ID',
  'captureDetails.itemScanLabel': 'आइटम / SKU / IMEI स्कैन',
  'captureDetails.duplicateSerial': 'यह IMEI या सीरियल नंबर इस पार्सल में पहले ही स्कैन हो चुका है।',
  'captureDetails.operatorLabel': 'सक्रिय ऑपरेटर',
  'captureDetails.operatorNone': 'अचयनित',

  // ==========================================
  // Phase 2: Courier Handover Custody Proof PDF
  // ==========================================
  'custody.openButton': 'हैंडओवर कस्टडी PDF',
  'custody.title': 'कूरियर हैंडओवर कस्टडी प्रूफ़',
  'custody.subtitle':
    'पिकअप एजेंट विवरण, डिजिटल हस्ताक्षर और वैकल्पिक फोटो से ट्रांजिट कस्टडी साबित करें।',
  'custody.courier': 'कूरियर पार्टनर',
  'custody.agentName': 'पिकअप एजेंट का नाम',
  'custody.agentPhone': 'एजेंट फ़ोन नंबर',
  'custody.agentId': 'बैज / ID कोड',
  'custody.signatureLabel': 'पिकअप एजेंट के डिजिटल हस्ताक्षर',
  'custody.photoButton': 'एजेंट फोटो जोड़ें (PNG)',
  'custody.notesPlaceholder': 'वैकल्पिक हैंडओवर नोट्स…',
  'custody.generateButton': 'कस्टडी PDF डाउनलोड करें',
  'custody.status.generated': 'कस्टडी प्रूफ़ PDF सेव हो गई',
  'custody.error.noLabels': 'चुने गए कूरियर के लिए कोई लेबल उपलब्ध नहीं है।',
  'custody.error.photoFailed': 'फोटो पढ़ी नहीं जा सकी। दूसरी PNG इमेज चुनें।',
  'custody.error.generateFailed': 'कस्टडी प्रूफ़ PDF नहीं बन सकी।',

  // ==========================================
  // Phase 2: Local Operator Profiles & Shift KPIs
  // ==========================================
  'operators.title': 'ऑपरेटर और शिफ़्ट KPIs',
  'operators.profilesCount': 'प्रोफ़ाइल',
  'operators.namePlaceholder': 'पैकर / सुपरवाइज़र का नाम',
  'operators.roleOperator': 'ऑपरेटर',
  'operators.roleSupervisor': 'सुपरवाइज़र',
  'operators.pinPlaceholder': '4-6 अंक का PIN',
  'operators.addButton': 'प्रोफ़ाइल जोड़ें',
  'operators.status.added': 'स्थानीय ऑपरेटर प्रोफ़ाइल सेव हो गई',
  'operators.error.invalid': 'ऑपरेटर प्रोफ़ाइल नहीं जोड़ी जा सकी',
  'operators.col.name': 'ऑपरेटर',
  'operators.col.parcels': 'पार्सल',
  'operators.col.avgSec': 'औसत समय',
  'operators.col.flagged': 'फ़्लैग्ड',
  'operators.col.claimRate': 'क्लेम दर',
  'operators.col.reviewPending': 'ऑडिट लंबित',

  // ==========================================
  // Phase 3: Command Center (Reconcile, Risk, D2C Import, Escalation)
  // ==========================================
  'phase3.title': 'सेलर कमांड सेंटर',
  'phase3.subtitle':
    'स्थानीय सेटलमेंट ऑडिट, SKU/कूरियर जोखिम विश्लेषण और D2C CSV इम्पोर्ट — बिना क्लाउड या बैंक लॉगिन के।',
  'phase3.tab.reconcile': 'सेटलमेंट ऑडिट',
  'phase3.tab.risk': 'जोखिम विश्लेषण',
  'phase3.tab.import': 'D2C CSV इम्पोर्ट',
  'phase3.reconcile.uploadTitle': 'मार्केटप्लेस सेटलमेंट CSV चुनें',
  'phase3.reconcile.uploadHint':
    'अदत्त डिस्पैच, गायब RTO, कम भुगतान और नेगेटिव कटौती को अपने कंप्यूटर पर खोजें।',
  'phase3.reconcile.uploadButton': 'सेटलमेंट CSV जाँचें',
  'phase3.reconcile.noRows': 'इस CSV में कोई वैध सेटलमेंट पंक्ति नहीं मिली।',
  'phase3.reconcile.done': 'सेटलमेंट ऑडिट पूर्ण',
  'phase3.reconcile.error': 'सेटलमेंट CSV नहीं पढ़ी जा सकी। फ़ाइल एन्कोडिंग जाँचकर फिर प्रयास करें।',
  'phase3.reconcile.alreadyClaimed': 'यह AWB पहले ही ClaimRadar में मौजूद है।',
  'phase3.reconcile.pushed': 'ClaimRadar में जोड़ा गया',
  'phase3.reconcile.pushError': 'यह अंतर ClaimRadar में नहीं जोड़ा जा सका।',
  'phase3.risk.skuTitle': 'अधिक रिटर्न / क्लेम वाले SKUs',
  'phase3.risk.courierTitle': 'कूरियर क्षति व हानि लीडरबोर्ड',
  'phase3.risk.empty': 'अभी कोई क्लेम दर्ज नहीं है — विश्लेषण आपके अपने डेटा से अपने-आप बनता है।',
  'phase3.import.uploadTitle': 'Shopify / WooCommerce / Shiprocket CSV इम्पोर्ट करें',
  'phase3.import.uploadHint':
    'तुरंत AWB बारकोड मैचिंग के लिए ऑर्डर सीधे स्थानीय IndexedDB मेमोरी में लोड करें।',
  'phase3.import.uploadButton': 'ऑर्डर CSV इम्पोर्ट करें',
  'phase3.import.done': 'D2C ऑर्डर इम्पोर्ट हुए',
  'phase3.import.noRows': 'इस CSV में कोई वैध ऑर्डर पंक्ति नहीं मिली।',
  'phase3.import.error': 'ऑर्डर CSV नहीं पढ़ी जा सकी। हेडर जाँचकर फिर प्रयास करें।',
  'escalation.label': 'एस्केलेशन लैडर',
  'escalation.whatsapp': 'WhatsApp प्रूफ़ कॉपी करें',

  // ==========================================
  // Phase 4: Voice TTS, Cancel Watchlist, 6-Angle, P&L, Volumetric, Stepper
  // ==========================================
  'voice.toggleLabel': 'वॉइस कॉलआउट चालू या बंद करें',
  'voice.on': 'वॉइस चालू',
  'voice.off': 'वॉइस बंद',
  'cancelWatch.toolbarButton': 'कैंसल वॉचलिस्ट',
  'cancelWatch.bannerTitle': 'शिप न करें — ऑर्डर रद्द / होल्ड पर है',
  'cancelWatch.title': 'पोस्ट-प्रिंट कैंसिलेशन वॉचलिस्ट',
  'cancelWatch.subtitle':
    'लेबल प्रिंट के बाद रद्द हुए ऑर्डर शिप होने से रोकने के लिए AWB पेस्ट करें या CSV अपलोड करें।',
  'cancelWatch.placeholder': 'AWB पेस्ट करें (प्रति लाइन एक या कॉमा से अलग) या AWB कॉलम वाली CSV…',
  'cancelWatch.uploadCsv': 'कैंसल CSV अपलोड करें',
  'cancelWatch.addButton': 'वॉचलिस्ट में जोड़ें',
  'cancelWatch.activeList': 'सक्रिय होल्ड / रद्द AWBs',
  'cancelWatch.none': 'अभी कोई रद्द AWB वॉचलिस्ट में नहीं है।',
  'cancelWatch.empty': 'कम से कम एक वैध AWB पेस्ट करें या CSV अपलोड करें।',
  'cancelWatch.added': 'वॉचलिस्ट अपडेट हुई',
  'sixAngle.toolbarButton': '6-एंगल फोटो',
  'sixAngle.title': '6-एंगल गाइडेड फोटो प्रूफ़',
  'sixAngle.subtitle':
    'आगे, पीछे, बाएँ, दाएँ, ऊपर और नीचे की फोटो लेकर एक 3×2 प्रूफ़ शीट PNG बनाएं।',
  'sixAngle.exportButton': '3×2 शीट PNG डाउनलोड करें',
  'sixAngle.empty': 'एक्सपोर्ट से पहले कम से कम एक फोटो जोड़ें।',
  'sixAngle.failed': 'इस ब्राउज़र में प्रूफ़ शीट नहीं बनाई जा सकी।',
  'sixAngle.exported': '6-एंगल प्रूफ़ शीट डाउनलोड हुई',
  'pnl.title': 'SKU लागत (COGS) और शुद्ध लाभ',
  'pnl.missingSku': 'लागत सेव करने से पहले SKU कोड दर्ज करें।',
  'pnl.saved': 'SKU लागत प्रोफ़ाइल सेव हुई',
  'volumetric.title': 'वॉल्यूमेट्रिक वजन ओवरचार्ज जाँच',
  'volumetric.exportButton': 'वेट डिस्प्यूट PDF डाउनलोड करें',
  'volumetric.exported': 'वेट डिस्प्यूट साक्ष्य PDF सेव हो गई',
  'volumetric.divisorLabel': 'डिवाइज़र',
  'volumetric.slabGramsLabel': 'बिलिंग स्लैब (g)',
  'volumetric.ratePerSlabLabel': 'दर / स्लैब (₹, वैकल्पिक)',
  'volumetric.ratePlaceholder': 'कैरियर रेट कार्ड से',
  'volumetric.breakdown':
    'वॉल्यूम: {volumetric}g · कच्चा वजन: {raw}g · अपेक्षित स्लैब: {expectedSlab}g · बिल किया स्लैब: {actualSlab}g · अतिरिक्त स्लैब: {slabs}',
  'volumetric.sameSlabZero':
    'एक ही {slab}g बिलिंग स्लैब — ₹0 स्लैब ओवरचार्ज (विवाद की आवश्यकता नहीं)',
  'volumetric.estimatedOvercharge': 'अनुमानित ओवरचार्ज: {amount}',
  'volumetric.enterRateHint': '₹ ओवरचार्ज जानने के लिए ऊपर अपने कैरियर रेट कार्ड से स्लैब दर दर्ज करें।',
  'portalStepper.label': 'पोर्टल क्विक कॉपी',

  // ==========================================
  // Phase 5: Vault Ops (Restock Queue, Rack/Bin Map, RTO Pincodes)
  // ==========================================
  'vaultOps.restockTitle': 'रिटर्न रीस्टॉक और क्वारंटाइन',
  'vaultOps.exportRestockCsv': 'रीस्टॉक शीट CSV डाउनलोड करें',
  'vaultOps.restockExported': 'रीस्टॉक क्यू CSV एक्सपोर्ट हुई',
  'vaultOps.binsTitle': 'SKU रैक/बिन और वजन मैप',
  'vaultOps.binsHint': 'CSV अपलोड करें जिसमें कॉलम हों: SKU, Rack/Bin, Expected Weight (g)।',
  'vaultOps.binsUpload': 'SKU बिन CSV इम्पोर्ट करें',
  'vaultOps.binsEmpty': 'कोई वैध SKU पंक्ति नहीं मिली। SKU कॉलम हेडर शामिल करें।',
  'vaultOps.binsSaved': 'SKU बिन लोकेशन अपडेट हुई',
  'vaultOps.rtoTitle': 'हाई-RTO पिनकोड वॉचलिस्ट',
  'vaultOps.rtoEmpty': 'कम से कम एक सही 6-अंक का भारतीय पिनकोड दर्ज करें।',
  'vaultOps.rtoSaved': 'RTO पिनकोड वॉचलिस्ट अपडेट हुई',
  'vaultOps.statusRestock': 'रीस्टॉक',
  'vaultOps.statusQuarantine': 'क्वारंटाइन',
  'vaultOps.statusDispute': 'विवाद',
  'vaultOps.rtoPlaceholder': 'उदा. 110001, 400001',
  'vaultOps.skuCount': '{count} SKU',
  'vaultOps.pincodeCount': '{count} पिनकोड',

  // ==========================================
  // Complete i18n: SkuPnlPanel & CommandCenterPanel
  // ==========================================
  'pnl.skuPlaceholder': 'SKU',
  'pnl.cogsPlaceholder': 'लागत (COGS) ₹',
  'pnl.packPlaceholder': 'पैकिंग ₹',
  'pnl.adsPlaceholder': 'विज्ञापन ₹',
  'pnl.colSku': 'SKU',
  'pnl.colUnits': 'इकाइयाँ',
  'pnl.colRev': 'बिक्री',
  'pnl.colNet': 'शुद्ध',
  'pnl.colMargin': 'मार्जिन',
  'volumetric.lenLabel': 'लंबाई (cm)',
  'volumetric.widLabel': 'चौड़ाई (cm)',
  'volumetric.heiLabel': 'ऊँचाई (cm)',
  'volumetric.actualLabel': 'असली वजन (g)',
  'volumetric.billedLabel': 'बिल किया वजन (g)',
  'phase3.reconcile.discrepancyCount': '{count} अंतर मिले',
  'phase3.reconcile.rowsParsed': 'पढ़ी गई पंक्तियाँ',
  'phase3.reconcile.matchedOrders': 'मैच हुए ऑर्डर',
  'phase3.reconcile.totalSettled': 'कुल सेटल राशि',
  'phase3.reconcile.flaggedGap': 'फ़्लैग किया अंतर',
  'phase3.reconcile.colAwb': 'AWB',
  'phase3.reconcile.colType': 'प्रकार',
  'phase3.reconcile.colDetail': 'विवरण',
  'phase3.reconcile.colGap': 'अंतर',
  'phase3.reconcile.colAction': 'कार्रवाई',
  'phase3.reconcile.claimButton': 'क्लेम',
  'phase3.risk.colSku': 'SKU',
  'phase3.risk.colClaims': 'क्लेम',
  'phase3.risk.colRate': 'दर',
  'phase3.risk.colClaimed': 'दावा राशि',
  'phase3.risk.colCourier': 'कूरियर',
  'phase3.risk.colDispatches': 'डिस्पैच',
  'phase3.risk.colWeightDiff': 'वजन Δ',
  'phase3.risk.colSealDiff': 'सील Δ',
  'phase3.import.ordersLoaded': '{count} ऑर्डर लोड हुए',
  'phase3.import.summary': 'स्थानीय मेमोरी में {count} ऑर्डर इम्पोर्ट हुए',
  'phase3.import.summarySkipped': 'स्थानीय मेमोरी में {count} ऑर्डर इम्पोर्ट हुए ({skipped} छोड़े गए)।',

  // ==========================================
  // Complete i18n: Settings Page
  // ==========================================
  'settings.kicker': 'वर्कस्टेशन',
  'settings.title': 'सेटिंग्स',
  'settings.subtitle': 'वॉल्ट, पेयरिंग, डेटा और जानकारी — सब कुछ इसी कंप्यूटर पर रहता है',
  'settings.lang.enSub': 'डिफ़ॉल्ट इंटरफ़ेस भाषा',
  'settings.lang.hiSub': 'भारतीय विक्रेताओं के लिए',
  'settings.lang.savedEn': 'भाषा अंग्रेज़ी में बदली गई',
  'settings.lang.savedHi': 'भाषा हिन्दी में बदली गई',
  'settings.pseudo.enabled': 'स्यूडो-लोकलाइज़ेशन चालू किया गया',
  'settings.pseudo.disabled': 'स्यूडो-लोकलाइज़ेशन बंद किया गया',
  'settings.pseudo.desc':
    '360px चौड़ाई जाँचने के लिए टेक्स्ट को अतिरिक्त अक्षरों से बढ़ाया जाता है।',
  'settings.pseudo.label': 'स्यूडो-लोकलाइज़ेशन (360px टेक्स्ट ओवरफ़्लो जाँच)',
  'settings.pseudo.hint':
    'कटते या बिगड़ते लेआउट को पकड़ने के लिए सभी लेबल को बढ़ाकर दिखाता है।',
  'settings.vault.title': 'सबूत वॉल्ट',
  'settings.vault.sub': 'जहाँ {AWB}_Video.mp4 और फोटो कोलाज सहेजे जाते हैं',
  'settings.vault.connected': 'कनेक्टेड — सीधे डिस्क पर सेव हो रहा है',
  'settings.vault.permission': 'दोबारा अनुमति की आवश्यकता है',
  'settings.vault.downloads': 'डाउनलोड फ़ॉलबैक सक्रिय है',
  'settings.vault.unset': 'अभी सेट नहीं है',
  'settings.vault.reconnect': 'दोबारा जोड़ें',
  'settings.vault.connect': 'फ़ोल्डर जोड़ें',
  'settings.vault.folderHintPrefix': 'अपना',
  'settings.vault.folderHintSuffix':
    'फ़ोल्डर एक बार चुनें — इसके बाद फ़ाइलें बिना अपलोड सीधे डिस्क पर सेव होंगी।',
  'settings.vault.toastConnected': 'वॉल्ट कनेक्ट हो गया',
  'settings.vault.toastConnectedBody': 'वीडियो और कोलाज अब सीधे डिस्क पर सेव होंगे।',
  'settings.vault.toastDownloads': 'डाउनलोड फ़ॉलबैक उपयोग हो रहा है',
  'settings.vault.toastDownloadsBody': 'इस ब्राउज़र में सीधा फ़ोल्डर एक्सेस उपलब्ध नहीं है।',
  'settings.vault.toastCancelled': 'वॉल्ट कनेक्शन रद्द किया गया',
  'settings.phone.title': 'फ़ोन-एज़-स्कैनर साथी',
  'settings.phone.sub': 'इस पैकिंग टेबल पर बारकोड स्कैन करने के लिए फ़ोन कैमरा जोड़ें',
  'settings.phone.ready':
    'वायरलेस फ़ोन पेयरिंग तैयार है — पेयरिंग सत्र शुरू करने के लिए रिकॉर्डर खोलें।',
  'settings.phone.previewQr': 'पेयरिंग QR प्रारूप देखें',
  'settings.phone.sampleQrAlt': 'नमूना पेयरिंग QR',
  'settings.phone.sampleQrNote':
    'नमूना — रिकॉर्डर हर सत्र के लिए नया 6-अंक का रूम कोड बनाता है।',
  'settings.phone.notConfigured': 'सक्रिय नहीं है',
  'settings.phone.notConfiguredBody':
    'इस बिल्ड में वायरलेस फ़ोन पेयरिंग सक्रिय नहीं है। USB बारकोड गन या वेबकैम का उपयोग करें।',
  'settings.phone.usbHint': 'USB / ब्लूटूथ HID गन: प्लग एंड प्ले, कोई सेटअप नहीं।',
  'settings.scanner.title': 'बारकोड और USB स्कैनर',
  'settings.scanner.sub':
    'कीबोर्ड-वेज गन, सफ़िक्स टर्मिनेटर और डुप्लीकेट डिबाउंस सेट करें',
  'settings.scanner.desc':
    'तेज़ USB लेज़र गन, ब्लूटूथ स्कैनर और फ़ोन/वेबकैम स्कैनिंग समर्थित है।',
  'settings.scanner.openWorkbench': 'स्कैनर टेस्ट वर्कबेंच',
  'settings.scanner.suffixLabel': 'सफ़िक्स टर्मिनेटर',
  'settings.scanner.suffixEnterOrTab': 'Enter या Tab (सामान्य डिफ़ॉल्ट)',
  'settings.scanner.suffixEnter': 'केवल Enter',
  'settings.scanner.suffixTab': 'केवल Tab',
  'settings.scanner.suffixNone': 'कोई नहीं (टाइमआउट बर्स्ट)',
  'settings.scanner.minLenLabel': 'न्यूनतम बारकोड लंबाई',
  'settings.scanner.debounceLabel': 'डुप्लीकेट डिबाउंस (ms)',
  'settings.scanner.caseLabel': 'अक्षर केस नियम',
  'settings.scanner.caseUpper': 'UPPERCASE (मानक)',
  'settings.scanner.caseLower': 'lowercase (छोटे अक्षर)',
  'settings.scanner.casePreserve': 'मूल केस बनाए रखें',
  'settings.scanner.stripNoiseLabel': 'AIM सिम्बोलॉजी और कंट्रोल नॉइज़ हटाएं',
  'settings.scanner.stripNoiseHint':
    ']C1 हेडर, अदृश्य कंट्रोल बाइट्स और खाली जगह साफ़ करता है',
  'settings.sound.title': 'स्कैनर ध्वनि',
  'settings.sound.sub': 'स्कैन · शुरू · सेव · फ़्लैग पर बीप',
  'settings.sound.enableLabel': 'ऑडियो फ़ीडबैक चालू करें',
  'settings.sound.enableHint':
    'स्पष्ट बीप ताकि पैकर को बार-बार स्क्रीन देखने की ज़रूरत न पड़े',
  'settings.recorder.title': 'रिकॉर्डर सीमाएँ और प्राथमिकताएँ',
  'settings.recorder.sub': 'लक्षित आकार और अवधि सुरक्षा (उपयोगकर्ता-सेट पैकेजिंग सीमाएँ)',
  'settings.recorder.targetSizeLabel': 'लक्षित वीडियो आकार (MB)',
  'settings.recorder.targetSizeUnit': 'MB पसंदीदा लक्ष्य',
  'settings.recorder.targetSizeHint':
    'पैकेजिंग आकार प्राथमिकता। किसी मार्केटप्लेस की आकार सीमा का दावा नहीं किया जाता।',
  'settings.recorder.maxDurationLabel': 'अधिकतम रिकॉर्डिंग अवधि सुरक्षा',
  'settings.recorder.maxDurationUnit': 'मिनट (अकेली छोड़ी रिकॉर्डिंग स्वतः रोकता है)',
  'settings.recorder.maxDurationHint':
    'यदि पैकिंग स्टेशन खुला रह जाए तो रिकॉर्डिंग को सुरक्षित रोककर सेव करता है।',
  'settings.claimWindows.title': 'मार्केटप्लेस क्लेम दाखिल करने की समय-सीमा',
  'settings.claimWindows.sub':
    'प्रत्येक मार्केटप्लेस के विवाद घंटे। सभी डिफ़ॉल्ट मानों की पुष्टि ज़रूरी है।',
  'settings.claimWindows.note':
    'खराब/क्षतिग्रस्त रिटर्न के लिए विवाद समय-सीमा। कस्टम घंटे तुरंत ClaimRadar काउंटडाउन अपडेट करते हैं।',
  'settings.claimWindows.customBadge': 'कस्टम',
  'settings.claimWindows.officialHelp': 'आधिकारिक सेलर सहायता',
  'settings.claimWindows.noOfficialLink': 'कोई आधिकारिक लिंक नहीं',
  'settings.claimWindows.defaultHours': 'डिफ़ॉल्ट: {hours} घंटे',
  'settings.claimWindows.hoursLabel': '{name} क्लेम समय-सीमा (घंटे)',
  'settings.claimWindows.hoursUnit': 'घंटे',
  'settings.claimWindows.resetOneAria': '{name} को डिफ़ॉल्ट पर रीसेट करें',
  'settings.claimWindows.resetOneTitle': 'डिफ़ॉल्ट पर रीसेट करें',
  'settings.claimWindows.resetAll': 'सभी क्लेम समय-सीमाएँ डिफ़ॉल्ट पर रीसेट करें',
  'settings.claimWindows.toastUpdated': 'क्लेम समय-सीमा अपडेट हुई',
  'settings.claimWindows.toastUpdatedBody':
    '{name} को {hours} घंटे पर सेट किया गया। मौजूदा क्लेम फिर से गणना किए गए।',
  'settings.claimWindows.toastResetOne': 'क्लेम समय-सीमा रीसेट हुई',
  'settings.claimWindows.toastResetOneBody':
    '{name} डिफ़ॉल्ट पर वापस आया। मौजूदा क्लेम फिर से गणना किए गए।',
  'settings.claimWindows.toastResetAll': 'सभी क्लेम समय-सीमाएँ डिफ़ॉल्ट पर रीसेट की गईं',
  'settings.data.title': 'डेटा और बैकअप',
  'settings.data.sub': 'स्थानीय रिकॉर्ड — मीडिया डिस्क पर ही रहता है',
  'settings.data.exportJson': 'JSON बैकअप डाउनलोड करें',
  'settings.data.wipeDb': 'डेटाबेस साफ़ करें',
  'settings.data.wipeConfirm':
    'क्या इस कंप्यूटर से सारा {brand} डेटा (लेबल, रिकॉर्डिंग इंडेक्स, क्लेम, लाइसेंस) हटाएँ? डिस्क पर सेव वीडियो फ़ाइलें सुरक्षित रहेंगी।',
  'settings.data.wipeHint':
    'साफ़ करने से लेबल मेमोरी और क्लेम सूची हट जाएगी — पहले बैकअप डाउनलोड करें।',
  'settings.data.backupExported': 'बैकअप डाउनलोड हुआ',
  'settings.data.backupExportedBody': 'सभी 13 स्थानीय डेटाबेस तालिकाएँ (बिना वीडियो फ़ाइलें) JSON के रूप में सहेजी गईं।',
  'settings.data.restoreJson': 'बैकअप रीस्टोर करें',
  'settings.data.noVideoNote':
    'यह बैकअप केवल आपके ऑर्डर इंडेक्स, क्लेम और लेज़र रिकॉर्ड सहेजता है — वीडियो फ़ाइलें नहीं। अपने स्थानीय वॉल्ट फ़ोल्डर की हमेशा अलग कॉपी रखें।',
  'settings.data.restorePreviewTitle': 'बैकअप पूर्वावलोकन ({total} रिकॉर्ड)',
  'settings.data.restoreConfirm': 'मर्ज रीस्टोर की पुष्टि करें',
  'settings.data.restoreCancel': 'रद्द करें',
  'settings.data.restoreSuccess': 'बैकअप सुरक्षित रूप से रीस्टोर हुआ',
  'settings.data.restoreSuccessBody':
    '{inserted} जोड़े गए, {updated} अपडेट हुए, {skipped} नए स्थानीय रिकॉर्ड सुरक्षित रखे गए।',
  'settings.data.restoreFailed': 'बैकअप रीस्टोर विफल रहा',
  'recorder.lowDisk.title': 'स्टोरेज लगभग भर गया है',
  'recorder.lowDisk.body':
    'स्टोरेज लगभग भर गया है — लंबी क्लिप रिकॉर्ड करने से पहले डिस्क स्पेस खाली करें या सेटिंग्स में बाहरी ड्राइव कनेक्ट करें।',
  'settings.tour.title': 'वॉकथ्रू और सेटअप गाइड',
  'settings.tour.sub':
    '1-मिनट का गाइडेड टूर दोबारा देखें या मार्केटप्लेस, वॉल्ट और स्कैनर सेट करें',
  'settings.tour.body':
    'इस स्टेशन को बाद में उपयोग करने वाला कोई भी व्यक्ति कभी भी टूर या 3-चरणीय सेटअप गाइड चला सकता है।',
  'settings.tour.startButton': '1-मिनट टूर देखें',
  'settings.tour.restartButton': 'ऑनबोर्डिंग फिर शुरू करें',
  'settings.telemetry.title': 'गुमनाम उत्पाद विश्लेषण और त्रुटि रिपोर्टिंग',
  'settings.telemetry.sub': 'पूरी तरह वैकल्पिक। शून्य व्यक्तिगत डेटा, शून्य AWB, शून्य ऑर्डर ID, शून्य SKU',
  'settings.telemetry.toggleLabel':
    'गुमनाम माइलस्टोन आँकड़े और साफ़ त्रुटि रिपोर्ट साझा करें',
  'settings.telemetry.toggleHint':
    '{brand} की विश्वसनीयता बढ़ाने में मदद करता है। डिफ़ॉल्ट रूप से बंद है।',
  'settings.telemetry.enabledTitle': 'विश्लेषण और त्रुटि रिपोर्टिंग चालू हुई',
  'settings.telemetry.disabledTitle': 'विश्लेषण और त्रुटि रिपोर्टिंग बंद हुई',
  'settings.telemetry.enabledBody':
    'केवल 5 माइलस्टोन इवेंट और साफ़ की गई त्रुटि जानकारी साझा की जाएगी।',
  'settings.telemetry.disabledBody': 'निजी मोड सक्रिय। कोई टेलीमेट्री नहीं भेजी जाती।',
  'settings.telemetry.collectedHeading': 'क्या एकत्र किया जाता है (केवल चालू होने पर):',
  'settings.telemetry.collectedMilestonesLabel': 'केवल 5 माइलस्टोन इवेंट:',
  'settings.telemetry.collectedMilestonesBody':
    'ऑनबोर्डिंग पूर्ण, पहला लेबल एक्सपोर्ट, पहली रिकॉर्डिंग सेव, पेवॉल दृश्य, खरीद प्रारंभ।',
  'settings.telemetry.collectedErrorsLabel': 'साफ़ की गई त्रुटि रिपोर्ट:',
  'settings.telemetry.collectedErrorsBody':
    'स्टैक ट्रेस जिनमें सभी ट्रैकिंग नंबर (AWB), ऑर्डर ID, SKU और फ़ाइल पथ पूरी तरह हटाए जाते हैं।',
  'settings.telemetry.neverHeading': 'क्या कभी एकत्र या अपलोड नहीं किया जाता:',
  'settings.telemetry.neverLabels': 'कोई शिपिंग लेबल, PDF या ग्राहक पता नहीं।',
  'settings.telemetry.neverMedia':
    'कोई पैकिंग या अनबॉक्सिंग वीडियो या फोटो नहीं (फ़ाइलें सीधे आपकी हार्ड ड्राइव पर सेव होती हैं)।',
  'settings.telemetry.neverPii': 'कोई व्यक्तिगत नाम, फ़ोन नंबर या ईमेल पता नहीं।',
  'settings.legal.title': 'कानूनी और सहायता',
  'settings.legal.sub': 'गोपनीयता, शर्तें, रिफंड और तकनीकी सहायता — पूरी पारदर्शिता',
  'settings.legal.privacy': 'गोपनीयता नीति (ज़ीरो-क्लाउड)',
  'settings.legal.terms': 'सेवा की शर्तें',
  'settings.legal.refund': 'रिफंड और रद्दीकरण',
  'settings.legal.support': 'सहायता और डायग्नोस्टिक्स',
  'settings.legal.hint':
    'तुरंत सेटअप मदद या समस्या समाधान चाहिए? सीधे WhatsApp और निजी डायग्नोस्टिक रिपोर्ट के लिए सहायता खोलें।',
  'settings.about.title': 'ऐप के बारे में',
  'settings.about.summary':
    'भारतीय ई-कॉमर्स विक्रेताओं के लिए लोकल-फ़र्स्ट डेस्कटॉप ऐप। लेबल क्रॉप करें, अनकट बारकोड-सत्यापित पैकिंग वीडियो रिकॉर्ड करें और रिटर्न क्लेम समय-सीमा ट्रैक करें — सब कुछ इसी कंप्यूटर पर।',
  'settings.about.installPrefix': 'ऐप के रूप में इंस्टॉल करें:',
  'settings.about.installSteps': 'Chrome → ⋮ → Install {brand}…',
  'settings.about.installSuffix': 'पहली बार लोड होने के बाद पूरी तरह ऑफ़लाइन काम करता है।',
  'settings.about.storageLine': 'संग्रहण: स्थानीय डिस्क वॉल्ट और ब्राउज़र डेटाबेस',
  'settings.about.zeroServer': '₹0 सर्वर लागत',
  'settings.about.techDisclosure': 'तकनीकी डायग्नोस्टिक्स',
  'settings.about.techStack':
    'इंजन स्टैक: PDF प्रोसेसिंग pdfjs + pdf-lib से, बारकोड स्कैनिंग नेटिव BarcodeDetector व ZXing फ़ॉलबैक से, वीडियो रिकॉर्डिंग कैनवास कम्पोज़िटिंग + MediaRecorder (~1.2 Mbps) से, संग्रहण IndexedDB + File System Access API से।',
  'settings.about.techPairingEnv':
    'वैकल्पिक फ़ोन पेयरिंग बिल्ड फ़्लैग: VITE_SUPABASE_URL और VITE_SUPABASE_ANON_KEY (Supabase Realtime broadcast)। स्थिति: {status}।',
  'settings.about.techPairingConfigured': 'कॉन्फ़िगर है',
  'settings.about.techPairingUnset': 'सेट नहीं है',
  'settings.report.button': 'समस्या रिपोर्ट भेजें',
  'settings.report.modalTitle': 'गोपनीयता-सुरक्षित समस्या रिपोर्ट',
  'settings.report.modalSub':
    'भेजने से पहले नीचे पूरी रिपोर्ट देख लें। इसमें कोई AWB, ऑर्डर ID, SKU, ग्राहक नाम, फ़ाइल पथ या वीडियो शामिल नहीं है।',
  'settings.report.openWhatsApp': 'WhatsApp में खोलें',
  'settings.report.openEmail': 'ईमेल में खोलें',
  'settings.report.close': 'बंद करें',
  'license.revokedNotice':
    'आपका पेड लाइसेंस रिफंड या रद्द कर दिया गया है, इसलिए यह कंप्यूटर फ्री प्लान पर आ गया है। यदि यह गलती है तो सहायता से संपर्क करें।',
  'workspace.dailyMode': 'दैनिक मोड',
  'workspace.allTools': 'सभी टूल्स',
  'workspace.advancedTools': 'एडवांस वेयरहाउस टूल्स',
  'featureGate.defaultDesc':
    '{plan} में शामिल है। इस कंप्यूटर पर इस टूल को अनलॉक करने के लिए अपना लोकल लाइसेंस अपग्रेड करें।',
  'featureGate.unlockWith': '{plan} से अनलॉक करें',
  'license.seatLimitNotice':
    'यह लाइसेंस पहले से अधिकतम कंप्यूटरों ({maxSeats}) पर सक्रिय है। पुराना डिवाइस हटाएँ या सहायता से संपर्क करें।',
  'dbRecovery.quotaTitle': 'ब्राउज़र स्टोरेज लगभग भर गया है',
  'dbRecovery.corruptTitle': 'लोकल ऐप डेटाबेस की जाँच ज़रूरी है',
  'dbRecovery.videosSafeSubtitle': 'आपके वॉल्ट फ़ोल्डर में सेव सभी पैकिंग वीडियो सुरक्षित हैं।',
  'dbRecovery.quotaBody':
    'नए लेबल या क्लेम रिकॉर्ड सेव करने के लिए ब्राउज़र में जगह समाप्त हो गई है।',
  'dbRecovery.corruptBody':
    'ब्राउज़र क्रैश या अपडेट के बाद Chrome स्थानीय लेबल/क्लेम डेटाबेस को पढ़ नहीं सका।',
  'dbRecovery.nextStepsHeading': 'आगे क्या करें',
  'dbRecovery.quotaStep1': 'अपनी C: ड्राइव में खाली जगह बनाएँ या अतिरिक्त ब्राउज़र टैब बंद करें।',
  'dbRecovery.quotaStep2': 'Settings → Data & backups खोलकर अपने रिकॉर्ड का JSON बैकअप सेव करें।',
  'dbRecovery.corruptStep1': 'अन्य SABOOT टैब बंद करें और नीचे ऐप रीलोड करें दबाएँ।',
  'dbRecovery.corruptStep2':
    'यदि समस्या फिर आए तो साइट डेटा साफ़ करने से पहले बैकअप लें और सहायता से संपर्क करें।',
  'dbRecovery.vaultSafeNote': 'SABOOT आपके लोकल वॉल्ट फ़ोल्डर से वीडियो फ़ाइलें कभी नहीं हटाता।',
  'dbRecovery.reloadButton': 'ऐप रीलोड करें',

  // ==========================================
  // Optional Paid Account Login & Seat Management
  // ==========================================
  'account.sectionTitle': 'अकाउंट और जुड़े हुए PC',
  'account.sectionSub': 'पेड लाइसेंस ऑटो-एक्टिवेट करने और PC सीट मैनेज करने के लिए वैकल्पिक लॉगिन। फ्री टूल्स बिना लॉगिन चलते हैं।',
  'account.privacyNote': 'केवल आपका ईमेल, लाइसेंस स्थिति और हैश किए गए PC सीट ID सिंक होते हैं। वीडियो, लेबल, AWB, ऑर्डर और खरीदार डेटा कभी इस PC से बाहर नहीं जाते।',
  'account.signInHeading': 'अपना लाइसेंस जोड़ने के लिए साइन इन करें (Email OTP / Google)',
  'account.signInSub': 'साइन इन करने से आपकी Razorpay खरीद अपने-आप आपके अकाउंट से जुड़ जाती है।',
  'account.emailPlaceholder': 'you@yourstore.in',
  'account.sendCode': '6-अंक का कोड भेजें',
  'account.codePlaceholder': '6-अंक का कोड दर्ज करें',
  'account.verifyCode': 'सत्यापित करें व साइन इन करें',
  'account.changeEmail': 'ईमेल बदलें',
  'account.continueGoogle': 'Google से जारी रखें',
  'account.codeSent': 'आपके ईमेल पर 6-अंक का साइन-इन कोड भेज दिया गया है।',
  'account.signedInAs': '{email} के रूप में साइन इन',
  'account.syncNow': 'लाइसेंस अभी सिंक करें',
  'account.ivePaidActivate': 'मैंने भुगतान कर दिया — ऑटोमैटिक एक्टिवेट करें',
  'account.noPaidLicense': 'इस ईमेल के लिए अभी कोई सक्रिय पेड लाइसेंस नहीं मिला।',
  'account.activatedAuto': 'इस PC पर लाइसेंस अपने-आप एक्टिवेट हो गया!',
  'account.seatsUsed': '{used} / {total} PC',
  'account.removePc': 'PC हटाएँ',
  'account.pcRemoved': 'PC लाइसेंस से हटा दिया गया। यह सीट अब खाली है।',
  'account.signOut': 'साइन आउट',
  'account.signOutNote': 'साइन आउट करने से लोकल वॉल्ट वीडियो या रिकॉर्ड कभी नहीं हटते।',
  'account.noDevices': 'अभी कोई PC जुड़ा नहीं है।',
  'account.pasteKeyAlt': 'पहले से ऑफ़लाइन लाइसेंस की है? नीचे पेस्ट करें।',
  'account.expiresLabel': 'समाप्ति',
  'account.continueWithoutSignIn': 'बिना साइन इन किए Razorpay पर जाएँ',
  'account.err.sendOtp': 'OTP नहीं भेजा जा सका। अपना ईमेल जांचें और फिर प्रयास करें।',
  'account.err.invalidCode': 'गलत या समय-समाप्त कोड। अपने ईमेल का नवीनतम 6-अंक का कोड दर्ज करें।',
  'account.err.googleFailed': 'Google साइन-इन विफल रहा। कृपया फिर प्रयास करें या ईमेल OTP चुनें।',
  'account.err.seatLimit': 'सभी PC सीटें उपयोग में हैं। नीचे कोई पुराना PC हटाएँ और फिर प्रयास करें।',
  'account.err.activationFailed': 'एक्टिवेशन विफल रहा। फिर प्रयास करें या ऑफ़लाइन लाइसेंस की पेस्ट करें।',
  'account.err.removePcFailed': 'PC नहीं हटाया जा सका। इंटरनेट कनेक्शन जांचें और फिर प्रयास करें।',

  // ==========================================
  // Tier Locking, Upgrade & Double-Payment Guard
  // ==========================================
  'tier.currentActive': 'वर्तमान प्लान सक्रिय है',
  'tier.alreadyIncluded': 'आपके प्लान में पहले से शामिल',
  'tier.alreadyPurchasedBadge': 'शामिल',
  'tier.currentBadge': 'सक्रिय',
  'tier.upgradeTo': '{plan} में अपग्रेड करें',
  'tier.buyPlan': '{plan} खरीदें',
  'tier.buyViaRazorpay': 'Razorpay से {plan} खरीदें',
  'tier.upgradeViaRazorpay': 'Razorpay से {plan} में अपग्रेड करें',
  'tier.highestPlanTitle': 'आप हमारे सबसे ऊँचे प्लान पर हैं — {plan}',
  'tier.highestPlanDesc':
    'SmartLabel, Packing Recorder, ClaimRadar Pro और Warehouse 3-Table के सभी फ़ीचर इस PC पर पहले से अनलॉक हैं। दोबारा भुगतान करने की ज़रूरत नहीं है।',
  'tier.noDoublePayNotice':
    'आपका वर्तमान प्लान ({current}) पहले से सक्रिय है। दोहरे भुगतान से बचने के लिए वर्तमान और निचले प्लान लॉक रखे गए हैं।',
  'tier.lockedBadge': 'लॉक · {plan}',
  'tier.lockedFeatureReason': '{feature} सुविधा {plan} और उससे ऊँचे प्लान में शामिल है।',
  'tier.upgradeButton': '{plan} में अपग्रेड करें',

  // ==========================================
  // Payment & Activation Status Modals
  // ==========================================
  'payment.activatedTitle': '{plan} एक्टिवेट हो गया!',
  'payment.activatedSubtitle': 'आपका ऑफ़लाइन लाइसेंस सत्यापित हो चुका है और इस PC पर तैयार है।',
  'payment.movedTitle': 'लाइसेंस इस PC पर स्थानांतरित हो गया',
  'payment.movedSubtitle': 'आपका सक्रिय प्लान सफलतापूर्वक इस PC पर ले आया गया है।',
  'payment.upgradedTitle': '{plan} में अपग्रेड पूरा!',
  'payment.upgradedSubtitle': 'आपके नए ऊँचे प्लान के फ़ीचर तुरंत अनलॉक हो गए हैं।',
  'payment.detailPlan': 'सक्रिय प्लान',
  'payment.detailSeats': 'PC सीटें',
  'payment.detailValidUntil': 'वैधता समाप्त',
  'payment.detailPaymentId': 'भुगतान संदर्भ',
  'payment.detailOfflineNote':
    'ES256 क्रिप्टोग्राफ़िक हस्ताक्षर से स्थानीय रूप से सत्यापित। काम करने के लिए इंटरनेट ज़रूरी नहीं।',
  'payment.startWorking': 'फ़ीचर उपयोग शुरू करें',
  'payment.checkoutOpenedTitle': 'चेकआउट नए टैब में खुला',
  'payment.checkoutOpenedSubtitle':
    'नए टैब में सुरक्षित भुगतान पूरा करें। दोहरे शुल्क से बचने के लिए Buy दोबारा न दबाएँ।',
  'payment.checkoutOpenedBody':
    '{plan} ({amount}) का भुगतान पूरा होने के बाद इस विंडो पर लौटें। ऑटो-एक्टिवेशन के लिए साइन इन करें या ईमेल में आई लाइसेंस की पेस्ट करें।',
  'payment.ivePaidButton': 'लाइसेंस की पेस्ट करें',
  'payment.doneClose': 'बंद करें',
  'payment.pendingTitle': 'भुगतान की पुष्टि लंबित है',
  'payment.pendingSubtitle':
    'Razorpay से अभी अंतिम पुष्टि नहीं मिली है। कृपया दोबारा भुगतान न करें।',
  'payment.pendingBody':
    'UPI या बैंक भुगतान को पुष्टि होने में कुछ मिनट लग सकते हैं। पुष्टि होते ही आपकी ऑफ़लाइन लाइसेंस की ईमेल पर भेजी जाएगी। यदि पैसा कट गया है तो {supportEmail} पर लिखें।',
  'payment.failedTitle': 'भुगतान पूरा नहीं हो सका',
  'payment.failedSubtitle': 'इस PC के प्लान में कोई बदलाव नहीं किया गया।',
  'payment.failedBody':
    'भुगतान रुक गया या पूरा नहीं हो सका। अपना UPI ऐप, कार्ड लिमिट या इंटरनेट जांचकर फिर प्रयास करें। राशि कटने पर आम तौर पर 5–7 कार्य दिवस में वापस आ जाती है या {supportEmail} पर लिखें।',
  'payment.cancelledTitle': 'चेकआउट रद्द किया गया',
  'payment.cancelledSubtitle': 'इस पेज से कोई शुल्क शुरू नहीं हुआ है।',
  'payment.cancelledBody':
    'आप बिना इंटरनेट के Free Forever टूल उपयोग करना जारी रख सकते हैं, या तैयार होने पर अपग्रेड करें।',
  'payment.returnSuccessTitle': 'भुगतान प्राप्त — अपना लाइसेंस एक्टिवेट करें',
  'payment.returnSuccessSubtitle': 'SABOOT चुनने के लिए धन्यवाद। नीचे इस PC पर एक्टिवेशन पूरा करें।',
  'payment.returnSuccessBody':
    'आपका भुगतान सफल लगता है। ईमेल में मिली साइन की गई ऑफ़लाइन लाइसेंस की पेस्ट करें या अकाउंट साइन-इन से तुरंत एक्टिवेट करें।',
  'payment.retryButton': 'पुनः प्रयास करें',
  'payment.contactSupport': '{supportEmail} पर ईमेल करें',
  'payment.viewPlans': 'प्लान देखें',

  // ==========================================
  // Offline Mode Action Modal
  // ==========================================
  'offline.modalTitle': 'इंटरनेट कनेक्शन आवश्यक है',
  'offline.modalSubtitle': 'आप अभी ऑफ़लाइन हैं। इस कार्य के लिए सक्रिय इंटरनेट चाहिए।',
  'offline.actionSummary': 'ऑफ़लाइन रहते हुए "{action}" नहीं चलाया जा सकता।',
  'offline.nextStep':
    'Wi-Fi या मोबाइल डेटा से दोबारा जुड़ें, फिर "कनेक्शन जांचें व पुनः प्रयास करें" दबाएँ। आपका कोई भी स्थानीय डेटा या वीडियो प्रभावित नहीं है।',
  'offline.stillWorksTitle': 'जो अभी भी बिना इंटरनेट काम करता है',
  'offline.stillWorksLabels': 'SmartLabel क्रॉपिंग, सॉर्टिंग और थर्मल PDF एक्सपोर्ट',
  'offline.stillWorksRecorder': 'AWB पैकिंग और रिटर्न अनबॉक्सिंग वीडियो रिकॉर्डिंग',
  'offline.stillWorksVault': 'Evidence Vault प्लेबैक, Claim Kit और लोकल सर्च',
  'offline.stillWorksLicense': 'मौजूदा ES256 ऑफ़लाइन लाइसेंस की पेस्ट करना',
  'offline.retryOnline': 'कनेक्शन जांचें व पुनः प्रयास करें',
  'offline.stillOfflineToast': 'अभी भी ऑफ़लाइन हैं। कृपया Wi-Fi या मोबाइल डेटा जांचें और फिर प्रयास करें।',
  'offline.backOnlineToast': 'इंटरनेट वापस आ गया! आपका कार्य आगे बढ़ाया जा रहा है।',
  'offline.useKeyOffline': 'ऑफ़लाइन लाइसेंस की दर्ज करें',
  'offline.copyInstead': 'टेक्स्ट ऑफ़लाइन कॉपी करें',
  'offline.badgeHint': 'ऑफ़लाइन मोड — क्या ऑफ़लाइन चलता है देखने के लिए क्लिक करें',
  'offline.accountBanner':
    'आप ऑफ़लाइन हैं। साइन-इन, लाइसेंस सिंक और PC सीट हटाने के लिए इंटरनेट चाहिए। आपका मौजूदा लाइसेंस और लोकल वॉल्ट वीडियो सामान्य रूप से चलते रहेंगे।',
  'offline.phoneBanner':
    'आप ऑफ़लाइन हैं। लाइव Wi-Fi पेयरिंग के लिए इंटरनेट चाहिए, पर आप इसी फ़ोन पर वीडियो रिकॉर्ड कर के लोकल डाउनलोड कर सकते हैं।',

  // Primary Camera selector (all tiers)
  'recorder.primaryCam.selectLabel': 'मुख्य कैमरा',
  'recorder.primaryCam.defaultOption': 'डिफ़ॉल्ट कैमरा',
  'recorder.primaryCam.refreshLabel': 'कैमरा सूची रीफ़्रेश करें',
  'recorder.primaryCam.switched': 'मुख्य कैमरा बदल गया',
  'recorder.primaryCam.unavailable': 'चुना गया कैमरा उपलब्ध नहीं है — डेमो मोड चालू है',

  // Recorder main status / banners
  'recorder.status.waitingForScan': 'स्कैन का इंतज़ार है',
  'recorder.status.returnUnboxing': 'रिटर्न अनबॉक्सिंग',
  'recorder.status.returnUnboxingScan': 'रिटर्न अनबॉक्सिंग स्कैन',
  'recorder.status.holdReturnBarcode': 'लौटे हुए पार्सल का बारकोड फ़्रेम में रखें',
  'recorder.status.holdAwbBarcode': 'AWB बारकोड फ़्रेम में रखें',
  'recorder.status.scanReturnPrompt': 'अनबॉक्सिंग शुरू करने के लिए रिटर्न पार्सल का AWB बारकोड स्कैन करें',
  'recorder.status.scanAwbPrompt': 'AWB बारकोड स्कैन करें — या नीचे टाइप कर के Enter दबाएँ',

  // SmartLabel dropzone
  'labels.dropTitle': 'शिपिंग लेबल PDF यहाँ डालें',
  'labels.selectPdfs': 'PDF फ़ाइलें चुनें',
  'labels.trySamples': 'सैंपल लेबल से आज़माएँ',

  // Claim evidence modal
  'claims.evidence.noDispatch90d': 'इस AWB के लिए पिछले 90 दिनों में कोई डिस्पैच रिकॉर्डिंग नहीं मिली।',
  'claims.evidence.noReturnLinked':
    'रिटर्न अनबॉक्सिंग क्लिप लिंक नहीं है — हो सकता है यह ClaimRadar चालू होने से पहले रिकॉर्ड की गई हो।',

  // Overview page
  'overview.heroHeadline': 'हर पार्सल का पक्का सबूत।',
  'overview.heroSubtitle':
    'लेबल को थर्मल साइज़ में क्रॉप करें, बिना कट वाली बारकोड-सत्यापित पैकिंग वीडियो रिकॉर्ड करें और हर मार्केटप्लेस क्लेम की समयसीमा ट्रैक करें। सब आपके डिवाइस पर, शुरुआत मुफ़्त।',
  'overview.ctaCrop': 'लेबल क्रॉप करें',
  'overview.ctaRecorder': 'AWB रिकॉर्डर खोलें',
  'overview.kpiLabels': 'आज क्रॉप किए गए लेबल',
  'overview.kpiRecordings': 'आज रिकॉर्ड किए गए पार्सल',
  'overview.kpiPendingClaims': 'बकाया क्लेम',
  'overview.kpiRate': 'विवाद निपटान दर',
  'overview.pipelineKicker': 'दैनिक प्रक्रिया',
  'overview.pipelineTitle': 'लेबल PDF से जीते हुए क्लेम तक',
  'overview.trendsTitle': 'साप्ताहिक गतिविधि और स्टेशन सेटअप',
  'overview.trendsSub': '7 दिनों का लेबल बनाम प्रूफ़ क्लिप चार्ट और त्वरित सेटअप सूची।',
  'overview.setupTitle': 'अपना स्टेशन सेट करें',
  'overview.setupDone': 'स्टेशन पूरी तरह तैयार है',
  'overview.setupCrop': 'लेबल बैच क्रॉप करें',
  'overview.setupRecord': 'पार्सल प्रूफ़ वीडियो रिकॉर्ड करें',
  'overview.setupVault': 'एविडेंस वॉल्ट जोड़ें',
  'overview.setupClaim': 'क्लेम पैक तैयार करें',
  'overview.setupPlan': 'प्लान के साथ प्रीमियम लें',

  // Reset all settings to defaults
  'settings.reset.title': 'सेटिंग्स को डिफ़ॉल्ट पर रीसेट करें',
  'settings.reset.sub': 'किसी भी बिज़नेस डेटा को हटाए बिना ऐप की प्राथमिकताएँ रीसेट करें',
  'settings.reset.button': 'सेटिंग्स डिफ़ॉल्ट पर रीसेट करें',
  'settings.reset.hint':
    'थीम, भाषा, वर्कस्पेस व्यू, क्लेम विंडो, स्कैनर नियम, रिकॉर्डर सीमाएँ, मुख्य कैमरा, बीप और टेलीमेट्री को डिफ़ॉल्ट पर लाता है।',
  'settings.reset.modalTitle': 'क्या सभी सेटिंग्स डिफ़ॉल्ट पर रीसेट करें?',
  'settings.reset.modalDesc':
    'रीसेट चुनने पर केवल आपकी प्राथमिकताएँ डिफ़ॉल्ट मानों पर लौटेंगी। आपका बिज़नेस डेटा और एविडेंस वीडियो बिल्कुल सुरक्षित रहेंगे।',
  'settings.reset.willResetHeading': 'क्या रीसेट होगा:',
  'settings.reset.willResetBody':
    'थीम (डार्क), भाषा (English), स्यूडो-लोकलाइज़ेशन (बंद), वर्कस्पेस व्यू (डेली एसेंशियल्स), कस्टम क्लेम विंडो, बारकोड स्कैनर सेटिंग्स, रिकॉर्डर साइज़ (50 MB डिफ़ॉल्ट) व अधिकतम समय (5 मिनट), सहेजा गया मुख्य कैमरा, वॉइस कॉलआउट (चालू), ऑडियो बीप (चालू) और टेलीमेट्री (बंद)।',
  'settings.reset.willKeepHeading': 'क्या पूरी तरह सुरक्षित रहेगा:',
  'settings.reset.willKeepBody':
    'सभी ऑर्डर, बैच, डिस्पैच व रिटर्न वीडियो, वॉल्ट फ़ोल्डर व डिस्क फ़ाइलें, क्लेम, सक्रिय लाइसेंस, दैनिक काउंटर, ऑपरेटर, रद्द AWB, SKU लागत/बिन और RTO पिनकोड।',
  'settings.reset.confirm': 'हाँ, सेटिंग्स रीसेट करें',
  'settings.reset.cancel': 'रद्द करें',
  'settings.reset.successTitle': 'सेटिंग्स डिफ़ॉल्ट पर रीसेट हो गईं',
  'settings.reset.successBody':
    'प्राथमिकताएँ बहाल हो गईं। आपके सभी ऑर्डर, वीडियो, क्लेम और लाइसेंस डेटा सुरक्षित हैं।',

  // Claim evidence vault reconnect hint
  'claims.evidence.fileOnDiskHint':
    'रिकॉर्डिंग का मेटाडेटा मिल गया है, लेकिन वीडियो फ़ाइल आपके लोकल वॉल्ट फ़ोल्डर में सेव है। वीडियो देखने के लिए सेटिंग्स में जाकर वॉल्ट फ़ोल्डर दोबारा जोड़ें।',

  // Settings workspace view
  'settings.workspace.title': 'वर्कस्पेस व्यू',
  'settings.workspace.sub':
    'नेविगेशन को केवल दैनिक 3-स्टेप काम पर केंद्रित रखें, या सभी वेयरहाउस और एनालिटिक्स टूल्स एक साथ दिखाएँ।',
  'settings.workspace.essentialsTitle': 'डेली एसेंशियल्स',
  'settings.workspace.essentialsSub': 'मुख्य 3-स्टेप लूप + सिमटे हुए टूल्स',
  'settings.workspace.fullTitle': 'पूरा वर्कस्पेस',
  'settings.workspace.fullSub': 'सभी पेज और वेयरहाउस टूल्स दिखाएँ',
  'settings.workspace.updatedTitle': 'वर्कस्पेस अपडेट हो गया',
  'settings.workspace.essentialsActive': 'डेली एसेंशियल्स व्यू चालू हो गया।',
  'settings.workspace.fullActive': 'पूरा वर्कस्पेस व्यू चालू हो गया।',

  // Service worker update notice
  'sw.updateTitle': 'नया वर्ज़न तैयार है',
  'sw.updateMessage':
    'SABOOT का नया वर्ज़न उपलब्ध है। अपनी मौजूदा रिकॉर्डिंग पूरी करने के बाद यह टैब रीफ़्रेश करें।'
};
