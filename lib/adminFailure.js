// Builds the print_error text stored when ADMIN's /order/pdf/:id pre-flight
// returns a non-2xx status.
//
// ADMIN answers failures with a short plain-text body that names the actual
// cause, e.g. "Render error in pos-pickup: Cannot read property '0' of
// undefined", "Order not found", "Database error". Before this helper the
// API discarded that body and stored only "Admin returned HTTP 500 for <url>",
// so the real reason lived only in ADMIN's pm2 logs on the droplet.
//
// The staff order list shows the first 80 characters of print_error (full
// text on hover), so the reason goes first and the URL last.
//
// No dependencies on purpose: keep this loadable by `npm test` without
// installing the app, and keep it Node 11 compatible (production runtime).

var MAX_DETAIL_LENGTH = 200;

function collapseWhitespace(text) {
  return String(text).replace(/\s+/g, ' ').trim();
}

// EJS runtime errors, which is what ADMIN sends when a ticket template throws,
// put the cause LAST, after ~500 characters of template snippet:
//
//   Render error in pos-delivery: /home/…/views/pos-delivery.ejs:28
//       26|     font-size: 25px;
//    >> 28|         <div>To: <%= order.shipping_address.first_name %> …
//       31|         …
//
//   Cannot read property 'first_name' of null
//
// Returns "<cause> in <file>.ejs:<line>", or null if the text isn't shaped
// like that.
var EJS_LOCATION = /([^\/\s]*ejs):(\d+)\n/;
var EJS_SNIPPET_LINE = /^\s*(>>\s*)?\d+\|/;

function summarizeEjsError(text) {
  var loc = EJS_LOCATION.exec(text);
  if (!loc) {
    return null;
  }
  var rest = text.slice(loc.index + loc[0].length);
  var gap = rest.indexOf('\n\n');
  if (gap === -1) {
    return null;
  }
  var snippet = rest.slice(0, gap).split('\n');
  for (var i = 0; i < snippet.length; i++) {
    if (!EJS_SNIPPET_LINE.test(snippet[i])) {
      return null;
    }
  }
  var cause = collapseWhitespace(rest.slice(gap + 2));
  return cause ? cause + ' in ' + loc[1] + ':' + loc[2] : null;
}

// Returns a one-line, length-capped summary of an ADMIN error body, or '' when
// the body carries nothing useful (empty, or an HTML page without a <title>).
function summarizeAdminBody(body) {
  if (body === null || body === undefined) {
    return '';
  }
  var text = Buffer.isBuffer(body) ? body.toString('utf8') : String(body);

  var ejsSummary = summarizeEjsError(text);
  if (ejsSummary) {
    text = ejsSummary;
  } else if (/^\s*</.test(text)) {
    // An HTML page (nginx 502, a proxy error page, Express's default HTML
    // error page) is not a message; its <title> is the most useful part.
    var title = text.match(/<title[^>]*>([^<]*)<\/title>/i);
    text = title ? title[1] : '';
  }

  text = collapseWhitespace(text);
  if (text.length > MAX_DETAIL_LENGTH) {
    text = text.slice(0, MAX_DETAIL_LENGTH - 1) + '…';
  }
  return text;
}

function formatAdminFailure(statusCode, adminUrl, body) {
  var detail = summarizeAdminBody(body);
  if (!detail) {
    return 'Admin returned HTTP ' + statusCode + ' for ' + adminUrl;
  }
  return 'HTTP ' + statusCode + ': ' + detail + ' (' + adminUrl + ')';
}

module.exports = {
  MAX_DETAIL_LENGTH: MAX_DETAIL_LENGTH,
  summarizeAdminBody: summarizeAdminBody,
  formatAdminFailure: formatAdminFailure
};
