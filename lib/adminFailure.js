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

// Returns a one-line, length-capped summary of an ADMIN error body, or '' when
// the body carries nothing useful (empty, or an HTML page without a <title>).
function summarizeAdminBody(body) {
  if (body === null || body === undefined) {
    return '';
  }
  var text = Buffer.isBuffer(body) ? body.toString('utf8') : String(body);

  // An HTML page (nginx 502, a proxy error page, Express's default HTML
  // error page) is not a message; its <title> is the most useful part.
  if (/^\s*</.test(text)) {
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
