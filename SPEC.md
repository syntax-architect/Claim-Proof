# SABOOT Suite — Product & Architecture Specification (SPEC.md)

**SABOOT** is a local-first, zero-server-cost Desktop Progressive Web App (PWA) designed specifically for Indian e-commerce sellers shipping on **Meesho, Flipkart, Amazon India, Myntra, and AJIO**.

The core mission of SABOOT is to stop return fraud, transit pilferage, and wrongful marketplace claim rejections by pairing daily high-speed shipping label workflow with tamper-evident, uncut barcode-verified packing and unboxing video evidence.

---

## 1. Module Architecture & Capabilities

### 1.1 SmartLabel Studio (Module A)
A high-throughput browser-based shipping label parser, vector cropper, and warehouse organizer.
* **Input:** Accepts drag-and-drop batch upload of up to 15 marketplace shipping-label PDFs at once.
* **Vector Parsing (`pdfjs-dist`):** Extracts textual layers without raster distortion:
  * Air Waybill (AWB) / Tracking Number
  * Order ID
  * Stock Keeping Unit (SKU)
  * Size and Color attributes
  * Quantity (Units)
  * Courier Partner (Valmo, ValmoPlus, Delhivery, Ekart, Shadowfax, Xpressbees, Ecom Express, DTDC)
  * Marketplace Identifier (Meesho, Flipkart, Amazon, Myntra, AJIO)
  * Label Content Bounding Box coordinates
* **Vector Cropping & Formatting (`pdf-lib`):**
  * Presets: 4×6 inch (100×150 mm standard thermal), 4×4 inch, and 4-per-A4 grid cut sheets.
  * Stamping: Automatically injects a high-visibility SKU footer strip (`SKU | Size | Qty | Date`) along the bottom margin.
  * Multi-Quantity Guard: Detects orders where `Qty > 1` and stamps a high-visibility red border and `MULTI-QTY: X UNITS` badge to prevent packing omissions.
  * Courier Grouping: Sorts labels by courier partner and SKU to streamline carrier handovers.
* **Warehouse Manifests:** Automatically prepends an aggregate Warehouse Picklist and Courier Handover Manifest summarizing parcel counts and SKU units per carrier.
* **IndexedDB Order Memory:** Automatically indexes extracted AWBs into Dexie IndexedDB so the video recorder can auto-match parcels in sub-milliseconds without manual data entry.

### 1.2 SABOOT AWB Recorder (Module B)
A rapid, hands-free video recording packing station designed for fast warehouse table operation.
* **Hands-Free Triggering & Barcode Scanner Subsystem:**
  * **Keyboard-Wedge USB / Bluetooth HID Scanner Listener (`src/lib/hidScanner.ts` & `src/config/scannerConfig.ts`):**
    * **Typing Speed Detection:** Analyzes inter-keystroke timing deltas. Hardware laser/CCD barcode guns emit keystroke bursts at <80ms intervals (typically 10–35ms), whereas human typing averages 120–250ms with high variance.
    * **Form Field Isolation:** Transparently distinguishes barcode scanner bursts from normal human typing inside `<input>`, `<textarea>`, and `contentEditable` fields. Normal typing in text inputs is ignored; high-speed scanner bursts are captured, processed, and the form field cleared.
    * **Configurable Suffix & Terminators:** Supports `Enter`, `Tab`, `EnterOrTab`, or `None` (idle timeout fallback).
    * **Prefix & Symbology Cleaning:**
      * Automatically strips ISO/IEC 15424 standard AIM Symbology Identifiers (e.g. `]C1` for Code 128, `]e0` for EAN-13, `]A0` for Code 39, `]Q1` for QR).
      * Strips leading/trailing ASCII control characters (`\x00-\x1F`, `\x7F`), carriage returns, and whitespace.
      * Strips user-configured custom prefix strings (e.g. carrier identifiers).
      * Normalizes case according to configuration (`uppercase`, `lowercase`, `preserve`).
    * **Duplicate Scan Debounce:** Configurable debounce suppression window (default 1,500 ms) preventing double-scans from accidental repeat trigger pulls.
    * **Minimum Length Guard:** Configurable minimum code length (default 4 chars) preventing stray single-key activations.
    * **Acoustic & Visual Feedback:**
      * Valid scan: Web Audio API crisp 1046.5 Hz sine tone (70ms) + green confirmation indicator.
      * Invalid scan: Descending 280 Hz -> 140 Hz sawtooth buzz (180ms) + red visual flash ring and actionable warning toast.
  * **Phone & Web Camera Barcode Scanner (`src/lib/cameraScanner.ts`):**
    * Uses native browser `BarcodeDetector` API for zero-overhead hardware-accelerated scanning, falling back automatically to `@zxing/library` when unsupported.
    * Hardware Torch Control: Detects `torch` capability via `MediaTrackConstraints` and provides an instant toggle (`hasTorch`, `isTorchOn`, `setTorch`).
    * Hardware Zoom Control: Queries camera `zoom` capability (min, max, step) and provides an interactive slider (`hasZoom`, `getZoomRange`, `setZoom`).
    * Shares the identical barcode normalization, noise stripping, duplicate debounce, and audio tone pipeline.
* **Scanner Test Workbench (`src/pages/ScannerTestPage.tsx`, `/scanner-test`):**
  * Dedicated interactive diagnostic laboratory for testing and calibrating any barcode scanner gun or camera.
  * Live Keystroke Inspector displaying every raw key event with exact millisecond intervals.
  * Speed & Burst Analytics calculating key count, total burst duration (ms), average ms/key, and detected terminator.
  * Typing Sandbox comparing slow manual keyboard typing vs high-speed barcode gun bursts inside form fields.
  * Live camera preview with hardware torch toggle and zoom slider.
  * Acoustic sound testing for good scan sine tone and invalid scan buzz.
  * Quick settings controls for prefix, suffix, min length, debounce duration, noise stripping, and case handling.
  * Scan session history table with Indian Standard Time (`IST`) timestamps.
* **Packing Video Stream (`MediaRecorder` & Canvas Compositor):**
  * Records continuous uncut MP4/WebM video at ~1.2 Mbps.
  * Dynamically burns in an live timestamp evidence banner across the top:
    `VERIFIED UNCUT PROOF | AWB | ORDER ID | SKU (QTY) | LIVE IST TIMESTAMP (DD-MMM-YYYY HH:mm:ss.SSS)`
* **Automated Evidence Photo Collage:**
  * Automatically captures 4 timed high-resolution JPEG still frames mid-recording (at T+0.5s, T+3s, T+6s, and T+9s).
  * Stitches the 4 stills into a 2×2 evidence photo collage (`{AWB}_Photo_Collage.jpg`).
* **Sub-100ms Parcel Chaining:** Scanning the next AWB immediately finalizes, saves the previous recording, and starts the next clip with zero mouse or keyboard interaction.
* **Dual Operation Modes:**
  * **Dispatch Mode:** For outbound order packing.
  * **Return Unboxing Mode:** A guided unboxing workflow engineered specifically to produce dispute evidence that satisfies Indian marketplace seller panels (Meesho, Flipkart, Amazon India, Myntra, AJIO, Snapdeal, GlowRoad):
    * **Continuous Uncut Video Rule:** Marketplaces summarily reject spliced or paused return footage. Pausing mid-recording is strictly blocked with an explanatory warning in plain language.
    * **Guided Live Checklist Overlay:** Config-driven checklist (`src/config/evidenceChecklists.ts`) showing required steps with official citations (marked `UNVERIFIED - check your seller panel` until confirmed by seller).
    * **Step Actions & Hotkeys:** Every step is tickable via click or physical keyboard keys (`1`–`6` or `T` to advance). Ticks record completion timestamp and video offset seconds.
    * **Mandatory Package Condition Tag:** Enforces condition selection (`good`, `wrong_item`, `empty`, `damaged`, `used_worn`) before allowing the recording to be finalized.
    * **Automatic ClaimRadar Integration:** Selecting any defective condition (`damaged`, `wrong_item`, `empty`, `used_worn`) automatically creates a pending claim item with marketplace countdown in ClaimRadar.
    * **Burned-in Evidence Banner:** Dynamically watermarks `[RETURN UNBOXING]` vs `[DISPATCH]` alongside AWB, order ID, SKU, and live Indian Standard Time (`DD-MMM-YYYY HH:mm:ss.SSS IST`).
    * **Hardware & Network Resilience:** Mid-recording camera disconnects or interruptions trigger emergency save of in-progress footage flagged as `partial: true` to prevent evidence loss (Rule 11).
    * **Take Indexing:** Repeated scans of the same AWB automatically version files (`Return_Video_{AWB}_Take2.mp4`) preserving all attempts.
* **Synthetic Demo Camera:** Allows complete testing of the recording pipeline without requiring a physical webcam.

### 1.3 ClaimRadar (Module C)
A real-time dispute radar and evidence preparation studio for recovering revenue from bad returns.
* **Return Flagging:** Flag bad returns with specific dispute reasons (`Damaged`, `Used/Worn`, `Wrong/Swapped item`, `Missing item`, `Empty package`).
* **Live Deadline Radar:** Countdown timers based on individual marketplace dispute filing windows:
  * Meesho SAFE: 7 days (168 hours) *[UNVERIFIED — behind Supplier Panel login]*
  * AJIO: 72 hours (3 calendar days) *[UNVERIFIED — weekends count; 24–48h CCTV reply window]*
  * Snapdeal: 72 hours default reminder *[UNVERIFIED — dynamic Seller Panel timer]*
  * Myntra: 14 days (336 hours) *[UNVERIFIED — behind Partner Portal login]*
  * Flipkart SPF: 14 days (336 hours) *[UNVERIFIED — 60–120d lost/undelivered; 7d appeal]*
  * Amazon SAFE-T: 15 calendar days (360 hours) *(verified `2026-12-26`; lost-in-transit non-returned orders have a separate 50–75 day Seller Central window)*
  * GlowRoad: 48 hours *[UNVERIFIED — behind Supplier Panel login]*
* **Centralized Marketplace Claim Windows (`src/config/claimWindows.ts`):**
  * Defines official seller help URLs (`sourceUrl`), dispute window duration (`hours`, `defaultHours`), verification status (`lastVerified`), and a strict `verified: boolean` flag.
  * Unverified windows display an explicit `"UNVERIFIED, check your seller panel."` warning badge in ClaimRadar and Settings until verified by the seller.
  * User-customizable: Sellers can edit any marketplace claim window duration and reset back to defaults at any time.
  * Automatic claim recalculation: Whenever a claim window is edited, existing active claims for that marketplace recalculate their deadline and record an explanatory note: `[Window updated from Xh to Yh on DD-MMM-YYYY HH:mm:ss IST]`.
* **Global Urgency Alert Banner (`src/components/claims/ClaimUrgencyAlertBanner.tsx`):**
  * Displays a high-visibility alert banner across every page in the application shell when any active claim is within 24 hours (warning, amber token) or 6 hours (critical, danger token) of expiring.
  * Provides live ticking countdown and 1-click "Prepare Claim" navigation to ClaimRadar.
  * Feature Flag: Controlled via `claimRadarUrgencyBanner` in `src/config/featureFlags.ts`.
* **IST-First Delivery Date Calculation & Edge Case Guards:**
  * Dispute deadlines are strictly computed in Indian Standard Time (IST, UTC+05:30) from the return delivery date entered by the user.
  * Past dates guard: Flags returns delivered in the past where the dispute window has already expired, prompting manual filing with proof of delay.
  * Clock-skew resilience: Resilient against device clock changes without NaN or infinite loops.
* **Calendar Export & Desktop Reminders:**
  * **RFC 5545 Calendar Export (`src/lib/calendarExport.ts`):** 1-click export of `.ics` calendar files with embedded 24-hour (`-PT24H`) and 6-hour (`-PT6H`) reminders compatible with Google Calendar, Outlook, and Apple Calendar.
  * **Optional Browser Notifications (`src/lib/claimNotifications.ts`):** Requests permission with a plain-language explanation dialog (zero marketing promises, 100% private on-device) and fires desktop alerts at 24h and 6h marks.
  * Feature Flags: `claimCalendarExport` and `claimNotifications` in `src/config/featureFlags.ts`.
* **Side-by-Side Matcher:** Cross-references the original outbound Dispatch recording against the Return Unboxing recording for the same AWB.
* **Dispute Dossier Packaging:** Generates marketplace-tailored dispute claim text and packages side-by-side photo collages and video files for 1-click upload to seller support tickets.
* **Template-Based Dispute Messages (`src/config/disputeTemplates.ts`):**
  * Multi-language support: English (`en`) and Hindi (`hi`).
  * Structured categories: General Discrepancy (`general`), Wrong/Swapped Item (`wrong_item`), Damaged Item (`damaged`), and Empty Package/Missing Item (`empty`).
  * Auto-populated data fields: Order ID, AWB, SKU, dispatch date (IST), return unboxing date (IST), what was sent (with quantity and size), and what was received.
  * Preview & Highlight: Visual preview prominently highlights missing/unverified fields in amber with informative tags (`[MISSING: ...]`).
  * Live Customization: Full user editability before copying, accompanied by a dynamic character counter and one-click copy to clipboard.
  * Polite & Factual Tone: Strictly excludes accusatory words (e.g. fraud, scam, cheat, theft, guarantee) and contains zero legal/policy citations unless explicitly added by the user.
  * Feature Flag: Controlled via `disputeTemplates` in `src/config/featureFlags.ts`.
* **1-Click Claim Kit Generator (`src/services/claimKitBuilder.ts`, `src/components/claims/ClaimKitModal.tsx`):**
  * One-click packaging of dispute evidence into an organized folder (`ClaimKit_{AWB}`) on local disk or downloadable zero-dependency ZIP archive (`ClaimKit_{AWB}.zip`).
  * Contents:
    * Outbound dispatch packing video and inbound return unboxing video (prefers MP4 when supported, announces format used).
    * Extracted key moment still frames saved in `Key_Frames/` subdirectory.
    * Official Claim Summary Sheet PDF (`Claim_Summary_{AWB}.pdf`) generated client-side via `pdf-lib` with shipment table, barcode verification chain, burnt-in IST timestamps, checklist verification rows, dispute dossier letter, and local-first verification footer.
    * Standalone dispute dossier letter (`Dispute_Letter_{AWB}.txt`).
  * Target-size re-encoding setting (default none): re-encodes only when exceeding configured target limit (Meesho 50MB, Amazon 25MB, Flipkart 100MB, custom).
  * Strict legibility quality gate: enforces `MIN_LEGIBLE_BITRATE = 350,000` bps; throws plain-language actionable error if target size would render text or barcodes unreadable (never silently degrades).
  * Optional recipient address privacy blur (off by default): masks buyer name and phone on canvas while preserving AWB barcode.
  * 100% computed locally on device (zero cloud uploads).
  * Real-time progress bar (0–100%) and cancel button with atomic rollback ensuring zero partial/corrupted files remain.
  * Robust edge case handling: folder name collision resolution (`ClaimKit_{AWB} (1)`, `(2)`), missing return video handled gracefully with warning, and storage permission revocation detection with actionable recovery.
  * IndexedDB schema version bump (v4) with automated upgrade migration initializing `claimKitGeneratedAt`.
  * Feature Flag: Controlled via `claimKitBuilder` in `src/config/featureFlags.ts`.

