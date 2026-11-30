export const APP_NAME = 'GP Producer';

export const TAB_LABEL: Record<string, string> = { setup: 'Setup', blueprint: 'Blueprint', production: 'Production', post: 'Post' };

/** The browser tab title for an address, e.g. "Blueprint · Trailer Song · GP Producer". */
export function pageTitle(pathname: string, projectName?: string): string {
  const parts = pathname.split('/').filter(Boolean);
  if (parts[0] === 'help') return `Help · ${APP_NAME}`;
  if (parts[0] === 'p' && parts[1]) {
    const tab = TAB_LABEL[parts[2] ?? 'setup'];
    return [tab, projectName?.trim() || undefined, APP_NAME].filter(Boolean).join(' · ');
  }
  return `Projects · ${APP_NAME}`;
}
