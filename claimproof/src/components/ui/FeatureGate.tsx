import type { ReactNode } from 'react';
import { Lock } from 'lucide-react';
import {
  FEATURE_LABELS,
  FEATURE_REQUIRED_PLAN,
  PLAN_DISPLAY_NAMES
} from '../../config/plans';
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
 * Calm, accessible UI tier gate.
 * Renders `children` when the active license meets `feature`'s required plan,
 * otherwise displays a clean upgrade card opening the Paywall to that exact tier.
 */
export function FeatureGate({
  feature,
  requiredPlan,
  title,
  description,
  testId,
  children
}: FeatureGateProps) {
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
      className="flex flex-col items-center gap-3 border-dashed border-line-bright/70 bg-ink-900/40 px-6 py-8 text-center"
      data-testid={testId ?? `feature-gate-${feature}`}
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-proof-500/30 bg-proof-500/10 text-proof-300">
        <Lock className="h-5 w-5" aria-hidden="true" />
      </div>
      <div className="space-y-1">
        <Badge tone={targetPlan === 'warehouse' ? 'info' : targetPlan === 'claimradar' ? 'proof' : 'warn'}>
          {planName.toUpperCase()}
        </Badge>
        <div className="font-display text-base font-bold text-white">{featureName}</div>
        <p className="mx-auto max-w-md text-xs leading-relaxed text-slate-400">
          {description ??
            `Included in ${planName}. Upgrade your local license to unlock this tool on your workstation.`}
        </p>
      </div>
      <Button
        variant="primary"
        size="sm"
        icon={Lock}
        onClick={() =>
          openPaywall({
            plan: targetPlan,
            reason: `${featureName} requires ${planName}.`
          })
        }
      >
        Unlock with {planName}
      </Button>
    </Card>
  );
}
