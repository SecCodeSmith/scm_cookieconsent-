'use strict';

/**
 * Red-team 2026-11-21 (privacy F4, low): the settings screen shows "Identyfikator zgody: <id>" in
 * #scm-consent-id-block. Microsoft Clarity, which the module can load, records page text unless the element is
 * masked, which would link the consent ID to the Clarity session. Contract (leader): the element carries
 * data-clarity-mask="true", Clarity's documented masking attribute.
 */

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const { MODULE_ROOT } = require('./support/load');

test('the consent ID block is masked from Clarity session replay', () => {
  const template = fs.readFileSync(path.join(MODULE_ROOT, 'views', 'templates', 'hook', 'cookie_banner.tpl'), 'utf8');
  const openingTag = template.match(/<[a-z]+\b[^>]*\bid="scm-consent-id-block"[^>]*>/);

  assert.ok(openingTag, 'the element with id="scm-consent-id-block" is missing from cookie_banner.tpl');
  assert.ok(
    openingTag[0].includes('data-clarity-mask="true"'),
    'the opening tag of #scm-consent-id-block must carry data-clarity-mask="true": ' + openingTag[0]
  );
});
