import type { ReactNode } from 'react';
import { ArrowRight, Lock } from 'lucide-react';
import {
  FEATURE_LABELS,
  FEATURE_REQUIRED_PLAN,
  PLAN_DISPLAY_NAMES
} from '../../config/plans';
import { useI18n } from '../../lib/i18n';
import { usePaywall } from '../../providers/PaywallProvider';
import { planHasFeature, useLicense } from '../../services/licenseService';
import type { PlanFeature, PlanId } from '../../types';
import { Badge, Button, Card } from './index';

export interface FeatureGateProps {
  feature: PlanFeature;
  requiredPlan?: PlanId;
  title?: string;
  description?: string;
  testId?: string;
  children: ReactNode;
}

/**
 * Calm, aspirational UI tier gate.
 * Renders `children` when the active license meets `feature`'s required plan,
 * otherwise displays a crisp upgrade card opening the Paywall to that exact tier.
 */
export function FeatureGate({
  feature,
  requiredPlan,
  title,
  description,
  testId,
  children
}: FeatureGateProps) {
  const { t } = useI18n();
  const license = useLicense();
  const { openPaywall } = usePaywall();
  const targetPlan = requiredPlan ?? FEATURE_REQUIRED_PLAN[feature];

  if (planHasFeature(license.plan, feature)) {
    return <>{children}</>;
  }

  const featureName = title ?? FEATURE_LABELS[feature] ?? feature;
  const planName = PLAN_DISPLAY_NAMES[targetPlan] ?? targetPlan;

  return (
    <Card
      className="relative flex flex-col items-center gap-3 overflow-hidden border-line-bright/70 bg-ink-900/50 px-6 py-9 text-center"
      data-testid={testId ?? `feature-gate-${feature}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-proof-400/55 to-transparent"
      />
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-proof-500/30 bg-proof-500/12 text-proof-300 shadow-inner">
        <Lock className="h-5 w-5" aria-hidden="true" />
      </div>
      <div className="space-y-1.5">
        <Badge
          tone={
            targetPlan === 'warehouse'
              ? 'info'
              : targetPlan === 'claimradar'
                ? 'proof'
                : 'warn'
          }
        >
          {planName.toUpperCase()}
        </Badge>
        <div className="font-display text-lg font-bold tracking-tight text-white">
          {featureName}
        </div>
        <p className="mx-auto max-w-md text-xs leading-relaxed text-slate-400">
          {description ?? t('featureGate.defaultDesc', { plan: planName })}
        </p>
      </div>
      <Button
        variant="primary"
        size="sm"
        icon={Lock}
        iconRight={ArrowRight}
        className="mt-1"
        onClick={() =>
          openPaywall({
            plan: targetPlan,
            reason: `${featureName} requires ${planName}.`
          })
        }
      >
        {t('featureGate.unlockWith', { plan: planName })}
      </Button>
    </Card>
  );
}
