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

// I3: the labels are printed inside a <script> block; every value must leave through the HEX-escaping encoder.
test('I3: banner labels are printed HEX-escaped, never as raw markup inside the script', async ({ page }) => {
  const payload = `</script><b>x</b>&'"`;
  sql(`UPDATE ps_configuration_lang SET value='${payload.replace(/'/g, "''")}' WHERE id_configuration IN (SELECT id_configuration FROM ps_configuration WHERE name IN ('SCM_COOKIE_TXT_ENABLED','SCM_COOKIE_TXT_DISABLED'))`);
  try {
    const html = await (await page.request.get('/')).text();
    const block = html.slice(html.indexOf('window.SCM_COOKIE_CONFIG'), html.indexOf('categories:', html.indexOf('window.SCM_COOKIE_CONFIG')));
    expect(block).toContain('labels');
    expect(block).not.toContain('<b>');
    expect(block).not.toContain('</script>');
    expect(block.toLowerCase()).toContain(String.fromCharCode(92) + 'u003c');
  } finally {
    sql("UPDATE ps_configuration_lang SET value='' WHERE id_configuration IN (SELECT id_configuration FROM ps_configuration WHERE name IN ('SCM_COOKIE_TXT_ENABLED','SCM_COOKIE_TXT_DISABLED'))");
  }
});

// P1: Google tags report the page address as page_location; on pages with secrets in the query it is overridden,
// and the address bar stays as it is so that a reload keeps working.
for (const [name, url, secret] of [
  ['password reset', '/password-recovery?token=SECRETTOKEN&id_customer=1&reset_token=SECRETRESET', 'SECRET'],
  ['guest tracking', '/guest-tracking?order_reference=ABCDEFGHI&email=buyer%40example.com', 'ABCDEFGHI'],
]) {
  test(`P1: ${name} page tells the tags an address without its query string`, async ({ page, ga }) => {
    await page.goto(url);
    await page.waitForLoadState('load');
    const entries = ga.entries();
    const set = entries.find((e) => e && e.gtag && e.gtag[0] === 'set' && e.gtag[1] && e.gtag[1].page_location);
    expect(set, 'gtag set page_location').toBeTruthy();
    expect(set.gtag[1].page_location).toMatch(/\/(password-recovery|guest-tracking)$/);
    expect(JSON.stringify(entries)).not.toContain(secret);
    expect(await page.evaluate(() => location.search), 'the address bar keeps its query').toContain('=');
  });
}

test('P1: an ordinary page gets no page_location override', async ({ page, ga }) => {
  await page.goto('/search?controller=search&s=test');
  await page.waitForLoadState('load');
  expect(ga.entries().some((e) => e && e.gtag && e.gtag[0] === 'set' && e.gtag[1] && e.gtag[1].page_location)).toBe(false);
});
