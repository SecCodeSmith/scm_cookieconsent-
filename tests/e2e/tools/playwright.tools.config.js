// @ts-check
// Runs the fixture generators in this folder (they are not part of the e2e suite):
//   npx playwright test -c tools/playwright.tools.config.js
const base = require('../playwright.config.js');

module.exports = { ...base, testDir: '.', testMatch: /.*\.generate\.js$/ };
