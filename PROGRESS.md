# PROGRESS — Als-flowers-API-2022

Live state of in-flight work on this service. Update it in the same PR as the work.

## Print failures: "Admin returned HTTP 500" (opened 2026-12-09)

**Trigger:** order #53074 (POS pickup, due 2026-12-09) showed "Admin page error —
Admin returned HTTP 500 for http://127.0.0.1:8093/order/pdf/6b19899123ec1fc7af88…".
"Retry print" fails the same way because the render error is deterministic.

**What we know**
- ADMIN (`ADMIN-als-flowers-2021`) crashed while rendering the ticket. The API's
  pre-flight discarded ADMIN's response body, so the exact error only exists in
  ADMIN's pm2 logs on the droplet.
- Likely root cause (unconfirmed): ADMIN commit `ef1e526` ("Make remaining EJS
  templates null-safe") is on a local `master` only and was never pushed. The
  pushed `pos-pickup.ejs` throws on a line item without `properties`, a numeric
  phone, missing `line_items`, or a null customer. Reproduced locally; the
  null-safe version renders all four.

**Status**

| Item | Repo | State |
|------|------|-------|
| Keep ADMIN's error text in `print_error` (`lib/adminFailure.js`) | API | PR open (`fix/admin-error-body`) |
| Ship null-safe ADMIN templates (`ef1e526`) | ADMIN | Not pushed; needs PR + deploy |
| `f3b72d3d` (pre-flight timeout 15s→35s, note_attributes guard) | API | On a local `master` only, not pushed. Touches `lib/printOrder.js` near this PR's change; rebase onto it when it is pushed |
| Exact error for #53074 | droplet | Needs `pm2 logs --lines 2000 --nostream \| grep -A2 6b19899123ec1fc7af88` |

**Next:** confirm #53074's error from pm2 logs → ship `ef1e526` → deploy ADMIN,
then API → use "Retry print" on #53074.
