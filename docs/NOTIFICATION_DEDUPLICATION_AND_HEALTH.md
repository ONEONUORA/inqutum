# Notification deduplication and public health details

## Notification deduplication

Email deliveries now carry a stable `dedupeKey`. Callers may pass
`dedupeKey` when enqueueing; otherwise the queue derives a SHA-256 key from
the invoice, email type, and normalized recipient. Re-enqueueing the same
notification returns the original delivery with `duplicate: true` and does
not reserve quota or increase the per-invoice count.

Successful sends include `providerMessageId` and a `deliveryReceipt` containing
the provider, provider message ID, receipt time, and attempt count. The same
receipt is included in invoice delivery-list responses.

## Edge cases and recovery

- Retries preserve the original delivery ID and dedupe key.
- Permanent failures and exhausted retries do not acquire a new receipt.
- A crash after a provider accepts an email but before the database update can
  require provider-side reconciliation; the provider message ID remains the
  authoritative receipt when available.
- The unique Postgres `dedupe_key` index rejects concurrent duplicates. Memory
  storage performs the same check in-process; it is not shared across processes.
- The existing circuit breaker, recipient validation, rate limit, and invoice
  ownership checks remain unchanged.

## Public health dependencies

`/api/health` remains a liveness endpoint and keeps `status: "ok"` for its
existing contract. It now adds a public `dependencies` object with database,
Stellar/Horizon, and email queue states. `/api/ready` is dependency-aware and
returns 503 when a dependency or runtime configuration check fails.

Public health never exposes credentials, URLs containing secrets, stack traces,
or database rows. It requires no authorization; delivery-status details remain
protected by authentication and invoice ownership.

## Migration and rollback

The schema migration adds nullable `dedupe_key` and `provider_message_id`
columns and a partial unique index. Existing deliveries remain valid and have no
dedupe key or receipt. Rollback is safe: remove the response fields first, then
drop the columns and index if the deployment no longer uses dedupe keys.