### 1.4 Money & Claims Ledger (Module D)
A local-first financial recovery ledger tracking disputes, cash recoveries, and software ROI.
* **Claims Ledger Table:** Tracks AWB, marketplace, status (`not_filed`, `filed`, `won`, `partly_won`, `lost`), `amountClaimedPaise`, `amountRecoveredPaise`, `filedAt`, `resolvedAt`, and seller `notes`.
* **Quick Status & Amount Form:** Modal form for instant updates, auto-populating amounts when claims are won, lost, or partly won.
* **Audit Trail:** Preserves an immutable on-device audit log (`auditTrail`) of all past edits to claim status, amounts, and notes with IST timestamps.
* **CSV Ledger Import & Export:** Full bidirectional RFC 4180 CSV export and import with field validation, negative/huge amount guards (up to ₹1,00,00,000), and IST formatting.
* **Money Dashboard & Date Filter:** Real-time totals and counts for filed, won, lost, pending, and recovered disputes across All Time, Today, Last 7 Days, Last 30 Days, and This Month in IST.
* **Zero Fake Statistics:** Win rate and recovery percentages are strictly suppressed until at least 10 resolved claims exist on the seller's device, then labeled explicitly as "your own results".
* **Plan Breakeven Meter:** Real-time ROI meter comparing total recovered revenue against user-entered software plan cost, celebrating when the software has paid for itself (hidden when no data/cost entered).
* **Feature Flag:** Controlled via `moneyLedger` in `src/config/featureFlags.ts`.

### 1.5 Evidence Vault
A zero-cloud, private local storage engine.
* **Direct File System Access:** Uses the Chromium File System Access API (`showDirectoryPicker`) to write MP4/WebM videos and JPEG collages directly to the seller's hard drive without server bandwidth or cloud storage fees.
* **Directory Layout:**
  ```
  <Vault_Root>/
    └── <YYYY-MM-DD>/
          ├── Dispatch/
          │     └── <AWB>/
          │           ├── <AWB>_Video.mp4
          │           └── <AWB>_Photo_Collage.jpg
          └── Return/
                └── <AWB>/
                      ├── <AWB>_Video.mp4
                      └── <AWB>_Photo_Collage.jpg
  ```
* **Downloads Fallback:** For browsers without File System Access API, files save seamlessly through browser downloads.
* **Media Cache:** Rolling local blob cache stored inside IndexedDB to provide immediate instant replays inside the UI.

### 1.6 Unified Global Evidence Search
A sub-200ms multi-index search engine and accessible modal dialog unifying packing videos, return unboxing footage, photo collages, and marketplace dispute claim status.
* **Global Access & Keyboard Shortcuts:**
  - Accessible via `Ctrl+K` / `⌘K` global keyboard shortcut or the search button in the TopBar and Command Palette.
  - Automatically captures USB/Bluetooth barcode scanner gun bursts anywhere in the application shell.
* **Input Sanitization & Tolerant Matching (`src/services/evidenceSearch.ts`):**
  - Trims leading/trailing whitespace, converts input to lowercase for case-insensitive lookup.
  - Automatically strips laser barcode scanner control characters, non-printable bytes, and suffix delimiters (`\r`, `\n`, `\t`).
  - Supports exact prefix matching via IndexedDB multi-field indexes (`awb`, `orderId`, `sku`) with in-memory substring/partial matching fallback.
* **Performance Benchmark SLA Guard:**
  - Guaranteed sub-200ms latency across 10,000+ local IndexedDB parcel and recording records (measured typically < 60ms).
* **Unified Evidence Dossier Aggregation:**
  - Consolidates multiple takes/attempts for the same AWB, categorizing the latest verified attempt and listing previous takes in a duplicate attempts dropdown.
  - Cross-references outbound Dispatch video, inbound Return Unboxing video, 2×2 photo collages, and active ClaimRadar dispute claim status into a single comprehensive dossier.
* **Actionable Statuses & Plain-Language Next Steps:**
  - **Found:** Direct 1-click video replay and photo collage preview.
  - **Missing Disk File:** Detects when vault files were moved or the drive was disconnected, displaying `"Evidence file not found on disk"` with an actionable `"Relink Vault Folder"` button.
  - **Not Recorded:** Handles return-only parcels or missing dispatch footage, displaying an actionable `"Open Packing Station"` link to begin immediate recording.
* **Large Result Set Pagination:**
  - Paginates search results (10 dossiers per page) with Previous and Next controls, active page indicator, and result count with elapsed latency in milliseconds.
* **Zero-Cloud Privacy (Rule 4):**
  - 100% computed on-device using local IndexedDB tables; zero search queries or parcel identifiers ever leave the seller's computer.
* **Feature Flag:** Controlled via `FEATURES.globalEvidenceSearch` in `src/config/features.ts`.

### 1.7 Pricing & Offline Licensing Engine
A hardware-bound, offline-verifiable cryptographic licensing system.
* **Single Source of Truth (`src/config/plans.ts`):** Defines all plans in INR (Starter Station ₹349/mo or ₹2,499/yr, ClaimRadar Pro ₹599/mo or ₹4,499/yr, Warehouse ₹1,199/mo or ₹8,999/yr), consumed uniformly across UI and tests.
* **Launch Payment Checkout:** Direct "Buy" button opens a Razorpay Payment Link / Payment Page (`VITE_RAZORPAY_PAYMENT_URL`) in a new tab for frictionless customer payment.
* **Manual Offline Fulfillment:** Phase 1 begins with manual sales: admin issues signed license keys via `scripts/issue_license.mjs` and delivers them directly to customers.
* **Razorpay Subscriptions Milestone Gate:** Automated recurring Razorpay Subscriptions (`src/config/subscriptionConfig.ts`) are introduced **only after achieving at least 20 manual sales**.
* **Subscription Webhooks & 3-Day Grace Period:**
  - Official Razorpay documentation citations:
    - Subscriptions: `https://razorpay.com/docs/api/payments/subscriptions/webhooks/`
    - Subscriptions Payloads: `https://razorpay.com/docs/webhooks/payloads/subscriptions/`
    - Payments: `https://razorpay.com/docs/webhooks/payloads/payments/`
* **Pre-Launch Security, UX, i18n & E2E Hardening:**
  - `claimproof/vite.config.ts` strictly restricts `envPrefix` to `['VITE_']` (never exposing `SUPABASE_` or `NEXT_PUBLIC_` backend variables to client bundles). `phonePairing.ts` reads exclusively `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Enforced via `securityHardening.test.ts`.
  - Root `.env.example` and `claimproof/.env.example` are synced (including `VITE_GST_INVOICING_ENABLED="false"`) with a prominent warning that backend secrets (`RAZORPAY_WEBHOOK_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `LICENSE_SIGNING_KEY_JWK_B64`) must only be set via `supabase secrets set`.
  - `VideoRecorderStation` suppresses the redundant initial-mount `"No camera found"` toast when the inline `NoCameraBanner` / `CameraDiagnostic` is already shown, and dispatches `cp-toast-clear` on unmount so recorder-only toasts never linger over other pages.
  - `VaultPage` routes all headings, tabs, KPI labels, search placeholders, filter pills, empty states, and section groups through `useI18n()` with full English/Hindi parity in `en.ts`, `hi.ts`, and `translation-metadata.json` (verified in `vaultPageRegression.test.tsx`).
  - `PaywallModal` and `PricingPage` show `"Direct Razorpay checkout"` only when a live payment link is configured (otherwise `"Verified WhatsApp checkout · Instant offline license key"`), and display `"30-day pass · renew anytime"` until the 20-manual-sales subscription milestone gate (`subscriptionConfig.ts`) is unlocked.
  - `claimproof/e2e/flows.spec.ts` Flow 7 matches current navigation labels (`Pack & Unbox`, `Evidence Vault`, `Pricing`, `Smart Labels`), and `claimproof/public/landing.html` uses canonical hash routes (`/#/labels`, `/#/pricing`, `/#/overview`, `/#/recorder`, `/#/claims`).
* **Cryptographic License & Quota Anti-Tampering Hardening:**
  - `licenseService.ts` never trusts `localStorage['saboot_last_plan']` or stored `license_state.plan` / `status` fields on boot or feature checks. `getLicenseState()` and `assertPlanFeature()` re-verify the raw ES256 JWT signature against `LICENSE_JWT_PUBLIC_JWK`, purging tampered rows and failing closed to `'free'`. Re-verifies automatically on tab `focus`.
  - Monotonic `lastSeenAt` high-water mark (`saboot_monotonic_ts` + `license_state.lastSeenAt` + `usage_counters.lastSeenAt`) detects OS clock rollback (`CLOCK_ROLLBACK_DETECTED`), failing closed on expired licenses and refusing to reset daily free quotas.
  - `quota.ts` derives the active plan strictly from `getLicenseState()` rather than raw IndexedDB reads.
  - Runtime placeholder guards reject `your_payment_link_placeholder` (`plans.ts`), `saboot@upi`/`claimproof@upi` in production (`upi.ts`), and `analytics.example.com`/`0000000` (`telemetryConfig.ts`).
  - Covered by dedicated regression tests in `src/test/securityHardening.test.ts`.
* **Executive Admin Control Plane Hardening (`admin/` & `claimproof/supabase/functions/admin-api/`):**
  - `admin/` remains strictly isolated from `claimproof/dist/` and `site/dist/` (zero references to `admin-api`, `super_admin`, or `admin.saboot.in` in customer-facing bundles).
  - `admin-api` supports an optional Cloudflare Access Zero-Trust dual-gate (`REQUIRE_CF_ACCESS=true`, `CF_ACCESS_AUD`, `Cf-Access-Jwt-Assertion`), strict schema validation rejecting unknown/prototype-pollution keys, `days` `1..730`, `seats` `1..10`, email/phone/UTR format checks, duplicate UTR `409 Conflict` detection, sanitized notes/reasons (max 500 chars), and mandatory revocation reasons (min 5 chars).
  - `admin/` UI enforces a 15-minute idle auto-lock with a 60-second warning countdown banner, a 1-click **Lock Now** button that clears all in-memory React state immediately, click-to-reveal `MaskedValue` for sensitive emails/tokens, step-up typed `REVOKE` confirmation, mandatory UTR input on license issuance, a global `Ctrl+K` Command Bar, System Health & Environment Strip, zero-dependency SVG 30-day revenue sparkline (backed by real IST captured integer-paise totals from `/overview` with a `"No captured payments yet"` empty state) & tier mix bar, Security & Abuse Radar card, and highlighted `Before → After` Audit Log diffs.
  - Live-API mutation wiring is strictly async, server-authoritative, and fail-closed: `onIssueLicense` awaits `adminApi.issueLicense` and returns the genuine server-signed ES256 token/JTI (never calling `buildSimulatedIssuedLicense()` outside preview mode), displays inline loading spinners, and surfaces HTTP `409 Conflict` / `400` / `403` errors directly inside modals without mutating local state. `onUnbindDevice`, `onUpdatePlanOrExtend`, `onRevokeLicense`, `onReinstateLicense`, `onClearAbuseFlag`, `onReconcile`, and `onToggleNotice` all await server confirmation before mutating React state and re-fetch `/audit-logs` instead of appending fake client-side entries.
  - `AccountsView` Account Drawer exposes **Reinstate License** (`POST /licenses/:jti/reinstate`, shown when `status === 'revoked'`) and **Clear Abuse Flag** (`PATCH /licenses/:jti` with `{ clearAbuseFlag: true, reason }`, shown when `abuseFlagged === true`), both requiring a typed reason (min 5 chars).
  - `admin-api` exposes `GET /system-flags` and `PATCH /system-flags` (persisting to `cp_system_flags` with `before_state` / `after_state` audit entries) and extends `GET /overview` with `activeJwtKid`, `manualSalesCount`, `manualSalesMilestone`, `razorpaySubscriptionsUnlocked`, `webhookSuccessRatePct`, and `revenueTrend30d` (last 30 IST days, deduplicated across `cp_payments` and `cp_webhook_events`). `admin-api` also resolves `kid` via `LICENSE_JWT_KID ?? LICENSE_SIGNING_KEY_KID ?? 'cp-dev-1'`.
  - Covered by expanded Vitest suites in `admin-api/pure.test.ts` and `admin/src/admin.test.ts`.
    - Refunds: `https://razorpay.com/docs/webhooks/payloads/refunds/`
  - Handled events:
    - `subscription.activated`: Sets license active, calculates expiry as `current_end + 3 days grace`.
    - `subscription.charged`: Recurring debit success; extends expiry to `current_end + 3 days grace`.
    - `subscription.halted`: Retries exhausted; sets status to `halted` while preserving grace access.
    - `subscription.cancelled`: Sets status to `cancelled`; access continues until `current_end + 3 days`.
    - `payment.failed`: Records failure, marks subscription status `payment_failed`.
    - `refund.processed` / `refund.created`: Revokes license row (`status: 'revoked'`).
  - Idempotency: All webhook deliveries are deduplicated by `event_id` in `cp_webhook_events`.
* **App Subscription States:**
  - `"renews on"`: Rendered when recurring subscription is active with upcoming renewal date.
  - `"payment failed, update your payment method"`: Rendered when payment attempt fails or subscription is halted.
  - `"expired, features limited"`: Rendered when license and 3-day grace have lapsed (pro features revert to Free tier quota).
* **ES256 Offline JWT Tokens:** Licenses are digitally signed using an ECDSA P-256 private key and validated strictly on-device using a public JWK (`src/lib/licenseKeys.ts`). Verification requires zero network calls or server round-trips. Every token includes `plan`, `exp` (expiry), and `cid`/`sub` (customer ID).
* **Soft Device Binding:** Tokens support soft binding to up to 2 workstations per license. If a customer upgrades their PC or hits the limit, the app provides a 1-click "Move license to this device" option rather than a rigid lockout.
* **Optional Paid Account Login (`paidAccountLogin` feature flag):**
  - Free tier (unlimited basic label cropping, 5 watermarked videos/day, 1 trial Claim Kit) remains 100% usable with **zero login**.
  - Migration `007_customer_auth_link.sql` adds `cp_customers.auth_user_id` (`uuid unique references auth.users(id)`) with RLS enabled and zero direct `anon`/`authenticated` grants on all 10 tables.
  - Authenticated Edge Function `account-license` (`verify_jwt = true`, fail-closed `APP_ALLOWED_ORIGINS` CORS, distributed rate limiting, anti-IDOR ownership checks) exposes `GET /me`, `POST /claim` (links `auth_user_id` on first verified email match, checks `max_seats`, returns `{ account, token, devices[] }` or `seat_limit_exceeded` without leaking token), and `DELETE /devices/:id` (revokes own device only, returns `403` on cross-customer attempts, logs `self_service_device_unbind` in `cp_license_audit_log`).
  - `razorpay-webhook` links both `cp_licenses.customer_id` and `owner` (when `cp_customers.auth_user_id` exists) so paid buyers auto-activate on return.
  - Client `src/services/accountAuthService.ts` reuses `@supabase/supabase-js` (Email 6-digit OTP + Google OAuth) and hides gracefully when `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` are unset. Wired via `AccountPanel.tsx` into `PaywallModal.tsx`, `PricingPage.tsx`, and `SettingsPage.tsx` (syncs only email, license JWT, and hashed device seats; signing out never touches Vault videos).

### 1.8 Opt-In Analytics & Scrubbed Error Monitoring
* **Strictly Opt-In:** Disabled by default (`defaultOptIn: false`). Can be toggled on/off anytime in Settings.
* **Zero PII / Zero Order Data:** Never collects or transmits AWBs, order IDs, SKUs, customer addresses, videos, or label documents.
* **Allowed Milestone Events:** Only 5 milestone events can ever be tracked:
  1. `onboarding_completed`
  2. `first_label_export`
  3. `first_recording_saved`
  4. `paywall_viewed`
  5. `purchase_started`
