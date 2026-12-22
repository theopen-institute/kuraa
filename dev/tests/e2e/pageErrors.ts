// The errors of a page a spec watches for (`pageerror`), and the page loaded anew without counting what that cuts short.
import type { Page } from '@playwright/test';

/**
 * The page's errors from now on, and `reload`, which loads it anew. A fetch the reload cuts short is not an error of the
 * page's: WebKit logs it to the console as one ("Fetch API cannot load … due to access control checks."), which
 * Playwright reports as a page error, though the page caught it (Sections' and Templates' asking again once a file was
 * written).
 */
export function pageErrors(page: Page): { errors: string[]; reload(): Promise<void> } {
  const errors: string[] = [];
  let reloading = false;
  page.on('pageerror', (e) => {
    if (!(reloading && /due to access control checks\.$/.test(e.message))) errors.push(e.message);
  });
  return {
    errors,
    async reload() {
      reloading = true;
      await page.reload();
      reloading = false;
    },
  };
}
