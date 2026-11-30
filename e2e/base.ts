import { expect, test as base } from '@playwright/test';

/**
 * Every test starts from this. The app loads an analytics script from Cloudflare; the tests must not depend on a third
 * party (it can be blocked, slow or absent), so those requests are answered here with an empty script and never leave the machine.
 */
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.route(/cloudflareinsights\.com/, (route) => route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
    await use(page);
  },
});

export { expect };