* **Client-Side Sensitive Data Scrubber:** Automatic multi-pattern redaction engine scrubs all local file paths (`C:\...`, `/home/...`), document/media filenames, tracking numbers (`AWB*`, `FMPP*`, `MSH*`, etc.), order IDs (`ORD*`, `OD*`, `404-*`), catalog SKUs, mobile numbers, and emails before error messages or stack traces leave the client.
* **Endpoints:** Analytics and Sentry-compatible endpoints in `src/config/telemetryConfig.ts` are marked `[needs verification]`.

### 1.9 Optional Chrome Web Store Extension (Manifest V3)
Designed strictly for sellers requesting a 1-click browser extension launcher.
* **Architecture:** Manifest V3 (`extension/manifest.json`), opening the full web application in a browser tab upon clicking the extension action icon (`chrome.action.onClicked`).
* **Zero Host Permissions:** `host_permissions: []`. Does not inject scripts, read cookies, or touch marketplace websites (Meesho, Flipkart, Amazon, Myntra, AJIO) in any way.
* **Minimal Privileges:** `permissions: []`. Camera access is requested strictly at runtime via standard browser prompt (`navigator.mediaDevices.getUserMedia`) when opening the AWB Recorder.
* **Trademark Compliance:** Extension title (`**SABOOT** — Shipping Label & Packing Evidence Studio`) strictly avoids marketplace brand names.
* **Packaging & Store Review:** Built via `npm run build:extension` (`scripts/build_extension.mjs`), outputting `dist-extension/saboot-extension.zip`. Accompanied by the submission checklist in `EXTENSION_STORE_CHECKLIST.md`.

### 1.10 Internationalization (i18n) & Typography
Designed for accessibility across Indian seller warehouses and packing stations.
* **Bilingual Support:** 100% typed catalogs for English (`en`) and Hindi (`hi`) in `src/locales/en.ts` and `src/locales/hi.ts`.
* **Zero Hardcoded Strings:** All user-facing labels, empty states, error messages, templates, and buttons are routed through `t(key, params)` via `useI18n()`.
* **Session Persistence:** Selected language is stored in `localStorage['saboot_locale']` and Dexie IndexedDB settings table; dynamically synchronizes `document.documentElement.lang`.
* **Self-Hosted Typography:** Bundles `@fontsource-variable/noto-sans-devanagari` locally (OFL-1.1 license, ~35KB woff2). Strictly zero calls to Google Fonts or external CDNs.
* **Flexible 360px Layouts:** Tested to prevent text clipping, ellipsis truncation, or horizontal scroll at 360px viewport widths across both English and Hindi.
* **AI Translation Review Registry:** All translated strings are registered in `src/locales/translation-metadata.json` with status `"needs-review"` and domain categorization for native speaker sign-off.
* **Pseudo-Localization:** Built-in pseudo-localization helper (`pseudoLocalize`) with accented character expansion (+30%) and bracket delimitation (`[!!! ... !!!]`) accessible via Settings for UI stress-testing.

### 1.11 Restrained Motion System
Subtle, high-performance UI feedback utilizing `framer-motion`:
* **Design Principles:** Restrained durations (160–280ms) and snappy ease-out curve (`cubic-bezier(0.16, 1, 0.3, 1)`).
* **GPU-Friendly:** Animates only `transform` and `opacity` properties; never animates layout dimensions (`width`, `height`, `margin`, `padding`).
* **Active Recording Safety:** All animations (except the live pulsing recording indicator dot) are strictly suppressed during active video capture to prevent frame drops.
* **Reduced Motion Accessibility:** Honors `prefers-reduced-motion` at both Framer Motion level (`<MotionConfig reducedMotion="user">`) and CSS media query level.
* **Motion Tokens (`src/lib/motion.ts`):** Standardized variants for `fadeIn`, `fadeUp`, `scaleIn`, `staggerContainer`, modal springs, and smooth count-up number tickers.

### 1.12 WebRTC Phone Companion (Wireless Packing Camera)
Turns any smartphone into a wireless packing station camera and evidence capture device.
* **Single-Use QR Pairing (120s TTL):**
  - PC generates a high-entropy room identifier and a cryptographic pairing token with a strict 2-minute (120-second) TTL.
  - Seller scans the QR code (`#pair?room=<room>&token=<token>`) using standard mobile camera or scanner app.
  - Expired, re-used, or invalid tokens are immediately rejected with clear actionable alerts.
  - **Single-Phone Mutex:** If a second phone attempts to pair to an active station, it is immediately rejected with a plain-language `"Another device is already connected"` alert.
* **WebRTC Peer-to-Peer Live Preview:**
  - Phone establishes direct P2P streaming to the PC via `RTCPeerConnection` and STUN servers.
  - Real-time video preview renders on the PC packing station monitor with zero discernible latency.
* **Zero-Media Signaling Privacy (Rule 4):**
  - WebRTC signaling uses lightweight pub/sub channels strictly for SDP offer/answer exchanges and ICE candidates.
  - Guarded by runtime assertions (`assertNoMediaInSignaling`) verifying that no raw video, binary blobs, base64 media, or data URLs can ever pass through signaling servers.
* **Full-Quality Local Phone Recording & Forensics:**
  - The phone records directly from its high-resolution camera sensor using an offscreen canvas compositor.
  - Burns in legal forensic metadata: live Indian Standard Time (`DD-MMM-YYYY HH:mm:ss IST`), active parcel AWB / tracking number, recording timer, and grid framing guides.
* **64 KB Chunked DataChannel Transfer & SHA-256 Verification (Rule 11):**
  - Upon stopping recording, the phone segments the full-quality MP4/WebM file into 64 KB binary chunks transmitted over an `RTCDataChannel`.
  - Every chunk includes index ordering and a per-chunk SHA-256 hash.
  - The PC reassembles the chunks, computes the complete SHA-256 digest, and cross-references it with the phone's transfer manifest.
  - **Never Delete User Videos:** The phone is strictly forbidden from purging or clearing the local recording until the PC transmits an explicit `ack_verified` receipt.
  - In the event of network disruption, chunk corruption, or checksum mismatch, the phone retains the recording locally and displays a retry prompt.
* **Direct Connection Failure & NAT Fallback:**
  - When restrictive symmetric NAT or corporate firewall policies prevent P2P connectivity (no TURN server), the app provides a plain-language explanation and seamless fallback: records directly onto the phone's local storage with a 1-click option to download or transfer later.
* **Mobile Hardware Resilience:**
  - **Screen WakeLock:** Keeps the mobile display active during recording to prevent device auto-sleep.
  - **Battery & Storage Safeguards:** Detects low battery and storage limits, prompting actionable alerts before starting capture.
  - **Interruption Guard:** Listens to visibility changes (incoming calls, app switching) to gracefully pause or finalize recording without losing captured frames.
* **Automatic Vault Organization:**
  - Received video files on the PC are automatically written to the local vault directory structure (`<Vault_Root>/<YYYY-MM-DD>/<Dispatch|Return>/<AWB>/<AWB>_Video.mp4`) via the File System Access API.
* **Feature Flag:** Controlled via `phoneCompanion` in `src/config/featureFlags.ts`.

---

## 2. Local Data Storage Specification

SABOOT is strictly **offline-first**. No customer videos, photos, or shipping label documents are ever uploaded to any cloud server.

### 2.1 Dexie IndexedDB Schema (`saboot`, with legacy migration from `claimproof`)
Database version 1 defines 9 object stores:
1. `orders`: Extracted shipping labels indexed by `++id, awb, orderId, sku, courier, marketplace, batchId, createdAt`.
2. `batches`: Batch processing metadata indexed by `id, createdAt`.
3. `recordings`: Metadata records for each video recording indexed by `++id, awb, orderId, type, startedAt, flagged, courier, sku, marketplace`.
4. `claims`: Marketplace claim items indexed by `++id, awb, status, marketplace, deadlineAt, returnScanAt`.
5. `license_state`: Key-value store holding the verified workstation license (`active`).
6. `usage_counters`: Daily quota usage counters keyed by IST date string `YYYY-MM-DD`.
7. `settings`: Application configuration preferences and directory handles keyed by string identifier.
8. `vault`: Persisted `FileSystemDirectoryHandle` for directory access.
9. `media_cache`: Local temporary blob cache for in-app media playback indexed by `id, savedAt`.

Database version 2 adds stores for guided return unboxing:
10. `returnVideos`: Return unboxing records indexed by `++id, awb, orderId, condition, startedAt, linkedDispatchRecordingId, partial`.
11. `checklistResults`: Step-by-step checklist ticks indexed by `++id, returnVideoId, awb, stepId, completed, timestamp`.

### 2.2 Local Storage Keys
* `saboot_last_plan (with legacy fallback to claimproof_last_plan)`: Cached plan identifier to prevent UI flashes during startup.

---

## 3. Tier Comparison: Free vs. Paid

| Feature | Free Tier | Starter Station | ClaimRadar Pro ★ | Warehouse 3-Pack |
| :--- | :--- | :--- | :--- | :--- |
| **Pricing (Monthly)** | Free Forever | ₹349 / month | ₹599 / month | ₹1,199 / month |
| **Pricing (Annual)** | Free Forever | ₹2,499 / year *(₹208/mo)* | ₹4,499 / year *(₹375/mo)* | ₹8,999 / year *(₹750/mo)* |
| **Label Cropping & Sorting** | Unlimited Free (standard presets; subtle footer) | Unlimited | Unlimited | Unlimited |
| **AWB Video Recording** | 5 videos / day | Unlimited | Unlimited | Unlimited |
| **Live Timestamp Watermark** | Standard | Burnt-in HD | Burnt-in HD | Burnt-in HD |
| **Picklist & Manifests** | Included (SABOOT seal) | Clean / White-label | Clean / White-label | Clean / White-label |
| **Viral Manifest Footer** | Yes *(Phase 3 loop)* | Removed | Removed | Removed |
| **Auto 4-Photo Collage** | No | No | Yes (T+0.5, 3, 6, 9s) | Yes (T+0.5, 3, 6, 9s) |
| **Claim Deadline Radar** | No | No | Yes (72h / 14d / 15d) | Yes (72h / 14d / 15d) |
| **Return Matcher & Dossier** | No | No | Yes (Side-by-side) | Yes (Side-by-side) |
| **Workstation Licenses** | 1 PC | 1 PC | 1 PC | 3 PCs simultaneous |
| **Phone Companion Scanning** | No | No | No | Yes (Wireless sync) |
| **Support** | Community | Email | Priority Email | Dedicated WhatsApp |

---

## 4. Marketplace Rules & Policy Flags

All marketplace-specific dispute filing windows, official seller help URLs, and claim rubrics are centralized in `src/config/claimWindows.ts`. Unverified default windows are marked **`UNVERIFIED`** with a visible `"UNVERIFIED - check your seller panel"` badge in ClaimRadar until confirmed by the seller, and can be customized at any time in the Settings screen:
* Meesho SAFE claim window: 7 days (168 hours) (Source: `https://supplier.meesho.com/support`) *[UNVERIFIED — public guides say 7d from return delivery]*
* AJIO dispute window: 72 hours (Source: `https://supplier.ajio.com/`) *[UNVERIFIED — 3 calendar days, weekends count; 24–48h CCTV reply]*
* Snapdeal claim window: 72 hours default reminder (Source: `https://sellers.snapdeal.com/`) *[UNVERIFIED — dynamic timer inside Seller Panel]*
* Myntra claim window: 14 days (336 hours) (Source: `https://partner.myntra.com/`) *[UNVERIFIED — public guides say 14d from RTS delivery]*
* Flipkart SPF claim window: 14 days (336 hours) (Source: `https://seller.flipkart.com/help/protection-fund`) *[UNVERIFIED — 60–120d lost returns; 7d appeal]*
* Amazon India SAFE-T claim window: 15 calendar days (360 hours) (Source: `https://sellercentral.amazon.in/help/hub/reference/external/GQG3WU8KETHHJN25`, `lastVerified: '2026-12-26'`, `verified: true`) — *lost-in-transit non-returned orders have a separate 50–75 day Seller Central window.*
* GlowRoad claim window: 48 hours (Source: `https://glowroad.com/`) *[UNVERIFIED — public docs say 48h from receiving return]*

Evidence checklists (`src/config/evidenceChecklists.ts`) for Flipkart SPF and Amazon SAFE-T explicitly instruct sellers to hold the **shipping label/AWB and the returned item clearly in the same photo frame** to pass marketplace photo rubrics.

---

## 5. Brand Identity & Application Shell

### 5.1 The SABOOT Seal (Logo)
The product mark is the **SABOOT Seal**: a champagne-gold postage-stamp silhouette with perforated edges (12 semicircular notches), an inner official-seal keyline, and a bold on-accent verification check. It encodes the product promise (label + verified proof) in one geometry.
* App implementation: `LogoMark` / `Logo` in `claimproof/src/components/ui/index.tsx` (theme-aware via `--cp-accent-solid` / `--cp-on-accent`, unique SVG mask id per instance via `useId`).
* Standalone assets: `claimproof/public/favicon.svg`, the regenerated PWA/extension icon set (`npm run gen:icons`, see `claimproof/scripts/gen_icons.py`), and the marketing lockup `site/public/logo.svg` (mark + `SABOOT.in` wordmark + `PROOF SUITE` sub-label) used by the website header/footer.
* All logo colors are within the Obsidian & Champagne approved palette enforced by `npm run check:palette`.

### 5.2 Application Shell Behavior
* The desktop shell is `Sidebar` (≥768px) + `TopBar` + `MobileNav` tab rail (<768px).
* `TopBar`, `ClaimUrgencyAlertBanner` and `MobileNav` render inside one sticky cluster in `claimproof/src/App.tsx`, so the mobile tab rail can never slide beneath the translucent header while scrolling.

### 5.3 Page Header Pattern
* `PageHeader` renders the module icon plate, the page title (leading), an optional one-line subtitle, and module identification as a quiet mono tag chip (e.g. `MODULE A`) aligned with the actions. Marketing kicker suffixes (e.g. "FREE FOREVER", "THE PROOF ENGINE") are retired; module IDs A/B/C/D remain the canonical taxonomy from this spec.

### 5.4 Calm Walkthrough, Performance & Ease-of-Use Shell
* **Non-Blocking First-Time Walkthrough (`src/components/onboarding/WalkthroughGuide.tsx`, flag `calmWalkthrough`):**
  * First-time users are never interrupted by a fullscreen blocking modal on load. Instead, `OverviewPage` renders an optional, dismissible `WalkthroughBanner` (*"Start tour"*, *"Quick setup"*, *"Maybe later"*).
  * The 5-step floating `WalkthroughCoachmark` gently guides users across Overview → Smart Labels → Pack & Unbox → ClaimRadar → Vault, persists progress in IndexedDB (`onboarding_state.tourStep`, `tourCompleted`, `tourDismissed`), supports keyboard navigation (`ArrowLeft`/`ArrowRight`/`Escape`), and optionally launches the 3-step setup guide (`OnboardingModal`) at the end.
  * Anyone (new operators or returning staff) can replay the walkthrough anytime from 4 places: TopBar Help (`?`) menu, Sidebar footer (`Guide & Walkthrough`), Command Palette (`Ctrl+Shift+P`), and Settings (`Walkthrough & setup guide`).
* **Keyboard Shortcuts & Accessibility (`src/components/shell/KeyboardShortcutsModal.tsx`, flag `keyboardShortcutsSheet`):**
  * Pressing `?` (outside form fields) or selecting **Keyboard shortcuts** from the Help (`?`) menu opens the categorized shortcuts cheat sheet (`Ctrl+K` Search, `Ctrl+Shift+P` Command palette, `G` + `O/L/R/C/V/S` navigation chords, `F2`/`1–6` Recorder keys).
  * Includes a keyboard-focusable **Skip to main content** link (`#main-content`) and `aria-current="page"` on active navigation items.
