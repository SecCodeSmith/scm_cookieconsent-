'use strict';

/**
 * Regenerates fixtures/update-dataLayer.json from the CURRENT bootstrap.
 * Run only against a bootstrap known to be unchanged (golden baseline):
 *   node fixtures/generate-update-dataLayer.js
 */

const fs = require('node:fs');
const path = require('node:path');
const { loadStorefront } = require('../support/load');
const { UPDATE_CASES } = require('./update-cases');

const golden = {};
for (const [name, store] of Object.entries(UPDATE_CASES)) {
  const page = loadStorefront({ bootstrap: 'source' });
  page.grant(store);
  golden[name] = page.dataLayer();
}
fs.writeFileSync(path.join(__dirname, 'update-dataLayer.json'), JSON.stringify(golden, null, 2) + '\n');
