#!/usr/bin/env node
/**
 * Licence-header check: every shipped source file must name the SecCodeSmith Commercial
 * License v1.1 near the top, and the LICENSE file must carry the same licence name.
 *
 * Checked: tracked *.php files and tracked files under views/ (js, css, tpl), except the
 * generated *.min.js copies, images and the tests. Exit code 1 lists every file that fails.
 *
 *   node tools/check-license-headers.js
 */
'use strict';
var fs = require('fs');
var path = require('path');
var cp = require('child_process');

var LICENSE_NAME = 'SecCodeSmith Commercial License v1.1';
var HEADER_LINES = 60;
var ROOT = path.join(__dirname, '..');

var tracked = cp.execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' }).split('\0').filter(Boolean);

var files = tracked.filter(function (f) {
    if (/^(tests|tools|node_modules|openspec|graphify-out|\.claude|\.github|docs)\//.test(f)) { return false; }
    if (/\.min\.js$/.test(f)) { return false; }
    return /\.php$/.test(f) || (/^views\//.test(f) && /\.(js|css|tpl)$/.test(f));
});

var bad = [];
files.forEach(function (f) {
    var head = fs.readFileSync(path.join(ROOT, f), 'utf8').split(/\r?\n/).slice(0, HEADER_LINES).join('\n');
    if (head.indexOf(LICENSE_NAME) === -1) { bad.push(f); }
});

var licence = fs.readFileSync(path.join(ROOT, 'LICENSE'), 'utf8');
var licenceOk = licence.indexOf(LICENSE_NAME) !== -1;

if (bad.length || !licenceOk) {
    if (bad.length) { console.error('Missing "' + LICENSE_NAME + '" in the first ' + HEADER_LINES + ' lines of:\n  ' + bad.join('\n  ')); }
    if (!licenceOk) { console.error('LICENSE does not name "' + LICENSE_NAME + '".'); }
    process.exit(1);
}
console.log('Licence headers OK: ' + files.length + ' files name "' + LICENSE_NAME + '", LICENSE matches.');