* **Runtime Speed & Efficiency:**
  * **Route Prefetching (`src/lib/routePrefetch.ts`, flag `routePrefetch`):** Prefetches module chunks on nav hover/focus and during browser idle time (`requestIdleCallback`).
  * **On-Demand Modal Splitting:** `OnboardingModal`, `WalkthroughCoachmark`, `CommandPalette`, `GlobalEvidenceSearchModal`, and `KeyboardShortcutsModal` are lazy-loaded via `React.lazy` and mounted only when opened.
  * **Split Chunks (`vite.config.ts`):** Removed the blanket `pages-main` chunk grouping so Vite emits leaner chunks.
  * **Isolated Live Clock (`src/components/shell/LiveClock.tsx`):** Prevents the entire `TopBar` from re-rendering every second.
  * **Cached IST Formatters (`src/lib/dateUtils.ts`, `src/lib/router.ts`):** Reuses module-level `Intl.DateTimeFormat` singletons and caches same-day `istDayStartEpoch()`. `formatISTShort()` now explicitly appends `"IST"` (Rule 7).
  * **Batched Dashboard Queries (`OverviewPage.tsx`):** Consolidates the 7-day chart into a single `db.recordings` range query + `bulkGet` on `usage_counters`, and consolidates claims metrics into a single `db.claims` read.
  * **Quiet Offline Indicator (`src/lib/useOnlineStatus.ts`):** Displays an `Offline mode` badge in `TopBar` only when disconnected.
* **Simplified Shell Labels:** Sidebar groups use clear everyday labels (`Daily Work`, `Tools & Setup`) routed through i18n (`en.ts`, `hi.ts`, and `translation-metadata.json`).
* **Local Evidence Protection & Safe Export (`src/services/storageHealth.ts`, `src/components/settings/StorageProtectionCard.tsx`, flag `storageProtection`):**
  * Uses real browser APIs (`navigator.storage.estimate()`, `persisted()`, `persist()`, and active Service Worker registration) to show disk usage, offline readiness, and a 1-click **Lock Storage** action protecting IndexedDB metadata from silent cache eviction (Rule 11).
  * Surfaces a plain-language **Folder access needs confirmation** banner with 1-click reconnect when `vaultStatus === 'permission'` after browser restarts (`VaultPage.tsx`).
  * Upgrades Vault CSV export (`exportOrdersCsv`) to RFC 4180 escaping with spreadsheet formula-injection neutralization via `csvCell()` (`src/lib/utils.ts`).
  * Removes the duplicate zero-data `"Start Here: The 3-Step Daily Loop"` card on `OverviewPage.tsx` (replaced by the calm `WalkthroughBanner`, 3-step pipeline cards, and `SetupChecklist`), and exposes `Money Ledger`, `Verify Proof`, and `Take 1-min tour` directly in `Footer.tsx`.

### 5.5 Security Hardening Summary
* **CSPRNG Pairing (`src/services/phonePairing.ts`):** Uses rejection-sampled `crypto.getRandomValues()` for 6-digit room codes and 128-bit (32 hex char) pairing tokens; fails closed if WebCrypto CSPRNG is absent (removed all `Math.random()` fallbacks).
* **Constant-Time PIN Verification (`src/services/operatorService.ts`):** Uses `timingSafeEqualHex()` when comparing salted SHA-256 operator PIN hashes.
* **Path Traversal & Windows Device Guards (`src/lib/vaultPaths.ts`, `src/lib/zipBuilder.ts`):** `sanitizeAwb()` guards Windows reserved device names (`CON`, `PRN`, `AUX`, `NUL`, `COM1–9`, `LPT1–9`). `ZipBuilder.addFile()` strips control/null bytes, drive letters, and `.`/`..` traversal segments (Zip Slip defense).
* **JWT & State Hardening (`src/services/licenseService.ts`):** Rejects prototype-pollution keys (`__proto__`, `constructor`, `prototype`), allowlists `subscriptionStatus`, and avoids mutating IndexedDB objects in place.
* **DataChannel Bounds Guard (`src/services/dataChannelTransfer.ts`):** Enforces `MAX_TRANSFER_BYTES = 500 MB`, `MAX_TRANSFER_CHUNKS = 10,000`, integer chunk index range checks, base64 chunk length caps, and buffer-overflow bounds checks before reassembly.
* **CSV Formula Injection Defense (`src/services/ledgerService.ts`, `src/pages/VaultPage.tsx`):** All CSV exports neutralize cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r`.
* **Webhook Fail-Closed & Deterministic Idempotency (`supabase/functions/razorpay-webhook/index.ts`):** Throws on manual-sales count DB errors instead of failing open (`return 20`), derives a deterministic SHA-256 fallback `eventId` when `x-razorpay-event-id` is missing, and sends `X-Content-Type-Options: nosniff` + `Cache-Control: no-store`.
* **HTTP Security Headers (`vercel.json`, `claimproof/vercel.json`, `claimproof/_headers`, `claimproof/public/_headers`):** Syncs `Cross-Origin-Opener-Policy: same-origin`, `X-Permitted-Cross-Domain-Policies: none`, and `X-DNS-Prefetch-Control: off` consistently across Vercel and Cloudflare Pages configs.
* **HTML Escaping (`src/components/recorder/CommandBarcodesModal.tsx`):** Escapes all translated text and codes interpolated into the printable barcode sheet popup.
* **Launch Polish & Compliance Hardening:**
  * Full bilingual (`en`/`hi`) i18n coverage across `SettingsPage.tsx`, `VaultOpsPanel.tsx`, `SkuPnlPanel.tsx`, and `CommandCenterPanel.tsx` (`OperatorKpiPanel.tsx` and `StorageProtectionCard.tsx` already fully routed through `useI18n()`), synced with `translation-metadata.json` (`status: "needs-review"`).
  * Replaced developer env-var leaks (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `Supabase Realtime broadcast`) in the Settings Phone Companion card with plain-language seller copy and placed technical build details and library stack (`pdfjs + pdf-lib`, `BarcodeDetector`, `ZXing`, `MediaRecorder`) inside a collapsed `<details>` **Technical diagnostics** disclosure in Settings → About.
  * Gated `"18% GST Input Credit Available"` / `"18% GST ITC Available"` badges in `PricingPage.tsx` and `PaywallModal.tsx` behind `isGstInvoicingEnabled()` (`VITE_GST_INVOICING_ENABLED`, defaults strictly to `false`).
  * Updated `claimproof/public/landing.html` header brand from `Claim<span>Proof</span>` to `SABOOT<span>.in</span>` and replaced unloaded `'Space Grotesk'` font rules with `'Fraunces Variable', 'Fraunces-fallback', Georgia, serif`.
  * Added automated launch-readiness invariants suite (`src/test/launchReadiness.test.ts`) verifying security header parity across all 4 Vercel/Cloudflare configs, GST flag gating, zero stale brands/fonts, zero raw `v7` tags, complete `en`/`hi` parity for literal `t('...')` calls, safe CSV formula-injection neutralization with UTF-8 BOM + IST formatting, and zero forbidden strings in `dist/`.

---

## 6. Phase 1 Competitive Upgrade Features (Dexie v5)

All Phase 1 capabilities are zero-new-dependency, 100% local-first, and individually gated behind feature flags in `src/config/featureFlags.ts`:

### 6.1 Per-Recording SHA-256 Hash Chain & Offline Verifier (`sha256HashChain`)
* **Integrity Service (`src/services/integrityService.ts`):** Computes a 64-character hexadecimal SHA-256 digest via Web Crypto `crypto.subtle.digest('SHA-256', ...)` for every recording immediately on stop (dispatch, return unboxing, and emergency/partial saves).
* **Local Hash Chain:** Links each clip to the prior recording's `sha256` digest via `prevHash` (`'GENESIS'` when no prior digest exists) and records `hashChainedAt`.
* **Claim Kit Certificate:** Every Claim Kit exports `Verification_Cert_{AWB}.json` and embeds the Dispatch/Return SHA-256 digests and chain reference directly inside `Claim_Summary_{AWB}.pdf`.
* **Zero-Upload Verifier Route (`/#/verify`, `src/pages/VerifyProofPage.tsx`):** Drag-and-drop any video file + `Verification_Cert_*.json` (or paste a 64-char SHA-256 hex digest) to verify file integrity 100% offline in the browser with zero network transmission.

### 6.2 Claim Pre-Flight Readiness Audit & PDF Unicode Upgrade (`claimPreflightAudit`)
* **Pre-Flight Audit (`src/services/claimPreflight.ts`):** Before exporting a Claim Kit, `ClaimKitModal` evaluates dispatch video presence, return video presence, SHA-256 seal status, file size vs marketplace limit (honoring `UNVERIFIED` labeling), checklist tick completion, IST claim deadline window, and dispute message `[MISSING: ...]` placeholders.
* **Claim Summary PDF Upgrade (`src/services/claimSummaryPdf.ts`):** Embeds the Cryptographic Integrity block (Dispatch/Return SHA-256 + Prev Chain Hash) and renders non-ASCII Unicode text (e.g., Hindi Devanagari and `₹`) via an offscreen HTML canvas block using the bundled self-hosted Noto Sans Devanagari font — zero new PDF fontkit dependency. Gracefully falls back to ASCII sanitization when 2D canvas is unavailable (Node/jsdom).

### 6.3 Printable Command Barcodes Sheet (`commandBarcodesSheet`)
* **Zero-Dependency Code 128B Encoder (`src/lib/code128.ts`):** Generates ISO/IEC 15417 Code 128B vector SVG barcodes with XML-escaped labels.
* **Supported Station Commands:** `CMD:DISPATCH`, `CMD:RETURN`, `CMD:STOP`, `CMD:FLAG:DAMAGED`, `CMD:FLAG:EMPTY`, `CMD:FLAG:WRONG`, `CMD:FLAG:USED`, `CMD:RETAKE`.
* **Hands-Free Interception:** `VideoRecorderStation` intercepts `CMD:*` scans directly without creating false parcel recordings. Accessible via the printable A4 modal (`CommandBarcodesModal.tsx`).

### 6.4 Dual-Camera Picture-in-Picture Recording (`dualCameraPip`)
* **Pipeline Support (`src/services/recordingPipeline.ts`):** `attachSecondaryCamera(deviceId | MediaStream)` composites a secondary webcam feed as a bordered `CAM 2` PiP overlay inside the single 1280×720 uncut recording canvas.
* **Metadata Tagging:** Persists `dualCamera: boolean` on `RecordingMeta` and inside `Verification_Cert_{AWB}.json`.

### 6.5 SmartLabel Pro Pack (`smartLabelProPack`)
* **Duplicate AWB Guard (`findDuplicateAwbs`):** Highlights duplicate AWBs inside uploaded batches before printing or double-dispatching.
* **GST Tax Invoice Retention (`invoiceMode`):** Supports `remove` (thermal roll saver), `keep_after` (retains full original page immediately after each cropped label), and `group_end` (appends all full original pages at the end of the PDF).
* **Custom Thermal Roll Size (`preset: 'custom'`):** Accepts custom width/height in millimeters (`customSizeMm`, converted via `1 mm = 2.83464567 pt`).
* **Direct Browser Print:** Adds a 1-click Direct Print button using a hidden blob iframe with download fallback.

### 6.6 Dexie Database Schema Version 5 (`DB_STORES_V5`)
* **IndexedDB Upgrade:** Adds `sha256` indexes to `recordings` and `returnVideos`.
* **Migration Handler:** Upgrades v4 → v5 records non-destructively, initializing `sha256: ''`, `prevHash: ''`, and `dualCamera: false` on legacy rows without dropping any user data.

---

## 7. Phase 2 Competitive Upgrade Features (Dexie v6)

All Phase 2 capabilities are zero-new-dependency, 100% local-first, and individually gated behind feature flags in `src/config/featureFlags.ts`:

### 7.1 Web Serial Digital Weighing Scale (`weighingScale`)
* **Service (`src/services/weighingScale.ts`):** Reads live USB/RS232 digital bench scales via Chromium Web Serial API (`navigator.serial`), parses `kg`, `g`, `lb`, `oz`, and `ST/US` stability flags into integer grams, and falls back gracefully to manual entry.
* **Fraud Delta Check:** `compareParcelWeights(dispatchGrams, returnGrams, toleranceGrams = 15)` detects empty/partial return discrepancies and feeds directly into `ClaimSummaryPdf`, `SideBySide_Comparison_{AWB}.png`, and `claimPreflight`.
* **HUD Watermark:** Burns active `weightGrams` directly into the live recording overlay bar.

### 7.2 Item-Level Scan-to-Verify, IMEI/Serial & Security Seal Pairing (`itemSerialSealVerify`)
* **Service (`src/services/packingVerification.ts`):** ISO Luhn 15-digit IMEI checksum validation, serial/SKU classification, duplicate IMEI/serial rejection, and `compareSealIds(dispatchSealId, returnSealId)` returning `'match' | 'mismatch' | 'missing'`.
* **Return Verification:** Live `MATCH`/`MISMATCH` badge inside `VideoRecorderStation` when scanning returned security bags/tagloops.

### 7.3 1-Click Side-by-Side Comparison Exporter (`sideBySideComparison`)
* **Service (`src/services/sideBySideExporter.ts`):** Builds a 1280×720 PNG pairing Dispatch vs Return stills, IST timestamps, weight delta, security seal match, and SHA-256 prefixes. Automatically included inside every Claim Kit as `SideBySide_Comparison_{AWB}.png`.

### 7.4 Local Operator Profiles, Salted PINs & Shift KPIs (`operatorProfiles`)
* **Service (`src/services/operatorService.ts`):** Zero-cloud local `operators` IndexedDB table storing salted Web Crypto SHA-256 PIN hashes (never plaintext). Computes real per-operator parcels packed, average duration, flagged counts, claim rate, and pending supervisor reviews (`OperatorKpiPanel.tsx` in `VaultPage`).

### 7.5 Courier Handover Custody Proof PDF (`handoverCustodyPdf`)
* **Service (`src/services/handoverCustodyPdf.ts`) & Modal (`HandoverCustodyModal.tsx`):** Accessible from SmartLabel Studio; generates a signed transit-custody PDF with courier AWB scan-out table, IST timestamp, pickup agent info, embedded canvas digital signature PNG, and optional agent photo PNG.

### 7.6 Dexie Database Schema Version 6 (`DB_STORES_V6`)
* **IndexedDB Upgrade:** Adds `operators` object store (`++id, name, role, active, createdAt`), indexes `operatorId`, `supervisorStatus`, `sealId` on `recordings`, and indexes `sealMatchStatus` on `returnVideos`.
* **Migration Handler:** Non-destructively upgrades v5 → v6 rows, initializing `supervisorStatus: 'pending'`, `itemScans: []`, and `sealMatchStatus: 'missing'`.

---

## 8. Phase 3 Competitive Upgrade Features (Total Seller Command Center)

All Phase 3 capabilities are zero-new-dependency, 100% local-first, and individually gated behind feature flags in `src/config/featureFlags.ts`:

### 8.1 Local Marketplace Settlement CSV Reconciliation (`settlementReconciliation`)
* **Service (`src/services/settlementReconciliation.ts`):** Zero-dep RFC 4180 CSV parser handling quoted fields and rupee strings converted strictly to integer paise (Rule 8).
* **Discrepancy Buckets:** Detects `unpaid_dispatch`, `returned_not_received`, `negative_payout`, and `short_payout` against local `orders`, `recordings`, and `claims` — zero bank logins or cloud uploads. Includes 1-click **"Add to ClaimRadar"** action inside `CommandCenterPanel.tsx` (`MoneyPage`).

