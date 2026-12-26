import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { I18nProvider } from '../../lib/i18n';
import { resetFeatureFlags, setFeatureFlag } from '../../config/featureFlags';
import {
  WALKTHROUGH_STEPS,
  WalkthroughBanner,
  WalkthroughCoachmark
} from './WalkthroughGuide';
import { KeyboardShortcutsModal } from '../shell/KeyboardShortcutsModal';

function withI18n(node: React.ReactElement) {
  return render(<I18nProvider>{node}</I18nProvider>);
}

describe('WalkthroughGuide (calm, non-blocking tour)', () => {
  beforeEach(() => {
    localStorage.clear();
    resetFeatureFlags();
  });

  it('renders banner cleanly when visible and triggers start, setup, and dismiss callbacks', () => {
    const onStartTour = vi.fn();
    const onOpenSetup = vi.fn();
    const onDismiss = vi.fn();

    withI18n(
      <WalkthroughBanner
        visible
        onStartTour={onStartTour}
        onOpenSetup={onOpenSetup}
        onDismiss={onDismiss}
      />
    );

    expect(screen.getByTestId('walkthrough-banner')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('walkthrough-banner-start'));
    expect(onStartTour).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('walkthrough-banner-setup'));
    expect(onOpenSetup).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('walkthrough-banner-dismiss'));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('hides banner and coachmark when calmWalkthrough feature flag is disabled', () => {
    setFeatureFlag('calmWalkthrough', false);
    const { container } = withI18n(
      <>
        <WalkthroughBanner
          visible
          onStartTour={vi.fn()}
          onOpenSetup={vi.fn()}
          onDismiss={vi.fn()}
        />
        <WalkthroughCoachmark
          open
          step={0}
          onStepChange={vi.fn()}
          onClose={vi.fn()}
          onComplete={vi.fn()}
          onOpenSetup={vi.fn()}
          navigate={vi.fn()}
        />
      </>
    );

    expect(container.querySelector('[data-testid="walkthrough-banner"]')).toBeNull();
    expect(container.querySelector('[data-testid="walkthrough-coachmark"]')).toBeNull();
  });

  it('steps forward/backward, navigates routes, supports Escape/Arrow keys, and finishes', () => {
    const onStepChange = vi.fn();
    const onClose = vi.fn();
    const onComplete = vi.fn();
    const onOpenSetup = vi.fn();
    const navigate = vi.fn();

    const { rerender } = withI18n(
      <WalkthroughCoachmark
        open
        step={0}
        onStepChange={onStepChange}
        onClose={onClose}
        onComplete={onComplete}
        onOpenSetup={onOpenSetup}
        navigate={navigate}
      />
    );

    expect(navigate).toHaveBeenCalledWith(WALKTHROUGH_STEPS[0].route);

    // Next button advances step
    fireEvent.click(screen.getByTestId('walkthrough-next'));
    expect(onStepChange).toHaveBeenCalledWith(1);

    // ArrowRight advances step
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(onStepChange).toHaveBeenCalledTimes(2);

    // Escape closes without completing
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    // Last step shows Finish + Run 3-step setup
    rerender(
      <I18nProvider>
        <WalkthroughCoachmark
          open
          step={WALKTHROUGH_STEPS.length - 1}
          onStepChange={onStepChange}
          onClose={onClose}
          onComplete={onComplete}
          onOpenSetup={onOpenSetup}
          navigate={navigate}
        />
      </I18nProvider>
    );

    expect(navigate).toHaveBeenCalledWith(WALKTHROUGH_STEPS[WALKTHROUGH_STEPS.length - 1].route);
    fireEvent.click(screen.getByTestId('walkthrough-finish'));
    expect(onComplete).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('walkthrough-open-setup'));
    expect(onOpenSetup).toHaveBeenCalledTimes(1);
  });
});

describe('KeyboardShortcutsModal', () => {
  beforeEach(() => {
    localStorage.clear();
    resetFeatureFlags();
  });

  it('renders shortcut groups when open and closes on Escape', () => {
    const onClose = vi.fn();
    withI18n(<KeyboardShortcutsModal open onClose={onClose} />);

    expect(screen.getByTestId('keyboard-shortcuts-modal')).toBeInTheDocument();
    expect(screen.getByText('Keyboard Shortcuts')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does not render when keyboardShortcutsSheet flag is off', () => {
    setFeatureFlag('keyboardShortcutsSheet', false);
    const { container } = withI18n(<KeyboardShortcutsModal open onClose={vi.fn()} />);
    expect(container.querySelector('[data-testid="keyboard-shortcuts-modal"]')).toBeNull();
  });
});
