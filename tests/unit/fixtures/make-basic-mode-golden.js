'use strict';

/**
 * Regenerates fixtures/basic-mode-golden.json from the CURRENT bootstrap source.
 * Run it only against a bootstrap known to be Consent Mode "basic" (2.3.0, or any later one with the cookieless
 * setting off), because the file is the pin that says basic mode did not change:
 *   node fixtures/make-basic-mode-golden.js
 */

const fs = require('node:fs');
const path = require('node:path');
const { runAllBasicModeScenarios } = require('../support/basic-mode-scenarios');

const target = path.join(__dirname, 'basic-mode-golden.json');
fs.writeFileSync(target, JSON.stringify(runAllBasicModeScenarios('source'), null, 2) + '\n');
console.log('wrote ' + target);