### 8.2 High-Return SKU & Courier Risk Analytics (`riskAnalytics`)
* **Service (`src/services/riskAnalytics.ts`):** Computes real on-device leaderboards for top claimed SKUs (claim count, claim rate %, total claimed ₹ paise, top reason) and courier damage/loss stats (dispatches, claims, weight mismatches, seal mismatches).

### 8.3 D2C / Shopify / WooCommerce CSV Order Import (`csvOrderImport`)
* **Service (`src/services/csvOrderImport.ts`):** Auto-detects tracking/AWB, order ID, SKU, quantity, total, courier, and channel columns to import non-marketplace orders straight into `db.orders` for instant barcode auto-matching.

### 8.4 Grievance Escalation Templates & WhatsApp Proof (`grievanceEscalation`)
* **Config (`src/config/grievanceTemplates.ts`):** Polite, factual English and Hindi templates for **L1 Initial Ticket → L2 Re-Appeal → L3 Grievance Officer Escalation** (zero accusatory wording; unverified policies marked `UNVERIFIED` per Rule 9), plus `buildWhatsAppProofText()` for quick buyer/courier proof messages. Wired into `DisputeMessageStudio.tsx`.

### 8.5 Regional Indian Language Overlay Packs (`regionalLanguages`)
* **Catalog (`src/locales/regional.ts`):** Core packing-station overlay dictionaries for **Gujarati (`gu`), Marathi (`mr`), Tamil (`ta`), Telugu (`te`), and Bengali (`bn`)** — all marked `"needs-review"` with graceful English fallback.

---

## 9. Phase 4 Competitive Upgrade Features (Dexie v7)

All Phase 4 capabilities are zero-new-dependency, 100% local-first, and individually gated behind feature flags in `src/config/featureFlags.ts`:

### 9.1 Spoken Voice Callouts (`voiceCallouts`)
* **Helper (`src/lib/voiceCallouts.ts`):** Uses browser-native Web Speech API (`window.speechSynthesis`) to announce `qty`, `size`, `sku`, return mode, duplicate AWB warnings, and urgent `DO NOT SHIP` cancellation alerts hands-free. Toggleable from the Recorder toolbar.

### 9.2 Post-Print Cancellation / Hold AWB Watchlist (`cancellationInterception`)
* **Service (`src/services/cancellationWatchlist.ts`) & Modal (`CancellationWatchlistModal.tsx`):** Stores cancelled/hold AWBs in Dexie v7 `cancelledAwbs`. Checked in `<1ms` on every barcode scan **before** recording starts, triggering an audio alarm, spoken warning, and high-contrast red `DO NOT SHIP` intercept banner.

### 9.3 Guided 6-Angle Photo Proof Mode (`sixAngleCapture`)
* **Service (`src/services/sixAngleCapture.ts`) & Modal (`SixAngleCaptureModal.tsx`):** Captures Front, Back, Left, Right, Top, and Bottom stills and stitches them into a labeled 1440×960 (3×2) PNG proof sheet.

### 9.4 Excel-Ready Daily Session Audit CSV Log (`sessionAuditLog`)
* **Service (`src/services/sessionAuditLog.ts`):** Exports UTF-8 BOM RFC 4180 CSV (`SABOOT_Session_Log_YYYY-MM-DD.csv`) containing IST timestamps, mode, AWB, SKU, weight, seal ID, item scans, operator, supervisor status, SHA-256, prevHash, and vault path.

### 9.5 Local SKU COGS & True Net Profit P&L (`skuCogsPnl`)
* **Service (`src/services/skuPnlService.ts`) & Panel (`SkuPnlPanel.tsx`):** Dexie v7 `skuCosts` store (integer paise per unit for COGS, packaging, ads) combined with local orders and claim recoveries to compute per-SKU net profit and margin %.

### 9.6 Volumetric Weight Overcharge Calculator & Portal Copy Stepper (`volumetricWeight`, `portalCopyStepper`)
* **Config (`src/config/volumetricDivisors.ts`):** Calculates `(L × W × H / divisor) × 1000` vs actual/billed weight and estimated fee overcharge in integer paise. Default divisor (`5000`) is explicitly marked **`UNVERIFIED - check your carrier rate card`** per Rule 9.
* **Component (`src/components/claims/PortalCopyStepper.tsx`):** Safe, zero-DOM-injection 1-click field copy chips inside `DisputeMessageStudio` for rapid manual claim filing.

### 9.7 Dexie Database Schema Version 7 (`DB_STORES_V7`)
* **IndexedDB Upgrade:** Adds `cancelledAwbs` (`awb, addedAt`) and `skuCosts` (`sku, updatedAt`) object stores additively without altering existing user data or recordings.

---

## 10. Phase 5 Competitive Upgrade Features (Dexie v8)

All Phase 5 capabilities are zero-new-dependency, 100% local-first, and individually gated behind feature flags in `src/config/featureFlags.ts`:

### 10.1 Draft Section 63 BSA (2023) Electronic Record Certificate (`bsaSection63Cert`)
* **Service (`src/services/bsaSection63Pdf.ts`):** Generates a two-part Schedule draft PDF (`BSA_Section63_Draft_{AWB}.pdf`) auto-attached inside Claim Kits — **Part A (Custodian)** pre-filled with device metadata, AWB/Order/SKU, file bytes, IST timestamp, `SHA-256` digest, and `prevHash`, plus **Part B (Expert)** blank verification template.
* **Mandatory Legal Guardrail:** Explicitly watermarked **`DRAFT TEMPLATE ONLY - NOT LEGAL ADVICE`**.

### 10.2 1-Click Courier Weight Dispute Evidence Pack PDF (`weightDisputePack`)
* **Service (`src/services/weightDisputePdf.ts`):** Exports `Weight_Dispute_Pack_YYYY-MM-DD.pdf` bundling `L × W × H`, actual dead weight, volumetric weight (`UNVERIFIED` divisor per Rule 9), billed weight, overcharge gap in grams and ₹, optional scale photo PNG, SHA-256 digest, and polite dispute letter.

### 10.3 Privacy-Clean "Order Packed" Deterrent Card PNG (`orderPackedCard`)
* **Service (`src/services/orderPackedCard.ts`):** Generates a 1080×720 shareable PNG (`Order_Packed_Card_{AWB}.png`) omitting all buyer PII (name, phone, street address) for high-value COD/D2C deterrence. Auto-included in Claim Kits.

### 10.4 SKU Rack/Bin Map, High-RTO Pincodes & Return Restock Queue (`skuBinLocations`, `rtoPincodeWatchlist`, `returnRestockQueue`)
* **Services:** `skuLocationService.ts`, `rtoWatchlist.ts`, `restockQueueService.ts`, unified inside `VaultOpsPanel.tsx` (`VaultPage`).
* **Dexie v8 (`DB_STORES_V8`):** Adds `skuLocations` (`sku, rackBin, updatedAt`) and `rtoPincodes` (`pincode, addedAt`) object stores additively.

---

## 11. Backend Security Hardening, Distributed Rate Limiting & Auth Decision

### 11.1 Distributed Rate Limiting (`004_security_rate_limiting.sql` + `_shared/security.ts`)
* **PostgreSQL Atomic RPC:** `public.cp_check_rate_limit(p_key, p_max_requests, p_window_seconds)` backed by `public.cp_rate_limits` (RLS enabled, `service_role` only, stores ONLY SHA-256 hashed bucket keys — zero plaintext IPs or JTIs).
* **Bounded In-Memory Fallback:** `BoundedSlidingWindowRateLimiter` evicts expired entries and caps total buckets (`10,000`) to prevent isolate OOM attacks, returning standard `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `Retry-After` headers.
* **Per-Function Limits:**
  * `license-sync`: 30 req/60s per hashed IP + 15 req/60s per hashed `jti`, strict `APP_ALLOWED_ORIGINS` CORS allowlist, explicit `[functions.license-sync]` entry in `supabase/config.toml`.
  * `razorpay-webhook`: 120 req/60s per hashed IP **before** reading the 256 KB body, server-to-server `POST` only (no wildcard CORS).
  * `admin-api`: 60 req/60s distributed per hashed `admin.userId` + strict `ADMIN_ORIGIN` CORS + `super_admin` + allowlist + `aal2` MFA.
* **Unified Response Security Headers:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cross-Origin-Resource-Policy: same-site`, `Strict-Transport-Security`, and `Cache-Control: no-store`.

### 11.2 Auth & Clerk Architectural Decision (Rule 3 & Rule 4)
* **Decision:** Clerk (`@clerk/clerk-react`) is **NOT installed** by default because:
  1. All seller data (videos, labels, orders, claims, ledger) stays 100% local-first on device (Rule 4) — no user login is required to handle local data.
  2. Multi-packer warehouse stations already have local salted SHA-256 **Operator PINs** (`operators` table, Dexie v6).
  3. Paid backend licensing and the Admin Control Plane already use **Supabase Auth** (`aal2` MFA) + offline ES256 JWT licenses. Adding Clerk would introduce an overlapping auth vendor and an unjustified external dependency/network call (Rules 3 & 4).
* If a cloud-synced seller account portal is explicitly approved later, it should reuse **Supabase Auth** (zero new dependency) rather than adding Clerk.

---

## 12. Repository Organization & Single-Source-of-Truth Hygiene

See [ARCHITECTURE.md](ARCHITECTURE.md) for the complete 3-workspace map (`claimproof/`, `site/`, `admin/`).
* **Canonical Assets (duplicates removed):**
  * Golden PDF fixtures live exclusively in `claimproof/tests/fixtures/` (root `tests/fixtures/` removed).
  * Audit reports write exclusively to root `reports/seo-word-count-report.md` (`claimproof/reports/` removed).
  * Sample marketplace label PDFs live exclusively in `claimproof/public/samples/` (`claimproof/samples/` removed).
  * App Cloudflare security headers live exclusively in `claimproof/public/_headers` (`claimproof/_headers` removed).
  * Build demo-leak check uses cross-platform `claimproof/scripts/check_no_demo.mjs` (legacy `check_no_demo.sh` removed).
* **Dead/Duplicate Helper Cleanup:** `restockQueueService.ts` reuses formula-safe `csvCell` from `src/lib/utils.ts`; fixed `react-hooks/set-state-in-effect` error in `admin/src/App.tsx`.
* **`.gitignore` Hardening:** Globally ignores `**/node_modules/`, `**/dist/`, `**/dist-extension/`, `**/coverage/`, `**/.env`, `**/.env.*` (except `!**/.env.example`), `**/scripts/.license-dev-keys.json`, `*.pem`, `*.key`, `**/e2e/screenshots/`, and OS/editor junk.

---

## 13. Business-Logic Accuracy & Free-Tier Conversion Updates

### 13.1 Volumetric Weight Courier Slab Rounding (`src/config/volumetricDivisors.ts`, `SkuPnlPanel.tsx`, `weightDisputePdf.ts`)
* **Configurable Slab & Rate Inputs:** Added editable `billingSlabGrams` (default `500`g, explicitly marked **`UNVERIFIED - check your carrier rate card`** per Rule 9) and editable `ratePerSlabPaise` (integer paise per Rule 8; no magic hardcoded ₹40 default).
* **Exact Rounding Formula:**
  * `volumetricGrams = Math.ceil((L * W * H / divisor) * 1000)`
  * `rawChargeableGrams = Math.max(actualGrams, volumetricGrams)`
  * `expectedBilledSlabGrams = Math.ceil(rawChargeableGrams / billingSlabGrams) * billingSlabGrams`
  * `actualBilledSlabGrams = Math.ceil(billedGrams / billingSlabGrams) * billingSlabGrams`
  * `overchargedSlabs = Math.max(0, (actualBilledSlabGrams - expectedBilledSlabGrams) / billingSlabGrams)`
  * `estimatedOverchargePaise = overchargedSlabs * ratePerSlabPaise`
* **Same-Slab Guard:** Clearly surfaces when a raw gram difference falls inside the *same* billing slab (`₹0` slab overcharge) so sellers never file false weight disputes.

### 13.2 ClaimRadar Free-Tier Interactive Preview & Unlimited Free Label Cropping (`claimRadarFreePreview`)
* **Feature Flag:** Controlled via `claimRadarFreePreview` in `src/config/featureFlags.ts` (default `true`).
* **Quota Limits (`src/lib/quota.ts` & `src/config/plans.ts`):**
  * Standard `4×6`, `4×4`, and `4-per-A4` label cropping is **Unlimited Free** (`labelsPerDay: null`), with a subtle `"Cropped free on saboot.in"` picklist manifest footer on Free.
  * `smartLabelProPack` (`preset === 'custom'`, GST invoice retention `invoiceMode !== 'remove'`, white-label manifests) remains gated to **Starter+**.
  * Free conversion gates: **5 watermarked AWB videos/day**, **1 sample ClaimRadar preview**, and **1 free trial Claim Kit** (`FREE_CLAIM_KIT_TRIAL_LIMIT = 1`).
* **WinAnsi & Rotation Hardening (`pdfLabelProcessor.ts`):** `toWinAnsiSafe()` sanitizes `₹`, `—`/`–`, `×`, `·`, smart quotes, Devanagari SKUs, and emojis before every `widthOfTextAtSize` / `drawText` call. Rotated (`90°`/`180°`/`270°`) source pages are embedded upright via explicit inverse rotation anchors inside output thermal pages and retained invoices.
* **1-Click Sample Dispute (`ClaimRadarDashboard.tsx`):** Free users on `/#claims` see a calm Free Preview banner with a **"Load Sample Dispute"** button loading an in-memory `SAMPLE-MEESHO-0001` preview row (never saved to Dexie or the vault) showcasing the live deadline countdown, side-by-side matcher, dispute message studio, and Claim Kit preflight audit.

### 13.3 Single Source of Truth Docs
* Replaced duplicate `claimproof/SPEC.md` and `claimproof/AGENTS.md` with pointer files referencing the root `SPEC.md` and `AGENTS.md`.

---

## 14. Tier Locking, Rebalanced Free Quotas & Progressive Disclosure

### 14.1 Rebalanced Free Tier Quotas (`FREE_TIER_LIMITS` in `src/config/plans.ts`)
* Updated Free Forever limits to **`Unlimited Free (standard presets; subtle footer)`** for label cropping and **`5 videos / IST day`**, keeping **`1` sample ClaimRadar preview + `1` trial Claim Kit**.
* `src/lib/quota.ts`, `PricingPage.tsx`, `OverviewPage.tsx`, `site/src/pages/pricing/index.astro`, and `claimproof/public/landing.html` all reflect these rebalanced limits.

### 14.2 Phase 1–5 Feature Tier Mapping & Service-Layer Enforcement
* **`src/config/plans.ts`**: Single source of truth `FEATURE_REQUIRED_PLAN`, `FEATURE_LABELS`, `PLAN_RANK`, and `planMeetsFeatureTier(plan, feature)`:
  * **Starter (`starter`):** `unlimitedLabels`, `unlimitedRecording`, `smartLabelProPack`, `whiteLabelManifests`, `commandBarcodes`, `voiceCallouts`, `cancellationWatchlist`.
  * **ClaimRadar Pro (`claimradar`):** `returnChecklist`, `collage`, `claimRadar`, `matcher`, `claimKitUnlimited`, `sideBySideComparison`, `sha256HashChain`, `bsaSection63Cert`, `sixAngleCapture`, `moneyLedger`, `settlementReconciliation`, `riskAnalytics`, `skuCogsPnl`, `volumetricWeight`, `grievanceEscalation`, `orderPackedCard`.
  * **Warehouse (`warehouse`):** `dualCameraPip`, `weighingScale`, `itemSerialSealVerify`, `operatorProfiles`, `handoverCustodyPdf`, `skuBinLocations`, `rtoPincodeWatchlist`, `returnRestockQueue`, `sessionAuditLog`, `phoneCompanion`.
