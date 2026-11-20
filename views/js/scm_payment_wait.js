/**
 * scm_cookieconsent - waits for the order to be paid and then reports the Google Ads
 * payment-complete conversion once. Loaded on the order confirmation page only.
 *
 * The server decides: it answers pending / paid / done / stop for the signed token in the
 * page. Nothing is asked while advertising consent is missing, so a visitor who refuses
 * never spends the one-time claim.
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 */
(function () {
    'use strict';

    var CHECK_INTERVAL_MS = 5000;
    var WAIT_WINDOW_MS = 180000;
    var MAX_TICKS = WAIT_WINDOW_MS / CHECK_INTERVAL_MS;
    var HTTP_OK = 200;
    var REQUEST_DONE = 4;
    var STATUS_PAID = 'paid';
    var STATUS_PENDING = 'pending';

    var element = document.getElementById('scm-payment-wait');
    var gcm = window.SCM_GCM;
    if (!element || !gcm) { return; }

    var url = element.getAttribute('data-url');
    var body = 'token=' + encodeURIComponent(element.getAttribute('data-token') || '');
    var ticks = 0;
    var finished = false;
    var requestInFlight = false;
    var timer = null;

    function finish() {
        finished = true;
        requestInFlight = false;
        if (timer !== null) { window.clearInterval(timer); }
        timer = null;
    }

    function parseAnswer(request) {
        if (request.status !== HTTP_OK) { return null; }
        try {
            return JSON.parse(request.responseText);
        } catch (e) {
            return null;
        }
    }

    function handleAnswer(request) {
        var answer = parseAnswer(request);
        if (!answer || answer.status === STATUS_PENDING) {
            requestInFlight = false;
            if (!answer) { finish(); }
            return;
        }
        if (answer.status === STATUS_PAID && answer.conversion) { gcm.paidConversion(answer.conversion); }
        finish();
    }

    function ask() {
        var request = new XMLHttpRequest();
        var answered = false;
        request.open('POST', url, true);
        request.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded');
        request.onreadystatechange = function () {
            if (answered || request.readyState !== REQUEST_DONE) { return; }
            answered = true;
            handleAnswer(request);
        };
        request.onerror = function () { answered = true; finish(); };
        requestInFlight = true;
        request.send(body);
    }

    function tick() {
        if (finished || ticks >= MAX_TICKS) { finish(); return; }
        ticks += 1;
        if (requestInFlight || !gcm.adsAllowed()) { return; }
        ask();
    }

    tick();
    if (!finished) { timer = window.setInterval(tick, CHECK_INTERVAL_MS); }
})();
