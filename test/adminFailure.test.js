// Run with `npm test` (plain node + assert, no test framework, Node 11 safe).
var assert = require('assert');
var adminFailure = require('../lib/adminFailure');

var formatAdminFailure = adminFailure.formatAdminFailure;
var summarizeAdminBody = adminFailure.summarizeAdminBody;

// The staff order list shows this many characters of print_error.
var VISIBLE_CHARS = 80;

// Real case, 2026-12-09: order #53074 (POS pickup) never printed; the staff
// list only showed "Admin returned HTTP 500 for …/order/pdf/6b19899123ec1fc7af88…".
// Production pm2 logged ADMIN's response as `GET /order/pdf/6b19899123ec1fc7af8863f2
// 500 … - 604`. The fixture is that body rebuilt on Node 11 with ejs 3.1.8 and
// ADMIN's production pos-delivery.ejs; it is exactly 604 bytes.
var fs = require('fs');
var path = require('path');
var ORDER_53074_URL = 'http://127.0.0.1:8093/order/pdf/6b19899123ec1fc7af8863f2';
var ORDER_53074_BODY = fs.readFileSync(path.join(__dirname, 'fixtures', 'admin-500-order-53074.txt'), 'utf8');
var ORDER_53074_CAUSE = "Cannot read property 'first_name' of null in pos-delivery.ejs:28";

// A plain-text ADMIN failure (no template snippet).
var PLAIN_BODY = 'Failed to render order ticket: boom';

var tests = {
  'order #53074: fixture is the 604-byte body production logged': function() {
    assert.strictEqual(Buffer.byteLength(ORDER_53074_BODY, 'utf8'), 604);
  },

  'order #53074: EJS error is reduced to its cause and template line, URL last': function() {
    assert.strictEqual(
      formatAdminFailure(500, ORDER_53074_URL, ORDER_53074_BODY),
      'HTTP 500: ' + ORDER_53074_CAUSE + ' (' + ORDER_53074_URL + ')'
    );
  },

  'order #53074: the cause fits in the 80 characters the staff list shows': function() {
    var visible = formatAdminFailure(500, ORDER_53074_URL, ORDER_53074_BODY).slice(0, VISIBLE_CHARS);
    assert.ok(visible.indexOf(ORDER_53074_CAUSE) !== -1, visible);
  },

  'EJS error without a filename (plain "ejs:N") is handled': function() {
    var body = 'Render error in x: ejs:3\n    1| a\n >> 3| <%= a.b %>\n\na is not defined';
    assert.strictEqual(summarizeAdminBody(body), 'a is not defined in ejs:3');
  },

  'text that only looks partly like an EJS error is not mangled': function() {
    var body = 'Something at views/x.ejs:12\nnot a snippet line\n\ntail';
    assert.strictEqual(summarizeAdminBody(body), 'Something at views/x.ejs:12 not a snippet line tail');
  },

  'plain-text ADMIN failure passes through': function() {
    assert.strictEqual(
      formatAdminFailure(500, ORDER_53074_URL, PLAIN_BODY),
      'HTTP 500: ' + PLAIN_BODY + ' (' + ORDER_53074_URL + ')'
    );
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
      formatAdminFailure(504, ORDER_53074_URL, 'Mongo ordersDB.findOne timed out for 6b19899123ec1fc7af8863f2'),
      'HTTP 504: Mongo ordersDB.findOne timed out for 6b19899123ec1fc7af8863f2 (' + ORDER_53074_URL + ')'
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
    assert.strictEqual(summarizeAdminBody(Buffer.from(ORDER_53074_BODY, 'utf8')), ORDER_53074_CAUSE);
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