* **`assertPlanFeature(feature, opts)` (`src/services/licenseService.ts`)**: Re-verifies the active ES256 license JWT signature and expiry on-device, failing closed by throwing `FeatureLockedError` (and triggering the Paywall for the exact required tier) if missing, expired, revoked, tampered, or below the required tier.
* **`<FeatureGate>` (`src/components/ui/FeatureGate.tsx`)**: Wraps locked panels in `MoneyPage.tsx` (`CommandCenterPanel`, `SkuPnlPanel`) and `VaultPage.tsx` (`OperatorKpiPanel`, `VaultOpsPanel`), while `VaultPage`'s Session Audit CSV export and `SmartLabelWorkbench`'s Courier Handover Custody PDF button call `assertPlanFeature(...)` before running.

### 14.3 Progressive Disclosure (`workspaceMode: 'essentials' | 'full'`)
* **`src/lib/workspaceMode.ts`**: Persists `saboot_workspace_mode` in `localStorage` (default `'essentials'`) with reactive `useWorkspaceMode()` hook synced across `Sidebar.tsx` and `SettingsPage.tsx`.
* In `'essentials'` mode, the Sidebar highlights the core daily loop (`Overview`, `Smart Labels`, `Pack & Unbox`, `ClaimRadar`, `Vault`) and tucks `Money Ledger` and `Verify Proof` inside a collapsible **"Advanced Warehouse Tools"** group.

---

## 15. Low-End Warehouse PC Performance Optimization

Targeted for smooth 60fps UI / 30fps recording on 4–8 GB RAM Intel i3 PCs with 10,000+ local IndexedDB records (zero new dependencies, Rule 11 vault safety preserved):

### 15.1 Recorder Station Component Isolation
* Refactored `VideoRecorderStation.tsx` by extracting isolated, memoized components:
  * `RecordingTimerHud.tsx` (`RecordingTimerHud` & `RecordingStepsHud`): owns its own 1s timer interval so elapsed ticks no longer re-render the forensics form, photo slots, recent recordings list, or toolbar.
  * `NoCameraBanner.tsx` (`React.memo`)
  * `ForensicsPanel.tsx` (`React.memo`)
  * `PhotoSlotsPanel.tsx` (`React.memo`)
  * `RecentRecordingsPanel.tsx` (`React.memo`)
* Removed `elapsed` React state from `VideoRecorderStation` (replaced with `recordingStartedAt` + `elapsedRef`) and stabilized callbacks via `useCallback`.

### 15.2 Bundle Size & Lazy Loading
* Removed unused `@supabase/ssr` dependency from `claimproof/package.json`.
* Split locale chunks in `vite.config.ts` and `src/lib/i18n.tsx`: `en.ts` is the default upfront chunk while `hi.ts` (`locale-hi`) and `regional.ts` (`locale-regional`) are dynamically imported on demand.
* Migrated `framer-motion` from full `motion.*` imports to `<LazyMotion features={domAnimation} strict>` with `m.*` components across `App.tsx`, `Sidebar.tsx`, `TopBar.tsx`, `ui/index.tsx`, `OverviewPage.tsx`, and modal components.
* Converted static `pdf-lib` imports in `bsaSection63Pdf.ts`, `handoverCustodyPdf.ts`, `weightDisputePdf.ts`, and `claimSummaryPdf.ts` to dynamic `await import('pdf-lib')`.

### 15.3 Video, Scanner, Object URL & Cache Bottlenecks
* `cameraScanner.ts`: Added `setThrottled`, `setPaused`, and `isRecording` predicate; automatically caps webcam barcode decoding to <= 4 fps (250ms minimum gap) while recording so CPU goes to smooth video encoding.
* `SixAngleCaptureModal.tsx`: Revokes all preview `URL.createObjectURL(...)` handles on modal close and component unmount.
* `recordingPipeline.ts`: Clears in-memory `chunks` arrays immediately after `Blob` creation and on `release()`.
* `mediaLibrary.ts`: Enforced bounded LRU eviction on IndexedDB `db.media_cache` **only** (cap: 10 items or 50 MB total preview blobs), never touching `db.recordings` metadata or local Vault files (Rule 11). Covered by `src/services/mediaLibrary.test.ts`.

### 15.4 Bounded & Paginated IndexedDB Queries
* `VaultPage.tsx`: Replaced large upfront fetches with indexed `.count()` + paginated `.offset(page * 25).limit(25).toArray()` queries and Previous/Next controls; switched storage stats aggregation from `.toArray()` to streaming `.each()`.
* `MoneyPage.tsx`: Replaced unbounded `db.claims.toArray()` with indexed `.orderBy('returnScanAt').reverse().limit(500).toArray()`.
* `OverviewPage.tsx`: Replaced `db.claims.toArray()` with indexed `count()` and `where('status')` queries.

---

## 16. Admin Control Plane Backend (Zero Public DB Access)

Strictly isolated server-side backend for managing paid customers, ES256 license issuance/revocation, device unbinding, webhook reconciliation, and immutable audit trails:

### 16.1 Database Migration (`claimproof/supabase/migrations/002_admin_control_plane.sql`)
* Preserves compatibility with `001_claimproof_licensing.sql` while adding:
  * `cp_customers`: paid customer records (`email`, `phone`, `business_name`, `gstin`, `notes`, `status`).
  * `cp_licenses` extensions: `customer_id`, `billing_cycle`, `max_seats`, `grace_until`, `razorpay_subscription_id`, `signed_token_hash`, `updated_by`, `updated_at`, expanded lifecycle statuses (`active`, `expired`, `revoked`, `halted`, `payment_failed`, `cancelled`).
  * `cp_devices` extensions: `license_jti`, `fingerprint_hash`, `first_seen_at`, `revoked_at`.
  * `cp_revocations`: instant kill-switch registry keyed by `jti`.
  * `cp_admin_audit_logs`: strictly **append-only** via Postgres trigger (`cp_block_audit_log_mutation`) blocking `UPDATE` and `DELETE`.
  * `cp_system_flags`: remote kill-switches and pricing announcements.
* **Security Lockdown:** Enables RLS on every table in `public` schema, drops legacy `001` owner policies, revokes table privileges from `anon`/`authenticated` (zero public/anon DB access), pins `SET search_path = ''` on all SQL functions, and revokes `EXECUTE` from `PUBLIC`, `anon`, and `authenticated`.

### 16.2 Hardened Edge Function (`claimproof/supabase/functions/admin-api/`)
* `supabase/config.toml` sets `verify_jwt = true` for `[functions.admin-api]`.
* Pure testable logic in `pure.ts` (+ `pure.test.ts`), thin Deno adapter in `index.ts`.
* Enforces before any DB access: strict CORS allowlist (`ADMIN_ORIGIN`, never `*`), verified JWT (`supabase.auth.getUser`), `app_metadata.role === 'super_admin'`, `ADMIN_ALLOWED_EMAILS` allowlist, mandatory MFA `aal === 'aal2'`, per-admin sliding-window rate limiter, and `Cache-Control: no-store` / `X-Content-Type-Options: nosniff`.
* Endpoints: `GET /overview` (integer paise MRR/ARR), `GET /customers`, `GET /customers/:id`, `POST /licenses/issue` (ES256 server-side minting), `PATCH /licenses/:jti` (refreshed ES256 token), `POST /licenses/:jti/revoke`, `POST /licenses/:jti/reinstate`, `DELETE /devices/:id`, `GET /webhooks`, `POST /webhooks/:id/reconcile`, and `GET /audit-logs`. Every mutation writes an immutable `before_state`/`after_state` row to `cp_admin_audit_logs`.

---

## 17. Security Hardening, N+1 Query Elimination, Custom 404s & Redirects

### 17.1 N+1 Dexie Query Elimination
* `ClaimsLedgerTable.tsx`: CSV import now pre-fetches matching claims in a single indexed `db.claims.where('awb').anyOf(uniqueAwbs).toArray()` query, merges duplicates in memory, and commits atomically via `db.transaction('rw', db.claims, ...)` using `bulkPut` and `bulkAdd`.
* `claimEngine.ts`: `recalculateClaimsForMarketplace()` now batches deadline and note updates into a single `db.claims.bulkPut(updates)` call.

### 17.2 Auth, URL, DOM & Telemetry Hardening
* `operatorService.ts`: New operator PIN hashes upgraded from single-round SHA-256 to **PBKDF2-SHA256** (`pbkdf2-v1$`, 100,000 iterations, 16-byte CSPRNG salt). `verifyOperatorPin()` remains backward-compatible with legacy salted SHA-256 hashes using constant-time hex comparison.
* `phonePairing.ts` & `PhoneCompanionPage.tsx`: Added strict URL parameter validation (`parsePairingParams()`) enforcing 6-digit room codes and 32–128 hex pairing tokens; strips sensitive pairing tokens from the address bar via `history.replaceState` after reading.
* `CommandBarcodesModal.tsx`: Sets `win.opener = null` on the print popup window to prevent reverse tabnabbing.
* `telemetry.ts`: Replaced `Math.random()` event ID generation with CSPRNG `crypto.getRandomValues` (128-bit hex) and enforced `isSafeTelemetryEndpoint()` allowing only `https://` or same-origin relative `/` endpoints.
* `router.ts`, `NotFoundPage.tsx`, `public/404.js`: Validates `navigateTo()` routes against the `ROUTES` allowlist (falling back to `'not-found'`) and truncates displayed path strings to 200 characters to guard against oversized URL payloads.

### 17.3 Custom 404 Pages, Redirects & Header Parity
* Added `<meta name="robots" content="noindex, nofollow" />` to `claimproof/public/404.html` and `site/src/pages/404.astro` (via optional `noindex` prop on `SeoHead.astro` / `BaseLayout.astro`).
* Updated `claimproof/public/404.html` secondary action to canonical `/#/labels`.
* Added clean-path redirects (no catch-all rewrite, preserving real HTTP 404 responses for unknown URLs) in `claimproof/vercel.json`, `claimproof/public/_redirects`, and `site/public/_redirects`.
* Synced `Cross-Origin-Opener-Policy: same-origin`, `X-Permitted-Cross-Domain-Policies: none`, `X-DNS-Prefetch-Control: off`, and CSP `form-action 'self'` into `site/public/_headers`.
* Covered by expanded regression tests in `claimproof/src/test/securityHardening.test.ts`.

---

## 18. Isolated Admin Control Plane (`admin/`)

A completely isolated standalone workspace application intended for deployment at `admin.saboot.in` behind Cloudflare Access. Zero code, routes, or URLs from `admin/` are ever imported or referenced inside `claimproof/` or `site/`.

### 18.1 Isolation & Security Controls
* **Standalone Stack:** Vite + React 19 + TypeScript + Tailwind v4 using SABOOT's Obsidian & Champagne palette (`#0B0C0E` / `#121316` / `#D4B483`, `Fraunces` / `Inter` / `JetBrains Mono`).
* **Strict Env Prefix:** `admin/vite.config.ts` enforces `envPrefix: ['VITE_']` accepting only `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_ADMIN_API_URL`. Zero service-role keys, zero private signing keys, and zero hardcoded passwords exist in `admin/`.
* **Hardened Headers:** Both `admin/public/_headers` and `admin/vercel.json` ship `X-Robots-Tag: noindex, nofollow`, `X-Frame-Options: DENY`, strict `Content-Security-Policy`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store, no-cache, must-revalidate, private`, `Cross-Origin-Opener-Policy: same-origin`, and `Permissions-Policy`.
* **Auth & Session Security:** Supabase Email + Password sign-in with mandatory TOTP MFA (`aal2`) verification (`LoginMfaGate.tsx`) and automatic **30-minute idle auto-lock**. Session persistence is disabled (`persistSession: false`).
* **Bundle Isolation Test:** `claimproof/src/test/securityHardening.test.ts` scans `claimproof/dist/` and fails if `admin-api`, `super_admin`, or `admin.saboot.in` ever appear.

### 18.2 Executive Views (All money in `₹` `en-IN` from integer paise; all timestamps in `IST`)
* **Command Overview:** Live MRR, projected ARR, Active Seats by Tier (Starter / Pro / Warehouse), 7-Day Expiring Renewals queue, Failed/Halted Payments alerts, and Razorpay Webhook health.
* **Accounts & License Control:** Search by email, phone, business name, or `jti`; slide-over Account Drawer with plan history, bound devices (`Reset / Unbind Seat`), and confirmation modals for **Issue New License** (with ES256 key & WhatsApp delivery template copy), **Update Plan / Extend Expiry** (triggers `license-sync`), and **Revoke / Kill-Switch License** (requires typed reason).
* **Payments & Webhook Inspector:** Live view of `cp_webhook_events` showing payment IDs, ₹ amounts, HMAC verification badges, duplicate/idempotency hits, refund revocations, and manual reconcile action.
* **Immutable Audit Log:** Filterable timeline with before/after JSON diffs, IST timestamps, and formula-injection-neutralized CSV export.
* **System & Plan Controls:** Displays active `LICENSE_JWT_KID`, manual sales milestone gate (`X / 20` to unlock Razorpay Subscriptions), and system notice flags.
* **Root Scripts:** `npm run dev:admin`, `npm run typecheck:admin`, `npm run test:admin`, and `npm run build:admin`.
* **Live API & Prod Guard:** `admin/src/App.tsx` wires `adminApi` (`adminFetch`) to `/overview`, `/customers`, `/licenses/issue`, `PATCH /licenses/:jti`, `/revoke`, `/reinstate`, `DELETE /devices/:id`, `/webhooks`, `/reconcile`, and `/audit-logs`. Simulated preview fallback is strictly DEV-only (`canUsePreviewMode()`), rendering a blocking `"Admin environment not configured"` screen in production builds when env vars are missing.
* **Dual-Layer Paid Service Enforcement:** Async paid service entry points (`pdfLabelProcessor.ts` Pro options, `cancellationWatchlist.ts`, `bsaSection63Pdf.ts`, `weightDisputePdf.ts`, `sixAngleCapture.ts`, `sideBySideExporter.ts`, `orderPackedCard.ts`, `claimKitBuilder.ts` after the 1 free trial, `operatorService.ts`, `handoverCustodyPdf.ts`, `weighingScale.ts`, `phonePairing.ts`) call `await assertPlanFeature(...)` directly and throw `FeatureLockedError` on Free tier, verified by `src/test/featureLockEnforcement.test.ts`.

---

## 19. Financial Hardening, Revocations & Privacy-Preserving License Sync

### 19.1 Hardened Razorpay Webhook (`claimproof/supabase/functions/razorpay-webhook/`)
* **Migration (`003_financial_hardening_and_revocations.sql`):** Additive on top of `001` + `002_admin_control_plane.sql`. Extends `cp_licenses` (`subscription_id`, `renews_at`, `cancelled_at`, `revoked_at`, `revocation_reason`, `last_event_at`), `cp_payments`, `cp_webhook_events` (`alert_reason`, `event_created_at`), and `cp_revocations` (`license_id`, `razorpay_payment_id`, `source_event`, default `revoked_by`), and adds immutable append-only `cp_license_audit_log` (trigger blocks `UPDATE`/`DELETE`, RLS enabled, privileges revoked from `anon`/`authenticated`).
* **Request & Crypto Guards:** Rejects non-POST methods (`405`) and raw bodies >256 KB (`413`) before HMAC or JSON parsing; verifies raw-body HMAC-SHA256 using constant-time comparison; returns generic error responses without SQL/stack details.
* **Canonical Price & Currency Check (Rule 8):** Validates `payment.currency === 'INR'` and exact integer-paise amounts against `CANONICAL_PLAN_PRICES_PAISE` (`starter`: `34900`/`249900`, `claimradar`: `59900`/`449900`, `warehouse`: `119900`/`899900`) before issuing or renewing licenses; logs alerts to `cp_webhook_events` and `cp_license_audit_log` on mismatch.
* **Out-of-Order State Precedence:** Enforces `revoked (5) > refunded (4) > active (3) > cancelled/halted (2) > payment_failed (1)` with `event.created_at` comparisons so late `payment.captured` or `subscription.charged` retries can never reactivate refunded or revoked licenses.
* **Revocation & Idempotency:** Deduplicates via unique `event_id` in `cp_webhook_events` (fast `200 OK`). On `refund.processed`, `refund.created`, `payment.dispute.won`, or `payment.dispute.lost`, marks the license `revoked`, records `jti` in `cp_revocations`, and writes an immutable audit entry. *(Note: revoking on `payment.dispute.won` follows the task spec and is flagged under Unverified Items for policy confirmation.)*

### 19.2 Privacy-Preserving License Sync (`licenseSync` feature flag)
* **Edge Function (`claimproof/supabase/functions/license-sync/`):** Strictly accepts only `{ jti, deviceFingerprintHash, appVersion }` (rejects any extra/forbidden fields with `400`, payloads >4 KB with `413`). Returns `{ status: 'valid', updatedToken? }` or `{ status: 'revoked', reason }`.
* **Client (`src/services/licenseService.ts` + `App.tsx`):** `syncLicenseIfDue()` runs silently at most once per 24h when `navigator.onLine` is true and an endpoint is configured (`VITE_LICENSE_SYNC_URL` or `VITE_SUPABASE_URL`). Preserves a 7-day offline grace period when unreachable; verifies any `updatedToken` via local ES256 signature before activating; on `revoked`, downgrades to `'free'` and emits a plain-language i18n toast (`license.revokedNotice`).

### 19.3 Checkout UX Alignment
* `PaywallModal.tsx` and `PricingPage.tsx` display `"Direct Razorpay checkout"` only when live payment links exist, otherwise `"Verified WhatsApp checkout · Instant offline license key"`.
* Displays `"30-day pass · renew anytime"` unless `isSubscriptionsUnlocked()` (20-manual-sales milestone gate) is true.
* `landing.html` uses canonical `/#/...` links (and `landingPage.test.ts` updated to match).

