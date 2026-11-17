// Front-end security of the banner and the tag bootstrap (red-team findings Z4/I2, I3, P1).
const { test, expect, sql } = require('./helpers');

test.describe.configure({ mode: 'serial' });

const setPrivacyUrl = (v) => sql(`UPDATE ps_configuration SET value='${v}' WHERE name='SCM_COOKIE_PRIVACY_URL'`);

test.afterAll(() => { setPrivacyUrl(''); });

test('Z4: a stored javascript: privacy URL is never printed as a link', async ({ page }) => {
  setPrivacyUrl('javascript:alert(document.domain)');
  await page.goto('/');
  expect(await page.locator('a.scm-privacy-link').count()).toBe(0);
  expect(await page.content()).not.toMatch(/href="javascript:/i);
});

test('Z4: a valid privacy URL is still printed as a link', async ({ page }) => {
  setPrivacyUrl('https://example.com/privacy');
  await page.goto('/');
  await expect(page.locator('a.scm-privacy-link').first()).toHaveAttribute('href', 'https://example.com/privacy');
});
