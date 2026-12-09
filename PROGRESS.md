# PROGRESS — Als-flowers-API-2022

Live state of in-flight work on this service. Update it in the same PR as the work.

## Print failures: "Admin returned HTTP 500" (opened 2026-12-09)

**Trigger:** order #53074 (POS pickup, due 2026-12-09, id `6b19899123ec1fc7af8863f2`)
showed "Admin page error — Admin returned HTTP 500". "Retry print" failed the
same way every time.

**Root cause (confirmed from production pm2 logs):** ADMIN rendered the order
with `pos-delivery.ejs`, whose line 28 reads `order.shipping_address.first_name`.
The order's `checkout_method` is pickup (`shipping_address` null), but its POS
`type` attribute is Delivery, and ADMIN's route let `type` win. ADMIN's 604-byte
500 body was rebuilt byte-for-byte locally.

**Status**

| Item | Repo | State |
|------|------|-------|
| Keep ADMIN's error text in `print_error`, including the cause from EJS errors (`lib/adminFailure.js`) | API | PR #1 open (`fix/admin-error-body`) |
| Route pickup checkouts to the pickup ticket (`lib/orderFulfillment.js`) | ADMIN | PR #1 open (`fix/pickup-routed-to-delivery-ticket`) |
| Null-safe templates (`ef1e526`) | ADMIN | Local `master` only, not pushed; production runs the old templates |
| `f3b72d3d` (pre-flight timeout 15s→35s, note_attributes guard) | API | Local `master` only, not pushed. Touches `lib/printOrder.js` near this PR's change; rebase when it is pushed |
| Deploy ADMIN fix to the DigitalOcean droplet, then "Retry print" #53074 | droplet | Not yet |

**Next:** merge + deploy the ADMIN routing fix → retry #53074 → merge + deploy this PR.
