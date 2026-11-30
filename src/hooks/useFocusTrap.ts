import { useEffect, type RefObject } from 'react';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

/**
 * Where Tab should go inside a dialog, or null to leave it to the browser. `index` is the focused item's position among
 * `count` focusable items (-1 if focus is outside them all). Wraps at both ends, so focus can't escape to the page behind.
 */
export function nextFocusIndex(index: number, count: number, shift: boolean): number | null {
  if (count === 0) return -1; // nothing to focus: keep focus on the dialog itself
  if (index === -1) return shift ? count - 1 : 0; // focus is outside: bring it in
  if (shift && index === 0) return count - 1;
  if (!shift && index === count - 1) return 0;
  return null;
}

const visible = (el: HTMLElement) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';

/**
 * Makes a dialog behave: focus moves into it when it opens, Tab and Shift+Tab stay inside it, and focus goes back to
 * whatever opened it when it closes. Escape is left to the dialog itself.
 */
export function useFocusTrap(container: RefObject<HTMLElement | null>, active: boolean, initial?: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = container.current;
    if (!active || !root) return;
    const opener = document.activeElement as HTMLElement | null;
    const items = () => [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(visible);

    (initial?.current ?? items()[0] ?? root).focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || e.altKey || e.ctrlKey || e.metaKey) return;
      const list = items();
      const at = list.indexOf(document.activeElement as HTMLElement);
      const to = nextFocusIndex(at, list.length, e.shiftKey);
      if (to === null) return;
      e.preventDefault();
      (to === -1 ? root : list[to]).focus();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
    };
  }, [active, container, initial]);
}
