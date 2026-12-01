'use strict';

/**
 * Makes script insertions visible in the dataLayer order: every <script src> the bootstrap inserts into <head>
 * pushes { scriptRequested: src } onto window.dataLayer at that moment. Lets a test assert "tag requested, then
 * consent update, then config" without a real network. Use as (or inside) opts.beforeLoad of loadStorefront.
 */

function recordScriptRequestsInDataLayer(window) {
  window.dataLayer = window.dataLayer || [];
  const head = window.document.head;
  const insertBefore = head.insertBefore.bind(head);
  head.insertBefore = (node, reference) => {
    if (node && node.src) { window.dataLayer.push({ scriptRequested: node.src }); }
    return insertBefore(node, reference);
  };
}

module.exports = { recordScriptRequestsInDataLayer };
