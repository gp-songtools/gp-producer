import { useEffect, useRef } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { isQuotaError } from '../../lib/storageErrors';
import { pageTitle } from '../../lib/pageTitle';
import { useProjectStore } from '../../store/projectStore';
import { useOnboardingStore } from '../../store/onboardingStore';
import { useStorageStore } from '../../store/storageStore';
import { useUiStore } from '../../store/uiStore';
import LightboxHost from '../ui/LightboxHost';
import ErrorBoundary from './ErrorBoundary';
import SettingsModal from './SettingsModal';
import StorageBanner from './StorageBanner';

export default function AppShell() {
  const settingsOpen = useUiStore((s) => s.settingsOpen);
  const { openSettings, closeSettings } = useUiStore.getState();
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const projectName = useProjectStore((s) => s.project?.name);

  // The browser tab and screen readers announce where you are.
  useEffect(() => {
    document.title = pageTitle(pathname, projectName);
  }, [pathname, projectName]);

  // After moving to another page (not another scene in the deck), start at the top of the new content.
  const where = pathname.split('/').slice(0, 4).join('/');
  const lastWhere = useRef(where);
  useEffect(() => {
    if (lastWhere.current === where) return; // the first render, or React re-running the effect
    lastWhere.current = where;
    mainRef.current?.focus({ preventScroll: true });
  }, [where]);

  // How full is the browser's storage? Re-measured when the page changes.
  useEffect(() => void useStorageStore.getState().refresh(), [pathname]);
  // The getting-started steps tick themselves from what is stored, so re-check as the user moves around.
  useEffect(() => void useOnboardingStore.getState().refresh(), [pathname]);

  // A save that fails far from any button (a background write) must not vanish: show it in the banner.
  useEffect(() => {
    const onReject = (e: PromiseRejectionEvent) => {
      if (!isQuotaError(e.reason)) return;
      useStorageStore.getState().report(e.reason);
      e.preventDefault();
    };
    window.addEventListener('unhandledrejection', onReject);
    return () => window.removeEventListener('unhandledrejection', onReject);
  }, []);

  // Collapsed <details> print closed, which would hide the keyframe prompts. Open them for the print and put them back.
  useEffect(() => {
    let reopened: HTMLDetailsElement[] = [];
    const before = () => {
      reopened = [...document.querySelectorAll<HTMLDetailsElement>('main details:not([open])')];
      reopened.forEach((d) => (d.open = true));
    };
    const after = () => {
      reopened.forEach((d) => (d.open = false));
      reopened = [];
    };
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, []);
  return (
    <div className="min-h-screen flex flex-col">
      <button type="button" onClick={() => mainRef.current?.focus()} className="no-print sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-[70] focus:rounded focus:bg-accent focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-accent-fg">
        Skip to main content
      </button>
      <header className="no-print flex items-center justify-between border-b border-neutral-800 px-4 py-3">
        <Link to="/" className="font-semibold tracking-tight">
          <span className="text-accent">▶</span> GP Producer
        </Link>
        <div className="flex items-center gap-2">
          <span data-testid="app-version" title="The change this page was built from. After an update it should match the newest one on GitHub; if not, refresh again in a few minutes." className="text-xs text-neutral-500">Version {__APP_VERSION__}</span>
          <Link to="/help" className="rounded border border-neutral-700 px-3 py-1 text-sm hover:bg-neutral-900">Help</Link>
          <button
            onClick={openSettings}
            className="rounded border border-neutral-700 px-3 py-1 text-sm hover:bg-neutral-900"
          >
            Settings
          </button>
        </div>
      </header>
      <StorageBanner onOpenSettings={openSettings} />
      <main id="main" ref={mainRef} tabIndex={-1} className="flex-1 outline-none">
        <ErrorBoundary resetKey={pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>
      <footer className="no-print flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-t border-neutral-800 px-4 py-3 text-sm text-neutral-400">
        <a href="https://gp-songtools.github.io/toolsmenu/privacy.html" target="_blank" rel="noopener" className="underline hover:text-neutral-100">Privacy &amp; credits</a>
        <a href="https://gp-songtools.github.io/toolsmenu/" target="_blank" rel="noopener" className="underline hover:text-neutral-100">More GP Song Tools</a>
        <a href="https://github.com/gp-songtools/gp-producer" target="_blank" rel="noopener" className="underline hover:text-neutral-100">Source</a>
      </footer>
      <SettingsModal open={settingsOpen} onClose={closeSettings} />
      <LightboxHost />
    </div>
  );
}
