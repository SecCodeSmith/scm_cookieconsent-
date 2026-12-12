#!/usr/bin/env node
/**
 * Drift check for the two minified storefront files (task 2.4 of consent-mode-basic, D21 of
 * harden-privacy-and-consent-register).
 *
 *  1. views/js/src/gcm_bootstrap.src.js is the readable source; its minified copy is pasted into the
 *     {literal} block of views/templates/hook/gcm_bootstrap.tpl. Re-minified with the pinned terser
 *     (`-c -m`) it must equal the payload of the template.
 *  2. views/js/scm_cookieconsent.js is the banner source; views/js/scm_cookieconsent.min.js is the
 *     distributed file. Re-minified with the pinned terser (`-c -m --comments /^!/`, which keeps the
 *     licence banner) it must equal the committed file byte for byte.
 *
 *   node tests/unit/check-bootstrap-min.js            exit 0 when both are identical, 1 on a mismatch
 *   node tests/unit/check-bootstrap-min.js --write    regenerate both from their sources
 *
 * Pinned minifier: terser 5.51.4 (tests/e2e/package.json devDependency; also run through `npx`).
 */
'use strict';
var fs = require('fs');
var path = require('path');
var cp = require('child_process');

var TERSER = 'terser@5.51.4';
var ROOT = path.join(__dirname, '..', '..');
var BOOTSTRAP_SRC = path.join(ROOT, 'views', 'js', 'src', 'gcm_bootstrap.src.js');
var TPL = path.join(ROOT, 'views', 'templates', 'hook', 'gcm_bootstrap.tpl');
var BANNER_SRC = path.join(ROOT, 'views', 'js', 'scm_cookieconsent.js');
var BANNER_MIN = path.join(ROOT, 'views', 'js', 'scm_cookieconsent.min.js');
var BOOTSTRAP_FLAGS = ['-c', '-m'];
var BANNER_FLAGS = ['-c', '-m', '--comments', '/^!/'];

function norm(s) { return s.replace(/\r\n/g, '\n').replace(/\s+$/, ''); }

// One fully quoted command string: an args array together with shell:true is deprecated (DEP0190), and
// npx is a .cmd file on Windows that cannot be started without a shell.
function minify(source, flags) {
    var command = ['npx', '--yes', TERSER, JSON.stringify(source)].concat(flags.map(function (flag) {
        return flag.charAt(0) === '/' ? '"' + flag + '"' : flag;
    })).join(' ');
    var r = cp.spawnSync(command, { encoding: 'utf8', shell: true, maxBuffer: 16 * 1024 * 1024 });
    if (r.status !== 0) {
        console.error('terser failed:\n' + (r.stderr || r.error));
        process.exit(2);
    }
    return norm(r.stdout);
}

var OPEN = '{literal}\n';
var CLOSE = '\n{/literal}\n</script>';

var tpl = fs.readFileSync(TPL, 'utf8').replace(/\r\n/g, '\n');
// the payload block is the LAST {literal} ... {/literal} before the closing </script>
var end = tpl.lastIndexOf(CLOSE);
var start = tpl.lastIndexOf(OPEN, end);
if (start < 0 || end < 0) {
    console.error('Could not find the {literal} payload in ' + TPL);
    process.exit(2);
}
var payload = tpl.slice(start + OPEN.length, end);
var bootstrapMin = minify(BOOTSTRAP_SRC, BOOTSTRAP_FLAGS);
var bannerMin = minify(BANNER_SRC, BANNER_FLAGS);

if (process.argv.indexOf('--write') !== -1) {
    fs.writeFileSync(TPL, tpl.slice(0, start + OPEN.length) + bootstrapMin + tpl.slice(end), 'utf8');
    fs.writeFileSync(BANNER_MIN, bannerMin, 'utf8');
    console.log('Wrote ' + bootstrapMin.length + ' bytes of minified bootstrap (' + TERSER + ') into ' + path.relative(ROOT, TPL));
    console.log('Wrote ' + bannerMin.length + ' bytes of minified banner (' + TERSER + ') into ' + path.relative(ROOT, BANNER_MIN));
    process.exit(0);
}

var failed = false;
if (norm(payload) === bootstrapMin) {
    console.log('IDENTICAL: gcm_bootstrap.tpl payload equals ' + TERSER + ' output of gcm_bootstrap.src.js (' + bootstrapMin.length + ' bytes)');
} else {
    console.error('MISMATCH: gcm_bootstrap.tpl payload differs from the re-minified source (' + TERSER + ').');
    failed = true;
}
if (norm(fs.readFileSync(BANNER_MIN, 'utf8')) === bannerMin) {
    console.log('IDENTICAL: scm_cookieconsent.min.js equals ' + TERSER + ' output of scm_cookieconsent.js (' + bannerMin.length + ' bytes)');
} else {
    console.error('MISMATCH: scm_cookieconsent.min.js differs from the re-minified banner source (' + TERSER + ').');
    failed = true;
}
if (failed) {
    console.error('Run: node tests/unit/check-bootstrap-min.js --write');
    process.exit(1);
}
