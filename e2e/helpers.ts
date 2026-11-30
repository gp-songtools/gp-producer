import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const AXE_SOURCE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

/**
 * Collects anything that should never happen in a healthy run: uncaught errors, console errors, and
 * Content-Security-Policy violations (the production build blocks every address except Anthropic and Google).
 */
export function watch(page: Page) {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`console.error: ${m.text().slice(0, 200)}`);
    else if (/content security policy/i.test(m.text())) problems.push(`CSP: ${m.text().slice(0, 200)}`);
  });
  return {
    problems,
    expectNone: () => expect(problems, 'unexpected errors in the page').toEqual([]),
    /** For tests that cause an error on purpose. */
    clear: () => problems.splice(0, problems.length),
  };
}

/** Fails if axe (the accessibility engine) finds a violation on the current screen. Injected with evaluate, which the page's CSP allows. */
export async function expectAccessible(page: Page, label: string) {
  await page.evaluate(AXE_SOURCE);
  const violations = await page.evaluate(async () => {
    const r = await (window as unknown as { axe: { run: (c: Document, o: object) => Promise<{ violations: { id: string; help: string; nodes: { target: string[] }[] }[] }> } }).axe.run(document, { resultTypes: ['violations'] });
    return r.violations.map((v) => ({ id: v.id, help: v.help, where: v.nodes.slice(0, 3).map((n) => n.target.join(' ')) }));
  });
  expect(violations, `accessibility problems on ${label}`).toEqual([]);
}

/** Opens the app on a given hash route, e.g. `go(page, '/p/abc/setup')`. */
export async function go(page: Page, route = '/') {
  await page.goto(`./#${route}`);
}

export async function setKeys(page: Page, anthropic = 'sk-ant-test', gemini = 'AIza-test') {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.locator('#anthropic-key').fill(anthropic);
  await page.locator('#anthropic-key').blur();
  if (gemini) {
    await page.locator('#gemini-key').fill(gemini);
    await page.locator('#gemini-key').blur();
  }
  await page.keyboard.press('Escape');
}

/** The project id from the current address, e.g. `#/p/<id>/setup`. */
export const projectId = (page: Page) => /\/p\/([0-9a-f-]{36})/.exec(page.url())![1];
