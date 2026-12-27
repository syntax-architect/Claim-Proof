import { BRAND } from '../../config/brand';
import { Compass, HardDrive, HelpCircle, Lock, ShieldCheck } from 'lucide-react';
import { Logo, StatusDot } from '../ui';
import { useI18n } from '../../lib/i18n';
import { prefetchRoute } from '../../lib/routePrefetch';
import { navigateTo, type Route } from '../../lib/router';
import { startWalkthroughTour } from '../../services/onboardingService';

export default function Footer({ navigate }: { navigate?: (r: Route) => void }) {
  const { t } = useI18n();
  const handleNav = (r: Route) => {
    if (navigate) {
      navigate(r);
    } else {
      navigateTo(r);
    }
  };

  return (
    <footer className="mt-auto border-t border-line bg-ink-950/80 backdrop-blur-xl">
      <div className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
        <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between md:gap-6">
          {/* Brand & Architecture */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <Logo />
              <span className="rounded-full border border-proof-500/30 bg-proof-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-proof-300 sm:text-[11px]">
                Local-First Storage
              </span>
            </div>
            <p className="max-w-md text-xs leading-relaxed text-slate-400">
              Zero-cloud shipping label cropper &amp; barcode-verified packing proof studio for
              Indian e-commerce merchants. Videos and labels stay on your computer.
            </p>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-500 sm:gap-3">
              <span className="flex items-center gap-1 whitespace-nowrap">
                <StatusDot tone="proof" /> Offline-Ready
              </span>
              <span className="hidden sm:inline">·</span>
              <span className="flex items-center gap-1 whitespace-nowrap">
                <HardDrive className="h-3 w-3 text-slate-400" /> Direct Disk Vault
              </span>
              <span className="hidden sm:inline">·</span>
              <span className="flex items-center gap-1 whitespace-nowrap">
                <Lock className="h-3 w-3 text-slate-400" /> ₹0 Server Cost
              </span>
            </div>
          </div>

          {/* Quick Links & Legal */}
          <div className="grid grid-cols-2 gap-6 sm:flex sm:flex-row sm:gap-8">
            <div className="space-y-1.5 sm:space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                Studio
              </div>
              <ul className="space-y-1 text-xs text-slate-400 sm:space-y-2">
                <li>
                  <a
                    href="#/labels"
                    onMouseEnter={() => prefetchRoute('labels')}
                    onFocus={() => prefetchRoute('labels')}
                    onClick={(e) => {
                      e.preventDefault();
                      handleNav('labels');
                    }}
                    className="inline-flex items-center min-h-[28px] py-1 hover:text-white transition-colors"
                  >
                    SmartLabel Studio
                  </a>
                </li>
                <li>
                  <a
                    href="#/recorder"
                    onMouseEnter={() => prefetchRoute('recorder')}
                    onFocus={() => prefetchRoute('recorder')}
                    onClick={(e) => {
                      e.preventDefault();
                      handleNav('recorder');
                    }}
                    className="inline-flex items-center min-h-[28px] py-1 hover:text-white transition-colors"
                  >
                    AWB Video Recorder
                  </a>
                </li>
                <li>
                  <a
                    href="#/claims"
                    onMouseEnter={() => prefetchRoute('claims')}
                    onFocus={() => prefetchRoute('claims')}
                    onClick={(e) => {
                      e.preventDefault();
                      handleNav('claims');
                    }}
                    className="inline-flex items-center min-h-[28px] py-1 hover:text-white transition-colors"
                  >
                    ClaimRadar
                  </a>
                </li>
                <li>
                  <a
                    href="#/money"
                    onClick={(e) => {
                      e.preventDefault();
                      handleNav('money');
                    }}
                    className="inline-flex items-center min-h-[28px] py-1 hover:text-white transition-colors"
                  >
                    {t('footer.moneyLedger')}
                  </a>
                </li>
                <li>
                  <a
                    href="#/verify"
                    onClick={(e) => {
                      e.preventDefault();
                      handleNav('verify');
                    }}
                    className="inline-flex items-center min-h-[28px] py-1 hover:text-white transition-colors"
                  >
                    {t('footer.verifyProof')}
                  </a>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => startWalkthroughTour()}
                    className="inline-flex items-center min-h-[28px] py-1 hover:text-proof-300 transition-colors gap-1.5 text-left"
                  >
                    <Compass className="h-3.5 w-3.5 text-proof-400" />
                    {t('footer.takeTour')}
                  </button>
                </li>
                <li>
                  <a
                    href="#/pricing"
                    onMouseEnter={() => prefetchRoute('pricing')}
                    onFocus={() => prefetchRoute('pricing')}
                    onClick={(e) => {
                      e.preventDefault();
                      handleNav('pricing');
                    }}
                    className="inline-flex items-center min-h-[28px] py-1 hover:text-white transition-colors"
                  >
                    Pricing &amp; License
                  </a>
                </li>
              </ul>
            </div>

            <div className="space-y-1.5 sm:space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                Legal &amp; Trust
              </div>
              <ul className="space-y-1 text-xs text-slate-400 sm:space-y-2">
                <li>
                  <a
                    href="#/privacy"
                    onClick={(e) => {
                      e.preventDefault();
                      handleNav('privacy');
                    }}
                    className="inline-flex items-center min-h-[28px] py-1 hover:text-white transition-colors gap-1.5"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-proof-400" />
                    Privacy Policy
                  </a>
                </li>
                <li>
                  <a
                    href="#/terms"
                    onClick={(e) => {
                      e.preventDefault();
                      handleNav('terms');
                    }}
                    className="inline-flex items-center min-h-[28px] py-1 hover:text-white transition-colors"
                  >
                    Terms of Service
                  </a>
                </li>
                <li>
                  <a
                    href="#/refund"
                    onClick={(e) => {
                      e.preventDefault();
                      handleNav('refund');
                    }}
                    className="inline-flex items-center min-h-[28px] py-1 hover:text-white transition-colors"
                  >
                    Refund Policy
                  </a>
                </li>
                <li>
                  <a
                    href="#/support"
                    onClick={(e) => {
                      e.preventDefault();
                      handleNav('support');
                    }}
                    className="inline-flex items-center min-h-[28px] py-1 hover:text-white transition-colors gap-1.5"
                  >
                    <HelpCircle className="h-3.5 w-3.5 text-proof-400" />
                    Support &amp; Diagnostics
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-col items-center justify-between gap-1.5 border-t border-line/60 pt-3.5 text-center text-[11px] text-slate-600 sm:mt-8 sm:flex-row sm:gap-2 sm:pt-4 sm:text-left">
          <div>
            © {new Date().getFullYear()} {BRAND.domain} · All rights reserved. Indian E-Commerce
            Packing Proof Suite.
          </div>
          <div className="text-slate-500">
            Meesho, Flipkart, Amazon, Myntra &amp; AJIO are trademarks of their respective owners.
          </div>
        </div>
      </div>
    </footer>
  );
}