---

## 20. Caching Hardening, Zero-Stuck-Users & Anti-Abuse Protections

### 20.1 HTTP Cache Headers, Service Worker & Recovery
* **`_headers`, `public/_headers`, `vercel.json`, `claimproof/vercel.json`:** `/index.html`, `/sw.js`, `/manifest.webmanifest`, and `/404.html` send `Cache-Control: no-cache, no-store, must-revalidate`; `/assets/*` sends `Cache-Control: public, max-age=31536000, immutable`.
* **`public/sw.js`:** Uses network-first (`cache: 'no-store'`) for navigation HTML and shell manifests, stale-while-revalidate for static hashed assets, deletes old cache versions on `activate`, and bypasses non-GET, cross-origin, `supabase.co`, `razorpay.com`, `/api/`, `/functions/`, `/rest/`, and `/auth/` requests.
* **Chunk Auto-Recovery (`src/lib/chunkRecovery.ts`, `src/main.tsx`):** Handles `vite:preloadError` and dynamic-import rejections with a 1-time `sessionStorage` reload guard (`saboot_chunk_reload_once`), preventing infinite reload loops and clearing the guard only after 15 seconds of healthy uptime.
* **IndexedDB Recovery (`src/lib/dbRecovery.ts`, `src/components/ui/DbRecoveryDialog.tsx`, `src/lib/errorHandler.ts`):** Classifies `QuotaExceededError` and corrupt/unreadable DB errors into a plain-language localized recovery dialog (`dbRecovery.*`) with actionable next steps (Rule 12) while never deleting user Vault videos (Rule 11).

### 20.2 Anti-Scammer & License-Abuse Hardening
* **Migration (`005_anti_abuse_hardening.sql`):** Adds `abuse_flagged`, `abuse_reason`, and `abuse_flagged_at` on `cp_licenses`, `(license_jti, last_seen_at)` index on `cp_devices`, `utr_reference` on `cp_payments`, and partial unique indexes preventing duplicate `razorpay_payment_id` licenses or duplicate UPI `utr_reference` entries.
* **Key-Sharing / Piracy Radar (`license-sync/pure.ts` & `index.ts`):** Enforces `max_seats` strictly across distinct `fingerprint_hash` entries seen in the last 7 days. Returns `{ status: 'seat_limit_exceeded', maxSeats }`, and auto-flags `abuse_flagged = true` (plus immutable audit alert) when distinct devices exceed `max_seats + 2`. Enforces 32 KB body ceiling and persistent hourly sliding-window rate limits in `cp_rate_limits` (10 req/hr per device, 30 req/hr per IP).
* **Duplicate UTR / Payment Replay Guard (`razorpay-webhook/`):** Rejects duplicate `utr_reference` or duplicate active `razorpay_payment_id` with HTTP `409` and logs security alerts to `cp_webhook_events` and `cp_license_audit_log`.
* **Admin API Hardening (`admin-api/`):** Enforces 128 KB body cap before JSON parsing (`413`), stricter brute-force rate limits on failed auth attempts (5 / 15 min per hashed IP), and automatic immutable audit alerts (`auth_failed_alert` / `auth_bruteforce_blocked`).
* **Anti-Tamper JWT Checks (`licenseService.ts`):** Rejects tokens with `alg !== 'ES256'`, unknown `kid`, or `iat` more than 5 minutes in the future (`MAX_IAT_FUTURE_SKEW_SEC = 300`). Validates `license-sync` response structure and `checkedAt` metadata, surfacing `license.seatLimitNotice` on `seat_limit_exceeded`.
* **Tests:** Added `src/test/antiAbuseAndCaching.test.ts` and expanded `license-sync/pure.test.ts` and `razorpay-webhook/pure.test.ts`.

---

## 21. Official Dispute Semantics, Multi-KID Keyring Rotation & Full-Workspace Check

### 16.1 Official Razorpay Dispute Webhook Semantics (`claimproof/supabase/functions/razorpay-webhook/pure.ts`)
Aligned with `https://razorpay.com/docs/webhooks/disputes`:
* **`payment.dispute.created`:** Does **not** prematurely revoke. Logs a high-priority security alert in `cp_webhook_events` and `cp_license_audit_log` (`dispute_opened_flagged`) and marks `abuse_flagged = true` (`abuse_reason = 'Payment dispute opened'`).
* **`payment.dispute.lost`:** Immediately marks the license `revoked`, inserts `jti` into `cp_revocations`, and writes an immutable audit entry (`license_revoked`).
* **`payment.dispute.won`:** Does **not** revoke. Clears dispute flags (`abuse_flagged = false`, `abuse_reason = null`, `abuse_flagged_at = null`) while keeping already `revoked`/`refunded` licenses untouched, and logs `dispute_won_cleared`.
* **`payment.dispute.closed`:** Logs `dispute_closed` in `cp_license_audit_log` without altering `revoked` or any existing status.

### 16.2 Zero-Downtime Multi-KID ES256 Key Rotation
* **`claimproof/src/lib/licenseKeys.ts`:** Exports frozen `LICENSE_PUBLIC_KEYS: Readonly<Record<string, JsonWebKey>>`, `ACTIVE_LICENSE_JWT_KID`, own-property-safe `getLicensePublicKey(kid)`, and backwards-compatible aliases `LICENSE_JWT_KID` and `LICENSE_JWT_PUBLIC_JWK`.
* **`claimproof/src/services/licenseService.ts`:** Both `verifyAndActivateToken()` and `verifyStoredTokenSignature()` dynamically resolve public verification keys via `getLicensePublicKey(header.kid)`; unknown, retired, or prototype-chain KIDs are rejected immediately.
* **`claimproof/scripts/gen_license_keys.mjs` & `issue_license.mjs`:** `gen_license_keys.mjs` now accepts `--kid <id>` (e.g. `--kid saboot-prod-1`), validates format, saves `{ kid, alg, pub, priv }` to gitignored `.license-dev-keys.json`, and prints zero-downtime keyring rotation instructions. `issue_license.mjs` reads `kid` from `.license-dev-keys.json` as fallback.
* **Tests:** Expanded `claimproof/src/test/securityHardening.test.ts` with real WebCrypto P-256 multi-KID verification, unknown KID rejection, prototype-key rejection, and mismatched KID/signature rejection.

### 16.3 Full-Workspace Verification (`admin/` Included)
* Root `package.json`: Added `lint:admin` and `check:all` (`npm run check && npm run test:build && npm run test:supabase && npm run typecheck:admin && npm --prefix admin run lint && npm run test:admin && npm run build:admin`).
* `admin/tsconfig.test.json` & `admin/package.json`: `typecheck:admin` now typechecks both app source (`tsconfig.json`) and test files (`tsconfig.test.json`).

---

## 22. Admin Control Plane Live-DB Contract Fixes & RS256 Cloudflare Access Verification

* **Migration (`claimproof/supabase/migrations/006_admin_contract_fixes.sql`):** Additive on top of `001`–`005`. Adds `payment_ref text` on `cp_licenses` with a case-insensitive partial unique index (`cp_licenses_payment_ref_unique_idx`), keeps RLS enabled, and revokes all table privileges from `anon` and `authenticated`.
* **Signed License Token Persistence (`claimproof/supabase/functions/admin-api/pure.ts`):** `POST /licenses/issue` now persists `token` in `cp_licenses`, and `PATCH /licenses/:jti` persists `token: refreshedToken` so `license-sync` delivers admin upgrades/extensions to customer devices.
* **First-Time TOTP MFA Enrollment (`admin/src/components/LoginMfaGate.tsx`):** Checks `data.user?.app_metadata?.role === 'super_admin'` immediately after password sign-in (signing out non-admins with `"Access denied: administrator role required"`). Adds the `'enroll_mfa'` step when no verified TOTP factor exists: calls `supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'SABOOT Admin Authenticator' })`, renders the QR SVG safely via `<img>` (`data:image/svg+xml`) plus copyable secret, completes `challenge()` + `verify()`, verifies `aal === 'aal2'`, and unlocks the panel.
* **Live Snake-Case API Mapping (`admin-api/pure.ts`, `admin-api/index.ts`, `admin/src/lib/adminApi.ts`):** `GET /customers` joins each customer's `licenses` (newest first) and bound `devices`. `adminApi` cleanly maps raw snake_case responses from `GET /customers`, `GET /webhooks` (`webhooks` array), and `GET /audit-logs` (`admin_email`, `before_state`, `after_state`, ISO `created_at`) into `AdminAccount[]`, `WebhookEventRow[]`, and `AuditLogEntry[]` with zero undefined fields.
* **RS256 Cloudflare Access Verification (`admin-api/pure.ts`, `admin-api/index.ts`):** When `REQUIRE_CF_ACCESS=true`, `verifyCfAccessHeader` verifies the RS256 cryptographic signature of `Cf-Access-Jwt-Assertion` via WebCrypto `crypto.subtle.verify` against Cloudflare Access JWKS (`https://${CF_ACCESS_TEAM_DOMAIN}/cdn-cgi/access/certs`, cached in memory with 10-minute TTL and single rotation refresh), failing closed (`403`) on missing/invalid team domain, forged/tampered signatures, expired/not-yet-valid tokens, or `aud` mismatch.
* **Tests:** Added RS256 JWKS verification, `token` persistence, and `GET /customers` join assertions in `claimproof/supabase/functions/admin-api/pure.test.ts`; added raw snake_case payload mapping/view-rendering integration test and first-time `enroll_mfa` QR setup test in `admin/src/admin.test.ts`.


---

## 23. Return-Video Playback, Chaining Race Fix, 90-Day Lookback & Split-Screen Ergonomics

### 23.1 Return Video Filename Resolution (`vaultPaths.ts`, `mediaLibrary.ts`, `claimKitBuilder.ts`, `evidenceSearch.ts`, `VideoRecorderStation.tsx`)
* Added optional `takeIndex?: number` on `RecordingMeta` (persisted for return clips).
* Added `resolveRecordingVideoFileName(rec)` in `src/lib/vaultPaths.ts` returning `returnVideoFileName(rec.awb, rec.videoMime, rec.takeIndex ?? 1)` for `type === 'return'` and `videoFileName(rec.awb, rec.videoMime)` for `dispatch`.
* Updated `mediaLibrary.ts`, `claimKitBuilder.ts`, and `evidenceSearch.ts` to resolve via `resolveRecordingVideoFileName(rec)` with fallback to legacy `videoFileName(rec.awb, rec.videoMime)`.

### 23.2 Chained Scan Serialization, Quota Timing, Size Guard & Video Compression
* `VideoRecorderStation.tsx`: Serializes chained scans with `pendingChainRef` / `isChainingRef` so `await stopAndPersist()` completes before `await startRecordingFor(code)`. In Return Unboxing Mode, prompts for mandatory condition selection before chaining.
* `quota.ts` & `VideoRecorderStation.tsx`: Added `checkRecordingQuota()`, fixed hardcoded `'10 recorded AWBs'` message to use `FREE_AWBS_PER_DAY` (`5`), and calls `addAwbsRecorded()` only after `pipeline.startRecording()` succeeds.
* `RecordingTimerHud.tsx`: Shows live amber warning when approaching (`>= 85%`) or exceeding target size while keeping the original Vault file untouched (Rule 11).
* `videoProcessing.ts`: Starts `renderLoop()` inside `video.play().then(() => renderLoop())` (fixing 0-frame bug) and never skips re-encoding when `options?.blurLabelAddress === true` even if `currentSize <= targetSizeBytes`.

### 23.3 Voice Callouts, Phone-Webcam Refresh & 90-Day Dispatch Lookback
* `voiceCallouts.ts` & `VideoRecorderStation.tsx`: Passes active UI `locale` (`'en'` / `'hi'`) and `matched` flag to `formatParcelCallout` on both idle and chained scans, sets `utter.lang` (`'hi-IN'` / `'en-IN'`), and announces `"Unmatched parcel, recording started"` / `"अनमैच्ड पार्सल, रिकॉर्डिंग शुरू"` when an AWB is not found in `db.orders`.
* Added a 1-click **Refresh camera list** button (`RefreshCw`) next to the camera selector for virtual phone webcams (Vivo Office Kit, Iriun, DroidCam) and responsive wrapping for 680–768px split-screen windows.
* `claimEngine.ts`: Increased dispatch lookback cutoff from `TEN_DAYS_MS` to `NINETY_DAYS_MS = 90 * 24 * 3_600_000`.
* Added regression tests in `src/test/recorderAndReturnFixes.test.ts` and updated outdated assertions in `src/services/claimEngine.test.ts`.

---

## 24. Evidence & Database Protection (Auto-Persist, Full Backup/Restore & Low-Disk Guard)

### 24.1 Automatic Persistent Storage & Low-Disk Pre-Record Check (`storageHealth.ts`, `VideoRecorderStation.tsx`)
* `ensurePersistentStorageAfterFirstSave()`: Automatically calls `navigator.storage.persist()` once after the seller's first saved recording, caching the outcome in `localStorage['saboot_auto_persist_attempted']` so it never spams permission prompts.
* `checkLowDiskWarning()`: Checks `navigator.storage.estimate()` before starting a recording; warns when remaining quota is `< 200 MB` or `> 90%` full with actionable plain-language guidance (`recorder.lowDisk.*`).

