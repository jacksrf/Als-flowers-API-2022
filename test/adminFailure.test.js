// Run with `npm test` (plain node + assert, no test framework, Node 11 safe).
var assert = require('assert');
var adminFailure = require('../lib/adminFailure');

var formatAdminFailure = adminFailure.formatAdminFailure;
var summarizeAdminBody = adminFailure.summarizeAdminBody;

// The staff order list shows this many characters of print_error.
var VISIBLE_CHARS = 80;

// Real case, 2026-12-09: order #53074 (POS pickup) failed to print and the
// staff UI showed only "Admin returned HTTP 500 for
// http://127.0.0.1:8093/order/pdf/6b19899123ec1fc7af88…". The id below is
// the 20 characters the UI showed, padded; the rest was truncated. The body
// ADMIN actually sent was thrown away (which is what this fix changes), so
// the body here is what ADMIN's res.render wrapper sends when the production
// pos-pickup.ejs hits a line item without a `properties` array on Node 11.
var ORDER_53074_URL = 'http://127.0.0.1:8093/order/pdf/6b19899123ec1fc7af88xxxx';
var ORDER_53074_BODY = "Render error in pos-pickup: Cannot read property '0' of undefined";

var tests = {
  'order #53074: ADMIN 500 render error is kept, reason first, URL last': function() {
    var msg = formatAdminFailure(500, ORDER_53074_URL, ORDER_53074_BODY);
    assert.strictEqual(
      msg,
      "HTTP 500: Render error in pos-pickup: Cannot read property '0' of undefined (" + ORDER_53074_URL + ')'
    );
  },

  'order #53074: the reason fits in the 80 characters the staff list shows': function() {
    var visible = formatAdminFailure(500, ORDER_53074_URL, ORDER_53074_BODY).slice(0, VISIBLE_CHARS);
    assert.ok(visible.indexOf("Cannot read property '0' of undefined") !== -1, visible);
  },

  'empty body falls back to the previous wording': function() {
    assert.strictEqual(
      formatAdminFailure(500, ORDER_53074_URL, ''),
      'Admin returned HTTP 500 for ' + ORDER_53074_URL
    );
    assert.strictEqual(
      formatAdminFailure(502, ORDER_53074_URL, undefined),
      'Admin returned HTTP 502 for ' + ORDER_53074_URL
    );
  },

  'other ADMIN plain-text failures pass through': function() {
    assert.strictEqual(
      formatAdminFailure(404, ORDER_53074_URL, 'Order not found'),
      'HTTP 404: Order not found (' + ORDER_53074_URL + ')'
    );
    assert.strictEqual(
      formatAdminFailure(504, ORDER_53074_URL, 'Mongo ordersDB.findOne timed out for 6b19899123ec1fc7af88xxxx'),
      'HTTP 504: Mongo ordersDB.findOne timed out for 6b19899123ec1fc7af88xxxx (' + ORDER_53074_URL + ')'
    );
  },

  'HTML error page uses its <title>': function() {
    var nginx502 = '<html>\r\n<head><title>502 Bad Gateway</title></head>\r\n<body>\r\n<center><h1>502 Bad Gateway</h1></center>\r\n<hr><center>nginx</center>\r\n</body>\r\n</html>';
    assert.strictEqual(
      formatAdminFailure(502, ORDER_53074_URL, nginx502),
      'HTTP 502: 502 Bad Gateway (' + ORDER_53074_URL + ')'
    );
  },

  'HTML page without a <title> falls back to the previous wording': function() {
    assert.strictEqual(
      formatAdminFailure(500, ORDER_53074_URL, '<!DOCTYPE html><html><body><pre>boom</pre></body></html>'),
      'Admin returned HTTP 500 for ' + ORDER_53074_URL
    );
  },

  'multi-line body collapses to one line': function() {
    assert.strictEqual(
      summarizeAdminBody('Failed to render order ticket:\n  something\r\n  broke  '),
      'Failed to render order ticket: something broke'
    );
  },

  'long body is capped': function() {
    var long = 'x'.repeat(5000);
    var summary = summarizeAdminBody(long);
    assert.strictEqual(summary.length, adminFailure.MAX_DETAIL_LENGTH);
    assert.strictEqual(summary.slice(-1), '…');
  },

  'Buffer body is decoded': function() {
    assert.strictEqual(summarizeAdminBody(Buffer.from(ORDER_53074_BODY, 'utf8')), ORDER_53074_BODY);
  }
};

var failed = 0;
Object.keys(tests).forEach(function(name) {
  try {
    tests[name]();
    console.log('ok - ' + name);
  } catch (err) {
    failed++;
    console.log('not ok - ' + name);
    console.log('  ' + (err && err.message));
  }
});

console.log('\n' + (Object.keys(tests).length - failed) + '/' + Object.keys(tests).length + ' passed');
if (failed) {
  process.exit(1);
}
