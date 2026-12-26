import { useCallback, useEffect, useState } from 'react';

export type WorkspaceMode = 'essentials' | 'full';

const STORAGE_KEY = 'saboot_workspace_mode';
const EVENT_NAME = 'saboot:workspace-mode-change';

export function getWorkspaceMode(): WorkspaceMode {
  if (typeof window === 'undefined') return 'essentials';
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === 'full' || raw === 'essentials') return raw;
  } catch {
    // Ignore storage errors
  }
  return 'essentials';
}

export function setWorkspaceMode(mode: WorkspaceMode): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // Ignore storage errors
  }
  window.dispatchEvent(new CustomEvent<WorkspaceMode>(EVENT_NAME, { detail: mode }));
}

export function useWorkspaceMode(): [WorkspaceMode, (mode: WorkspaceMode) => void] {
  const [mode, setModeState] = useState<WorkspaceMode>(() => getWorkspaceMode());

  useEffect(() => {
    const handler = (ev: Event) => {
      const next = (ev as CustomEvent<WorkspaceMode>).detail;
      if (next === 'essentials' || next === 'full') setModeState(next);
    };
    window.addEventListener(EVENT_NAME, handler);
    return () => window.removeEventListener(EVENT_NAME, handler);
  }, []);

  const update = useCallback((next: WorkspaceMode) => {
    setWorkspaceMode(next);
    setModeState(next);
  }, []);

  return [mode, update];
}
