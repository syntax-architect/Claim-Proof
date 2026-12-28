/**
 * English dictionary for SABOOT Suite.
 * Living source of truth for all user-facing strings across the application.
 */

export const en = {
  // ==========================================
  // Common Actions & Generic UI
  // ==========================================
  'common.close': 'Close',
  'common.cancel': 'Cancel',
  'common.save': 'Save',
  'common.saved': 'Saved successfully',
  'common.copy': 'Copy',
  'common.copied': 'Copied to clipboard',
  'common.download': 'Download',
  'common.create': 'Create',
  'common.delete': 'Delete',
  'common.edit': 'Edit',
  'common.retry': 'Retry',
  'common.openFolder': 'Open Folder',
  'common.refresh': 'Refresh',
  'common.back': 'Back',
  'common.next': 'Next',
  'common.done': 'Done',
  'common.confirm': 'Confirm',
  'common.view': 'View',
  'common.open': 'Open',
  'common.status': 'Status',
  'common.date': 'Date',
  'common.actions': 'Actions',
  'common.filter': 'Filter',
  'common.clear': 'Clear',
  'common.all': 'All',
  'common.loading': 'Loading…',
  'common.unverified': 'UNVERIFIED',
  'common.unverifiedBadge': 'UNVERIFIED, check your seller panel.',
  'common.enabled': 'Enabled',
  'common.disabled': 'Disabled',
  'common.search': 'Search',
  'common.active': 'Active',
  'common.inactive': 'Inactive',
  'common.select': 'Select',

  // ==========================================
  // Navigation & Shell
  // ==========================================
  'nav.overview': 'Overview',
  'nav.labels': 'Smart Labels',
  'nav.recorder': 'Pack & Unbox',
  'nav.claims': 'ClaimRadar',
  'nav.money': 'Money Ledger',
  'nav.vault': 'Evidence Vault',
  'nav.verify': 'Verify Proof',
  'nav.pricing': 'Pricing',
  'nav.settings': 'Settings',
  'nav.privacy': 'Privacy Policy',
  'nav.terms': 'Terms of Service',
  'nav.refund': 'Refund Policy',
  'nav.support': 'Support',
  'nav.brandSubtitle': 'Evidence Station for Sellers',

  // ==========================================
  // TopBar
  // ==========================================
  'topbar.searchPlaceholder': 'Search evidence & claims (Ctrl+K)',
  'topbar.searchTooltip': 'Search evidence & claims (Ctrl+K)',
  'topbar.search': 'Search',
  'topbar.themeDark': 'Switch to light mode',
  'topbar.themeLight': 'Switch to dark mode',
  'topbar.langToggle': 'Switch language (हिंदी / English)',
  'topbar.labelsToday': 'labels today',
  'topbar.videosToday': 'videos today',
  'topbar.vaultConnected': 'Vault',
  'topbar.vaultDownloads': 'Downloads',
  'topbar.vaultOff': 'Vault off',
  'topbar.planFree': 'Free',
  'topbar.planStarter': 'Starter',
  'topbar.planPro': 'Pro',
  'topbar.planWarehouse': 'Warehouse',
  'topbar.demoBadge': 'DEMO',

  // ==========================================
  // Sidebar
  // ==========================================
  'sidebar.vaultConnected': 'Hard drive vault active',
  'sidebar.vaultDisconnected': 'Vault disconnected (fallback to browser downloads)',
  'sidebar.keyboardShortcuts': 'Keyboard shortcuts',
  'sidebar.collapse': 'Collapse sidebar',
  'sidebar.expand': 'Expand sidebar',

  // ==========================================
  // Footer
  // ==========================================
  'footer.zeroCloudNotice':
    'Local-First & Zero-Cloud: Videos, photos, labels, and customer data never leave your PC.',
  'footer.privacy': 'Privacy Policy',
  'footer.terms': 'Terms of Service',
  'footer.refund': 'Refund Policy',
  'footer.support': 'Support & Diagnostics',
  'footer.rights': 'All rights reserved.',
  'footer.madeForSellers': 'Built for Indian e-commerce marketplace sellers.',

  // ==========================================
  // Overview Dashboard
  // ==========================================
  'overview.heading': 'Operations & Evidence Station',
  'overview.subheading':
    'Local-first barcode verification, uncut packing footage, and marketplace dispute recovery in IST.',
  'overview.statLabelsTitle': 'Labels Processed',
  'overview.statLabelsSub': 'Cropped & ready to print',
  'overview.statRecordingsTitle': 'Evidence Recordings',
  'overview.statRecordingsSub': 'Uncut dispatch & return videos',
  'overview.statClaimsTitle': 'Active Disputes',
  'overview.statClaimsSub': 'Tracked inside marketplace deadlines',
  'overview.statProtectedTitle': 'Evidence Value Protected',
  'overview.statProtectedSub': 'Calculated order value saved',
  'overview.quickActions': 'Quick Actions',
  'overview.actionCropLabels': 'Crop Shipping Labels',
  'overview.actionCropSub': 'Extract 4x6 thermal labels with auto-SKU overlay',
  'overview.actionRecordVideo': 'Record Packing Video',
  'overview.actionRecordSub': 'Scan barcode & record uncut video evidence',
  'overview.actionClaimRadar': 'Review Claim Deadlines',
  'overview.actionClaimSub': 'Check dispute windows and generate 1-click kits',
  'overview.recentRecordings': 'Recent Evidence Recordings',
  'overview.noRecordings': 'No video evidence recorded yet today.',
  'overview.startFirstRecording':
    'Scan an AWB barcode or start a recording to protect your shipments.',

  // ==========================================
  // Smart Labels Workbench
  // ==========================================
  'smartlabel.heading': 'Thermal Shipping Label Workbench',
  'smartlabel.subheading':
    'Crop A4 marketplace PDF batches into 4x6 thermal labels with automatic barcode scanning and item overlays.',
  'smartlabel.dropzoneTitle': 'Drag and drop marketplace label PDFs here',
  'smartlabel.dropzoneSub':
    'Supports Meesho, Flipkart, Amazon, and multi-page bulk manifests (up to 100 pages)',
  'smartlabel.chooseFile': 'Select PDF File',
  'smartlabel.processing': 'Analyzing PDF pages & detecting barcodes…',
  'smartlabel.pageCount': '{count} page(s) loaded',
  'smartlabel.labelsDetected': '{count} label(s) cropped successfully',
  'smartlabel.exportPdf': 'Export 4x6 Thermal PDF',
  'smartlabel.printDirect': 'Print to Thermal Printer',
  'smartlabel.cropPreset': 'Label Preset',
  'smartlabel.rotate': 'Rotate 90°',
  'smartlabel.clearAll': 'Clear Batch',
  'smartlabel.emptyTitle': 'No shipping labels loaded',
  'smartlabel.emptySub':
    'Drop a marketplace shipping label PDF to extract high-contrast 4x6 thermal cutouts.',

  // ==========================================
  // Video Recorder Station
  // ==========================================
  'recorder.heading': 'Packing & Return Unboxing Station',
  'recorder.subheading':
    'Uncut 720p/1080p video evidence with real-time barcode detection and tamper-evident IST timestamp watermark.',
  'recorder.tabDispatch': 'Dispatch Packing',
  'recorder.tabReturn': 'Return Unboxing (RTO / DTO)',
  'recorder.scanPrompt': 'Scan AWB or order barcode to start…',
  'recorder.manualAwbPlaceholder': 'Enter tracking number (AWB)…',
  'recorder.cameraSelect': 'Camera Source',
  'recorder.micSelect': 'Microphone Source',
  'recorder.resolution': 'Resolution',
  'recorder.startRecording': 'Start Recording',
  'recorder.stopRecording': 'Stop & Save Evidence',
  'recorder.discardRecording': 'Discard Recording',
  'recorder.recordingActive': 'RECORDING IN PROGRESS',
  'recorder.recWatermark': 'SABOOT UNCUT EVIDENCE · IST',
  'recorder.savedSuccess': 'Recording saved to local vault for AWB: {awb}',
  'recorder.checklistTitle': 'Mandatory Verification Checklist',
  'recorder.checklistOuterBox': '1. Outer packaging condition & courier flyer seal shown to camera',
  'recorder.checklistShippingLabel':
    '2. Clear view of the AWB tracking barcode & return shipping label',
  'recorder.checklistOriginalSeal':
    '3. Brand / manufacturer tamper seal shown intact before cutting',
  'recorder.checklistContents': '4. Clear unboxing showing all box contents and accessories',
  'recorder.checklistWeight': '5. Product placed on scale to document gross return weight',
  'recorder.checklistDamage': '6. Close-up video capture of wrong/damaged/used items',

  // ==========================================
  // ClaimRadar & Dispute Studio
  // ==========================================
  'claims.heading': 'ClaimRadar — Marketplace Dispute Recovery',
  'claims.subheading':
    'Track SLA dispute windows for Meesho, Flipkart, and Amazon with local video proof and 1-click evidence dossiers.',
  'claims.tabAll': 'All Claims',
  'claims.tabUrgent': 'Urgent (< 24h Left)',
  'claims.tabDisputed': 'In Dispute',
  'claims.tabSettled': 'Settled & Approved',
  'claims.filterMarketplace': 'Filter Marketplace',
  'claims.searchPlaceholder': 'Search by AWB, order ID, or reason…',
  'claims.hoursLeft': '{hours}h remaining before SLA expiration',
  'claims.expired': 'Filing deadline expired ({hours}h window)',
  'claims.buttonCreateKit': 'Create Claim Kit',
  'claims.buttonViewEvidence': 'View Video Proof',
  'claims.emptyTitle': 'No marketplace claims found',
  'claims.emptySub':
    'Flag a return unboxing discrepancy or link an AWB to track dispute deadlines.',

  // ==========================================
  // Evidence Vault
  // ==========================================
  'vault.heading': 'Local Evidence Vault',
  'vault.subheading':
    'All uncut recordings and label files stored locally on your computer. User videos are never auto-deleted.',
  'vault.filterAll': 'All Recordings',
  'vault.filterDispatch': 'Dispatch Packing',
  'vault.filterReturn': 'Return Unboxing',
  'vault.searchPlaceholder': 'Search vault by AWB or order ID…',
  'vault.totalVideos': '{count} videos stored',
  'vault.totalStorage': 'Storage location: {path}',
  'vault.play': 'Play Recording',
  'vault.download': 'Save File Copy',
  'vault.deleteConfirm':
    'Are you sure you want to delete this evidence video? This action cannot be undone.',
  'vault.emptyTitle': 'Your vault is empty',
  'vault.emptySub':
    'Start recording packing or return unboxing videos to build your offline legal evidence chain.',
  'vault.pageTitle': 'Vault',
  'vault.pageSubtitle': 'Every recording & label ever processed on this workstation',
  'vault.tabRecordings': 'Recordings ({count})',
  'vault.tabOrders': 'Label memory ({count})',
  'vault.noFolderTitle': 'No vault folder chosen',
  'vault.noFolderBody':
    'Choose a dedicated folder on your computer (e.g. D:\\SABOOT_Vault). Videos and evidence collages will be saved directly into dated subfolders on your hard drive.',
  'vault.connectFolderBtn': 'Connect vault folder',
  'vault.navLabel': 'Vault page sections',
  'vault.jumpRecordings': 'Recordings',
  'vault.jumpLabelMemory': 'Label Memory',
  'vault.jumpTeamKpis': 'Team & KPIs',
  'vault.jumpWarehouseOps': 'Warehouse Ops',
  'vault.kpiTotalRecordings': 'Total recordings',
  'vault.kpiDispatchReturn': 'Dispatch / Return',
  'vault.kpiFlaggedReturns': 'Flagged returns',
  'vault.kpiEvidenceOnDisk': 'Evidence on disk',
  'vault.searchRecPlaceholder': 'Search AWB, order, SKU or courier…',
  'vault.searchOrdersPlaceholder': 'Search the label memory (AWB / Order / SKU / marketplace)…',
  'vault.filterPillAll': 'All',
  'vault.filterPillDispatch': 'Dispatch',
  'vault.filterPillReturn': 'Return',
  'vault.emptySearchTitle': 'No recordings match your search',
  'vault.emptySearchDesc':
    'No recordings found matching "{query}". Try searching by AWB number, Order ID, SKU, or courier partner.',
  'vault.clearSearch': 'Clear search',
  'vault.emptyTypeTitle': 'No {type} recordings found',
  'vault.emptyTypeDesc': 'You do not have any recordings categorized as {type}.',
  'vault.showAllRecordings': 'Show all recordings',
  'vault.emptyVideosTitle': 'No proof videos in vault yet',
  'vault.emptyVideosDesc':
    'You have not recorded any packing or return unboxing videos on this PC. Open the AWB Recorder and scan a barcode to automatically record and save your first proof video.',
  'vault.openRecorderBtn': 'Open AWB Recorder',
  'vault.connectFolderFirst': 'Connect vault folder first',
  'vault.emptyOrdersSearchTitle': 'No orders match your search',
  'vault.emptyOrdersSearchDesc':
    'No parsed orders found matching "{query}". Try searching with a different AWB, Order ID, SKU, or courier.',
  'vault.emptyOrdersTitle': 'Label memory is empty',
  'vault.emptyOrdersDesc':
    'Crop shipping labels in SmartLabel Studio. Every parsed AWB, Order ID, and SKU is remembered here so the AWB Recorder can automatically match them when packing.',
  'vault.cropLabelsBtn': 'Crop shipping labels',
  'vault.exportCsvBtn': 'Export CSV',
  'vault.clearMemoryBtn': 'Clear memory',
  'vault.clearMemoryConfirm': 'Clear the entire label memory? Recordings and claims are kept.',
  'vault.clearMemoryDone': 'Label memory cleared',
  'vault.teamTitle': 'Packing Team & Shift KPIs',
  'vault.teamSubtitle':
    'Manage local operator PIN profiles and review shift output, claim rate, and supervisor checks.',
  'vault.teamBadge': 'LOCAL ONLY',
  'vault.opsTitle': 'Warehouse Ops & Audit Tools',
  'vault.opsSubtitle':
    'Return restock queue, SKU rack/bin locations, high-RTO pincodes, and daily session audit CSV export.',
  'vault.exportAuditCsvBtn': 'Export Session Audit CSV',

  // ==========================================
  // Pricing Page
  // ==========================================
  'pricing.heading': 'Simple, Transparent Pricing for Sellers',
  'pricing.subheading':
    'Zero cloud server costs. Local-first software you own. Pay once or subscribe for advanced automated dispute tools.',
  'pricing.planFreeTitle': 'Free Tier',
  'pricing.planFreePrice': '₹0 / month',
  'pricing.planFreeDesc':
    'Unlimited basic label cropping and 5 video recordings per day. Ideal for new sellers starting out.',
  'pricing.planStarterTitle': 'Starter',
  'pricing.planStarterPrice': '₹349 / month',
  'pricing.planStarterDesc':
    'Unlimited packing videos, 4x6 thermal batch exporter, and local vault organization.',
  'pricing.planProTitle': 'ClaimRadar Pro',
  'pricing.planProPrice': '₹599 / month',
  'pricing.planProDesc':
    'Full automated dispute kit generator, video compression under 25MB, and return checklist watermarking.',
  'pricing.planWarehouseTitle': 'Warehouse Team',
  'pricing.planWarehousePrice': '₹1,199 / month',
  'pricing.planWarehouseDesc':
    'Multi-workstation barcode gun support, audit logs, and priority seller dispute templates.',
  'pricing.currentPlanBadge': 'Your Current Plan',
  'pricing.upgradeButton': 'Upgrade Plan',
  'pricing.moneyBack': '7-day unconditional money-back policy. Cancel anytime with 1 click.',

  // ==========================================
  // Settings Page
  // ==========================================
  'settings.heading': 'System Settings & Preferences',
  'settings.subheading':
    'Configure local vault directories, barcode scanner hardware, display language, and privacy preferences.',
  'settings.languageTitle': 'Display Language / भाषा',
  'settings.languageSub':
    'Choose your preferred language for buttons, instructions, and dispute templates.',
  'settings.langEnglish': 'English',
  'settings.langHindi': 'हिन्दी (Hindi)',
  'settings.storageTitle': 'Local Storage Vault',
  'settings.storageSub':
    'Folder on your hard drive where packing videos and evidence snapshots are saved.',
  'settings.buttonPickFolder': 'Select Vault Folder',
  'settings.scannerTitle': 'Barcode Scanner Gun & Laser Settings',
  'settings.scannerSub':
    'Connect any USB or Bluetooth HID handheld barcode scanner for instant 0.1s scanning.',
  'settings.audioBeeps': 'Audio Beep Sounds',
  'settings.audioBeepsSub':
    'Play confirmation chimes on successful barcode scan and recording stop.',
  'settings.marketplacesTitle': 'Marketplace Dispute Filing Windows (SLA)',
  'settings.marketplacesSub':
    'Dispute deadline hours verified against official seller documentation. Modify if your seller tier differs.',
  'settings.telemetryTitle': 'Opt-in Product Analytics & Error Reporting',
  'settings.telemetrySub':
    'Strictly opt-in. Zero personal data, zero AWBs, zero order IDs, zero SKUs.',
  'settings.legalTitle': 'Legal Policies & Diagnostics',
  'settings.legalSub':
    'Privacy policy, terms of service, refund policy, and support diagnostic reporting.',
  'settings.resetData': 'Wipe Local Application Cache',
  'settings.resetDataSub':
    'Clear IndexedDB cache. Does NOT delete your saved video files in the vault folder.',

  // ==========================================
  // Claim Kit Builder
  // ==========================================
  'claimKit.button.create': 'Create Claim Kit',
  'claimKit.button.creating': 'Building Claim Kit…',
  'claimKit.modal.title': 'Create 1-Click Claim Kit',
  'claimKit.modal.subtitle':
    'Package uncut videos, key frame stills, summary PDF, and dispute text for AWB: {awb}',
  'claimKit.options.heading': 'Claim Kit Options',
  'claimKit.options.targetSize': 'Target Video Size Limit',
  'claimKit.options.targetSizeNone': 'No compression (Original recording quality)',
  'claimKit.options.targetSizePreset': '{sizeMB} MB max ({marketplace}{verifiedSuffix})',
  'claimKit.options.targetSizeCustom': 'Custom size limit (MB)',
  'claimKit.options.blurAddress': 'Blur shipping label recipient address',
  'claimKit.options.blurAddressHelp':
    'Obscures buyer name and phone number for sharing on public seller forums while keeping AWB and item barcodes legible.',
  'claimKit.options.exportFormat': 'Export Destination',
  'claimKit.options.formatFolder': 'Local Hard Drive Folder (Evidence Vault)',
  'claimKit.options.formatZip': 'Single ZIP File (.zip archive download)',
  'claimKit.status.formatNotice': 'Video format: {format} ({mime})',
  'claimKit.status.sizeNotice': 'Total package size: {size}',
  'claimKit.status.success':
    'Claim Kit successfully created! All evidence files are ready on your disk.',

  // Progress Steps
  'claimKit.progress.idle': 'Ready to generate evidence kit.',
  'claimKit.progress.gathering': 'Gathering dispatch & return video files and order metadata…',
  'claimKit.progress.inspecting': 'Inspecting dispatch & return video files…',
  'claimKit.progress.compressing':
    'Re-encoding video to fit under {targetMB} MB without quality loss…',
  'claimKit.progress.extractingStills': 'Extracting key moment still frames…',
  'claimKit.progress.extractingFrames': 'Extracting key moment still frames…',
  'claimKit.progress.generatingPdf': 'Generating Claim Summary Sheet (PDF)…',
  'claimKit.progress.writing': 'Writing evidence files to disk…',
  'claimKit.progress.writingDispute': 'Generating formatted marketplace dispute letter…',
  'claimKit.progress.savingFolder': 'Saving files into local folder: {folderName}…',
  'claimKit.progress.creatingZip': 'Packaging files into ZIP archive…',
  'claimKit.progress.done': 'Claim Kit complete! All evidence files are prepared on your computer.',
  'claimKit.progress.complete': 'Claim Kit complete!',
  'claimKit.progress.cancelling': 'Cancelling kit generation and cleaning up…',
  'claimKit.noReturnVideoNotice':
    'Note: Return unboxing video was not recorded for this AWB. Kit created with dispatch evidence and dispute sheet.',

  // Error Messages (Plain language with actionable next step)
  'claimKit.error.noEvidence': "We couldn't find any saved videos for this AWB.",
  'claimKit.error.noEvidenceNextStep':
    'Please record or import a packing or return unboxing video before generating a claim kit.',
  'claimKit.error.qualityDegrade':
    'The video cannot be compressed to under {targetMB} MB without making barcodes and timestamps unreadable.',
  'claimKit.error.qualityDegradeNextStep':
    'Increase the target size limit or upload the original video directly to your seller portal.',
  'claimKit.error.permissionRevoked':
    'Storage folder access permission was revoked by your browser.',
  'claimKit.error.permissionRevokedNextStep':
    'Click the button below to re-select your vault folder, or export as a ZIP archive instead.',
  'claimKit.error.cancelled': 'Claim kit creation was cancelled by the user.',
  'claimKit.error.cancelledNextStep':
    'No partial or corrupted files were saved. Click Create Claim Kit to try again.',
  'claimKit.error.writeFailed': 'Failed to save evidence files to your disk.',
  'claimKit.error.writeFailedNextStep':
    'Check available disk space and verify folder write permissions in Settings.',

  // PDF Summary Sheet Strings
  'claimKit.pdf.title': 'SABOOT DISPUTE DOSSIER · LEGAL EVIDENCE KIT',
  'claimKit.pdf.subtitle':
    'Local-first uncut packing and return unboxing verification for Indian marketplace disputes.',
  'claimKit.pdf.sectionShipment': '1. SHIPMENT & DISPUTE DETAILS',
  'claimKit.pdf.sectionEvidence': '2. BARCODE-VERIFIED VIDEO EVIDENCE CHAIN',
  'claimKit.pdf.sectionChecklist': '3. RETURN UNBOXING VERIFICATION CHECKLIST',
  'claimKit.pdf.sectionDisputeText': '4. MARKETPLACE DISPUTE DOSSIER LETTER',
  'claimKit.pdf.dispatchRow': 'Dispatch Packing Video',
  'claimKit.pdf.returnRow': 'Return Unboxing Video',
  'claimKit.pdf.noReturnRecorded':
    'Return unboxing video: Not recorded / Not available on this workstation.',
  'claimKit.pdf.verifiedStatus': 'VERIFIED UNCUT',
  'claimKit.pdf.footerNotice':
    'Generated locally on seller workstation via SABOOT. Zero cloud server uploads. All timestamps computed in Indian Standard Time (IST).',

  // ==========================================
  // Dispute Templates & Message Studio
  // ==========================================
  'dispute.header': 'CLAIM DISPUTE MESSAGE — Template Studio',
  'dispute.languageLabel': 'Message Language',
  'dispute.languageEn': 'English',
  'dispute.languageHi': 'हिंदी (Hindi)',
  'dispute.templateLabel': 'Template Reason',
  'dispute.templateGeneral': 'General Discrepancy',
  'dispute.templateWrongItem': 'Wrong / Swapped Item',
  'dispute.templateDamaged': 'Damaged Item',
  'dispute.templateEmpty': 'Empty Package / Missing Content',
  'dispute.tabEdit': 'Edit Message',
  'dispute.tabPreview': 'Preview & Check Fields',
  'dispute.charCount': '{count} characters',
  'dispute.copy': 'Copy',
  'dispute.copied': 'Dispute message copied to clipboard',
  'dispute.copyFailed': 'Failed to copy to clipboard',
  'dispute.copyFailedNextStep': 'Please select the text manually and press Ctrl+C / Cmd+C.',
  'dispute.regenerate': 'Reset to Template',
  'dispute.missingFieldsAlert': '{count} field(s) require attention: {fields}',
  'dispute.missingFieldsBanner':
    'Some required order fields are missing. They are highlighted below in amber so you can fill them in before copying.',
  'dispute.allFieldsFilled': 'All required fields are filled. Ready to copy.',
  'dispute.disclaimer':
    'Factual, polite dispute message without legal or policy citations. Ready to paste into seller support tickets.',

  // ==========================================
  // System Errors & Plain Language Notifications
  // ==========================================
  'errors.cameraNotFound': 'We could not detect any connected camera.',
  'errors.cameraNotFoundNextStep':
    'Connect a USB webcam or enable camera permissions in your browser bar.',
  'errors.micNotFound': 'No microphone detected.',
  'errors.micNotFoundNextStep':
    'Check your microphone audio cable or select another input in Settings.',
  'errors.folderPermission': 'Disk folder access denied or expired.',
  'errors.folderPermissionNextStep':
    'Click Settings and re-select your vault folder to grant read/write access.',
  'errors.genericActionFailed': 'An unexpected error occurred while completing this action.',
  'errors.genericActionFailedNextStep':
    'Please refresh the page and try again. If this repeats, copy diagnostic info on the Support page.',
  'errors.unexpectedTitle': 'Something went wrong',
  'errors.unexpectedViewMessage':
    'Something went wrong loading this view. Refresh the station or open Diagnostics in Settings.',
  'errors.unhandledPromiseTitle': 'Background task interrupted',
  'errors.unhandledPromiseMessage':
    'Something went wrong loading this view. Refresh the station or open Diagnostics in Settings.',

  // ==========================================
  // Legal & Support Pages
  // ==========================================
  'legal.privacyHeading': 'Privacy Policy — Local-First & Zero-Cloud',
  'legal.termsHeading': 'Terms of Service',
  'legal.refundHeading': 'Refund & Cancellation Policy',
  'legal.supportHeading': 'Customer Support & Diagnostic Information',

  // ==========================================
  // ClaimRadar & Deadline Urgency Banners
  // ==========================================
  'claims.banner.critical': 'URGENT: {marketplace} claim for AWB {awb} closes in {time}! File now.',
  'claims.banner.warning': 'DEADLINE ALERT: {marketplace} claim for AWB {awb} closes in {time}.',
  'claims.banner.action': 'Prepare Claim',
  'claims.banner.dismiss': 'Dismiss',
  'claims.calendar.export': 'Export Calendar (.ics)',
  'claims.calendar.exported': 'Dispute deadline calendar reminder (.ics) downloaded.',
  'claims.notifications.title': 'Dispute Deadline Notifications',
  'claims.notifications.description':
    'Receive local browser reminders 24 hours and 6 hours before marketplace dispute windows expire. Zero marketing messages.',
  'claims.notifications.enable': 'Enable Notifications',
  'claims.notifications.enabledToast': 'Dispute notifications active (24h & 6h reminders).',
  'claims.notifications.deniedToast':
    'Browser notifications blocked. Please enable them in your browser site settings.',
  'claims.editWindow.title': 'Marketplace Claim Windows',
  'claims.editWindow.subtitle':
    'Customize dispute filing deadlines based on your seller panel agreements.',
  'claims.editDate.title': 'Edit Return Delivery Date',
  'claims.editDate.recalculated': 'Return delivery date updated. Deadline recalculated in IST.',
  'claims.editDate.pastWarning': 'Delivered in the past: Dispute window has already expired.',

  // ==========================================
  // Phone Companion & Pairing
  // ==========================================
  'phone.title': 'Phone Companion',
  'phone.subtitle': 'Use your smartphone camera & barcode scanner over private P2P',
  'phone.connecting': 'Connecting to workstation...',
  'phone.connected': 'Connected to workstation',
  'phone.notConfigured':
    'Phone pairing is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, then rebuild.',
  'phone.tokenExpired':
    'Pairing QR code has expired (2-minute limit). Please scan a fresh QR code on your workstation.',
  'phone.alreadyPaired': 'Workstation is already paired with another device.',
  'phone.invalidToken': 'Invalid or expired pairing token.',
  'phone.webrtcFailed': 'Direct peer connection could not be established on this network.',
  'phone.webrtcFailedNextStep':
    'You can continue recording on your phone; video evidence is saved locally on this phone to transfer later.',
  'phone.scanBarcode': 'Scan AWB Barcode',
  'phone.scanHint': 'Point camera at AWB or package barcode',
  'phone.barcodeDetected': 'Barcode detected: {code}',
  'phone.startRecording': 'Start Recording',
  'phone.stopRecording': 'Stop & Transfer',
  'phone.recording': 'Recording in progress...',
  'phone.transferring': 'Sending video to workstation ({percent}%)...',
  'phone.transferSuccess': 'Video verified & saved to workstation vault!',
  'phone.transferFailed': 'Transfer interrupted. Video is saved safely on your phone.',
  'phone.retryTransfer': 'Retry Transfer',
  'phone.downloadLocal': 'Download Video to Phone',
  'phone.callInterruption':
    'Recording paused & saved safely because an incoming call or app switch interrupted the camera.',
  'phone.batteryWarning': 'Low Battery: Plug in your phone to avoid frame rate drops.',
  'phone.storageWarning': 'Low Storage: Less than 100 MB available on phone.',
  'phone.cameraPermissionDenied':
    'Camera access denied. Please allow camera permissions in your browser.',
  'phone.switchCamera': 'Switch Camera',
  'phone.offlineMode': 'Offline Mode (Local Save)',
  'phone.enterDetails': 'Enter AWB / Order details to begin recording',
  'phone.awb': 'AWB Number',
  'phone.orderId': 'Order ID',
  'phone.sku': 'SKU',
  'phone.qty': 'Quantity',
  'phone.modeDispatch': 'Dispatch',
  'phone.modeReturn': 'Return Unboxing',
  'phone.takePhoto': 'Snap Evidence Still',
  'phone.photoTaken': 'Evidence photo captured',

  // ==========================================
  // SHA-256 Offline Proof Verifier (/verify)
  // ==========================================
  'verify.title': 'Verify Proof Integrity',
  'verify.subtitle':
    'Check any packing or return unboxing video against its SHA-256 fingerprint — offline with zero uploads.',
  'verify.badge.zeroUpload': 'ZERO UPLOAD',
  'verify.privacyNote': 'Files are hashed inside your browser and never leave this device.',
  'verify.disabledNotice': 'Offline SHA-256 verification is disabled via feature flag.',
  'verify.dropTitle': 'Drop your video file and Verification_Cert JSON here',
  'verify.dropHint': 'Or pick files manually below, or paste a 64-character SHA-256 hash.',
  'verify.pickVideo': 'Select Video',
  'verify.pickCert': 'Select Certificate (.json)',
  'verify.expectedHashLabel': 'Expected SHA-256 Fingerprint',
  'verify.expectedHashPlaceholder': 'Paste 64-character hex hash or load a Verification_Cert JSON',
  'verify.runButton': 'Verify Integrity',
  'verify.checking': 'Computing SHA-256…',
  'verify.status.certLoaded': 'Certificate loaded',
  'verify.error.invalidCert':
    'Could not read this certificate file. Choose a valid Verification_Cert_*.json exported by SABOOT.',
  'verify.error.missingVideo':
    'Select a video file first so we can compute its SHA-256 fingerprint.',
  'verify.error.invalidHash':
    'Enter a valid 64-character hexadecimal SHA-256 hash or attach a certificate JSON.',
  'verify.error.verifyFailed':
    'Could not read the selected video file. Try selecting it again from your disk.',
  'verify.result.authentic': 'Authentic & Unmodified',
  'verify.result.authenticDesc':
    'The SHA-256 fingerprint matches exactly. This video has not been edited, trimmed, or altered.',
  'verify.result.tampered': 'Mismatch — Possible Modification',
  'verify.result.tamperedDesc':
    'The video does not match the expected fingerprint or size. Verify you selected the original unedited file.',

  // ==========================================
  // Claim Pre-Flight Quality Audit
  // ==========================================
  'claimKit.preflight.title': 'Pre-Flight Evidence Readiness Audit',

  // ==========================================
  // Command Barcodes Sheet (Hands-Free Control)
  // ==========================================
  'commands.toolbarButton': 'Command Sheet',
  'commands.sheetTitle': 'Packing Station Command Barcodes',
  'commands.sheetSubtitle':
    'Print & laminate this sheet beside your table to control the recorder strictly with your scanner gun.',
  'commands.printTip': 'Scan any barcode below during packing — zero mouse or keyboard needed.',
  'commands.printButton': 'Print Sheet',
  'commands.dispatch.label': 'Switch to Dispatch Mode',
  'commands.dispatch.hint': 'Sets outbound packing recording mode',
  'commands.return.label': 'Switch to Return Unboxing Mode',
  'commands.return.hint': 'Opens guided return checklist mode',
  'commands.stop.label': 'Stop & Save Clip',
  'commands.stop.hint': 'Finalizes & hashes the current recording',
  'commands.flagDamaged.label': 'Flag: Damaged',
  'commands.flagDamaged.hint': 'Marks current parcel as damaged return',
  'commands.flagEmpty.label': 'Flag: Empty Package',
  'commands.flagEmpty.hint': 'Marks current parcel as empty box',
  'commands.flagWrong.label': 'Flag: Wrong / Swapped Item',
  'commands.flagWrong.hint': 'Marks current parcel as wrong/swapped item',
  'commands.flagUsed.label': 'Flag: Used / Worn',
  'commands.flagUsed.hint': 'Marks current parcel as used or worn',
  'commands.retake.label': 'Retake Current AWB',
  'commands.retake.hint': 'Saves Take 1 and starts Take 2 for same AWB',
  'commands.toast.dispatchMode': 'Switched to Dispatch Mode',
  'commands.toast.returnMode': 'Switched to Return Unboxing Mode',
  'commands.toast.flagged': 'Parcel flagged via command barcode',

  // ==========================================
  // Dual-Camera PiP Overlay
  // ==========================================
  'recorder.pip.selectLabel': 'Select secondary camera (PiP)',
  'recorder.pip.offOption': 'Cam 2: Off',
  'recorder.pip.connected': 'Dual-camera PiP active',
  'recorder.pip.refreshLabel': 'Refresh camera list (detect phone webcams)',
  'recorder.pip.refreshed': 'Detected {count} camera(s)',
  'recorder.returnTrial.oneLeft': '1 free return left',
  'recorder.returnTrial.usedTitle': 'Free return trial used',
  'recorder.returnTrial.usedBody':
    'You have used your 1 free Return Unboxing video. Upgrade to ClaimRadar Pro for unlimited return videos and Claim Kits.',
  'recorder.pip.failed':
    'Could not open the second camera. Check that no other app is using it and retry.',

  // ==========================================
  // SmartLabel Pro Pack
  // ==========================================
  'smartLabel.duplicates.title': '{count} duplicate AWB(s) found in this batch:',
  'smartLabel.duplicates.hint': 'Check before printing to avoid wasting labels or double-shipping.',
  'smartLabel.invoiceMode.label': 'GST Tax Invoice Handling',
  'smartLabel.invoiceMode.remove': 'Remove invoices (thermal roll saver)',
  'smartLabel.invoiceMode.keepAfter': 'Keep full page right after each label',
  'smartLabel.invoiceMode.groupEnd': 'Group all full pages at end of PDF',
  'smartLabel.customCrop.label': 'Custom roll size (mm)',
  'smartLabel.customCrop.enable': 'Use custom',
  'smartLabel.customCrop.widthMm': 'Width (mm)',
  'smartLabel.customCrop.heightMm': 'Height (mm)',
  'smartLabel.directPrint': 'Direct Print',

  // ==========================================
  // Accessibility & Shell Simplification
  // ==========================================
  'a11y.skipToContent': 'Skip to main content',
  'sidebar.groupDaily': 'Daily Work',
  'sidebar.groupTools': 'Tools & Setup',
  'sidebar.guideAndTour': 'Guide & Walkthrough',
  'topbar.help': 'Help & Guide',
  'topbar.offline': 'Offline mode',
  'topbar.helpTour': 'Take guided walkthrough',
  'topbar.helpTourSub': 'Quick 5-step tour across every screen',
  'topbar.helpSetup': 'Quick setup guide',
  'topbar.helpSetupSub': 'Pick marketplaces, vault folder & scanner',
  'topbar.helpShortcuts': 'Keyboard shortcuts',
  'topbar.helpShortcutsSub': 'Press ? anytime for quick keys',
  'topbar.helpSupport': 'Support & diagnostics',
  'topbar.helpSupportSub': 'Help docs and zero-PII system info',

  // ==========================================
  // Calm First-Time Walkthrough (Non-Spammy)
  // ==========================================
  'walkthrough.bannerTitle': 'New here? Take a calm 1-minute tour.',
  'walkthrough.bannerSub': 'Optional walkthrough — skip now and launch it anytime from Help (?).',
  'walkthrough.bannerStart': 'Start tour',
  'walkthrough.bannerSetup': 'Quick setup',
  'walkthrough.bannerDismiss': 'Maybe later',
  'walkthrough.stepCounter': 'Step {current} of {total}',
  'walkthrough.back': 'Back',
  'walkthrough.next': 'Next',
  'walkthrough.finish': 'Done',
  'walkthrough.skip': 'Close tour',
  'walkthrough.openSetupAfter': 'Run 3-step setup',
  'walkthrough.step1Title': 'Your daily home screen',
  'walkthrough.step1Body':
    'See today’s labels, packing videos, and any upcoming return claim deadlines in one calm place.',
  'walkthrough.step2Title': 'Crop labels in seconds',
  'walkthrough.step2Body':
    'Drop marketplace shipping label PDFs here to auto-crop 4×6 thermal sheets, stamp SKUs, and print picklists.',
  'walkthrough.step3Title': 'Hands-free video proof',
  'walkthrough.step3Body':
    'Scan an AWB barcode to start an uncut video with a live IST timestamp. Scan the next parcel to auto-save and continue.',
  'walkthrough.step4Title': 'Track return claim deadlines',
  'walkthrough.step4Body':
    'Flag bad returns to watch marketplace filing countdowns and build a ready-to-upload Claim Kit in one click.',
  'walkthrough.step5Title': 'Private on-device storage',
  'walkthrough.step5Body':
    'Your videos and labels stay strictly on this computer. You can replay this tour anytime from the Help (?) button.',

  // ==========================================
  // Keyboard Shortcuts Cheat Sheet
  // ==========================================
  'shortcuts.title': 'Keyboard Shortcuts',
  'shortcuts.subtitle': 'Move faster across packing, search, and claims — zero mouse needed.',
  'shortcuts.groupGlobal': 'Everywhere',
  'shortcuts.groupNavigate': 'Quick navigation (press G, then key)',
  'shortcuts.groupRecorder': 'Packing & Unboxing Station',
  'shortcuts.searchEvidence': 'Search evidence & claims (AWB / SKU / Order)',
  'shortcuts.commandPalette': 'Open command palette',
  'shortcuts.openShortcuts': 'Show keyboard shortcuts',
  'shortcuts.closeModal': 'Close active dialog or tour',
  'shortcuts.goOverview': 'Go to Overview',
  'shortcuts.goLabels': 'Go to Smart Labels',
  'shortcuts.goRecorder': 'Go to Pack & Unbox Recorder',
  'shortcuts.goClaims': 'Go to ClaimRadar',
  'shortcuts.goVault': 'Go to Evidence Vault',
  'shortcuts.goSettings': 'Go to Settings',
  'shortcuts.flagReturn': 'Flag bad return in Recorder',
  'shortcuts.checklistSteps': 'Tick return unboxing checklist steps',

  // ==========================================
  // Local Storage Protection & Station Health
  // ==========================================
  'storage.healthTitle': 'Local Evidence Protection',
  'storage.healthSub': 'Checks browser disk space and locks local storage against auto-cleanup.',
  'storage.protected': 'Protected from auto-cleanup',
  'storage.notProtected': 'Not locked yet',
  'storage.unsupported': 'Browser manages persistence automatically',
  'storage.protectButton': 'Lock Storage',
  'storage.protectGrantedToast': 'Local storage is now protected from browser auto-cleanup.',
  'storage.protectDeniedToast':
    'Browser kept standard storage mode. Bookmark or install this app to increase protection.',
  'storage.protectUnsupportedToast':
    'Your browser does not expose manual storage locking. Keep videos inside your disk Vault folder.',
  'storage.usageLabel': '{used} used of {quota}',
  'storage.usageCompact': '{used} / {quota}',
  'storage.usageUnknown': 'Disk estimate unavailable in this browser',
  'storage.offlineReady': 'Offline app ready',
  'storage.offlinePending': 'Online mode (install app for offline launch)',
  'storage.permissionNeededTitle': 'Folder access needs confirmation',
  'storage.permissionNeededBody':
    'Your browser paused direct writes after a restart. Reconnect your Vault folder to continue saving straight to disk.',
  'storage.reconnectButton': 'Reconnect folder',
  'storage.refreshButton': 'Refresh check',
  'recorder.camera.noWebcamBanner': 'No webcam detected — running in Demo Camera mode',
  'recorder.camera.fixStepsToggle': 'Fix webcam steps',
  'recorder.camera.hideStepsToggle': 'Hide steps',
  'recorder.camera.stepsHeading': 'Fix steps for Chrome on Windows:',
  'footer.moneyLedger': 'Money Ledger',
  'footer.verifyProof': 'Verify Proof',
  'footer.takeTour': 'Take 1-min tour',

  // ==========================================
  // Phase 2: Capture Details (Scale, Seal, IMEI/Serial)
  // ==========================================
  'captureDetails.title': 'Evidence Capture Details',
  'captureDetails.weightLabel': 'Parcel Weight (grams)',
  'captureDetails.scaleConnect': 'Connect USB Scale',
  'captureDetails.scaleDisconnect': 'Disconnect Scale',
  'captureDetails.scaleConnected': 'USB weighing scale connected',
  'captureDetails.scaleUnsupported':
    'Web Serial is not supported in this browser. Use Chrome/Edge or enter grams manually.',
  'captureDetails.scaleError': 'Weighing scale error',
  'captureDetails.sealLabel': 'Security Bag / Tagloop Seal ID',
  'captureDetails.itemScanLabel': 'Item / SKU / IMEI Scan',
  'captureDetails.duplicateSerial': 'This IMEI or serial number was already scanned for this parcel.',
  'captureDetails.operatorLabel': 'Active Operator',
  'captureDetails.operatorNone': 'Unassigned',

  // ==========================================
  // Phase 2: Courier Handover Custody Proof PDF
  // ==========================================
  'custody.openButton': 'Handover Custody PDF',
  'custody.title': 'Courier Handover Custody Proof',
  'custody.subtitle':
    'Capture pickup agent details, digital signature, and optional photo to prove transit custody.',
  'custody.courier': 'Courier Partner',
  'custody.agentName': 'Pickup Agent Name',
  'custody.agentPhone': 'Agent Phone',
  'custody.agentId': 'Badge / ID Code',
  'custody.signatureLabel': 'Pickup Agent Digital Signature',
  'custody.photoButton': 'Attach Agent Photo (PNG)',
  'custody.notesPlaceholder': 'Optional handover notes…',
  'custody.generateButton': 'Download Custody PDF',
  'custody.status.generated': 'Custody proof PDF saved',
  'custody.error.noLabels': 'No labels available for the selected courier.',
  'custody.error.photoFailed': 'Could not read the selected photo. Try another PNG image.',
  'custody.error.generateFailed': 'Could not generate Custody Proof PDF.',

  // ==========================================
  // Phase 2: Local Operator Profiles & Shift KPIs
  // ==========================================
  'operators.title': 'Operators & Shift KPIs',
  'operators.profilesCount': 'profiles',
  'operators.namePlaceholder': 'Packer / Supervisor name',
  'operators.roleOperator': 'Operator',
  'operators.roleSupervisor': 'Supervisor',
  'operators.pinPlaceholder': '4-6 digit PIN',
  'operators.addButton': 'Add Profile',
  'operators.status.added': 'Local operator profile saved',
  'operators.error.invalid': 'Could not add operator profile',
  'operators.col.name': 'Operator',
  'operators.col.parcels': 'Parcels',
  'operators.col.avgSec': 'Avg Time',
  'operators.col.flagged': 'Flagged',
  'operators.col.claimRate': 'Claim Rate',
  'operators.col.reviewPending': 'Pending Audit',

  // ==========================================
  // Phase 3: Command Center (Reconcile, Risk, D2C Import, Escalation)
  // ==========================================
  'phase3.title': 'Seller Command Center',
  'phase3.subtitle':
    'Local-only settlement auditing, SKU/courier risk tracking, and D2C CSV imports — zero cloud or bank logins.',
  'phase3.tab.reconcile': 'Settlement Audit',
  'phase3.tab.risk': 'Risk Analytics',
  'phase3.tab.import': 'D2C CSV Import',
  'phase3.reconcile.uploadTitle': 'Drop marketplace settlement CSV',
  'phase3.reconcile.uploadHint':
    'Finds unpaid dispatches, missing RTOs, short payouts, and negative deductions locally.',
  'phase3.reconcile.uploadButton': 'Audit Settlement CSV',
  'phase3.reconcile.noRows': 'No valid settlement rows found in this CSV.',
  'phase3.reconcile.done': 'Settlement audit completed',
  'phase3.reconcile.error': 'Could not read the settlement CSV. Check file encoding and retry.',
  'phase3.reconcile.alreadyClaimed': 'This AWB is already tracked in ClaimRadar.',
  'phase3.reconcile.pushed': 'Added to ClaimRadar',
  'phase3.reconcile.pushError': 'Could not add discrepancy to ClaimRadar.',
  'phase3.risk.skuTitle': 'High-Return / High-Claim SKUs',
  'phase3.risk.courierTitle': 'Courier Damage & Loss Leaderboard',
  'phase3.risk.empty': 'No claims logged yet — analytics populate automatically from your own data.',
  'phase3.import.uploadTitle': 'Import Shopify / WooCommerce / Shiprocket CSV',
  'phase3.import.uploadHint':
    'Loads orders directly into local IndexedDB memory for instant AWB barcode matching.',
  'phase3.import.uploadButton': 'Import Orders CSV',
  'phase3.import.done': 'D2C orders imported',
  'phase3.import.noRows': 'No valid order rows found in this CSV.',
  'phase3.import.error': 'Could not read the orders CSV. Verify headers and retry.',
  'escalation.label': 'Escalation Ladder',
  'escalation.whatsapp': 'Copy WhatsApp Proof',

  // ==========================================
  // Phase 4: Voice TTS, Cancel Watchlist, 6-Angle, P&L, Volumetric, Stepper
  // ==========================================
  'voice.toggleLabel': 'Toggle spoken voice callouts',
  'voice.on': 'Voice On',
  'voice.off': 'Voice Off',
  'cancelWatch.toolbarButton': 'Cancel Watchlist',
  'cancelWatch.bannerTitle': 'DO NOT SHIP — CANCELLED / HOLD ORDER',
  'cancelWatch.title': 'Post-Print Cancellation Watchlist',
  'cancelWatch.subtitle':
    'Paste cancelled AWBs or upload a marketplace cancellation CSV to block shipping after label print.',
  'cancelWatch.placeholder': 'Paste AWBs (one per line or comma-separated) OR CSV with AWB column…',
  'cancelWatch.uploadCsv': 'Upload Cancellation CSV',
  'cancelWatch.addButton': 'Add to Watchlist',
  'cancelWatch.activeList': 'Active Hold / Cancelled AWBs',
  'cancelWatch.none': 'No cancelled AWBs currently on hold.',
  'cancelWatch.empty': 'Paste at least one valid AWB or upload a CSV file.',
  'cancelWatch.added': 'Watchlist updated',
  'sixAngle.toolbarButton': '6-Angle Photos',
  'sixAngle.title': '6-Angle Guided Photo Proof',
  'sixAngle.subtitle':
    'Capture Front, Back, Left, Right, Top, and Bottom stills stitched into one 3×2 proof sheet PNG.',
  'sixAngle.exportButton': 'Export 3×2 Sheet PNG',
  'sixAngle.empty': 'Add at least one angle photo before exporting.',
  'sixAngle.failed': 'Could not stitch proof sheet in this browser.',
  'sixAngle.exported': '6-angle proof sheet downloaded',
  'pnl.title': 'SKU COGS & True Net Profit',
  'pnl.missingSku': 'Enter a SKU code before saving costs.',
  'pnl.saved': 'SKU cost profile saved',
  'volumetric.title': 'Volumetric Weight Overcharge Guard',
  'volumetric.exportButton': 'Export Weight Dispute PDF',
  'volumetric.exported': 'Weight dispute evidence PDF saved',
  'volumetric.divisorLabel': 'Divisor',
  'volumetric.slabGramsLabel': 'Billing slab (g)',
  'volumetric.ratePerSlabLabel': 'Rate / slab (₹, optional)',
  'volumetric.ratePlaceholder': 'From carrier rate card',
  'volumetric.breakdown':
    'Vol: {volumetric}g · Raw: {raw}g · Expected slab: {expectedSlab}g · Billed slab: {actualSlab}g · Overcharged slabs: {slabs}',
  'volumetric.sameSlabZero':
    'Same {slab}g billing slab — ₹0 slab overcharge (no dispute needed)',
  'volumetric.estimatedOvercharge': 'Est. overcharge: {amount}',
  'volumetric.enterRateHint': 'Enter your carrier rate per slab above to estimate ₹ overcharge.',
  'portalStepper.label': 'Quick Portal Copy',

  // ==========================================
  // Phase 5: Vault Ops (Restock Queue, Rack/Bin Map, RTO Pincodes)
  // ==========================================
  'vaultOps.restockTitle': 'Return Restock & Quarantine',
  'vaultOps.exportRestockCsv': 'Export Restock Sheet CSV',
  'vaultOps.restockExported': 'Restock queue CSV exported',
  'vaultOps.binsTitle': 'SKU Rack/Bin & Weight Map',
  'vaultOps.binsHint': 'Upload CSV with columns: SKU, Rack/Bin, Expected Weight (g).',
  'vaultOps.binsUpload': 'Import SKU Bins CSV',
  'vaultOps.binsEmpty': 'No valid SKU rows found. Include a SKU column header.',
  'vaultOps.binsSaved': 'SKU bin locations updated',
  'vaultOps.rtoTitle': 'High-RTO Pincode Watchlist',
  'vaultOps.rtoEmpty': 'Enter at least one valid 6-digit Indian pincode.',
  'vaultOps.rtoSaved': 'RTO pincode watchlist updated',
  'vaultOps.statusRestock': 'Restock',
  'vaultOps.statusQuarantine': 'Quarantine',
  'vaultOps.statusDispute': 'Dispute',
  'vaultOps.rtoPlaceholder': 'e.g. 110001, 400001',
  'vaultOps.skuCount': '{count} SKU(s)',
  'vaultOps.pincodeCount': '{count} pincode(s)',

  // ==========================================
  // Complete i18n: SkuPnlPanel & CommandCenterPanel
  // ==========================================
  'pnl.skuPlaceholder': 'SKU',
  'pnl.cogsPlaceholder': 'COGS ₹',
  'pnl.packPlaceholder': 'Pack ₹',
  'pnl.adsPlaceholder': 'Ads ₹',
  'pnl.colSku': 'SKU',
  'pnl.colUnits': 'Units',
  'pnl.colRev': 'Rev',
  'pnl.colNet': 'Net',
  'pnl.colMargin': 'Margin',
  'volumetric.lenLabel': 'L (cm)',
  'volumetric.widLabel': 'W (cm)',
  'volumetric.heiLabel': 'H (cm)',
  'volumetric.actualLabel': 'Actual (g)',
  'volumetric.billedLabel': 'Billed (g)',
  'phase3.reconcile.discrepancyCount': '{count} discrepancy item(s) flagged',
  'phase3.reconcile.rowsParsed': 'Rows Parsed',
  'phase3.reconcile.matchedOrders': 'Matched Orders',
  'phase3.reconcile.totalSettled': 'Total Settled',
  'phase3.reconcile.flaggedGap': 'Flagged Gap',
  'phase3.reconcile.colAwb': 'AWB',
  'phase3.reconcile.colType': 'Type',
  'phase3.reconcile.colDetail': 'Detail',
  'phase3.reconcile.colGap': 'Gap',
  'phase3.reconcile.colAction': 'Action',
  'phase3.reconcile.claimButton': 'Claim',
  'phase3.risk.colSku': 'SKU',
  'phase3.risk.colClaims': 'Claims',
  'phase3.risk.colRate': 'Rate',
  'phase3.risk.colClaimed': 'Claimed',
  'phase3.risk.colCourier': 'Courier',
  'phase3.risk.colDispatches': 'Dispatches',
  'phase3.risk.colWeightDiff': 'Wt Δ',
  'phase3.risk.colSealDiff': 'Seal Δ',
  'phase3.import.ordersLoaded': '{count} order(s) loaded',
  'phase3.import.summary': 'Imported {count} order(s) into local memory',
  'phase3.import.summarySkipped': 'Imported {count} order(s) into local memory ({skipped} skipped).',

  // ==========================================
  // Complete i18n: Settings Page
  // ==========================================
  'settings.kicker': 'WORKSTATION',
  'settings.title': 'Settings',
  'settings.subtitle': 'Vault, pairing, data & about — everything stays on this PC',
  'settings.lang.enSub': 'Default interface language',
  'settings.lang.hiSub': 'For Indian marketplace sellers',
  'settings.lang.savedEn': 'Language set to English',
  'settings.lang.savedHi': 'Language set to Hindi',
  'settings.pseudo.enabled': 'Pseudo-localization enabled',
  'settings.pseudo.disabled': 'Pseudo-localization disabled',
  'settings.pseudo.desc':
    'Strings are expanded with accented characters to verify 360px width bounds.',
  'settings.pseudo.label': 'Pseudo-localization (Stress test 360px text overflow)',
  'settings.pseudo.hint':
    'Expands all labels with accented characters to catch clipping and layout breakage.',
  'settings.vault.title': 'Evidence vault',
  'settings.vault.sub': 'Where {AWB}_Video.mp4 and photo collages are written',
  'settings.vault.connected': 'Connected — direct disk writes',
  'settings.vault.permission': 'Needs permission re-grant',
  'settings.vault.downloads': 'Downloads fallback active',
  'settings.vault.unset': 'Not set up yet',
  'settings.vault.reconnect': 'Reconnect',
  'settings.vault.connect': 'Connect folder',
  'settings.vault.folderHintPrefix': 'Pick your',
  'settings.vault.folderHintSuffix':
    'folder once — files then write directly to disk with zero uploads.',
  'settings.vault.toastConnected': 'Vault connected',
  'settings.vault.toastConnectedBody': 'Videos & collages now write straight to disk.',
  'settings.vault.toastDownloads': 'Using Downloads fallback',
  'settings.vault.toastDownloadsBody': 'This browser has no direct folder access.',
  'settings.vault.toastCancelled': 'Vault connection cancelled',
  'settings.phone.title': 'Phone-as-scanner companion',
  'settings.phone.sub': 'Pair a phone camera to scan barcodes at this packing table',
  'settings.phone.ready':
    'Wireless phone pairing is ready — open the Recorder to start a pairing session.',
  'settings.phone.previewQr': 'Preview pairing QR format',
  'settings.phone.sampleQrAlt': 'Sample pairing QR',
  'settings.phone.sampleQrNote':
    'Sample — the Recorder generates a live 6-digit room code per session.',
  'settings.phone.notConfigured': 'Not enabled',
  'settings.phone.notConfiguredBody':
    'Wireless phone pairing is not enabled on this build. Use a USB barcode gun or webcam.',
  'settings.phone.usbHint': 'USB / Bluetooth HID guns: plug & play, no setup.',
  'settings.scanner.title': 'Barcode & USB Scanner',
  'settings.scanner.sub':
    'Configure keyboard-wedge guns, suffix terminators, and duplicate debounce',
  'settings.scanner.desc':
    'Supports rapid USB laser guns, Bluetooth wedges, and phone/webcam scanning.',
  'settings.scanner.openWorkbench': 'Scanner Test Workbench',
  'settings.scanner.suffixLabel': 'Suffix Terminator',
  'settings.scanner.suffixEnterOrTab': 'Enter or Tab (Universal Default)',
  'settings.scanner.suffixEnter': 'Enter Only',
  'settings.scanner.suffixTab': 'Tab Only',
  'settings.scanner.suffixNone': 'None (Timeout Burst)',
  'settings.scanner.minLenLabel': 'Min Barcode Length',
  'settings.scanner.debounceLabel': 'Duplicate Debounce (ms)',
  'settings.scanner.caseLabel': 'Case Normalization',
  'settings.scanner.caseUpper': 'UPPERCASE (Standard)',
  'settings.scanner.caseLower': 'lowercase',
  'settings.scanner.casePreserve': 'Preserve Original Case',
  'settings.scanner.stripNoiseLabel': 'Strip AIM Symbology & Control Noise',
  'settings.scanner.stripNoiseHint':
    'Cleans ]C1 headers, invisible control bytes, and whitespace',
  'settings.sound.title': 'Scanner sounds',
  'settings.sound.sub': 'Beeps for scan · start · saved · flag',
  'settings.sound.enableLabel': 'Enable audio feedback',
  'settings.sound.enableHint':
    'Loud, distinct beeps so packers never have to look at the screen',
  'settings.recorder.title': 'Recorder limits & preferences',
  'settings.recorder.sub': 'Target size and duration safeguard (user-configured packaging limits)',
  'settings.recorder.targetSizeLabel': 'Target video size (MB)',
  'settings.recorder.targetSizeUnit': 'MB preferred target',
  'settings.recorder.targetSizeHint':
    'Packaging target size preference. No marketplace size limits are claimed.',
  'settings.recorder.maxDurationLabel': 'Max recording duration safeguard',
  'settings.recorder.maxDurationUnit': 'minutes (auto-stops unattended recordings)',
  'settings.recorder.maxDurationHint':
    'Automatically stops and preserves recording if a parcel station is left open.',
  'settings.claimWindows.title': 'Marketplace claim filing windows',
  'settings.claimWindows.sub':
    'Dispute deadline hours per marketplace. All default values require verification.',
  'settings.claimWindows.note':
    'Dispute filing windows for bad/damaged returns. Custom hours override defaults in ClaimRadar countdown timers immediately.',
  'settings.claimWindows.customBadge': 'Custom',
  'settings.claimWindows.officialHelp': 'Official seller help',
  'settings.claimWindows.noOfficialLink': 'No official link',
  'settings.claimWindows.defaultHours': 'Default: {hours}h',
  'settings.claimWindows.hoursLabel': '{name} claim window hours',
  'settings.claimWindows.hoursUnit': 'hours',
  'settings.claimWindows.resetOneAria': 'Reset {name} to default',
  'settings.claimWindows.resetOneTitle': 'Reset to default',
  'settings.claimWindows.resetAll': 'Reset all claim windows to default',
  'settings.claimWindows.toastUpdated': 'Claim window updated',
  'settings.claimWindows.toastUpdatedBody':
    '{name} set to {hours} hours. Existing claims recalculated.',
  'settings.claimWindows.toastResetOne': 'Claim window reset',
  'settings.claimWindows.toastResetOneBody':
    '{name} restored to default. Existing claims recalculated.',
  'settings.claimWindows.toastResetAll': 'All claim windows reset to defaults',
  'settings.data.title': 'Data & backups',
  'settings.data.sub': 'Local records — media stays on disk',
  'settings.data.exportJson': 'Export JSON backup',
  'settings.data.wipeDb': 'Wipe database',
  'settings.data.wipeConfirm':
    'Wipe ALL {brand} data on this PC (labels, recordings index, claims, license)? Media files on disk are kept.',
  'settings.data.wipeHint':
    'Wiping clears the label memory and claim queue — export a backup first.',
  'settings.data.backupExported': 'Backup exported',
  'settings.data.backupExportedBody': 'All 13 local database tables (no video files) saved as JSON.',
  'settings.data.restoreJson': 'Restore Backup',
  'settings.data.noVideoNote':
    'This backup saves your order index, claims, and ledger records — NOT your video files. Always keep a copy of your local Vault folder.',
  'settings.data.restorePreviewTitle': 'Backup preview ({total} records)',
  'settings.data.restoreConfirm': 'Confirm Merge Restore',
  'settings.data.restoreCancel': 'Cancel',
  'settings.data.restoreSuccess': 'Backup restored safely',
  'settings.data.restoreSuccessBody':
    'Added {inserted}, updated {updated}, kept {skipped} newer local record(s).',
  'settings.data.restoreFailed': 'Backup restore failed',
  'recorder.lowDisk.title': 'Storage is nearly full',
  'recorder.lowDisk.body':
    'Storage is nearly full — free disk space or connect an external drive in Settings before recording long clips.',
  'settings.tour.title': 'Walkthrough & setup guide',
  'settings.tour.sub':
    'Replay the 1-minute guided tour or reconfigure marketplaces, vault, and scanner',
  'settings.tour.body':
    'Anyone using this station later can take the quick tour or run the 3-step setup guide anytime.',
  'settings.tour.startButton': 'Take 1-min tour',
  'settings.tour.restartButton': 'Restart onboarding',
  'settings.telemetry.title': 'Anonymous product analytics & error reporting',
  'settings.telemetry.sub': 'Strictly opt-in. Zero personal data, zero AWBs, zero order IDs, zero SKUs',
  'settings.telemetry.toggleLabel':
    'Share anonymous milestone statistics & scrubbed error reports',
  'settings.telemetry.toggleHint': 'Helps improve {brand} reliability. Disabled by default.',
  'settings.telemetry.enabledTitle': 'Analytics & error reporting enabled',
  'settings.telemetry.disabledTitle': 'Analytics & error reporting disabled',
  'settings.telemetry.enabledBody':
    'Only 5 milestone events and scrubbed error messages will be shared.',
  'settings.telemetry.disabledBody': 'Private mode active. Zero telemetry is transmitted.',
  'settings.telemetry.collectedHeading': 'What is collected (only when enabled):',
  'settings.telemetry.collectedMilestonesLabel': 'Only 5 milestone events:',
  'settings.telemetry.collectedMilestonesBody':
    'Onboarding completed, first label export, first recording saved, paywall viewed, purchase started.',
  'settings.telemetry.collectedErrorsLabel': 'Scrubbed error reports:',
  'settings.telemetry.collectedErrorsBody':
    'Stack traces with all tracking numbers (AWBs), order IDs, SKUs, and file paths completely redacted.',
  'settings.telemetry.neverHeading': 'What is NEVER collected or uploaded:',
  'settings.telemetry.neverLabels': 'No shipping labels, PDFs, or customer addresses.',
  'settings.telemetry.neverMedia':
    'No packing or unboxing videos or photos (files write strictly to your hard drive).',
  'settings.telemetry.neverPii': 'No personal names, phone numbers, or email addresses.',
  'settings.legal.title': 'Legal & Support',
  'settings.legal.sub': 'Privacy, terms, refunds & technical help — strictly transparent',
  'settings.legal.privacy': 'Privacy Policy (Zero-Cloud)',
  'settings.legal.terms': 'Terms of Service',
  'settings.legal.refund': 'Refund & Cancellation',
  'settings.legal.support': 'Support & Diagnostics',
  'settings.legal.hint':
    'Need urgent setup help or troubleshooting? Open Support for direct WhatsApp and zero-PII diagnostic reports.',
  'settings.about.title': 'About',
  'settings.about.summary':
    'Local-first desktop app built for Indian e-commerce sellers. Crop labels, record uncut barcode-verified packing videos, and track return claim deadlines — all on this PC.',
  'settings.about.installPrefix': 'Install as an app:',
  'settings.about.installSteps': 'Chrome → ⋮ → Install {brand}…',
  'settings.about.installSuffix': 'Works fully offline after the first load.',
  'settings.about.storageLine': 'Storage: Local disk vault & browser database',
  'settings.about.zeroServer': '₹0 server cost',
  'settings.about.techDisclosure': 'Technical diagnostics',
  'settings.about.techStack':
    'Engine stack: PDF processing via pdfjs + pdf-lib, barcode scanning via native BarcodeDetector with ZXing fallback, video recording via canvas compositing + MediaRecorder (~1.2 Mbps), storage via IndexedDB + File System Access API.',
  'settings.about.techPairingEnv':
    'Optional phone pairing build flags: VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (Supabase Realtime broadcast). Status: {status}.',
  'settings.about.techPairingConfigured': 'configured',
  'settings.about.techPairingUnset': 'not set',
  'settings.report.button': 'Send Problem Report',
  'settings.report.modalTitle': 'Privacy-Safe Problem Report',
  'settings.report.modalSub':
    'Review the exact report below before sending. No AWBs, order IDs, SKUs, customer names, file paths, or videos are included.',
  'settings.report.openWhatsApp': 'Open in WhatsApp',
  'settings.report.openEmail': 'Open in Email',
  'settings.report.close': 'Close',
  'license.revokedNotice':
    'Your paid license was refunded or revoked, so this workstation has switched to the Free plan. Contact support if you think this is a mistake.',
  'workspace.dailyMode': 'Daily Mode',
  'workspace.allTools': 'All Tools',
  'workspace.advancedTools': 'Advanced Warehouse Tools',
  'featureGate.defaultDesc':
    'Included in {plan}. Upgrade your local license to unlock this tool on your workstation.',
  'featureGate.unlockWith': 'Unlock with {plan}',
  'license.seatLimitNotice':
    'This license is already active on the maximum number of workstations ({maxSeats}). Remove an unused device or contact support.',
  'dbRecovery.quotaTitle': 'Browser storage is almost full',
  'dbRecovery.corruptTitle': 'Local app database needs attention',
  'dbRecovery.videosSafeSubtitle': 'Your saved packing videos in your Vault folder are safe.',
  'dbRecovery.quotaBody':
    'Your browser ran out of space to save new label memory or claim records locally.',
  'dbRecovery.corruptBody':
    'Chrome could not read the local label/claims database after a browser crash or update.',
  'dbRecovery.nextStepsHeading': 'Recommended next steps',
  'dbRecovery.quotaStep1': 'Free disk space on your C: drive or close heavy browser tabs.',
  'dbRecovery.quotaStep2': 'Open Settings → Data & backups to export a JSON backup of your records.',
  'dbRecovery.corruptStep1': 'Close other SABOOT tabs and click Reload app below.',
  'dbRecovery.corruptStep2':
    'If the message returns, export a backup from Settings and contact support before clearing browser site data.',
  'dbRecovery.vaultSafeNote': 'SABOOT never deletes video files stored in your local Vault folder.',
  'dbRecovery.reloadButton': 'Reload app',

  // ==========================================
  // Optional Paid Account Login & Seat Management
  // ==========================================
  'account.sectionTitle': 'Account & Bound PCs',
  'account.sectionSub': 'Optional sign-in to auto-activate your paid license and manage PC seats. Free tools need no login.',
  'account.privacyNote': 'Only your email, license status, and hashed PC seat IDs sync. Videos, labels, AWBs, orders, and buyer data never leave this PC.',
  'account.signInHeading': 'Sign in to link your license (Email OTP / Google)',
  'account.signInSub': 'Signing in links your Razorpay purchase automatically — zero copy-paste.',
  'account.emailPlaceholder': 'you@yourstore.in',
  'account.sendCode': 'Send 6-digit code',
  'account.codePlaceholder': 'Enter 6-digit code',
  'account.verifyCode': 'Verify & Sign In',
  'account.changeEmail': 'Change email',
  'account.continueGoogle': 'Continue with Google',
  'account.codeSent': '6-digit sign-in code sent to your email.',
  'account.signedInAs': 'Signed in as {email}',
  'account.syncNow': 'Sync License Now',
  'account.ivePaidActivate': "I've Paid — Activate Automatically",
  'account.noPaidLicense': 'No active paid license found for this email yet.',
  'account.activatedAuto': 'License activated automatically on this PC!',
  'account.seatsUsed': '{used} / {total} PCs',
  'account.removePc': 'Remove PC',
  'account.pcRemoved': 'PC removed from license. That seat is now free.',
  'account.signOut': 'Sign Out',
  'account.signOutNote': 'Signing out never deletes local Vault videos or records.',
  'account.noDevices': 'No PCs bound yet.',
  'account.pasteKeyAlt': 'Already have an offline license key? Paste key below.',
  'account.expiresLabel': 'Expires',
  'account.continueWithoutSignIn': 'Continue to Razorpay without sign-in',
  'account.err.sendOtp': 'Could not send OTP. Check your email address and try again.',
  'account.err.invalidCode': 'Invalid or expired code. Enter the latest 6-digit code from your email.',
  'account.err.googleFailed': 'Google sign-in failed. Please try again or use Email OTP.',
  'account.err.seatLimit': 'All workstation seats are in use. Remove an old PC below and try again.',
  'account.err.activationFailed': 'Activation failed. Try again or paste your offline license key.',
  'account.err.removePcFailed': 'Could not remove PC. Check your internet connection and try again.',

  // ==========================================
  // Tier Locking, Upgrade & Double-Payment Guard
  // ==========================================
  'tier.currentActive': 'Current plan active',
  'tier.alreadyIncluded': 'Already included in your plan',
  'tier.alreadyPurchasedBadge': 'INCLUDED',
  'tier.currentBadge': 'ACTIVE',
  'tier.upgradeTo': 'Upgrade to {plan}',
  'tier.buyPlan': 'Buy {plan}',
  'tier.buyViaRazorpay': 'Buy {plan} via Razorpay',
  'tier.upgradeViaRazorpay': 'Upgrade to {plan} via Razorpay',
  'tier.highestPlanTitle': "You're on our highest plan — {plan}",
  'tier.highestPlanDesc':
    'Every SmartLabel, Packing Recorder, ClaimRadar Pro, and Warehouse 3-Table feature is already unlocked on this workstation. No additional payment is needed.',
  'tier.noDoublePayNotice':
    'Your current plan ({current}) is already active. Lower tiers and your current plan are locked to prevent accidental double payments.',
  'tier.lockedBadge': 'Locked · {plan}',
  'tier.lockedFeatureReason': '{feature} is included on {plan} and higher plans.',
  'tier.upgradeButton': 'Upgrade to {plan}',

  // ==========================================
  // Payment & Activation Status Modals
  // ==========================================
  'payment.activatedTitle': '{plan} activated!',
  'payment.activatedSubtitle': 'Your offline license is verified and ready on this workstation.',
  'payment.movedTitle': 'License moved to this PC',
  'payment.movedSubtitle': 'Your active plan has been transferred cleanly to this workstation.',
  'payment.upgradedTitle': 'Upgraded to {plan}!',
  'payment.upgradedSubtitle': 'New higher-tier features are unlocked immediately on this PC.',
  'payment.detailPlan': 'Active plan',
  'payment.detailSeats': 'Workstation seats',
  'payment.detailValidUntil': 'Valid until',
  'payment.detailPaymentId': 'Payment reference',
  'payment.detailOfflineNote':
    'Verified locally using an ES256 cryptographic signature. Zero internet needed to keep working.',
  'payment.startWorking': 'Start using features',
  'payment.checkoutOpenedTitle': 'Checkout opened in a new tab',
  'payment.checkoutOpenedSubtitle':
    'Complete your payment safely there. Avoid clicking Buy again to prevent duplicate charges.',
  'payment.checkoutOpenedBody':
    'After completing payment for {plan} ({amount}), return to this window. Sign in to auto-activate your license or paste the signed license key sent to your email.',
  'payment.ivePaidButton': 'Paste license key',
  'payment.doneClose': 'Close',
  'payment.pendingTitle': 'Payment confirmation pending',
  'payment.pendingSubtitle':
    'We have not received final confirmation from Razorpay yet. Please do not pay again.',
  'payment.pendingBody':
    'UPI and bank payments sometimes take a few minutes to settle. Once confirmed, your signed offline license key will be emailed to you. If money was deducted, contact {supportEmail} with your payment reference.',
  'payment.failedTitle': 'Payment could not be completed',
  'payment.failedSubtitle': 'No plan was changed on this workstation.',
  'payment.failedBody':
    'Your payment did not go through or was interrupted. Check your UPI app, card limit, or internet connection and try again. If money was deducted, it usually reverses in 5–7 business days or write to {supportEmail}.',
  'payment.cancelledTitle': 'Checkout cancelled',
  'payment.cancelledSubtitle': 'No charge was initiated from this page.',
  'payment.cancelledBody':
    'You can keep using Free Forever tools offline anytime, or return whenever you are ready to upgrade.',
  'payment.returnSuccessTitle': 'Payment received — activate your license',
  'payment.returnSuccessSubtitle':
    'Thank you for choosing SABOOT. Complete activation on this workstation below.',
  'payment.returnSuccessBody':
    'Your payment appears successful. Paste the signed offline license key emailed to you (or use Account Sign-In to auto-activate immediately).',
  'payment.retryButton': 'Try again',
  'payment.contactSupport': 'Email {supportEmail}',
  'payment.viewPlans': 'Review plans',

  // ==========================================
  // Offline Mode Action Modal
  // ==========================================
  'offline.modalTitle': 'Internet connection required',
  'offline.modalSubtitle': 'You are currently offline. This action needs an active connection.',
  'offline.actionSummary': 'Cannot run "{action}" while offline.',
  'offline.nextStep':
    'Reconnect to Wi-Fi or mobile data, then click Check Connection & Retry. Do not worry — none of your local data or videos are affected.',
  'offline.stillWorksTitle': 'What still works offline right now',
  'offline.stillWorksLabels': 'SmartLabel cropping, sorting & thermal PDF export',
  'offline.stillWorksRecorder': 'AWB packing & return unboxing video recording',
  'offline.stillWorksVault': 'Evidence Vault playback, Claim Kits & local searches',
  'offline.stillWorksLicense': 'Pasting an existing ES256 offline license key',
  'offline.retryOnline': 'Check connection & retry',
  'offline.stillOfflineToast': 'Still offline. Please check your Wi-Fi or mobile data and try again.',
  'offline.backOnlineToast': 'Back online! Continuing your action now.',
  'offline.useKeyOffline': 'Enter license key offline',
  'offline.copyInstead': 'Copy text offline',
  'offline.badgeHint': 'Offline mode — click to see what works offline',
  'offline.accountBanner':
    'You are offline. Sign-in, license sync, and PC seat removal need internet. Your existing license and local Vault videos continue working normally.',
  'offline.phoneBanner':
    'You are offline. Live Wi-Fi pairing needs internet, but you can still record videos directly on this phone and download them locally.',

  // Primary Camera selector (all tiers)
  'recorder.primaryCam.selectLabel': 'Primary camera',
  'recorder.primaryCam.defaultOption': 'Default camera',
  'recorder.primaryCam.refreshLabel': 'Refresh camera list',
  'recorder.primaryCam.switched': 'Primary camera switched',
  'recorder.primaryCam.unavailable': 'Selected camera unavailable — using demo mode',

  // Recorder main status / banners
  'recorder.status.waitingForScan': 'WAITING FOR SCAN',
  'recorder.status.returnUnboxing': 'RETURN UNBOXING',
  'recorder.status.returnUnboxingScan': 'RETURN UNBOXING SCAN',
  'recorder.status.holdReturnBarcode': 'Hold returned parcel barcode inside frame',
  'recorder.status.holdAwbBarcode': 'Hold AWB barcode inside frame',
  'recorder.status.scanReturnPrompt': 'Scan returned parcel AWB barcode to start guided unboxing',
  'recorder.status.scanAwbPrompt': 'Scan an AWB barcode — or type it below and press Enter',

  // SmartLabel dropzone
  'labels.dropTitle': 'Drop shipping label PDFs here',
  'labels.selectPdfs': 'Select PDF files',
  'labels.trySamples': 'Try with sample labels',

  // Claim evidence modal
  'claims.evidence.noDispatch90d': 'No dispatch recording found for this AWB within the 90-day window.',
  'claims.evidence.noReturnLinked':
    'Return unboxing clip not linked — it may have been recorded before ClaimRadar was active.',

  // Overview page
  'overview.heroHeadline': 'Every parcel, proven.',
  'overview.heroSubtitle':
    'Crop labels to thermal size, record uncut barcode-verified packing videos, and track every marketplace claim window. All on your device, free to start.',
  'overview.ctaCrop': 'Crop labels',
  'overview.ctaRecorder': 'Open AWB Recorder',
  'overview.kpiLabels': 'Labels cropped today',
  'overview.kpiRecordings': 'Parcels recorded today',
  'overview.kpiPendingClaims': 'Pending claims',
  'overview.kpiRate': 'Dispute resolution rate',
  'overview.pipelineKicker': 'THE DAILY LOOP',
  'overview.pipelineTitle': 'From label PDF to won claim',
  'overview.trendsTitle': 'Weekly Activity & Station Setup',
  'overview.trendsSub': '7-day labels vs proof clips chart and quick setup checklist.',
  'overview.setupTitle': 'Set up your station',
  'overview.setupDone': 'Station fully armed',
  'overview.setupCrop': 'Crop a label batch',
  'overview.setupRecord': 'Record a parcel proof video',
  'overview.setupVault': 'Connect the evidence vault',
  'overview.setupClaim': 'Prepare a claim pack',
  'overview.setupPlan': 'Go premium with a plan',

  // Reset all settings to defaults
  'settings.reset.title': 'Reset Settings to Defaults',
  'settings.reset.sub': 'Restore app preferences without deleting any business data',
  'settings.reset.button': 'Reset Settings to Defaults',
  'settings.reset.hint':
    'Resets theme, language, workspace view, claim windows, scanner rules, recorder limits, camera selection, beeps, and telemetry.',
  'settings.reset.modalTitle': 'Reset all settings to factory defaults?',
  'settings.reset.modalDesc':
    'Choose Reset to restore only your preferences back to default values. Your business data and evidence videos are never touched.',
  'settings.reset.willResetHeading': 'What will reset:',
  'settings.reset.willResetBody':
    'Theme (Dark), language (English), pseudo-localization (Off), workspace view (Daily Essentials), custom claim windows, barcode scanner settings, recorder target size (50 MB default) & max duration (5 min), saved primary camera, voice callouts (On), audio beeps (On), and telemetry opt-in (Off).',
  'settings.reset.willKeepHeading': 'What stays completely safe:',
  'settings.reset.willKeepBody':
    'All orders, batches, dispatch & return videos, Vault folder & disk files, claims, active license, daily counters, operators, cancelled AWBs, SKU costs/bins, and RTO pincodes.',
  'settings.reset.confirm': 'Yes, Reset Settings',
  'settings.reset.cancel': 'Cancel',
  'settings.reset.successTitle': 'Settings reset to defaults',
  'settings.reset.successBody':
    'Preferences restored. All orders, videos, claims, and license data remain intact.',

  // Claim evidence vault reconnect hint
  'claims.evidence.fileOnDiskHint':
    'Recording metadata found, but video file is stored in your local Vault folder. Reconnect your Vault folder in Settings to replay.',

  // Settings workspace view
  'settings.workspace.title': 'Workspace View',
  'settings.workspace.sub':
    'Keep navigation focused on the core daily loop, or show every warehouse & analytics tool at once.',
  'settings.workspace.essentialsTitle': 'Daily Essentials',
  'settings.workspace.essentialsSub': 'Core 3-step loop + collapsible tools',
  'settings.workspace.fullTitle': 'Full Workspace',
  'settings.workspace.fullSub': 'Show all pages & warehouse tools',
  'settings.workspace.updatedTitle': 'Workspace updated',
  'settings.workspace.essentialsActive': 'Daily Essentials view active.',
  'settings.workspace.fullActive': 'Full Workspace view active.',

  // Service worker update notice
  'sw.updateTitle': 'New version ready',
  'sw.updateMessage':
    'A newer version of SABOOT is available. Refresh this tab after finishing your current recording to load it.'
};

export type I18nKey = keyof typeof en;
