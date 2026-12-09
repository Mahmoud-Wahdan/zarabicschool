/**
 * Stored `notification_jobs.last_error` values the worker matches on. A job with an
 * unconfirmed send may already have reached WhatsApp, so it is never re-sent
 * automatically. The legacy OpenWA text stays here because historical rows carry it.
 */
export const DELIVERY_UNCONFIRMED = "Delivery unconfirmed: the WhatsApp gateway did not confirm acceptance.";
export const LEGACY_OPENWA_UNCONFIRMED = "OpenWA acceptance unconfirmed.";
export const WORKER_INTERRUPTED = "Worker interrupted during send; not retried automatically.";
export const GATEWAY_NOT_CONFIGURED = "WhatsApp gateway is not configured.";