### 24.2 Complete All-Table Backup & Validated Merge Restore (`backupService.ts`, `SettingsPage.tsx`)
* `buildFullBackupPayload()` exports all 13 Dexie v8 user-data tables (`orders`, `batches`, `recordings`, `returnVideos`, `checklistResults`, `claims`, `usage_counters`, `operators`, `cancelledAwbs`, `skuCosts`, `skuLocations`, `rtoPincodes`, and safe `settings`), explicitly excluding `vault` directory handles, `media_cache` binary blobs, and license/JWT/secret keys.
* `parseAndValidateBackup()` rejects malformed JSON, unsupported schema versions, invalid table shapes, and prototype-pollution keys (`__proto__`, `constructor`, `prototype`) with plain-language errors.
* `restoreBackupMerge()` previews per-table record counts in `SettingsPage.tsx` and merges non-destructively inside a single Dexie `rw` transaction without overwriting newer local records.
* Displays an explicit note that JSON backups cover database records only — never video files — reminding sellers to keep a copy of their local Vault folder.
* Covered by `src/test/backupAndStorageProtection.test.ts`.

---

## 25. Razorpay KYC Readiness, Honest Copy, Single-Source Deadlines & Brand Audit

* **Support & Placeholder Removal (`brand.ts`, `support.ts`, `claimproof/vite.config.ts`):** Removed the hardcoded `+919876543210` placeholder fallback from `BRAND` and `SUPPORT_CONFIG`. Added `getSupportWhatsAppNumber()`, `hasSupportWhatsApp()`, `getSupportMailtoUrl()`, and `getSupportContactUrl()`, falling back gracefully to `mailto:support@saboot.in` when `VITE_SUPPORT_WHATSAPP_NUMBER` is missing or a placeholder. Added a Vite production build-time warning when `VITE_SUPPORT_WHATSAPP_NUMBER` is unset or a placeholder.
* **Legal, Contact & Guides (`site/src/pages/` & `site/src/content/guides/`):** Replaced every `[TODO real copy ...]` placeholder across `privacy`, `contact`, `about`, `refund`, `terms`, and all 3 guides with accurate Razorpay payment-processing and local-first terms. Added complete Razorpay KYC contact details on `site/src/pages/contact/index.astro` (Business Name: `SABOOT`, Support Email: `support@saboot.in`, configurable WhatsApp/Phone, Operating Hours: `Mon–Sat, 9:30 AM – 7:30 PM IST`, Operating Location: `West Bengal, India`).
* **Single-Source Deadlines & Verification Tags:** Replaced hardcoded `72-hr / 14-day / 30-day` / `72h / 14d / 15d` strings across `plans.ts`, `PricingPage.tsx`, `OverviewPage.tsx`, `ClaimRadarDashboard.tsx`, `OnboardingModal.tsx`, `landing.html`, `site/src/pages/index.astro`, and `site/src/pages/pricing/index.astro` with values derived from `src/config/claimWindows.ts` (citing Amazon SAFE-T 15d verified `2026-12-26`; prompting sellers to confirm other rules in their seller panel). Removed all visible `[needs verification]`, `(needs verification)`, and `[NEEDS LEGAL REVIEW]` badges from user-facing UI, legal pages, and marketing pages.
* **Honest Warehouse Copy & Brand Hygiene:** Updated Warehouse plan copy in `plans.ts`, `landing.html`, and synced docs to `"Save videos to a shared LAN/NAS folder (independent local PC indexes)"` and clarified Phone Companion requires online Wi-Fi pairing. Confirmed zero user-visible `ClaimProof`/`Claim Proof` brand leaks remain (retaining only internal legacy migration keys in `brand.ts`/`schema.ts`/`upi.ts`). Synced `README.md`, `claimproof/README.md`, and `BUG_BASH.md` to Unlimited Free basic label cropping and 5 watermarked videos/day.

---

## 26. Tier Locking, Double-Payment Prevention, Payment/Offline Modals, Email Templates & AI SEO (`llms.txt`)

### 26.1 Strict Tier Locking & Feature-Gate Hardening (`tierUpgradeGuard`)
* **Double-Payment Prevention (`PaywallModal.tsx`, `PricingPage.tsx`):** Both surfaces now read `useLicense()` and compare tiers using `PLAN_RANK` (excluding demo or expired plans).
  * Active current tier is disabled and badged `ACTIVE` (`"Current plan active"`).
  * Lower tiers already outranked by the active license are grayed out, disabled, non-selectable, and badged `INCLUDED` (`"Already included in your plan"`) with zero Buy/WhatsApp CTA.
  * Higher tiers display `"Upgrade to {plan}"` CTAs instead of generic `"Buy"` copy.
  * When on `warehouse` (highest tier), `PaywallModal` displays a dedicated `"You're on our highest plan"` summary with no Buy button.
  * Checkout buttons include short click-lock guards preventing accidental duplicate checkout tabs.
* **Module-Level Tier Gating (All 33 `FEATURE_REQUIRED_PLAN` Capabilities Closed):**
  * `SmartLabelWorkbench.tsx`: Gates Pro Pack (`invoiceMode`, `custom` size, duplicate AWB guard) with `Lock` indicators + `openPaywall`, normalizes effective options for Free PDF parsing, and catches `FeatureLockedError` in both `beginParse()` and `runExport()`.
  * `VideoRecorderStation.tsx`: Gates `dualCameraPip`, `commandBarcodes`, `voiceCallouts`, `cancellationWatchlist`, `sixAngleCapture`, `phoneCompanion`, `sha256HashChain`, and `weighingScale` with `Lock` icons, `openPaywall` redirects, and `FeatureLockedError` handling (suppresses voice callouts on Free; passes explicit `plan: 'claimradar'` for `collage`).
  * `CancellationWatchlistModal.tsx` & `SixAngleCaptureModal.tsx`: Show lock banners with Upgrade CTAs and catch `FeatureLockedError` cleanly instead of unhandled rejections.
  * `ForensicsPanel.tsx`: Gates `weighingScale`, `itemSerialSealVerify`, and `operatorProfiles` behind `planHasFeature()` with Upgrade to Warehouse CTAs.
  * `DisputeMessageStudio.tsx`: Gates L1/L2/L3 `grievanceEscalation` buttons via `useOptionalPaywall()` + `planHasFeature()`.
  * `MoneyPage.tsx`: Wraps main Claims Ledger (`Date Filter`, `Plan Breakeven Meter`, KPIs, `ClaimsLedgerTable`) in `<FeatureGate feature="moneyLedger" requiredPlan="claimradar">` while keeping `settlementReconciliation` and `skuCogsPnl` gates visible below.
  * `VerifyProofPage.tsx`: Keeps offline cert verification open for all users with a non-blocking ClaimRadar Pro banner explaining creating new SHA-256 hash chains requires ClaimRadar Pro.

### 26.2 Payment & Activation Status Modals (`paymentStatusModals`)
* Added `src/components/paywall/PaymentStatusModal.tsx` supporting `activated`, `upgraded`, `moved`, `checkout_opened`, `return_success`, `payment_pending`, `payment_failed`, and `payment_cancelled` states with IST expiry timestamps (`formatISTShort`), `₹` `en-IN` amounts, payment reference IDs, plain-language next steps, and `support@saboot.in` links.
* Added `parsePaymentReturnParams()` / `clearPaymentReturnParams()` wired via `PaymentReturnListener` in `App.tsx` (never grants paid access from URL params; strips handled params via `history.replaceState`).

### 26.3 Offline Action Modal & Connectivity Guards (`offlineActionModal`)
* Added `src/components/ui/OfflineActionModal.tsx` and `src/providers/OfflineActionProvider.tsx` (`guardOnlineAction`, `openOfflineModal`, `isOnline`) gated by `offlineActionModal` feature flag. Reassures sellers that local SmartLabel cropping, barcode recording, Vault playback/Claim Kits, and offline ES256 license key paste continue working 100% offline.
* Wired into `TopBar.tsx` (clickable offline status badge), `PaywallModal.tsx`, `PricingPage.tsx`, `AccountPanel.tsx` (inline banner + guards for OTP/Google/Claim/Remove PC; passive mount and local sign-out remain non-blocking), `VideoRecorderStation.tsx` (phone pairing), `PhoneCompanionPage.tsx` (inline offline banner + skips dead signaling timeout), `SettingsPage.tsx` (marketplace policy links + WhatsApp problem report with offline copy fallback), `SupportPage.tsx` (WhatsApp support link with offline copy fallback), and `ClaimRadarDashboard.tsx` (marketplace policy links).

### 26.4 Transactional & Lifecycle Email Templates (`supabase/functions/_shared/emailTemplates.ts`)
* Zero-dependency pure module delivering 14 Obsidian & Champagne HTML + plain-text email templates (strict HTML escaping, IST timestamps, `en-IN` integer paise `₹`, `support@saboot.in`, Mon–Sat 9:30 AM–7:30 PM IST, 7-day refund link, Vault safety reassurance, zero invented WhatsApp numbers or GST claims): license delivery receipt, plan upgrade, subscription renewal, expiry reminder, payment failed / 3-day grace, subscription cancelled, refund processed, license revoked, license reinstated, device seat removed, seat limit reached, manual license issued, internal admin alert, and support auto-ack.
* Fixed `warehouse` display name mismatch in `razorpay-webhook` to `'Warehouse 3-Table Pack'`.
* Wired best-effort lifecycle emails into `razorpay-webhook/pure.ts` and `index.ts` (never fails webhook 200 ack if Resend throws or is unset).
* Added Supabase Auth 6-digit OTP template at `claimproof/supabase/templates/magic-link-otp.html` using `{{ .Token }}`.
* Covered by `supabase/functions/_shared/emailTemplates.test.ts` (20 tests) and extended `razorpay-webhook/pure.test.ts`.

### 26.5 AI SEO & Machine-Readable Discovery (`site/` & `claimproof/public/`)
* Added `site/public/llms.txt` (llmstxt.org index), `site/public/llms-full.txt` (full extractable seller Q&A, architecture, tier matrix, and marketplace claim windows), `site/public/pricing.md` (machine-readable INR pricing), and `claimproof/public/llms.txt` (canonical pointer to `https://saboot.in/llms.txt`).
* Updated `site/public/robots.txt` and `claimproof/public/robots.txt` preserving `User-agent: *` / `Allow: /` and `Sitemap:`, while explicitly allowing AI search-discovery & retrieval bots (`OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`, `Perplexity-User`, `Claude-SearchBot`, `Claude-User`, `Applebot`, `Bingbot`, `Googlebot`).
* Added UTF-8 `Content-Type` and `Cache-Control: public, max-age=3600` headers in `site/public/_headers` for `/llms.txt`, `/llms-full.txt`, and `/pricing.md`.
* Enriched `site/src/components/SeoHead.astro` with individual per-plan `Offer` JSON-LD entries, `url`, `description`, `featureList`, and `<link rel="alternate">` tags for `/llms.txt` and `/pricing.md`; added `Article` `image` and `BreadcrumbList` JSON-LD on `site/src/pages/guides/[...slug].astro`.
* Extended `site/tests/marketingSite.test.ts` (41/41 passing).

---

## 27. Primary Camera Selector, PDF Overflow Guards, Hindi i18n Parity & Cloudflare `404-page`

* **Primary Camera Selector (All Tiers):**
  * `recordingPipeline.ts` now supports `bind(video, canvas, preferredDeviceId?)` and `switchPrimaryCamera(deviceId)` with clean track teardown, graceful fallback to default/demo mode, and reattached disconnect listeners.
  * `VideoRecorderStation.tsx` exposes a **Primary Camera** `<select>` and **Refresh cameras** button on **all tiers** (separate from Warehouse-only CAM 2 PiP), persisted in `localStorage['saboot_primary_camera_id']`, disabled during active recording, and re-binding `startCameraScanner` after switching.
* **PDF Overflow & Phone-Number AWB Parsing:**
  * `pdfLabelProcessor.ts`: Multi-page manifests redraw `drawTableHeader()` on page 2+; `row.sku` and `row.size` truncate cleanly via `widthOfTextAtSize` (`...`); `extractAwb()` numeric fallback skips lines containing `Phone`, `Mob`, `Mobile`, `Tel`, `Contact`, `GSTIN`, `PIN`, or `Pincode`.
  * `weightDisputePdf.ts`: Word-wraps every line in `letterLines` to `contentW` and adds a continuation page before drawing `scalePhotoPng` when `y - drawH < margin + 24`.
* **Hindi (`hi`) Translation Parity:**
  * Routed `OverviewPage.tsx` hero/CTAs/KPIs/checklist/trends, `SmartLabelWorkbench.tsx` dropzone strings, `VideoRecorderStation.tsx` main status/banners, and `ClaimEvidenceModal.tsx` 90-day empty state through `i18n` (`en.ts`, `hi.ts`, and `translation-metadata.json`).
* **Cloudflare Workers, Marketing Site `APP_URL` & Idempotent SQL:**
  * `claimproof/wrangler.jsonc` switched `not_found_handling` to `"404-page"` so unknown paths return HTTP 404 via `404.html` while SPA shortcuts redirect cleanly.
  * Marketing site CTAs (`index.astro`, `about/index.astro`, `features/index.astro`, `pricing/index.astro`) now import `APP_URL` from `site/src/config/site.ts`.
  * `claimproof/supabase/run_all_migrations.sql` updated with `create table if not exists`, `create index if not exists`, and `drop policy if exists` before `create policy` for safe idempotent re-runs.

---

## 28. Reset All Settings to Defaults, Webhook State Machine & Modal Escape Hardening

* **Reset All Settings to Defaults (Rule 11 Safe):**
  * Added `src/lib/settingsReset.ts` (`resetAppSettingsToDefaults()`) resetting ONLY user preferences (theme `'dark'`, locale `'en'`, pseudo-localization `false`, workspace mode `'essentials'`, custom claim windows, barcode scanner settings, recorder target size 25 MB & max duration 5 min, saved primary camera ID, voice callouts enabled, audio beeps enabled, telemetry opt-in `false`) without touching `orders`, `batches`, `recordings`, `returnVideos`, `checklistResults`, `claims`, `license_state`, `usage_counters`, `operators`, `cancelledAwbs`, `skuCosts`, `skuLocations`, `rtoPincodes`, `vault`, `media_cache`, or local Vault video files.
  * Added **"Reset Settings to Defaults"** button + accessible confirmation dialog in `SettingsPage.tsx` routed through i18n (`en.ts`, `hi.ts`, `translation-metadata.json`, 994 total keys).
  * Covered by `src/test/settingsReset.test.ts`.
* **Razorpay Webhook Lifecycle Fix:**
  * Fixed `canTransitionStatus()` in `supabase/functions/razorpay-webhook/pure.ts` so newer or timestamp-less non-terminal lifecycle events (`active` → `halted`, `cancelled`, `payment_failed`, or recovery → `active`) succeed instead of being blocked by static rank order while preserving terminal immutability (`revoked` / `refunded`) and out-of-order rejection. All **41/41** tests in `razorpay-webhook/pure.test.ts` pass.
* **Global Modal `Escape` & `i18n` Sync Hardening:**
  * Added `window` `Escape` listeners in `GlobalEvidenceSearchModal.tsx` and `CommandPalette.tsx` so both modals dismiss reliably regardless of active element focus.
  * Fixed `I18nProvider` initial Dexie read to run once on mount (prevents racing `setLang()`).
  * Synced `VideoRecorderStation.tsx` `voiceEnabled` state with `localStorage['saboot_voice_enabled']` and `cp-settings-reset`.




